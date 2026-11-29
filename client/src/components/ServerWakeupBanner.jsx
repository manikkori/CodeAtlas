import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, Server } from 'lucide-react';
import { getServerStatus, subscribeServerStatus } from '../lib/api';

/**
 * Floating banner displayed automatically when Render cold-start retries occur.
 */
export default function ServerWakeupBanner() {
  const [status, setStatus] = useState(getServerStatus);

  useEffect(() => {
    return subscribeServerStatus(setStatus);
  }, []);

  return (
    <AnimatePresence>
      {status.isWakingUp && (
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ duration: 0.2 }}
          role="status"
          aria-live="polite"
          className="fixed top-18 left-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2"
        >
          <div className="glass-panel flex items-center gap-3 rounded-xl border border-[#7C5CFF]/40 px-4 py-3 shadow-2xl shadow-black/60">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#7C5CFF]/20 text-[#7C5CFF]">
              <Server className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-zinc-100">
                Server is waking up
              </p>
              <p className="text-xs text-zinc-400">
                Free-tier API cold start detected. Retrying automatically (attempt{' '}
                {status.attempt} of {status.maxRetries})...
              </p>
            </div>
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#22D3EE]" />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
