import { handleEnter, type Mode } from './enterHandler';
import { classifyLines } from './lineClassifier';

const editor = document.getElementById('editor') as HTMLTextAreaElement | null;
const modeToggle = document.getElementById('mode-toggle') as HTMLInputElement | null;

const modeDisplay = document.getElementById('mode-display');

/** モード状態。起動時は常に Calculation Mode。 */
let mode: Mode = 'calculation';

/**
 * 現在のモードを返す。
 * @returns 現在のモード
 */
function currentMode(): Mode {
  return mode;
}

/**
 * モード表示を更新する。textarea のテキストには触れない。
 * @returns なし
 */
function renderMode(): void {
  if (modeToggle) modeToggle.checked = mode === 'calculation';
  if (modeDisplay) modeDisplay.textContent = mode === 'calculation' ? '計算モード' : 'テキストモード';
}

renderMode();
if (modeToggle) {
  modeToggle.addEventListener('change', () => {
    mode = modeToggle.checked ? 'calculation' : 'text';
    renderMode();
  });
}

const highlightEl = document.getElementById('highlight');

/**
 * 行の種別ごとに色付けした表示を背面の pre に描画する。
 * @returns なし
 */
function renderHighlight(): void {
  if (!editor || !highlightEl) return;
  const lines = editor.value.split('\n');
  const kinds = classifyLines(lines);
  const frag = document.createDocumentFragment();
  lines.forEach((line, i) => {
    const span = document.createElement('span');
    span.className = 'line-' + kinds[i];
    span.textContent = line + '\n';
    frag.appendChild(span);
  });
  highlightEl.replaceChildren(frag);
  syncHighlightScroll();
}

/**
 * ハイライト表示のスクロール位置を textarea に合わせる。
 * @returns なし
 */
function syncHighlightScroll(): void {
  if (!editor || !highlightEl) return;
  highlightEl.scrollTop = editor.scrollTop;
  highlightEl.scrollLeft = editor.scrollLeft;
}

/** applyDiff による変更後に呼ばれるフック(自動保存用)。 */
let programmaticChangeHook: (() => void) | null = null;

/**
 * 旧テキストと新テキストの差分(共通の接頭辞・接尾辞を除いた部分)だけを
 * textarea に反映する。元に戻す履歴を保つため execCommand('insertText') を優先する。
 * @param el 対象の textarea
 * @param next 反映後のテキスト
 * @returns なし
 */
function applyDiff(el: HTMLTextAreaElement, next: string): void {
  const prev = el.value;
  let start = 0;
  const minLen = Math.min(prev.length, next.length);
  while (start < minLen && prev[start] === next[start]) start++;
  let endPrev = prev.length;
  let endNext = next.length;
  while (endPrev > start && endNext > start && prev[endPrev - 1] === next[endNext - 1]) {
    endPrev--;
    endNext--;
  }
  const inserted = next.slice(start, endNext);

  el.focus();
  el.setSelectionRange(start, endPrev);
  let done = false;
  try {
    done = inserted === '' && start === endPrev ? true : document.execCommand('insertText', false, inserted);
  } catch {
    done = false;
  }
  if (!done || el.value !== next) {
    el.setSelectionRange(start, endPrev);
    el.setRangeText(inserted, start, endPrev, 'end');
    if (el.value !== next) el.value = next;
  }
  if (programmaticChangeHook) programmaticChangeHook();
}

if (editor) {
  editor.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.isComposing || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
    if (editor.selectionStart !== editor.selectionEnd) return;

    const outcome = handleEnter({
      text: editor.value,
      cursor: editor.selectionStart,
      mode: currentMode(),
    });
    if (!outcome.handled) return;

    e.preventDefault();
    applyDiff(editor, outcome.text);
    editor.setSelectionRange(outcome.cursor, outcome.cursor);
  });
}

const messageEl = document.getElementById('message');
const saveButton = document.getElementById('save-button');
const openButton = document.getElementById('open-button');
const fileInput = document.getElementById('file-input') as HTMLInputElement | null;

/**
 * メッセージ領域にテキストを表示する。
 * @param text 表示するメッセージ
 * @returns なし
 */
function showMessage(text: string): void {
  if (!messageEl) return;
  messageEl.textContent = text;
  messageEl.hidden = false;
}

/**
 * メッセージ領域を空にして非表示にする。
 * @returns なし
 */
function clearMessage(): void {
  if (!messageEl) return;
  messageEl.textContent = '';
  messageEl.hidden = true;
}

/**
 * Editor のテキストを UTF-8 のテキストファイルとしてダウンロードする。
 * @returns なし
 */
function saveFile(): void {
  if (!editor) return;
  try {
    const blob = new Blob([editor.value], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'calculator-memo.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 0);
  } catch {
    showMessage('ファイルを保存できませんでした。');
  }
}

/**
 * 選択されたファイルを読み込む。失敗時は Editor を変更せずメッセージを表示する。
 * @param file 読み込むファイル
 * @returns なし
 */
function openFile(file: File): void {
  const reader = new FileReader();
  reader.onload = () => {
    const result = reader.result;
    if (typeof result !== 'string' || result.includes('\u0000')) {
      showMessage('ファイルをテキストとして読み込めませんでした。');
      return;
    }
    if (!editor) return;
    clearMessage();
    applyDiff(editor, result.replace(/\r\n/g, '\n'));
  };
  reader.onerror = () => {
    showMessage('ファイルをテキストとして読み込めませんでした。');
  };
  try {
    reader.readAsText(file, 'utf-8');
  } catch {
    showMessage('ファイルをテキストとして読み込めませんでした。');
  }
}

const STORAGE_KEY = 'calculator-editor:text';
const STORAGE_UNAVAILABLE_MESSAGE =
  'ブラウザの保存領域を利用できません。自動保存は行われませんが、編集は続けられます。';

/**
 * Editor のテキストを localStorage に保存する。失敗時はメッセージを表示し編集を継続する。
 * @returns なし
 */
function persistText(): void {
  if (!editor) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, editor.value);
  } catch {
    showMessage(STORAGE_UNAVAILABLE_MESSAGE);
  }
}

/**
 * 起動時に保存済みテキストを復元する。
 * @returns なし
 */
function restoreText(): void {
  if (!editor) return;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved !== null) editor.value = saved;
  } catch {
    showMessage(STORAGE_UNAVAILABLE_MESSAGE);
  }
}

restoreText();
renderHighlight();
if (editor) {
  editor.addEventListener('input', renderHighlight);
  editor.addEventListener('scroll', syncHighlightScroll);
  // ユーザー入力と execCommand 経由の変更で発火する。
  editor.addEventListener('input', persistText);
  // setRangeText / value 代入は input を発火しないため、プログラムによる変更後にも保存する。
  programmaticChangeHook = () => {
    persistText();
    renderHighlight();
  };
}

if (saveButton) saveButton.addEventListener('click', saveFile);
if (openButton && fileInput) {
  openButton.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    if (file) openFile(file);
    fileInput.value = '';
  });
}
