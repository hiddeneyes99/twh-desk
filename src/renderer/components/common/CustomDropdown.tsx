import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface DropdownOption<T extends string = string> {
  value: T;
  label: string;
  dot?: string;
  icon?: string;
}

interface CustomDropdownProps<T extends string> {
  value: T;
  options: readonly DropdownOption<T>[];
  prefix?: string;
  fullWidth?: boolean;
  ariaLabel?: string;
  onChange: (value: T) => void;
}

export function CustomDropdown<T extends string>({
  value,
  options,
  prefix,
  fullWidth = false,
  ariaLabel,
  onChange,
}: CustomDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ left: 0, top: 0, minWidth: 176 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const current = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    const handleScrollOrResize = () => setOpen(false);

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open]);

  const toggleOpen = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const minW = Math.max(rect.width, 176);
      const maxLeft = Math.max(8, window.innerWidth - minW - 16);
      const fitsBelow = rect.bottom + 240 < window.innerHeight;
      setMenuPos({
        left: Math.min(rect.left, maxLeft),
        top: fitsBelow ? rect.bottom + 6 : Math.max(8, rect.top - 220),
        minWidth: minW,
      });
    }
    setOpen(true);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={toggleOpen}
        className={`twh-dd-trigger ${fullWidth ? 'w-full' : ''}`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {prefix && (
            <span className="text-on-surface-variant mr-0.5">{prefix}</span>
          )}
          {current?.dot ? (
            <span
              className="h-2 w-2 rounded-full shrink-0"
              style={{ backgroundColor: current.dot }}
            />
          ) : current?.icon ? (
            <span
              className="material-symbols-outlined text-sm text-secondary shrink-0"
              aria-hidden="true"
            >
              {current.icon}
            </span>
          ) : null}
          <span className="truncate">{current?.label ?? value}</span>
        </span>
        <span
          className="material-symbols-outlined text-base text-on-surface-variant shrink-0"
          aria-hidden="true"
        >
          expand_more
        </span>
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            className="twh-dd-menu"
            style={{
              left: `${menuPos.left}px`,
              top: `${menuPos.top}px`,
              minWidth: `${menuPos.minWidth}px`,
            }}
          >
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    setOpen(false);
                    onChange(opt.value);
                  }}
                  className={`twh-dd-option ${isSelected ? 'is-selected' : ''}`}
                >
                  <span className="flex items-center gap-2">
                    {opt.dot ? (
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: opt.dot }}
                      />
                    ) : opt.icon ? (
                      <span
                        className="material-symbols-outlined text-sm text-on-surface-variant shrink-0"
                        aria-hidden="true"
                      >
                        {opt.icon}
                      </span>
                    ) : null}
                    <span>{opt.label}</span>
                  </span>
                  {isSelected && (
                    <span
                      className="material-symbols-outlined text-sm text-secondary"
                      aria-hidden="true"
                    >
                      check
                    </span>
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
}
