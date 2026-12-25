import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical } from 'lucide-react';

/**
 * Compact 3-dots action menu rendered via a body portal so it never clips inside cards.
 */
export function ActionMenu({ items = [], label = 'Actions' }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const updatePosition = () => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const width = 176;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 140 && rect.top > spaceBelow;
    const right = Math.max(8, window.innerWidth - rect.right);
    setCoords({
      right,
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
        btnRef.current &&
        !btnRef.current.contains(e.target) &&
        (!menuRef.current || !menuRef.current.contains(e.target))
      ) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScrollOrResize = () => setOpen(false);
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

  if (items.length === 0) return null;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-surface text-ink2 transition-colors duration-150 ease-calm hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 ${
          open ? 'border-brand text-ink' : 'border-line'
        }`}
      >
        <MoreVertical className="h-4 w-4" />
      </button>

      {open &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              position: 'fixed',
              right: coords.right,
              top: coords.top,
              bottom: coords.bottom,
              width: coords.width,
              zIndex: 70,
            }}
            className="rounded-xl border border-line bg-surface p-1 shadow-float toast-enter"
          >
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    item.onClick();
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs sm:text-sm transition-colors duration-150 ease-calm hover:bg-subtle ${
                    item.tone === 'danger' ? 'text-neg' : 'text-ink2 hover:text-ink'
                  }`}
                >
                  {Icon && (
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${item.tone === 'danger' ? 'text-neg' : 'text-muted'}`} />
                  )}
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
}
