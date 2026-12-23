import { useState, type ReactNode } from 'react';
import { tokenizeInlineMarkdown } from '../../utils/markdown-editor-keys';

interface NoteMarkdownPreviewProps {
  content: string;
  monospaceCode?: boolean;
  onToggleCheckbox?: (lineIndex: number) => void;
}

function openExternalHref(href: string): void {
  if (window.twhDesk?.openResourcePath) {
    void window.twhDesk.openResourcePath(href);
  } else {
    window.open(href, '_blank', 'noopener,noreferrer');
  }
}

function renderInline(
  text: string,
  monospaceCode = true,
  depth = 0
): ReactNode[] {
  if (depth > 3) return [text];
  const tokens = tokenizeInlineMarkdown(text);
  return tokens.map((tok, idx) => {
    switch (tok.type) {
      case 'code':
        return (
          <code
            key={idx}
            className={`rounded bg-surface-container-highest px-1.5 py-0.5 ${
              monospaceCode ? 'font-mono' : 'font-body'
            } text-[12px] text-secondary`}
          >
            {tok.text}
          </code>
        );
      case 'bold':
        return (
          <strong key={idx} className="font-semibold text-on-surface">
            {renderInline(tok.text, monospaceCode, depth + 1)}
          </strong>
        );
      case 'italic':
        return (
          <em key={idx} className="italic text-on-surface/90">
            {renderInline(tok.text, monospaceCode, depth + 1)}
          </em>
        );
      case 'strike':
        return (
          <del key={idx} className="line-through text-on-surface-variant">
            {renderInline(tok.text, monospaceCode, depth + 1)}
          </del>
        );
      case 'link':
        return (
          <a
            key={idx}
            href={tok.href}
            title={`Open link: ${tok.href}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openExternalHref(tok.href);
            }}
            className="inline-flex items-center gap-1 text-secondary underline decoration-secondary/60 underline-offset-2 hover:text-primary hover:decoration-primary cursor-pointer break-all transition-colors"
          >
            <span>{renderInline(tok.label, monospaceCode, depth + 1)}</span>
            <span
              className="material-symbols-outlined text-[13px] shrink-0 no-underline opacity-80"
              aria-hidden="true"
            >
              open_in_new
            </span>
          </a>
        );
      default:
        return tok.text;
    }
  });
}

function CodeBlock({
  lang,
  code,
  monospaceCode = true,
}: {
  lang: string;
  code: string;
  monospaceCode?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="my-2 overflow-hidden rounded-lg border border-outline bg-[#0B1120] text-[#E2E8F0]">
      <div className="flex items-center justify-between border-b border-white/10 bg-white/5 px-3 py-1.5">
        <span className="font-mono text-[11px] uppercase tracking-wider text-secondary">
          {lang || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-label text-[11px] text-white/80 hover:bg-white/10 hover:text-white"
        >
          <span className="material-symbols-outlined text-xs" aria-hidden="true">
            {copied ? 'check' : 'content_copy'}
          </span>
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre
        className={`overflow-x-auto p-3 ${
          monospaceCode ? 'font-mono' : 'font-body'
        } text-[12.5px] leading-relaxed`}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function NoteMarkdownPreview({
  content,
  monospaceCode = true,
  onToggleCheckbox,
}: NoteMarkdownPreviewProps) {
  if (!content.trim()) {
    return (
      <p className="font-body text-body-sm text-on-surface-variant">
        Start writing Markdown on the left to see the live formatted preview.
      </p>
    );
  }

  const lines = content.split(/\r?\n/);
  const nodes: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      nodes.push(
        <CodeBlock
          key={`code-${i}`}
          lang={lang}
          code={codeLines.join('\n')}
          monospaceCode={monospaceCode}
        />
      );
      i++;
      continue;
    }

    const orderedMatch = /^(\d+)\.\s+(.*)$/.exec(trimmed);

    if (!trimmed) {
      nodes.push(<div key={`sp-${i}`} className="h-2" />);
    } else if (trimmed === '---') {
      nodes.push(
        <hr key={`hr-${i}`} className="my-2 border-outline-variant" />
      );
    } else if (trimmed.startsWith('### ')) {
      nodes.push(
        <h3 key={`h3-${i}`} className="mt-2 font-headline text-title-md text-on-surface">
          {renderInline(trimmed.slice(4), monospaceCode)}
        </h3>
      );
    } else if (trimmed.startsWith('## ')) {
      nodes.push(
        <h2 key={`h2-${i}`} className="mt-3 font-headline text-title-lg text-secondary">
          {renderInline(trimmed.slice(3), monospaceCode)}
        </h2>
      );
    } else if (trimmed.startsWith('# ')) {
      nodes.push(
        <h1 key={`h1-${i}`} className="mt-1 font-headline text-headline-md text-on-surface">
          {renderInline(trimmed.slice(2), monospaceCode)}
        </h1>
      );
    } else if (trimmed.startsWith('> ')) {
      nodes.push(
        <blockquote
          key={`q-${i}`}
          className="my-1 border-l-2 border-secondary bg-surface-container-low/80 px-3 py-1.5 font-body text-body-sm italic text-on-surface/90 rounded-r"
        >
          {renderInline(trimmed.slice(2), monospaceCode)}
        </blockquote>
      );
    } else if (
      trimmed.startsWith('- [ ] ') ||
      trimmed.startsWith('- [x] ') ||
      trimmed.startsWith('- [X] ')
    ) {
      const checked = !trimmed.startsWith('- [ ] ');
      const lineIdx = i;
      nodes.push(
        <button
          key={`chk-${i}`}
          type="button"
          onClick={() => onToggleCheckbox?.(lineIdx)}
          className="flex items-start gap-2 py-0.5 text-left group"
        >
          <span
            className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
              checked
                ? 'border-success bg-success text-on-success'
                : 'border-outline bg-surface-container-low text-transparent group-hover:border-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[11px]" aria-hidden="true">
              check
            </span>
          </span>
          <span
            className={`font-body text-body-sm ${
              checked ? 'line-through text-on-surface-variant' : 'text-on-surface'
            }`}
          >
            {renderInline(trimmed.slice(6), monospaceCode)}
          </span>
        </button>
      );
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      nodes.push(
        <div key={`li-${i}`} className="flex items-start gap-2 pl-1 font-body text-body-sm text-on-surface">
          <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-secondary shrink-0" />
          <span>{renderInline(trimmed.slice(2), monospaceCode)}</span>
        </div>
      );
    } else if (orderedMatch) {
      nodes.push(
        <div key={`ol-${i}`} className="flex items-start gap-2 pl-1 font-body text-body-sm text-on-surface">
          <span className="font-mono text-xs font-semibold text-secondary shrink-0 mt-0.5">
            {orderedMatch[1]}.
          </span>
          <span>{renderInline(orderedMatch[2], monospaceCode)}</span>
        </div>
      );
    } else {
      nodes.push(
        <p key={`p-${i}`} className="font-body text-body-sm text-on-surface/90 leading-relaxed">
          {renderInline(trimmed, monospaceCode)}
        </p>
      );
    }

    i++;
  }

  return <div className="flex flex-col gap-1">{nodes}</div>;
}
