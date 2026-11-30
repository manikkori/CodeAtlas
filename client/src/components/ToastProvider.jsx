import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useReducedMotion } from '../hooks/useReducedMotion';

const ToastContext = createContext(null);

const TONE_STYLES = {
  success: {
    border: 'border-emerald-500/40',
    icon: CheckCircle2,
    iconColor: 'text-emerald-400',
  },
  error: {
    border: 'border-red-500/40',
    icon: AlertCircle,
    iconColor: 'text-red-400',
  },
  info: {
    border: 'border-[#67E8F9]/45',
    icon: Info,
    iconColor: 'text-[#67E8F9]',
  },
};

export function ToastProvider({ children }) {
  const reducedMotion = useReducedMotion();
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (message, tone = 'info', durationMs = 3400) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      if (durationMs > 0) {
        setTimeout(() => dismiss(id), durationMs);
      }
      return id;
    },
    [dismiss]
  );

  const api = useMemo(
    () => ({
      success: (msg, ms) => push(msg, 'success', ms),
      error: (msg, ms) => push(msg, 'error', ms),
      info: (msg, ms) => push(msg, 'info', ms),
      dismiss,
    }),
    [push, dismiss]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}

      <div
        role="region"
        aria-label="Notifications"
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-full max-w-sm flex-col gap-2"
      >
        <AnimatePresence>
          {toasts.map((t) => {
            const cfg = TONE_STYLES[t.tone] || TONE_STYLES.info;
            const Icon = cfg.icon;
            return (
              <motion.div
                key={t.id}
                role="status"
                initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.97 }}
                transition={{ duration: 0.16 }}
                className={`glass-panel pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-[#0C0F11]/95 px-3.5 py-3 shadow-2xl ${cfg.border}`}
              >
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${cfg.iconColor}`} />
                <p className="min-w-0 flex-1 text-xs leading-relaxed text-zinc-100">
                  {t.message}
                </p>
                <button
                  type="button"
                  onClick={() => dismiss(t.id)}
                  aria-label="Dismiss notification"
                  className="rounded p-0.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return (
    useContext(ToastContext) || {
      success: () => {},
      error: () => {},
      info: () => {},
      dismiss: () => {},
    }
  );
}
