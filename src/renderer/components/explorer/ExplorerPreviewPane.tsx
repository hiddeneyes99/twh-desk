import { useEffect, useState } from 'react';
import type { NoteRecord } from '../../../shared/notes';
import type { ProjectRecord } from '../../../shared/projects';
import type { TaskRecord } from '../../../shared/tasks';
import type {
  WorkspaceFileRecord,
  WorkspaceFolderRecord,
} from '../../../shared/explorer';
import { NoteMarkdownPreview } from '../notes/NoteMarkdownPreview';
import { formatBytes } from '../notes/note-utils';
import {
  formatCompactDate,
  getPriorityBadgeClasses,
  getPriorityLabel,
  getStatusBadgeClasses,
  getStatusLabel,
  getTaskCode,
} from '../tasks/task-utils';
import {
  ExplorerItemIcon,
  isImageExtension,
  isTextExtension,
  isVideoExtension,
} from './ExplorerItemIcon';

export type SelectedExplorerEntry =
  | { kind: 'projects-root'; projectCount: number }
  | { kind: 'project'; project: ProjectRecord }
  | { kind: 'folder'; folder: WorkspaceFolderRecord }
  | { kind: 'task'; task: TaskRecord }
  | { kind: 'note'; note: NoteRecord }
  | { kind: 'file'; file: WorkspaceFileRecord };

