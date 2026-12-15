import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { ExplorerEntry } from '../../../shared/explorer';

export interface ExplorerContextMenuState {
  x: number;
  y: number;
  entry: ExplorerEntry;
}

interface ExplorerContextMenuProps {
  state: ExplorerContextMenuState | null;
  onClose: () => void;
  onOpen: (entry: ExplorerEntry) => void;
  onOpenProjectDetails: (projectId: string) => void;
  onOpenInOs: (fileId: string) => void;
  onRevealInExplorer: (fileId: string) => void;
  onRename: (entry: ExplorerEntry) => void;
  onLinkToProject: (entry: ExplorerEntry) => void;
  onCopyReference: (entry: ExplorerEntry) => void;
  onDelete: (entry: ExplorerEntry) => void;
}

export function ExplorerContextMenu({
  state,
  onClose,
  onOpen,
  onOpenProjectDetails,
  onOpenInOs,
  onRevealInExplorer,
  onRename,
  onLinkToProject,
  onCopyReference,
  onDelete,
}: ExplorerContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!state) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    const handleScroll = () => onClose();

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [onClose, state]);

  if (!state) return null;

  const { entry } = state;
  const menuWidth = 228;
  const menuHeight = 290;
  const left = Math.min(state.x, Math.max(12, window.innerWidth - menuWidth - 12));
  const top = Math.min(state.y, Math.max(12, window.innerHeight - menuHeight - 12));

  const isFile = entry.kind === 'file';
  const isFolder = entry.kind === 'folder';
  const isProjectFolder = entry.kind === 'project_folder';
  const canRename = isFile || isFolder;
  const canDelete = isFile || isFolder;
  const canLinkProject = isFile || entry.kind === 'note';

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      style={{ top: `${top}px`, left: `${left}px`, width: `${menuWidth}px` }}
      className="twh-dd-menu"
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onOpen(entry);
          onClose();
        }}
        className="twh-dd-option"
      >
        <span className="flex items-center gap-2">
          <span className="material-symbols-outlined text-base text-secondary" aria-hidden="true">
            {isFile ? 'preview' : 'open_in_browser'}
          </span>
          <span>{isFile ? 'Preview File' : 'Open'}</span>
        </span>
      </button>

      {(isProjectFolder || entry.projectId) && entry.projectId && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onOpenProjectDetails(entry.projectId!);
            onClose();
          }}
          className="twh-dd-option"
        >
          <span className="flex items-center gap-2">
            <span className="material-symbols-outlined text-base text-tertiary" aria-hidden="true">
              folder_open
            </span>
            <span>Open Project Details</span>
          </span>
        </button>
      )}

      {isFile && (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onOpenInOs(entry.id);
              onClose();
            }}
            className="twh-dd-option"
          >
            <span className="flex items-center gap-2">
              <span className="material-symbols-outlined text-base text-on-surface-variant" aria-hidden="true">
                open_in_new
              </span>
              <span>Open in Default App</span>
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onRevealInExplorer(entry.id);
              onClose();
            }}
            className="twh-dd-option"
          >
            <span className="flex items-center gap-2">
              <span className="material-symbols-outlined text-base text-on-surface-variant" aria-hidden="true">
                drive_file_move
              </span>
              <span>Reveal in Windows Explorer</span>
            </span>
          </button>
        </>
      )}

      {canLinkProject && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onLinkToProject(entry);
            onClose();
          }}
          className="twh-dd-option"
        >
          <span className="flex items-center gap-2">
            <span className="material-symbols-outlined text-base text-secondary" aria-hidden="true">
              link
            </span>
            <span>Link to Project...</span>
          </span>
        </button>
      )}

      {canRename && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onRename(entry);
            onClose();
          }}
          className="twh-dd-option"
        >
          <span className="flex items-center gap-2">
            <span className="material-symbols-outlined text-base text-on-surface-variant" aria-hidden="true">
              edit
            </span>
            <span>Rename</span>
          </span>
        </button>
      )}

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onCopyReference(entry);
          onClose();
        }}
        className="twh-dd-option"
      >
        <span className="flex items-center gap-2">
          <span className="material-symbols-outlined text-base text-on-surface-variant" aria-hidden="true">
            content_copy
          </span>
          <span>Copy ID / Reference</span>
        </span>
      </button>

      {canDelete && (
        <>
          <div className="my-1 h-px bg-outline-variant" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onDelete(entry);
              onClose();
            }}
            className="twh-dd-option text-error hover:bg-error/15"
          >
            <span className="flex items-center gap-2">
              <span className="material-symbols-outlined text-base text-error" aria-hidden="true">
                delete
              </span>
              <span>Delete</span>
            </span>
          </button>
        </>
      )}
    </div>,
    document.body
  );
}
