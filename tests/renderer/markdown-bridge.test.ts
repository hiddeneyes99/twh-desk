import type { JSONContent } from '@tiptap/react';
import { describe, expect, it } from 'vitest';
import {
  markdownToTipTapHtml,
  tipTapJsonToMarkdown,
} from '../../src/renderer/components/notes/markdown-bridge';

describe('markdown-bridge (Markdown <-> TipTap HTML / JSON)', () => {
  describe('markdownToTipTapHtml', () => {
    it('returns an empty paragraph for blank input and normalizes CRLF', () => {
      expect(markdownToTipTapHtml('')).toBe('<p></p>');
      expect(markdownToTipTapHtml('   \r\n  ')).toBe('<p></p>');
      expect(markdownToTipTapHtml('# Hello\r\n\r\nWorld')).toBe(
        '<h1>Hello</h1><p>World</p>'
      );
    });

    it.each<{
      name: string;
      markdown: string;
      expected: string;
    }>([
      {
        name: 'headings H1-H4 with inline formatting',
        markdown: '## **Bold** and *Italic* and ~~Strike~~ and `code`',
        expected:
          '<h2><strong>Bold</strong> and <em>Italic</em> and <s>Strike</s> and <code>code</code></h2>',
      },
      {
        name: 'HTML escaping in text and code spans',
        markdown: 'Escape <script>alert(1)</script> & `<b>tag</b>`',
        expected:
          '<p>Escape &lt;script&gt;alert(1)&lt;/script&gt; &amp; <code>&lt;b&gt;tag&lt;/b&gt;</code></p>',
      },
      {
        name: 'bullet and ordered lists',
        markdown: '- Alpha\n- Beta\n\n1. First\n2. Second',
        expected:
          '<ul><li><p>Alpha</p></li><li><p>Beta</p></li></ul><ol><li><p>First</p></li><li><p>Second</p></li></ol>',
      },
      {
        name: 'checked and unchecked task list items',
        markdown: '- [ ] Open item\n- [x] Done item\n- [X] Also done',
        expected:
          '<ul data-type="taskList">' +
          '<li data-type="taskItem" data-checked="false"><p>Open item</p></li>' +
          '<li data-type="taskItem" data-checked="true"><p>Done item</p></li>' +
          '<li data-type="taskItem" data-checked="true"><p>Also done</p></li>' +
          '</ul>',
      },
      {
        name: 'fenced code block with language and escaped body',
        markdown: '```ts\nconst ok = a < b && c > d;\n```',
        expected:
          '<pre><code class="language-ts">const ok = a &lt; b &amp;&amp; c &gt; d;</code></pre>',
      },
      {
        name: 'GFM table with header and body rows',
        markdown: '| Field | Value |\n| --- | --- |\n| id | `123` |\n| ok | **yes** |',
        expected:
          '<table><tbody>' +
          '<tr><th><p>Field</p></th><th><p>Value</p></th></tr>' +
          '<tr><td><p>id</p></td><td><p><code>123</code></p></td></tr>' +
          '<tr><td><p>ok</p></td><td><p><strong>yes</strong></p></td></tr>' +
          '</tbody></table>',
      },
      {
        name: 'blockquote and horizontal rule',
        markdown: '> Line one\n> Line two\n\n---',
        expected: '<blockquote><p>Line one Line two</p></blockquote><hr>',
      },
    ])('converts $name', ({ markdown, expected }) => {
      expect(markdownToTipTapHtml(markdown)).toBe(expected);
    });

    it.each<{
      url: string;
      expectedUrl: string;
    }>([
      { url: 'https://example.com/docs?a=1&b=2', expectedUrl: 'https://example.com/docs?a=1&amp;b=2' },
      { url: 'http://localhost:5173/path', expectedUrl: 'http://localhost:5173/path' },
      { url: 'twh-asset://local/Notes%20Assets/pic.png', expectedUrl: 'twh-asset://local/Notes%20Assets/pic.png' },
      { url: 'mailto:team@example.com', expectedUrl: 'mailto:team@example.com' },
      { url: '#section-2', expectedUrl: '#section-2' },
      { url: 'javascript:void_0', expectedUrl: '#' },
      { url: 'data:text/html,payload', expectedUrl: '#' },
      { url: 'vbscript:msgbox', expectedUrl: '#' },
      { url: 'file:///C:/Windows/win.ini', expectedUrl: '#' },
    ])('sanitizes link and image URL "$url"', ({ url, expectedUrl }) => {
      expect(markdownToTipTapHtml(`[Open](${url})`)).toBe(
        `<p><a href="${expectedUrl}">Open</a></p>`
      );
      expect(markdownToTipTapHtml(`![Pic](${url})`)).toBe(
        `<img src="${expectedUrl}" alt="Pic">`
      );
      expect(markdownToTipTapHtml(`Inline ![Pic](${url}) here`)).toBe(
        `<p>Inline <img src="${expectedUrl}" alt="Pic" /> here</p>`
      );
    });
  });

  describe('tipTapJsonToMarkdown & round-trip', () => {
    it('handles null, undefined, and empty documents', () => {
      expect(tipTapJsonToMarkdown(null)).toBe('');
      expect(tipTapJsonToMarkdown(undefined)).toBe('');
      expect(tipTapJsonToMarkdown({ type: 'doc', content: [] })).toBe('');
    });

    it('serializes rich TipTap JSON nodes and preserves structure on HTML round-trip', () => {
      const doc: JSONContent = {
        type: 'doc',
        content: [
          {
            type: 'heading',
            attrs: { level: 2 },
            content: [{ type: 'text', text: 'Architecture Notes' }],
          },
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Read ' },
              {
                type: 'text',
                text: 'Spec',
                marks: [
                  { type: 'bold' },
                  { type: 'link', attrs: { href: 'https://example.com/spec' } },
                ],
              },
              { type: 'text', text: ' and ' },
              { type: 'text', text: 'inline', marks: [{ type: 'code' }] },
            ],
          },
          {
            type: 'taskList',
            content: [
              {
                type: 'taskItem',
                attrs: { checked: true },
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Ship M3' }] }],
              },
              {
                type: 'taskItem',
                attrs: { checked: false },
                content: [
                  { type: 'paragraph', content: [{ type: 'text', text: 'Verify M5' }] },
                  {
                    type: 'bulletList',
                    content: [
                      {
                        type: 'listItem',
                        content: [
                          { type: 'paragraph', content: [{ type: 'text', text: 'Nested item' }] },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
          {
            type: 'codeBlock',
            attrs: { language: 'ts' },
            content: [{ type: 'text', text: 'const x = 1;' }],
          },
          {
            type: 'table',
            content: [
              {
                type: 'tableRow',
                content: [
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Col A' }] }] },
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Col B' }] }] },
                ],
              },
              {
                type: 'tableRow',
                content: [
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a|b' }] }] },
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'ok' }] }] },
                ],
              },
            ],
          },
          {
            type: 'blockquote',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Quoted text' }] }],
          },
          { type: 'horizontalRule' },
          {
            type: 'image',
            attrs: { src: 'twh-asset://local/Notes%20Assets/diagram.png', alt: 'Diagram' },
          },
        ],
      };

      const markdown = tipTapJsonToMarkdown(doc);
      expect(markdown).toBe(
        [
          '## Architecture Notes',
          '',
          'Read [**Spec**](https://example.com/spec) and `inline`',
          '',
          '- [x] Ship M3',
          '- [ ] Verify M5',
          '  - Nested item',
          '',
          '```ts',
          'const x = 1;',
          '```',
          '',
          '| Col A | Col B |',
          '| --- | --- |',
          '| a\\|b | ok |',
          '',
          '> Quoted text',
          '',
          '---',
          '',
          '![Diagram](twh-asset://local/Notes%20Assets/diagram.png)',
        ].join('\n')
      );

      const roundTrippedHtml = markdownToTipTapHtml(markdown);
      expect(roundTrippedHtml).toContain('<h2>Architecture Notes</h2>');
      expect(roundTrippedHtml).toContain(
        '<a href="https://example.com/spec"><strong>Spec</strong></a>'
      );
      expect(roundTrippedHtml).toContain('data-type="taskItem" data-checked="true"');
      expect(roundTrippedHtml).toContain('data-type="taskItem" data-checked="false"');
      expect(roundTrippedHtml).toContain('<pre><code class="language-ts">const x = 1;</code></pre>');
      expect(roundTrippedHtml).toContain('<table><tbody><tr><th><p>Col A</p></th>');
      expect(roundTrippedHtml).toContain('<blockquote><p>Quoted text</p></blockquote><hr>');
      expect(roundTrippedHtml).toContain(
        '<img src="twh-asset://local/Notes%20Assets/diagram.png" alt="Diagram">'
      );
    });
  });
});
