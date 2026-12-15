import { BrowserWindow, dialog } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  NoteExportFormat,
  NoteExportResult,
  NoteRecord,
} from '../../shared/notes';

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
};

function sanitizeFileName(title: string): string {
  const cleaned = title
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || 'Untitled Note';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveLocalAssetToDataUri(
  assetUrl: string,
  dataRoot: string
): string | null {
  if (!assetUrl.startsWith('twh-asset://local/')) {
    return null;
  }

  const rawRel = assetUrl.slice('twh-asset://local/'.length).split('?')[0];
  let decodedRel: string;
  try {
    decodedRel = decodeURIComponent(rawRel);
  } catch {
    decodedRel = rawRel;
  }

  const normalizedRoot = path.resolve(dataRoot);
  const resolved = path.resolve(normalizedRoot, decodedRel);
  const rel = path.relative(normalizedRoot, resolved);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    return null;
  }
  if (!fs.existsSync(resolved)) {
    return null;
  }

  try {
    const stat = fs.statSync(resolved);
    if (!stat.isFile()) return null;
    const ext = path.extname(resolved).toLowerCase();
    const mime = MIME_BY_EXT[ext] ?? 'application/octet-stream';
    const bytes = fs.readFileSync(resolved);
    return `data:${mime};base64,${bytes.toString('base64')}`;
  } catch {
    return null;
  }
}

export function inlineLocalAssetUrls(html: string, dataRoot: string): string {
  return html.replace(
    /(src\s*=\s*["'])(twh-asset:\/\/local\/[^"']+)(["'])/gi,
    (_full, prefix: string, url: string, suffix: string) => {
      const dataUri = resolveLocalAssetToDataUri(url, dataRoot);
      return dataUri ? `${prefix}${dataUri}${suffix}` : `${prefix}${url}${suffix}`;
    }
  );
}

function formatInlineMarkdown(text: string): string {
  let out = escapeHtml(text);
  // Inline code spans first (protect contents)
  const codeSlots: string[] = [];
  out = out.replace(/`([^`]+)`/g, (_m, code: string) => {
    const idx = codeSlots.length;
    codeSlots.push(`<code>${code}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  // Images ![alt](url)
  out = out.replace(
    /!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g,
    (_m, alt: string, src: string, title?: string) => {
      const safeSrc = sanitizeHref(src);
      const titleAttr = title ? ` title="${title}"` : '';
      return `<img src="${safeSrc}" alt="${alt}"${titleAttr} />`;
    }
  );

  // Links [label](url)
  out = out.replace(
    /\[([^\]]+)\]\(([^)\s]+)\)/g,
    (_m, label: string, href: string) => {
      const safeHref = sanitizeHref(href);
      return `<a href="${safeHref}">${label}</a>`;
    }
  );

  // Bold, italic, strikethrough
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  out = out.replace(/_([^_]+)_/g, '<em>$1</em>');

  out = out.replace(/\u0000CODE(\d+)\u0000/g, (_m, idxStr: string) => {
    return codeSlots[Number(idxStr)] ?? '';
  });

  return out;
}

function sanitizeHref(raw: string): string {
  const unescaped = raw.replace(/&amp;/g, '&').trim();
  if (
    unescaped.startsWith('http://') ||
    unescaped.startsWith('https://') ||
    unescaped.startsWith('twh-asset://') ||
    unescaped.startsWith('mailto:') ||
    unescaped.startsWith('#')
  ) {
    return escapeHtml(unescaped);
  }
  return '#';
}

function parseTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') && !trimmed.includes('-')) return false;
  const cells = parseTableCells(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

export function renderMarkdownToHtmlFragment(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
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
      const langClass = lang ? ` class="language-${escapeHtml(lang)}"` : '';
      html.push(`<pre><code${langClass}>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      html.push('<hr />');
      i += 1;
      continue;
    }

    // Heading
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      html.push(`<h${level}>${formatInlineMarkdown(headingMatch[2])}</h${level}>`);
      i += 1;
      continue;
    }

    // GFM Table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = parseTableCells(line);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        bodyRows.push(parseTableCells(lines[i]));
        i += 1;
      }
      const thead = `<thead><tr>${headers
        .map((h) => `<th>${formatInlineMarkdown(h)}</th>`)
        .join('')}</tr></thead>`;
      const tbody =
        bodyRows.length > 0
          ? `<tbody>${bodyRows
              .map(
                (row) =>
                  `<tr>${headers
                    .map((_, colIdx) => `<td>${formatInlineMarkdown(row[colIdx] ?? '')}</td>`)
                    .join('')}</tr>`
              )
              .join('')}</tbody>`
          : '';
      html.push(`<table>${thead}${tbody}</table>`);
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      html.push(`<blockquote><p>${formatInlineMarkdown(quoteLines.join(' '))}</p></blockquote>`);
      continue;
    }

    // Task list
    if (/^\s*[-*]\s+\[([ xX])\]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
        if (!m) break;
        const checked = m[1].toLowerCase() === 'x';
        items.push(
          `<li class="task-item"><input type="checkbox" disabled ${
            checked ? 'checked' : ''
          } /> <span>${formatInlineMarkdown(m[2])}</span></li>`
        );
        i += 1;
      }
      html.push(`<ul class="task-list">${items.join('')}</ul>`);
      continue;
    }

    // Bullet list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^\s*[-*+]\s+(.*)$/);
        if (!m) break;
        items.push(`<li>${formatInlineMarkdown(m[1])}</li>`);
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
        items.push(`<li>${formatInlineMarkdown(m[1])}</li>`);
        i += 1;
      }
      html.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // Paragraph (collect contiguous non-special lines)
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
        /^\s*\d+\.\s+/.test(cur)
      ) {
        break;
      }
      paraLines.push(curTrim);
      i += 1;
    }
    html.push(`<p>${formatInlineMarkdown(paraLines.join(' '))}</p>`);
  }

  return html.join('\n');
}

export function markdownToPlainText(markdown: string): string {
  return markdown
    .replace(/\r\n?/g, '\n')
    .replace(/```[\w+-]*\n([\s\S]*?)```/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^\s*[-*]\s+\[([ xX])\]\s+/gm, (_m, c: string) =>
      c.toLowerCase() === 'x' ? '[x] ' : '[ ] '
    )
    .replace(/(\*\*|__|\*|_|~~|`)/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function buildNoteDocumentHtml(note: NoteRecord, dataRoot: string): string {
  const bodyFragment = inlineLocalAssetUrls(
    renderMarkdownToHtmlFragment(note.contentMarkdown),
    dataRoot
  );
  const tagsHtml =
    note.tags.length > 0
      ? `<div class="meta-tags">${note.tags
          .map((t) => `<span class="tag">#${escapeHtml(t)}</span>`)
          .join('')}</div>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(note.title)}</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Instrument Sans', 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 40px 24px;
      line-height: 1.65;
      font-size: 15px;
    }
    .page {
      max-width: 820px;
      margin: 0 auto;
    }
    .note-header {
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 16px;
      margin-bottom: 24px;
    }
    .note-title {
      font-size: 28px;
      font-weight: 700;
      margin: 0 0 8px 0;
      color: #080d1b;
    }
    .note-meta {
      font-size: 12px;
      color: #64748b;
    }
    .meta-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 10px;
    }
    .tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 9999px;
      background: #ede9fe;
      color: #5b21b6;
      font-size: 11px;
      font-weight: 600;
    }
    h1, h2, h3, h4, h5, h6 { color: #0f172a; margin: 1.35em 0 0.55em; line-height: 1.25; }
    h1 { font-size: 24px; }
    h2 { font-size: 20px; border-bottom: 1px solid #f1f5f9; padding-bottom: 4px; }
    h3 { font-size: 17px; }
    p { margin: 0.75em 0; }
    ul, ol { margin: 0.75em 0; padding-left: 1.5em; }
    ul.task-list { list-style: none; padding-left: 0.25em; }
    li.task-item { display: flex; align-items: flex-start; gap: 8px; margin: 0.35em 0; }
    li.task-item input { margin-top: 4px; accent-color: #7545f5; }
    blockquote {
      margin: 1em 0;
      padding: 8px 16px;
      border-left: 3px solid #7545f5;
      background: #f8fafc;
      color: #334155;
      border-radius: 0 8px 8px 0;
    }
    pre {
      background: #0c1224;
      color: #f1f3fa;
      padding: 14px 16px;
      border-radius: 8px;
      overflow-x: auto;
      font-family: 'Cascadia Code', 'Consolas', monospace;
      font-size: 13px;
      line-height: 1.5;
    }
    code {
      font-family: 'Cascadia Code', 'Consolas', monospace;
      background: #f1f5f9;
      color: #5b21b6;
      padding: 2px 5px;
      border-radius: 4px;
      font-size: 0.9em;
    }
    pre code { background: transparent; color: inherit; padding: 0; }
    table { width: 100%; border-collapse: collapse; margin: 1em 0; font-size: 14px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #f8fafc; font-weight: 600; }
    hr { border: none; border-top: 1px solid #e2e8f0; margin: 1.5em 0; }
    img { max-width: 100%; height: auto; border-radius: 8px; margin: 0.75em 0; border: 1px solid #e2e8f0; }
    a { color: #6d28d9; text-decoration: underline; }
  </style>
</head>
<body>
  <article class="page">
    <header class="note-header">
      <h1 class="note-title">${escapeHtml(note.title)}</h1>
      <div class="note-meta">Updated ${escapeHtml(new Date(note.updatedAt).toLocaleString())} · Exported from TWH Desk</div>
      ${tagsHtml}
    </header>
    <main>${bodyFragment}</main>
  </article>
</body>
</html>`;
}

export class NoteExportService {
  public async exportNote(options: {
    note: NoteRecord;
    format: NoteExportFormat;
    dataRoot: string;
    parentWindow?: BrowserWindow | null;
  }): Promise<NoteExportResult> {
    const { note, format, dataRoot, parentWindow } = options;
    const baseName = sanitizeFileName(note.title);

    const filterMap: Record<
      NoteExportFormat,
      { name: string; extensions: string[] }
    > = {
      md: { name: 'Markdown Document', extensions: ['md'] },
      txt: { name: 'Plain Text Document', extensions: ['txt'] },
      html: { name: 'HTML Document', extensions: ['html'] },
      pdf: { name: 'PDF Document', extensions: ['pdf'] },
    };

    const saveOptions = {
      title: `Export "${note.title}"`,
      defaultPath: path.join(dataRoot, 'Exports', `${baseName}.${format}`),
      filters: [filterMap[format]],
    };

    const result =
      parentWindow && !parentWindow.isDestroyed()
        ? await dialog.showSaveDialog(parentWindow, saveOptions)
        : await dialog.showSaveDialog(saveOptions);

    if (result.canceled || !result.filePath) {
      return { cancelled: true, format };
    }

    const destPath = result.filePath;
    fs.mkdirSync(path.dirname(destPath), { recursive: true });

    if (format === 'md') {
      const md = note.contentMarkdown.trimStart().startsWith('# ')
        ? note.contentMarkdown
        : `# ${note.title}\n\n${note.contentMarkdown}`;
      fs.writeFileSync(destPath, md, 'utf8');
      return { filePath: destPath, format };
    }

    if (format === 'txt') {
      const plain = `${note.title}\n${'='.repeat(
        Math.min(note.title.length, 60)
      )}\n\n${markdownToPlainText(note.contentMarkdown)}\n`;
      fs.writeFileSync(destPath, plain, 'utf8');
      return { filePath: destPath, format };
    }

    const html = buildNoteDocumentHtml(note, dataRoot);
    if (format === 'html') {
      fs.writeFileSync(destPath, html, 'utf8');
      return { filePath: destPath, format };
    }

    // PDF export via offscreen BrowserWindow destroyed strictly in finally
    const pdfBuffer = await this.renderHtmlToPdf(html);
    fs.writeFileSync(destPath, pdfBuffer);
    return { filePath: destPath, format };
  }

  private async renderHtmlToPdf(html: string): Promise<Buffer> {
    const tempHtmlPath = path.join(
      os.tmpdir(),
      `twh-note-export-${crypto.randomUUID()}.html`
    );
    fs.writeFileSync(tempHtmlPath, html, 'utf8');

    const offscreenWin = new BrowserWindow({
      show: false,
      width: 900,
      height: 1200,
      backgroundColor: '#ffffff',
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        javascript: false,
      },
    });

    try {
      await offscreenWin.loadFile(tempHtmlPath);
      const pdf = await offscreenWin.webContents.printToPDF({
        printBackground: true,
        pageSize: 'A4',
        margins: {
          top: 0.45,
          bottom: 0.45,
          left: 0.45,
          right: 0.45,
        },
      });
      return Buffer.from(pdf);
    } finally {
      if (!offscreenWin.isDestroyed()) {
        offscreenWin.destroy();
      }
      try {
        if (fs.existsSync(tempHtmlPath)) {
          fs.unlinkSync(tempHtmlPath);
        }
      } catch {
        // Ignore temp file cleanup errors
      }
    }
  }
}
