# Requirements Document

## Introduction

本仕様は、電卓ソフト「Calmemo」(Vector 新着ソフトレビュー掲載)の操作性をベースにした、テキストエディタ型の電卓アプリ(以下 Calculator Editor)を定義する。Calculator Editor はブラウザで動作する Web アプリであり、HTML/JavaScript(または TypeScript)で実装する。外部アクセスは行わず、ローカル環境(ユーザーの PC 上)だけで実行する。

ユーザーはメモ帳のようなテキストエディタ上に計算式を入力し、Enter キーを押すと、その行の次の行に計算結果が表示される。直前の計算結果は、次の行の先頭に演算子と数値を入力するだけで再利用できる(例: 結果「2」の次の行に「+3」と入力して Enter で「5」)。計算式、計算結果、通常の文章は同じ文書内に混在して残る。

利用できる演算子は、加算(+)、減算(-)、乗算(*)、除算(/)、商(¥)、余り(%)、べき乗(^)の 7 種類に限定する。Calmemo にある変数、関数、論理演算、ビットシフト、大小比較、16/8/2 進数、日付/時刻計算、一括計算/ループは対象外とする。

### 前提(Calmemo に倣って採用した決定事項)

- 演算子に優先順位は設けず、左から右へ順に計算する。計算順序を変えたい場合は括弧で囲む。
- 商(¥)は除算結果を 0 方向へ切り捨てた整数とする。余り(%)の符号は被除数に従う。
- 数値は倍精度浮動小数点数で扱い、表示は有効数字 15 桁までとする。

## Glossary

- **Calculator Editor**: 本仕様で開発する、テキストエディタ型の電卓 Web アプリ全体。
- **Editor**: Calculator Editor 内の複数行テキスト編集領域。
- **Line**: Editor 内の改行で区切られた 1 行分のテキスト。
- **Expression**: 数値、演算子、括弧からなる計算式。
- **Expression Line**: Expression として評価できる Line。
- **Result Line**: Calculator Editor が Expression の評価結果を表示するために挿入する Line。
- **Evaluator**: Expression を評価して数値またはエラーを返す Calculator Editor の構成要素。
- **Operator**: 加算(+)、減算(-)、乗算(*)、除算(/)、商(¥)、余り(%)、べき乗(^)のいずれか。
- **Quotient Operator**: 商を求める演算子 ¥(円記号またはバックスラッシュの入力を許容する)。
- **Previous Result**: カーソルのある Line より上にある、最も近い Result Line の数値。
- **Continuation Line**: 先頭の空白を除いた最初の文字が Operator である Expression Line。Previous Result を左辺とみなす。
- **Calculation Mode**: Enter キーで計算を実行する動作状態。
- **Text Mode**: Enter キーを通常の改行としてのみ扱う動作状態。
- **Error Message**: 評価に失敗した場合に Result Line へ表示する、原因を示す文字列。
- **Comment Line**: 先頭の文字が「#」である Line。

## Requirements

### Requirement 1: テキスト編集

**User Story:** ユーザーとして、メモ帳のようなテキストエディタ上で自由に文字を入力・編集したい。そうすれば、計算式と文章を同じ画面に残せる。

#### Acceptance Criteria

1. THE Calculator Editor SHALL 複数行のテキスト入力を受け付ける Editor を表示する。
2. THE Editor SHALL カーソル移動、テキスト選択、コピー、切り取り、貼り付け、元に戻す操作をサポートする。
3. WHEN ユーザーが Editor に文字を入力する, THE Editor SHALL カーソル位置にその文字を挿入する。
4. THE Calculator Editor SHALL 等幅フォントで Editor を表示する。

### Requirement 2: Enterによる計算実行

**User Story:** ユーザーとして、式を入力して Enter を押すだけで次の行に結果を見たい。そうすれば、電卓のボタン操作なしに素早く計算できる。

#### Acceptance Criteria

1. WHILE Calculator Editor が Calculation Mode である, WHEN ユーザーが Expression Line 上で Enter キーを押す, THE Evaluator SHALL その Expression を評価する。
2. WHEN Evaluator が数値を返す, THE Calculator Editor SHALL Enter キーを押した Expression Line の次の行に、その数値のみを Result Line として挿入する。
3. THE Calculator Editor SHALL Result Line に「=」などの接頭辞や説明文を付けず、数値のみを表示する。
4. WHEN Calculator Editor が Result Line を挿入する, THE Calculator Editor SHALL カーソルを Result Line の直後の Line に移動する。
5. THE Calculator Editor SHALL 評価後も Expression Line のテキストを変更しない。
6. WHILE Calculator Editor が Calculation Mode である, WHEN ユーザーが Expression Line ではない Line 上で Enter キーを押す, THE Editor SHALL 通常の改行を挿入する。
7. WHEN ユーザーが、Calculator Editor が作成した Result Line をすでに直後に持つ Expression Line 上で Enter キーを押す, THE Calculator Editor SHALL その Result Line を新しい結果で置き換える。

