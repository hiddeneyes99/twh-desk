import { useState } from 'react';
import type { ProjectRecord, ProjectStatus } from '../../../shared/projects';
import { getProjectStatusMeta } from './IconCoverPicker';
import { ProjectCard } from './ProjectCard';

interface ProjectBoardViewProps {
  projects: readonly ProjectRecord[];
  showArchived: boolean;
  onOpen: (projectId: string) => void;
  onChangeStatus: (projectId: string, nextStatus: ProjectStatus) => void;
  onEdit: (project: ProjectRecord) => void;
  onDelete: (project: ProjectRecord) => void;
}

const BOARD_STATUSES: readonly ProjectStatus[] = [
  'planned',
  'active',
  'on_hold',
  'completed',
];

export function ProjectBoardView({
  projects,
  showArchived,
  onOpen,
  onChangeStatus,
  onEdit,
  onDelete,
}: ProjectBoardViewProps) {
  const [draggedProjectId, setDraggedProjectId] = useState<string | null>(null);
  const [hoverStatus, setHoverStatus] = useState<ProjectStatus | null>(null);

  const columns: ProjectStatus[] = showArchived
    ? [...BOARD_STATUSES, 'archived']
    : [...BOARD_STATUSES];

  return (
    <div
      className={`grid grid-cols-1 gap-gutter-lg items-start ${
        columns.length === 5
          ? 'md:grid-cols-2 xl:grid-cols-5'
          : 'md:grid-cols-2 xl:grid-cols-4'
      }`}
    >
      {columns.map((status) => {
        const meta = getProjectStatusMeta(status);
        const colProjects = projects.filter((p) => p.status === status);
        const isDropTarget = hoverStatus === status;

        return (
          <section
            key={status}
            onDragOver={(e) => {
              e.preventDefault();
              setHoverStatus(status);
            }}
            onDragLeave={() => setHoverStatus(null)}
            onDrop={(e) => {
              e.preventDefault();
              setHoverStatus(null);
              const id = e.dataTransfer.getData('text/plain') || draggedProjectId;
              if (id) {
                onChangeStatus(id, status);
              }
              setDraggedProjectId(null);
            }}
            className={`board-col-drop rounded-lg border p-gutter-md flex flex-col gap-gutter-md min-h-[340px] transition-colors duration-state-change ${
              isDropTarget
                ? 'drag-over-col border-primary bg-primary-container/25'
                : 'border-outline-variant bg-surface-container'
            }`}
          >
            <header className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${meta.dotClass}`} />
                <h3 className="font-headline text-title-lg text-on-surface">
                  {meta.label}
                </h3>
              </div>
              <span className="rounded-full bg-surface-container-high px-2 py-0.5 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {colProjects.length}
              </span>
            </header>

            <div className="flex flex-col gap-gutter-sm">
              {colProjects.length === 0 ? (
                <div className="rounded-md border border-dashed border-outline-variant p-5 text-center font-body text-body-sm text-on-surface-variant">
                  Drop projects here
                </div>
              ) : (
                colProjects.map((project) => (
                  <div
                    key={project.id}
                    draggable
                    onDragStart={(e) => {
                      setDraggedProjectId(project.id);
                      e.dataTransfer.setData('text/plain', project.id);
                    }}
                    onDragEnd={() => {
                      setDraggedProjectId(null);
                      setHoverStatus(null);
                    }}
                    className="cursor-grab active:cursor-grabbing"
                  >
                    <ProjectCard
                      project={project}
                      compact
                      onOpen={onOpen}
                      onEdit={onEdit}
                      onDelete={onDelete}
                    />
                  </div>
                ))
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
