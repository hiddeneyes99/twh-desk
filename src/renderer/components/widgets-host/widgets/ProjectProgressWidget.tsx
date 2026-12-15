import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ProjectRecord } from '../../../../shared/projects';
import type { WidgetStyleConfig } from '../../../../shared/widgets';

interface ProjectProgressWidgetProps {
  settings: Record<string, unknown>;
  styleConfig: WidgetStyleConfig;
}

export function ProjectProgressWidget({
  settings,
  styleConfig,
}: ProjectProgressWidgetProps) {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const selectedProjectId =
    typeof settings.projectId === 'string' && settings.projectId
      ? settings.projectId
      : null;

  const loadProjects = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) {
      setError('Workspace bridge unavailable.');
      setLoading(false);
      return;
    }
    try {
      const list = await api.listProjects();
      setProjects(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load projects.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
    const unsub = window.twhDesk?.onEntityChanged((ev) => {
      if (
        ev.domain === 'projects' ||
        ev.domain === 'tasks' ||
        ev.domain === 'milestones'
      ) {
        void loadProjects();
      }
    });
    return () => unsub?.();
  }, [loadProjects]);

  const visibleProjects = useMemo(() => {
    if (selectedProjectId) {
      const match = projects.filter((p) => p.id === selectedProjectId);
      if (match.length > 0) return match;
    }
    return projects
      .filter((p) => p.status !== 'archived')
      .slice(0, 4);
  }, [projects, selectedProjectId]);

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between text-[11px] opacity-75">
        <span className="font-label">Project Workspaces</span>
        <span className="font-mono tabular-nums">{visibleProjects.length} active</span>
      </div>

      {error && (
        <div className="rounded border border-error/40 bg-error/15 px-2 py-1 text-[11px] text-error">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex flex-1 items-center justify-center text-[11px] opacity-60">
          Loading projects...
        </div>
      ) : visibleProjects.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1 text-center opacity-65">
          <span className="material-symbols-outlined text-2xl" aria-hidden="true">
            folder_open
          </span>
          <span className="text-[11px]">No active projects yet</span>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto pr-0.5">
          {visibleProjects.map((project) => {
            const pct = Math.min(100, Math.max(0, Math.round(project.progressPercent)));
            return (
              <div
                key={project.id}
                className="flex flex-col gap-1 rounded-md border border-white/10 bg-black/20 px-2.5 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {project.iconType === 'emoji' ? (
                      <span className="text-[13px] shrink-0">{project.iconValue || '📁'}</span>
                    ) : (
                      <span
                        className="material-symbols-outlined text-[14px] shrink-0"
                        style={{ color: styleConfig.accentColor }}
                        aria-hidden="true"
                      >
                        folder_open
                      </span>
                    )}
                    <span className="truncate text-[12px] font-semibold">
                      {project.name}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] font-bold tabular-nums shrink-0">
                    {pct}%
                  </span>
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      background: `linear-gradient(90deg, ${styleConfig.accentColor}, #36C5F0)`,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between text-[10px] opacity-70 font-mono tabular-nums">
                  <span>
                    {project.completedTasks}/{project.totalTasks} tasks
                  </span>
                  <span>
                    {project.completedMilestones}/{project.totalMilestones} milestones
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
