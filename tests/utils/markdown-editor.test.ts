import { describe, expect, it } from 'vitest';
import {
  computeSmartEditorKeyEdit,
  computeSmartUrlPaste,
  sanitizeExternalUrl,
  tokenizeInlineMarkdown,
} from '../../src/renderer/utils/markdown-editor-keys';

describe('Markdown Inline Link Parsing & VS Code Auto-Pairs', () => {
  it('parses markdown links with complex query parameters and underscores cleanly', () => {
    const line =
      '2:- [SECRET LOCATION HACK](https://www.instagram.com/reel/DeCFtDFqNp6/?utm_source=ig_web_copy_link&jplx=NTc4MTIwNjQ2YQ==)';
    const tokens = tokenizeInlineMarkdown(line);

    expect(tokens).toEqual([
      { type: 'text', text: '2:- ' },
      {
        type: 'link',
        label: 'SECRET LOCATION HACK',
        href: 'https://www.instagram.com/reel/DeCFtDFqNp6/?utm_source=ig_web_copy_link&jplx=NTc4MTIwNjQ2YQ==',
      },
    ]);
  });

  it('auto-links bare URLs while rejecting unsafe protocols', () => {
    expect(sanitizeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeExternalUrl('https://github.com/technicalwhitehat-yt')).toBe(
      'https://github.com/technicalwhitehat-yt'
    );

    const tokens = tokenizeInlineMarkdown('Check https://example.com/a_b?x=1 done');
    expect(tokens).toEqual([
      { type: 'text', text: 'Check ' },
      {
        type: 'link',
        label: 'https://example.com/a_b?x=1',
        href: 'https://example.com/a_b?x=1',
      },
      { type: 'text', text: ' done' },
    ]);
  });

  it('auto-closes brackets, quotes, overtypes closing char, and deletes empty pairs', () => {
    // Open '[' -> '[]' with caret inside
    const open = computeSmartEditorKeyEdit('hello ', 6, 6, '[');
    expect(open).toEqual({
      nextValue: 'hello []',
      nextSelectionStart: 7,
      nextSelectionEnd: 7,
    });

    // Open '(' inside -> '()'
    const openParen = computeSmartEditorKeyEdit('[]', 2, 2, '(');
    expect(openParen).toEqual({
      nextValue: '[]()',
      nextSelectionStart: 3,
      nextSelectionEnd: 3,
    });

    // Contraction apostrophe does NOT auto-close
    expect(computeSmartEditorKeyEdit('don', 3, 3, "'")).toBeNull();

    // Wrap selection with brackets or '*'
    const wrap = computeSmartEditorKeyEdit('hello world', 6, 11, '[');
    expect(wrap).toEqual({
      nextValue: 'hello [world]',
      nextSelectionStart: 7,
      nextSelectionEnd: 12,
    });

    // Overtype closing bracket
    const over = computeSmartEditorKeyEdit('[abc]', 4, 4, ']');
    expect(over).toEqual({
      nextValue: '[abc]',
      nextSelectionStart: 5,
      nextSelectionEnd: 5,
    });

    // Backspace inside empty '[]' removes both
    const bs = computeSmartEditorKeyEdit('[]', 1, 1, 'Backspace');
    expect(bs).toEqual({
      nextValue: '',
      nextSelectionStart: 0,
      nextSelectionEnd: 0,
    });
  });

  it('wraps selected text into markdown link when pasting a URL', () => {
    const pasted = computeSmartUrlPaste(
      '2:- SECRET LOCATION HACK',
      4,
      24,
      'https://www.instagram.com/reel/DeCFtDFqNp6/?utm_source=ig_web_copy_link&jplx=NTc4MTIwNjQ2YQ=='
    );
    expect(pasted?.nextValue).toBe(
      '2:- [SECRET LOCATION HACK](https://www.instagram.com/reel/DeCFtDFqNp6/?utm_source=ig_web_copy_link&jplx=NTc4MTIwNjQ2YQ==)'
    );
  });
});
