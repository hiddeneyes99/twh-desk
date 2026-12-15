import type React from 'react';
import type { ExplorerEntry, ExplorerEntryKind } from '../../../shared/explorer';

export type ExplorerViewMode = 'grid' | 'list' | 'details';
export type ExplorerSortField = 'name' | 'kind' | 'modifiedAt' | 'sizeBytes';
export type ExplorerSortDirection = 'asc' | 'desc';

export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatExplorerDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getEntryTypeLabel(entry: ExplorerEntry): string {
  switch (entry.kind) {
    case 'virtual_root':
      return 'Workspace Root';
    case 'folder':
      return 'Folder';
    case 'project_folder':
      return 'Project Folder';
    case 'task':
      return 'Task';
    case 'subtask':
      return 'Subtask';
    case 'note':
      return 'Note';
    case 'milestone':
      return 'Milestone';
    case 'file': {
      const mime = entry.mimeType ?? '';
      if (mime.startsWith('image/')) return 'Image';
      if (mime === 'application/pdf') return 'PDF Document';
      if (mime.startsWith('audio/')) return 'Audio';
      if (mime.startsWith('video/')) return 'Video';
      if (mime === 'text/markdown') return 'Markdown';
      if (mime.startsWith('text/') || mime === 'application/json') return 'Code / Text';
      return 'File';
    }
  }
}

export function getEntryIconInfo(entry: ExplorerEntry): {
  icon: string;
  colorClass: string;
} {
  switch (entry.kind) {
    case 'virtual_root': {
      if (entry.targetLocation === 'projects') {
        return { icon: 'folder_special', colorClass: 'text-secondary' };
      }
      if (entry.targetLocation === 'notes') {
        return { icon: 'description', colorClass: 'text-tertiary' };
      }
      if (entry.targetLocation === 'tasks') {
        return { icon: 'check_circle', colorClass: 'text-success' };
      }
      return { icon: 'attach_file', colorClass: 'text-warning' };
    }
    case 'folder':
      return { icon: 'folder', colorClass: 'text-warning' };
    case 'project_folder':
      return { icon: 'folder_special', colorClass: 'text-secondary' };
    case 'task':
      return {
        icon: entry.status === 'completed' ? 'task_alt' : 'check_circle',
        colorClass:
          entry.status === 'completed' ? 'text-success' : 'text-tertiary',
      };
    case 'subtask':
      return {
        icon: entry.status === 'completed' ? 'check_box' : 'subdirectory_arrow_right',
        colorClass:
          entry.status === 'completed'
            ? 'text-success'
            : 'text-on-surface-variant',
      };
    case 'note':
      return { icon: 'article', colorClass: 'text-tertiary' };
    case 'milestone':
      return {
        icon: 'flag',
        colorClass:
          entry.status === 'completed' ? 'text-success' : 'text-secondary',
      };
    case 'file': {
      const mime = entry.mimeType ?? '';
      if (mime.startsWith('image/')) {
        return { icon: 'image', colorClass: 'text-secondary' };
      }
      if (mime === 'application/pdf') {
        return { icon: 'picture_as_pdf', colorClass: 'text-error' };
      }
      if (mime.startsWith('audio/')) {
        return { icon: 'audio_file', colorClass: 'text-tertiary' };
      }
      if (mime.startsWith('video/')) {
        return { icon: 'video_file', colorClass: 'text-secondary' };
      }
      if (
        mime.startsWith('text/') ||
        mime === 'application/json' ||
        mime === 'application/xml' ||
        mime === 'application/sql'
      ) {
        return { icon: 'code', colorClass: 'text-success' };
      }
      return { icon: 'insert_drive_file', colorClass: 'text-on-surface-variant' };
    }
  }
}

export function getStatusPillInfo(status?: string): {
  label: string;
  classes: string;
} | null {
  if (!status) return null;
  switch (status) {
    case 'todo':
    case 'open':
    case 'planned':
      return { label: status === 'open' ? 'Open' : status === 'planned' ? 'Planned' : 'To Do', classes: 'status-todo' };
    case 'in_progress':
    case 'active':
      return { label: status === 'active' ? 'Active' : 'In Progress', classes: 'status-progress' };
    case 'in_review':
      return { label: 'In Review', classes: 'status-review' };
    case 'blocked':
    case 'on_hold':
      return { label: status === 'on_hold' ? 'On Hold' : 'Blocked', classes: 'status-blocked' };
    case 'completed':
      return { label: 'Completed', classes: 'status-done' };
    case 'archived':
      return { label: 'Archived', classes: 'prio-none' };
    default:
      return { label: status, classes: 'status-todo' };
  }
}

const KIND_ORDER: Record<ExplorerEntryKind, number> = {
  virtual_root: 0,
  project_folder: 1,
  folder: 2,
  milestone: 3,
  task: 4,
  subtask: 5,
  note: 6,
  file: 7,
};