interface ExplorerPreviewPaneProps {
  selected: SelectedExplorerEntry;
  onBack: () => void;
  onOpenTaskDetails: (taskId: string) => void;
  onBrowseTaskSubtasks: (taskId: string) => void;
  onToggleSubtask: (subtaskId: string) => Promise<void>;
  onOpenNoteEditor: (noteId: string) => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

export function ExplorerPreviewPane({
  selected,
  onBack,
  onOpenTaskDetails,
  onBrowseTaskSubtasks,
  onToggleSubtask,
  onOpenNoteEditor,
  onNotify,
}: ExplorerPreviewPaneProps) {
  const [textContent, setTextContent] = useState('');
  const [editingText, setEditingText] = useState(false);
  const [loadingText, setLoadingText] = useState(false);

  const selectedFile = selected.kind === 'file' ? selected.file : null;

  useEffect(() => {
    setEditingText(false);
    setTextContent('');
    if (!selectedFile || !isTextExtension(selectedFile.extension)) return;

    let cancelled = false;
    setLoadingText(true);
    void window.twhDesk
      ?.readWorkspaceTextPreview(selectedFile.filePath)
      .then((txt) => {
        if (!cancelled) {
          setTextContent(txt);
          setLoadingText(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTextContent('Unable to read file preview.');
          setLoadingText(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedFile?.id, selectedFile?.filePath, selectedFile?.extension]);

  return (
    <div className="flex-1 w-full rounded-xl border border-outline-variant bg-surface-container p-5 md:p-6 flex flex-col gap-5 min-h-[540px] animate-page-enter">
      {/* Full-Page Preview Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="twh-btn twh-btn-secondary h-9 px-3 shrink-0"
          >
            <span className="material-symbols-outlined text-base">
              arrow_back
            </span>
            <span>Back</span>
          </button>

          {selected.kind === 'file' && (
            <>
              <ExplorerItemIcon
                kind="file"
                extension={selected.file.extension}
                size="md"
              />
              <div className="min-w-0">
                <h2 className="font-headline text-title-lg text-on-surface truncate">
                  {selected.file.name}
                </h2>
                <div className="flex items-center gap-2 font-mono text-mono-sm text-on-surface-variant">
                  <span>{formatBytes(selected.file.sizeBytes)}</span>
                  <span>·</span>
                  <span
                    className={
                      selected.file.storageMode === 'linked'
                        ? 'text-tertiary'
                        : 'text-secondary'
                    }
                  >
                    {selected.file.storageMode === 'linked'
                      ? 'Linked from PC'
                      : 'Copied in Workspace'}
                  </span>
                </div>
              </div>
            </>
          )}

          {selected.kind === 'note' && (
            <>
              <ExplorerItemIcon kind="note" size="md" />
              <div className="min-w-0">
                <h2 className="font-headline text-title-lg text-on-surface truncate">
                  {selected.note.title}
                </h2>
                <span className="font-mono text-mono-sm text-on-surface-variant">
                  Markdown Note
                </span>
              </div>
            </>
          )}

          {selected.kind === 'task' && (
            <>
              <ExplorerItemIcon
                kind="task"
                isCompleted={selected.task.status === 'completed'}
                size="md"
              />
              <div className="min-w-0">
                <span className="font-mono text-mono-sm text-secondary">
                  {getTaskCode(selected.task)}
                </span>
                <h2 className="font-headline text-title-lg text-on-surface truncate">
                  {selected.task.title}
                </h2>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selected.kind === 'file' && (
            <>
              <button
                type="button"
                onClick={() =>
                  void window.twhDesk?.revealInWindowsExplorer(
                    selected.file.filePath
                  )
                }
                className="twh-btn twh-btn-secondary h-9 px-3"
              >
                <span className="material-symbols-outlined text-base">
                  folder_open
                </span>
                <span>Reveal in Explorer</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void window.twhDesk?.openResourcePath(selected.file.filePath)
                }
                className="twh-btn twh-btn-primary h-9 px-3"
              >
                <span className="material-symbols-outlined text-base">
                  open_in_new
                </span>
                <span>Open in Windows</span>
              </button>
            </>
          )}

          {selected.kind === 'note' && (
            <button
              type="button"
              onClick={() => onOpenNoteEditor(selected.note.id)}
              className="twh-btn twh-btn-primary h-9 px-3"
            >
              <span className="material-symbols-outlined text-base">edit_note</span>
              <span>Open in Note Editor</span>
            </button>
          )}

          {selected.kind === 'task' && (
            <>
              {selected.task.subtasks.length > 0 && (
                <button
                  type="button"
                  onClick={() => onBrowseTaskSubtasks(selected.task.id)}
                  className="twh-btn twh-btn-secondary h-9 px-3"
                >
                  Browse Subtasks Folder
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenTaskDetails(selected.task.id)}
                className="twh-btn twh-btn-primary h-9 px-3"
              >
                Open Full Task Details
              </button>
            </>
          )}
        </div>
      </div>

      {/* Full-Page Body */}
      {selected.kind === 'task' && (
        <div className="flex flex-col gap-4 max-w-4xl">
          <div className="flex flex-wrap gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 font-label text-label-sm ${getStatusBadgeClasses(
                selected.task.status
              )}`}
            >
              {getStatusLabel(selected.task.status)}
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 font-label text-label-sm ${getPriorityBadgeClasses(
                selected.task.priority
              )}`}
            >
              {getPriorityLabel(selected.task.priority)}
            </span>
            {selected.task.dueDate && (
              <span className="rounded-full border border-outline-variant bg-surface-container-low px-2.5 py-0.5 font-mono text-mono-sm text-on-surface-variant">
                Due {formatCompactDate(selected.task.dueDate)}
              </span>
            )}
          </div>

          {selected.task.description && (
            <div className="rounded-xl border border-outline-variant bg-surface-container-low p-4 font-body text-body-md text-on-surface">
              {selected.task.description}
            </div>
          )}

          <div className="rounded-xl border border-outline-variant bg-surface-container-low p-4 flex flex-col gap-3">
            <h3 className="font-title text-title-md text-on-surface">
              Subtasks ({selected.task.subtasks.filter((s) => s.isCompleted).length}/
              {selected.task.subtasks.length})
            </h3>
            {selected.task.subtasks.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant">
                No subtasks on this task.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {selected.task.subtasks.map((sub) => (
                  <li key={sub.id}>
                    <button
                      type="button"
                      onClick={() => void onToggleSubtask(sub.id)}
                      className="flex items-center gap-3 text-left text-sm w-full rounded-lg border border-outline-variant bg-surface-container p-2.5 hover:border-primary/50"
                    >
                      <span
                        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                          sub.isCompleted
                            ? 'border-success bg-success text-on-success'
                            : 'border-outline bg-surface-container-low text-transparent'
                        }`}
                      >
                        <span className="material-symbols-outlined text-xs">
                          check
                        </span>
                      </span>
                      <span
                        className={
                          sub.isCompleted
                            ? 'line-through text-on-surface-variant'
                            : 'text-on-surface font-medium'
                        }
                      >
                        {sub.title}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {selected.kind === 'note' && (
        <div className="flex-1 rounded-xl border border-outline-variant bg-surface-container-low p-6 overflow-y-auto">
          <NoteMarkdownPreview content={selected.note.content} />
        </div>
      )}

      {selected.kind === 'file' && (() => {
        const f = selected.file;
        const streamUrl = `twh-file://local?path=${encodeURIComponent(f.filePath)}`;
        const isVideo = isVideoExtension(f.extension);
        const isImage = isImageExtension(f.extension);
        const isText = isTextExtension(f.extension);

        return (
          <div className="flex-1 flex flex-col gap-4">
            {isVideo && (
              <div className="flex-1 overflow-hidden rounded-xl border border-outline bg-black flex items-center justify-center min-h-[420px]">
                <video
                  key={f.id}
                  controls
                  autoPlay
                  preload="metadata"
                  src={streamUrl}
                  className="w-full max-h-[68vh]"
                />
              </div>
            )}

            {isImage && (
              <div className="flex-1 overflow-hidden rounded-xl border border-outline bg-black/50 flex items-center justify-center p-4 min-h-[420px]">
                <img
                  src={streamUrl}
                  alt={f.name}
                  className="max-h-[68vh] max-w-full object-contain rounded-lg"
                />
              </div>
            )}

            {isText && (
              <div className="flex-1 rounded-xl border border-outline-variant bg-surface-container-low p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-mono-sm text-on-surface-variant">
                    {editingText ? 'Editing File' : 'Full-Page Text / Code View'}
                  </span>
                  {editingText ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingText(false)}
                        className="twh-btn twh-btn-secondary h-8 px-3"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await window.twhDesk?.writeWorkspaceTextFile(
                            f.filePath,
                            textContent
                          );
                          setEditingText(false);
                          onNotify(`Saved ${f.name}`);
                        }}
                        className="twh-btn twh-btn-primary h-8 px-3"
                      >
                        Save Changes
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingText(true)}
                      className="twh-btn twh-btn-secondary h-8 px-3"
                    >
                      Edit File
                    </button>
                  )}
                </div>
                {loadingText ? (
                  <span className="font-mono text-sm text-on-surface-variant">
                    Loading...
                  </span>
                ) : editingText ? (
                  <textarea
                    rows={18}
                    value={textContent}
                    onChange={(e) => setTextContent(e.target.value)}
                    className="flex-1 w-full rounded-lg border border-outline bg-surface-container p-4 font-mono text-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                ) : (
                  <pre className="flex-1 max-h-[62vh] overflow-auto whitespace-pre-wrap font-mono text-sm text-on-surface/90 p-2">
                    {textContent || '(Empty file)'}
                  </pre>
                )}
              </div>
            )}

            {!isVideo && !isImage && !isText && (
              <div className="flex-1 rounded-xl border border-outline-variant bg-surface-container-low p-12 flex flex-col items-center justify-center text-center gap-4">
                <ExplorerItemIcon
                  kind="file"
                  extension={f.extension}
                  size="xl"
                />
                <p className="font-headline text-title-lg text-on-surface">
                  {f.name}
                </p>
                <p className="font-mono text-mono-sm text-on-surface-variant">
                  {formatBytes(f.sizeBytes)} · {f.filePath}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    void window.twhDesk?.openResourcePath(f.filePath)
                  }
                  className="twh-btn twh-btn-primary"
                >
                  Open with Windows Default App
                </button>
              </div>
            )}

            <div className="rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-[11px] text-on-surface-variant break-all">
              {f.filePath}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
