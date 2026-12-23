export interface SmartKeyEditResult {
  nextValue: string;
  nextSelectionStart: number;
  nextSelectionEnd: number;
}

const AUTO_CLOSE_PAIRS: Readonly<Record<string, string>> = {
  '(': ')',
  '[': ']',
  '{': '}',
  '"': '"',
  "'": "'",
  '`': '`',
};

const WRAP_ON_SELECTION_PAIRS: Readonly<Record<string, string>> = {
  ...AUTO_CLOSE_PAIRS,
  '*': '*',
  '~': '~',
  _: '_',
};

const CLOSING_CHARS = new Set([')', ']', '}', '"', "'", '`']);

/**
 * Computes VS Code-style auto-closing pairs, selection wrapping, closing-char
 * overtype, and paired backspace deletion for plain <textarea> editors.
 * Returns null when the default browser key behavior should run.
 */
export function computeSmartEditorKeyEdit(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  key: string,
  modifiers: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } = {}
): SmartKeyEditResult | null {
  if (modifiers.ctrlKey || modifiers.metaKey || modifiers.altKey) {
    return null;
  }

  const hasSelection = selectionStart !== selectionEnd;

  // 1. Smart Backspace: delete matching empty pair (), [], {}, "", '', ``
  if (key === 'Backspace' && !hasSelection && selectionStart > 0) {
    const prevChar = value[selectionStart - 1];
    const nextChar = value[selectionStart];
    if (prevChar && AUTO_CLOSE_PAIRS[prevChar] === nextChar) {
      return {
        nextValue:
          value.slice(0, selectionStart - 1) + value.slice(selectionStart + 1),
        nextSelectionStart: selectionStart - 1,
        nextSelectionEnd: selectionStart - 1,
      };
    }
    return null;
  }

  // 2. Wrap selected text when pressing bracket/quote/markdown delimiter
  if (hasSelection && WRAP_ON_SELECTION_PAIRS[key]) {
    const open = key;
    const close = WRAP_ON_SELECTION_PAIRS[key];
    const selected = value.slice(selectionStart, selectionEnd);
    const nextValue =
      value.slice(0, selectionStart) +
      open +
      selected +
      close +
      value.slice(selectionEnd);
    return {
      nextValue,
      nextSelectionStart: selectionStart + 1,
      nextSelectionEnd: selectionEnd + 1,
    };
  }

  // 3. Overtype closing bracket/quote if cursor sits right before matching char
  if (!hasSelection && CLOSING_CHARS.has(key) && value[selectionStart] === key) {
    return {
      nextValue: value,
      nextSelectionStart: selectionStart + 1,
      nextSelectionEnd: selectionStart + 1,
    };
  }

  // 4. Auto-close opening bracket or quote
  if (!hasSelection && AUTO_CLOSE_PAIRS[key]) {
    const prevChar = selectionStart > 0 ? value[selectionStart - 1] : '';
    // Avoid auto-closing apostrophe in contractions like don't / it's
    if (key === "'" && /[A-Za-z0-9]/.test(prevChar)) {
      return null;
    }
    // Only auto-close quotes if not immediately inside an identifier
    if ((key === '"' || key === '`') && /[A-Za-z0-9]/.test(prevChar)) {
      return null;
    }
    const close = AUTO_CLOSE_PAIRS[key];
    const nextValue =
      value.slice(0, selectionStart) + key + close + value.slice(selectionEnd);
    return {
      nextValue,
      nextSelectionStart: selectionStart + 1,
      nextSelectionEnd: selectionStart + 1,
    };
  }

  return null;
}

/**
 * VS Code Markdown convenience: pasting an http(s) URL while text is selected
 * wraps the selection as [selected text](url).
 */
export function computeSmartUrlPaste(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  pastedText: string
): SmartKeyEditResult | null {
  if (selectionStart === selectionEnd) return null;
  const trimmedUrl = pastedText.trim();
  if (!/^https?:\/\/\S+$/i.test(trimmedUrl)) return null;
  const label = value.slice(selectionStart, selectionEnd);
  if (!label.trim() || /[\r\n]/.test(label)) return null;

  const replacement = `[${label}](${trimmedUrl})`;
  const nextValue =
    value.slice(0, selectionStart) + replacement + value.slice(selectionEnd);
  const caret = selectionStart + replacement.length;
  return {
    nextValue,
    nextSelectionStart: caret,
    nextSelectionEnd: caret,
  };
}