export function sortExplorerEntries(
  entries: readonly ExplorerEntry[],
  field: ExplorerSortField,
  direction: ExplorerSortDirection
): ExplorerEntry[] {
  const factor = direction === 'asc' ? 1 : -1;
  return [...entries].sort((a, b) => {
    // Keep virtual roots & folders grouped cleanly before items when sorting by name/kind
    if (field === 'name' || field === 'kind') {
      const aFolder =
        a.kind === 'virtual_root' ||
        a.kind === 'folder' ||
        a.kind === 'project_folder'
          ? 0
          : 1;
      const bFolder =
        b.kind === 'virtual_root' ||
        b.kind === 'folder' ||
        b.kind === 'project_folder'
          ? 0
          : 1;
      if (aFolder !== bFolder) return aFolder - bFolder;
    }

    let cmp = 0;
    switch (field) {
      case 'name':
        cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
        break;
      case 'kind':
        cmp =
          KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
          getEntryTypeLabel(a).localeCompare(getEntryTypeLabel(b));
        break;
      case 'modifiedAt':
        cmp = a.modifiedAt.localeCompare(b.modifiedAt);
        break;
      case 'sizeBytes':
        cmp = (a.sizeBytes ?? -1) - (b.sizeBytes ?? -1);
        break;
    }
    return (
      cmp * factor ||
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    );
  });
}

interface ExplorerViewsProps {
  entries: readonly ExplorerEntry[];
  viewMode: ExplorerViewMode;
  sortField: ExplorerSortField;
  sortDirection: ExplorerSortDirection;
  selectedKey: string | null;
  onSortChange: (field: ExplorerSortField) => void;
  onSelectEntry: (entry: ExplorerEntry) => void;
  onOpenEntry: (entry: ExplorerEntry) => void;
  onContextMenu: (event: React.MouseEvent, entry: ExplorerEntry) => void;
}

export function getEntryKey(entry: ExplorerEntry): string {
  return `${entry.kind}:${entry.id}`;
}

