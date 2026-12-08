import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  appendLogLine,
  formatLogLine,
  formatTimestamp,
  lastRunQuit,
  MAX_LOG_BYTES,
  readLog
} from './processLog'

let workDir: string

beforeEach(() => {
  workDir = mkdtempSync(join(tmpdir(), 'pcv-log-'))
})

afterEach(() => {
  rmSync(workDir, { recursive: true, force: true })
})

describe('formatTimestamp', () => {
  it('writes the local date and time down to milliseconds', () => {
    expect(formatTimestamp(new Date(2026, 11, 8, 0, 41, 9, 7))).toBe('2026-12-08 00:41:09.007')
  })
})

describe('formatLogLine', () => {
  it('puts the time before the message and ends the line', () => {
    expect(formatLogLine(new Date(2026, 0, 2, 3, 4, 5, 60), 'start: app')).toBe(
      '2026-01-02 03:04:05.060 start: app\n'
    )
  })

  it('folds a multi-line message onto one line', () => {
    const line = formatLogLine(new Date(2026, 0, 1), 'Error: boom\n    at a (x.js:1)\r\n    at b')
    expect(line).toBe('2026-01-01 00:00:00.000 Error: boom | at a (x.js:1) | at b\n')
  })
})

describe('appendLogLine', () => {
  it('creates the folder and the file, then adds to the end', () => {
    const logPath = join(workDir, 'logs', 'process.log')

    appendLogLine(logPath, 'one\n')
    appendLogLine(logPath, '日本語\n')

    expect(readFileSync(logPath, 'utf-8')).toBe('one\n日本語\n')
  })

  it('moves a full log to .old and starts a new one', () => {
    const logPath = join(workDir, 'process.log')
    writeFileSync(join(workDir, 'process.log.old'), 'older')
    writeFileSync(logPath, '0123456789')

    appendLogLine(logPath, 'next\n', 12)

    expect(readFileSync(logPath, 'utf-8')).toBe('next\n')
    expect(readFileSync(`${logPath}.old`, 'utf-8')).toBe('0123456789')
    expect(readdirSync(workDir).sort()).toEqual(['process.log', 'process.log.old'])
  })

  it('keeps a log that still has room', () => {
    const logPath = join(workDir, 'process.log')
    writeFileSync(logPath, 'x'.repeat(100))

    appendLogLine(logPath, 'next\n')

    expect(readFileSync(logPath, 'utf-8')).toBe(`${'x'.repeat(100)}next\n`)
    expect(MAX_LOG_BYTES).toBeGreaterThan(105)
  })

  it('does not throw when the log cannot be written', () => {
    // A folder where the file should be.
    const logPath = join(workDir, 'process.log')
    appendLogLine(join(logPath, 'inner.log'), 'x\n')

    expect(() => appendLogLine(logPath, 'next\n')).not.toThrow()
  })
})

describe('lastRunQuit', () => {
  const log = (...lines: string[]): string =>
    lines.map((line) => `2026-12-08 00:00:00.000 ${line}\n`).join('')

  it('is true when the last run ended with a quit line', () => {
    expect(lastRunQuit(log('start: app 1', 'quitting', 'quit: exit code 0'))).toBe(true)
  })

  it('is false when the last run just stopped', () => {
    const text = log('start: app 1', 'quit: exit code 0', 'start: app 1', 'GPU process gone')
    expect(lastRunQuit(text)).toBe(false)
  })

  it('is null when the log holds no run', () => {
    expect(lastRunQuit('')).toBeNull()
    expect(lastRunQuit(log('quit: exit code 0'))).toBeNull()
  })
})

describe('readLog', () => {
  it('returns an empty string when there is no log yet', () => {
    expect(readLog(join(workDir, 'missing.log'))).toBe('')
  })
})