export type InlineMarkdownToken =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'italic'; text: string }
  | { type: 'strike'; text: string }
  | { type: 'link'; label: string; href: string };

export function sanitizeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\/\S+$/i.test(trimmed)) return trimmed;
  if (/^mailto:[^\s]+$/i.test(trimmed)) return trimmed;
  return null;
}

/**
 * Parses inline Markdown tokens while keeping URLs with query strings,
 * underscores (e.g. utm_source=ig_web_copy_link), and balanced parentheses intact.
 */
export function tokenizeInlineMarkdown(input: string): InlineMarkdownToken[] {
  const tokens: InlineMarkdownToken[] = [];
  let i = 0;
  let textBuf = '';

  const flushText = () => {
    if (textBuf) {
      tokens.push({ type: 'text', text: textBuf });
      textBuf = '';
    }
  };

  while (i < input.length) {
    // 1. Inline code: `...`
    if (input[i] === '`') {
      const end = input.indexOf('`', i + 1);
      if (end > i + 1) {
        flushText();
        tokens.push({ type: 'code', text: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // 2. Markdown link: [label](url) supporting nested () inside URL
    if (input[i] === '[') {
      const closeBracket = input.indexOf(']', i + 1);
      if (closeBracket > i + 1 && input[closeBracket + 1] === '(') {
        let depth = 1;
        let j = closeBracket + 2;
        while (j < input.length && depth > 0) {
          if (input[j] === '(') depth++;
          else if (input[j] === ')') depth--;
          j++;
        }
        if (depth === 0) {
          const label = input.slice(i + 1, closeBracket);
          const rawUrl = input.slice(closeBracket + 2, j - 1);
          const safeHref = sanitizeExternalUrl(rawUrl);
          if (safeHref) {
            flushText();
            tokens.push({ type: 'link', label, href: safeHref });
            i = j;
            continue;
          }
        }
      }
    }

    // 3. Bare URLs: https://... or http://...
    if (
      (input.startsWith('https://', i) || input.startsWith('http://', i)) &&
      (i === 0 || /[\s(>:\-]/.test(input[i - 1]))
    ) {
      let j = i;
      while (j < input.length && !/[\s<>"'`]/.test(input[j])) {
        j++;
      }
      // Trim trailing punctuation like '.', ',', ')', '!' unless balanced
      let rawUrl = input.slice(i, j);
      while (rawUrl.length > 8 && /[.,;!?]$/.test(rawUrl)) {
        rawUrl = rawUrl.slice(0, -1);
      }
      while (
        rawUrl.endsWith(')') &&
        (rawUrl.match(/\(/g)?.length ?? 0) < (rawUrl.match(/\)/g)?.length ?? 0)
      ) {
        rawUrl = rawUrl.slice(0, -1);
      }
      const safeHref = sanitizeExternalUrl(rawUrl);
      if (safeHref) {
        flushText();
        tokens.push({ type: 'link', label: safeHref, href: safeHref });
        i += rawUrl.length;
        continue;
      }
    }

    // 4. Bold: **...**
    if (input.startsWith('**', i)) {
      const end = input.indexOf('**', i + 2);
      if (end > i + 2) {
        flushText();
        tokens.push({ type: 'bold', text: input.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }

    // 5. Strikethrough: ~~...~~
    if (input.startsWith('~~', i)) {
      const end = input.indexOf('~~', i + 2);
      if (end > i + 2) {
        flushText();
        tokens.push({ type: 'strike', text: input.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }

    // 6. Italic: *...*
    if (input[i] === '*' && !input.startsWith('**', i)) {
      const end = input.indexOf('*', i + 1);
      if (end > i + 1 && input[end + 1] !== '*') {
        flushText();
        tokens.push({ type: 'italic', text: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    textBuf += input[i];
    i++;
  }

  flushText();
  return tokens;
}
