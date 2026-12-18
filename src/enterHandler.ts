import { evaluate } from './evaluator';
import { formatError, formatNumber } from './formatter';
import {
  findPreviousResult,
  isCommentLine,
  isContinuationLine,
  isErrorLine,
  isExpressionLine,
  isResultLine,
} from './lineClassifier';

export type Mode = 'calculation' | 'text';

export interface EditorState {
  text: string;
  cursor: number; // 文字オフセット(選択なしの位置)
  mode: Mode;
}

export interface EnterOutcome {
  handled: boolean; // false のとき UI は通常の改行を行う
  text: string;
  cursor: number;
}

/**
 * Enter 押下時の処理。Calculation Mode でカーソル行が Expression Line のとき、
 * 直後に結果行(または Error Message 行)を挿入・置換し、カーソルをその次の行頭へ移す。
 * @param state エディタの現在状態(テキスト全体、カーソル位置、モード)
 * @returns 処理結果。handled が false の場合は UI 側で通常の改行を行う。true の場合は更新後のテキストとカーソル位置を含む
 */
export function handleEnter(state: EditorState): EnterOutcome {
  const { text, mode } = state;
  const unhandled: EnterOutcome = { handled: false, text, cursor: state.cursor };
  if (mode === 'text') return unhandled;

  const cursor = Math.max(0, Math.min(state.cursor, text.length));
  const lines = text.split('\n');
  let lineIndex = 0;
  for (let i = 0; i < cursor; i++) {
    if (text[i] === '\n') lineIndex++;
  }
  const line = lines[lineIndex];
  if (isCommentLine(line) || !isExpressionLine(line)) return unhandled;

  const previous = findPreviousResult(lines, lineIndex);
  let resultLine: string;
  if (isContinuationLine(line, previous !== null)) {
    if (previous === null) {
      resultLine = formatError('noPrevious');
    } else {
      resultLine = format(evaluate(String(previous) + line));
    }
  } else {
    resultLine = format(evaluate(line));
  }

  const next = lines[lineIndex + 1];
  if (next !== undefined && (isResultLine(next) || isErrorLine(next))) {
    lines[lineIndex + 1] = resultLine;
  } else {
    lines.splice(lineIndex + 1, 0, resultLine);
  }
  // 結果行の次の行が存在しなければ、末尾に改行を追加する
  if (lines.length <= lineIndex + 2) lines.push('');

  let newCursor = 0;
  for (let i = 0; i < lineIndex + 2; i++) newCursor += lines[i].length + 1;

  return { handled: true, text: lines.join('\n'), cursor: newCursor };
}

/**
 * evaluate の結果を行に挿入する文字列へ変換する。
 * @param r evaluate の戻り値
 * @returns 成功時は整形した数値、失敗時はエラーメッセージ
 */
function format(r: ReturnType<typeof evaluate>): string {
  return r.ok ? formatNumber(r.value) : formatError(r.error);
}
