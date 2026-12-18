# Implementation Plan: テキストエディタ型電卓アプリ

## Overview

TypeScript で、評価ロジック(Evaluator、ResultFormatter、LineClassifier、EnterHandler)を DOM に依存しない純関数として先に実装し、その後に textarea ベースの UI を接続する。成果物は Web サーバー不要で `index.html` を直接開いて動作する `dist/`(`index.html`、`app.js`、`style.css`)とし、外部通信は一切行わない。`*` 付きのタスクは任意(テスト関連)。

## Notes

- `*` 付きのタスクは任意で、スキップしても基本機能は実装できる。
- 各プロパティテストは fast-check で 100 回以上の反復を行い、`Feature: text-editor-calculator, Property N: ...` のタグコメントを付ける。
- 実行時の依存は持たない。npm パッケージは開発時のみ使用する。

## Tasks

- [x] 1. プロジェクトの初期化とビルド構成
  - [x] 1.1 開発環境を用意する
    - `package.json`、`tsconfig.json` を作成し、TypeScript、esbuild、Vitest、fast-check を開発依存に追加する
    - `src/` 配下にモジュール(`evaluator.ts`、`formatter.ts`、`lineClassifier.ts`、`enterHandler.ts`、`main.ts`)の置き場所を用意し、`npm test` で Vitest が単発実行(`vitest --run`)されるようにする
    - _Requirements: 10.2_
  - [x] 1.2 `dist/` を生成するビルドスクリプトを作る
    - esbuild で `src/main.ts` を単一の IIFE `dist/app.js` にバンドルする(ES モジュールは使わない)
    - `index.html` と `style.css` を `dist/` にコピーするビルドスクリプトを `package.json` に追加する
    - _Requirements: 10.2, 10.3_

