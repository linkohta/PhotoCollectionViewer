import type { ElectronApplication } from '@playwright/test'
import type * as Electron from 'electron'

// V8 のインスペクターは、待っている Promise を GC で回収してしまうことがあり、
// electronApplication.evaluate がこのエラーで失敗する（microsoft/playwright#33737）。
// Electron 44.11.3 以降では直っているとの報告があるので、上げたらこのファイルは不要になる見込み。
const PROMISE_COLLECTED = 'Resulting promise was garbage collected'
const MAX_ATTEMPTS = 5

let lastCallId = 0

// electronApp.evaluate の代わりに使う。上のエラーで失敗したときだけやり直す。
//
// このエラーで失われるのは結果だけで、処理そのものは実行済みのことがある。もう一度実行すると
// キーが2回押されるなどするため、結果の Promise を呼び出しごとの id でメインプロセスに残し、
// やり直しでは実行済みの処理の結果だけを受け取る。
export async function evaluateInMain<R, Arg = undefined>(
  electronApp: ElectronApplication,
  run: (electron: typeof Electron, arg: Arg) => R,
  arg?: Arg
): Promise<Awaited<R>> {
  const call = { id: ++lastCallId, source: run.toString(), arg }
  for (let attempt = 1; ; attempt++) {
    try {
      return (await electronApp.evaluate((electron, { id, source, arg }) => {
        const g = globalThis as unknown as { e2eCalls?: Map<number, Promise<unknown>> }
        const calls = (g.e2eCalls ??= new Map())
        let result = calls.get(id)
        if (!result) {
          // Playwright と同じく、関数は文字列で渡してメインプロセスで組み立て直す。
          const execute = async (): Promise<unknown> => (0, eval)(`(${source})`)(electron, arg)
          result = execute()
          calls.set(id, result)
        }
        return result
      }, call)) as Awaited<R>
    } catch (error) {
      const collected = error instanceof Error && error.message.includes(PROMISE_COLLECTED)
      if (!collected || attempt >= MAX_ATTEMPTS) throw error
      console.warn(
        `[e2e] evaluate の結果が GC で失われたため、やり直します（${attempt}回目の失敗）`
      )
    }
  }
}
