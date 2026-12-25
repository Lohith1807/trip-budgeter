import { Children, isValidElement, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { TRANSACTION_STATUS_META } from '../../utils/constants';

/**
 * Custom styled dropdown matching the TripSplit hairline UI.
 * Uses a fixed body portal so menus never get clipped by overflow-hidden cards.
 */
export function Select({
  label,
  error,
  value,
  onChange,
  disabled = false,
  options: propOptions,
  children,
  placeholder = 'Select option',
  size = 'md',
  className = '',
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState(null);
  const wrapRef = useRef(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const items = propOptions
    ? propOptions
    : Children.toArray(children)
        .filter((child) => isValidElement(child) && child.type === 'option')
        .map((child) => ({
          value: child.props.value ?? String(child.props.children ?? ''),
          label: child.props.children,
        }));

  const selected = items.find((item) => String(item.value) === String(value ?? ''));

  const updatePosition = () => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const width = Math.max(rect.width, 160);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 200 && rect.top > spaceBelow;
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
    setCoords({
      left,
      width,
      top: openUpward ? undefined : rect.bottom + 4,
      bottom: openUpward ? window.innerHeight - rect.top + 4 : undefined,
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (
        wrapRef.current &&
        !wrapRef.current.contains(e.target) &&
        (!menuRef.current || !menuRef.current.contains(e.target))
      ) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScrollOrResize = (e) => {
      if (menuRef.current && e.type === 'scroll' && menuRef.current.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [open]);

  const handlePick = (nextVal, e) => {
    e?.stopPropagation();
    setOpen(false);
    if (onChange) onChange({ target: { value: nextVal } });
  };

  const heightCls =
    size === 'xs'
      ? 'h-7 text-xs px-2'
      : size === 'sm'
        ? 'h-8 text-xs px-2.5'
        : size === 'filter'
          ? 'h-9 text-xs px-3'
          : 'h-10 text-sm px-3';

  return (
    <div ref={wrapRef} className={`relative ${label ? 'space-y-1.5' : ''} ${className}`}>
      {label && <span className="block text-xs font-medium text-ink2">{label}</span>}
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          if (!disabled) setOpen((v) => !v);
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border bg-surface text-left text-ink outline-none transition-colors duration-150 ease-calm focus-visible:ring-2 focus-visible:ring-brand/20 disabled:cursor-not-allowed disabled:opacity-50 ${
          error ? 'border-neg' : open ? 'border-brand' : 'border-line hover:bg-subtle/60'
        } ${heightCls}`}
      >
        <span className={`flex min-w-0 items-center gap-2 truncate ${selected ? 'text-ink' : 'text-muted'}`}>
          {selected?.icon && <span className="flex shrink-0 items-center">{selected.icon}</span>}
          <span className="truncate">{selected ? selected.label : placeholder}</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted transition-transform duration-150 ease-calm ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={{
              position: 'fixed',
              left: coords.left,
              top: coords.top,
              bottom: coords.bottom,
              width: coords.width,
              zIndex: 70,
            }}
            className="max-h-60 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float toast-enter"
          >
            {items.map((item) => {
              const active = String(item.value) === String(value ?? '');
              return (
                <button
                  key={String(item.value)}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={(e) => handlePick(item.value, e)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs sm:text-sm transition-colors duration-150 ease-calm ${
                    active
                      ? 'bg-subtle font-medium text-ink'
                      : 'font-normal text-ink2 hover:bg-subtle hover:text-ink'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2 truncate">
                    {item.icon && <span className="flex shrink-0 items-center">{item.icon}</span>}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {active && <Check className="h-3.5 w-3.5 shrink-0 text-brand" />}
                </button>
              );
            })}
          </div>,
          document.body
        )}
      {error && <span className="block text-xs text-neg">{error}</span>}
    </div>
  );
}

const EXPENSE_STATUS_ORDER = ['USER_REPORTED', 'PENDING_VERIFICATION', 'VERIFIED', 'REJECTED'];

export function ExpenseStatusSelect({
  value,
  onChange,
  disabled = false,
  size = 'sm',
  className = 'w-[116px]',
}) {
  const options = EXPENSE_STATUS_ORDER.map((status) => {
    const meta = TRANSACTION_STATUS_META[status];
    return {
      value: status,
      label: meta.label,
      icon: (
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: meta.dot }}
          aria-hidden="true"
        />
      ),
    };
  });

  return (
    <Select
      size={size}
      className={className}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange?.(e.target.value)}
      options={options}
    />
  );
}
