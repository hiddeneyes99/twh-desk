import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

export interface DropdownOption<T extends string = string> {
  value: T;
  label: string;
  icon?: string;
  dotColor?: string;
  disabled?: boolean;
}

interface CustomDropdownProps<T extends string = string> {
  value: T;
  options: readonly DropdownOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  prefixLabel?: string;
  ariaLabel?: string;
  fullWidth?: boolean;
  disabled?: boolean;
  className?: string;
}

export function CustomDropdown<T extends string = string>({
  value,
  options,
  onChange,
  placeholder = 'Select...',
  prefixLabel,
  ariaLabel,
  fullWidth = false,
  disabled = false,
  className = '',
}: CustomDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; minWidth: number }>({
    top: 0,
    left: 0,
    minWidth: 184,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selectedOption = options.find((opt) => opt.value === value);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const menuWidth = Math.max(rect.width, 184);
    const estimatedHeight = Math.min(options.length * 36 + 12, 280);

    let left = rect.left;
    if (left + menuWidth > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - menuWidth - 12);
    }

    let top = rect.bottom + 6;
    if (top + estimatedHeight > window.innerHeight - 12 && rect.top > estimatedHeight + 12) {
      top = Math.max(12, rect.top - estimatedHeight - 6);
    }

    setMenuPos({ top, left, minWidth: menuWidth });
  }, [options.length]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const selectedIdx = options.findIndex((opt) => opt.value === value);
    setFocusedIndex(selectedIdx >= 0 ? selectedIdx : 0);
  }, [open, options, updatePosition, value]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleScrollOrResize = () => {
      updatePosition();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setFocusedIndex((prev) => (prev + 1) % Math.max(1, options.length));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setFocusedIndex((prev) =>
          (prev - 1 + Math.max(1, options.length)) % Math.max(1, options.length)
        );
      } else if (event.key === 'Enter' || event.key === ' ') {
        const active = options[focusedIndex];
        if (active && !active.disabled) {
          event.preventDefault();
          onChange(active.value);
          setOpen(false);
          triggerRef.current?.focus();
        }
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [focusedIndex, onChange, open, options, updatePosition]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={`twh-dd-trigger ${fullWidth ? 'w-full' : ''} ${className}`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {selectedOption?.dotColor && (
            <span
              className="h-2 w-2 rounded-full shrink-0"
              style={{ backgroundColor: selectedOption.dotColor }}
              aria-hidden="true"
            />
          )}
          {selectedOption?.icon && (
            <span
              className="material-symbols-outlined text-base text-secondary shrink-0"
              aria-hidden="true"
            >
              {selectedOption.icon}
            </span>
          )}
          {prefixLabel && (
            <span className="text-on-surface-variant shrink-0">{prefixLabel}</span>
          )}
          <span className="truncate">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <span
          className={`material-symbols-outlined text-base text-on-surface-variant shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        >
          expand_more
        </span>
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            style={{
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              minWidth: `${menuPos.minWidth}px`,
            }}
            className="twh-dd-menu max-h-72 overflow-y-auto"
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isFocused = idx === focusedIndex;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onMouseEnter={() => setFocusedIndex(idx)}
                  onClick={() => {
                    if (opt.disabled) return;
                    onChange(opt.value);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className={`twh-dd-option ${isSelected ? 'is-selected' : ''} ${
                    isFocused ? 'is-focused' : ''
                  } ${opt.disabled ? 'opacity-40 pointer-events-none' : ''}`}
                >
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    {opt.dotColor && (
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: opt.dotColor }}
                        aria-hidden="true"
                      />
                    )}
                    {opt.icon && (
                      <span
                        className="material-symbols-outlined text-base text-secondary shrink-0"
                        aria-hidden="true"
                      >
                        {opt.icon}
                      </span>
                    )}
                    <span className="truncate">{opt.label}</span>
                  </span>
                  {isSelected && (
                    <span
                      className="material-symbols-outlined text-base text-secondary shrink-0"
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
