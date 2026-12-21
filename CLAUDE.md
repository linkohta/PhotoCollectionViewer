# CLAUDE.md

このファイルは、このリポジトリで作業する Claude Code (claude.ai/code) 向けのガイダンスです。
機能一覧・使い方は README.md を正とし、ここには「コードを触るときに知っておくこと」だけを書く。

どのプロジェクトにも共通するルールは `.claude/rules/` に分けてあり（ClaudeProjectTemplate から取り込み）、セッション開始時に自動で読み込まれる。
このファイルには **このプロジェクト固有の情報** だけを書く。

## プロジェクト概要

フォルダ単位で画像を管理・表示する Windows 向け Electron デスクトップアプリ。画像ビューワー・サムネイル一覧・フォルダコレクション・ZIP の解凍・タブとタブグループ・お気に入りフォルダを持つ（機能と操作の詳細は README.md）。

- 対象 OS は Windows のみ。インストーラーは NSIS で、ユーザーごとのインストール
- デフォルトブランチは `master`

## 技術スタック

- Electron 43（`electron-vite` 5 でビルド、`electron-builder` 26 でパッケージング）。Node は `.nvmrc`（26）
- React 18 + TypeScript 5（`strict` + `noUncheckedIndexedAccess`）、Vite 7
- 画像処理: sharp（サムネイル・データ URL の生成）、ZIP: adm-zip
- 開発ツール: ESLint 9（flat config、`eslint.config.mjs`）、Prettier 3（`.prettierrc.json`）、Vitest 5（`vitest.config.ts`）、Playwright（E2E、`playwright.config.ts`）

## コマンド

```bash
npm install              # 依存関係のインストール
npm run dev              # electron-vite dev（開発起動、ホットリロード）
npm run build            # electron-vite build && electron-builder --win --publish=never（配布用インストーラー生成）
npm run build:vite       # electron-vite build のみ（ビルド成果物の確認、パッケージングなし）
npm run preview / npm start  # electron-vite preview（ビルド後のプレビュー起動）

# コミット前に通すチェック（lint・format:check・typecheck・test をまとめたもの）
npm run check

npm run lint             # ESLint（警告0件が必須。--max-warnings=0）
npm run lint:fix         # ESLint の自動修正
npm run format           # Prettier で全体を整形
npm run format:check     # Prettier のフォーマットチェックのみ（書き換えなし）
npm run typecheck        # 型チェック（tsconfig.node.json: src/main・src/preload / tsconfig.web.json: src/renderer）
npm run test             # Vitest を1回実行
npm run test:watch       # Vitest をウォッチモードで実行
npm run test:e2e         # E2E（ビルドしてから Playwright で実際のアプリを起動。check には含まない）
```

- 画面の操作や表示に関わる変更では `npm run test:e2e` も通す。
- CI は PR と `master` への push ごとに、Claude Code の設定の検査（`.github/workflows/claude-config.yml` の `claude-config`、ubuntu。テンプレートの管理ファイルなので書き換えない）と、lint・format:check・typecheck・test・build:vite（`ci.yml` の `check`、windows-latest）、E2E（`ci.yml` の `e2e`、windows-latest）を実行する。
- ビルド後、`release/` に electron-builder 製の NSIS インストーラー（`PhotoCollectionViewer-Setup-<バージョン>.exe`。名前は `package.json` の `build.nsis.artifactName`）が生成される。

### 配布（`.github/workflows/release.yml`）

インストーラーは GitHub Releases で配布する。インストーラーは100MBを超え、GitHub の1ファイルの上限に当たるため、リポジトリには入れない。

- `master` への push ごとに、プレリリース「最新ビルド（master）」（タグ `latest-build`。タグは `master` に合わせて動かす）のインストーラーを差し替える。README のダウンロードのリンクは、このリリースの `PhotoCollectionViewer-Setup.exe`（バージョンの付かない名前）を指す。
- `v<バージョン>` のタグの push で、そのバージョンのリリースを作る。タグと `package.json` のバージョンが合わなければ失敗する。手動実行（`gh workflow run release.yml -f tag=v<バージョン>`）でも、指定したタグのリリースを作れる（作り直しも可）。
- ビルドに関わるファイル（このワークフロー、`package.json`、`package-lock.json`、`resources/`）を変える PR では、配布はせずにビルドだけを行い、インストーラーを Actions の成果物（7日間）に残す。

