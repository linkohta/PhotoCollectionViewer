import { join } from 'path'
import {
  _electron as electron,
  expect,
  type ElectronApplication,
  type Page
} from '@playwright/test'
import { ROOT_COUNT_LABEL, type TestEnvironment } from './environment'
import { evaluateInMain } from './mainProcess'

const projectRoot = join(__dirname, '..', '..')

// VS Code のターミナルなど Electron 製のツールは ELECTRON_RUN_AS_NODE を設定していて、
// そのままだと Electron がただの Node として起動する。ELECTRON_RENDERER_URL が残っていると、
// アプリが out/ ではなく開発サーバーを読み込む。
const IGNORED_ENV = new Set(['ELECTRON_RUN_AS_NODE', 'ELECTRON_RENDERER_URL'])

// メインプロセスで未処理の例外が起きると、通常は Electron のエラーダイアログが出てアプリが
// 終了しなくなり、テストはタイムアウトまで止まってしまう。そのため、起動したアプリには
// 例外をこの目印付きで標準エラーへ書き出させ、テストの最後に失敗にする（test.ts を参照）。
const MAIN_ERROR_MARKER = '[e2e:main-process-error]'
const mainProcessErrors: string[] = []

// 前回の呼び出しのあとに報告された例外を返し、記録を空にする。
export function takeMainProcessErrors(): string[] {
  return mainProcessErrors.splice(0)
}

export interface RunningApp {
  electronApp: ElectronApplication
  window: Page
}

const collectMainProcessErrors = (electronApp: ElectronApplication): void => {
  let pending = ''
  electronApp.process().stderr?.on('data', (chunk: Buffer) => {
    pending += chunk.toString()
    const lines = pending.split(/\r?\n/)
    pending = lines.pop() ?? ''
    for (const line of lines) {
      if (line.includes(MAIN_ERROR_MARKER)) mainProcessErrors.push(line.trim())
    }
  })
}

const reportMainProcessErrors = (electronApp: ElectronApplication): Promise<void> =>
  evaluateInMain(
    electronApp,
    (_electron, marker) => {
      const report = (error: unknown): void => {
        const text = error instanceof Error ? (error.stack ?? error.message) : String(error)
        console.error(`${marker} ${text.replace(/\s*\n\s*/g, ' | ')}`)
      }
      process.on('uncaughtException', report)
      process.on('unhandledRejection', report)
    },
    MAIN_ERROR_MARKER
  )

// ビルド済みのアプリ（npm run build:vite）を、使い捨てのプロフィールで起動する。
export async function launchApp(env: TestEnvironment): Promise<RunningApp> {
  const childEnv: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && !IGNORED_ENV.has(key)) childEnv[key] = value
  }
  childEnv['PCV_USER_DATA_DIR'] = env.userDataDir

  const electronApp = await electron.launch({
    args: [projectRoot],
    cwd: projectRoot,
    env: childEnv
  })
  collectMainProcessErrors(electronApp)
  await reportMainProcessErrors(electronApp)
  const window = await electronApp.firstWindow()
  return { electronApp, window }
}

// アプリを起動し、保存してあったタブが復元されるまで待つ。
export async function launchAppAtLibraryRoot(env: TestEnvironment): Promise<RunningApp> {
  const app = await launchApp(env)
  await expect(app.window.locator('.image-count')).toHaveText(ROOT_COUNT_LABEL)
  return app
}
