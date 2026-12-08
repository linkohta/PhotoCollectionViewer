import { join } from 'path'
import { app, type BrowserWindow } from 'electron'
import {
  appendLogLine,
  formatLogLine,
  lastRunQuit,
  QUIT_MARK,
  readLog,
  START_MARK
} from './processLog'

// What Electron reports when a child process (GPU, utility...) or a renderer
// goes away - only the fields the log uses.
interface GoneProcess {
  reason: string
  exitCode: number
  type?: string
  name?: string
  serviceName?: string
}

// Windows reports a crashed process's exit code as an NTSTATUS value, which is
// looked up in hex (0xC0000005 is an access violation).
export function formatExitCode(exitCode: number): string {
  if (exitCode >= 0 && exitCode <= 0xffff) return String(exitCode)
  const hex = (exitCode >>> 0).toString(16).toUpperCase().padStart(8, '0')
  return `${exitCode} (0x${hex})`
}

export function describeChildProcessGone(details: GoneProcess): string {
  const type = details.type ?? 'Unknown'
  // Utility processes say which service they ran (e.g. Network Service).
  const name = details.name ?? details.serviceName
  const process = name && name !== type ? `${type} process (${name})` : `${type} process`
  return `${process} gone: ${details.reason}, exit code ${formatExitCode(details.exitCode)}`
}

export function describeRenderProcessGone(details: GoneProcess): string {
  return `renderer process gone: ${details.reason}, exit code ${formatExitCode(details.exitCode)}`
}

const MAX_ERROR_LENGTH = 4000

export function describeUncaughtError(error: unknown, origin: string): string {
  const text = error instanceof Error ? (error.stack ?? error.message) : String(error)
  return `uncaught error in the main process (${origin}): ${text.slice(0, MAX_ERROR_LENGTH)}`
}

type Log = (message: string) => void

const watchWindow = (window: BrowserWindow, log: Log): void => {
  // Closing the only window quits the app (see index.ts), so a run that ends
  // after this line was closed, not crashed.
  window.on('close', () => log('window closing'))
  window.on('unresponsive', () => log('window stopped responding'))
  window.on('responsive', () => log('window responding again'))
  window.on('session-end', () => log('Windows session ending (shut down, restart or sign out)'))
}

// Writes userData/logs/process.log (process-dev.log for development and E2E
// runs, so they don't mix with the installed app's runs): one line when the
// app starts and quits, and one for each event that could explain an app that
// vanished. Call it before the window is created.
export function startProcessLog(): void {
  const fileName = app.isPackaged ? 'process.log' : 'process-dev.log'
  const logPath = join(app.getPath('userData'), 'logs', fileName)
  const log: Log = (message) => appendLogLine(logPath, formatLogLine(new Date(), message))

  if (lastRunQuit(readLog(logPath)) === false) {
    log(
      'the previous run ended without quitting: it crashed or was killed (see the Crashpad folder)'
    )
  }
  const build = app.isPackaged ? '' : ', development'
  log(
    `${START_MARK} ${app.getName()} ${app.getVersion()}, Electron ${process.versions.electron}, pid ${process.pid}${build}`
  )

  app.on('child-process-gone', (_event, details) => log(describeChildProcessGone(details)))
  app.on('render-process-gone', (_event, _webContents, details) =>
    log(describeRenderProcessGone(details))
  )
  app.on('browser-window-created', (_event, window) => watchWindow(window, log))
  app.on('before-quit', () => log('quitting'))
  app.on('quit', (_event, exitCode) => log(`${QUIT_MARK} exit code ${formatExitCode(exitCode)}`))
  // Only watches: the error still goes on to Electron's usual handling.
  process.on('uncaughtExceptionMonitor', (error, origin) =>
    log(describeUncaughtError(error, origin))
  )
}