export function ExplorerViews({
  entries,
  viewMode,
  sortField,
  sortDirection,
  selectedKey,
  onSortChange,
  onSelectEntry,
  onOpenEntry,
  onContextMenu,
}: ExplorerViewsProps) {
  if (viewMode === 'grid') {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
        {entries.map((entry) => {
          const key = getEntryKey(entry);
          const isSelected = key === selectedKey;
          const { icon, colorClass } = getEntryIconInfo(entry);
          const isImage =
            entry.kind === 'file' &&
            Boolean(entry.assetUrl) &&
            Boolean(entry.mimeType?.startsWith('image/'));
          const statusInfo = getStatusPillInfo(entry.status);

          return (
            <div
              key={key}
              role="option"
              aria-selected={isSelected}
              tabIndex={0}
              onClick={() => onSelectEntry(entry)}
              onDoubleClick={() => onOpenEntry(entry)}
              onContextMenu={(e) => onContextMenu(e, entry)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onOpenEntry(entry);
                }
              }}
              className={`group rounded-lg border p-3 flex flex-col gap-2.5 cursor-pointer select-none transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                isSelected
                  ? 'border-primary bg-primary-container/50 shadow-sm'
                  : 'border-outline-variant bg-surface-container hover:border-outline hover:bg-surface-container-high'
              }`}
            >
              <div className="h-24 rounded-md border border-outline-variant/60 bg-surface-container-low flex items-center justify-center overflow-hidden relative">
                {isImage ? (
                  <img
                    src={entry.assetUrl}
                    alt={entry.name}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span
                    className={`material-symbols-outlined text-4xl ${colorClass}`}
                    aria-hidden="true"
                  >
                    {icon}
                  </span>
                )}
                {statusInfo && (
                  <span
                    className={`absolute top-1.5 right-1.5 rounded-full border px-1.5 py-0.5 font-label text-[10px] leading-none ${statusInfo.classes}`}
                  >
                    {statusInfo.label}
                  </span>
                )}
              </div>

              <div className="min-w-0 flex flex-col gap-0.5">
                <span className="font-body text-body-sm font-semibold text-on-surface truncate">
                  {entry.name}
                </span>
                <span className="font-body text-[11px] text-on-surface-variant truncate">
                  {entry.kind === 'file'
                    ? formatFileSize(entry.sizeBytes)
                    : getEntryTypeLabel(entry)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (viewMode === 'list') {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {entries.map((entry) => {
          const key = getEntryKey(entry);
          const isSelected = key === selectedKey;
          const { icon, colorClass } = getEntryIconInfo(entry);
          const statusInfo = getStatusPillInfo(entry.status);

          return (
            <div
              key={key}
              role="option"
              aria-selected={isSelected}
              tabIndex={0}
              onClick={() => onSelectEntry(entry)}
              onDoubleClick={() => onOpenEntry(entry)}
              onContextMenu={(e) => onContextMenu(e, entry)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onOpenEntry(entry);
                }
              }}
              className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2 cursor-pointer select-none transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                isSelected
                  ? 'border-primary bg-primary-container/50'
                  : 'border-outline-variant bg-surface-container hover:border-outline hover:bg-surface-container-high'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span
                  className={`material-symbols-outlined text-xl shrink-0 ${colorClass}`}
                  aria-hidden="true"
                >
                  {icon}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-body text-body-sm font-medium text-on-surface truncate">
                    {entry.name}
                  </div>
                  <div className="font-body text-[11px] text-on-surface-variant truncate">
                    {entry.subtitle}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {statusInfo && (
                  <span
                    className={`rounded-full border px-2 py-0.5 font-label text-label-sm ${statusInfo.classes}`}
                  >
                    {statusInfo.label}
                  </span>
                )}
                {entry.sizeBytes !== null && (
                  <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    {formatFileSize(entry.sizeBytes)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  const renderSortArrow = (field: ExplorerSortField) => {
    if (sortField !== field) return null;
    return (
      <span className="material-symbols-outlined text-sm text-secondary" aria-hidden="true">
        {sortDirection === 'asc' ? 'arrow_upward' : 'arrow_downward'}
      </span>
    );
  };

  return (
    <div className="rounded-lg border border-outline-variant bg-surface-container overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-outline-variant bg-surface-container-low">
              <th className="py-2.5 pl-4 pr-3">
                <button
                  type="button"
                  onClick={() => onSortChange('name')}
                  className="inline-flex items-center gap-1 font-label text-label-sm uppercase tracking-wider text-on-surface-variant hover:text-on-surface"
                >
                  <span>Name</span>
                  {renderSortArrow('name')}
                </button>
              </th>
              <th className="py-2.5 px-3 w-36">
                <button
                  type="button"
                  onClick={() => onSortChange('kind')}
                  className="inline-flex items-center gap-1 font-label text-label-sm uppercase tracking-wider text-on-surface-variant hover:text-on-surface"
                >
                  <span>Type</span>
                  {renderSortArrow('kind')}
                </button>
              </th>
              <th className="py-2.5 px-3 w-36">
                <span className="font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
                  Status / Info
                </span>
              </th>
              <th className="py-2.5 px-3 w-36">
                <button
                  type="button"
                  onClick={() => onSortChange('modifiedAt')}
                  className="inline-flex items-center gap-1 font-label text-label-sm uppercase tracking-wider text-on-surface-variant hover:text-on-surface"
                >
                  <span>Modified</span>
                  {renderSortArrow('modifiedAt')}
                </button>
              </th>
              <th className="py-2.5 pl-3 pr-4 w-28 text-right">
                <button
                  type="button"
                  onClick={() => onSortChange('sizeBytes')}
                  className="inline-flex items-center justify-end gap-1 font-label text-label-sm uppercase tracking-wider text-on-surface-variant hover:text-on-surface"
                >
                  <span>Size</span>
                  {renderSortArrow('sizeBytes')}
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/60">
            {entries.map((entry) => {
              const key = getEntryKey(entry);
              const isSelected = key === selectedKey;
              const { icon, colorClass } = getEntryIconInfo(entry);
              const statusInfo = getStatusPillInfo(entry.status);

              return (
                <tr
                  key={key}
                  role="option"
                  aria-selected={isSelected}
                  tabIndex={0}
                  onClick={() => onSelectEntry(entry)}
                  onDoubleClick={() => onOpenEntry(entry)}
                  onContextMenu={(e) => onContextMenu(e, entry)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      onOpenEntry(entry);
                    }
                  }}
                  className={`cursor-pointer select-none transition-colors duration-state-change focus-visible:outline-none ${
                    isSelected
                      ? 'bg-primary-container/50'
                      : 'hover:bg-surface-container-high'
                  }`}
                >
                  <td className="py-2.5 pl-4 pr-3 max-w-md">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`material-symbols-outlined text-lg shrink-0 ${colorClass}`}
                        aria-hidden="true"
                      >
                        {icon}
                      </span>
                      <div className="min-w-0">
                        <div className="font-body text-body-sm font-medium text-on-surface truncate">
                          {entry.name}
                        </div>
                        {entry.subtitle && (
                          <div className="font-body text-[11px] text-on-surface-variant truncate">
                            {entry.subtitle}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className="py-2.5 px-3 font-body text-body-sm text-on-surface-variant whitespace-nowrap">
                    {getEntryTypeLabel(entry)}
                  </td>

                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {statusInfo ? (
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 font-label text-label-sm ${statusInfo.classes}`}
                      >
                        {statusInfo.label}
                      </span>
                    ) : entry.projectName ? (
                      <span className="font-body text-body-sm text-secondary truncate">
                        {entry.projectName}
                      </span>
                    ) : (
                      <span className="text-on-surface-variant">—</span>
                    )}
                  </td>

                  <td className="py-2.5 px-3 font-mono text-mono-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                    {formatExplorerDate(entry.modifiedAt)}
                  </td>

                  <td className="py-2.5 pl-3 pr-4 text-right font-mono text-mono-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                    {formatFileSize(entry.sizeBytes)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
