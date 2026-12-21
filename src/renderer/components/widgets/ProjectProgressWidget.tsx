import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { WatchFont } from './Clock3DWidget';

export type ProjectFaceId = 'bars' | 'rings' | 'milestones' | 'strip';

export const PROJECT_FACES: { id: ProjectFaceId; label: string }[] = [
  { id: 'bars', label: 'Progress Bars' },
  { id: 'rings', label: 'Radial Rings' },
  { id: 'milestones', label: 'Milestone Cards' },
  { id: 'strip', label: 'Compact Strip' },
];

export function normalizeProjectStyle(style?: string): ProjectFaceId {
  const s = (style ?? '').toLowerCase();
  if (s.includes('ring') || s.includes('frosted')) return 'rings';
  if (s.includes('milestone') || s.includes('cyber') || s.includes('hud')) {
    return 'milestones';
  }
  if (s.includes('strip') || s.includes('minimal')) return 'strip';
  return 'bars';
}

export interface ProjectWidgetItem {
  id: string;
  name: string;
  status: string;
  icon?: string | null;
  iconType?: string | null;
  color?: string | null;
  percent: number;
  completedTasks: number;
  totalTasks: number;
  completedMilestones: number;
  totalMilestones: number;
}

interface ProjectProgressWidgetProps {
  items: ProjectWidgetItem[];
  initialStyle?: string;
  accent?: string;
  compact?: boolean;
  font?: WatchFont;
  showTaskCounts?: boolean;
  showMilestones?: boolean;
  dialMode?: 'glass' | 'solid';
  dialColor1?: string;
  dialColor2?: string;
  useGradient?: boolean;
  opacity?: number;
  radius?: number;
}

const FONT_STACK: Record<WatchFont, string> = {
  sans: "'Instrument Sans', system-ui, sans-serif",
  display: "'Mulish', system-ui, sans-serif",
  mono: "'Spline Sans Mono', ui-monospace, monospace",
  serif: "Georgia, Cambria, 'Times New Roman', serif",
  rounded: "ui-rounded, 'SF Pro Rounded', 'Mulish', system-ui, sans-serif",
};