## 構成と責務

Electron の 3プロセス構成（`electron-vite` でビルド、`electron-builder` でパッケージング）:

- `src/main/` — メインプロセス（Node.js）
  - `index.ts` — エントリポイント。アプリのライフサイクルの配線（終了理由のログの開始、準備完了後のプロトコル・IPC・ウィンドウの開始、起動時の設定移行の呼び出し）だけを置く
  - `bootstrap.ts` — アプリの準備完了前に済ませる必要がある設定（`setName`、E2E 用の userData の切り替え、クラッシュレポーターの開始、Chromium のスイッチ、libuv のスレッドプール、スキームの特権登録）。**`index.ts` の最初の import から外さない**（後から設定しても効かないものがあるため）
  - `diagnostics/` — `crashReports.ts`（クラッシュレポーターを送信なしで始め、ダンプを `userData/Crashpad` に置く。E2E のダンプも一時プロフィールに入るよう、userData の切り替えのあとで呼ぶ）、`processLog.ts`（ログの書き込みと 256 KB での `.old` への切り替え、前回の実行が終了の記録なしで終わったかの判定）、`processEvents.ts`（記録するイベントの配線と文面: 起動・終了・ウィンドウを閉じた・応答なし・子プロセスやレンダラーの異常終了・メインプロセスの未処理の例外。例外は `uncaughtExceptionMonitor` で見るだけで、Electron の既定の処理は変えない）
  - `window/` — `mainWindow.ts`（メインウィンドウの生成。レンダラーは sandbox で動かす）、`navigation.ts`（既定のブラウザで開いてよい URL を http/https に限る判定と、ページ遷移を同じページの再読み込みだけに限る判定。ファイルをウィンドウへドロップしたときなどにアプリの画面が置き換わるのを防ぐ）
  - `protocol/` — `local-file://` カスタムプロトコル。`localFileProtocol.ts`（`fs` でファイルを読んで返す。動画のシーク用に Range にも応じる）、`rangeRequest.ts`（Range ヘッダーの解析）
  - `ipc/handlers.ts` — `ipcMain.handle` の配線のみ。実処理は `services/` や `store/` に委譲する
  - `services/` — IPCハンドラーから呼ばれる実処理本体。`folderScan.ts`（フォルダ・ZIP・画像の一覧取得）、`imageDataUrl.ts`（sharp/nativeImageによる画像データURL生成）、`renamePath.ts`（ファイル・フォルダのリネーム、お気に入りパス追従）、`deleteFolder.ts` / `moveImageToTrash.ts`（フォルダ・画像のごみ箱への移動）、`confirmDialog.ts`（「今後表示しない」付きの確認ダイアログ）、`zipDialogs.ts` / `settingsDialogs.ts` / `folderDialogs.ts`（ZIP 解凍の確認、設定のエクスポート/インポート、フォルダ選択のダイアログ）、`trash.ts`（ごみ箱への移動の共通処理）、`thumbnails.ts`（サムネイルの生成と、パス・JPEG のバイト列のメモリ上のキャッシュ）、`warmup.ts`（フォーカス復帰時・定期的なキャッシュの再ウォームアップ）
  - `store/` — 永続化層。`appRoot.ts`（保存先ディレクトリの解決）、`appState.ts`（`app-state.json` の読み書き・レガシー移行・インポート/エクスポート）、`favorites.ts` / `session.ts` / `windowState.ts` / `confirmations.ts`（`appState.ts` 経由の薄いラッパー）、`thumbnailDiskCache.ts`（サムネイルの保存先 `userData/thumbnails/` とファイル名。**ファイル名の決め方を変えると既存のサムネイルがすべて使われなくなる**ため、`services/thumbnails.test.ts` のゴールデン値で固定している）
  - `utils/` — `zipArchive.ts`（ZIP 展開ロジック）、`atomicWrite.ts`（一時ファイル経由のアトミックな書き込み）、`concurrencyLimiter.ts`（同時に実行する非同期処理の数の制限）
