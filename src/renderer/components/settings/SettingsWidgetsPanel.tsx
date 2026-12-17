import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  DEFAULT_WIDGET_LAYOUTS,
  type AppSettings,
  type DesktopWidgetInstance,
  type WidgetSize,
} from '../../../shared/settings';
import { CustomDropdown } from '../common/CustomDropdown';
import { SettingGroup, SettingRow, SliderControl, ToggleSwitch } from './SettingsPrimitives';

interface WidgetCatalogItem {
  type: string;
  name: string;
  category:
    | 'Time & Calendar'
    | 'Productivity'
    | 'Projects & Development'
    | 'Creator Workspace';
  desc: string;
  sizes: WidgetSize[];
  styles: string[];
  integrationReq?: string;
}

export const WIDGET_CATALOG: WidgetCatalogItem[] = [
  { type: 'clock3d', name: '3D Analog Clock', category: 'Time & Calendar', desc: 'Metallic-glass 3D dial with animated hands, depth sheen & digital readout.', sizes: ['S', 'M', 'L', 'W'], styles: ['3D Chrome', 'Neon Glass', 'Aurora', 'Midnight'] },
  { type: 'flipclock', name: 'Flip Clock', category: 'Time & Calendar', desc: 'Split-flap mechanical digits with crisp meridian & date strip.', sizes: ['S', 'M', 'L', 'W'], styles: ['Retro Flip', 'Minimal', 'Midnight', 'Monochrome'] },
  { type: 'neonclock', name: 'Neon Digital Clock', category: 'Time & Calendar', desc: 'Luminous command-center digital time, seconds, week number & timezone.', sizes: ['S', 'M', 'L', 'W'], styles: ['Neon Glass', 'Cyber HUD', 'Aurora', 'Minimal'] },
  { type: 'worldclock', name: 'World Clock', category: 'Time & Calendar', desc: 'Multi-city live timezones (SF, London, Tokyo, IST) with day/night badges.', sizes: ['S', 'M', 'L', 'W'], styles: ['Frosted Glass', 'Minimal', 'Cyber HUD', 'Midnight'] },
  { type: 'minical', name: 'Mini Calendar', category: 'Time & Calendar', desc: 'Compact month grid with today highlight, task & event dots.', sizes: ['S', 'M', 'L', 'W'], styles: ['Frosted Glass', 'Minimal', 'Neon Glass', 'Aurora'] },
  { type: 'countdown', name: 'Countdown Widget', category: 'Time & Calendar', desc: 'Days, hours & minutes remaining to your next major launch or deadline.', sizes: ['S', 'M', 'L', 'W'], styles: ['Aurora', 'Neon Glass', 'Cyber HUD', 'Minimal'] },
  { type: 'agenda', name: 'Agenda Timeline', category: 'Time & Calendar', desc: 'Chronological schedule blocks with live now-indicator & meeting tags.', sizes: ['M', 'L', 'W'], styles: ['Frosted Glass', 'Neon Glass', 'Minimal', 'Midnight'] },
  { type: 'tasks', name: "Today's Tasks", category: 'Productivity', desc: 'Interactive task checklist with priority indicators, progress bar & quick add.', sizes: ['S', 'M', 'L', 'W'], styles: ['Frosted Glass', 'Neon Glass', 'Minimal', 'Midnight'] },
  { type: 'rings', name: 'Daily Progress Rings', category: 'Productivity', desc: 'Triple concentric rings tracking Tasks, Focus Hours & Deep Work.', sizes: ['S', 'M', 'L', 'W'], styles: ['Aurora', 'Neon Glass', 'Cyber HUD', 'Minimal'] },
  { type: 'focus', name: 'Focus Timer', category: 'Productivity', desc: 'Circular countdown ring with Start, Pause, Reset & active task binding.', sizes: ['S', 'M', 'L', 'W'], styles: ['Aurora', 'Neon Glass', 'Minimal', 'Midnight'] },
  { type: 'notes', name: 'Quick Notes', category: 'Productivity', desc: 'Sticky-note desktop scratchpad with instant Save Note to Vault.', sizes: ['S', 'M', 'L', 'W'], styles: ['Frosted Glass', 'Minimal', 'Monochrome', 'Aurora'] },
  { type: 'upcoming', name: 'Upcoming Tasks', category: 'Productivity', desc: 'Next 7 days task queue grouped by due date and priority.', sizes: ['M', 'L', 'W'], styles: ['Frosted Glass', 'Minimal', 'Neon Glass', 'Midnight'] },
  { type: 'briefing', name: 'Daily Briefing', category: 'Productivity', desc: 'Morning command summary: tasks due, meetings ahead & focus target.', sizes: ['M', 'L', 'W'], styles: ['Aurora', 'Frosted Glass', 'Neon Glass', 'Minimal'] },
  { type: 'priority', name: 'Priority Tasks', category: 'Productivity', desc: 'High-impact urgent & high-priority tasks pinned front and center.', sizes: ['S', 'M', 'L', 'W'], styles: ['Neon Glass', 'Cyber HUD', 'Minimal', 'Midnight'] },
  { type: 'project', name: 'Project Progress', category: 'Projects & Development', desc: 'Live project completion bar, milestone status & sprint task ratio.', sizes: ['S', 'M', 'L', 'W'], styles: ['Neon Glass', 'Frosted Glass', 'Cyber HUD', 'Minimal'] },
  { type: 'projstack', name: 'Project Stack', category: 'Projects & Development', desc: 'Multi-project health stack with active progress bars & owners.', sizes: ['M', 'L', 'W'], styles: ['Frosted Glass', 'Neon Glass', 'Minimal', 'Midnight'] },
  { type: 'milestone', name: 'Milestone Countdown', category: 'Projects & Development', desc: 'Release gate tracker with days left and blocker count.', sizes: ['S', 'M', 'L', 'W'], styles: ['Cyber HUD', 'Aurora', 'Neon Glass', 'Minimal'] },
  { type: 'github', name: 'GitHub Activity', category: 'Projects & Development', desc: 'Commits, open PRs & review queue. Requires GitHub integration.', sizes: ['M', 'L', 'W'], styles: ['Terminal', 'Cyber HUD', 'Neon Glass', 'Midnight'], integrationReq: 'GitHub' },
  { type: 'sysmon', name: 'CPU/RAM/GPU Monitor', category: 'Projects & Development', desc: 'Real-time Windows hardware telemetry gauges & thermal readout.', sizes: ['S', 'M', 'L', 'W'], styles: ['Cyber HUD', 'Terminal', 'Neon Glass', '3D Chrome'] },
  { type: 'netmon', name: 'Network Speed Monitor', category: 'Projects & Development', desc: 'Live upload/download throughput, ping latency & active adapter.', sizes: ['S', 'M', 'L', 'W'], styles: ['Cyber HUD', 'Terminal', 'Neon Glass', 'Minimal'] },
  { type: 'storage', name: 'Storage Monitor', category: 'Projects & Development', desc: 'NVMe & Vault disk usage bars with free space alerts.', sizes: ['S', 'M', 'L', 'W'], styles: ['Frosted Glass', 'Cyber HUD', 'Terminal', 'Minimal'] },
  { type: 'pipeline', name: 'Content Pipeline', category: 'Creator Workspace', desc: 'Editorial stage pills: Idea, Script, Recording, Editing & Ready.', sizes: ['M', 'L', 'W'], styles: ['Neon Glass', 'Aurora', 'Frosted Glass', 'Minimal'] },
  { type: 'youtube', name: 'YouTube Analytics', category: 'Creator Workspace', desc: 'Channel views, watch time & subscriber delta. Requires YouTube integration.', sizes: ['M', 'L', 'W'], styles: ['Aurora', 'Neon Glass', 'Frosted Glass', 'Midnight'], integrationReq: 'YouTube' },
  { type: 'uploads', name: 'Upcoming Uploads', category: 'Creator Workspace', desc: 'Queued video & post drops with thumbnail readiness & publish date.', sizes: ['M', 'L', 'W'], styles: ['Frosted Glass', 'Aurora', 'Neon Glass', 'Minimal'] },
  { type: 'ideas', name: 'Content Ideas', category: 'Creator Workspace', desc: 'Rapid hook & topic capture board tagged by format and score.', sizes: ['S', 'M', 'L', 'W'], styles: ['Frosted Glass', 'Minimal', 'Aurora', 'Monochrome'] },
  { type: 'schedule', name: 'Publishing Schedule', category: 'Creator Workspace', desc: 'Weekly release cadence across YouTube, Shorts & Newsletter.', sizes: ['M', 'L', 'W'], styles: ['Aurora', 'Frosted Glass', 'Neon Glass', 'Minimal'] },
];

