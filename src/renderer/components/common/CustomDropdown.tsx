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
  onCreateOption?: (newLabel: string) => void;
  createLabel?: string;
  createPlaceholder?: string;
}

export function CustomDropdown<T extends string>({
  value,
  options,
  prefix,
  fullWidth = false,
  ariaLabel,
  onChange,
  onCreateOption,
  createLabel = 'Create new',
  createPlaceholder = 'New item...',
}: CustomDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draftLabel, setDraftLabel] = useState('');
  const [menuPos, setMenuPos] = useState({ left: 0, top: 0, minWidth: 176 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const createInputRef = useRef<HTMLInputElement>(null);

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

    const handleScrollOrResize = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };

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

  useEffect(() => {
    if (!open) {
      setCreating(false);
      setDraftLabel('');
    }
  }, [open]);

  useEffect(() => {
    if (creating) {
      window.setTimeout(() => createInputRef.current?.focus(), 0);
    }
  }, [creating]);

  const submitCreate = () => {
    const trimmed = draftLabel.trim();
    if (!trimmed || !onCreateOption) return;
    onCreateOption(trimmed);
    setCreating(false);
    setDraftLabel('');
    setOpen(false);
  };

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

            {onCreateOption && (
              <div className="mt-1 border-t border-outline-variant pt-1">
                {creating ? (
                  <div
                    className="flex items-center gap-1 px-1 py-0.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      ref={createInputRef}
                      type="text"
                      value={draftLabel}
                      onChange={(e) => setDraftLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          submitCreate();
                        } else if (e.key === 'Escape') {
                          e.stopPropagation();
                          setCreating(false);
                          setDraftLabel('');
                        }
                      }}
                      placeholder={createPlaceholder}
                      className="h-7 min-w-0 flex-1 rounded-md border border-outline bg-surface-container-low px-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={submitCreate}
                      disabled={!draftLabel.trim()}
                      className="twh-btn twh-btn-primary h-7 px-2 text-xs"
                    >
                      Add
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCreating(true)}
                    className="twh-dd-option text-secondary hover:text-on-surface"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="material-symbols-outlined text-sm text-secondary shrink-0"
                        aria-hidden="true"
                      >
                        add
                      </span>
                      <span>{createLabel}</span>
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
