import { useEffect, useRef, useState } from 'react';
import { Copy, Lock, Minus, Square, X } from 'lucide-react';
import { useBrowser, selectActiveTab, selectActiveWorkspace } from '@/store/browser';
import { appWindow, inTauri } from '@/lib/engine';
import { cn } from '@/lib/cn';

export function Titlebar() {
  const activeTab = useBrowser(selectActiveTab);
  const activeWs = useBrowser(selectActiveWorkspace);
  const [maximized, setMaximized] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    const update = () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        void appWindow.isMaximized().then((value) => {
          if (alive) setMaximized(value);
        });
      }, 90);
    };
    window.addEventListener('resize', update);
    update();
    return () => {
      alive = false;
      window.removeEventListener('resize', update);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const interactive = (target: EventTarget | null): boolean =>
    target instanceof HTMLElement && Boolean(target.closest('button, a, input, [data-no-drag]'));

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || interactive(e.target)) return;
    appWindow.startDrag();
  };

  const toggleMaximize = async () => {
    const next = await appWindow.toggleMaximize();
    if (inTauri()) setMaximized(next);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (interactive(e.target)) return;
    void toggleMaximize();
  };

  const title = activeTab ? (activeTab.url ? activeTab.title : '新建标签页') : 'Ember';
  const windowTitle = activeTab
    ? activeTab.url
      ? `${activeTab.title || activeTab.url} — Ember`
      : `${activeWs?.name ?? 'Ember'} · 新建标签页 — Ember`
    : 'Ember — 桌面浏览器';

  // 同步系统窗口标题：任务栏 / 窗口切换器随之显示当前页面
  useEffect(() => {
    document.title = windowTitle;
    appWindow.setTitle(windowTitle);
  }, [windowTitle]);

  return (
    <div
      className="ember-titlebar relative z-30 flex h-9 shrink-0 select-none items-center justify-between"
      onMouseDown={handleMouseDown}
      onDoubleClick={handleDoubleClick}
      data-tauri-drag-region
    >
      <div className="flex min-w-0 items-center gap-2.5 pl-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-dim">
        <span className="font-mono text-ember-500/90">EMBER</span>
        <span className="text-white/15">/</span>
        <span className="max-w-[150px] truncate font-sans text-[11px] font-medium normal-case tracking-normal text-mist/80">
          {activeWs.name}
        </span>
        {activeWs.private ? <Lock size={10} className="text-ember-400/80" /> : null}
      </div>

      <div className="pointer-events-none absolute left-1/2 top-1/2 flex max-w-[44%] -translate-x-1/2 -translate-y-1/2 items-center gap-2">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-ember-500/90 shadow-[0_0_10px_rgba(255,107,26,0.6)]" />
        <span className="truncate text-[11.5px] font-medium tracking-[0.01em] text-mist/80">{title}</span>
      </div>

      <div className="flex h-full items-stretch" data-no-drag>
        <button
          type="button"
          onClick={() => void appWindow.minimize()}
          className="flex h-full w-[44px] items-center justify-center text-mist/70 transition-colors hover:bg-white/[0.06] hover:text-cream"
          aria-label="最小化"
          title="最小化"
        >
          <Minus size={15} strokeWidth={1.8} />
        </button>
        <button
          type="button"
          onClick={() => void toggleMaximize()}
          className="flex h-full w-[44px] items-center justify-center text-mist/70 transition-colors hover:bg-white/[0.06] hover:text-cream"
          aria-label={maximized ? '还原' : '最大化'}
          title={maximized ? '还原' : '最大化'}
        >
          {maximized ? <Copy size={12.5} strokeWidth={1.8} /> : <Square size={12.5} strokeWidth={1.8} />}
        </button>
        <button
          type="button"
          onClick={() => void appWindow.close()}
          className={cn(
            'flex h-full w-[46px] items-center justify-center text-mist/70 transition-colors',
            'hover:bg-[#e5484d] hover:text-white',
          )}
          aria-label="关闭"
          title="关闭"
        >
          <X size={16} strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}
