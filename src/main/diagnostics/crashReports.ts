import { join } from 'path'
import { app, crashReporter } from 'electron'

// Writes a crash dump (minidump) to userData/Crashpad whenever a process of
// the app crashes, so a crash can be told apart from the window being closed.
// The dumps are never sent anywhere. Has to run before the app is ready (from
// bootstrap.ts): processes that start earlier are not watched.
export function startCrashReporter(): void {
  // Set explicitly so the E2E runs' dumps land in their throwaway profile too.
  app.setPath('crashDumps', join(app.getPath('userData'), 'Crashpad'))
  crashReporter.start({ uploadToServer: false })
}
