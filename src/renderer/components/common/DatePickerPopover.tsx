import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

interface DatePickerPopoverProps {
  value: string | null;
  onChange: (isoDate: string | null) => void;
  placeholder?: string;
  ariaLabel?: string;
  fullWidth?: boolean;
  icon?: string;
  className?: string;
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatReadableDate(iso: string | null, placeholder: string): string {
  if (!iso) return placeholder;
  const parsed = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function DatePickerPopover({
  value,
  onChange,
  placeholder = 'Select date',
  ariaLabel,
  fullWidth = false,
  icon = 'calendar_today',
  className = '',
}: DatePickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(() => {
    const base = value ? new Date(`${value.slice(0, 10)}T00:00:00`) : new Date();
    const valid = Number.isNaN(base.getTime()) ? new Date() : base;
    return { year: valid.getFullYear(), month: valid.getMonth() };
  });
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const todayIso = toIsoDate(new Date());

  const updatePos = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const popWidth = 264;
    const popHeight = 310;

    let left = rect.left;
    if (left + popWidth > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - popWidth - 12);
    }

    let top = rect.bottom + 6;
    if (top + popHeight > window.innerHeight - 12 && rect.top > popHeight + 12) {
      top = Math.max(12, rect.top - popHeight - 6);
    }

    setPos({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    if (value) {
      const parsed = new Date(`${value.slice(0, 10)}T00:00:00`);
      if (!Number.isNaN(parsed.getTime())) {
        setCursor({ year: parsed.getFullYear(), month: parsed.getMonth() });
      }
    }
    updatePos();
  }, [open, updatePos, value]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, updatePos]);

  const cells = useMemo(() => {
    const firstDay = new Date(cursor.year, cursor.month, 1);
    const offset = (firstDay.getDay() + 6) % 7;
    const gridStart = new Date(cursor.year, cursor.month, 1 - offset);
    const list: { iso: string; day: number; inMonth: boolean }[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      list.push({
        iso: toIsoDate(d),
        day: d.getDate(),
        inMonth: d.getMonth() === cursor.month,
      });
    }
    return list;
  }, [cursor.month, cursor.year]);

  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleDateString(
    'en-GB',
    { month: 'long', year: 'numeric' }
  );

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`twh-dd-trigger font-mono text-mono-sm ${
          fullWidth ? 'w-full' : ''
        } ${className}`}
      >
        <span className={value ? 'text-on-surface' : 'text-on-surface-variant'}>
          {formatReadableDate(value, placeholder)}
        </span>
        <span
          className="material-symbols-outlined text-sm text-on-surface-variant shrink-0"
          aria-hidden="true"
        >
          {icon}
        </span>
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Choose date"
            style={{ top: `${pos.top}px`, left: `${pos.left}px` }}
            className="animate-modal-enter fixed z-[75] w-[264px] rounded-lg border border-outline bg-surface-container p-3 shadow-2xl shadow-primary/25"
          >
            <div className="flex items-center justify-between border-b border-outline-variant pb-2 mb-2">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => shiftMonth(-1)}
                className="twh-btn-icon h-7 w-7"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  chevron_left
                </span>
              </button>
              <span className="font-title text-title-md text-on-surface">
                {monthLabel}
              </span>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => shiftMonth(1)}
                className="twh-btn-icon h-7 w-7"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  chevron_right
                </span>
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center font-label text-label-sm text-on-surface-variant mb-1">
              {WEEKDAYS.map((day, idx) => (
                <span key={idx}>{day}</span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {cells.map((cell) => {
                const isSelected = value === cell.iso;
                const isToday = todayIso === cell.iso;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => {
                      onChange(cell.iso);
                      setOpen(false);
                      triggerRef.current?.focus();
                    }}
                    className={`h-7 rounded-md font-mono text-mono-sm tabular-nums transition-colors ${
                      isSelected
                        ? 'bg-primary text-on-primary font-semibold'
                        : isToday
                        ? 'border border-tertiary/50 bg-tertiary/15 text-tertiary'
                        : cell.inMonth
                        ? 'text-on-surface hover:bg-surface-container-high'
                        : 'text-on-surface-variant/45 hover:bg-surface-container-high'
                    }`}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-outline-variant pt-2">
              <button
                type="button"
                onClick={() => {
                  onChange(todayIso);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className="font-label text-label-sm text-tertiary hover:underline"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className="font-label text-label-sm text-on-surface-variant hover:text-error"
              >
                Clear
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