- [x] 2. Evaluator の実装
  - [x] 2.1 エラー型と入力の正規化・トークン化を実装する
    - `EvalErrorKind`、`EvalResult` を `evaluator.ts` に定義する
    - 全角の `＋ － ＊ ／ ￥ ％ ＾`、全角括弧、全角数字を半角に正規化し、`\` を `¥` として扱う
    - 半角スペースとタブを読み飛ばし、許可されない文字を `syntax` エラーにするトークナイザを実装する
    - _Requirements: 3.8, 3.9, 3.11, 6.2_
  - [x] 2.2 パーサと評価を実装する
    - 文法 `expr := unary (op unary)*`、`unary := '-' unary | primary`、`primary := number | '(' expr ')'` の再帰下降パーサで、左から右へ畳み込む
    - `+ - * /`、商(`Math.trunc(a / b)`)、余り(JavaScript の `%`)、べき乗(`Math.pow`)を実装する
    - 括弧の不一致とオペランド欠落を `syntax`、`/`・`¥`・`%` の右オペランド 0 を `divByZero`、有限でない結果を `overflow` として返す
    - 例外を投げず常に `EvalResult` を返す
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.10, 4.1, 4.2, 4.3, 4.4, 6.1, 6.3, 6.4_
  - [ ]* 2.3 四則演算のプロパティテストを書く
    - **Property 1: 四則演算の正しさ**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4**
  - [ ]* 2.4 商と余りのプロパティテストを書く
    - **Property 2: 商と余りの関係**
    - **Validates: Requirements 3.5, 3.6**
  - [ ]* 2.5 べき乗のプロパティテストを書く
    - **Property 3: べき乗**
    - **Validates: Requirements 3.7**
  - [ ]* 2.6 左から右への評価のプロパティテストを書く
    - **Property 4: 左から右への評価(参照モデルとの一致)**
    - 括弧(入れ子を含む)を含む式の生成木から式文字列と参照実装の結果を作って比較する
    - **Validates: Requirements 3.9, 4.1, 4.2, 4.3**
  - [ ]* 2.7 全角入力の同一視のプロパティテストを書く
    - **Property 5: 全角入力の同一視**
    - **Validates: Requirements 3.8**
  - [ ]* 2.8 空白無視のプロパティテストを書く
    - **Property 6: 空白の無視**
    - **Validates: Requirements 3.11**
  - [ ]* 2.9 括弧不一致のプロパティテストを書く
    - **Property 7: 括弧の不一致はエラー**
    - **Validates: Requirements 4.4**
  - [ ]* 2.10 0 除算のプロパティテストを書く
    - **Property 8: 0 による除算はエラー**
    - **Validates: Requirements 6.1**
  - [ ]* 2.11 不正文字のプロパティテストを書く
    - **Property 9: 許可されない文字はエラー**
    - **Validates: Requirements 6.2**
  - [ ]* 2.12 Evaluator の単体テストを書く
    - `12*4/-(12+3) = -3.2`、`3+4 = 7`、`12-4+2 = 10`、`67¥2 = 33`、`2^8 = 256`
    - `1+` と `*2` の構文エラー、`10^1000` のオーバーフロー
    - _Requirements: 3.10, 6.3, 6.4_

- [x] 3. ResultFormatter の実装
  - [x] 3.1 `formatNumber` と `formatError` を実装する
    - `formatNumber`: 負のゼロを `"0"`、`Number(value.toPrecision(15))` で有効数字 15 桁に丸めて文字列化する
    - `formatError`: `syntax`、`divByZero`、`overflow`、`noPrevious` に対応する `エラー: ` で始まる固定文言を返す
    - _Requirements: 6.5, 7.1, 7.2, 7.3, 7.4_
  - [ ]* 3.2 整形結果の精度のプロパティテストを書く
    - **Property 10: 整形結果の精度**
    - **Validates: Requirements 7.1**
  - [ ]* 3.3 整形結果の体裁のプロパティテストを書く
    - **Property 11: 整形結果の体裁**
    - **Validates: Requirements 7.2, 7.3**
  - [ ]* 3.4 ResultFormatter の単体テストを書く
    - `formatNumber(-0) === "0"`、`formatNumber(0.1 + 0.2) === "0.3"`、指数表記になる大きな値
    - _Requirements: 7.4_

- [x] 4. チェックポイント: Evaluator と ResultFormatter
  - すべてのテストが通ることを確認し、疑問点があればユーザーに確認する。

- [x] 5. LineClassifier の実装
  - [x] 5.1 行の種別判定と Previous Result 探索を実装する
    - `isExpressionLine`、`isContinuationLine`、`isResultLine`、`isErrorLine`、`findPreviousResult` を `lineClassifier.ts` に実装する
    - 行頭の `-` は Previous Result が存在するときだけ Continuation Line とする
    - `findPreviousResult` は Error Message の行を読み飛ばし、最も近い数値の Result Line を返す
    - _Requirements: 5.1, 5.4, 6.6, 2.6_
  - [ ]* 5.2 LineClassifier の単体テストを書く
    - 文章行・Error Message 行が Expression Line にならないこと、行頭 `-` の Previous Result 有無による解釈
    - _Requirements: 2.6, 5.4_

- [x] 6. EnterHandler の実装
  - [x] 6.1 `handleEnter` を実装する
    - Text Mode と非 Expression Line では `handled: false` を返す
    - Continuation Line は Previous Result を左辺にして評価し、Previous Result がなければ `noPrevious` のエラー行を結果とする
    - 直後の行が Result Line または Error Message 行なら置換し、そうでなければ挿入する
    - 式の行は変更せず、カーソルを結果行の次の行の先頭へ移動する(次の行がなければ末尾に改行を追加する)
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 5.1, 5.2, 6.5, 8.3_
  - [ ]* 6.2 結果行の挿入のプロパティテストを書く
    - **Property 12: Enter による結果行の挿入**
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 6.5**
  - [ ]* 6.3 Enter の冪等性のプロパティテストを書く
    - **Property 13: Enter の冪等性(結果行の置換)**
    - **Validates: Requirements 2.7**
  - [ ]* 6.4 通常の改行になる場合のプロパティテストを書く
    - **Property 14: 通常の改行になる場合**
    - **Validates: Requirements 2.6, 8.3**
  - [ ]* 6.5 継続行のプロパティテストを書く
    - **Property 15: 継続行は直前の結果を左辺にする**
    - **Validates: Requirements 5.1**
  - [ ]* 6.6 エラー行の扱いのプロパティテストを書く
    - **Property 16: エラー行は直前の結果にならない**
    - **Validates: Requirements 6.6**
  - [ ]* 6.7 EnterHandler の単体テストを書く
    - Previous Result なしの Continuation Line がエラー行になること
    - `3+4` の Enter → 次の行に `7`、さらに `+3` の Enter → `10`
    - 最終行で Enter したときに末尾へ改行が追加されること
    - _Requirements: 2.2, 2.3, 5.1, 5.2_

- [x] 7. チェックポイント: 評価ロジック全体
  - すべてのテストが通ることを確認し、疑問点があればユーザーに確認する。

- [x] 8. UI の実装と結線
  - [x] 8.1 `index.html` と `style.css` を作成する
    - `<textarea>`、ツールバー(開く、保存、モード切替、現在のモード表示)、メッセージ領域を配置する
    - `<script src="app.js">`(classic script)と `style.css` だけを参照し、外部 URL を含めない
    - CSP の meta タグで `connect-src 'none'` を指定する
    - 等幅フォント(`monospace`)を指定し、折り返しなしにする
    - _Requirements: 1.1, 1.4, 8.1, 8.5, 10.1, 10.2_
  - [x] 8.2 `main.ts` で Enter キーと `handleEnter` を結線する
    - keydown の Enter で `handleEnter` を呼び、`handled` のときだけ `preventDefault()` して textarea に反映する
    - 元に戻す操作の履歴を保つよう、`insertText` または `setRangeText` で差分だけを反映する
    - _Requirements: 1.2, 1.3, 2.1, 2.2, 2.3_
  - [x] 8.3 モード切替を実装する
    - 起動時は Calculation Mode とし、切替操作でモードと表示だけを更新する(テキストは変更しない)
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_
  - [x] 8.4 ファイルの保存と読み込みを実装する
    - 保存は `Blob`(UTF-8、`text/plain`)と `<a download>` で行う
    - 読み込みは `FileReader.readAsText(file, 'utf-8')` で行い、`\r\n` を `\n` に正規化する
    - 読み込みに失敗したらメッセージ領域に表示し、エディタの内容は変更しない
    - _Requirements: 9.1, 9.2, 9.5_
  - [x] 8.5 localStorage への自動保存と起動時の復元を実装する
    - `input` イベントでキー `calculator-editor:text` に保存し、起動時に復元する
    - localStorage が使えない場合はメッセージ領域に表示して編集を継続する
    - _Requirements: 9.3, 9.4, 10.4_
  - [ ]* 8.6 UI のスモークテストと結合テストを書く
    - jsdom で textarea、等幅フォント、初期モード、モード表示、モード切替でテキストが不変であることを確認する
    - localStorage、FileReader、Blob をモックし、保存と復元の往復、ファイル読込、読込失敗時の保持を確認する
    - _Requirements: 1.1, 1.4, 5.3, 8.1, 8.2, 8.4, 8.5, 9.1, 9.2, 9.3, 9.4, 9.5_
  - [ ]* 8.7 ローカル完結の静的検査テストを書く
    - ソースにネットワーク API(`fetch`、`XMLHttpRequest`、`WebSocket`、`sendBeacon`、`EventSource`、動的 `import()`)がないこと
    - `dist/index.html` に外部 URL(`http://`、`https://`、`//`)と `type="module"` がないこと
    - _Requirements: 10.1, 10.2, 10.3_

- [x] 9. 最終チェックポイント
  - すべてのテストとビルドが通ることを確認する。ネットワークを切断した状態で `dist/index.html` を直接開いて動作することを、ユーザーに手動確認してもらう。

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1"] },
    { "id": 2, "tasks": ["2.2", "3.1", "8.1"] },
    { "id": 3, "tasks": ["2.3", "2.4", "2.5", "2.6", "2.7", "2.8", "2.9", "2.10", "2.11", "2.12", "3.2", "3.3", "3.4", "5.1"] },
    { "id": 4, "tasks": ["4", "5.2", "6.1"] },
    { "id": 5, "tasks": ["6.2", "6.3", "6.4", "6.5", "6.6", "6.7", "8.2"] },
    { "id": 6, "tasks": ["7", "8.3", "8.4", "8.5"] },
    { "id": 7, "tasks": ["8.6", "8.7"] },
    { "id": 8, "tasks": ["9"] }
  ]
}
```
