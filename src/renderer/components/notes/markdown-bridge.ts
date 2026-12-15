import type { JSONContent } from '@tiptap/react';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('twh-asset://') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('#')
  ) {
    return trimmed;
  }
  return '#';
}

function formatInlineMarkdownToHtml(text: string): string {
  let out = escapeHtml(text);

  const codeSlots: string[] = [];
  out = out.replace(/`([^`]+)`/g, (_m, code: string) => {
    const idx = codeSlots.length;
    codeSlots.push(`<code>${code}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  // Images: ![alt](src)
  out = out.replace(
    /!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g,
    (_m, alt: string, src: string, title?: string) => {
      const safeSrc = escapeHtml(sanitizeUrl(src.replace(/&amp;/g, '&')));
      const titleAttr = title ? ` title="${title}"` : '';
      return `<img src="${safeSrc}" alt="${alt}"${titleAttr} />`;
    }
  );

  // Links: [label](href)
  out = out.replace(
    /\[([^\]]+)\]\(([^)\s]+)\)/g,
    (_m, label: string, href: string) => {
      const safeHref = escapeHtml(sanitizeUrl(href.replace(/&amp;/g, '&')));
      return `<a href="${safeHref}">${label}</a>`;
    }
  );

  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  out = out.replace(/~~([^~]+)~~/g, '<s>$1</s>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  out = out.replace(/(^|[^a-zA-Z0-9])_([^_]+)_([^a-zA-Z0-9]|$)/g, '$1<em>$2</em>$3');

  out = out.replace(/\u0000CODE(\d+)\u0000/g, (_m, idxStr: string) => {
    return codeSlots[Number(idxStr)] ?? '';
  });

  return out;
}

function splitTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  const cells = splitTableCells(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

export function markdownToTipTapHtml(markdown: string): string {
  const normalized = markdown.replace(/\r\n?/g, '\n');
  if (!normalized.trim()) {
    return '<p></p>';
  }

  const lines = normalized.split('\n');
  const html: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    const fenceMatch = trimmed.match(/^```([\w+-]*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1] || '';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      const langAttr = lang ? ` class="language-${escapeHtml(lang)}"` : '';
      html.push(`<pre><code${langAttr}>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      html.push('<hr>');
      i += 1;
      continue;
    }

    // Heading
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      html.push(`<h${level}>${formatInlineMarkdownToHtml(headingMatch[2])}</h${level}>`);
      i += 1;
      continue;
    }

    // Standalone image line
    const imageLineMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/);
    if (imageLineMatch) {
      const alt = escapeHtml(imageLineMatch[1]);
      const src = escapeHtml(sanitizeUrl(imageLineMatch[2]));
      const title = imageLineMatch[3] ? ` title="${escapeHtml(imageLineMatch[3])}"` : '';
      html.push(`<img src="${src}" alt="${alt}"${title}>`);
      i += 1;
      continue;
    }

    // GFM Table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableCells(line);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        bodyRows.push(splitTableCells(lines[i]));
        i += 1;
      }
      const headerRow = `<tr>${headers
        .map((cell) => `<th><p>${formatInlineMarkdownToHtml(cell)}</p></th>`)
        .join('')}</tr>`;
      const dataRows = bodyRows
        .map(
          (row) =>
            `<tr>${headers
              .map((_, col) => `<td><p>${formatInlineMarkdownToHtml(row[col] ?? '')}</p></td>`)
              .join('')}</tr>`
        )
        .join('');
      html.push(`<table><tbody>${headerRow}${dataRows}</tbody></table>`);
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      html.push(
        `<blockquote><p>${formatInlineMarkdownToHtml(quoteLines.join(' '))}</p></blockquote>`
      );
      continue;
    }

    // Task list
    if (/^\s*[-*]\s+\[([ xX])\]\s*/.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^\s*[-*]\s+\[([ xX])\]\s*(.*)$/);
        if (!m) break;
        const checked = m[1].toLowerCase() === 'x';
        items.push(
          `<li data-type="taskItem" data-checked="${
            checked ? 'true' : 'false'
          }"><p>${formatInlineMarkdownToHtml(m[2])}</p></li>`
        );
        i += 1;
      }
      html.push(`<ul data-type="taskList">${items.join('')}</ul>`);
      continue;
    }

    // Bullet list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^\s*[-*+]\s+(.*)$/);
        if (!m || /^\s*[-*]\s+\[([ xX])\]/.test(lines[i])) break;
        items.push(`<li><p>${formatInlineMarkdownToHtml(m[1])}</p></li>`);
        i += 1;
      }
      html.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^\s*\d+\.\s+(.*)$/);
        if (!m) break;
        items.push(`<li><p>${formatInlineMarkdownToHtml(m[1])}</p></li>`);
        i += 1;
      }
      html.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        !curTrim ||
        curTrim.startsWith('```') ||
        /^(#{1,6})\s+/.test(curTrim) ||
        curTrim.startsWith('>') ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(curTrim) ||
        /^\s*[-*+]\s+/.test(cur) ||
        /^\s*\d+\.\s+/.test(cur) ||
        /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/.test(curTrim)
      ) {
        break;
      }
      paraLines.push(curTrim);
      i += 1;
    }
    html.push(`<p>${formatInlineMarkdownToHtml(paraLines.join(' '))}</p>`);
  }

  return html.join('');
}

