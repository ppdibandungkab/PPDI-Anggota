import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Info,
  X,
  ExternalLink,
} from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  title?: string;
  durationMs?: number;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}

interface ToastItem extends ToastOptions {
  id: string;
  message: string;
  type: ToastType;
}

export interface ConfirmDialogOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'primary';
}

interface FeedbackContextValue {
  showToast: (message: string, type?: ToastType, options?: ToastOptions) => string;
  dismissToast: (id: string) => void;
  confirmDialog: (options: ConfirmDialogOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<FeedbackContextValue | undefined>(undefined);

const DEFAULT_TOAST_DURATION: Record<ToastType, number> = {
  success: 4200,
  info: 4500,
  warning: 5500,
  error: 6500,
};

const TOAST_STYLES: Record<
  ToastType,
  {
    container: string;
    iconColor: string;
    titleColor: string;
    defaultTitle: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  success: {
    container: 'bg-white border-emerald-300 shadow-lg',
    iconColor: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    titleColor: 'text-emerald-950',
    defaultTitle: 'Berhasil',
    Icon: CheckCircle2,
  },
  error: {
    container: 'bg-white border-red-300 shadow-lg',
    iconColor: 'text-red-700 bg-red-50 border-red-200',
    titleColor: 'text-red-950',
    defaultTitle: 'Perlu Perhatian',
    Icon: XCircle,
  },
  warning: {
    container: 'bg-white border-amber-300 shadow-lg',
    iconColor: 'text-amber-800 bg-amber-50 border-amber-200',
    titleColor: 'text-amber-950',
    defaultTitle: 'Peringatan',
    Icon: AlertTriangle,
  },
  info: {
    container: 'bg-white border-slate-300 shadow-lg',
    iconColor: 'text-[#064E3B] bg-emerald-50/70 border-emerald-200',
    titleColor: 'text-neutral-900',
    defaultTitle: 'Informasi',
    Icon: Info,
  },
};

export const FeedbackProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const [pendingConfirm, setPendingConfirm] = useState<
    (ConfirmDialogOptions & { resolve: (value: boolean) => void }) | null
  >(null);

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = 'info', options?: ToastOptions): string => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const durationMs = options?.durationMs ?? DEFAULT_TOAST_DURATION[type];

      setToasts((prev) => {
        const next = [...prev, { id, message, type, ...options }];
        // Keep at most 4 stacked toasts so the screen stays uncluttered
        return next.length > 4 ? next.slice(next.length - 4) : next;
      });

      if (durationMs > 0) {
        const timerId = window.setTimeout(() => {
          dismissToast(id);
        }, durationMs);
        timersRef.current.set(id, timerId);
      }

      return id;
    },
    [dismissToast]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const confirmDialog = useCallback((options: ConfirmDialogOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setPendingConfirm((prev) => {
        if (prev) {
          prev.resolve(false);
        }
        return { ...options, resolve };
      });
    });
  }, []);

  const handleConfirmChoice = useCallback((accepted: boolean) => {
    setPendingConfirm((prev) => {
      if (prev) {
        prev.resolve(accepted);
      }
      return null;
    });
  }, []);

  useEffect(() => {
    if (!pendingConfirm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        handleConfirmChoice(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [pendingConfirm, handleConfirmChoice]);

  const contextValue = useMemo<FeedbackContextValue>(
    () => ({ showToast, dismissToast, confirmDialog }),
    [showToast, dismissToast, confirmDialog]
  );

  const confirmTone = pendingConfirm?.tone || 'primary';
  const confirmButtonClass =
    confirmTone === 'danger'
      ? 'bg-red-600 hover:bg-red-700 text-white'
      : confirmTone === 'warning'
      ? 'bg-amber-500 hover:bg-amber-600 text-neutral-950'
      : 'bg-[#064E3B] hover:bg-[#043d2e] text-white';

  const confirmIconClass =
    confirmTone === 'danger'
      ? 'bg-red-50 text-red-700 border-red-200'
      : confirmTone === 'warning'
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : 'bg-emerald-50 text-[#064E3B] border-emerald-200';

  return (
    <FeedbackContext.Provider value={contextValue}>
      {children}

      {/* Unified Toast Stack (hidden when printing) */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="no-print fixed bottom-4 right-4 z-[120] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
        >
          {toasts.map((toast) => {
            const meta = TOAST_STYLES[toast.type];
            const Icon = meta.Icon;
            return (
              <div
                key={toast.id}
                role={toast.type === 'error' ? 'alert' : 'status'}
                className={`pointer-events-auto rounded-xl border p-3.5 flex items-start gap-3 transition-all ${meta.container}`}
              >
                <div
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${meta.iconColor}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1 text-xs">
                  <div className={`font-bold leading-snug ${meta.titleColor}`}>
                    {toast.title || meta.defaultTitle}
                  </div>
                  <p className="text-neutral-700 mt-0.5 leading-relaxed break-words">
                    {toast.message}
                  </p>
                  {(toast.actionHref || toast.onAction) && toast.actionLabel && (
                    <div className="mt-2">
                      {toast.actionHref ? (
                        <a
                          href={toast.actionHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => dismissToast(toast.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#064E3B] hover:bg-[#043d2e] text-white text-[11px] font-semibold transition-colors"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>{toast.actionLabel}</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            toast.onAction?.();
                            dismissToast(toast.id);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#064E3B] hover:bg-[#043d2e] text-white text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          <span>{toast.actionLabel}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Tutup notifikasi"
                  className="p-1 text-neutral-400 hover:text-neutral-700 rounded-md transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Unified Confirm Modal (replaces native browser confirm()) */}
      {pendingConfirm && (
        <div
          className="no-print fixed inset-0 z-[130] bg-neutral-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unified-confirm-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleConfirmChoice(false);
            }
          }}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-neutral-200 max-w-md w-full overflow-hidden">
            <div className="p-5 flex items-start gap-3.5">
              <div
                className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${confirmIconClass}`}
              >
                {confirmTone === 'danger' || confirmTone === 'warning' ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : (
                  <Info className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  id="unified-confirm-title"
                  className="text-sm font-bold text-neutral-900 leading-snug"
                >
                  {pendingConfirm.title || 'Konfirmasi Tindakan'}
                </h3>
                <p className="text-xs text-neutral-600 mt-1.5 leading-relaxed whitespace-pre-line">
                  {pendingConfirm.message}
                </p>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-neutral-50 border-t border-neutral-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleConfirmChoice(false)}
                className="px-3.5 py-2 rounded-lg bg-white hover:bg-neutral-100 border border-neutral-300 text-neutral-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                {pendingConfirm.cancelLabel || 'Batal'}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => handleConfirmChoice(true)}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs ${confirmButtonClass}`}
              >
                {pendingConfirm.confirmLabel || 'Ya, Lanjutkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  );
};

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) {
    throw new Error('useFeedback must be used within a FeedbackProvider');
  }
  return ctx;
}
