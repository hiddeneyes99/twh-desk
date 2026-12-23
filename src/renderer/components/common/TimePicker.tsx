import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface TimePickerProps {
  value: string; // HH:mm (24h)
  onChange: (nextTime: string) => void;
  ariaLabel?: string;
  fullWidth?: boolean;
}

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES_STEP = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

function parseTime24(val: string): { hour24: number; minute: number } {
  const m = /^(\d{1,2}):(\d{2})$/.exec(val.trim());
  if (!m) return { hour24: 9, minute: 0 };
  const h = Math.min(23, Math.max(0, Number(m[1])));
  const min = Math.min(59, Math.max(0, Number(m[2])));
  return { hour24: h, minute: min };
}

function formatTime12(val: string): string {
  const { hour24, minute } = parseTime24(val);
  const ampm = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = hour24 % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${ampm}`;
}

export function TimePicker({
  value,
  onChange,
  ariaLabel,
  fullWidth = true,
}: TimePickerProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState({ left: 0, top: 0 });

  const { hour24, minute } = useMemo(() => parseTime24(value), [value]);
  const isPm = hour24 >= 12;
  const hour12 = hour24 % 12 || 12;

  useEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setCoords({
      left: Math.min(rect.left, window.innerWidth - 280),
      top: Math.min(rect.bottom + 6, window.innerHeight - 280),
    });

    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const emit = (nextH12: number, nextMin: number, nextPm: boolean) => {
    let h24 = nextH12 % 12;
    if (nextPm) h24 += 12;
    onChange(`${String(h24).padStart(2, '0')}:${String(nextMin).padStart(2, '0')}`);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
        className={`h-10 ${
          fullWidth ? 'w-full' : 'w-auto'
        } rounded-lg border border-outline-variant bg-surface-container-low px-3 font-mono text-mono-sm text-on-surface hover:border-primary/60 focus:border-primary focus:outline-none flex items-center justify-between gap-2 transition-colors`}
      >
        <span>{formatTime12(value)}</span>
        <span className="material-symbols-outlined text-base text-secondary">
          schedule
        </span>
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            className="animate-modal-enter fixed z-[95] w-68 rounded-xl border border-outline bg-surface-container p-3 shadow-2xl flex flex-col gap-3"
            style={{ left: `${coords.left}px`, top: `${coords.top}px` }}
          >
            <div className="flex items-center justify-between border-b border-outline-variant pb-2">
              <span className="font-mono text-mono-sm font-semibold text-secondary">
                {formatTime12(value)}
              </span>
              <div className="inline-flex rounded-md border border-outline-variant bg-surface-container-low p-0.5 gap-0.5">
                {(['AM', 'PM'] as const).map((ap) => {
                  const active = (ap === 'PM') === isPm;
                  return (
                    <button
                      key={ap}
                      type="button"
                      onClick={() => emit(hour12, minute, ap === 'PM')}
                      className={`rounded px-2 py-0.5 font-mono text-xs transition-colors ${
                        active
                          ? 'bg-primary text-on-primary'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {ap}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <div className="font-label text-[10px] uppercase tracking-wider text-on-surface-variant mb-1">
                  Hour
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {HOURS_12.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => emit(h, minute, isPm)}
                      className={`rounded py-1 font-mono text-xs transition-colors ${
                        hour12 === h
                          ? 'bg-primary text-on-primary font-semibold'
                          : 'bg-surface-container-low text-on-surface hover:bg-surface-container-high'
                      }`}
                    >
                      {String(h).padStart(2, '0')}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="font-label text-[10px] uppercase tracking-wider text-on-surface-variant mb-1">
                  Minute
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {MINUTES_STEP.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => emit(hour12, m, isPm)}
                      className={`rounded py-1 font-mono text-xs transition-colors ${
                        minute === m
                          ? 'bg-secondary text-surface font-semibold'
                          : 'bg-surface-container-low text-on-surface hover:bg-surface-container-high'
                      }`}
                    >
                      {String(m).padStart(2, '0')}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-outline-variant pt-2">
              <span className="font-label text-[10px] uppercase tracking-wider text-on-surface-variant">
                Exact Minute
              </span>
              <input
                type="time"
                value={`${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`}
                onChange={(e) => {
                  if (/^\d{2}:\d{2}$/.test(e.target.value)) {
                    onChange(e.target.value);
                  }
                }}
                aria-label="Exact time input"
                className="h-8 rounded-md border border-outline-variant bg-surface-container-low px-2 font-mono text-xs text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