- `src/preload/index.ts` — `contextBridge` で `window.photoCollection` API を公開。レンダラーはこの API の型（`PhotoCollectionAPI`）だけを `env.d.ts` 経由で参照する
- `src/shared/` — 3つのプロセスすべてで使う型（`types.ts`: `ImageFile`, `FavoriteFolder`, `SessionData` 等）、IPC のチャネル名（`ipcChannels.ts`）、定数（`constants.ts`）、件数に上限のある LRU の Map（`lruMap.ts`）、扱う画像・動画の拡張子の表（`media.ts`。フォルダの読み込み・MIME・デコード方法・GIF 判定はすべてこの表から決まる）、`local-file://` の URL とパスの変換（`localFileUrl.ts`。Windows のドライブレターが URL のホスト名として届く癖に注意 — コード内コメント参照）。electron・Node・React などに依存しない純粋な TypeScript に限る（ESLint で検査）
- `src/renderer/src/` — React + TypeScript の UI
  - `App.tsx` — トップレベルのタブ状態管理とハンドラーの合成
  - `hooks/` — ロジック本体（`useTabs`, `useFolderNavigation`, `useSessionPersistence`, `useFavorites`, `useImageTransform`, `useViewerImageSource`, `useNeighborPreload` 等）。**コンポーネントは表示、hooksがロジック**という分担。`useFolderNavigation` はフォルダの閲覧（`useFolderBrowsing`）・ビューワー（`useViewerNavigation`）・ファイルの変更（`useCollectionMutations`）・ZIP（`useZipNavigation`）をまとめて1つのオブジェクトで返す。これらの関数はタブを `useLatestRef` 経由で実行時に読むので、タブが変わっても作り直されない（クロージャで `tabs` を参照すると、変更のたびに関数と、それを受け取るコンポーネントの処理が作り直される）。`useActiveTabActions` は、それらをアクティブなタブに束縛したグリッドとビューワーの操作（`utils/tabActions.ts` の `GridActions` / `ViewerActions`）を返す。`TabContent` から下のコンポーネントには、タブの id を渡さずにこのオブジェクトを渡す
  - `state/` — React に依存しない純粋な状態遷移。`tabsReducer.ts`（タブの一覧・タブグループ・アクティブなタブ・閉じたタブの記録の reducer）、`tabGroups.ts`（タブグループの操作。**同じグループのタブは常に隣り合い、タブのないグループは残さない**、という2つの決まりをすべての関数が守る。タブは `groupId` で所属するグループを指す）、`tabMoves.ts`（ドラッグ&ドロップでのタブ・グループの移動）、`tabSelection.ts`（タブの複数選択）、`closedTabs.ts`（タブ・グループを閉じたときの記録と、閉じたグループの復元。`closedTabs` の要素は `TabSnapshot` か `{ kind: 'group', group, tabs }` で、`kind` の無いものはタブ。グループの最後のタブを閉じたときもグループごと記録する。「グループを保存して閉じる」で `savedGroups` に入れるのもここ）、`tabTransitions.ts`（1つのタブの状態遷移: 画像の選択・前後移動・削除、サブフォルダの削除、ビューワーを閉じたあとの移動先）。フックはこれらを呼ぶだけにする。開発時（StrictMode）は reducer が2回実行されるため、新しいタブの id のように実行のたびに変わる値は action に入れて渡し、reducer の中では作らない
  - `styles/` — すべてグローバルな CSS。`global.css`（リセット・スクロールバー、`tokens.css` の読み込み）、`tokens.css`（色の CSS 変数。色を足すときは値を直接書かずにここへ追加する）、`App.css`（`app/` の領域ごとの部分ファイルを読み込む。**読み込む順番がそのまま適用順**で、後のルールが同じ詳細度の前のルールを打ち消している箇所があるため、順番を変えない）
  - `components/` — 表示コンポーネント（`Sidebar`, `TabBar`, `TabContent`, `ThumbnailGrid`, `ImageViewer`, `ContextMenu` 等）。右クリックメニューは項目の配列を受け取る `PopupMenu` で描画する（`ContextMenu` もその上に作ってある）。メニューやパネルを外側のクリック・Esc・スクロールで閉じ、開いている間のキーを後ろのグリッドやビューワーに渡さない処理は `hooks/usePopupDismiss.ts` にまとめてある。グリッドの3種類のカード（`SubfolderCard`・`ZipCard`・`ThumbnailCard`）は、`CardFrame` を共通の外枠にする（通常は `data-path` 付きの button、リネーム中は div）。キーボード操作やスクロールの復元がカードを探すときは、属性名を直接書かずに `utils/gridItemElements.ts` の関数を使う。カードの右クリックメニューとリネームの状態は `hooks/useGridItemMenu.ts`、種類ごとのメニューの項目は `utils/gridItemMenu.ts` にある
  - `types/` — レンダラーだけで使う型（`tab.ts`: タブの状態と `UpdateTab`、`grid.ts`: サムネイル一覧の項目の種類・検索元、`browse.ts`: フォルダの開き方）
