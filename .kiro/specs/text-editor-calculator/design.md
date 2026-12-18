# Design Document

## Overview

Calculator Editor は、Calmemo の操作性(式を入力して Enter を押すと次の行に結果が出る)を再現する、ブラウザ上のテキストエディタ型電卓である。バックエンドを持たない静的な Web アプリとして実装する。

### 主要な設計判断

| 判断 | 内容 | 理由 |
|---|---|---|
| 言語・ビルド | TypeScript + esbuild(開発時のみ使用)。UI フレームワークは使わない | 画面は textarea とツールバーのみ。依存を最小にできる |
| ローカル完結 | 外部通信なし。ビルド成果物は `index.html` + 単一の `app.js`(IIFE、classic script)+ `style.css` | `file://` で `<script type="module">` を使うと CORS で読み込めないため、モジュールを使わない 1 本のスクリプトにまとめ、HTML をダブルクリックで開くだけで動作させる(要件 10) |
| エディタ部品 | 標準の `<textarea>` | 選択、コピー、元に戻す等(要件 1)をブラウザが提供する。自前実装は不要 |
| ロジックの分離 | 評価・整形・Enter 処理を DOM に依存しない純関数にする | プロパティベーステストで大量の入力を検証できる |
| 評価方式 | 再帰下降パーサで左から右へ畳み込む | 優先順位なし(要件 4.1)を最も単純に実現できる |
| 数値型 | JavaScript の `number`(倍精度) | 前提どおり。表示時に有効数字 15 桁へ丸める |
| Result Line の判別 | 隠れた状態を持たず、行のテキストだけから判別する | 結果行を編集・削除でき(要件 5.3)、保存・復元しても挙動が変わらない |

## Architecture

```mermaid
flowchart TD
  UI["UI 層 (main.ts)<br/>textarea / ツールバー / モード表示"]
  EH["EnterHandler<br/>handleEnter(state)"]
  LC["LineClassifier<br/>行の種別判定 / Previous Result 探索"]
  EV["Evaluator<br/>tokenize → parse+eval"]
  FM["ResultFormatter<br/>formatNumber"]
  ST["Storage / FileIO<br/>localStorage, ファイル保存・読込"]

  UI -->|keydown Enter| EH
  EH --> LC
  EH --> EV
  EH --> FM
  UI --> ST
```

- UI 層だけが DOM とブラウザ API に触れる。
- `EnterHandler` は「テキスト・カーソル位置・モード」を受け取り、「新しいテキスト・新しいカーソル位置」を返す純関数である。UI 層は keydown で Enter を検知し、`handleEnter` の戻り値が「処理した」場合のみ `preventDefault()` して textarea に反映する。
- 元に戻す操作(要件 1.2)を保つため、反映には `document.execCommand('insertText')` を使うか、`setRangeText` を使って textarea の履歴に残す。履歴に残せない環境では `setRangeText` で差分のみを書き換える。

### Enter 押下時の処理フロー

```mermaid
flowchart TD
  A[Enter 押下] --> B{モード}
  B -->|Text Mode| N[通常の改行]
  B -->|Calculation Mode| C{カーソル行は Expression Line か}
  C -->|いいえ| N
  C -->|はい| D{Continuation Line か}
  D -->|はい| E{Previous Result があるか}
  E -->|いいえ| ERR[エラーメッセージを結果行にする]
  E -->|はい| F[Previous Result + 行テキストを評価]
  D -->|いいえ| F2[行テキストを評価]
  F --> G{評価成功か}
  F2 --> G
  G -->|はい| H[数値のみの結果行を次の行に出力]
  G -->|いいえ| ERR
  H --> I[直後に Result Line があれば置換、なければ挿入]
  ERR --> I
  I --> J[カーソルを結果行の次の行へ]
```

## Components and Interfaces

### Evaluator(`evaluator.ts`)

