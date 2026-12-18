import { normalize } from './evaluator';

export type LineKind = 'expression' | 'continuation' | 'result' | 'error' | 'comment' | 'text';

const ERROR_PREFIX = 'エラー: ';
const OPERATOR_CHARS = '+-*/¥%^';
const EXPRESSION_CHARS = new Set('0123456789.()+-*/¥%^ \t');
const RESULT_PATTERN = /^[+-]?(\d+(\.\d+)?|\.\d+)(e[+-]?\d+)?$/i;

/**
 * Expression Line: 空白以外を 1 文字以上含み、全角正規化後の全文字が
 * 数字、小数点、Operator、括弧、半角スペース、タブのいずれかである行。
 * @param line 判定する行
 * @returns Expression Line なら true
 */
export function isExpressionLine(line: string): boolean {
  const normalized = normalize(line);
  let hasNonSpace = false;
  for (const ch of normalized) {
    if (!EXPRESSION_CHARS.has(ch)) return false;
    if (ch !== ' ' && ch !== '\t') hasNonSpace = true;
  }
  return hasNonSpace;
}

/**
 * Continuation Line: 先頭の空白を除いた最初の文字が Operator である Expression Line。
 * 先頭が `-` の場合は Previous Result が存在するとき(`hasPrevious` が true)のみ該当する。
 * `hasPrevious` の既定値は false(行頭 `-` は負の数として扱う)。
 * @param line 判定する行
 * @param hasPrevious Previous Result が存在するか(既定値 false)
 * @returns Continuation Line なら true
 */
export function isContinuationLine(line: string, hasPrevious = false): boolean {
  if (!isExpressionLine(line)) return false;
  const first = normalize(line).replace(/^[ \t]+/, '').charAt(0);
  if (first === '-') return hasPrevious;
  return first !== '' && OPERATOR_CHARS.includes(first);
}

/**
 * Result Line: 全体が 1 つの数値(符号、小数、指数表記を許容)である行。
 * @param line 判定する行
 * @returns Result Line なら true
 */
export function isResultLine(line: string): boolean {
  const trimmed = line.trim();
  return RESULT_PATTERN.test(trimmed) && Number.isFinite(Number(trimmed));
}

/**
 * Comment Line: 先頭が # の行。計算の対象にも Previous Result の探索対象にもならない。
 * @param line 判定する行
 * @returns Comment Line なら true
 */
export function isCommentLine(line: string): boolean {
  return line.startsWith('#');
}

/**
 * Error Message 行: 先頭が "エラー: " の行。
 * @param line 判定する行
 * @returns Error Message 行なら true
 */
export function isErrorLine(line: string): boolean {
  return line.startsWith(ERROR_PREFIX);
}

/**
 * lineIndex より上の行を下から順に調べ、最初に見つかった Result Line の数値を返す。
 * Error Message の行は読み飛ばす。見つからなければ null。
 * @param lines 全行の配列
 * @param lineIndex 基準となる行のインデックス(この行自体は調べない)
 * @returns 見つかった数値。見つからなければ null
 */
export function findPreviousResult(lines: string[], lineIndex: number): number | null {
  for (let i = Math.min(lineIndex, lines.length) - 1; i >= 0; i--) {
    const line = lines[i];
    if (isErrorLine(line) || isCommentLine(line)) continue;
    if (isResultLine(line)) return Number(line.trim());
  }
  return null;
}

/**
 * 各行の表示用の種別を返す。Result Line は、直前の行が式(Expression Line)のときだけ結果とみなす。
 * @param lines 全行の配列
 * @returns 各行に対応する種別の配列(lines と同じ長さ)
 */
export function classifyLines(lines: string[]): LineKind[] {
  const kinds: LineKind[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let kind: LineKind;
    if (isCommentLine(line)) kind = 'comment';
    else if (isErrorLine(line)) kind = 'error';
    else if (isResultLine(line) && i > 0 && (kinds[i - 1] === 'expression' || kinds[i - 1] === 'continuation')) kind = 'result';
    else if (isExpressionLine(line)) kind = isContinuationLine(line, true) ? 'continuation' : 'expression';
    else kind = 'text';
    kinds.push(kind);
  }
  return kinds;
}
