export type EvalErrorKind =
  | 'syntax' // 構文エラー(不正文字、オペランド欠落、括弧不一致)
  | 'divByZero' // 0 除算
  | 'overflow'; // 結果が有限でない

export type EvalResult =
  | { ok: true; value: number }
  | { ok: false; error: EvalErrorKind };

export type Operator = '+' | '-' | '*' | '/' | '¥' | '%' | '^';

export type Token =
  | { type: 'number'; value: number }
  | { type: 'op'; op: Operator }
  | { type: 'lparen' }
  | { type: 'rparen' };

export type TokenizeResult =
  | { ok: true; tokens: Token[] }
  | { ok: false; error: 'syntax' };

const FULL_WIDTH_MAP: Readonly<Record<string, string>> = {
  '＋': '+',
  '－': '-',
  '＊': '*',
  '／': '/',
  '￥': '¥',
  '％': '%',
  '＾': '^',
  '（': '(',
  '）': ')',
  '\\': '¥',
};

/**
 * 全角の演算子・括弧・数字を半角に正規化し、`\` を `¥` に置き換える。
 * @param input 正規化前の文字列
 * @returns 正規化後の文字列
 */
export function normalize(input: string): string {
  let out = '';
  for (const ch of input) {
    const mapped = FULL_WIDTH_MAP[ch];
    if (mapped !== undefined) {
      out += mapped;
      continue;
    }
    const code = ch.codePointAt(0) as number;
    // 全角数字 ０-９ (U+FF10-U+FF19)
    if (code >= 0xff10 && code <= 0xff19) {
      out += String.fromCharCode(code - 0xff10 + 0x30);
      continue;
    }
    out += ch;
  }
  return out;
}

/**
 * 1 文字が半角数字 (0-9) かどうかを判定する。
 * @param ch 判定する 1 文字。範囲外アクセスで得た undefined も許容する
 * @returns 半角数字なら true、それ以外は false
 */
function isDigit(ch: string | undefined): boolean {
  return ch !== undefined && ch >= '0' && ch <= '9';
}

const OPERATORS = '+-*/¥%^';

/**
 * 式をトークン列に分割する。半角スペースとタブは読み飛ばす。
 * 許可されない文字や不正な数値表記は `syntax` エラーとする。例外は投げない。
 * @param expression 分割対象の式
 * @returns 成功時は ok: true とトークン列、失敗時は ok: false と error: 'syntax'
 */
export function tokenize(expression: string): TokenizeResult {
  const text = normalize(expression);
  const tokens: Token[] = [];
  let i = 0;

  while (i < text.length) {
    const ch = text[i];

    if (ch === ' ' || ch === '\t') {
      i++;
      continue;
    }

    if (isDigit(ch)) {
      let j = i;
      while (isDigit(text[j])) j++;
      if (text[j] === '.') {
        j++;
        if (!isDigit(text[j])) return { ok: false, error: 'syntax' };
        while (isDigit(text[j])) j++;
      }
      tokens.push({ type: 'number', value: Number(text.slice(i, j)) });
      i = j;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    if (OPERATORS.includes(ch)) {
      tokens.push({ type: 'op', op: ch as Operator });
      i++;
      continue;
    }

    // 許可されない文字(単独の '.' を含む)
    return { ok: false, error: 'syntax' };
  }

  return { ok: true, tokens };
}

class SyntaxFail extends Error {}

/**
 * 2 項演算を 1 回適用する。
 * @param op 演算子
 * @param a 左オペランド
 * @param b 右オペランド
 * @returns 成功時は ok: true と演算結果。0 除算なら divByZero、結果が有限でなければ overflow
 */
function applyOp(op: Operator, a: number, b: number): EvalResult {
  if ((op === '/' || op === '¥' || op === '%') && b === 0) {
    return { ok: false, error: 'divByZero' };
  }
  let value: number;
  switch (op) {
    case '+':
      value = a + b;
      break;
    case '-':
      value = a - b;
      break;
    case '*':
      value = a * b;
      break;
    case '/':
      value = a / b;
      break;
    case '¥':
      value = Math.trunc(a / b);
      break;
    case '%':
      value = a % b;
      break;
    case '^':
      value = Math.pow(a, b);
      break;
  }
  if (!Number.isFinite(value)) return { ok: false, error: 'overflow' };
  return { ok: true, value };
}

/**
 * 式を左から右へ(優先順位なしで)評価する。例外は投げず、常に EvalResult を返す。
 * 構文エラーは意味エラー(0 除算・オーバーフロー)より優先する。
 * @param expression 評価する式
 * @returns 成功時は ok: true と計算結果、失敗時は ok: false とエラー種別
 */
export function evaluate(expression: string): EvalResult {
  const tokenized = tokenize(expression);
  if (!tokenized.ok) return { ok: false, error: 'syntax' };
  const tokens = tokenized.tokens;
  let pos = 0;
  let semanticError: EvalErrorKind | null = null;

  /**
   * 意味エラーを記録する。最初に発生したものだけを保持する。
   * @param kind 記録するエラー種別
   * @returns なし
   */
  const fail = (kind: EvalErrorKind): void => {
    if (semanticError === null) semanticError = kind;
  };

  /**
   * 式全体 (単項の並びと演算子) を左から右へ評価する。
   * @returns 評価結果。意味エラー発生後は NaN
   */
  const parseExpr = (): number => {
    let acc = parseUnary();
    for (;;) {
      const t = tokens[pos];
      if (t === undefined || t.type !== 'op') return acc;
      pos++;
      const rhs = parseUnary();
      if (semanticError !== null) {
        acc = NaN;
        continue;
      }
      const r = applyOp(t.op, acc, rhs);
      if (r.ok) {
        acc = r.value;
      } else {
        fail(r.error);
        acc = NaN;
      }
    }
  };

  /**
   * 単項マイナスを処理し、続く要素を評価する。
   * @returns 評価結果
   */
  const parseUnary = (): number => {
    const t = tokens[pos];
    if (t !== undefined && t.type === 'op' && t.op === '-') {
      pos++;
      return -parseUnary();
    }
    return parsePrimary();
  };

  /**
   * 数値または括弧式を評価する。
   * @returns 評価結果。構文が不正な場合は SyntaxFail を投げる
   */
  const parsePrimary = (): number => {
    const t = tokens[pos];
    if (t === undefined) throw new SyntaxFail();
    if (t.type === 'number') {
      pos++;
      if (!Number.isFinite(t.value)) fail('overflow');
      return t.value;
    }
    if (t.type === 'lparen') {
      pos++;
      const v = parseExpr();
      const close = tokens[pos];
      if (close === undefined || close.type !== 'rparen') throw new SyntaxFail();
      pos++;
      return v;
    }
    throw new SyntaxFail();
  };

  try {
    const value = parseExpr();
    if (pos < tokens.length) return { ok: false, error: 'syntax' };
    if (semanticError !== null) return { ok: false, error: semanticError };
    if (!Number.isFinite(value)) return { ok: false, error: 'overflow' };
    return { ok: true, value };
  } catch (e) {
    if (e instanceof SyntaxFail) return { ok: false, error: 'syntax' };
    return { ok: false, error: 'syntax' };
  }
}