```ts
export type EvalErrorKind =
  | 'syntax'        // 構文エラー(不正文字、オペランド欠落、括弧不一致)
  | 'divByZero'     // 0 除算
  | 'overflow';     // 結果が有限でない

export type EvalResult =
  | { ok: true; value: number }
  | { ok: false; error: EvalErrorKind };

export function evaluate(expression: string): EvalResult;
```

文法(左から右、優先順位なし):

```
expr    := unary ( op unary )*
op      := '+' | '-' | '*' | '/' | '¥' | '%' | '^'
unary   := '-' unary | primary
primary := number | '(' expr ')'
number  := digit+ ( '.' digit+ )?
```

- 前処理で全角の `＋ － ＊ ／ ￥ ％ ＾` と全角括弧、全角数字を半角へ正規化する。`\`(バックスラッシュ)は `¥` として扱う(要件 3.8、用語集)。
- 空白(半角スペース・タブ)はトークン化時に読み飛ばす。
- `expr` は左結合で畳み込む。`2+3*4` は `(2+3)*4 = 20`、`2^3^2` は `(2^3)^2 = 64` となる。
- `unary` の `-` は直後のオペランドにだけ結合する(例: `12*4/-(12+3)` は `48 / -15 = -3.2`)。
- 演算の定義:
  - `+ - *`: 通常の算術。
  - `/`: `a / b`(実数)。
  - `¥`: `Math.trunc(a / b)`。
  - `%`: JavaScript の `a % b`(符号は被除数に従う)。
  - `^`: `Math.pow(a, b)`。
- `/`、`¥`、`%` の右オペランドが 0 のとき `divByZero` を返す。
- 最終結果または途中結果が有限でないとき `overflow` を返す。`0^-1` など `Infinity` や `NaN` になるケースもここに含める。
- 数字・`.`・Operator・括弧・空白以外の文字、オペランド欠落、括弧の不一致は `syntax` を返す。

### ResultFormatter(`formatter.ts`)

```ts
export function formatNumber(value: number): string;
```

- `Object.is(value, -0)` のとき `"0"` を返す。
- `Number(value.toPrecision(15))` で有効数字 15 桁に丸め、`String()` で文字列化する。これにより整数に `.` は付かず、小数の末尾の 0 も付かない。
- 絶対値が非常に大きい、または小さい場合は `String()` が指数表記(例: `1e+21`)を返す。この表記は結果行として許容し、Previous Result として読み戻すときも `Number()` で解釈する。

```ts
export function formatError(kind: EvalErrorKind | 'noPrevious'): string;
```

エラーメッセージは先頭を `エラー: ` とする固定文言にする(例: `エラー: 0 で割れません`、`エラー: 式が正しくありません`、`エラー: 結果が大きすぎます`、`エラー: 直前の結果がありません`)。

### LineClassifier(`lineClassifier.ts`)

```ts
export type LineKind = 'expression' | 'continuation' | 'result' | 'error' | 'text';

export function isExpressionLine(line: string): boolean;
export function isContinuationLine(line: string): boolean;
export function isResultLine(line: string): boolean;   // 数値のみの行(指数表記を含む)
export function isErrorLine(line: string): boolean;    // 先頭が "エラー: " の行
export function findPreviousResult(lines: string[], lineIndex: number): number | null;
```

- **Expression Line**: 空白を除いて 1 文字以上あり、全角正規化後の全文字が「数字、`.`、Operator、括弧、空白」のいずれかである行。したがって「メモ」のような文章や Error Message の行は Expression Line にならず、Enter は通常の改行になる(要件 2.6)。
- **Continuation Line**: 先頭の空白を除いた最初の文字が Operator である Expression Line。ただし先頭が `-` の場合は、Previous Result が存在するときだけ Continuation Line とし、存在しないときは負の数で始まる通常の Expression Line とする(要件 5.4)。
- **Result Line**: 全体が 1 つの数値(符号、小数、指数表記を許容)である行。
- **Previous Result**: `lineIndex` より上の行を下から順に調べ、最初に見つかった Result Line の数値を返す。Error Message の行は読み飛ばす(要件 6.6)。見つからなければ `null`。

数値のみの行は Expression Line でもあるため、「結果行」か「入力した式」かの区別は、直前の行が Expression Line で、その直後にあるかどうかで決める(後述の置換規則)。

### EnterHandler(`enterHandler.ts`)

```ts
export type Mode = 'calculation' | 'text';

