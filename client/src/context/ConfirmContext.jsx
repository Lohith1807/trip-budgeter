import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { X } from 'lucide-react';

const ConfirmContext = createContext(null);

export function ConfirmProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const resolverRef = useRef(null);

  const confirm = useCallback(
    ({
      title = 'Confirm action',
      message = 'Are you sure you want to continue?',
      confirmLabel = 'Confirm',
      cancelLabel = 'Cancel',
      danger = false,
    } = {}) =>
      new Promise((resolve) => {
        resolverRef.current = resolve;
        setDialog({ title, message, confirmLabel, cancelLabel, danger });
      }),
    []
  );

  const handleClose = (result) => {
    setDialog(null);
    if (resolverRef.current) {
      resolverRef.current(result);
      resolverRef.current = null;
    }
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {dialog && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4"
          onClick={() => handleClose(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            className="w-full max-w-sm space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-float toast-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-medium text-ink">{dialog.title}</h3>
              <button
                type="button"
                onClick={() => handleClose(false)}
                aria-label="Close dialog"
                className="rounded-lg p-1 text-muted transition-colors hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm text-ink2">{dialog.message}</p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleClose(false)}
                className="inline-flex h-9 items-center justify-center rounded-lg border border-line bg-surface px-4 text-xs font-medium text-ink transition-colors duration-150 ease-calm hover:bg-subtle"
              >
                {dialog.cancelLabel}
              </button>
              <button
                type="button"
                onClick={() => handleClose(true)}
                className={`inline-flex h-9 items-center justify-center rounded-lg px-4 text-xs font-medium transition-opacity duration-150 ease-calm hover:opacity-90 active:scale-[0.98] ${
                  dialog.danger
                    ? 'bg-neg text-white'
                    : 'bg-ink text-canvas'
                }`}
              >
                {dialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used inside ConfirmProvider');
  return ctx;
}