### Requirement 3: 演算子

**User Story:** ユーザーとして、指定された 7 種類の演算子で計算したい。そうすれば、四則演算に加えて商・余り・べき乗も使える。

#### Acceptance Criteria

1. WHEN Expression が演算子 + を含む, THE Evaluator SHALL 左オペランドと右オペランドの和を返す。
2. WHEN Expression が演算子 - を含む, THE Evaluator SHALL 左オペランドと右オペランドの差を返す。
3. WHEN Expression が演算子 * を含む, THE Evaluator SHALL 左オペランドと右オペランドの積を返す。
4. WHEN Expression が演算子 / を含む, THE Evaluator SHALL 左オペランドを右オペランドで割った結果を実数で返す。
5. WHEN Expression が Quotient Operator を含む, THE Evaluator SHALL 左オペランドを右オペランドで割り、0 方向へ切り捨てた結果を返す。
6. WHEN Expression が演算子 % を含む, THE Evaluator SHALL 左オペランドを右オペランドで割った余りを、左オペランドの符号で返す。
7. WHEN Expression が演算子 ^ を含む, THE Evaluator SHALL 左オペランドの右オペランド乗を返す。
8. WHERE ユーザーが全角文字の ＋、－、＊、／、￥、％、＾ を入力する, THE Evaluator SHALL それぞれを対応する半角の Operator として扱う。
9. THE Evaluator SHALL オペランドとして整数および小数点を含む小数を受け付ける。
10. THE Evaluator SHALL 数値または括弧の直前に付いたマイナス記号を、負のオペランドを表す符号として受け付ける(例: 「12*4/-(12+3)」は -3.2)。
11. THE Evaluator SHALL Expression のトークン間にある半角スペースとタブを無視する。

### Requirement 4: 評価順序と括弧

**User Story:** ユーザーとして、演算子の優先順位を意識せず左から順に計算させたい。そうすれば、Calmemo と同じ感覚で式を書ける。

#### Acceptance Criteria

1. THE Evaluator SHALL Operator 間の優先順位を設けず、左から右へ順に Operator を適用する。
2. WHEN Expression が括弧を含む, THE Evaluator SHALL 括弧内の部分式を先に評価する。
3. WHEN 括弧が入れ子になっている, THE Evaluator SHALL 最も内側の括弧内の部分式を先に評価する。
4. IF Expression の括弧が対応していない, THEN THE Evaluator SHALL エラーを返す。

### Requirement 5: 直前結果の再利用

**User Story:** ユーザーとして、直前の計算結果に続けて式を書きたい。そうすれば、結果を再入力せずに計算を連鎖できる。

#### Acceptance Criteria

1. WHILE Calculator Editor が Calculation Mode である, WHEN ユーザーが Continuation Line 上で Enter キーを押す, THE Evaluator SHALL Previous Result の後ろに Continuation Line のテキストを続けた Expression を評価する。
2. IF Continuation Line が評価され、かつ Previous Result が存在しない, THEN THE Calculator Editor SHALL Error Message を含む Result Line を挿入する。
3. THE Calculator Editor SHALL Result Line を、ユーザーが編集・削除できる通常のテキストとして扱う。
4. WHEN ユーザーが行頭にマイナス記号を入力する, THE Evaluator SHALL Previous Result が存在する場合はその Line を Continuation Line として扱い、存在しない場合は負の数として扱う。

### Requirement 6: エラー表示

**User Story:** ユーザーとして、不正な式や計算できない式のときに原因が分かるメッセージを見たい。そうすれば、入力を直せる。

#### Acceptance Criteria

1. IF 演算子 /、Quotient Operator、または演算子 % の右オペランドが 0 である, THEN THE Evaluator SHALL 0 除算エラーを返す。
2. IF Expression が数字、小数点、Operator、括弧、半角スペース、タブ以外の文字を含む, THEN THE Evaluator SHALL 構文エラーを返す。
3. IF Expression に必要なオペランドを持たない Operator がある, THEN THE Evaluator SHALL 構文エラーを返す。
4. IF 評価結果が有限の数値ではない, THEN THE Evaluator SHALL オーバーフローエラーを返す。
5. WHEN Evaluator がエラーを返す, THE Calculator Editor SHALL Expression Line の直後の Line に Error Message を含む Result Line を挿入する。
6. THE Calculator Editor SHALL Error Message を Previous Result として使用しない。

### Requirement 7: 結果の表示形式

