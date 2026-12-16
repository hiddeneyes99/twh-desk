export interface NoteTemplate {
  id: string;
  label: string;
  icon: string;
  defaultTitle: string;
  tags: string[];
  content: string;
}

export const NOTE_TEMPLATES: readonly NoteTemplate[] = [
  {
    id: 'blank',
    label: 'Blank Note',
    icon: 'note_add',
    defaultTitle: 'Untitled Note',
    tags: [],
    content: '',
  },
  {
    id: 'meeting',
    label: 'Meeting Notes',
    icon: 'groups',
    defaultTitle: 'Meeting Notes',
    tags: ['meeting'],
    content: `# Meeting Notes

## Attendees
- 

## Agenda
- 

## Key Decisions
- 

## Action Items
- [ ] Follow up on deliverables
`,
  },
  {
    id: 'architecture',
    label: 'Architecture Doc',
    icon: 'architecture',
    defaultTitle: 'Architecture Specification',
    tags: ['architecture', 'spec'],
    content: `# Architecture Specification

## Overview
Describe the problem, goals, and non-goals.

## Data Flow & Components
- **Component A:** Responsibility
- **Component B:** Responsibility

## Implementation Snippet
\`\`\`ts
export interface ModuleContract {
  id: string;
}
\`\`\`

## Open Questions
- [ ] Confirm edge cases
`,
  },
  {
    id: 'incident',
    label: 'Bug / Debug Log',
    icon: 'bug_report',
    defaultTitle: 'Debug Investigation',
    tags: ['debug', 'bug'],
    content: `# Bug Investigation

## Symptoms
What failed and how to reproduce.

## Root Cause
> Summarize findings here.

## Fix & Verification
- [ ] Write regression test
- [ ] Verify build and launch
`,
  },
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderMarkdownToHtml(markdown: string): string {
  const lines = markdown.split(/\r?\n/);
  const out: string[] = [];
  let inCode = false;
  let codeLines: string[] = [];

  for (const rawLine of lines) {
    if (rawLine.trim().startsWith('```')) {
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        out.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        inCode = false;
      }
      continue;
    }

    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }

    const line = rawLine.trim();
    if (!line) {
      out.push('<br />');
      continue;
    }
    if (line.startsWith('### ')) {
      out.push(`<h3>${escapeHtml(line.slice(4))}</h3>`);
    } else if (line.startsWith('## ')) {
      out.push(`<h2>${escapeHtml(line.slice(3))}</h2>`);
    } else if (line.startsWith('# ')) {
      out.push(`<h1>${escapeHtml(line.slice(2))}</h1>`);
    } else if (line.startsWith('> ')) {
      out.push(`<blockquote>${escapeHtml(line.slice(2))}</blockquote>`);
    } else if (line.startsWith('- [x] ') || line.startsWith('- [X] ')) {
      out.push(`<p>&#9745; <s>${escapeHtml(line.slice(6))}</s></p>`);
    } else if (line.startsWith('- [ ] ')) {
      out.push(`<p>&#9744; ${escapeHtml(line.slice(6))}</p>`);
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      out.push(`<li>${escapeHtml(line.slice(2))}</li>`);
    } else {
      out.push(`<p>${escapeHtml(line)}</p>`);
    }
  }

  if (inCode && codeLines.length > 0) {
    out.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
  }

  return out.join('\n');
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