function serializeInlineContent(nodes?: readonly JSONContent[]): string {
  if (!nodes || nodes.length === 0) return '';
  return nodes
    .map((node) => {
      if (node.type === 'hardBreak') {
        return '  \n';
      }
      if (node.type === 'image') {
        const src = String(node.attrs?.src ?? '');
        const alt = String(node.attrs?.alt ?? '');
        return `![${alt}](${src})`;
      }
      if (node.type !== 'text') {
        return serializeInlineContent(node.content);
      }

      let text = node.text ?? '';
      const marks = node.marks ?? [];
      type TipTapMark = NonNullable<JSONContent['marks']>[number];

      const hasCode = marks.some((m: TipTapMark) => m.type === 'code');
      if (hasCode) {
        text = `\`${text}\``;
      } else {
        if (marks.some((m: TipTapMark) => m.type === 'bold')) {
          text = `**${text}**`;
        }
        if (marks.some((m: TipTapMark) => m.type === 'italic')) {
          text = `*${text}*`;
        }
        if (marks.some((m: TipTapMark) => m.type === 'strike')) {
          text = `~~${text}~~`;
        }
        if (marks.some((m: TipTapMark) => m.type === 'underline')) {
          text = `<u>${text}</u>`;
        }
      }

      const linkMark = marks.find((m: TipTapMark) => m.type === 'link');
      if (linkMark?.attrs?.href) {
        text = `[${text}](${String(linkMark.attrs.href)})`;
      }
      return text;
    })
    .join('');
}

function serializeListNode(
  node: JSONContent,
  indentLevel: number,
  ordered: boolean,
  isTaskList: boolean
): string {
  const indent = '  '.repeat(indentLevel);
  const items = node.content ?? [];
  return items
    .map((item: JSONContent, idx: number) => {
      const checked = Boolean(item.attrs?.checked);
      const marker = isTaskList
        ? `- [${checked ? 'x' : ' '}] `
        : ordered
        ? `${idx + 1}. `
        : '- ';

      const children = item.content ?? [];
      const lines: string[] = [];
      children.forEach((child: JSONContent, childIdx: number) => {
        if (child.type === 'paragraph') {
          const text = serializeInlineContent(child.content);
          if (childIdx === 0) {
            lines.push(`${indent}${marker}${text}`);
          } else {
            lines.push(`${indent}  ${text}`);
          }
        } else if (child.type === 'bulletList') {
          lines.push(serializeListNode(child, indentLevel + 1, false, false));
        } else if (child.type === 'orderedList') {
          lines.push(serializeListNode(child, indentLevel + 1, true, false));
        } else if (child.type === 'taskList') {
          lines.push(serializeListNode(child, indentLevel + 1, false, true));
        } else {
          const serialized = serializeBlockNode(child);
          if (serialized) lines.push(`${indent}  ${serialized}`);
        }
      });

      if (lines.length === 0) {
        return `${indent}${marker}`;
      }
      return lines.join('\n');
    })
    .join('\n');
}

function serializeTableNode(node: JSONContent): string {
  const rows = node.content ?? [];
  if (rows.length === 0) return '';

  const matrix: string[][] = rows.map((row: JSONContent) =>
    (row.content ?? []).map((cell: JSONContent) => {
      const text = (cell.content ?? [])
        .map((c: JSONContent) => serializeInlineContent(c.content))
        .join(' ')
        .replace(/\|/g, '\\|')
        .replace(/\n+/g, ' ')
        .trim();
      return text;
    })
  );

  const colCount = Math.max(1, ...matrix.map((r) => r.length));
  const normalizeRow = (r: string[]) =>
    Array.from({ length: colCount }, (_, idx) => r[idx] ?? '');

  const header = normalizeRow(matrix[0] ?? []);
  const separator = Array.from({ length: colCount }, () => '---');
  const body = matrix.slice(1).map(normalizeRow);

  const formatRow = (r: string[]) => `| ${r.join(' | ')} |`;
  return [formatRow(header), formatRow(separator), ...body.map(formatRow)].join('\n');
}

function serializeBlockNode(node: JSONContent): string {
  switch (node.type) {
    case 'paragraph':
      return serializeInlineContent(node.content);
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
      return `${'#'.repeat(level)} ${serializeInlineContent(node.content)}`;
    }
    case 'bulletList':
      return serializeListNode(node, 0, false, false);
    case 'orderedList':
      return serializeListNode(node, 0, true, false);
    case 'taskList':
      return serializeListNode(node, 0, false, true);
    case 'blockquote': {
      const inner = (node.content ?? [])
        .map((child: JSONContent) => serializeBlockNode(child))
        .filter(Boolean)
        .join('\n');
      return inner
        .split('\n')
        .map((line: string) => `> ${line}`)
        .join('\n');
    }
    case 'codeBlock': {
      const lang = String(node.attrs?.language ?? '');
      const codeText = (node.content ?? []).map((c: JSONContent) => c.text ?? '').join('');
      return `\`\`\`${lang}\n${codeText}\n\`\`\``;
    }
    case 'horizontalRule':
      return '---';
    case 'image': {
      const src = String(node.attrs?.src ?? '');
      const alt = String(node.attrs?.alt ?? '');
      return `![${alt}](${src})`;
    }
    case 'table':
      return serializeTableNode(node);
    default:
      return (node.content ?? [])
        .map((child: JSONContent) => serializeBlockNode(child))
        .filter(Boolean)
        .join('\n\n');
  }
}

export function tipTapJsonToMarkdown(doc: JSONContent | null | undefined): string {
  if (!doc || !doc.content) return '';
  const blocks = doc.content
    .map((block: JSONContent) => serializeBlockNode(block))
    .filter(
      (text: string, idx: number, arr: string[]) =>
        text !== '' || (arr.length > 1 && idx < arr.length - 1)
    );
  return blocks.join('\n\n').trimEnd();
}
