import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  NoteExportFormat,
  NoteFolderRecord,
  NoteRecord,
  UpdateNoteInput,
} from '../../../shared/notes';
import type { ProjectRecord } from '../../../shared/projects';
import type { TaskRecord } from '../../../shared/tasks';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useAppSettings } from '../../contexts/SettingsContext';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';
import { ReminderModal } from '../reminders/ReminderModal';
import { TargetRemindersCard } from '../reminders/TargetRemindersCard';
import {
  computeSmartEditorKeyEdit,
  computeSmartUrlPaste,
} from '../../utils/markdown-editor-keys';
import { getTaskCode } from '../tasks/task-utils';
import { NoteMarkdownPreview } from './NoteMarkdownPreview';
import { formatBytes, renderMarkdownToHtml } from './note-utils';

interface NoteEditorPageProps {
  note: NoteRecord;
  allNotes: readonly NoteRecord[];
  folders: readonly NoteFolderRecord[];
  projects: readonly ProjectRecord[];
  tasks: readonly TaskRecord[];
  onBack: () => void;
  onUpdate: (id: string, input: UpdateNoteInput) => Promise<void>;
  onDuplicate: (note: NoteRecord) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onAttachFile: (noteId: string) => Promise<void>;
  onDeleteAttachment: (noteId: string, attachmentId: string) => Promise<void>;
  onOpenNote: (noteId: string) => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

type EditorViewMode = 'write' | 'split' | 'preview';

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatSavedTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function NoteEditorPage({
  note,
  allNotes,
  folders,
  projects,
  tasks,
  onBack,
  onUpdate,
  onDuplicate,
  onDelete,
  onAttachFile,
  onDeleteAttachment,
  onOpenNote,
  onNotify,
}: NoteEditorPageProps) {
  const { settings } = useAppSettings();
  const [titleDraft, setTitleDraft] = useState(note.title);
  const [contentDraft, setContentDraft] = useState(note.content);
  const [tagsDraft, setTagsDraft] = useState(note.tags.join(', '));
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [editorMode, setEditorMode] = useState<EditorViewMode>('split');
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const [propertiesExpanded, setPropertiesExpanded] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [exportFmt, setExportFmt] = useState<NoteExportFormat>(() =>
    settings.notes.exportFormat === 'HTML (.html)'
      ? 'html'
      : settings.notes.exportFormat === 'PDF (.pdf)'
      ? 'pdf'
      : 'md'
  );
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const activeIdRef = useRef(note.id);

  useEffect(() => {
    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    activeIdRef.current = note.id;
    setTitleDraft(note.title);
    setContentDraft(note.content);
    setTagsDraft(note.tags.join(', '));
    setSaveState('saved');
    setMoreMenuOpen(false);
  }, [note.id]);

  useEffect(() => {
    const onDocClick = () => setMoreMenuOpen(false);
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const commitUpdate = async (patch: UpdateNoteInput) => {
    setSaveState('saving');
    try {
      await onUpdate(note.id, patch);
      setSaveState('saved');
    } catch {
      setSaveState('error');
    }
  };

  const scheduleAutosave = (nextTitle: string, nextContent: string) => {
    if (!settings.notes.autoSave) return;
    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    setSaveState('saving');
    const targetId = note.id;
    autosaveTimerRef.current = window.setTimeout(() => {
      if (activeIdRef.current !== targetId) return;
      void commitUpdate({ title: nextTitle, content: nextContent });
    }, 500);
  };

  const insertAtCursor = (before: string, after = '', placeholder = '') => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = contentDraft.slice(start, end) || placeholder;
    const next =
      contentDraft.slice(0, start) +
      before +
      selected +
      after +
      contentDraft.slice(end);
    setContentDraft(next);
    scheduleAutosave(titleDraft, next);
    window.setTimeout(() => {
      el.focus();
      const pos = start + before.length + selected.length;
      el.setSelectionRange(pos, pos);
    }, 0);
  };

  const handleToggleCheckbox = (lineIndex: number) => {
    const lines = contentDraft.split(/\r?\n/);
    const target = lines[lineIndex];
    if (target === undefined) return;
    if (target.trimStart().startsWith('- [ ] ')) {
      lines[lineIndex] = target.replace('- [ ] ', '- [x] ');
    } else if (/^- \[[xX]\] /.test(target.trimStart())) {
      lines[lineIndex] = target.replace(/- \[[xX]\] /, '- [ ] ');
    }
    const next = lines.join('\n');
    setContentDraft(next);
    void commitUpdate({ content: next });
  };

  const wordCount = useMemo(() => {
    const trimmed = contentDraft.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [contentDraft]);

  const currentFolder = useMemo(
    () => folders.find((f) => f.id === note.folderId) ?? null,
    [folders, note.folderId]
  );

  const linkedProject = useMemo(
    () => projects.find((p) => p.id === note.projectId) ?? null,
    [projects, note.projectId]
  );

  const linkedTask = useMemo(
    () => tasks.find((t) => t.id === note.taskId) ?? null,
    [tasks, note.taskId]
  );

  const relatedNotes = useMemo(
    () =>
      allNotes
        .filter(
          (n) =>
            n.id !== note.id &&
            ((note.projectId && n.projectId === note.projectId) ||
              (note.taskId && n.taskId === note.taskId) ||
              n.tags.some((t) => note.tags.includes(t)))
        )
        .slice(0, 4),
    [allNotes, note.id, note.projectId, note.taskId, note.tags]
  );

  const folderOptions = useMemo<DropdownOption<string>[]>(
    () => [
      { value: '', label: 'Unfiled', icon: 'folder_off' },
      ...folders.map((f) => ({
        value: f.id,
        label: f.name,
        icon: f.icon || 'folder',
      })),
    ],
    [folders]
  );

  const projectOptions = useMemo<DropdownOption<string>[]>(
    () => [
      { value: '', label: 'None', icon: 'folder_off' },
      ...projects.map((p) => ({
        value: p.id,
        label: p.name,
        icon: p.iconType === 'icon' ? p.iconValue : 'folder_special',
      })),
    ],
    [projects]
  );

  const taskOptions = useMemo<DropdownOption<string>[]>(
    () => [
      { value: '', label: 'None', icon: 'link_off' },
      ...tasks.map((t) => ({
        value: t.id,
        label: `${getTaskCode(t)} — ${t.title}`,
        icon: 'checklist',
      })),
    ],
    [tasks]
  );

  const exportPreviewText = useMemo(() => {
    if (exportFmt === 'md') {
      return `# ${titleDraft || note.title}\n\n${contentDraft}`;
    }
    if (exportFmt === 'txt') {
      return `${titleDraft || note.title}\n${'='.repeat((titleDraft || note.title).length)}\n\n${contentDraft.replace(/^#{1,6}\s+/gm, '')}`;
    }
    if (exportFmt === 'html') {
      return renderMarkdownToHtml(contentDraft);
    }
    return `PDF Document Preview (${wordCount} words)\nTitle: ${titleDraft || note.title}\n\n${contentDraft.slice(0, 600)}`;
  }, [exportFmt, titleDraft, note.title, contentDraft, wordCount]);

  return (
    <div
      id="page-note-editor"
      className="col-span-12 flex-1 flex flex-col gap-gutter-md animate-page-enter"
    >
      {/* Editor Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-outline-variant pb-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="twh-btn twh-btn-secondary"
          >
            <span className="material-symbols-outlined text-base text-secondary" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Notes</span>
          </button>

          <nav
            aria-label="Folder Breadcrumb"
            className="flex items-center gap-1.5 font-body text-body-sm text-on-surface-variant"
          >
            <button
              type="button"
              onClick={onBack}
              className="hover:text-on-surface hover:underline"
            >
              Notes
            </button>
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              chevron_right
            </span>
            <span className="text-secondary font-medium">
              {currentFolder?.name ?? 'Unfiled'}
            </span>
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              chevron_right
            </span>
            <span className="text-on-surface truncate max-w-xs">
              {titleDraft || 'Untitled Note'}
            </span>
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-mono-sm ${
              saveState === 'saving'
                ? 'border-warning/30 bg-warning/10 text-warning'
                : saveState === 'error'
                ? 'border-error/30 bg-error/10 text-error'
                : 'border-success/30 bg-success/10 text-success'
            }`}
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              {saveState === 'saving'
                ? 'sync'
                : saveState === 'error'
                ? 'error'
                : 'check_circle'}
            </span>
            <span>
              {saveState === 'saving'
                ? 'Saving...'
                : saveState === 'error'
                ? 'Save Error'
                : 'Saved'}
            </span>
          </span>

          {settings.notes.wordCountVisible && (
            <span className="hidden sm:inline-flex items-center rounded-full border border-outline-variant bg-surface-container-low px-2.5 py-1 font-mono text-mono-sm text-on-surface-variant">
              {wordCount} words
            </span>
          )}
          <span className="hidden md:inline font-mono text-mono-sm text-on-surface-variant">
            Last saved {formatSavedTime(note.updatedAt)}
          </span>

          <button
            type="button"
            onClick={() => void commitUpdate({ isPinned: !note.isPinned })}
            title={note.isPinned ? 'Unpin Note' : 'Pin Note'}
            className={`twh-btn-icon h-9 w-9 ${note.isPinned ? 'text-secondary border-secondary/40' : ''}`}
          >
            <span className="material-symbols-outlined text-lg">push_pin</span>
          </button>

          <button
            type="button"
            onClick={() => void commitUpdate({ isFavorite: !note.isFavorite })}
            title={note.isFavorite ? 'Remove Favorite' : 'Favorite Note'}
            className={`twh-btn-icon h-9 w-9 ${note.isFavorite ? 'text-warning border-warning/40' : ''}`}
          >
            <span className="material-symbols-outlined text-lg">star</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFocusMode((v) => {
                const next = !v;
                if (next) {
                  setConnectionsOpen(false);
                  setPropertiesExpanded(false);
                }
                return next;
              });
            }}
            title={focusMode ? 'Exit Focus Mode' : 'Focus Mode'}
            className={`twh-btn-icon h-9 w-9 ${focusMode ? 'text-secondary border-secondary/40' : ''}`}
          >
            <span className="material-symbols-outlined text-lg">
              {focusMode ? 'fullscreen_exit' : 'fullscreen'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setReminderModalOpen(true)}
            title="Set Notification Timing"
            className="twh-btn-icon h-9 w-9 text-secondary"
          >
            <span className="material-symbols-outlined text-lg">
              notifications_active
            </span>
          </button>

          <button
            type="button"
            onClick={() => setConnectionsOpen((v) => !v)}
            className={`twh-btn h-9 px-3 ${
              connectionsOpen ? 'twh-btn-primary' : 'twh-btn-secondary'
            }`}
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              hub
            </span>
            <span>Connections</span>
          </button>

          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            className="twh-btn twh-btn-secondary h-9 px-3"
          >
            <span className="material-symbols-outlined text-base text-secondary" aria-hidden="true">
              download
            </span>
            <span>Export</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMoreMenuOpen((v) => !v);
              }}
              aria-label="More note actions"
              className="twh-btn-icon h-9 w-9"
            >
              <span className="material-symbols-outlined text-lg">more_vert</span>
            </button>
            {moreMenuOpen && (
              <div
                onMouseDown={(e) => e.stopPropagation()}
                className="animate-modal-enter absolute right-0 top-10 z-40 w-52 rounded-xl border border-outline bg-surface-container p-1.5 shadow-2xl"
              >
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    void onDuplicate(note);
                  }}
                  className="twh-dd-option"
                >
                  <span className="inline-flex items-center gap-2">
                    <span className="material-symbols-outlined text-base">
                      content_copy
                    </span>
                    Duplicate Note
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    if (!settings.general.confirmDelete) {
                      void onDelete(note.id);
                      return;
                    }
                    setConfirmDeleteOpen(true);
                  }}
                  className="twh-dd-option text-error"
                >
                  <span className="inline-flex items-center gap-2">
                    <span className="material-symbols-outlined text-base">
                      delete
                    </span>
                    Delete Note
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Editor Body + Optional Knowledge Connections Panel */}
      <div className="flex-1 flex flex-col lg:flex-row gap-6 items-start">
        {/* Main Writing Workspace */}
        <div className="flex-1 min-w-0 w-full flex flex-col gap-5">
          {/* Note Title & Collapsible Properties Strip */}
          {!focusMode && (
            <section
              aria-label="Note Properties"
              className="rounded-xl border border-outline-variant bg-surface-container-low px-5 py-3.5 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-3">
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => {
                    const next = e.target.value;
                    setTitleDraft(next);
                    scheduleAutosave(next, contentDraft);
                  }}
                  placeholder="Untitled Note..."
                  className="w-full border-0 bg-transparent p-0 font-headline text-headline-lg text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:ring-0"
                />
                <button
                  type="button"
                  onClick={() => setPropertiesExpanded((v) => !v)}
                  className="twh-btn twh-btn-secondary h-8 px-3 shrink-0 text-xs"
                >
                  <span className="material-symbols-outlined text-sm">
                    {propertiesExpanded ? 'expand_less' : 'tune'}
                  </span>
                  <span>{propertiesExpanded ? 'Hide Details' : 'Details'}</span>
                </button>
              </div>

              {!propertiesExpanded ? (
                <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                  <span className="inline-flex items-center gap-1 rounded-md border border-outline-variant bg-surface-container px-2 py-0.5">
                    <span className="material-symbols-outlined text-xs text-secondary">folder</span>
                    {currentFolder?.name ?? 'Unfiled'}
                  </span>
                  {linkedProject && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-primary/35 bg-primary/15 px-2 py-0.5 text-tertiary">
                      <span className="material-symbols-outlined text-xs">folder_special</span>
                      {linkedProject.name}
                    </span>
                  )}
                  {linkedTask && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-tertiary/35 bg-tertiary/10 px-2 py-0.5 text-secondary font-mono">
                      {getTaskCode(linkedTask)}
                    </span>
                  )}
                  {note.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-full border border-outline-variant bg-surface-container px-2 py-0.5 font-mono text-[11px] text-secondary"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-3 border-t border-outline-variant">
                    <div className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Folder
                      </span>
                      <CustomDropdown
                        value={note.folderId ?? ''}
                        options={folderOptions}
                        fullWidth
                        ariaLabel="Note folder"
                        onChange={(fid) => void commitUpdate({ folderId: fid || null })}
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Tags (comma separated)
                      </span>
                      <input
                        type="text"
                        value={tagsDraft}
                        onChange={(e) => setTagsDraft(e.target.value)}
                        onBlur={() => {
                          const parsed = tagsDraft
                            .split(',')
                            .map((t) => t.trim().replace(/^#/, ''))
                            .filter(Boolean);
                          void commitUpdate({ tags: parsed });
                        }}
                        placeholder="e.g. architecture, osint"
                        className="h-9 rounded-lg border border-outline-variant bg-surface-container px-3 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Created
                      </span>
                      <div className="h-9 flex items-center px-3 rounded-lg border border-outline-variant bg-surface-container font-mono text-mono-sm text-on-surface-variant">
                        {formatShortDate(note.createdAt)}
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Modified
                      </span>
                      <div className="h-9 flex items-center px-3 rounded-lg border border-outline-variant bg-surface-container font-mono text-mono-sm text-secondary">
                        {formatShortDate(note.updatedAt)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-3 border-t border-outline-variant">
                    <div className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Related Project
                      </span>
                      <CustomDropdown
                        value={note.projectId ?? ''}
                        options={projectOptions}
                        fullWidth
                        ariaLabel="Related Project"
                        onChange={(pid) => void commitUpdate({ projectId: pid || null })}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Related Task
                      </span>
                      <CustomDropdown
                        value={note.taskId ?? ''}
                        options={taskOptions}
                        fullWidth
                        ariaLabel="Related Task"
                        onChange={(tid) => void commitUpdate({ taskId: tid || null })}
                      />
                    </div>
                  </div>
                </>
              )}
            </section>
          )}

          {!focusMode && (
            <TargetRemindersCard
              targetType="note"
              targetId={note.id}
              targetTitle={titleDraft || note.title}
              compact
            />
          )}

          {/* Rich Text / Markdown Toolbar & Editor Surface */}
          <section
            aria-label="Rich Text Editor"
            className="rounded-xl border border-outline-variant bg-surface-container overflow-hidden flex flex-col"
          >
            <div className="flex flex-wrap items-center gap-1 border-b border-outline-variant bg-surface-container-low px-3 py-2.5">
              <button
                type="button"
                onClick={() => insertAtCursor('# ', '', 'Heading 1')}
                className="tb-btn"
              >
                H1
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('## ', '', 'Heading 2')}
                className="tb-btn"
              >
                H2
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('### ', '', 'Heading 3')}
                className="tb-btn"
              >
                H3
              </button>
              <span className="mx-1 h-5 w-px bg-outline-variant" />
              <button
                type="button"
                onClick={() => insertAtCursor('**', '**', 'bold')}
                title="Bold"
                className="tb-btn"
              >
                <span className="material-symbols-outlined text-base">format_bold</span>
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('*', '*', 'italic')}
                title="Italic"
                className="tb-btn"
              >
                <span className="material-symbols-outlined text-base">format_italic</span>
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('~~', '~~', 'strike')}
                title="Strikethrough"
                className="tb-btn"
              >
                <span className="material-symbols-outlined text-base">
                  format_strikethrough
                </span>
              </button>
              <span className="mx-1 h-5 w-px bg-outline-variant" />
              <button
                type="button"
                onClick={() => insertAtCursor('- ', '', 'List item')}
                title="Bullet List"
                className="tb-btn"
              >
                <span className="material-symbols-outlined text-base">
                  format_list_bulleted
                </span>
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('1. ', '', 'Step 1')}
                title="Numbered List"
                className="tb-btn"
              >
                <span className="material-symbols-outlined text-base">
                  format_list_numbered
                </span>
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('- [ ] ', '', 'Checklist item')}
                title="Checklist"
                className="tb-btn"
              >
                <span className="material-symbols-outlined text-base">checklist</span>
              </button>
              <span className="mx-1 h-5 w-px bg-outline-variant" />
              <button
                type="button"
                onClick={() =>
                  insertAtCursor('\n```ts\n', '\n```\n', '// code snippet')
                }
                title="Code Block"
                className="tb-btn"
              >
                <span className="material-symbols-outlined text-base">code</span>
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('> ', '', 'Blockquote')}
                title="Blockquote"
                className="tb-btn"
              >
                <span className="material-symbols-outlined text-base">format_quote</span>
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('[', '](https://)', 'link text')}
                title="Hyperlink"
                className="tb-btn"
              >
                <span className="material-symbols-outlined text-base">link</span>
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('\n---\n')}
                title="Divider"
                className="tb-btn"
              >
                <span className="material-symbols-outlined text-base">
                  horizontal_rule
                </span>
              </button>
              <span className="mx-1 h-5 w-px bg-outline-variant" />
              <button
                type="button"
                onClick={() => void onAttachFile(note.id)}
                title="Attach File"
                className="tb-btn"
              >
                <span className="material-symbols-outlined text-base">attach_file</span>
              </button>

              <div className="ml-auto flex items-center gap-2">
                <span className="hidden xl:inline font-mono text-mono-sm text-on-surface-variant">
                  Auto-pairs (), [], &#123;&#125;, &quot;&quot;, `` · Ctrl+K Link
                </span>
                <div className="inline-flex h-7 items-center rounded-lg border border-outline-variant bg-surface-container p-0.5">
                  {(
                    [
                      { id: 'write', label: 'Write' },
                      { id: 'split', label: 'Split' },
                      { id: 'preview', label: 'Preview' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setEditorMode(m.id)}
                      className={`h-5 rounded px-2 font-label text-[11px] transition-colors ${
                        editorMode === m.id
                          ? 'bg-primary text-on-primary'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Spacious Writing / Split / Preview Canvas */}
            <div
              className={`grid flex-1 ${
                focusMode
                  ? 'h-[calc(100vh-12rem)] min-h-[560px]'
                  : propertiesExpanded
                  ? 'h-[calc(100vh-24rem)] min-h-[460px]'
                  : 'h-[calc(100vh-17.5rem)] min-h-[540px]'
              } ${
                editorMode === 'split'
                  ? 'grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-outline-variant'
                  : 'grid-cols-1'
              }`}
            >
              {editorMode !== 'preview' && (
                <div className="flex flex-col min-h-0 h-full">
                  {editorMode === 'split' && (
                    <div className="shrink-0 border-b border-outline-variant/60 bg-surface-container-low/50 px-5 py-1.5 font-mono text-[11px] uppercase tracking-wider text-on-surface-variant">
                      Markdown Editor
                    </div>
                  )}
                  <textarea
                    ref={textareaRef}
                    value={contentDraft}
                    spellCheck={settings.notes.spellcheck}
                    onChange={(e) => {
                      const next = e.target.value;
                      setContentDraft(next);
                      scheduleAutosave(titleDraft, next);
                    }}
                    onPaste={(e) => {
                      const el = e.currentTarget;
                      const pasted = e.clipboardData?.getData('text') ?? '';
                      const smart = computeSmartUrlPaste(
                        contentDraft,
                        el.selectionStart,
                        el.selectionEnd,
                        pasted
                      );
                      if (!smart) return;
                      e.preventDefault();
                      setContentDraft(smart.nextValue);
                      scheduleAutosave(titleDraft, smart.nextValue);
                      window.setTimeout(() => {
                        el.focus();
                        el.setSelectionRange(
                          smart.nextSelectionStart,
                          smart.nextSelectionEnd
                        );
                      }, 0);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Tab') {
                        e.preventDefault();
                        insertAtCursor('  ');
                        return;
                      }
                      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
                        e.preventDefault();
                        insertAtCursor('**', '**', 'bold');
                        return;
                      }
                      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
                        e.preventDefault();
                        insertAtCursor('*', '*', 'italic');
                        return;
                      }
                      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                        e.preventDefault();
                        insertAtCursor('[', '](https://)', 'link text');
                        return;
                      }
                      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                        e.preventDefault();
                        void commitUpdate({
                          title: titleDraft,
                          content: contentDraft,
                        });
                        return;
                      }
                      const el = e.currentTarget;
                      const smart = computeSmartEditorKeyEdit(
                        contentDraft,
                        el.selectionStart,
                        el.selectionEnd,
                        e.key,
                        {
                          ctrlKey: e.ctrlKey,
                          metaKey: e.metaKey,
                          altKey: e.altKey,
                        }
                      );
                      if (smart) {
                        e.preventDefault();
                        setContentDraft(smart.nextValue);
                        scheduleAutosave(titleDraft, smart.nextValue);
                        window.setTimeout(() => {
                          el.focus();
                          el.setSelectionRange(
                            smart.nextSelectionStart,
                            smart.nextSelectionEnd
                          );
                        }, 0);
                      }
                    }}
                    placeholder="Write Markdown notes, code blocks, or checklists..."
                    className={`note-prose flex-1 h-full w-full resize-none bg-transparent p-6 lg:p-8 font-mono text-[14.5px] leading-relaxed focus:outline-none overflow-y-auto ${
                      editorMode === 'write' ? 'max-w-4xl mx-auto' : ''
                    }`}
                  />
                </div>
              )}

              {editorMode !== 'write' && (
                <div className="flex flex-col min-h-0 h-full bg-surface-container-low/30">
                  {editorMode === 'split' && (
                    <div className="shrink-0 border-b border-outline-variant/60 bg-surface-container-low/50 px-5 py-1.5 font-mono text-[11px] uppercase tracking-wider text-secondary">
                      Live Preview
                    </div>
                  )}
                  <div className="flex-1 overflow-y-auto p-6 lg:p-8">
                    <div
                      className={`note-prose ${
                        editorMode === 'preview' ? 'max-w-4xl mx-auto' : ''
                      }`}
                    >
                      <NoteMarkdownPreview
                        content={contentDraft}
                        monospaceCode={settings.notes.monospaceCode}
                        onToggleCheckbox={handleToggleCheckbox}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Attachments Strip */}
            {note.attachments.length > 0 && (
              <div className="border-t border-outline-variant bg-surface-container-low px-5 py-3 flex flex-wrap items-center gap-2">
                <span className="font-label text-label-sm text-on-surface-variant mr-1">
                  Attachments:
                </span>
                {note.attachments.map((att) => (
                  <div
                    key={att.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container px-2.5 py-1 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        void window.twhDesk?.openResourcePath(att.filePath)
                      }
                      className="flex items-center gap-1.5 text-on-surface hover:text-secondary"
                    >
                      <span className="material-symbols-outlined text-sm text-secondary">
                        description
                      </span>
                      <span className="max-w-[160px] truncate">{att.title}</span>
                      <span className="font-mono text-[10px] text-on-surface-variant">
                        ({formatBytes(att.sizeBytes)})
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteAttachment(note.id, att.id)}
                      className="text-on-surface-variant hover:text-error"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Knowledge Connections Panel */}
        {connectionsOpen && (
          <aside
            aria-label="Knowledge Connections"
            className="w-full lg:w-80 xl:w-96 shrink-0 rounded-xl border border-outline-variant bg-surface-container-low p-5 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <div className="flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-lg text-tertiary"
                  aria-hidden="true"
                >
                  hub
                </span>
                <h2 className="font-title text-title-md text-on-surface">
                  Knowledge Connections
                </h2>
              </div>
              <span className="font-mono text-mono-sm text-on-surface-variant">
                Live Graph
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
                Linked Project
              </span>
              {linkedProject ? (
                <div className="rounded-lg border border-primary/35 bg-surface-container p-3 flex items-center justify-between gap-2">
                  <span className="font-title text-title-sm text-on-surface truncate">
                    {linkedProject.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => void commitUpdate({ projectId: null })}
                    className="text-on-surface-variant hover:text-error text-xs"
                  >
                    Unlink
                  </button>
                </div>
              ) : (
                <p className="font-body text-body-sm text-on-surface-variant">
                  No project linked yet.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2 border-t border-outline-variant pt-3.5">
              <span className="font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
                Linked Task
              </span>
              {linkedTask ? (
                <div className="rounded-lg border border-tertiary/35 bg-surface-container p-3 flex items-center justify-between gap-2">
                  <span className="font-body text-body-sm text-on-surface truncate">
                    <span className="font-mono text-secondary mr-1.5">
                      {getTaskCode(linkedTask)}
                    </span>
                    {linkedTask.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => void commitUpdate({ taskId: null })}
                    className="text-on-surface-variant hover:text-error text-xs shrink-0"
                  >
                    Unlink
                  </button>
                </div>
              ) : (
                <p className="font-body text-body-sm text-on-surface-variant">
                  No task linked yet.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2 border-t border-outline-variant pt-3.5">
              <span className="font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
                Related Notes ({relatedNotes.length})
              </span>
              {relatedNotes.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">
                  Notes sharing projects, tasks, or tags appear here automatically.
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {relatedNotes.map((rn) => (
                    <button
                      key={rn.id}
                      type="button"
                      onClick={() => onOpenNote(rn.id)}
                      className="rounded-lg border border-outline-variant bg-surface-container p-2.5 text-left hover:border-secondary/60 transition-colors"
                    >
                      <div className="font-title text-title-sm text-on-surface truncate">
                        {rn.title}
                      </div>
                      <div className="font-mono text-[11px] text-on-surface-variant">
                        {formatShortDate(rn.updatedAt)}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Stitch Export Modal (.md / .txt / .html / .pdf) */}
      {exportModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="export-modal-title"
            className="fixed inset-0 z-[60] overflow-y-auto flex bg-black/65 backdrop-blur-sm p-3 sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setExportModalOpen(false);
            }}
          >
            <div className="animate-modal-enter m-auto w-full max-w-2xl max-h-[calc(100vh-2rem)] rounded-xl border border-outline bg-surface-container shadow-2xl flex flex-col overflow-hidden">
            <header className="shrink-0 flex items-center justify-between border-b border-outline-variant px-6 py-4">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-xl text-secondary">
                  download
                </span>
                <h2
                  id="export-modal-title"
                  className="font-headline text-title-lg text-on-surface"
                >
                  Export Note
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setExportModalOpen(false)}
                className="twh-btn-icon h-8 w-8"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </header>

            <div className="p-6 flex flex-col gap-4 overflow-y-auto">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { fmt: 'md', label: 'Markdown (.md)' },
                    { fmt: 'txt', label: 'Plain Text (.txt)' },
                    { fmt: 'html', label: 'HTML (.html)' },
                    { fmt: 'pdf', label: 'PDF Document (.pdf)' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.fmt}
                    type="button"
                    onClick={() => setExportFmt(item.fmt)}
                    className={`twh-btn h-9 px-4 ${
                      exportFmt === item.fmt
                        ? 'twh-btn-primary'
                        : 'twh-btn-secondary'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <pre className="rounded-xl border border-outline-variant bg-surface-container-low p-4 font-mono text-mono-sm text-on-surface overflow-x-auto max-h-72 whitespace-pre-wrap">
                {exportPreviewText}
              </pre>

              <footer className="flex items-center justify-between pt-2 border-t border-outline-variant">
                <span className="font-body text-body-sm text-on-surface-variant">
                  Ready to export as .{exportFmt}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(exportPreviewText);
                      onNotify('Copied content to clipboard', 'info');
                    }}
                    className="twh-btn twh-btn-secondary"
                  >
                    Copy Content
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const saved = await window.twhDesk?.exportNote({
                        title: titleDraft || note.title,
                        content: contentDraft,
                        htmlBody: renderMarkdownToHtml(contentDraft),
                        format: exportFmt,
                      });
                      setExportModalOpen(false);
                      if (saved) onNotify(`Exported as .${exportFmt}`);
                    }}
                    className="twh-btn twh-btn-primary"
                  >
                    Confirm Export
                  </button>
                </div>
              </footer>
            </div>
          </div>
        </div>,
        document.body
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Note"
        message={`Delete "${note.title}"? This action cannot be undone.`}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          void onDelete(note.id);
        }}
      />

      <ReminderModal
        open={reminderModalOpen}
        targetType="note"
        targetId={note.id}
        targetTitle={titleDraft || note.title}
        onClose={() => setReminderModalOpen(false)}
      />
    </div>
  );
}
