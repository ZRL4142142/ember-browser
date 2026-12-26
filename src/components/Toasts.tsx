import { X } from 'lucide-react';
import { useUI, type ToastTone } from '@/store/ui';
import { cn } from '@/lib/cn';

const TONE_DOT: Record<ToastTone, string> = {
  info: 'bg-ember-400 shadow-[0_0_10px_rgba(255,150,72,0.65)]',
  success: 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.55)]',
  warning: 'bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.55)]',
  error: 'bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.55)]',
};

export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  const collapsed = useUI((s) => s.sidebarCollapsed);
  const dismiss = useUI((s) => s.dismissToast);

  const left = collapsed
    ? 'calc(56px + (100vw - 56px) / 2)'
    : 'calc(320px + (100vw - 320px) / 2)';

  return (
    <div
      className="pointer-events-none fixed z-[210] flex w-[min(560px,62vw)] -translate-x-1/2 flex-col items-center gap-1.5 pt-[3px]"
      style={{ left }}
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="animate-toast-in pointer-events-auto flex h-8 max-w-full items-center gap-2 rounded-full border border-white/[0.09] bg-[#17171D]/95 pl-3 pr-1.5 shadow-[0_12px_34px_rgba(0,0,0,0.55)]"
        >
          <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', TONE_DOT[toast.tone])} />
          <span className="truncate text-[12px] font-semibold text-cream">{toast.title}</span>
          {toast.detail ? (
            <>
              <span className="text-white/15">·</span>
              <span className="truncate text-[11.5px] text-mist/75">{toast.detail}</span>
            </>
          ) : null}
          <button
            type="button"
            onClick={() => dismiss(toast.id)}
            className="ml-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-dim transition-colors hover:bg-white/10 hover:text-cream"
            aria-label="关闭提示"
          >
            <X size={11} />
          </button>
        </div>
      ))}
    </div>
  );
}
