import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { WatchFont } from './Clock3DWidget';

export type NotesFaceId = 'sticky' | 'notepad' | 'memo' | 'bullets';

export const NOTES_FACES: { id: NotesFaceId; label: string }[] = [
  { id: 'sticky', label: 'Sticky Pad' },
  { id: 'notepad', label: 'Apple Notepad' },
  { id: 'memo', label: 'Glass Memo' },
  { id: 'bullets', label: 'Bullet Scratchpad' },
];

export function normalizeNotesStyle(style?: string): NotesFaceId {
  const s = (style ?? '').toLowerCase();
  if (s.includes('notepad') || s.includes('apple') || s.includes('minimal')) {
    return 'notepad';
  }
  if (s.includes('memo') || s.includes('frosted')) return 'memo';
  if (s.includes('bullet') || s.includes('aurora') || s.includes('mono')) {
    return 'bullets';
  }
  return 'sticky';
}

interface QuickNotesWidgetProps {
  onSaveNote?: (title: string, content: string) => Promise<void> | void;
  initialStyle?: string;
  accent?: string;
  compact?: boolean;
  font?: WatchFont;
  showRuledLines?: boolean;
  showTitleInput?: boolean;
  showWordCount?: boolean;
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

export function QuickNotesWidget({
  onSaveNote,
  initialStyle,
  accent = '#F59E0B',
  compact = false,
  font = 'sans',
  showRuledLines = true,
  showTitleInput = true,
  showWordCount = true,
  dialMode = 'glass',
  dialColor1,
  dialColor2,
  useGradient = false,
  opacity = 90,
  radius = 18,
}: QuickNotesWidgetProps) {
  const [face, setFace] = useState<NotesFaceId>(() =>
    normalizeNotesStyle(initialStyle)
  );
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [saved, setSaved] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setFace(normalizeNotesStyle(initialStyle));
  }, [initialStyle]);

  const activeFont = FONT_STACK[font] ?? FONT_STACK.sans;
  const c1 = dialColor1 || '#FFFFFF';
  const c2 = useGradient ? dialColor2 || '#38BDF8' : c1;
  const isNeutralClear =
    dialMode === 'glass' &&
    (!dialColor1 || dialColor1.toLowerCase() === '#ffffff') &&
    !useGradient;
  const effectiveAccent =
    dialColor1 && dialColor1.toLowerCase() !== '#ffffff'
      ? dialColor1
      : face === 'sticky' || face === 'notepad'
      ? '#F59E0B'
      : accent;

  const isLightSticky =
    (face === 'sticky' || face === 'notepad') &&
    dialMode === 'solid' &&
    isNeutralClear;

  const alpha = Math.max(0.28, Math.min(0.96, opacity / 100));
  const surfaceStyle: CSSProperties =
    dialMode === 'solid'
      ? {
          background: useGradient
            ? `linear-gradient(145deg, ${c1}, ${c2})`
            : isLightSticky
            ? face === 'sticky'
              ? '#FEF3C7'
              : '#FFFDF7'
            : c1.toLowerCase() === '#ffffff'
            ? `rgba(15, 23, 42, ${Math.max(0.84, alpha)})`
            : c1,
          border: isLightSticky
            ? '1px solid rgba(217, 119, 6, 0.25)'
            : '1px solid rgba(255,255,255,0.22)',
          borderRadius: `${radius}px`,
          boxShadow: '0 8px 24px rgba(0,0,0,0.36)',
        }
      : {
          background: isNeutralClear
            ? face === 'sticky'
              ? 'linear-gradient(155deg, rgba(254,243,199,0.22) 0%, rgba(15,23,42,0.34) 100%)'
              : 'linear-gradient(145deg, rgba(255,255,255,0.14) 0%, rgba(15,23,42,0.34) 100%)'
            : `linear-gradient(145deg, ${c1}36 0%, ${c2}22 100%)`,
          border: isNeutralClear
            ? '1px solid rgba(255,255,255,0.28)'
            : `1px solid ${c1}75`,
          borderRadius: `${radius}px`,
          backdropFilter: 'blur(10px) saturate(160%)',
          WebkitBackdropFilter: 'blur(10px) saturate(160%)',
          boxShadow:
            'inset 0 1px 2px rgba(255,255,255,0.35), 0 8px 22px rgba(0,0,0,0.28)',
        };

  const ruledBg: CSSProperties = showRuledLines
    ? {
        backgroundImage: isLightSticky
          ? 'repeating-linear-gradient(to bottom, transparent 0px, transparent 21px, rgba(180,83,9,0.14) 21px, rgba(180,83,9,0.14) 22px)'
          : 'repeating-linear-gradient(to bottom, transparent 0px, transparent 21px, rgba(255,255,255,0.09) 21px, rgba(255,255,255,0.09) 22px)',
        lineHeight: '22px',
      }
    : { lineHeight: '20px' };

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;

  const handleSave = async () => {
    const body = content.trim();
    if (!body) return;
    const noteTitle =
      title.trim() || `Desktop Note (${new Date().toLocaleTimeString()})`;
    await onSaveNote?.(noteTitle, body);
    setTitle('');
    setContent('');
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  return (
    <div
      ref={containerRef}
      style={{ ...surfaceStyle, fontFamily: activeFont }}
      className={`relative flex flex-col justify-between w-full h-full min-w-0 overflow-hidden select-none ${
        isLightSticky ? 'text-slate-900' : 'text-slate-100'
      }`}
    >
      {/* Top Note Strip / Header */}
      <div
        className={`flex items-center justify-between gap-2 px-3 py-1.5 ${
          face === 'sticky'
            ? isLightSticky
              ? 'bg-amber-300/60 border-b border-amber-500/25'
              : 'bg-amber-400/15 border-b border-white/12'
            : face === 'notepad'
            ? isLightSticky
              ? 'bg-amber-500/15 border-b-2 border-amber-500/50'
              : 'bg-white/8 border-b-2 border-amber-400/60'
            : 'border-b border-white/12'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="h-2 w-2 rounded-full shrink-0"
            style={{ backgroundColor: effectiveAccent }}
          />
          <span className="text-[11px] font-bold truncate">
            {face === 'sticky'
              ? 'Sticky Note'
              : face === 'notepad'
              ? 'Notepad'
              : face === 'memo'
              ? 'Glass Memo'
              : 'Scratchpad'}
          </span>
        </div>
        {face === 'bullets' && (
          <button
            type="button"
            title="Insert bullet"
            onClick={() =>
              setContent((prev) =>
                prev && !prev.endsWith('\n') ? `${prev}\n• ` : `${prev}• `
              )
            }
            className="px-1.5 py-0.5 rounded bg-white/12 hover:bg-white/20 text-[10px] font-mono"
          >
            + •
          </button>
        )}
      </div>

      {/* Note Writing Area */}
      <div className="flex-1 flex flex-col min-h-0 px-3 py-1.5 gap-1">
        {showTitleInput && (
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Note title..."
            className={`w-full bg-transparent text-xs font-bold outline-none border-b pb-0.5 ${
              isLightSticky
                ? 'border-amber-900/15 text-slate-900 placeholder:text-slate-500'
                : 'border-white/12 text-white placeholder:text-slate-300/60'
            }`}
          />
        )}

        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={
            compact ? 'Jot a quick note...' : 'Write a quick note to your TWH Vault...'
          }
          style={ruledBg}
          className={`flex-1 w-full bg-transparent text-xs resize-none outline-none ${
            isLightSticky
              ? 'text-slate-800 placeholder:text-slate-500/80'
              : 'text-white/95 placeholder:text-slate-300/60'
          }`}
        />
      </div>

      {/* Footer Actions */}
      <div
        className={`flex items-center justify-between gap-2 px-3 py-1.5 border-t ${
          isLightSticky ? 'border-amber-900/10' : 'border-white/10'
        }`}
      >
        <span
          className={`text-[10px] font-mono ${
            isLightSticky ? 'text-slate-600' : 'text-slate-300/80'
          }`}
        >
          {showWordCount ? `${wordCount} words` : ''}
        </span>

        <button
          type="button"
          onClick={() => void handleSave()}
          className="px-2.5 py-1 rounded-full text-[10px] font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
          style={{
            backgroundColor: saved ? '#10B981' : effectiveAccent,
          }}
        >
          {saved ? 'Saved ✓' : 'Save to Notes'}
        </button>
      </div>

      {/* Folded Corner Accent on Glass Memo */}
      {face === 'memo' && (
        <div
          className="pointer-events-none absolute top-0 right-0 w-4 h-4"
          style={{
            background:
              'linear-gradient(225deg, transparent 50%, rgba(255,255,255,0.22) 50%)',
          }}
        />
      )}
    </div>
  );
}