const DESKTOP_LAYOUT_META: Record<string, { tag: string; desc: string }> = {
  'TWH Cyber Desk': { tag: 'Signature', desc: "3D Analog Clock, CPU/RAM/GPU Monitor & Today's Tasks with neon glass depth." },
  'Deep Work': { tag: 'Focus', desc: "Focus Timer, Mini Calendar & Today's Tasks tuned for distraction-free blocks." },
  'Creator Workspace': { tag: 'Creator', desc: 'Content Pipeline, Quick Notes & Publishing Schedule for video & editorial flow.' },
  'Developer Desk': { tag: 'Engineering', desc: 'System Monitor, GitHub Activity & Project Progress in HUD/Terminal styling.' },
  'Minimal Workspace': { tag: 'Clean', desc: 'Neon Digital Clock, Mini Calendar & Quick Notes with low visual noise.' },
  'Productivity Center': { tag: 'Planner', desc: 'Daily Progress Rings, Upcoming Tasks & Agenda Timeline for daily execution.' },
};

const STYLE_PRESETS: Record<string, { bg: string; blur: string; border: string; glow: string; text: string; muted: string }> = {
  'Neon Glass': { bg: 'rgba(14, 21, 44, OP)', blur: '14px', border: '1px solid ACCENT66', glow: '0 0 22px ACCENT33, 0 10px 26px rgba(4,8,20,0.65)', text: '#F1F3FA', muted: '#9CA6C9' },
  Aurora: { bg: 'linear-gradient(135deg, rgba(117,69,245,0.22), rgba(54,197,240,0.14)), rgba(12,18,36,OP)', blur: '14px', border: '1px solid rgba(54,197,240,0.42)', glow: '0 12px 30px rgba(54,197,240,0.18)', text: '#F5F7FF', muted: '#B8C4E8' },
  'Cyber HUD': { bg: 'rgba(8, 13, 27, OP)', blur: '8px', border: '1px solid rgba(54,197,240,0.55)', glow: 'inset 0 0 18px rgba(54,197,240,0.12), 0 8px 24px rgba(0,0,0,0.75)', text: '#E2F6FF', muted: '#7DD3FC' },
  Minimal: { bg: 'rgba(15, 22, 40, OP)', blur: '10px', border: '1px solid rgba(148,163,184,0.22)', glow: '0 8px 20px rgba(2,6,18,0.45)', text: '#F1F5F9', muted: '#94A3B8' },
  'Frosted Glass': { bg: 'rgba(22, 33, 62, OP)', blur: '18px', border: '1px solid rgba(255,255,255,0.18)', glow: '0 14px 32px rgba(4,8,20,0.55)', text: '#FFFFFF', muted: '#CBD5E1' },
  '3D Chrome': { bg: 'linear-gradient(165deg, rgba(46,56,90,OP), rgba(14,19,38,OP))', blur: '8px', border: '1px solid rgba(203,213,225,0.45)', glow: '0 16px 32px rgba(0,0,0,0.75), inset 0 1px 0 rgba(255,255,255,0.25)', text: '#F8FAFC', muted: '#CBD5E1' },
  'Retro Flip': { bg: 'rgba(18, 20, 28, OP)', blur: '4px', border: '1px solid rgba(245,158,11,0.38)', glow: '0 12px 24px rgba(0,0,0,0.8)', text: '#FEF3C7', muted: '#FCD34D' },
  Terminal: { bg: 'rgba(6, 12, 16, OP)', blur: '4px', border: '1px solid rgba(52,211,153,0.45)', glow: '0 0 18px rgba(52,211,153,0.14)', text: '#D1FAE5', muted: '#6EE7B7' },
  Monochrome: { bg: 'rgba(14, 16, 22, OP)', blur: '10px', border: '1px solid rgba(255,255,255,0.2)', glow: '0 8px 22px rgba(0,0,0,0.65)', text: '#F8FAFC', muted: '#9CA3AF' },
  Midnight: { bg: 'rgba(5, 8, 18, OP)', blur: '12px', border: '1px solid rgba(117,69,245,0.3)', glow: '0 14px 30px rgba(0,0,0,0.85)', text: '#E2E8F0', muted: '#818CF8' },
};

