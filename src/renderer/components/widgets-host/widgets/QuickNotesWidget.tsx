import { useCallback, useEffect, useRef, useState } from 'react';
import type { NoteRecord } from '../../../../shared/notes';
import type { WidgetStyleConfig } from '../../../../shared/widgets';

interface QuickNotesWidgetProps {
  widgetId: string;
  settings: Record<string, unknown>;
  styleConfig: WidgetStyleConfig;
  onUpdateSettings: (patch: Record<string, unknown>) => Promise<void>;
}

export function QuickNotesWidget({
  settings,
  styleConfig,
  onUpdateSettings,
}: QuickNotesWidgetProps) {
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(
    typeof settings.noteId === 'string' ? settings.noteId : null
  );
  const [draft, setDraft] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [loading, setLoading] = useState(true);
  const dirtyRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);

  const loadNotes = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) {
      setLoading(false);
      return;
    }
    try {
      const list = await api.listNotes();
      setNotes(list);

      const preferredId =
        typeof settings.noteId === 'string' && list.some((n) => n.id === settings.noteId)
          ? settings.noteId
          : list[0]?.id ?? null;

      setSelectedId((prev) => {
        if (prev && list.some((n) => n.id === prev)) return prev;
        return preferredId;
      });
    } finally {
      setLoading(false);
    }
  }, [settings.noteId]);

  useEffect(() => {
    void loadNotes();
    const unsub = window.twhDesk?.onEntityChanged((ev) => {
      if (ev.domain === 'notes' && !dirtyRef.current) {
        void loadNotes();
      }
    });
    return () => unsub?.();
  }, [loadNotes]);

  const activeNote = notes.find((n) => n.id === selectedId) ?? null;

  useEffect(() => {
    if (!dirtyRef.current) {
      setDraft(activeNote?.contentMarkdown ?? '');
    }
  }, [activeNote?.id, activeNote?.contentMarkdown]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const persistNoteContent = async (noteId: string, markdown: string) => {
    const api = window.twhDesk;
    if (!api) return;
    setSaveState('saving');
    try {
      await api.updateNote(noteId, { contentMarkdown: markdown });
      dirtyRef.current = false;
      setSaveState('saved');
    } catch {
      setSaveState('error');
    }
  };

  const handleDraftChange = (nextText: string) => {
    setDraft(nextText);
    if (!selectedId) return;
    dirtyRef.current = true;
    setSaveState('saving');
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    const targetId = selectedId;
    saveTimerRef.current = window.setTimeout(() => {
      void persistNoteContent(targetId, nextText);
    }, 500);
  };

  const handleSelectNote = (nextId: string) => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    dirtyRef.current = false;
    setSelectedId(nextId);
    const chosen = notes.find((n) => n.id === nextId);
    setDraft(chosen?.contentMarkdown ?? '');
    setSaveState('idle');
    void onUpdateSettings({ noteId: nextId });
  };

  const handleCreateQuickNote = async () => {
    const api = window.twhDesk;
    if (!api) return;
    const stamp = new Date().toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
    });
    const created = await api.createNote({
      title: `Quick Note (${stamp})`,
      contentMarkdown: '',
      isPinned: true,
    });
    dirtyRef.current = false;
    setSelectedId(created.id);
    setDraft('');
    setSaveState('saved');
    await onUpdateSettings({ noteId: created.id });
    await loadNotes();
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center gap-1.5">
        <select
          value={selectedId ?? ''}
          aria-label="Select Quick Note"
          onChange={(e) => handleSelectNote(e.target.value)}
          className="min-w-0 flex-1 rounded border border-white/15 bg-black/35 px-2 py-1 text-[11px] text-inherit focus:outline-none"
        >
          {notes.length === 0 && <option value="">No notes yet</option>}
          {notes.map((note) => (
            <option key={note.id} value={note.id} className="bg-[#0C1224] text-[#F1F3FA]">
              {note.isPinned ? '★ ' : ''}
              {note.title}
            </option>
          ))}
        </select>

        <button
          type="button"
          title="New Quick Note"
          aria-label="New Quick Note"
          onClick={() => void handleCreateQuickNote()}
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-white/15 bg-white/5 hover:bg-white/15"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            add
          </span>
        </button>
      </div>

      {loading ? (
        <div className="flex flex-1 items-center justify-center text-[11px] opacity-60">
          Loading notes...
        </div>
      ) : !activeNote ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
          <span className="text-[11px] opacity-70">Create a scratchpad note to start writing.</span>
          <button
            type="button"
            onClick={() => void handleCreateQuickNote()}
            className="rounded px-2.5 py-1 text-[11px] font-semibold text-white"
            style={{ backgroundColor: styleConfig.accentColor }}
          >
            Create Quick Note
          </button>
        </div>
      ) : (
        <>
          <textarea
            value={draft}
            onChange={(e) => handleDraftChange(e.target.value)}
            placeholder="Jot down quick thoughts or markdown..."
            className="min-h-0 flex-1 w-full resize-none rounded-md border border-white/10 bg-black/25 p-2 font-body text-[12px] leading-relaxed placeholder:opacity-45 focus:outline-none focus:border-white/30"
          />
          <div className="flex items-center justify-between text-[10px] opacity-70">
            <span className="truncate font-mono">
              {activeNote.tags.length > 0 ? `#${activeNote.tags.join(' #')}` : 'Markdown synced'}
            </span>
            <span className="font-mono">
              {saveState === 'saving'
                ? 'Saving...'
                : saveState === 'saved'
                ? 'Saved'
                : saveState === 'error'
                ? 'Save failed'
                : 'Synced'}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
