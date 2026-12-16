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
import { computeProjectProgress, getProjectCode } from '../projects/project-utils';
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
  selected: SelectedExplorerEntry | null;
  allTasks: readonly TaskRecord[];
  onOpenFolder: (folderId: string) => void;
  onOpenProjectFolder: (projectId: string) => void;
  onOpenProjectWorkspace: (projectId: string) => void;
  onOpenTaskDetails: (taskId: string) => void;
  onBrowseTaskSubtasks: (taskId: string) => void;
  onToggleSubtask: (subtaskId: string) => Promise<void>;
  onOpenNoteEditor: (noteId: string) => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

export function ExplorerPreviewPane({
  selected,
  allTasks,
  onOpenFolder,
  onOpenProjectFolder,
  onOpenProjectWorkspace,
  onOpenTaskDetails,
  onBrowseTaskSubtasks,
  onToggleSubtask,
  onOpenNoteEditor,
  onNotify,
}: ExplorerPreviewPaneProps) {
  const [textContent, setTextContent] = useState('');
  const [editingText, setEditingText] = useState(false);
  const [loadingText, setLoadingText] = useState(false);

  const selectedFile = selected?.kind === 'file' ? selected.file : null;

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

  if (!selected) {
    return (
      <aside className="w-full lg:w-80 xl:w-96 shrink-0 rounded-xl border border-outline-variant bg-surface-container-low p-6 flex flex-col items-center justify-center text-center gap-2 min-h-[380px]">
        <span className="material-symbols-outlined text-4xl text-secondary/70">
          preview
        </span>
        <p className="font-title text-title-md text-on-surface">
          Quick Preview Pane
        </p>
        <p className="font-body text-body-sm text-on-surface-variant">
          Single-click any Project, Task, Note, Video, Image, or File to inspect or play it here.
        </p>
      </aside>
    );
  }

  return (
    <aside className="w-full lg:w-80 xl:w-96 shrink-0 rounded-xl border border-outline-variant bg-surface-container-low p-5 flex flex-col gap-4">
      {selected.kind === 'projects-root' && (
        <>
          <div className="flex items-center gap-3">
            <ExplorerItemIcon kind="projects-root" size="lg" />
            <div>
              <h3 className="font-headline text-title-lg text-on-surface">
                Projects
              </h3>
              <p className="font-mono text-mono-sm text-secondary">
                {selected.projectCount} live project folders
              </p>
            </div>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            Every Project appears here as a live folder referencing its Tasks, Subtasks, Notes, and Files without duplication.
          </p>
        </>
      )}

      {selected.kind === 'project' && (() => {
        const stats = computeProjectProgress(selected.project, allTasks);
        return (
          <>
            <div className="flex items-center gap-3">
              <ExplorerItemIcon
                kind="project"
                projectIconType={selected.project.iconType}
                projectIconValue={selected.project.iconValue}
                size="lg"
              />
              <div className="min-w-0">
                <span className="font-mono text-mono-sm text-secondary">
                  {getProjectCode(selected.project)}
                </span>
                <h3 className="font-headline text-title-lg text-on-surface truncate">
                  {selected.project.name}
                </h3>
              </div>
            </div>

            {selected.project.description && (
              <p className="font-body text-body-sm text-on-surface-variant">
                {selected.project.description}
              </p>
            )}

            <div className="rounded-lg border border-outline-variant bg-surface-container p-3 flex flex-col gap-2">
              <div className="flex justify-between font-mono text-mono-sm">
                <span className="text-on-surface-variant">Progress</span>
                <span className="text-secondary font-semibold">{stats.percent}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-surface-container-highest overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-primary to-secondary"
                  style={{ width: `${stats.percent}%` }}
                />
              </div>
              <div className="font-mono text-[11px] text-on-surface-variant">
                {stats.completedTasks}/{stats.totalTasks} tasks ·{' '}
                {stats.completedMilestones}/{stats.totalMilestones} milestones
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onOpenProjectFolder(selected.project.id)}
                className="twh-btn twh-btn-primary w-full"
              >
                Open Project Folder
              </button>
              <button
                type="button"
                onClick={() => onOpenProjectWorkspace(selected.project.id)}
                className="twh-btn twh-btn-secondary w-full"
              >
                Open Project Workspace
              </button>
            </div>
          </>
        );
      })()}

      {selected.kind === 'folder' && (
        <>
          <div className="flex items-center gap-3">
            <ExplorerItemIcon kind="folder" size="lg" />
            <div className="min-w-0">
              <h3 className="font-headline text-title-lg text-on-surface truncate">
                {selected.folder.name}
              </h3>
              <span className="font-mono text-mono-sm text-on-surface-variant">
                Workspace Folder
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenFolder(selected.folder.id)}
            className="twh-btn twh-btn-primary w-full"
          >
            Open Folder
          </button>
        </>
      )}

      {selected.kind === 'task' && (
        <>
          <div className="flex items-center gap-3">
            <ExplorerItemIcon
              kind="task"
              isCompleted={selected.task.status === 'completed'}
              size="lg"
            />
            <div className="min-w-0">
              <span className="font-mono text-mono-sm text-secondary">
                {getTaskCode(selected.task)}
              </span>
              <h3 className="font-headline text-title-md text-on-surface">
                {selected.task.title}
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <span
              className={`rounded-full border px-2 py-0.5 font-label text-label-sm ${getStatusBadgeClasses(
                selected.task.status
              )}`}
            >
              {getStatusLabel(selected.task.status)}
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 font-label text-label-sm ${getPriorityBadgeClasses(
                selected.task.priority
              )}`}
            >
              {getPriorityLabel(selected.task.priority)}
            </span>
            {selected.task.dueDate && (
              <span className="rounded-full border border-outline-variant bg-surface-container px-2 py-0.5 font-mono text-[11px] text-on-surface-variant">
                Due {formatCompactDate(selected.task.dueDate)}
              </span>
            )}
          </div>

          {selected.task.description && (
            <p className="font-body text-body-sm text-on-surface-variant">
              {selected.task.description}
            </p>
          )}

          {/* Interactive Subtasks Checklist right in Preview Pane */}
          <div className="rounded-lg border border-outline-variant bg-surface-container p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm text-on-surface">
                Subtasks ({selected.task.subtasks.filter((s) => s.isCompleted).length}/
                {selected.task.subtasks.length})
              </span>
              {selected.task.subtasks.length > 0 && (
                <button
                  type="button"
                  onClick={() => onBrowseTaskSubtasks(selected.task.id)}
                  className="font-label text-label-sm text-secondary hover:underline"
                >
                  Browse Inside →
                </button>
              )}
            </div>
            {selected.task.subtasks.length === 0 ? (
              <p className="font-body text-xs text-on-surface-variant">
                No subtasks on this task.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5 max-h-48 overflow-y-auto">
                {selected.task.subtasks.map((sub) => (
                  <li key={sub.id}>
                    <button
                      type="button"
                      onClick={() => void onToggleSubtask(sub.id)}
                      className="flex items-center gap-2 text-left text-xs w-full group"
                    >
                      <span
                        className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          sub.isCompleted
                            ? 'border-success bg-success text-on-success'
                            : 'border-outline bg-surface-container-low text-transparent group-hover:border-primary'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[11px]">
                          check
                        </span>
                      </span>
                      <span
                        className={`truncate ${
                          sub.isCompleted
                            ? 'line-through text-on-surface-variant'
                            : 'text-on-surface'
                        }`}
                      >
                        {sub.title}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenTaskDetails(selected.task.id)}
            className="twh-btn twh-btn-primary w-full"
          >
            Open Full Task Details
          </button>
        </>
      )}

      {selected.kind === 'note' && (
        <>
          <div className="flex items-center gap-3">
            <ExplorerItemIcon kind="note" size="lg" />
            <div className="min-w-0">
              <h3 className="font-headline text-title-md text-on-surface truncate">
                {selected.note.title}
              </h3>
              <span className="font-mono text-[11px] text-on-surface-variant">
                Markdown Note
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-outline-variant bg-surface-container p-3 max-h-72 overflow-y-auto">
            <NoteMarkdownPreview content={selected.note.content} />
          </div>

          <button
            type="button"
            onClick={() => onOpenNoteEditor(selected.note.id)}
            className="twh-btn twh-btn-primary w-full"
          >
            Open in Note Editor
          </button>
        </>
      )}

      {selected.kind === 'file' && (() => {
        const f = selected.file;
        const streamUrl = `twh-file://local?path=${encodeURIComponent(f.filePath)}`;
        const isVideo = isVideoExtension(f.extension);
        const isImage = isImageExtension(f.extension);
        const isText = isTextExtension(f.extension);

        return (
          <>
            <div className="flex items-center gap-3">
              <ExplorerItemIcon
                kind="file"
                extension={f.extension}
                size="lg"
              />
              <div className="min-w-0 flex-1">
                <h3 className="font-headline text-title-md text-on-surface truncate">
                  {f.name}
                </h3>
                <div className="flex items-center gap-2 font-mono text-[11px] text-on-surface-variant">
                  <span>{formatBytes(f.sizeBytes)}</span>
                  <span>·</span>
                  <span
                    className={
                      f.storageMode === 'linked' ? 'text-tertiary' : 'text-secondary'
                    }
                  >
                    {f.storageMode === 'linked' ? 'Linked (PC)' : 'Copied'}
                  </span>
                </div>
              </div>
            </div>

            {isVideo && (
              <div className="overflow-hidden rounded-lg border border-outline bg-black">
                <video
                  key={f.id}
                  controls
                  preload="metadata"
                  src={streamUrl}
                  className="w-full max-h-56"
                />
              </div>
            )}

            {isImage && (
              <div className="overflow-hidden rounded-lg border border-outline bg-black/40 flex items-center justify-center">
                <img
                  src={streamUrl}
                  alt={f.name}
                  className="max-h-56 w-auto object-contain"
                />
              </div>
            )}

            {isText && (
              <div className="rounded-lg border border-outline-variant bg-surface-container p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-on-surface-variant">
                    {editingText ? 'Editing File' : 'Text Preview'}
                  </span>
                  <div className="flex gap-1.5">
                    {editingText ? (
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
                        className="twh-btn twh-btn-primary h-7 px-2.5 text-xs"
                      >
                        Save
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingText(true)}
                        className="twh-btn twh-btn-secondary h-7 px-2.5 text-xs"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                </div>
                {loadingText ? (
                  <span className="font-mono text-xs text-on-surface-variant">
                    Loading...
                  </span>
                ) : editingText ? (
                  <textarea
                    rows={10}
                    value={textContent}
                    onChange={(e) => setTextContent(e.target.value)}
                    className="w-full rounded border border-outline bg-surface-container-low p-2 font-mono text-xs text-on-surface focus:border-primary focus:outline-none"
                  />
                ) : (
                  <pre className="max-h-56 overflow-auto whitespace-pre-wrap font-mono text-xs text-on-surface/90">
                    {textContent || '(Empty file)'}
                  </pre>
                )}
              </div>
            )}

            <div className="rounded-lg border border-outline-variant bg-surface-container p-2.5 font-mono text-[11px] text-on-surface-variant break-all">
              {f.filePath}
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void window.twhDesk?.openResourcePath(f.filePath)}
                className="twh-btn twh-btn-primary w-full"
              >
                <span className="material-symbols-outlined text-base">
                  open_in_new
                </span>
                <span>Open with Default App</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void window.twhDesk?.revealInWindowsExplorer(f.filePath)
                }
                className="twh-btn twh-btn-secondary w-full"
              >
                <span className="material-symbols-outlined text-base">
                  folder_open
                </span>
                <span>Reveal in Windows Explorer</span>
              </button>
            </div>
          </>
        );
      })()}
    </aside>
  );
}
