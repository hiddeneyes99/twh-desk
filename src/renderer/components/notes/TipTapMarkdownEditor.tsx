import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { TableKit } from '@tiptap/extension-table';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { common, createLowlight } from 'lowlight';
import { markdownToTipTapHtml, tipTapJsonToMarkdown } from './markdown-bridge';
import './tiptap-notes.css';

const lowlight = createLowlight(common);

const CODE_LANGUAGES = [
  { value: '', label: 'Auto' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'python', label: 'Python' },
  { value: 'sql', label: 'SQL' },
  { value: 'json', label: 'JSON' },
  { value: 'bash', label: 'Bash' },
  { value: 'css', label: 'CSS' },
  { value: 'xml', label: 'HTML / XML' },
  { value: 'cpp', label: 'C++' },
  { value: 'rust', label: 'Rust' },
  { value: 'markdown', label: 'Markdown' },
] as const;

interface SlashCommandItem {
  id: string;
  label: string;
  description: string;
  icon: string;
  keywords: string;
  run: () => void;
}

export interface TipTapMarkdownEditorProps {
  noteId: string;
  initialMarkdown: string;
  initialJson: string | null;
  onChange: (payload: { contentMarkdown: string; contentJson: string }) => void;
  onUploadImage?: (payload: {
    fileName: string;
    mimeType: string;
    bytesBase64: string;
  }) => Promise<{ assetUrl: string; displayName: string } | null>;
  onPickAndInsertImage?: () => Promise<{
    assetUrl: string;
    displayName: string;
  } | null>;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function resolveInitialContent(
  markdown: string,
  jsonStr: string | null
): JSONContent | string {
  if (jsonStr && jsonStr.trim()) {
    try {
      const parsed = JSON.parse(jsonStr) as JSONContent;
      if (parsed && parsed.type === 'doc') {
        return parsed;
      }
    } catch {
      // Fall back to markdown conversion
    }
  }
  return markdownToTipTapHtml(markdown);
}

export function TipTapMarkdownEditor({
  noteId,
  initialMarkdown,
  initialJson,
  onChange,
  onUploadImage,
  onPickAndInsertImage,
}: TipTapMarkdownEditorProps) {
  const [sourceMode, setSourceMode] = useState(false);
  const [markdownDraft, setMarkdownDraft] = useState(initialMarkdown);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');
  const [slashState, setSlashState] = useState<{
    open: boolean;
    query: string;
    from: number;
    to: number;
    top: number;
    left: number;
    selectedIndex: number;
  }>({
    open: false,
    query: '',
    from: 0,
    to: 0,
    top: 0,
    left: 0,
    selectedIndex: 0,
  });

  const suppressNextUpdateRef = useRef(false);
  const loadedNoteIdRef = useRef<string>(noteId);
  const onChangeRef = useRef(onChange);
  const onUploadImageRef = useRef(onUploadImage);
  const slashStateRef = useRef(slashState);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onUploadImageRef.current = onUploadImage;
  }, [onUploadImage]);

  useEffect(() => {
    slashStateRef.current = slashState;
  }, [slashState]);

  const handleImageFiles = useCallback(
    async (files: FileList | File[], activeEditor: ReturnType<typeof useEditor>) => {
      if (!activeEditor || !onUploadImageRef.current) return;
      const imageFiles = Array.from(files).filter((f) =>
        f.type.startsWith('image/')
      );
      if (imageFiles.length === 0) return;

      for (const file of imageFiles) {
        try {
          const dataUrl = await readFileAsBase64(file);
          const uploaded = await onUploadImageRef.current({
            fileName: file.name || `image-${Date.now()}.png`,
            mimeType: file.type || 'image/png',
            bytesBase64: dataUrl,
          });
          if (uploaded?.assetUrl) {
            activeEditor
              .chain()
              .focus()
              .setImage({
                src: uploaded.assetUrl,
                alt: uploaded.displayName,
              })
              .run();
          }
        } catch {
          // Upload failure handled by parent toast/handler
        }
      }
    },
    []
  );

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        codeBlock: false,
        link: false,
        heading: {
          levels: [1, 2, 3, 4],
        },
      }),
      CodeBlockLowlight.configure({
        lowlight,
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
      TableKit.configure({
        table: {
          resizable: true,
        },
      }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        markdownLinks: true,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
        },
      }),
      Image.configure({
        inline: false,
        allowBase64: false,
      }),
      Placeholder.configure({
        placeholder:
          'Start writing, type / for commands, or use Markdown shortcuts (#, -, 1., - [ ], >, ```)...',
      }),
    ],
    content: resolveInitialContent(initialMarkdown, initialJson),
    editorProps: {
      attributes: {
        'aria-label': 'Note content editor',
        spellcheck: 'true',
      },
      handleClick(_view, _pos, event) {
        const target = event.target;
        if (!(target instanceof HTMLElement)) return false;
        const anchor = target.closest('a');
        if (!anchor) return false;
        const href = anchor.getAttribute('href');
        if (href && (href.startsWith('http://') || href.startsWith('https://'))) {
          event.preventDefault();
          void window.twhDesk?.openExternalUrl(href);
          return true;
        }
        return false;
      },
      handlePaste(_view, event) {
        const files = event.clipboardData?.files;
        if (
          files &&
          files.length > 0 &&
          Array.from(files).some((f) => f.type.startsWith('image/'))
        ) {
          event.preventDefault();
          if (editorRef.current) {
            void handleImageFiles(files, editorRef.current);
          }
          return true;
        }
        return false;
      },
      handleDrop(_view, event, _slice, moved) {
        if (moved) return false;
        const files = event.dataTransfer?.files;
        if (
          files &&
          files.length > 0 &&
          Array.from(files).some((f) => f.type.startsWith('image/'))
        ) {
          event.preventDefault();
          if (editorRef.current) {
            void handleImageFiles(files, editorRef.current);
          }
          return true;
        }
        return false;
      },
      handleKeyDown(_view, event) {
        const currentSlash = slashStateRef.current;
        if (!currentSlash.open) return false;
        if (event.key === 'Escape') {
          event.preventDefault();
          setSlashState((prev) => ({ ...prev, open: false }));
          return true;
        }
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setSlashState((prev) => ({
            ...prev,
            selectedIndex: prev.selectedIndex + 1,
          }));
          return true;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          setSlashState((prev) => ({
            ...prev,
            selectedIndex: Math.max(0, prev.selectedIndex - 1),
          }));
          return true;
        }
        if (event.key === 'Enter') {
          const items = filteredSlashRef.current;
          if (items.length > 0) {
            event.preventDefault();
            const chosen = items[currentSlash.selectedIndex % items.length];
            executeSlashRef.current(chosen);
            return true;
          }
        }
        return false;
      },
    },
    onUpdate({ editor: updatedEditor }) {
      if (suppressNextUpdateRef.current) {
        suppressNextUpdateRef.current = false;
        return;
      }

      const json = updatedEditor.getJSON();
      const markdown = tipTapJsonToMarkdown(json);
      setMarkdownDraft(markdown);
      onChangeRef.current({
        contentMarkdown: markdown,
        contentJson: JSON.stringify(json),
      });

      // Detect slash command trigger
      const { from, empty } = updatedEditor.state.selection;
      if (!empty) {
        setSlashState((prev) => (prev.open ? { ...prev, open: false } : prev));
        return;
      }
      const $from = updatedEditor.state.selection.$from;
      const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc');
      const match = textBefore.match(/(?:^|\s)\/([a-z0-9-]*)$/i);
      if (match) {
        const query = match[1] ?? '';
        const slashFrom = from - query.length - 1;
        const coords = updatedEditor.view.coordsAtPos(from);
        setSlashState({
          open: true,
          query,
          from: slashFrom,
          to: from,
          top: Math.min(window.innerHeight - 280, coords.bottom + 8),
          left: Math.min(window.innerWidth - 260, Math.max(16, coords.left)),
          selectedIndex: 0,
        });
      } else {
        setSlashState((prev) => (prev.open ? { ...prev, open: false } : prev));
      }
    },
  });

  const editorRef = useRef(editor);
  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  // Sync editor content only when switching to a different noteId
  useEffect(() => {
    if (!editor) return;
    if (loadedNoteIdRef.current === noteId) return;
    loadedNoteIdRef.current = noteId;
    setSourceMode(false);
    setMarkdownDraft(initialMarkdown);
    setSlashState((prev) => ({ ...prev, open: false }));

    suppressNextUpdateRef.current = true;
    editor.commands.setContent(
      resolveInitialContent(initialMarkdown, initialJson),
      { emitUpdate: false }
    );
    suppressNextUpdateRef.current = false;
  }, [editor, initialJson, initialMarkdown, noteId]);

  const handleInsertPickedImage = useCallback(async () => {
    if (!editor || !onPickAndInsertImage) return;
    const uploaded = await onPickAndInsertImage();
    if (uploaded?.assetUrl) {
      editor
        .chain()
        .focus()
        .setImage({ src: uploaded.assetUrl, alt: uploaded.displayName })
        .run();
    }
  }, [editor, onPickAndInsertImage]);

  const slashItems = useMemo<SlashCommandItem[]>(() => {
    if (!editor) return [];
    return [
      {
        id: 'h1',
        label: 'Heading 1',
        description: 'Large section title',
        icon: 'format_h1',
        keywords: 'h1 heading title',
        run: () => editor.chain().focus().toggleHeading({ level: 1 }).run(),
      },
      {
        id: 'h2',
        label: 'Heading 2',
        description: 'Medium subsection header',
        icon: 'format_h2',
        keywords: 'h2 heading subtitle',
        run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
      },
      {
        id: 'h3',
        label: 'Heading 3',
        description: 'Compact heading',
        icon: 'format_h3',
        keywords: 'h3 heading',
        run: () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
      },
      {
        id: 'task',
        label: 'Task Checklist',
        description: 'Interactive to-do checkboxes',
        icon: 'check_box',
        keywords: 'todo checklist task checkbox',
        run: () => editor.chain().focus().toggleTaskList().run(),
      },
      {
        id: 'bullet',
        label: 'Bullet List',
        description: 'Unordered list',
        icon: 'format_list_bulleted',
        keywords: 'ul bullet list',
        run: () => editor.chain().focus().toggleBulletList().run(),
      },
      {
        id: 'ordered',
        label: 'Numbered List',
        description: 'Ordered sequence',
        icon: 'format_list_numbered',
        keywords: 'ol numbered ordered list',
        run: () => editor.chain().focus().toggleOrderedList().run(),
      },
      {
        id: 'quote',
        label: 'Blockquote',
        description: 'Callout or citation block',
        icon: 'format_quote',
        keywords: 'quote callout blockquote',
        run: () => editor.chain().focus().toggleBlockquote().run(),
      },
      {
        id: 'code',
        label: 'Code Block',
        description: 'Syntax-highlighted code',
        icon: 'code',
        keywords: 'code pre snippet fence',
        run: () => editor.chain().focus().toggleCodeBlock().run(),
      },
      {
        id: 'table',
        label: 'Table (3×3)',
        description: 'Structured grid with header row',
        icon: 'table_chart',
        keywords: 'table grid matrix',
        run: () =>
          editor
            .chain()
            .focus()
            .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
            .run(),
      },
      {
        id: 'hr',
        label: 'Divider',
        description: 'Horizontal separator line',
        icon: 'horizontal_rule',
        keywords: 'hr divider line rule',
        run: () => editor.chain().focus().setHorizontalRule().run(),
      },
      ...(onPickAndInsertImage
        ? [
            {
              id: 'image',
              label: 'Image',
              description: 'Insert local image into Notes Assets',
              icon: 'image',
              keywords: 'image picture photo img',
              run: () => {
                void handleInsertPickedImage();
              },
            } satisfies SlashCommandItem,
          ]
        : []),
    ];
  }, [editor, handleInsertPickedImage, onPickAndInsertImage]);

  const filteredSlashItems = useMemo(() => {
    const q = slashState.query.trim().toLowerCase();
    if (!q) return slashItems;
    return slashItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [slashItems, slashState.query]);

  const filteredSlashRef = useRef(filteredSlashItems);
  filteredSlashRef.current = filteredSlashItems;

  const executeSlashItem = useCallback(
    (item: SlashCommandItem) => {
      if (!editor) return;
      editor
        .chain()
        .focus()
        .deleteRange({ from: slashStateRef.current.from, to: slashStateRef.current.to })
        .run();
      setSlashState((prev) => ({ ...prev, open: false }));
      item.run();
    },
    [editor]
  );

  const executeSlashRef = useRef(executeSlashItem);
  executeSlashRef.current = executeSlashItem;

  const toggleSourceMode = useCallback(() => {
    if (!editor) return;
    if (!sourceMode) {
      const md = tipTapJsonToMarkdown(editor.getJSON());
      setMarkdownDraft(md);
      setSourceMode(true);
    } else {
      const html = markdownToTipTapHtml(markdownDraft);
      suppressNextUpdateRef.current = true;
      editor.commands.setContent(html, { emitUpdate: false });
      suppressNextUpdateRef.current = false;
      const json = editor.getJSON();
      onChangeRef.current({
        contentMarkdown: markdownDraft,
        contentJson: JSON.stringify(json),
      });
      setSourceMode(false);
    }
  }, [editor, markdownDraft, sourceMode]);

  const handleApplyLink = useCallback(() => {
    if (!editor) return;
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
      setLinkModalOpen(false);
      return;
    }
    const normalized =
      trimmed.startsWith('http://') ||
      trimmed.startsWith('https://') ||
      trimmed.startsWith('mailto:')
        ? trimmed
        : `https://${trimmed}`;
    editor
      .chain()
      .focus()
      .extendMarkRange('link')
      .setLink({ href: normalized })
      .run();
    setLinkModalOpen(false);
  }, [editor, linkUrl]);

  if (!editor) {
    return null;
  }

  const inTable = editor.isActive('table');
  const inCodeBlock = editor.isActive('codeBlock');
  const currentCodeLang = String(editor.getAttributes('codeBlock').language ?? '');

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Formatting Toolbar */}
      <div className="flex flex-wrap items-center gap-1 border-b border-outline-variant bg-surface-container-low px-3 py-2">
        <ToolbarBtn
          icon="undo"
          label="Undo"
          disabled={sourceMode || !editor.can().undo()}
          onClick={() => editor.chain().focus().undo().run()}
        />
        <ToolbarBtn
          icon="redo"
          label="Redo"
          disabled={sourceMode || !editor.can().redo()}
          onClick={() => editor.chain().focus().redo().run()}
        />

        <span className="mx-1 h-4 w-px bg-outline-variant" aria-hidden="true" />

        <ToolbarTextBtn
          text="H1"
          label="Heading 1"
          active={!sourceMode && editor.isActive('heading', { level: 1 })}
          disabled={sourceMode}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        />
        <ToolbarTextBtn
          text="H2"
          label="Heading 2"
          active={!sourceMode && editor.isActive('heading', { level: 2 })}
          disabled={sourceMode}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        />
        <ToolbarTextBtn
          text="H3"
          label="Heading 3"
          active={!sourceMode && editor.isActive('heading', { level: 3 })}
          disabled={sourceMode}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        />

        <span className="mx-1 h-4 w-px bg-outline-variant" aria-hidden="true" />

        <ToolbarBtn
          icon="format_bold"
          label="Bold"
          active={!sourceMode && editor.isActive('bold')}
          disabled={sourceMode}
          onClick={() => editor.chain().focus().toggleBold().run()}
        />
        <ToolbarBtn
          icon="format_italic"
          label="Italic"
          active={!sourceMode && editor.isActive('italic')}
          disabled={sourceMode}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        />
        <ToolbarBtn
          icon="strikethrough_s"
          label="Strikethrough"
          active={!sourceMode && editor.isActive('strike')}
          disabled={sourceMode}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        />
        <ToolbarBtn
          icon="code"
          label="Inline Code"
          active={!sourceMode && editor.isActive('code')}
          disabled={sourceMode}
          onClick={() => editor.chain().focus().toggleCode().run()}
        />

        <span className="mx-1 h-4 w-px bg-outline-variant" aria-hidden="true" />

        <ToolbarBtn
          icon="format_list_bulleted"
          label="Bullet List"
          active={!sourceMode && editor.isActive('bulletList')}
          disabled={sourceMode}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        />
        <ToolbarBtn
          icon="format_list_numbered"
          label="Numbered List"
          active={!sourceMode && editor.isActive('orderedList')}
          disabled={sourceMode}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        />
        <ToolbarBtn
          icon="check_box"
          label="Checklist"
          active={!sourceMode && editor.isActive('taskList')}
          disabled={sourceMode}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
        />
        <ToolbarBtn
          icon="format_quote"
          label="Quote"
          active={!sourceMode && editor.isActive('blockquote')}
          disabled={sourceMode}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        />
        <ToolbarBtn
          icon="data_object"
          label="Code Block"
          active={!sourceMode && inCodeBlock}
          disabled={sourceMode}
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        />
        <ToolbarBtn
          icon="table_chart"
          label="Insert Table"
          active={!sourceMode && inTable}
          disabled={sourceMode}
          onClick={() =>
            editor
              .chain()
              .focus()
              .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
              .run()
          }
        />
        <ToolbarBtn
          icon="link"
          label="Insert / Edit Link"
          active={!sourceMode && editor.isActive('link')}
          disabled={sourceMode}
          onClick={() => {
            const prevHref = String(editor.getAttributes('link').href ?? '');
            setLinkUrl(prevHref || 'https://');
            setLinkModalOpen((prev) => !prev);
          }}
        />
        {onPickAndInsertImage && (
          <ToolbarBtn
            icon="image"
            label="Insert Image"
            disabled={sourceMode}
            onClick={() => void handleInsertPickedImage()}
          />
        )}
        <ToolbarBtn
          icon="horizontal_rule"
          label="Divider"
          disabled={sourceMode}
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
        />

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={toggleSourceMode}
            className={`inline-flex h-7 items-center gap-1.5 rounded px-2.5 font-label text-label-sm border transition-colors ${
              sourceMode
                ? 'border-primary bg-primary-container text-on-primary-container'
                : 'border-outline-variant bg-surface-container text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              {sourceMode ? 'visibility' : 'markdown'}
            </span>
            {sourceMode ? 'WYSIWYG' : 'Markdown'}
          </button>
        </div>
      </div>

      {/* Inline Link Editor Popover */}
      {linkModalOpen && !sourceMode && (
        <div className="flex flex-wrap items-center gap-2 border-b border-outline-variant bg-surface-container px-4 py-2">
          <span className="font-label text-label-sm text-on-surface-variant">
            Link URL:
          </span>
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleApplyLink();
              } else if (e.key === 'Escape') {
                setLinkModalOpen(false);
              }
            }}
            placeholder="https://example.com"
            className="h-8 flex-1 min-w-[200px] rounded border border-outline-variant bg-surface-container-low px-2.5 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
          />
          <button
            type="button"
            onClick={handleApplyLink}
            className="twh-btn twh-btn-primary h-8 px-3"
          >
            Apply
          </button>
          {editor.isActive('link') && (
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().unsetLink().run();
                setLinkModalOpen(false);
              }}
              className="twh-btn twh-btn-danger h-8 px-2.5"
            >
              Remove
            </button>
          )}
          <button
            type="button"
            onClick={() => setLinkModalOpen(false)}
            className="twh-btn twh-btn-ghost h-8 px-2"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Contextual Code Block / Table Bar */}
      {!sourceMode && (inCodeBlock || inTable) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-outline-variant bg-surface-container px-4 py-1.5 text-label-sm">
          {inCodeBlock && (
            <label className="flex items-center gap-2 text-on-surface-variant font-label text-label-sm">
              <span>Language:</span>
              <select
                value={currentCodeLang}
                onChange={(e) =>
                  editor
                    .chain()
                    .focus()
                    .updateAttributes('codeBlock', { language: e.target.value })
                    .run()
                }
                className="h-7 rounded border border-outline-variant bg-surface-container-low px-2 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
              >
                {CODE_LANGUAGES.map((lang) => (
                  <option key={lang.value || 'auto'} value={lang.value}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {inTable && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-label text-label-sm text-on-surface-variant mr-1">
                Table:
              </span>
              <button
                type="button"
                onClick={() => editor.chain().focus().addRowAfter().run()}
                className="rounded border border-outline-variant bg-surface-container-low px-2 py-0.5 font-label text-label-sm text-on-surface hover:border-secondary"
              >
                + Row
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().addColumnAfter().run()}
                className="rounded border border-outline-variant bg-surface-container-low px-2 py-0.5 font-label text-label-sm text-on-surface hover:border-secondary"
              >
                + Col
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().deleteRow().run()}
                className="rounded border border-outline-variant bg-surface-container-low px-2 py-0.5 font-label text-label-sm text-on-surface-variant hover:text-error"
              >
                - Row
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().deleteColumn().run()}
                className="rounded border border-outline-variant bg-surface-container-low px-2 py-0.5 font-label text-label-sm text-on-surface-variant hover:text-error"
              >
                - Col
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().deleteTable().run()}
                className="rounded border border-error/40 bg-error/10 px-2 py-0.5 font-label text-label-sm text-error"
              >
                Delete Table
              </button>
            </div>
          )}
        </div>
      )}

      {/* Editor Surface */}
      {sourceMode ? (
        <textarea
          aria-label="Raw Markdown editor"
          value={markdownDraft}
          onChange={(e) => {
            const nextMd = e.target.value;
            setMarkdownDraft(nextMd);
            onChangeRef.current({
              contentMarkdown: nextMd,
              contentJson: JSON.stringify(
                editor.getJSON()
              ),
            });
          }}
          placeholder="# Write Markdown directly..."
          className="flex-1 w-full resize-none bg-surface-container-low p-5 font-mono text-[13px] leading-relaxed text-on-surface focus:outline-none min-h-[380px]"
        />
      ) : (
        <div className="twh-tiptap-editor flex-1 overflow-y-auto px-6 py-5">
          <EditorContent editor={editor} />
        </div>
      )}

      {/* Slash Command Floating Menu */}
      {slashState.open && !sourceMode && filteredSlashItems.length > 0 && (
        <div
          role="listbox"
          aria-label="Insert block"
          style={{
            top: `${slashState.top}px`,
            left: `${slashState.left}px`,
          }}
          className="fixed z-[75] w-64 max-h-64 overflow-y-auto rounded-lg border border-outline bg-surface-container p-1.5 shadow-2xl"
        >
          {filteredSlashItems.map((item, idx) => {
            const active = idx === slashState.selectedIndex % filteredSlashItems.length;
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  executeSlashItem(item);
                }}
                className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left transition-colors ${
                  active
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface hover:bg-surface-container-high'
                }`}
              >
                <span
                  className="material-symbols-outlined text-[18px] text-secondary shrink-0"
                  aria-hidden="true"
                >
                  {item.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-label text-label-sm truncate">{item.label}</div>
                  <div className="font-body text-[11px] text-on-surface-variant truncate">
                    {item.description}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ToolbarBtn({
  icon,
  label,
  active = false,
  disabled = false,
  onClick,
}: {
  icon: string;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-7 w-7 items-center justify-center rounded transition-colors disabled:opacity-35 ${
        active
          ? 'bg-primary text-on-primary'
          : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
      }`}
    >
      <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
        {icon}
      </span>
    </button>
  );
}

function ToolbarTextBtn({
  text,
  label,
  active = false,
  disabled = false,
  onClick,
}: {
  text: string;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-7 px-2 items-center justify-center rounded font-mono text-mono-sm font-semibold transition-colors disabled:opacity-35 ${
        active
          ? 'bg-primary text-on-primary'
          : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
      }`}
    >
      {text}
    </button>
  );
}
