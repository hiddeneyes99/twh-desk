import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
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

export interface QuickNoteItem {
  id: string;
  title: string;
  content: string;
  isPinned?: boolean;
  isFavorite?: boolean;
  updatedAt?: string;
}

interface QuickNotesWidgetProps {
  notes: QuickNoteItem[];
  onSaveNote?: (title: string, content: string) => Promise<void> | void;
  composeTrigger?: number;
  initialStyle?: string;
  accent?: string;
  compact?: boolean;
  font?: WatchFont;
  showRuledLines?: boolean;
  showTitleInput?: boolean;
  showQuickAddShortcut?: boolean;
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

function stripMarkdownPreview(raw: string): string {
  return raw
    .replace(/^#+\s*/gm, '')
    .replace(/[*_`~>-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function QuickNotesWidget({
  notes,
  onSaveNote,
  composeTrigger = 0,
  initialStyle,
  accent = '#F59E0B',
  compact = false,
  font = 'sans',
  showRuledLines = false,
  showTitleInput = true,
  showQuickAddShortcut = true,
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
  const [composing, setComposing] = useState(false);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [saved, setSaved] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [boxH, setBoxH] = useState(compact ? 165 : 210);

  useEffect(() => {
    setFace(normalizeNotesStyle(initialStyle));
  }, [initialStyle]);

  useEffect(() => {
    if (composeTrigger > 0) {
      setSelectedNoteId(null);
      setComposing(true);
      window.setTimeout(() => textareaRef.current?.focus(), 40);
    }
  }, [composeTrigger]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.height > 0) setBoxH(rect.height);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const sortedNotes = useMemo(() => {
    return [...notes].sort((a, b) => {
      if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
        return a.isPinned ? -1 : 1;
      }
      if (Boolean(a.isFavorite) !== Boolean(b.isFavorite)) {
        return a.isFavorite ? -1 : 1;
      }
      return (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '');
    });
  }, [notes]);

  const selectedNote = useMemo(
    () => sortedNotes.find((n) => n.id === selectedNoteId) ?? null,
    [sortedNotes, selectedNoteId]
  );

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
          : 'repeating-linear-gradient(to bottom, transparent 0px, transparent 21px, rgba(255,255,255,0.08) 21px, rgba(255,255,255,0.08) 22px)',
      }
    : {};

  const handleSave = async () => {
    const body = content.trim();
    if (!body) return;
    const noteTitle =
      title.trim() || `Desktop Note (${new Date().toLocaleTimeString()})`;
    await onSaveNote?.(noteTitle, body);
    setTitle('');
    setContent('');
    setComposing(false);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  const maxVisibleNotes = boxH < 170 ? 2 : boxH < 225 ? 3 : 4;
  const visibleNotes = sortedNotes.slice(0, maxVisibleNotes);

  return (
    <div
      ref={containerRef}
      style={{ ...surfaceStyle, fontFamily: activeFont }}
      className={`relative flex flex-col justify-between w-full h-full min-w-0 overflow-hidden select-none ${
        isLightSticky ? 'text-slate-900' : 'text-slate-100'
      }`}
    >
      {/* Top Note Header Strip */}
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
          {(selectedNote || composing) && (
            <button
              type="button"
              onClick={() => {
                setSelectedNoteId(null);
                setComposing(false);
              }}
              className="px-1.5 py-0.5 rounded bg-white/12 hover:bg-white/20 text-[10px] font-semibold shrink-0"
            >
              ‹ Back
            </button>
          )}
          <span
            className="h-2 w-2 rounded-full shrink-0"
            style={{ backgroundColor: effectiveAccent }}
          />
          <span className="text-[11px] font-bold truncate">
            {composing
              ? 'New Quick Note'
              : selectedNote
              ? selectedNote.title
              : face === 'sticky'
              ? `Saved Notes (${notes.length})`
              : face === 'notepad'
              ? `Notepad (${notes.length})`
              : face === 'memo'
              ? `Glass Memos (${notes.length})`
              : `Notes (${notes.length})`}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {saved && (
            <span className="text-[9px] font-semibold text-emerald-400">
              Saved ✓
            </span>
          )}
          {!composing && !selectedNote && (
            <span className="text-[9px] font-mono opacity-55 hidden sm:inline">
              Ctrl+Q
            </span>
          )}
          {showQuickAddShortcut && onSaveNote && !composing && (
            <button
              type="button"
              title="Quick Note Shortcut"
              onClick={() => {
                setSelectedNoteId(null);
                setComposing(true);
              }}
              className="h-5 w-5 rounded-full flex items-center justify-center text-xs font-bold text-white shadow-sm transition-transform hover:scale-105"
              style={{ backgroundColor: effectiveAccent }}
            >
              +
            </button>
          )}
        </div>
      </div>

      {/* MODE A: QUICK-NOTE COMPOSER SHORTCUT */}
      {composing ? (
        <div className="flex-1 flex flex-col min-h-0 px-3 py-1.5 gap-1">
          {showTitleInput && (
            <input
              type="text"
              autoFocus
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
            ref={textareaRef}
            autoFocus={!showTitleInput}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleSave();
              }
            }}
            placeholder="Write a quick note... (Ctrl+Enter to save)"
            style={ruledBg}
            className={`flex-1 w-full bg-transparent text-xs resize-none outline-none leading-[22px] ${
              isLightSticky
                ? 'text-slate-800 placeholder:text-slate-500/80'
                : 'text-white/95 placeholder:text-slate-300/60'
            }`}
          />
          <div className="flex items-center justify-end gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setComposing(false)}
              className="px-2 py-0.5 rounded-full bg-white/10 text-[10px]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold text-white"
              style={{ backgroundColor: effectiveAccent }}
            >
              Save
            </button>
          </div>
        </div>
      ) : selectedNote ? (
        /* MODE B: READ SAVED NOTE FULL VIEW */
        <div
          style={ruledBg}
          className="flex-1 px-3 py-2 overflow-y-auto text-xs leading-[22px] whitespace-pre-wrap"
        >
          {selectedNote.content || 'Empty note.'}
        </div>
      ) : (
        /* MODE C: SAVED NOTES LIST (Clean, modern cards without background lines) */
        <div className="flex-1 flex flex-col justify-start gap-1.5 px-3 py-2 min-h-0 overflow-hidden">
          {visibleNotes.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => setSelectedNoteId(n.id)}
              className={`w-full text-left rounded-xl px-2.5 py-2 transition-all border ${
                isLightSticky
                  ? 'bg-amber-200/45 hover:bg-amber-200/75 border-amber-700/15'
                  : face === 'bullets'
                  ? 'bg-white/4 hover:bg-white/10 border-transparent rounded-lg px-2'
                  : 'bg-white/7 hover:bg-white/14 border-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  {face === 'bullets' && (
                    <span
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: effectiveAccent }}
                    />
                  )}
                  <span className="text-xs font-bold truncate">
                    {n.title || 'Untitled Note'}
                  </span>
                </div>
                {(n.isPinned || n.isFavorite) && (
                  <span className="text-[10px] shrink-0 text-amber-400">
                    {n.isPinned ? '📌' : '★'}
                  </span>
                )}
              </div>
              <div
                className={`text-[10px] truncate mt-0.5 ${
                  isLightSticky ? 'text-slate-700' : 'text-slate-300/85'
                }`}
              >
                {stripMarkdownPreview(n.content) || 'No content'}
              </div>
            </button>
          ))}
          {visibleNotes.length === 0 && (
            <div className="flex-1 flex flex-col items-center justify-center gap-1 text-center opacity-80">
              <span className="text-xs">No saved notes yet</span>
              {showQuickAddShortcut && onSaveNote && (
                <button
                  type="button"
                  onClick={() => setComposing(true)}
                  className="px-2.5 py-1 rounded-full text-[10px] font-semibold text-white"
                  style={{ backgroundColor: effectiveAccent }}
                >
                  + Create First Note
                </button>
              )}
            </div>
          )}
        </div>
      )}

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