**User Story:** ユーザーとして、結果が見やすい形式で表示されてほしい。そうすれば、桁数の多い値でも読み取れる。

#### Acceptance Criteria

1. THE Calculator Editor SHALL 結果を有効数字 15 桁以内に丸めて表示する。
2. WHEN 結果が整数値である, THE Calculator Editor SHALL 小数点を付けずに結果を表示する。
3. WHEN 結果が小数部を持つ, THE Calculator Editor SHALL 小数点以下の末尾の 0 を除いて結果を表示する。
4. THE Calculator Editor SHALL 負のゼロの結果を 0 と表示する。

### Requirement 8: モード切替

**User Story:** ユーザーとして、電卓機能のオン/オフを切り替えたい。そうすれば、通常のテキストエディタとしても使える。

#### Acceptance Criteria

1. THE Calculator Editor SHALL Calculation Mode と Text Mode を切り替える操作部品を提供する。
2. THE Calculator Editor SHALL Calculation Mode で起動する。
3. WHILE Calculator Editor が Text Mode である, WHEN ユーザーが Enter キーを押す, THE Editor SHALL Expression を評価せずに通常の改行を挿入する。
4. WHEN ユーザーが Calculation Mode と Text Mode を切り替える, THE Calculator Editor SHALL Editor の既存のテキストを変更しない。
5. THE Calculator Editor SHALL 現在のモードを表示する。

### Requirement 9: 保存と復元

**User Story:** ユーザーとして、書いた内容を保存して後で開きたい。そうすれば、計算メモを残せる。

#### Acceptance Criteria

1. WHEN ユーザーが保存操作を選ぶ, THE Calculator Editor SHALL Editor のテキストを UTF-8 のテキストファイルとしてダウンロードする。
2. WHEN ユーザーが開く操作を選んでテキストファイルを選択する, THE Calculator Editor SHALL ファイルの内容を Editor に読み込む。
3. WHEN Editor のテキストが変更される, THE Calculator Editor SHALL そのテキストをブラウザの localStorage に保存する。
4. WHEN Calculator Editor が起動する, THE Calculator Editor SHALL localStorage に Editor のテキストがあればそれを復元する。
5. IF 選択されたファイルをテキストとして読み込めない, THEN THE Calculator Editor SHALL エラーメッセージを表示し、Editor の既存のテキストを保持する。

### Requirement 10: ローカル完結の実行

**User Story:** ユーザーとして、アプリをネットワークに接続せず自分の PC 上だけで動かしたい。そうすれば、入力した計算メモが外部に送信されない。

#### Acceptance Criteria

1. THE Calculator Editor SHALL 外部ネットワークへの通信を一切行わない。
2. THE Calculator Editor SHALL 実行に必要なスクリプト、スタイル、フォントなどのすべてのリソースを、配布物に含めてローカルから読み込む。
3. THE Calculator Editor SHALL Web サーバーを使わず、配布物の HTML ファイルをブラウザで直接開くだけで動作する。
4. THE Calculator Editor SHALL Editor のテキストをユーザーの PC 内(ブラウザの localStorage とユーザーが保存したファイル)以外に保存しない。

### Requirement 11: コメント行

**User Story:** ユーザーとして、「#」で始まる行をコメントとして書きたい。そうすれば、計算に影響させずに説明を残せる。

#### Acceptance Criteria

1. THE Calculator Editor SHALL 先頭の文字が「#」である Line を Comment Line として扱う。
2. WHILE Calculator Editor が Calculation Mode である, WHEN ユーザーが Comment Line 上で Enter キーを押す, THE Editor SHALL Expression を評価せずに通常の改行を挿入する。
3. THE Calculator Editor SHALL Previous Result を探す際に Comment Line を読み飛ばす。
4. THE Calculator Editor SHALL Comment Line を Expression Line、Result Line、Error Message のいずれとしても扱わない。

### Requirement 12: 行の色分け表示

**User Story:** ユーザーとして、コメント、式、答えを色で見分けたい。そうすれば、メモの内容を読み取りやすい。

#### Acceptance Criteria

1. THE Calculator Editor SHALL Editor 内の Line を、式、答え、エラー、コメント、その他の種別ごとに異なる文字色で表示する。
2. THE Calculator Editor SHALL 式(Continuation Line を含む)を水色、答えを黄色の太字、Error Message を赤、Comment Line を緑の斜体、その他の Line を白で表示する。
3. THE Calculator Editor SHALL 直前の Line が式である場合に限り、数値のみの Line を答えとして表示する。
4. WHEN Editor のテキストが変更される, THE Calculator Editor SHALL 色分け表示を更新する。
5. THE Calculator Editor SHALL 色分け表示を行っても Editor のテキストを変更しない。