export function ProjectProgressWidget({
  items,
  initialStyle,
  accent = '#7545F5',
  compact = false,
  font = 'sans',
  showTaskCounts = true,
  showMilestones = true,
  dialMode = 'glass',
  dialColor1,
  dialColor2,
  useGradient = false,
  opacity = 88,
  radius = 18,
}: ProjectProgressWidgetProps) {
  const [face, setFace] = useState<ProjectFaceId>(() =>
    normalizeProjectStyle(initialStyle)
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number }>({
    w: compact ? 250 : 340,
    h: compact ? 165 : 210,
  });

  useEffect(() => {
    setFace(normalizeProjectStyle(initialStyle));
  }, [initialStyle]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBox({ w: rect.width, h: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activeFont = FONT_STACK[font] ?? FONT_STACK.sans;
  const c1 = dialColor1 || '#FFFFFF';
  const c2 = useGradient ? dialColor2 || '#38BDF8' : c1;
  const isNeutralClear =
    dialMode === 'glass' &&
    (!dialColor1 || dialColor1.toLowerCase() === '#ffffff') &&
    !useGradient;
  const effectiveAccent =
    dialColor1 && dialColor1.toLowerCase() !== '#ffffff' ? dialColor1 : accent;

  const alpha = Math.max(0.28, Math.min(0.96, opacity / 100));
  const surfaceStyle: CSSProperties =
    dialMode === 'solid'
      ? {
          background: useGradient
            ? `linear-gradient(145deg, ${c1}, ${c2})`
            : c1.toLowerCase() === '#ffffff'
            ? `rgba(15, 23, 42, ${Math.max(0.84, alpha)})`
            : c1,
          border: '1px solid rgba(255,255,255,0.22)',
          borderRadius: `${radius}px`,
          boxShadow: '0 8px 24px rgba(0,0,0,0.42)',
        }
      : {
          background: isNeutralClear
            ? 'linear-gradient(145deg, rgba(255,255,255,0.13) 0%, rgba(15,23,42,0.34) 100%)'
            : `linear-gradient(145deg, ${c1}33 0%, ${c2}1f 100%)`,
          border: isNeutralClear
            ? '1px solid rgba(255,255,255,0.28)'
            : `1px solid ${c1}75`,
          borderRadius: `${radius}px`,
          backdropFilter: 'blur(10px) saturate(160%)',
          WebkitBackdropFilter: 'blur(10px) saturate(160%)',
          boxShadow:
            'inset 0 1px 2px rgba(255,255,255,0.35), 0 8px 22px rgba(0,0,0,0.28)',
        };

  const maxProjects = box.h < 165 ? 2 : 3;
  const visible = useMemo(() => items.slice(0, maxProjects), [items, maxProjects]);
  const barFill = useGradient
    ? `linear-gradient(90deg, ${c1}, ${c2})`
    : `linear-gradient(90deg, ${effectiveAccent}, #38BDF8)`;

  return (
    <div
      ref={containerRef}
      style={{ ...surfaceStyle, fontFamily: activeFont }}
      className="relative flex flex-col justify-between w-full h-full min-w-0 p-3 text-slate-100 select-none overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/12">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="h-2 w-2 rounded-full shrink-0"
            style={{ backgroundColor: effectiveAccent }}
          />
          <span className="text-[11px] font-bold text-white truncate">
            Projects
          </span>
        </div>
        <span className="font-mono text-[10px] text-slate-300 shrink-0">
          {items.length} active
        </span>
      </div>

      {visible.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-xs text-slate-300/80">
          No active projects
        </div>
      ) : (
        <>
          {/* FACE 1: PROGRESS BARS */}
          {face === 'bars' && (
            <div className="flex-1 flex flex-col justify-center gap-2 pt-1.5 min-h-0">
              {visible.map((p) => (
                <div
                  key={p.id}
                  className="rounded-lg bg-white/7 border border-white/10 px-2.5 py-1.5 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs shrink-0">
                        {p.iconType === 'emoji' && p.icon ? p.icon : '◈'}
                      </span>
                      <span className="truncate font-semibold text-white">
                        {p.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px]">
                      {showTaskCounts && (
                        <span className="text-slate-300/85">
                          {p.completedTasks}/{p.totalTasks}
                        </span>
                      )}
                      <span className="font-bold text-cyan-300">
                        {p.percent}%
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/12 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${p.percent}%`, background: barFill }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* FACE 2: RADIAL RINGS */}
          {face === 'rings' && (
            <div
              className={`flex-1 grid ${
                visible.length <= 2 ? 'grid-cols-2' : 'grid-cols-3'
              } gap-2 items-center pt-1.5 min-h-0`}
            >
              {visible.map((p) => {
                const ringColor = p.color || effectiveAccent;
                return (
                  <div
                    key={p.id}
                    className="flex flex-col items-center justify-center gap-1 rounded-xl bg-white/6 border border-white/10 p-2 min-w-0"
                  >
                    <svg width="52" height="52" viewBox="0 0 56 56">
                      <circle
                        cx="28"
                        cy="28"
                        r="22"
                        fill="none"
                        stroke="rgba(255,255,255,0.14)"
                        strokeWidth="5"
                      />
                      <circle
                        cx="28"
                        cy="28"
                        r="22"
                        fill="none"
                        stroke={ringColor}
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeDasharray={`${(p.percent / 100) * 138.23} 138.23`}
                        transform="rotate(-90 28 28)"
                      />
                      <text
                        x="28"
                        y="31.5"
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="11"
                        fontWeight="800"
                      >
                        {p.percent}%
                      </text>
                    </svg>
                    <div className="text-[10px] font-semibold text-white truncate w-full text-center">
                      {p.name}
                    </div>
                    {showTaskCounts && (
                      <div className="text-[9px] font-mono text-slate-300/80">
                        {p.completedTasks}/{p.totalTasks} tasks
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* FACE 3: MILESTONE CARDS */}
          {face === 'milestones' && (
            <div className="flex-1 flex flex-col justify-center gap-1.5 pt-1.5 min-h-0">
              {visible.map((p) => (
                <div
                  key={p.id}
                  className="rounded-lg bg-white/8 border border-white/10 px-2.5 py-1.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: p.color || effectiveAccent }}
                      />
                      <span className="text-xs font-semibold text-white truncate">
                        {p.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 text-[9px] font-mono text-slate-300">
                      {showTaskCounts && (
                        <span>
                          {p.completedTasks}/{p.totalTasks} tasks
                        </span>
                      )}
                      {showMilestones && p.totalMilestones > 0 && (
                        <span className="text-cyan-200">
                          {p.completedMilestones}/{p.totalMilestones} milestones
                        </span>
                      )}
                    </div>
                  </div>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold text-white shrink-0"
                    style={{ backgroundColor: `${effectiveAccent}66` }}
                  >
                    {p.percent}%
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* FACE 4: COMPACT STRIP */}
          {face === 'strip' && (
            <div className="flex-1 flex flex-col justify-center gap-2 pt-1.5 min-h-0">
              {visible.map((p) => (
                <div key={p.id} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px] gap-2">
                    <span className="truncate font-medium text-white">
                      {p.name}
                    </span>
                    <span className="font-mono text-[10px] text-cyan-300 shrink-0">
                      {p.percent}%
                    </span>
                  </div>
                  <div className="h-1 rounded-full bg-white/12 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${p.percent}%`, background: barFill }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
