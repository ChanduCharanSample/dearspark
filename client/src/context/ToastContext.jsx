import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Heart, Mail, Sparkles, XCircle, Info } from 'lucide-react';

/**
 * ToastContext — gentle, non-blocking feedback.
 * No browser alerts anywhere in DearSpark.
 */
const ToastContext = createContext(null);

const ICONS = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
  spark: Sparkles,
  mail: Mail,
  heart: Heart,
};

let nextId = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const push = useCallback(
    (message, { tone = 'info', title = '', duration = 4200 } = {}) => {
      const id = nextId++;
      setToasts((list) => [...list.slice(-3), { id, message, tone, title }]);
      if (duration > 0) {
        const timer = setTimeout(() => dismiss(id), duration);
        timers.current.set(id, timer);
      }
      return id;
    },
    [dismiss],
  );

  const api = useMemo(
    () => ({
      push,
      dismiss,
      success: (message, opts) => push(message, { ...opts, tone: 'success' }),
      error: (message, opts) => push(message, { ...opts, tone: 'error', duration: 6000 }),
      info: (message, opts) => push(message, { ...opts, tone: 'info' }),
      spark: (message, opts) => push(message, { ...opts, tone: 'spark' }),
      mail: (message, opts) => push(message, { ...opts, tone: 'mail' }),
      /** Pull a field-level message out of a 422 response. */
      fromError: (error, fallback = 'Something went wrong.') => {
        const details = error?.response?.data?.error?.details;
        const first = details ? Object.values(details)[0] : null;
        const message = error?.response?.data?.error?.message || first || fallback;
        return push(message, { tone: 'error', duration: 5600 });
      },
    }),
    [push, dismiss],
  );

  const iconFor = (tone) => ICONS[tone] || ICONS.info;

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-viewport" role="status" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => {
          const Icon = iconFor(toast.tone);
          return (
            <div key={toast.id} className={`toast toast--${toast.tone}`}>
              <Icon size={17} aria-hidden="true" />
              <div className="toast__body">
                {toast.title ? <strong>{toast.title}</strong> : null}
                <span>{toast.message}</span>
              </div>
              <button type="button" className="toast__close" onClick={() => dismiss(toast.id)} aria-label="Dismiss">
                ×
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

export default ToastContext;
