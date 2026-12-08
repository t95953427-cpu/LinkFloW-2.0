import { useEffect } from 'react';
import { Coins, Info, AlertCircle } from 'lucide-react';
import { useUI } from '@/lib/store';

export function Toasts() {
  const { toasts, removeToast } = useUI();

  useEffect(() => {
    if (toasts.length === 0) return;
    const timers = toasts.map((t) => setTimeout(() => removeToast(t.id), 4000));
    return () => timers.forEach(clearTimeout);
  }, [toasts, removeToast]);

  return (
    <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-[calc(100vw-2rem)]">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="toast-in card-base relative flex items-start gap-3 px-4 py-3 shadow-2xl min-w-[240px] overflow-hidden"
          style={{ borderRadius: 16, borderWidth: 1, borderColor: 'var(--border)', borderStyle: 'solid' }}
        >
          <span className="mt-0.5 shrink-0">
            {t.kind === 'coin' && <Coins size={18} className="text-yellow-400" />}
            {t.kind === 'info' && <Info size={18} className="text-accent" />}
            {t.kind === 'error' && <AlertCircle size={18} className="text-red-400" />}
          </span>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-main">{t.title}</div>
            {t.body && <div className="text-xs text-dim mt-0.5">{t.body}</div>}
          </div>
          <span
            className="toast-timer absolute bottom-0 left-0 h-[3px] rounded-full"
            style={{ background: t.kind === 'coin' ? '#facc15' : t.kind === 'error' ? '#ef4444' : 'var(--user-accent, var(--accent))' }}
          />
        </div>
      ))}
    </div>
  );
}