export interface EditorState {
  text: string;
  cursor: number;   // 文字オフセット(選択なしの位置)
  mode: Mode;
}

export interface EnterOutcome {
  handled: boolean;   // false のとき UI は通常の改行を行う
  text: string;
  cursor: number;
}

export function handleEnter(state: EditorState): EnterOutcome;
```

処理規則:

1. `mode` が `text` のとき `handled: false` を返す(要件 8.3)。
2. カーソルのある行が Expression Line でないとき `handled: false` を返す(要件 2.6)。
3. Continuation Line のとき、`findPreviousResult` で左辺を得る。`null` なら `noPrevious` のエラー行を結果とする。得られたら `String(previous) + 行テキスト` を評価する。
4. Expression Line はそのまま評価する。
5. 評価結果を `formatNumber` または `formatError` で 1 行の文字列にする。
6. カーソル行の直後の行が Result Line または Error Message 行であれば、その行を新しい結果で置き換える(要件 2.7)。そうでなければ、カーソル行の直後に新しい行として挿入する。
7. カーソル行のテキストは変更しない(要件 2.5)。カーソルは結果行の次の行の先頭へ移動する。次の行が存在しない場合は、末尾に改行を追加してそこへ移動する。

### ローカル完結の構成(要件 10)

- 配布物は `dist/` の 3 ファイル(`index.html`、`app.js`、`style.css`)。ユーザーは `index.html` をブラウザで開くだけで使う。Web サーバーは不要。
- `index.html` は `<script src="app.js"></script>`(classic script)と `<link rel="stylesheet" href="style.css">` だけを参照する。CDN、Web フォント、アナリティクス、外部画像は使わない。フォントは OS の等幅フォント(`monospace`)を指定する。
- ソースにはネットワーク API(`fetch`、`XMLHttpRequest`、`WebSocket`、`navigator.sendBeacon`、`EventSource`、`import()` による動的読込)を使わない。
- `index.html` に Content-Security-Policy の meta タグを入れ、`connect-src 'none'` を指定して、万一の外部通信もブラウザ側で遮断する。`default-src` は `'self'` を基本とし、`file://` で読み込めることを手動確認する。
- npm パッケージ(esbuild、Vitest、fast-check、TypeScript)は開発時のみ使用する。実行時の依存はない。
- 保存先は `localStorage` とユーザーが明示的にダウンロードしたファイルだけとする。

### UI 層(`main.ts`, `index.html`, `style.css`)

- `<textarea>`: 等幅フォント(`font-family: monospace`)、自動折り返しなし(要件 1.4)。
- ツールバー: 「開く」「保存」ボタン、モード切替(チェックボックスまたはトグルボタン)、現在のモード表示(`計算モード` / `テキストモード`)。起動時は `calculation`(要件 8.1, 8.2, 8.5)。
- モード切替はテキストに触れない(要件 8.4)。
- 保存: `Blob`(`text/plain;charset=utf-8`)と `<a download>` でダウンロードする(要件 9.1)。
- 開く: `<input type="file">` と `FileReader.readAsText(file, 'utf-8')`。失敗時は `alert` ではなく画面内のメッセージ領域に表示し、textarea は変更しない(要件 9.2, 9.5)。
- 自動保存: `input` イベントで `localStorage` の `calculator-editor:text` に保存し、起動時に復元する(要件 9.3, 9.4)。`localStorage` が使えない場合はエラーを握りつぶさず、メッセージ領域に表示して動作を継続する。

## Data Models

永続化するデータは編集テキスト 1 件のみ。

```ts
// localStorage
//   key:   "calculator-editor:text"
//   value: string (UTF-8 のプレーンテキスト、改行は \n)
```