- `e2e/` — Playwright の E2E テスト（後述）

プロセス間のデータフローは常に「renderer → `window.photoCollection.xxx()`（preload） → `ipcMain.handle`（main） → `services/`・`store/`・`utils/`」の一方向。

### 機能ごとの実装メモ

README の機能のうち、コードを触るときに知っておくこと。

- **サムネイル一覧**: Intersection Observer による遅延読み込み、`userData/thumbnails/` への JPEG ディスクキャッシュ（失敗時は Data URL フォールバック）、フォルダごとのスクロール位置・直前選択項目の記憶。
- **ZIPファイル**: 解凍時、同名フォルダは平坦化し、パストラバーサル対策をしている（`utils/zipArchive.ts`）。解凍済みなら再解凍せず開く。
- **タブ**: `Ctrl+W` でアクティブなタブ（複数選択中は選択したすべて）を閉じる（キーの判定は `utils/tabShortcuts.ts`）。アプリはメニューを設定していないので、Electron の既定のメニューが隠れたまま有効で、`Ctrl+W` を `preventDefault` しないと、その「Close」でウィンドウごとアプリが終了する。閉じたタブの復元（`Ctrl+Shift+T`）は最大25件で、グループごと閉じたものは1件として数え、グループごと戻す。
- **タブの幅**: タブはすべて同じ幅にそろえ、タブバーに入りきるように最小幅まで狭めてから横スクロールさせる。幅はタブバーを測って `hooks/useTabWidth.ts` が CSS 変数 `--tab-width` に設定する。グループ内のタブも同じ幅にするため、CSS の flex の伸縮には任せていない。
- **タブの複数選択**: Firefox に倣う。アクティブなタブは常に選択に含まれるので、状態には残りの `alsoSelected` だけを持つ（セッションには保存しない）。`tabsReducer` は選択以外の action のあとで必ず `settleSelection` を通し、アクティブなタブが変われば選択を解除し、閉じたタブと折りたたみで隠れたタブを選択から外す（見えないタブをまとめて閉じてしまわないため）。タブへの操作は `tabIds`（タブバーの並び順）で受け取り、操作の対象は `tabIdsActedOn` で決める（選択中のタブなら全部、そうでなければそのタブだけ）。まとめて閉じるときは後ろのタブから閉じて記録し、`Ctrl+Shift+T` で元の順に戻るようにしている。
- **タブグループ**: Firefox のタブグループに倣う。グループ内のタブからグリッドの「新しいタブで開く」で開いたタブは同じグループに入る。セッションに保存する。
- **設定の永続化**: `app-state.json`（`session` / `windowState` / `favorites` / `confirmations`）を Electron の `userData` フォルダに保存する（開発時はプロジェクトルート）。
  - **実行ファイルと同じインストールディレクトリには保存しない**——アップデートインストールで設定が消える不具合が過去にあったため。旧バージョンの保存先からは初回起動時に自動移行する。
  - 書き込みは一時ファイル経由のアトミックな方式（`main/utils/atomicWrite.ts`）。
  - JSON として解析できないファイルは `app-state.corrupt-<日時>.json` に退避してから既定値で起動し、存在するのに読めないファイルは上書きしない（設定が既定値で上書きされて消える不具合が過去にあったため）。
- **設定のインポート/エクスポート**: インポート後は反映のためウィンドウを再読み込みする（`app.relaunch()` は electron-vite の開発時プロセス管理と衝突して失敗するため使わない）。
- **診断情報**: アプリが突然消えたときに、落ちたのか（クラッシュ）、ウィンドウが閉じられたのかを後から見分けられるよう、`userData` に終了理由のログ（`logs/process.log`。開発時と E2E は `process-dev.log`）とクラッシュダンプ（`Crashpad/reports/`）を残す。どこにも送信しない。Electron はクラッシュレポーターを始めないとダンプを残さず、落ちても何の手がかりも残らなかったため。

