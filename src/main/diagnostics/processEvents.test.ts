import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  describeChildProcessGone,
  describeRenderProcessGone,
  describeUncaughtError,
  formatExitCode,
  startProcessLog
} from './processEvents'

type Listener = (...args: unknown[]) => void

// A minimal stand-in for an Electron event emitter (app, BrowserWindow).
const createEmitter = (): {
  on: (event: string, listener: Listener) => void
  emit: (event: string, ...args: unknown[]) => void
} => {
  const listeners = new Map<string, Listener[]>()
  return {
    on: (event, listener) => listeners.set(event, [...(listeners.get(event) ?? []), listener]),
    emit: (event, ...args) => listeners.get(event)?.forEach((listener) => listener(...args))
  }
}

const fakeApp = vi.hoisted(() => ({
  isPackaged: true,
  userData: '',
  emitter: null as ReturnType<typeof createEmitter> | null,
  getPath: () => fakeApp.userData,
  getName: () => 'PhotoCollectionViewer',
  getVersion: () => '2.0.0',
  on: (event: string, listener: Listener) => fakeApp.emitter?.on(event, listener),
  emit: (event: string, ...args: unknown[]) => fakeApp.emitter?.emit(event, ...args)
}))

vi.mock('electron', () => ({ app: fakeApp }))

let workDir: string
const processListeners: [string, Listener][] = []

beforeEach(() => {
  workDir = mkdtempSync(join(tmpdir(), 'pcv-process-log-'))
  fakeApp.userData = workDir
  fakeApp.isPackaged = true
  // The uncaught-error watcher is kept here instead of on the test runner's process.
  vi.spyOn(process, 'on').mockImplementation((event, listener) => {
    processListeners.push([String(event), listener as Listener])
    return process
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  processListeners.length = 0
  rmSync(workDir, { recursive: true, force: true })
})

const logPath = (): string => join(workDir, 'logs', 'process.log')

// The messages of the log, without their timestamps.
const loggedMessages = (path = logPath()): string[] =>
  readFileSync(path, 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.replace(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d{3} /, ''))

// One run of the app: starts the log on a fresh set of app listeners.
const startRun = (): void => {
  fakeApp.emitter = createEmitter()
  startProcessLog()
}

describe('formatExitCode', () => {
  it('writes small codes as they are', () => {
    expect(formatExitCode(0)).toBe('0')
    expect(formatExitCode(2)).toBe('2')
  })

  it('adds the hex form of a Windows status code', () => {
    expect(formatExitCode(-1073741819)).toBe('-1073741819 (0xC0000005)')
    expect(formatExitCode(2147483651)).toBe('2147483651 (0x80000003)')
  })
})

describe('describeChildProcessGone', () => {
  it('names the process type, the reason and the exit code', () => {
    expect(
      describeChildProcessGone({
        type: 'GPU',
        reason: 'crashed',
        exitCode: -1073741819,
        serviceName: 'GPU'
      })
    ).toBe('GPU process gone: crashed, exit code -1073741819 (0xC0000005)')
  })

  it('adds the service a utility process ran', () => {
    expect(
      describeChildProcessGone({
        type: 'Utility',
        reason: 'oom',
        exitCode: 1,
        name: 'Network Service',
        serviceName: 'network.mojom.NetworkService'
      })
    ).toBe('Utility process (Network Service) gone: oom, exit code 1')
  })
})

describe('describeRenderProcessGone', () => {
  it('gives the reason and the exit code', () => {
    expect(describeRenderProcessGone({ reason: 'oom', exitCode: -536870904 })).toBe(
      'renderer process gone: oom, exit code -536870904 (0xE0000008)'
    )
  })
})

describe('describeUncaughtError', () => {
  it('includes the stack of an error', () => {
    const error = new Error('boom')
    error.stack = 'Error: boom\n    at f (main.js:1:1)'
    expect(describeUncaughtError(error, 'uncaughtException')).toBe(
      'uncaught error in the main process (uncaughtException): Error: boom\n    at f (main.js:1:1)'
    )
  })

  it('writes other thrown values as text', () => {
    expect(describeUncaughtError('nope', 'unhandledRejection')).toBe(
      'uncaught error in the main process (unhandledRejection): nope'
    )
  })
})

describe('startProcessLog', () => {
  it('records how a run went, from its start to its quit', () => {
    startRun()
    const window = createEmitter()
    fakeApp.emit('browser-window-created', {}, window)
    fakeApp.emit('child-process-gone', {}, { type: 'GPU', reason: 'crashed', exitCode: 3 })
    fakeApp.emit('render-process-gone', {}, {}, { reason: 'killed', exitCode: 1 })
    window.emit('unresponsive')
    window.emit('responsive')
    window.emit('close')
    fakeApp.emit('before-quit')
    fakeApp.emit('quit', {}, 0)

    expect(loggedMessages()).toEqual([
      `start: PhotoCollectionViewer 2.0.0, Electron ${process.versions.electron}, pid ${process.pid}`,
      'GPU process gone: crashed, exit code 3',
      'renderer process gone: killed, exit code 1',
      'window stopped responding',
      'window responding again',
      'window closing',
      'quitting',
      'quit: exit code 0'
    ])
  })

  it('notes at the next start that the previous run stopped without quitting', () => {
    startRun()
    startRun()

    expect(loggedMessages().slice(1)).toEqual([
      'the previous run ended without quitting: it crashed or was killed (see the Crashpad folder)',
      expect.stringMatching(/^start: /)
    ])
  })

  it('says nothing about a previous run that quit', () => {
    startRun()
    fakeApp.emit('quit', {}, 0)
    startRun()

    expect(loggedMessages().map((message) => message.split(':')[0])).toEqual([
      'start',
      'quit',
      'start'
    ])
  })

  it('records an uncaught error in the main process without handling it', () => {
    startRun()
    const [event, listener] = processListeners[0] ?? []
    listener?.(new Error('boom'), 'uncaughtException')

    expect(event).toBe('uncaughtExceptionMonitor')
    expect(loggedMessages()[1]).toMatch(
      /^uncaught error in the main process \(uncaughtException\): Error: boom/
    )
  })

  it('keeps development runs in a log of their own', () => {
    fakeApp.isPackaged = false
    startRun()

    expect(loggedMessages(join(workDir, 'logs', 'process-dev.log'))[0]).toMatch(
      /^start: .*, development$/
    )
  })
})
