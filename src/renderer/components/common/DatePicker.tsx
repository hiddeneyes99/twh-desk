import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface DatePickerProps {
  value: string;
  onChange: (nextIso: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  fullWidth?: boolean;
  allowClear?: boolean;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function toIsoDate(year: number, monthZeroBased: number, day: number): string {
  const m = String(monthZeroBased + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function getTodayIsoLocal(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function parseIsoParts(iso: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatDisplayDate(iso: string): string {
  const parts = parseIsoParts(iso);
  if (!parts) return '';
  const date = new Date(parts.year, parts.month, parts.day);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function DatePicker({
  value,
  onChange,
  placeholder = 'Select date',
  ariaLabel,
  fullWidth = true,
  allowClear = true,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const todayIso = getTodayIsoLocal();
  const initial = parseIsoParts(value) ?? parseIsoParts(todayIso)!;
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);

  useEffect(() => {
    if (!open) return;
    const next = parseIsoParts(value) ?? parseIsoParts(getTodayIsoLocal())!;
    setViewYear(next.year);
    setViewMonth(next.month);
  }, [open, value]);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    const handleResize = () => setOpen(false);

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleResize);
    };
  }, [open]);

  const toggleOpen = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const popWidth = 280;
      const popHeight = 328;
      const maxLeft = Math.max(8, window.innerWidth - popWidth - 12);
      const fitsBelow = rect.bottom + popHeight + 12 < window.innerHeight;
      setPos({
        left: Math.min(rect.left, maxLeft),
        top: fitsBelow
          ? rect.bottom + 6
          : Math.max(8, rect.top - popHeight - 6),
      });
    }
    setOpen(true);
  };

  const days = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();

    const cells: {
      iso: string;
      day: number;
      inCurrentMonth: boolean;
    }[] = [];

    for (let i = firstWeekday - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      const m = viewMonth === 0 ? 11 : viewMonth - 1;
      const y = viewMonth === 0 ? viewYear - 1 : viewYear;
      cells.push({
        iso: toIsoDate(y, m, d),
        day: d,
        inCurrentMonth: false,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        iso: toIsoDate(viewYear, viewMonth, d),
        day: d,
        inCurrentMonth: true,
      });
    }

    const remaining = 42 - cells.length;
    for (let d = 1; d <= remaining; d++) {
      const m = viewMonth === 11 ? 0 : viewMonth + 1;
      const y = viewMonth === 11 ? viewYear + 1 : viewYear;
      cells.push({
        iso: toIsoDate(y, m, d),
        day: d,
        inCurrentMonth: false,
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const displayLabel = value ? formatDisplayDate(value) || value : '';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={toggleOpen}
        className={`twh-dd-trigger ${fullWidth ? 'w-full' : ''}`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          <span
            className="material-symbols-outlined text-sm text-secondary shrink-0"
            aria-hidden="true"
          >
            calendar_today
          </span>
          <span
            className={`truncate font-mono text-mono-sm ${
              displayLabel ? 'text-on-surface' : 'text-on-surface-variant'
            }`}
          >
            {displayLabel || placeholder}
          </span>
        </span>
        {allowClear && value ? (
          <span
            role="button"
            tabIndex={-1}
            aria-label="Clear date"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
              setOpen(false);
            }}
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              close
            </span>
          </span>
        ) : (
          <span
            className="material-symbols-outlined text-base text-on-surface-variant shrink-0"
            aria-hidden="true"
          >
            expand_more
          </span>
        )}
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={ariaLabel ?? 'Choose date'}
            className="twh-dd-menu w-[280px] p-3"
            style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="twh-btn-icon h-7 w-7"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  chevron_left
                </span>
              </button>

              <span className="font-title text-title-sm text-on-surface">
                {MONTHS[viewMonth]} {viewYear}
              </span>

              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="twh-btn-icon h-7 w-7"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  chevron_right
                </span>
              </button>
            </div>

            <div className="mb-1 grid grid-cols-7 text-center">
              {WEEKDAYS.map((wd) => (
                <span
                  key={wd}
                  className="py-1 font-label text-[11px] uppercase tracking-wider text-on-surface-variant"
                >
                  {wd}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-0.5">
              {days.map((cell) => {
                const isSelected = cell.iso === value;
                const isToday = cell.iso === todayIso;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => {
                      onChange(cell.iso);
                      setOpen(false);
                    }}
                    className={`flex h-8 w-full items-center justify-center rounded-md font-mono text-mono-sm tabular-nums transition-colors ${
                      isSelected
                        ? 'bg-primary text-on-primary font-semibold shadow-sm'
                        : isToday
                        ? 'border border-secondary/60 bg-secondary/10 text-secondary font-semibold hover:bg-secondary/20'
                        : cell.inCurrentMonth
                        ? 'text-on-surface hover:bg-surface-container-high'
                        : 'text-on-surface-variant/45 hover:bg-surface-container-high/60'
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
                }}
                className="rounded-md px-2 py-1 font-label text-label-sm text-secondary hover:bg-surface-container-high"
              >
                Today
              </button>
              {allowClear && (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                  }}
                  className="rounded-md px-2 py-1 font-label text-label-sm text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                >
                  Clear
                </button>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