## プロジェクト固有のルール

### 層とプロセス

- 新しい機能を追加する際は、3層（preload の API / IPCハンドラー / services・store・utils の本体）を揃えて実装し、やり取りする型は `src/shared/types.ts` に置く。
- チャネル名は文字列で書かず、`src/shared/ipcChannels.ts` の `IPC` に preload の API と同じ名前のキーで追加して、preload とハンドラーの両方でその定数を使う（`preload/index.test.ts` と `ipc/handlers.test.ts` が、API・チャネル・ハンドラーの一致を検査する）。
- IPCハンドラー（`src/main/ipc/handlers.ts`）は「配線」のみとし、実処理は `main/services/`・`main/store/`・`main/utils/` に切り出す。
- 複数のプロセスで使う型・定数は `src/shared/` にだけ置き、main・preload・renderer で重複して定義しない。
- 設定ファイルまわりを変更する際は、`app-state.json` の保存先が `userData` であること・旧パスからの移行ロジックがあることを前提に、`appRoot.ts` / `appState.ts` の既存の仕組みに沿わせる。

### コードの書き方

- 関数の書き方を統一する: **公開コンポーネント（`export function Foo() {}` の形で他ファイルから使われるReactコンポーネント）は `function` 宣言**、**イベントハンドラーや短いコールバック（`onClick={() => ...}` やコンポーネント内のローカルなヘルパー関数など）はアロー関数**で書く。
- 次のルールは ESLint で検査している（違反すると `npm run lint` がエラーになる）。
  - React コンポーネントは、公開・非公開を問わず `function` 宣言にする（`react/function-component-definition`）。
  - 1ファイル300行まで（`max-lines`）。例外のファイルはないので、超えそうになったら分割する。
  - プロセスをまたぐ import の禁止（`no-restricted-imports`）: renderer から `electron`・main・preload（`env.d.ts` を除く）、main から renderer、preload から main・renderer、shared から `electron`・Node の標準モジュール・React・各プロセスのコード。
  - Promise を待たずに捨てるときは `void` を付ける（`@typescript-eslint/no-floating-promises`・`no-misused-promises`）。async 関数を、戻り値を使わない props（`onClick` など）や `setTimeout` にそのまま渡さず、`() => void f()` で包む。どちらも型情報を使うルールなので、lint には数秒余分にかかる。
  - `components/` から `window.photoCollection` を直接呼ばない（`no-restricted-syntax`）。メインプロセスとのやり取りはフック（`hooks/`）に置き、取得の手順そのものは `utils/thumbnailSource.ts` のように API を引数で受け取る純粋な関数にしてテストする。
- 型チェックは `strict` に加えて `noUncheckedIndexedAccess` を有効にしている（`tsconfig.node.json`・`tsconfig.web.json`）。配列や Record の要素は無い場合（`undefined`）がある型になるので、分割代入して `undefined` を確かめるか `?? 既定値` で扱う。範囲を確かめたあとで `!` を使うときは、なぜ必ずあるのかが分かるように書く。

### テスト

- Vitest を node 環境で使う。テストは対象ファイルの隣に `*.test.ts` として置く（`vitest.config.ts` の `include` は `src/**/*.test.ts`）。
- React のフックやコンポーネントは直接テストしない（jsdom は使わない）。判定や計算は React・Electron・DOM に依存しない純粋関数に切り出し、その関数をテストする。
- `electron` を import するモジュールは `vi.mock('electron', ...)` で差し替える（`vi.mock` はファイルのトップレベルに書く。Vitest 5 では入れ子にするとエラーになる）。ファイル操作は `os.tmpdir()` 配下の一時ディレクトリで行い、テストごとに削除する。
- 既知の不具合を固定する `it.fails` はテストの書き間違いでも成功扱いになるため、1つの `it.fails` には不具合を示すアサーションを1つだけ置く。E2E では `test.fail()` を同じように使う。
- ドライブレターや大文字小文字を区別しないファイル名など、Windows の挙動を前提にしたテストがあるため、CI は windows-latest で実行する。