function hexToRgb(hex: string): string {
  let c = (hex || '#0C1224').replace('#', '');
  if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
  const n = parseInt(c, 16);
  if (Number.isNaN(n)) return '12, 18, 36';
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

function WidgetVisualPreview({
  type,
  opts,
  settings,
  onNavigateIntegrations,
}: {
  type: string;
  opts: Partial<DesktopWidgetInstance>;
  settings: AppSettings;
  onNavigateIntegrations: () => void;
}) {
  const wg = settings.widgets.global;
  const cat = WIDGET_CATALOG.find((x) => x.type === type);
  const styleName = opts.style || cat?.styles[0] || 'Neon Glass';
  const preset = STYLE_PRESETS[styleName] || STYLE_PRESETS['Neon Glass'];
  const size = opts.size || 'M';
  const accent = opts.accent || wg.accentColor || '#7545F5';
  const radius = `${opts.radius ?? wg.borderRadius ?? 16}px`;
  const opacity = (opts.opacity ?? wg.transparency) / 100;
  const shadowKey = opts.shadow || wg.shadowIntensity || 'Subtle Glow';
  const shadow =
    shadowKey === 'None'
      ? 'none'
      : shadowKey === 'Deep Glow'
      ? `0 18px 36px rgba(4,8,20,0.82), 0 0 24px ${accent}44`
      : preset.glow.replace(/ACCENT/g, accent);
  const bg = opts.bgColor
    ? `rgba(${hexToRgb(opts.bgColor)}, ${opacity})`
    : preset.bg.replace(/OP/g, opacity.toFixed(2));
  const border = preset.border.replace(/ACCENT/g, accent);
  const fontCls =
    opts.font === 'mono'
      ? 'font-mono'
      : opts.font === 'display'
      ? 'font-display'
      : 'font-body';
  const padCls = size === 'S' ? 'p-2.5' : size === 'L' ? 'p-4' : 'p-3.5';
  const widthCls =
    size === 'S'
      ? 'w-52'
      : size === 'W'
      ? 'w-[340px]'
      : size === 'L'
      ? 'w-72'
      : 'w-60';

  const now = new Date();
  const hh = now.getHours();
  const mm = now.getMinutes();
  const ss = now.getSeconds();
  const is24 = settings.general.timeFormat === '24-hour' || Boolean(opts.extra);
  const hDisp = is24
    ? String(hh).padStart(2, '0')
    : String(hh % 12 || 12).padStart(2, '0');
  const ampm = hh >= 12 ? 'PM' : 'AM';
  const timeStr = `${hDisp}:${String(mm).padStart(2, '0')}`;
  const secStr = String(ss).padStart(2, '0');

  const containerStyle = {
    background: bg,
    backdropFilter: `blur(${preset.blur})`,
    border,
    borderRadius: radius,
    boxShadow: shadow,
    color: preset.text,
  };

  if (type === 'clock3d') {
    const hDeg = ((hh % 12) + mm / 60) * 30;
    const mDeg = (mm + ss / 60) * 6;
    const sDeg = ss * 6;
    const dialSize = size === 'S' ? 68 : size === 'L' ? 96 : 82;
    return (
      <div
        style={containerStyle}
        className={`${padCls} ${widthCls} ${fontCls} flex ${
          size === 'S' ? 'flex-col items-center text-center gap-2' : 'items-center gap-3'
        }`}
      >
        <div
          className="clock-3d-shell shrink-0"
          style={{ width: dialSize, height: dialSize, borderColor: `${accent}88` }}
        >
          <div className="clock-3d-dial">
            <svg viewBox="0 0 100 100" className="w-full h-full">
              <circle cx="50" cy="50" r="45" fill="none" stroke={accent} strokeOpacity="0.28" strokeWidth="1" />
              <line x1="50" y1="52" x2="50" y2="26" stroke="#F1F3FA" strokeWidth="3" strokeLinecap="round" transform={`rotate(${hDeg} 50 50)`} />
              <line x1="50" y1="54" x2="50" y2="18" stroke="#A78BFA" strokeWidth="2" strokeLinecap="round" transform={`rotate(${mDeg} 50 50)`} />
              <line x1="50" y1="58" x2="50" y2="14" stroke="#36C5F0" strokeWidth="1.2" strokeLinecap="round" transform={`rotate(${sDeg} 50 50)`} />
              <circle cx="50" cy="50" r="3.5" fill={accent} stroke="#36C5F0" strokeWidth="1" />
            </svg>
          </div>
          <div className="clock-glass-sheen" />
        </div>
        <div className="flex flex-col min-w-0">
          <span className="font-mono text-[10px] uppercase" style={{ color: accent }}>{styleName}</span>
          <div className="flex items-baseline gap-1">
            <span className="font-display text-lg font-bold tabular-nums">{timeStr}</span>
            {!is24 && <span className="font-mono text-[11px] text-secondary">{ampm}</span>}
          </div>
          <span className="text-xs" style={{ color: preset.muted }}>
            {now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
          </span>
        </div>
      </div>
    );
  }

  if (type === 'flipclock' || type === 'neonclock') {
    return (
      <div style={containerStyle} className={`${padCls} ${widthCls} ${fontCls} flex flex-col gap-1.5`}>
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase" style={{ color: accent }}>
            {type === 'flipclock' ? 'Flip Clock' : 'Digital HUD'}
          </span>
          {!is24 && (
            <span className="rounded px-1.5 py-0.5 font-mono text-[10px]" style={{ background: `${accent}26`, color: accent }}>
              {ampm}
            </span>
          )}
        </div>
        <div className="font-display text-2xl font-bold tabular-nums tracking-tight">
          {timeStr}:{secStr}
        </div>
        <div className="text-xs" style={{ color: preset.muted }}>
          {now.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
        </div>
      </div>
    );
  }

  if (type === 'sysmon' || type === 'netmon' || type === 'storage') {
    const bars =
      type === 'sysmon'
        ? [
            { label: 'CPU', val: '34%', pct: 34, col: accent },
            { label: 'RAM', val: '58%', pct: 58, col: '#36C5F0' },
            { label: 'GPU', val: '41%', pct: 41, col: '#34D399' },
          ]
        : type === 'netmon'
        ? [
            { label: 'DOWN', val: '142 Mbps', pct: 68, col: '#36C5F0' },
            { label: 'UP', val: '38 Mbps', pct: 32, col: accent },
          ]
        : [
            { label: 'NVMe', val: '62%', pct: 62, col: accent },
            { label: 'Vault', val: '18%', pct: 18, col: '#34D399' },
          ];
    return (
      <div style={containerStyle} className={`${padCls} ${widthCls} ${fontCls} flex flex-col gap-2`}>
        <div className="flex items-center justify-between">
          <span className="font-headline text-sm font-bold">{cat?.name}</span>
          <span className="font-mono text-[10px]" style={{ color: accent }}>LIVE</span>
        </div>
        {bars.map((b) => (
          <div key={b.label} className="flex flex-col gap-1">
            <div className="flex justify-between font-mono text-[11px]">
              <span style={{ color: preset.muted }}>{b.label}</span>
              <span>{b.val}</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div className="h-full rounded-full" style={{ width: `${b.pct}%`, background: b.col }} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (type === 'github' || type === 'youtube') {
    const svcId = type === 'github' ? 'github' : 'youtube';
    const connected = settings.integrations.services.some(
      (s) => s.id === svcId && s.connected
    );
    return (
      <div style={containerStyle} className={`${padCls} ${widthCls} ${fontCls} flex flex-col gap-2`}>
        <div className="flex items-center justify-between">
          <span className="font-headline text-sm font-bold">{cat?.name}</span>
          <span
            className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
              connected ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'
            }`}
          >
            {connected ? 'Connected' : 'Integration Req.'}
          </span>
        </div>
        <p className="text-xs" style={{ color: preset.muted }}>
          {connected
            ? type === 'github'
              ? '12 commits today · 3 open PRs · 1 review'
              : '28-day views: 48.2K · +1.4K subscribers'
            : `Connect ${cat?.integrationReq} in Settings → Integrations to stream live data.`}
        </p>
        {!connected && (
          <button
            type="button"
            onClick={onNavigateIntegrations}
            className="self-start font-label text-xs underline"
            style={{ color: accent }}
          >
            Open Integrations →
          </button>
        )}
      </div>
    );
  }

  // Purpose-built clean summary card for the remaining catalog widgets
  return (
    <div style={containerStyle} className={`${padCls} ${widthCls} ${fontCls} flex flex-col gap-2`}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-headline text-sm font-bold truncate">
          {cat?.name ?? type}
        </span>
        <span
          className="rounded px-1.5 py-0.5 font-mono text-[10px]"
          style={{ background: `${accent}26`, color: accent }}
        >
          {size} · {styleName}
        </span>
      </div>
      <div className="rounded bg-black/25 px-2.5 py-2 text-xs" style={{ color: preset.muted }}>
        {cat?.desc}
      </div>
      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
        <div className="h-full w-2/3 rounded-full" style={{ background: accent }} />
      </div>
    </div>
  );
}

export function SettingsWidgetsPanel({
  settings,
  updateSettings,
  onPushToast,
  onNavigateIntegrations,
  onConfirmResetLayout,
}: {
  settings: AppSettings;
  updateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  onPushToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onNavigateIntegrations: () => void;
  onConfirmResetLayout: (layoutName: string) => void;
}) {
  const w = settings.widgets;
  const wg = w.global;

  const [gallerySearch, setGallerySearch] = useState('');
  const [galleryCategory, setGalleryCategory] = useState<string>('All');
  const [galleryFilterTab, setGalleryFilterTab] = useState<string>('All');
  const [editingInstance, setEditingInstance] =
    useState<DesktopWidgetInstance | null>(null);
  const [editingNewType, setEditingNewType] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const activeItems = useMemo(
    () => w.savedLayouts[w.activeLayoutName] ?? [],
    [w.savedLayouts, w.activeLayoutName]
  );

  const installedTypes = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const it of activeItems) map[it.type] = true;
    return map;
  }, [activeItems]);

  const filteredCatalog = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    return WIDGET_CATALOG.filter((item) => {
      const mc = galleryCategory === 'All' || item.category === galleryCategory;
      const ms =
        !q ||
        `${item.name} ${item.desc} ${item.category}`.toLowerCase().includes(q);
      let mCol = true;
      if (galleryFilterTab === 'Favorites') {
        mCol = w.favorites.includes(item.type);
      } else if (galleryFilterTab === 'Recently Used') {
        mCol = w.recentlyUsed.includes(item.type);
      } else if (galleryFilterTab === 'Installed Widgets') {
        mCol = Boolean(installedTypes[item.type]);
      } else if (galleryFilterTab === 'Available Widgets') {
        mCol = !installedTypes[item.type];
      }
      return mc && ms && mCol;
    });
  }, [
    gallerySearch,
    galleryCategory,
    galleryFilterTab,
    w.favorites,
    w.recentlyUsed,
    installedTypes,
  ]);

  const addWidgetToDesktop = (
    type: string,
    customOverride?: Partial<DesktopWidgetInstance>
  ) => {
    const cat = WIDGET_CATALOG.find((x) => x.type === type);
    const pref = w.cardPrefs[type] ?? {
      style: cat?.styles[0] ?? 'Neon Glass',
      size: wg.defaultSize,
    };
    const arr = w.savedLayouts[w.activeLayoutName] ?? [];
    const newInst: DesktopWidgetInstance = {
      id: `w-${type}-${Date.now()}`,
      type,
      x: 28 + ((arr.length * 40) % 480),
      y: 28 + ((arr.length * 32) % 220),
      size: customOverride?.size ?? pref.size ?? wg.defaultSize,
      style: customOverride?.style ?? pref.style ?? 'Neon Glass',
      opacity: customOverride?.opacity ?? wg.transparency,
      bgColor: customOverride?.bgColor ?? wg.bgColor,
      accent: customOverride?.accent ?? wg.accentColor,
      radius: customOverride?.radius ?? wg.borderRadius,
      shadow: customOverride?.shadow ?? wg.shadowIntensity,
      font: customOverride?.font ?? 'sans',
      fontSize: customOverride?.fontSize ?? 'Standard',
      anim: customOverride?.anim ?? 'Subtle',
      onTop: customOverride?.onTop ?? wg.alwaysOnTop,
      lock: customOverride?.lock ?? false,
      extra: customOverride?.extra ?? false,
      pinnedToDesktop: true,
    };
    updateSettings((prev) => ({
      ...prev,
      widgets: {
        ...prev.widgets,
        global: {
          ...prev.widgets.global,
          widgetsEnabled: true,
        },
        recentlyUsed: prev.widgets.recentlyUsed.includes(type)
          ? prev.widgets.recentlyUsed
          : [type, ...prev.widgets.recentlyUsed].slice(0, 8),
        savedLayouts: {
          ...prev.widgets.savedLayouts,
          [prev.widgets.activeLayoutName]: [
            ...(prev.widgets.savedLayouts[prev.widgets.activeLayoutName] ?? []),
            newInst,
          ],
        },
      },
    }));
    if (typeof window.twhDesk?.syncDesktopWidgets !== 'function') {
      onPushToast(
        'Restart TWH Desk once (pnpm run dev) to activate Windows Desktop Widgets.',
        'error'
      );
      return;
    }
    onPushToast(`Launched ${cat?.name ?? type} on Windows Desktop`);
  };

  // Sync ONLY explicitly pinned Windows Desktop Overlay widgets
  useEffect(() => {
    const pinned = activeItems.filter((item) => item.pinnedToDesktop === true);
    void window.twhDesk?.syncDesktopWidgets?.(
      pinned,
      Boolean(wg.widgetsEnabled),
      wg.alwaysOnTop
    );
  }, [activeItems, wg.widgetsEnabled, wg.alwaysOnTop]);

  // Smooth drag-and-drop on My Desktop stage
  useEffect(() => {
    if (!draggingId) return;
    const onUp = () => setDraggingId(null);
    window.addEventListener('mouseup', onUp);
    return () => window.removeEventListener('mouseup', onUp);
  }, [draggingId]);

  const startDrag = (
    e: React.MouseEvent,
    inst: DesktopWidgetInstance
  ) => {
    if ((e.target as HTMLElement).closest('button, input, label')) return;
    if (wg.lockPositions || inst.lock) {
      onPushToast('Widget position is locked. Unlock to drag.', 'info');
      return;
    }
    const stage = stageRef.current;
    if (!stage) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = inst.x;
    const origY = inst.y;
    setDraggingId(inst.id);

    const onMove = (ev: MouseEvent) => {
      const nextX = Math.max(
        8,
        Math.min(stage.clientWidth - 260, origX + (ev.clientX - startX))
      );
      const nextY = Math.max(
        8,
        Math.min(stage.clientHeight - 140, origY + (ev.clientY - startY))
      );
      updateSettings((prev) => ({
        ...prev,
        widgets: {
          ...prev.widgets,
          savedLayouts: {
            ...prev.widgets.savedLayouts,
            [prev.widgets.activeLayoutName]: (
              prev.widgets.savedLayouts[prev.widgets.activeLayoutName] ?? []
            ).map((item) =>
              item.id === inst.id ? { ...item, x: nextX, y: nextY } : item
            ),
          },
        },
      }));
    };

    const onUp = () => {
      setDraggingId(null);
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  const openCustomizer = (inst: DesktopWidgetInstance | null, newType: string | null) => {
    if (inst) {
      setEditingInstance({ ...inst });
      setEditingNewType(null);
    } else if (newType) {
      const cat = WIDGET_CATALOG.find((x) => x.type === newType);
      const pref = w.cardPrefs[newType] ?? {
        style: cat?.styles[0] ?? 'Neon Glass',
        size: wg.defaultSize,
      };
      setEditingNewType(newType);
      setEditingInstance({
        id: 'preview',
        type: newType,
        x: 32,
        y: 32,
        size: pref.size,
        style: pref.style,
        opacity: wg.transparency,
        bgColor: wg.bgColor,
        accent: wg.accentColor,
        radius: wg.borderRadius,
        shadow: wg.shadowIntensity,
        font: 'sans',
        fontSize: 'Standard',
        anim: 'Subtle',
        onTop: wg.alwaysOnTop,
        lock: false,
        extra: false,
      });
    }
  };

  const tabs: Array<{ id: AppSettings['widgets']['tab']; label: string; icon: string }> = [
    { id: 'gallery', label: 'Widget Gallery', icon: 'grid_view' },
    { id: 'presets', label: 'Layout Presets', icon: 'dashboard_customize' },
    { id: 'desktop', label: 'My Desktop', icon: 'desktop_windows' },
    { id: 'behaviour', label: 'Appearance & Behaviour', icon: 'tune' },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Header Banner */}
      <div className="rounded-xl border border-outline bg-surface-container p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/20 text-secondary border border-primary/30">
            <span className="material-symbols-outlined text-2xl">widgets</span>
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-headline text-headline-md text-on-surface">
                Windows Desktop Widgets
              </h2>
              <span className="rounded-full bg-success/15 border border-success/40 px-2.5 py-0.5 font-mono text-[11px] text-success">
                26 Widgets · 10 Style Presets
              </span>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              Configure floating Windows 11 desktop overlays, layouts, and presets (persisted in SQLite; native overlay host launches in Phase 9).
            </p>
          </div>
        </div>
        <div className="inline-flex flex-wrap items-center rounded-xl border border-outline bg-surface-container-low p-1 gap-1 self-start">
          {tabs.map((tb) => {
            const act = w.tab === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() =>
                  updateSettings((prev) => ({
                    ...prev,
                    widgets: { ...prev.widgets, tab: tb.id },
                  }))
                }
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 font-label text-label-sm transition-colors ${
                  act
                    ? 'bg-primary text-on-primary shadow-md shadow-primary/30'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'
                }`}
              >
                <span className="material-symbols-outlined text-base">{tb.icon}</span>
                <span>{tb.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: WIDGET GALLERY */}
      {w.tab === 'gallery' && (
        <>
          <div className="rounded-xl border border-outline-variant bg-surface-container p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  'All',
                  'Time & Calendar',
                  'Productivity',
                  'Projects & Development',
                  'Creator Workspace',
                ].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setGalleryCategory(cat)}
                    className={`rounded-full border px-3 py-1 font-label text-label-sm transition-colors ${
                      galleryCategory === cat
                        ? 'border-primary bg-primary text-on-primary'
                        : 'border-outline bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 rounded-lg border border-outline bg-surface-container-low px-3 h-9 w-64">
                <span className="material-symbols-outlined text-base text-secondary">search</span>
                <input
                  type="search"
                  value={gallerySearch}
                  onChange={(e) => setGallerySearch(e.target.value)}
                  placeholder="Filter 26 widgets..."
                  className="w-full border-0 bg-transparent p-0 font-body text-body-sm text-on-surface focus:outline-none"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 border-t border-outline-variant pt-2.5">
              {[
                'All',
                'Recently Used',
                'Favorites',
                'Installed Widgets',
                'Available Widgets',
              ].map((ct) => (
                <button
                  key={ct}
                  type="button"
                  onClick={() => setGalleryFilterTab(ct)}
                  className={`rounded-md px-2.5 py-1 font-label text-label-sm transition-colors ${
                    galleryFilterTab === ct
                      ? 'bg-secondary/20 text-secondary border border-secondary/40'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {ct}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredCatalog.map((item) => {
              const pref = w.cardPrefs[item.type] ?? {
                style: item.styles[0],
                size: 'M' as WidgetSize,
              };
              const isFav = w.favorites.includes(item.type);
              const isInst = Boolean(installedTypes[item.type]);
              return (
                <div
                  key={item.type}
                  className="rounded-xl border border-outline-variant bg-surface-container p-4 flex flex-col justify-between gap-3.5 hover:border-secondary/50 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-headline text-title-lg text-on-surface truncate">
                          {item.name}
                        </h3>
                        {isInst && (
                          <span className="rounded bg-success/15 px-1.5 py-0.5 font-mono text-[10px] text-success">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="font-mono text-[11px] text-tertiary">
                          {item.category}
                        </span>
                        {item.integrationReq && (
                          <span className="rounded bg-warning/15 px-1.5 py-0.5 font-mono text-[10px] text-warning">
                            {item.integrationReq} Req.
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      title="Toggle Favorite"
                      onClick={() =>
                        updateSettings((prev) => {
                          const exists = prev.widgets.favorites.includes(item.type);
                          return {
                            ...prev,
                            widgets: {
                              ...prev.widgets,
                              favorites: exists
                                ? prev.widgets.favorites.filter((f) => f !== item.type)
                                : [...prev.widgets.favorites, item.type],
                            },
                          };
                        })
                      }
                      className={`twh-btn-icon h-7 w-7 ${
                        isFav ? 'text-warning' : 'text-on-surface-variant'
                      }`}
                    >
                      <span className="material-symbols-outlined text-base">
                        {isFav ? 'star' : 'star_border'}
                      </span>
                    </button>
                  </div>

                  <div
                    className="relative rounded-lg border border-outline-variant bg-surface p-3 flex items-center justify-center min-h-40 overflow-x-auto"
                    style={{
                      backgroundImage:
                        'radial-gradient(circle at 20% 20%, rgba(117,69,245,0.2), transparent 55%), radial-gradient(circle at 80% 80%, rgba(54,197,240,0.14), transparent 55%)',
                    }}
                  >
                    <WidgetVisualPreview
                      type={item.type}
                      opts={{ accent: wg.accentColor, style: pref.style, size: pref.size }}
                      settings={settings}
                      onNavigateIntegrations={onNavigateIntegrations}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <select
                      aria-label={`${item.name} style`}
                      value={pref.style}
                      onChange={(e) =>
                        updateSettings((prev) => ({
                          ...prev,
                          widgets: {
                            ...prev.widgets,
                            cardPrefs: {
                              ...prev.widgets.cardPrefs,
                              [item.type]: { ...pref, style: e.target.value },
                            },
                          },
                        }))
                      }
                      className="rounded-md border border-outline bg-surface-container-low px-2 py-1 font-label text-label-sm text-on-surface"
                    >
                      {item.styles.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-1">
                      {item.sizes.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() =>
                            updateSettings((prev) => ({
                              ...prev,
                              widgets: {
                                ...prev.widgets,
                                cardPrefs: {
                                  ...prev.widgets.cardPrefs,
                                  [item.type]: { ...pref, size: s },
                                },
                              },
                            }))
                          }
                          className={`rounded border px-1.5 py-0.5 font-mono text-[11px] transition-colors ${
                            pref.size === s
                              ? 'border-secondary bg-secondary/20 text-secondary'
                              : 'border-outline bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="font-body text-body-sm text-on-surface-variant">
                    {item.desc}
                  </p>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant">
                    <button
                      type="button"
                      onClick={() => addWidgetToDesktop(item.type)}
                      className="twh-btn twh-btn-primary flex-1"
                    >
                      <span className="material-symbols-outlined text-base">
                        add_to_queue
                      </span>
                      <span>Add to Desktop</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openCustomizer(null, item.type)}
                      className="twh-btn twh-btn-secondary"
                    >
                      Customize
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* TAB 2: LAYOUT PRESETS */}
      {w.tab === 'presets' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {Object.keys(DESKTOP_LAYOUT_META).map((name) => {
            const meta = DESKTOP_LAYOUT_META[name];
            const items = w.savedLayouts[name] ?? [];
            const isAct = w.activeLayoutName === name;
            return (
              <div
                key={name}
                className={`rounded-xl border ${
                  isAct ? 'border-primary ring-1 ring-primary/40' : 'border-outline-variant'
                } bg-surface-container p-4 flex flex-col justify-between gap-3.5`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-headline text-title-lg text-on-surface">
                        {name}
                      </h3>
                      <span className="rounded bg-primary/20 px-2 py-0.5 font-mono text-[11px] text-secondary">
                        {meta.tag}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                      {meta.desc}
                    </p>
                  </div>
                  {isAct && (
                    <span className="rounded-full bg-success/15 border border-success/40 px-2 py-0.5 font-mono text-[11px] text-success shrink-0">
                      Active
                    </span>
                  )}
                </div>

                <div
                  className="relative h-44 w-full overflow-hidden rounded-lg border border-outline bg-surface"
                  style={{
                    backgroundImage:
                      'linear-gradient(135deg, #1b1038 0%, #0d1b3e 50%, #0c3b5e 100%)',
                  }}
                >
                  {items.map((inst) => (
                    <div
                      key={inst.id}
                      style={{
                        left: `${Math.round(inst.x * 0.38)}px`,
                        top: `${Math.round(inst.y * 0.36)}px`,
                        transform: 'scale(0.38)',
                        transformOrigin: 'top left',
                      }}
                      className="absolute pointer-events-none"
                    >
                      <WidgetVisualPreview
                        type={inst.type}
                        opts={inst}
                        settings={settings}
                        onNavigateIntegrations={onNavigateIntegrations}
                      />
                    </div>
                  ))}
                  <div className="absolute bottom-0 inset-x-0 h-5 bg-surface/90 border-t border-outline-variant px-2 flex items-center justify-between">
                    <span className="font-mono text-[10px] text-on-surface-variant">
                      Win11 Desktop
                    </span>
                    <span className="font-mono text-[10px] text-on-surface-variant">
                      {items.length} widgets
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-outline-variant">
                  <button
                    type="button"
                    onClick={() => {
                      updateSettings((prev) => ({
                        ...prev,
                        widgets: {
                          ...prev.widgets,
                          activeLayoutName: name,
                          tab: 'desktop',
                        },
                      }));
                      onPushToast(`Loaded "${name}" in Desktop Preview`);
                    }}
                    className="twh-btn twh-btn-secondary flex-1"
                  >
                    Preview Layout
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateSettings((prev) => ({
                        ...prev,
                        widgets: { ...prev.widgets, activeLayoutName: name },
                      }));
                      onPushToast(`Applied "${name}" desktop layout`);
                    }}
                    className="twh-btn twh-btn-primary flex-1"
                  >
                    {isAct ? 'Applied' : 'Apply Layout'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: MY DESKTOP */}
      {w.tab === 'desktop' && (
        <>
          <div className="rounded-xl border border-outline-variant bg-surface-container p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Active Desktop Layout"
                value={w.activeLayoutName}
                onChange={(e) =>
                  updateSettings((prev) => ({
                    ...prev,
                    widgets: { ...prev.widgets, activeLayoutName: e.target.value },
                  }))
                }
                className="rounded-lg border border-outline bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface"
              >
                {Object.keys(w.savedLayouts).map((ln) => (
                  <option key={ln} value={ln}>
                    {ln} ({w.savedLayouts[ln]?.length ?? 0} widgets)
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  updateSettings((prev) => ({
                    ...prev,
                    widgets: { ...prev.widgets, tab: 'gallery' },
                  }))
                }
                className="twh-btn twh-btn-secondary"
              >
                <span className="material-symbols-outlined text-base text-secondary">add</span>
                <span>Add Widget</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextLock = !wg.lockPositions;
                  updateSettings((prev) => ({
                    ...prev,
                    widgets: {
                      ...prev.widgets,
                      global: { ...prev.widgets.global, lockPositions: nextLock },
                    },
                  }));
                  onPushToast(nextLock ? 'Widget positions locked' : 'Widget positions unlocked');
                }}
                className={`twh-btn ${wg.lockPositions ? 'twh-btn-primary' : 'twh-btn-secondary'}`}
              >
                <span className="material-symbols-outlined text-base">
                  {wg.lockPositions ? 'lock' : 'lock_open'}
                </span>
                <span>{wg.lockPositions ? 'Positions Locked' : 'Lock Positions'}</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  updateSettings((prev) => ({
                    ...prev,
                    widgets: {
                      ...prev.widgets,
                      savedLayouts: {
                        ...prev.widgets.savedLayouts,
                        [prev.widgets.activeLayoutName]:
                          DEFAULT_WIDGET_LAYOUTS[prev.widgets.activeLayoutName] ?? [],
                      },
                    },
                  }));
                  onPushToast('Default widget positions restored');
                }}
                className="twh-btn twh-btn-secondary"
              >
                Restore Default Positions
              </button>
              <button
                type="button"
                onClick={() => onConfirmResetLayout(w.activeLayoutName)}
                className="twh-btn twh-btn-danger"
              >
                Reset Layout
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-outline bg-surface p-2 shadow-2xl">
            <div
              ref={stageRef}
              className="relative h-[520px] w-full overflow-hidden rounded-lg border border-outline-variant desktop-canvas-grid"
              style={{
                backgroundImage:
                  'linear-gradient(135deg, rgba(27,16,56,0.92) 0%, rgba(13,27,62,0.92) 55%, rgba(12,59,94,0.92) 100%)',
              }}
            >
              <div className="absolute top-3 left-3 z-10 rounded-md bg-surface/75 backdrop-blur-sm border border-outline-variant px-2.5 py-1 font-mono text-[11px] text-on-surface-variant">
                Windows 11 Desktop Preview · Drag widgets to reposition · Hover to cycle S/M/L/W or customize
              </div>

              {activeItems.map((inst) => (
                <div
                  key={inst.id}
                  onMouseDown={(e) => startDrag(e, inst)}
                  style={{ left: `${inst.x}px`, top: `${inst.y}px` }}
                  className={`desktop-widget-node group ${
                    draggingId === inst.id ? 'is-dragging' : ''
                  } ${wg.lockPositions || inst.lock ? 'cursor-default' : 'cursor-grab'}`}
                >
                  <div className="relative">
                    <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-3 right-1 z-20 flex items-center gap-1 rounded-md border border-outline bg-surface-container px-1.5 py-0.5 shadow-lg">
                      <button
                        type="button"
                        title="Cycle size"
                        onClick={() => {
                          const order: WidgetSize[] = ['S', 'M', 'L', 'W'];
                          const nextSize = order[(order.indexOf(inst.size) + 1) % order.length];
                          updateSettings((prev) => ({
                            ...prev,
                            widgets: {
                              ...prev.widgets,
                              savedLayouts: {
                                ...prev.widgets.savedLayouts,
                                [prev.widgets.activeLayoutName]: activeItems.map((x) =>
                                  x.id === inst.id ? { ...x, size: nextSize } : x
                                ),
                              },
                            },
                          }));
                        }}
                        className="font-mono text-[11px] text-secondary hover:text-on-surface px-1"
                      >
                        {inst.size}
                      </button>
                      <button
                        type="button"
                        title="Customize widget"
                        onClick={() => openCustomizer(inst, null)}
                        className="text-on-surface-variant hover:text-on-surface"
                      >
                        <span className="material-symbols-outlined text-sm">tune</span>
                      </button>
                      <button
                        type="button"
                        title="Remove widget"
                        onClick={() => {
                          updateSettings((prev) => ({
                            ...prev,
                            widgets: {
                              ...prev.widgets,
                              savedLayouts: {
                                ...prev.widgets.savedLayouts,
                                [prev.widgets.activeLayoutName]: activeItems.filter(
                                  (x) => x.id !== inst.id
                                ),
                              },
                            },
                          }));
                          onPushToast('Widget removed from desktop');
                        }}
                        className="text-error hover:opacity-80"
                      >
                        <span className="material-symbols-outlined text-sm">close</span>
                      </button>
                    </div>
                    <WidgetVisualPreview
                      type={inst.type}
                      opts={inst}
                      settings={settings}
                      onNavigateIntegrations={onNavigateIntegrations}
                    />
                  </div>
                </div>
              ))}

              <div className="absolute bottom-0 inset-x-0 h-11 bg-surface/90 backdrop-blur-md border-t border-outline-variant px-4 flex items-center justify-between z-20">
                <span className="font-mono text-[11px] text-on-surface-variant">
                  Windows 11 Taskbar
                </span>
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded bg-primary/25 text-secondary">
                    <span className="material-symbols-outlined text-base">window</span>
                  </span>
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded bg-surface-container-high text-on-surface">
                    <span className="material-symbols-outlined text-base">search</span>
                  </span>
                </div>
                <span className="font-mono text-[11px] text-on-surface tabular-nums">
                  {new Date().toLocaleDateString()}
                </span>
              </div>
            </div>
          </div>
        </>
      )}

      {/* TAB 4: APPEARANCE & BEHAVIOUR */}
      {w.tab === 'behaviour' && (
        <>
          <SettingGroup
            title="Global Widget Appearance"
            subtitle="Set default transparency, glass style, colours, radius, and shadow across all Windows desktop widgets."
          >
            <SettingRow
              title="Widget Transparency"
              description={`Background opacity (${wg.transparency}%).`}
            >
              <SliderControl
                label="Widget transparency"
                min={25}
                max={100}
                unit="%"
                value={wg.transparency}
                onChange={(v) =>
                  updateSettings((prev) => ({
                    ...prev,
                    widgets: {
                      ...prev.widgets,
                      global: { ...prev.widgets.global, transparency: v },
                    },
                  }))
                }
              />
            </SettingRow>
            <SettingRow
              title="Background Style"
              description="Surface rendering behind desktop widgets."
            >
              <CustomDropdown
                value={wg.backgroundStyle}
                options={[
                  { value: 'Frosted Glass', label: 'Frosted Glass' },
                  { value: 'Solid Dark Navy', label: 'Solid Dark Navy' },
                  { value: 'Translucent Midnight', label: 'Translucent Midnight' },
                ]}
                onChange={(v) =>
                  updateSettings((prev) => ({
                    ...prev,
                    widgets: {
                      ...prev.widgets,
                      global: { ...prev.widgets.global, backgroundStyle: v },
                    },
                  }))
                }
              />
            </SettingRow>
            <SettingRow
              title="Accent Colour"
              description="Primary highlight colour for widget borders and progress."
            >
              <input
                type="color"
                aria-label="Global widget accent colour"
                value={wg.accentColor}
                onChange={(e) =>
                  updateSettings((prev) => ({
                    ...prev,
                    widgets: {
                      ...prev.widgets,
                      global: { ...prev.widgets.global, accentColor: e.target.value },
                    },
                  }))
                }
                className="h-8 w-12 rounded border border-outline bg-surface-container-low p-0.5 cursor-pointer"
              />
            </SettingRow>
            <SettingRow
              title="Border Radius"
              description={`Corner roundness (${wg.borderRadius}px).`}
            >
              <SliderControl
                label="Widget border radius"
                min={4}
                max={26}
                step={2}
                unit="px"
                value={wg.borderRadius}
                onChange={(v) =>
                  updateSettings((prev) => ({
                    ...prev,
                    widgets: {
                      ...prev.widgets,
                      global: { ...prev.widgets.global, borderRadius: v },
                    },
                  }))
                }
              />
            </SettingRow>
            <SettingRow
              title="Shadow Intensity"
              description="Drop shadow and glow depth over wallpaper."
            >
              <CustomDropdown
                value={wg.shadowIntensity}
                options={[
                  { value: 'None', label: 'None' },
                  { value: 'Subtle Glow', label: 'Subtle Glow' },
                  { value: 'Deep Glow', label: 'Deep Glow' },
                ]}
                onChange={(v) =>
                  updateSettings((prev) => ({
                    ...prev,
                    widgets: {
                      ...prev.widgets,
                      global: { ...prev.widgets.global, shadowIntensity: v },
                    },
                  }))
                }
              />
            </SettingRow>
            <SettingRow
              title="Default Widget Size"
              description="Initial size when adding new widgets to desktop."
            >
              <CustomDropdown
                value={wg.defaultSize}
                options={[
                  { value: 'S', label: 'S — Compact' },
                  { value: 'M', label: 'M — Standard' },
                  { value: 'L', label: 'L — Expanded' },
                  { value: 'W', label: 'W — Wide Split' },
                ]}
                onChange={(v) =>
                  updateSettings((prev) => ({
                    ...prev,
                    widgets: {
                      ...prev.widgets,
                      global: { ...prev.widgets.global, defaultSize: v },
                    },
                  }))
                }
              />
            </SettingRow>
          </SettingGroup>

          <SettingGroup
            title="Windows Host Behaviour"
            subtitle="Operating-system integration for the native Windows 11 Widget Host."
          >
            <SettingRow
              title="Always on Top"
              description="Keep desktop widgets floating above open application windows."
            >
              <ToggleSwitch
                checked={wg.alwaysOnTop}
                label="Always on top"
                onChange={(v) =>
                  updateSettings((prev) => ({
                    ...prev,
                    widgets: {
                      ...prev.widgets,
                      global: { ...prev.widgets.global, alwaysOnTop: v },
                    },
                  }))
                }
              />
            </SettingRow>
            <SettingRow
              title="Lock Position"
              description="Prevent accidental dragging of widgets on the desktop."
            >
              <ToggleSwitch
                checked={wg.lockPositions}
                label="Lock widget position"
                onChange={(v) =>
                  updateSettings((prev) => ({
                    ...prev,
                    widgets: {
                      ...prev.widgets,
                      global: { ...prev.widgets.global, lockPositions: v },
                    },
                  }))
                }
              />
            </SettingRow>
            <SettingRow
              title="Start Widget Host with Windows"
              description="Run the lightweight widget overlay process at Windows sign-in."
            >
              <ToggleSwitch
                checked={wg.startWithWindows}
                label="Start widget host with Windows"
                onChange={(v) =>
                  updateSettings((prev) => ({
                    ...prev,
                    widgets: {
                      ...prev.widgets,
                      global: { ...prev.widgets.global, startWithWindows: v },
                    },
                  }))
                }
              />
            </SettingRow>
            <SettingRow
              title="Show Widgets on All Virtual Desktops"
              description="Pin widgets across every Windows 11 virtual desktop."
            >
              <ToggleSwitch
                checked={wg.allDesktops}
                label="All virtual desktops"
                onChange={(v) =>
                  updateSettings((prev) => ({
                    ...prev,
                    widgets: {
                      ...prev.widgets,
                      global: { ...prev.widgets.global, allDesktops: v },
                    },
                  }))
                }
              />
            </SettingRow>
            <SettingRow
              title="Hide Widgets in Fullscreen Applications"
              description="Automatically pause and hide overlays during games or fullscreen video."
            >
              <ToggleSwitch
                checked={wg.hideInFullscreen}
                label="Hide in fullscreen"
                onChange={(v) =>
                  updateSettings((prev) => ({
                    ...prev,
                    widgets: {
                      ...prev.widgets,
                      global: { ...prev.widgets.global, hideInFullscreen: v },
                    },
                  }))
                }
              />
            </SettingRow>
          </SettingGroup>
        </>
      )}

      {/* INDIVIDUAL WIDGET CUSTOMIZER MODAL (Portaled to document.body) */}
      {editingInstance &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setEditingInstance(null);
                setEditingNewType(null);
              }
            }}
            className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          >
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-xl border border-outline bg-surface-container p-6 shadow-2xl flex flex-col gap-5">
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <div>
                <h3 className="font-headline text-headline-md text-on-surface">
                  {editingNewType ? 'Add & Customize: ' : 'Customize: '}
                  {WIDGET_CATALOG.find((c) => c.type === editingInstance.type)?.name ??
                    editingInstance.type}
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Fine-tune visual preset, size, typography, colours, and Windows host behaviour.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close customizer"
                onClick={() => {
                  setEditingInstance(null);
                  setEditingNewType(null);
                }}
                className="twh-btn-icon"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-on-surface-variant">
                    Visual Style Preset
                  </label>
                  <select
                    value={editingInstance.style}
                    onChange={(e) =>
                      setEditingInstance({ ...editingInstance, style: e.target.value })
                    }
                    className="rounded-lg border border-outline bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface"
                  >
                    {Object.keys(STYLE_PRESETS).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-on-surface-variant">
                    Widget Size
                  </label>
                  <select
                    value={editingInstance.size}
                    onChange={(e) =>
                      setEditingInstance({
                        ...editingInstance,
                        size: e.target.value as WidgetSize,
                      })
                    }
                    className="rounded-lg border border-outline bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface"
                  >
                    <option value="S">S — Compact</option>
                    <option value="M">M — Standard</option>
                    <option value="L">L — Expanded</option>
                    <option value="W">W — Wide Split</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-on-surface-variant">
                    Background Colour
                  </label>
                  <div className="flex items-center gap-2 rounded-lg border border-outline bg-surface-container-low px-2.5 py-1.5">
                    <input
                      type="color"
                      value={editingInstance.bgColor}
                      onChange={(e) =>
                        setEditingInstance({ ...editingInstance, bgColor: e.target.value })
                      }
                      className="h-6 w-8 rounded border-0 bg-transparent p-0 cursor-pointer"
                    />
                    <span className="font-mono text-xs text-on-surface-variant">
                      {editingInstance.bgColor}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-on-surface-variant">
                    Accent Colour
                  </label>
                  <select
                    value={editingInstance.accent}
                    onChange={(e) =>
                      setEditingInstance({ ...editingInstance, accent: e.target.value })
                    }
                    className="rounded-lg border border-outline bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface"
                  >
                    <option value="#7545F5">TWH Purple</option>
                    <option value="#3B82F6">Electric Blue</option>
                    <option value="#36C5F0">Cyan Glow</option>
                    <option value="#34D399">Emerald</option>
                    <option value="#F59E0B">Amber Gold</option>
                    <option value="#F43F5E">Neon Rose</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Transparency
                    </label>
                    <span className="font-mono text-xs text-secondary">
                      {editingInstance.opacity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={25}
                    max={100}
                    value={editingInstance.opacity}
                    onChange={(e) =>
                      setEditingInstance({
                        ...editingInstance,
                        opacity: Number(e.target.value),
                      })
                    }
                    className="twh-slider w-full"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Border Radius
                    </label>
                    <span className="font-mono text-xs text-secondary">
                      {editingInstance.radius}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={26}
                    step={2}
                    value={editingInstance.radius}
                    onChange={(e) =>
                      setEditingInstance({
                        ...editingInstance,
                        radius: Number(e.target.value),
                      })
                    }
                    className="twh-slider w-full"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-on-surface-variant">
                    Shadow Intensity
                  </label>
                  <select
                    value={editingInstance.shadow}
                    onChange={(e) =>
                      setEditingInstance({ ...editingInstance, shadow: e.target.value })
                    }
                    className="rounded-lg border border-outline bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface"
                  >
                    <option value="None">None</option>
                    <option value="Subtle Glow">Subtle Glow</option>
                    <option value="Deep Glow">Deep Glow</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-on-surface-variant">
                    Font Style
                  </label>
                  <select
                    value={editingInstance.font}
                    onChange={(e) =>
                      setEditingInstance({
                        ...editingInstance,
                        font: e.target.value as 'sans' | 'display' | 'mono',
                      })
                    }
                    className="rounded-lg border border-outline bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface"
                  >
                    <option value="sans">Default Sans</option>
                    <option value="display">Display Geometric</option>
                    <option value="mono">Monospace HUD</option>
                  </select>
                </div>

                <label className="flex items-center justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 cursor-pointer">
                  <span className="font-body text-body-sm text-on-surface">
                    Always on Top
                  </span>
                  <input
                    type="checkbox"
                    checked={editingInstance.onTop}
                    onChange={(e) =>
                      setEditingInstance({ ...editingInstance, onTop: e.target.checked })
                    }
                    className="twh-chk"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 cursor-pointer">
                  <span className="font-body text-body-sm text-on-surface">
                    Lock Position
                  </span>
                  <input
                    type="checkbox"
                    checked={editingInstance.lock}
                    onChange={(e) =>
                      setEditingInstance({ ...editingInstance, lock: e.target.checked })
                    }
                    className="twh-chk"
                  />
                </label>

                <label className="sm:col-span-2 flex items-center justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 cursor-pointer">
                  <span className="font-body text-body-sm text-on-surface">
                    Use 24-Hour Clock / Detailed Metrics
                  </span>
                  <input
                    type="checkbox"
                    checked={editingInstance.extra}
                    onChange={(e) =>
                      setEditingInstance({ ...editingInstance, extra: e.target.checked })
                    }
                    className="twh-chk"
                  />
                </label>
              </div>

              <div className="lg:col-span-6 rounded-xl border border-outline bg-surface p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                    Live Desktop Preview
                  </span>
                  <span className="font-mono text-xs text-tertiary">
                    {editingInstance.size} · {editingInstance.style}
                  </span>
                </div>
                <div
                  className="relative min-h-64 flex items-center justify-center rounded-lg border border-outline-variant p-4 overflow-auto"
                  style={{
                    backgroundImage:
                      'linear-gradient(135deg, #1b1038 0%, #0d1b3e 55%, #0c3b5e 100%)',
                  }}
                >
                  <WidgetVisualPreview
                    type={editingInstance.type}
                    opts={editingInstance}
                    settings={settings}
                    onNavigateIntegrations={onNavigateIntegrations}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-outline-variant pt-3">
              <button
                type="button"
                onClick={() => {
                  setEditingInstance(null);
                  setEditingNewType(null);
                }}
                className="twh-btn twh-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (editingNewType) {
                    addWidgetToDesktop(editingNewType, editingInstance);
                  } else {
                    updateSettings((prev) => ({
                      ...prev,
                      widgets: {
                        ...prev.widgets,
                        savedLayouts: {
                          ...prev.widgets.savedLayouts,
                          [prev.widgets.activeLayoutName]: activeItems.map((it) =>
                            it.id === editingInstance.id ? editingInstance : it
                          ),
                        },
                      },
                    }));
                    onPushToast('Widget customization saved');
                  }
                  setEditingInstance(null);
                  setEditingNewType(null);
                }}
                className="twh-btn twh-btn-primary"
              >
                Apply &amp; Save Widget
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