- 結果行・エラー行は特別な属性を持たず、テキストの一部としてそのまま保存する。
- ファイルの内容も同じプレーンテキスト。改行コードは読込時に `\r\n` を `\n` に正規化する。

## Error Handling

| 状況 | 検出箇所 | 動作 |
|---|---|---|
| 構文エラー(不正文字、オペランド欠落、括弧不一致) | Evaluator | 結果行に `エラー: 式が正しくありません` |
| 0 除算(`/`、`¥`、`%`) | Evaluator | 結果行に `エラー: 0 で割れません` |
| 結果が有限でない | Evaluator | 結果行に `エラー: 結果が大きすぎます` |
| Previous Result なしで Continuation Line を評価 | EnterHandler | 結果行に `エラー: 直前の結果がありません` |
| ファイルをテキストとして読めない | UI 層 | メッセージ領域に表示し、エディタの内容は保持 |
| localStorage が使えない | UI 層 | メッセージ領域に表示し、編集は継続 |

エラー行は Previous Result として使われない(要件 6.6)。例外を投げる経路は設けず、Evaluator は常に `EvalResult` を返す。

## Testing Strategy

- **テストツール**: Vitest(単体・プロパティ、開発時のみ)と fast-check(プロパティベーステスト)。各プロパティは最低 100 回の反復で実行する(`fc.assert(..., { numRuns: 100 })` 以上)。
- **プロパティベーステスト**: Evaluator、ResultFormatter、EnterHandler の純関数を対象とする。各テストには `Feature: text-editor-calculator, Property N: ...` 形式のタグコメントを付ける。
- **単体テスト(例・境界値)**:
  - 要件 3.10、5.4: `12*4/-(12+3) = -3.2`、行頭 `-` の Previous Result 有無による解釈。
  - 要件 5.2: Previous Result なしの Continuation Line。
  - 要件 6.3: `1+`、`*2` の構文エラー。
  - 要件 6.4: `10^1000` のオーバーフロー。
  - 要件 7.4: `formatNumber(-0) === "0"`。
  - 要件 9.5: ファイル読込の失敗。
  - Calmemo のスクリーンショット例(`3+4 → 7`、`12-4+2 → 10`、`67¥2 → 33`、`2^8 → 256`)。
- **スモークテスト(UI)**: jsdom で textarea の存在、等幅フォント、初期モード、モード表示、モード切替でテキストが不変であることを確認する(要件 1.1〜1.4、5.3、8.1、8.2、8.4、8.5)。
- **結合テスト**: `localStorage` と `FileReader`・`Blob` をモックし、保存→復元の往復、ファイル読込、ダウンロード生成を確認する(要件 9.1〜9.4)。
- **静的検査(要件 10.1、10.2、10.4)**: テストでソースと `dist/index.html` を走査し、(a) ネットワーク API の使用がない、(b) `http://`、`https://`、`//` で始まる外部 URL の参照がない、(c) `<script type="module">` がない、ことを確認する。
- **手動確認**: ブラウザのネットワークを切断した状態で `index.html` をダブルクリックして開き、動作することと、開発者ツールの Network タブに通信が記録されないことを確認する(要件 10.1〜10.3)。Enter による結果挿入と、`Ctrl+Z` による元に戻しも合わせて確認する。

## Correctness Properties

*プロパティとは、システムのあらゆる有効な実行において成り立つべき性質である。人が読む仕様と、機械で検証できる正しさの保証をつなぐ。*

### Property 1: 四則演算の正しさ

*For any* 有限の数値 a、b と演算子 op ∈ {+, -, *}、および b ≠ 0 のときの `/` について、式 `a op b` の評価結果は、JavaScript での `a op b` と一致する。

**Validates: Requirements 3.1, 3.2, 3.3, 3.4**

### Property 2: 商と余りの関係

*For any* 整数 a と 0 でない整数 b について、`a¥b` の結果 q と `a%b` の結果 r は、q = trunc(a / b)、a = q × b + r、|r| < |b| を満たし、r は 0 でなければ a と同じ符号を持つ。

**Validates: Requirements 3.5, 3.6**

### Property 3: べき乗