#### E2E（`e2e/`）

- Playwright の Electron サポートで、ビルド済みのアプリ（`out/`）をテストごとに起動する。単体テストでは確かめられない画面の操作（キー操作、ビューワー、タブ、ZIP、永続化など）を対象にし、本数は少なく保つ。
- テストごとに一時フォルダへ、画像・サブフォルダ・ZIP を含むライブラリと `app-state.json` を生成する（`e2e/support/environment.ts`）。環境変数 `PCV_USER_DATA_DIR` で保存先（userData）をそこへ切り替えるため、開発時の設定（プロジェクトルートの `app-state.json`）やサムネイルキャッシュには触れない。この切り替えはパッケージ版では無効。
- 確認ダイアログは事前に用意した設定でオフにしてある。ネイティブダイアログを出す操作を試すときは、`evaluateInMain` で `dialog` を差し替える。
- メインプロセスで処理を動かすときは、`electronApp.evaluate` を直接呼ばずに `evaluateInMain`（`e2e/support/mainProcess.ts`）を使う。V8 の不具合で結果の Promise が GC に回収され、`Resulting promise was garbage collected` でテストが失敗することがあるため。やり直しても処理は1回しか実行されない。
- VS Code のターミナルなどでは `ELECTRON_RUN_AS_NODE` が設定されていて、そのままだと Electron が Node として起動してしまう。起動時にこの変数を取り除いている（`e2e/support/app.ts`）。
- メインプロセスで未処理の例外が起きると、Electron のエラーダイアログが出てアプリが終了しなくなり、テストはタイムアウトまで止まってしまう。そのため起動したアプリには、未処理の例外を標準エラーへ書き出させる処理を入れてある。テストの最後に1件でもあれば、そのテストを失敗にする（`e2e/support/test.ts` の `noMainProcessErrors`）。

### バージョン

上げ幅の決め方とリリースの流れは `.claude/rules/versioning.md` と `/release` に従う。このアプリには外から呼ばれる API がないため、互換性は「利用者から見た機能・操作」と「保存済みの設定（`app-state.json`）を引き継げるか」で判断する。バージョンはインストーラーのファイル名と、Windows の「インストールされているアプリ」の表示に使われる。

- **バージョンの記載箇所**: `package.json` の `version` と `package-lock.json`（2か所）。`npm version <バージョン> --no-git-tag-version` で書き換える（PR は squash マージされ、タグはマージ後の `master` のコミットに付けるため、`npm version` にコミットとタグを作らせない）。
- 前回のリリース以降の PR は `git log --first-parent --oneline v<前回のバージョン>..master` で一覧にする。
- 区分の補足（このアプリでの具体例）:
  - ブランチ名の prefix は目安にすぎない。たとえば #35（`fix/`）は既存の機能を削除したので MAJOR、#29（`fix/`）はキー操作を足したので MINOR に当たる。
  - **MAJOR**: キーやマウスの操作の意味の変更、保存済みの設定を引き継げない変更（自動の移行で引き継げるなら当たらない）、動作する Windows のバージョンの打ち切り、入れ直しが要る配布形式の変更も含む。
  - **MINOR**: 扱える画像・動画の形式の追加、`app-state.json` への項目の追加（その項目が無い既存のファイルも既定値で読めること）も含む。
  - **PATCH**: 配布物（インストーラー・`app.asar`）の中身が変わる依存関係の更新は、`devDependencies` にあっても実行時に同梱される Electron を含む。
  - **上げない**: 配布物の中身が変わらない開発用ツールの更新も含む。
- サムネイルのキャッシュが作り直されるだけの変更は MAJOR にしない（自動で生成し直され、失われるものが無いため）。新しいバージョンで保存した設定を古いバージョンで読めること（ダウングレード）は保証しないので、それが壊れる変更も MAJOR にしない。
- タグ `v<バージョン>` の push で `release.yml` がそのバージョンのリリースを作り、インストーラーを添付する。

## 未確定事項

- ClaudeProjectTemplate から取り込んだ PowerShell ツール向けのフック（`.claude/settings.json` の `"if": "PowerShell(git commit *)"` 等）が Claude Code 上で実際に発火するかは未確認。フックのスクリプト自体は CI の `claude-config` で bash 版・PowerShell 版とも検査している。
