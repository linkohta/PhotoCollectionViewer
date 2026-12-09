import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync } from 'fs'
import { dirname } from 'path'

// A plain-text record of how each run of the app went (started, quit, a child
// process died, the window stopped responding...), kept so that an app that
// vanished can be told apart afterwards: a run that quit ends with a quit
// line, while one that crashed or was killed just stops. See
// diagnostics/processEvents.ts for what is written.

// Once the log would grow past this, it is moved to <name>.old (replacing the
// previous one) and a new file is started.
export const MAX_LOG_BYTES = 256 * 1024

// Marks the first and the last line of a run.
export const START_MARK = 'start:'
export const QUIT_MARK = 'quit:'

const pad = (value: number, length = 2): string => String(value).padStart(length, '0')

// Local time, which is what the user compares the log with.
export function formatTimestamp(time: Date): string {
  const date = `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())}`
  const clock = `${pad(time.getHours())}:${pad(time.getMinutes())}:${pad(time.getSeconds())}`
  return `${date} ${clock}.${pad(time.getMilliseconds(), 3)}`
}

// One line per event: multi-line text (a stack trace) is folded onto it.
export function formatLogLine(time: Date, message: string): string {
  return `${formatTimestamp(time)} ${message.replace(/\s*\r?\n\s*/g, ' | ')}\n`
}

const sizeOf = (filePath: string): number => (existsSync(filePath) ? statSync(filePath).size : 0)

// Appends line, starting a new file first when it would make the log too
// large. Never throws: the log must not take the app down with it.
export function appendLogLine(filePath: string, line: string, maxBytes = MAX_LOG_BYTES): void {
  try {
    mkdirSync(dirname(filePath), { recursive: true })
    if (sizeOf(filePath) + Buffer.byteLength(line) > maxBytes) {
      renameSync(filePath, `${filePath}.old`)
    }
    appendFileSync(filePath, line, 'utf-8')
  } catch {
    // Nothing else can be done about a log that cannot be written.
  }
}

// Whether the last run recorded in the log quit, rather than stopping without
// a quit line (a crash, or the process being killed). Null when the log holds
// no run, e.g. on the first start or right after a new file was started.
export function lastRunQuit(logText: string): boolean | null {
  const lines = logText.split('\n')
  let lastStart = -1
  lines.forEach((line, index) => {
    if (line.includes(` ${START_MARK} `)) lastStart = index
  })
  if (lastStart < 0) return null
  return lines.slice(lastStart + 1).some((line) => line.includes(` ${QUIT_MARK} `))
}

// The text of the log so far, or an empty string when there is none yet.
export function readLog(filePath: string): string {
  try {
    return readFileSync(filePath, 'utf-8')
  } catch {
    return ''
  }
}
