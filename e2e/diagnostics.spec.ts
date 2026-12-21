import { existsSync, readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { launchAppAtLibraryRoot } from './support/app'
import { evaluateInMain } from './support/mainProcess'
import { expect, test } from './support/test'
import type { TestEnvironment } from './support/environment'

// Development and E2E runs write process-dev.log (see main/diagnostics).
const readProcessLog = (env: TestEnvironment): string =>
  readFileSync(join(env.userDataDir, 'logs', 'process-dev.log'), 'utf-8')

const crashDumps = (env: TestEnvironment): string[] => {
  const reports = join(env.userDataDir, 'Crashpad', 'reports')
  return existsSync(reports) ? readdirSync(reports).filter((name) => name.endsWith('.dmp')) : []
}

test('records the start and the quit of a run in the profile', async ({ env }) => {
  const { electronApp } = await launchAppAtLibraryRoot(env)
  await electronApp.close()

  const log = readProcessLog(env)
  expect(log).toMatch(/ start: PhotoCollectionViewer \S+, Electron \S+, pid \d+, development\n/)
  expect(log).toMatch(/ quit: exit code 0\n$/)
})

test('records a crashed renderer and keeps its crash dump', async ({ app, env }) => {
  // A page of its own, so the app's window keeps working.
  await evaluateInMain(app.electronApp, ({ BrowserWindow }) => {
    const crashing = new BrowserWindow({ show: false })
    void crashing.loadURL('chrome://crash').catch(() => {})
  })

  await expect.poll(() => readProcessLog(env)).toMatch(/ renderer process gone: crashed, /)
  await expect.poll(() => crashDumps(env), { timeout: 15_000 }).not.toEqual([])
})
