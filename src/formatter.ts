import type { EvalErrorKind } from './evaluator';

/**
 * 数値を表示用文字列に変換する(負のゼロは "0"、有効桁数 15 桁に丸める)。
 * @param value 整形する数値
 * @returns 表示用の文字列
 */
export function formatNumber(value: number): string {
  if (Object.is(value, -0)) return '0';
  const rounded = Number(value.toPrecision(15));
  if (Object.is(rounded, -0)) return '0';
  return String(rounded);
}

/**
 * エラー種別に対応する固定メッセージを返す。
 * @param kind エラー種別。evaluate のエラー種別、または直前の結果が無い場合の noPrevious
 * @returns エラーメッセージ
 */
export function formatError(kind: EvalErrorKind | 'noPrevious'): string {
  switch (kind) {
    case 'divByZero':
      return 'エラー: 0 で割れません';
    case 'syntax':
      return 'エラー: 式が正しくありません';
    case 'overflow':
      return 'エラー: 結果が大きすぎます';
    case 'noPrevious':
      return 'エラー: 直前の結果がありません';
  }
}