*For any* 小さな整数の底 a と非負整数の指数 n(結果が有限になる範囲)について、`a^n` の評価結果は `Math.pow(a, n)` と一致する。

**Validates: Requirements 3.7**

### Property 4: 左から右への評価(参照モデルとの一致)

*For any* 括弧を含む(入れ子を含む)式の生成木について、Evaluator の結果は、括弧内を先に評価し、同じ階層の Operator を左から右へ順に畳み込む参照実装の結果と一致する。オペランドには整数と小数を含む。

**Validates: Requirements 3.9, 4.1, 4.2, 4.3**

### Property 5: 全角入力の同一視

*For any* 有効な式について、Operator と括弧と数字を全角に置き換えた式の評価結果は、元の式の評価結果と同一である。

**Validates: Requirements 3.8**

### Property 6: 空白の無視

*For any* 有効な式について、トークンの間(数値の途中を除く)に半角スペースとタブを任意に挿入しても、評価結果は変わらない。

**Validates: Requirements 3.11**

### Property 7: 括弧の不一致はエラー

*For any* 括弧を含む有効な式について、開き括弧または閉じ括弧を 1 つ取り除いた式の評価は `syntax` エラーを返す。

**Validates: Requirements 4.4**

### Property 8: 0 による除算はエラー

*For any* 有限の数値 a と演算子 op ∈ {/, ¥, %} について、式 `a op 0` の評価は `divByZero` エラーを返す。

**Validates: Requirements 6.1**

### Property 9: 許可されない文字はエラー

*For any* 許可された文字集合に含まれない文字を 1 つ以上含む文字列について、`evaluate` は `syntax` エラーを返す。

**Validates: Requirements 6.2**

### Property 10: 整形結果の精度

*For any* 有限の数値 x について、`Number(formatNumber(x))` は x と相対誤差 1e-14 以内で一致する。また `formatNumber(x)` の有効数字は 15 桁以内である。

**Validates: Requirements 7.1**

### Property 11: 整形結果の体裁

*For any* 有限の数値 x について、x が整数値なら `formatNumber(x)` は `.` を含まない。x が小数部を持つなら、`formatNumber(x)` は `0` で終わらない。

**Validates: Requirements 7.2, 7.3**

### Property 12: Enter による結果行の挿入

*For any* 結果が数値になる Expression Line を含むテキストと、そのカーソル位置、Calculation Mode について、`handleEnter` の戻り値は次を満たす。(a) カーソル行までの内容は元のテキストと同一である。(b) 直後の行は `formatNumber(結果)` と完全に一致する。(c) 新しいカーソルは結果行の次の行の先頭にある。結果がエラーになる Expression Line の場合は、(b) の行が `エラー: ` で始まる Error Message になる。

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 6.5**

### Property 13: Enter の冪等性(結果行の置換)

*For any* Expression Line を含むテキストについて、その行で `handleEnter` を適用した後、カーソルを同じ式の行に戻して再度 `handleEnter` を適用しても、テキストは 1 回目の適用後と同一である(結果行が増えない)。

**Validates: Requirements 2.7**

### Property 14: 通常の改行になる場合

*For any* テキストとカーソル位置について、(a) mode が Text Mode のとき、または (b) カーソル行が Expression Line でないとき、`handleEnter` は `handled: false` を返し、テキストを変更しない。

**Validates: Requirements 2.6, 8.3**

### Property 15: 継続行は直前の結果を左辺にする

*For any* 数値の Result Line と、Operator で始まる右辺の文字列 rest(先頭が `-` の場合を含む)について、Result Line の値を R とするとき、その下の Continuation Line `rest` の評価結果は、式 `R rest` の評価結果と一致する。

**Validates: Requirements 5.1**

### Property 16: エラー行は直前の結果にならない

*For any* 数値の Result Line の後ろに Error Message の行が 0 行以上続くテキストについて、その後ろの Continuation Line の評価は、Error Message の行ではなく、最も近い数値の Result Line を左辺に使う。

**Validates: Requirements 6.6**
