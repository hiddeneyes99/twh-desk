import { useEffect, useMemo, useState } from 'react';
import type { ExplorerEntry, ExplorerLocation } from '../../../shared/explorer';
import type { FolderKind, FolderRecord } from '../../../shared/notes';

interface ExplorerTreeProps {
  currentLocation: ExplorerLocation;
  collapsed: boolean;
  folders: readonly FolderRecord[];
  projectEntries: readonly ExplorerEntry[];
  onToggleCollapse: () => void;
  onSelectLocation: (location: ExplorerLocation) => void;
}

interface TreeBranchProps {
  folder: FolderRecord;
  childrenByParent: ReadonlyMap<string | null, readonly FolderRecord[]>;
  expandedIds: ReadonlySet<string>;
  currentLocation: ExplorerLocation;
  depth: number;
  onToggleExpand: (id: string) => void;
  onSelectLocation: (location: ExplorerLocation) => void;
}

function FolderBranch({
  folder,
  childrenByParent,
  expandedIds,
  currentLocation,
  depth,
  onToggleExpand,
  onSelectLocation,
}: TreeBranchProps) {
  const children = childrenByParent.get(folder.id) ?? [];
  const hasChildren = children.length > 0;
  const isExpanded = expandedIds.has(folder.id);
  const targetLoc: ExplorerLocation = `folder:${folder.id}`;
  const isActive = currentLocation === targetLoc;

  return (
    <div>
      <div
        className={`group flex items-center gap-1 rounded-md pr-2 py-1 text-body-sm transition-colors duration-state-change cursor-pointer ${
          isActive
            ? 'bg-primary-container text-on-primary-container font-semibold'
            : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
        }`}
        style={{ paddingLeft: `${depth * 14 + 6}px` }}
        onClick={() => onSelectLocation(targetLoc)}
      >
        <button
          type="button"
          aria-label={isExpanded ? `Collapse ${folder.name}` : `Expand ${folder.name}`}
          onClick={(e) => {
            e.stopPropagation();
            if (hasChildren) onToggleExpand(folder.id);
          }}
          className={`inline-flex h-5 w-5 items-center justify-center rounded text-on-surface-variant hover:text-on-surface shrink-0 ${
            hasChildren ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <span className="material-symbols-outlined text-sm" aria-hidden="true">
            {isExpanded ? 'expand_more' : 'chevron_right'}
          </span>
        </button>

        <span
          className={`material-symbols-outlined text-base shrink-0 ${
            isActive ? 'text-secondary' : 'text-on-surface-variant'
          }`}
          aria-hidden="true"
        >
          {isExpanded ? 'folder_open' : 'folder'}
        </span>
        <span className="truncate font-body">{folder.name}</span>
      </div>

      {hasChildren && isExpanded && (
        <div className="flex flex-col gap-0.5 mt-0.5">
          {children.map((child) => (
            <FolderBranch
              key={child.id}
              folder={child}
              childrenByParent={childrenByParent}
              expandedIds={expandedIds}
              currentLocation={currentLocation}
              depth={depth + 1}
              onToggleExpand={onToggleExpand}
              onSelectLocation={onSelectLocation}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function ExplorerTree({
  currentLocation,
  collapsed,
  folders,
  projectEntries,
  onToggleCollapse,
  onSelectLocation,
}: ExplorerTreeProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set(['root', 'projects'])
  );

  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, FolderRecord[]>();
    for (const f of folders) {
      const list = map.get(f.parentId) ?? [];
      list.push(f);
      map.set(f.parentId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return map;
  }, [folders]);

  // Auto-expand ancestor chain when navigating to project:<id> or folder:<id>
  useEffect(() => {
    if (currentLocation.startsWith('project:')) {
      setExpandedIds((prev) => {
        if (prev.has('projects') && prev.has('root')) return prev;
        const next = new Set(prev);
        next.add('root');
        next.add('projects');
        return next;
      });
    } else if (currentLocation.startsWith('folder:')) {
      const folderId = currentLocation.slice('folder:'.length);
      const byId = new Map(folders.map((f) => [f.id, f]));
      const next = new Set(expandedIds);
      next.add('root');
      let cursor = byId.get(folderId);
      let rootKind: FolderKind | null = cursor?.kind ?? null;
      while (cursor) {
        if (cursor.parentId) {
          next.add(cursor.parentId);
          cursor = byId.get(cursor.parentId);
          if (cursor) rootKind = cursor.kind;
        } else {
          break;
        }
      }
      if (rootKind === 'notes') next.add('notes');
      if (rootKind === 'files') next.add('attachments');
      setExpandedIds(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentLocation, folders]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const rootFolders = childrenByParent.get(null) ?? [];
  const workspaceFolders = rootFolders.filter((f) => f.kind === 'workspace');
  const noteFolders = rootFolders.filter((f) => f.kind === 'notes');
  const fileFolders = rootFolders.filter((f) => f.kind === 'files');

  if (collapsed) {
    const compactItems: { location: ExplorerLocation; icon: string; label: string }[] = [
      { location: 'root', icon: 'home', label: 'Workspace' },
      { location: 'projects', icon: 'folder_special', label: 'Projects' },
      { location: 'notes', icon: 'description', label: 'Notes' },
      { location: 'tasks', icon: 'check_circle', label: 'Tasks' },
      { location: 'attachments', icon: 'attach_file', label: 'Attachments' },
    ];

    return (
      <aside
        aria-label="Explorer Tree"
        className="w-12 shrink-0 rounded-lg border border-outline-variant bg-surface-container p-1.5 flex flex-col items-center gap-1.5"
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expand Explorer tree"
          data-tooltip="Expand tree"
          className="twh-btn-icon h-8 w-8"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            chevron_right
          </span>
        </button>

        <div className="w-full h-px bg-outline-variant my-0.5" />

        {compactItems.map((item) => {
          const active = currentLocation === item.location;
          return (
            <button
              key={item.location}
              type="button"
              onClick={() => onSelectLocation(item.location)}
              aria-label={item.label}
              data-tooltip={item.label}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors duration-state-change ${
                active
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                {item.icon}
              </span>
            </button>
          );
        })}
      </aside>
    );
  }

  return (
    <aside
      aria-label="Explorer Tree"
      className="w-60 shrink-0 rounded-lg border border-outline-variant bg-surface-container flex flex-col overflow-hidden"
    >
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-outline-variant">
        <span className="font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
          Navigation
        </span>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Collapse Explorer tree"
          className="inline-flex h-6 w-6 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            chevron_left
          </span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-0.5">
        {/* Workspace Root */}
        <div
          className={`flex items-center gap-1.5 rounded-md px-2 py-1.5 text-body-sm cursor-pointer transition-colors duration-state-change ${
            currentLocation === 'root'
              ? 'bg-primary-container text-on-primary-container font-semibold'
              : 'text-on-surface hover:bg-surface-container-high'
          }`}
          onClick={() => onSelectLocation('root')}
        >
          <button
            type="button"
            aria-label="Toggle Workspace"
            onClick={(e) => {
              e.stopPropagation();
              toggleExpand('root');
            }}
            className="inline-flex h-5 w-5 items-center justify-center rounded text-on-surface-variant hover:text-on-surface shrink-0"
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              {expandedIds.has('root') ? 'expand_more' : 'chevron_right'}
            </span>
          </button>
          <span
            className="material-symbols-outlined text-base text-secondary shrink-0"
            aria-hidden="true"
          >
            home
          </span>
          <span className="truncate font-body">Workspace</span>
        </div>

        {expandedIds.has('root') && (
          <div className="flex flex-col gap-0.5 pl-2">
            {/* Projects Branch */}
            <div>
              <div
                className={`flex items-center gap-1.5 rounded-md px-2 py-1.5 text-body-sm cursor-pointer transition-colors duration-state-change ${
                  currentLocation === 'projects'
                    ? 'bg-primary-container text-on-primary-container font-semibold'
                    : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                }`}
                onClick={() => onSelectLocation('projects')}
              >
                <button
                  type="button"
                  aria-label="Toggle Projects"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleExpand('projects');
                  }}
                  className={`inline-flex h-5 w-5 items-center justify-center rounded text-on-surface-variant hover:text-on-surface shrink-0 ${
                    projectEntries.length > 0 ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    {expandedIds.has('projects') ? 'expand_more' : 'chevron_right'}
                  </span>
                </button>
                <span
                  className="material-symbols-outlined text-base text-secondary shrink-0"
                  aria-hidden="true"
                >
                  folder_special
                </span>
                <span className="truncate font-body flex-1">Projects</span>
                {projectEntries.length > 0 && (
                  <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    {projectEntries.length}
                  </span>
                )}
              </div>

              {expandedIds.has('projects') && projectEntries.length > 0 && (
                <div className="flex flex-col gap-0.5 pl-5 mt-0.5">
                  {projectEntries.map((proj) => {
                    const projLoc: ExplorerLocation = `project:${proj.id}`;
                    const isActive = currentLocation === projLoc;
                    return (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => onSelectLocation(projLoc)}
                        className={`flex items-center gap-2 rounded-md px-2 py-1 text-left text-body-sm transition-colors duration-state-change ${
                          isActive
                            ? 'bg-primary-container text-on-primary-container font-semibold'
                            : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                        }`}
                      >
                        <span
                          className={`material-symbols-outlined text-base shrink-0 ${
                            isActive ? 'text-secondary' : 'text-tertiary'
                          }`}
                          aria-hidden="true"
                        >
                          folder
                        </span>
                        <span className="truncate font-body">{proj.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Notes Branch */}
            <div>
              <div
                className={`flex items-center gap-1.5 rounded-md px-2 py-1.5 text-body-sm cursor-pointer transition-colors duration-state-change ${
                  currentLocation === 'notes'
                    ? 'bg-primary-container text-on-primary-container font-semibold'
                    : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                }`}
                onClick={() => onSelectLocation('notes')}
              >
                <button
                  type="button"
                  aria-label="Toggle Notes folders"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleExpand('notes');
                  }}
                  className={`inline-flex h-5 w-5 items-center justify-center rounded text-on-surface-variant hover:text-on-surface shrink-0 ${
                    noteFolders.length > 0 ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    {expandedIds.has('notes') ? 'expand_more' : 'chevron_right'}
                  </span>
                </button>
                <span
                  className="material-symbols-outlined text-base text-tertiary shrink-0"
                  aria-hidden="true"
                >
                  description
                </span>
                <span className="truncate font-body">Notes</span>
              </div>

              {expandedIds.has('notes') && noteFolders.length > 0 && (
                <div className="flex flex-col gap-0.5 mt-0.5">
                  {noteFolders.map((folder) => (
                    <FolderBranch
                      key={folder.id}
                      folder={folder}
                      childrenByParent={childrenByParent}
                      expandedIds={expandedIds}
                      currentLocation={currentLocation}
                      depth={1}
                      onToggleExpand={toggleExpand}
                      onSelectLocation={onSelectLocation}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Tasks Root */}
            <button
              type="button"
              onClick={() => onSelectLocation('tasks')}
              className={`flex items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-body-sm transition-colors duration-state-change ${
                currentLocation === 'tasks'
                  ? 'bg-primary-container text-on-primary-container font-semibold'
                  : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
              }`}
            >
              <span className="inline-block w-5 shrink-0" />
              <span
                className="material-symbols-outlined text-base text-success shrink-0"
                aria-hidden="true"
              >
                check_circle
              </span>
              <span className="truncate font-body">Tasks</span>
            </button>

            {/* Attachments Branch */}
            <div>
              <div
                className={`flex items-center gap-1.5 rounded-md px-2 py-1.5 text-body-sm cursor-pointer transition-colors duration-state-change ${
                  currentLocation === 'attachments'
                    ? 'bg-primary-container text-on-primary-container font-semibold'
                    : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                }`}
                onClick={() => onSelectLocation('attachments')}
              >
                <button
                  type="button"
                  aria-label="Toggle Attachments folders"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleExpand('attachments');
                  }}
                  className={`inline-flex h-5 w-5 items-center justify-center rounded text-on-surface-variant hover:text-on-surface shrink-0 ${
                    fileFolders.length > 0 ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    {expandedIds.has('attachments') ? 'expand_more' : 'chevron_right'}
                  </span>
                </button>
                <span
                  className="material-symbols-outlined text-base text-warning shrink-0"
                  aria-hidden="true"
                >
                  attach_file
                </span>
                <span className="truncate font-body">Attachments</span>
              </div>

              {expandedIds.has('attachments') && fileFolders.length > 0 && (
                <div className="flex flex-col gap-0.5 mt-0.5">
                  {fileFolders.map((folder) => (
                    <FolderBranch
                      key={folder.id}
                      folder={folder}
                      childrenByParent={childrenByParent}
                      expandedIds={expandedIds}
                      currentLocation={currentLocation}
                      depth={1}
                      onToggleExpand={toggleExpand}
                      onSelectLocation={onSelectLocation}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Custom Workspace Folders */}
            {workspaceFolders.map((folder) => (
              <FolderBranch
                key={folder.id}
                folder={folder}
                childrenByParent={childrenByParent}
                expandedIds={expandedIds}
                currentLocation={currentLocation}
                depth={0}
                onToggleExpand={toggleExpand}
                onSelectLocation={onSelectLocation}
              />
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
