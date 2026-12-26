import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { useBrowser, selectActiveTab } from '@/store/browser';
import { useUI } from '@/store/ui';
import { engine, inTauri } from '@/lib/engine';
import { cn } from '@/lib/cn';

/** 页内查找条：悬浮在工具栏右侧（不遮挡内容区，原生 WebView 保持可见以展示查找结果）。 */
export function FindBar() {
  const tab = useBrowser(selectActiveTab);
  const findResult = useUI((s) => s.findResult);
  const closeFind = useUI((s) => s.closeFind);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const el = inputRef.current;
    if (el) {
      el.focus();
      el.select();
    }
    void engine.focusMain();
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const runFind = (value: string, forward: boolean) => {
    if (!tab || !value) return;
    if (inTauri() && tab.native) {
      void engine.find(tab.id, value, forward).catch(() => {});
    }
  };

  const scheduleFind = (value: string) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      runFind(value, true);
    }, 170);
  };

  const handleChange = (value: string) => {
    setQuery(value);
    if (!value) return;
    scheduleFind(value);
  };

  const step = (forward: boolean) => {
    if (!query) return;
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    runFind(query, forward);
  };

  const close = () => {
    closeFind();
    useBrowser.getState().bumpFocusNonce();
  };

  const trimmed = query.trim();
  const matched = findResult && findResult.query === trimmed ? findResult.found : null;
  const tauri = inTauri();

  return (
    <div className="animate-dropdown-in absolute right-3 top-1/2 z-50 flex h-10 w-[356px] -translate-y-1/2 items-center gap-1.5 rounded-[14px] border border-white/[0.1] bg-[#17171D]/98 pl-3 pr-1.5 shadow-[0_18px_48px_-10px_rgba(0,0,0,0.72),0_0_0_1px_rgba(255,107,26,0.08)]">
      <Search size={14} className="shrink-0 text-ember-400" />
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => handleChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            step(!e.shiftKey);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            close();
          }
        }}
        placeholder="在页面中查找"
        spellCheck={false}
        autoComplete="off"
        aria-label="在页面中查找"
        className="h-full min-w-0 flex-1 bg-transparent text-[12.5px] text-cream outline-none placeholder:text-dim"
      />

      {trimmed ? (
        tauri ? (
          matched === null ? (
            <span className="shrink-0 font-mono text-[10px] text-dim">…</span>
          ) : (
            <span
              className={cn(
                'flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold',
                matched ? 'bg-emerald-500/10 text-emerald-300' : 'bg-rose-500/10 text-rose-300',
              )}
            >
              <span className={cn('h-1 w-1 rounded-full', matched ? 'bg-emerald-400' : 'bg-rose-400')} />
              {matched ? '已匹配' : '无匹配'}
            </span>
          )
        ) : (
          <span className="shrink-0 rounded-md bg-white/[0.05] px-1.5 py-0.5 text-[9.5px] font-medium text-dim">桌面端可用</span>
        )
      ) : null}

      <span className="mx-0.5 h-5 w-px bg-white/[0.08]" />
      <button type="button" onClick={() => step(false)} disabled={!query} className="icon-btn !h-7 !w-7" title="上一个 (Shift+Enter)" aria-label="上一个匹配">
        <ChevronUp size={15} />
      </button>
      <button type="button" onClick={() => step(true)} disabled={!query} className="icon-btn !h-7 !w-7" title="下一个 (Enter)" aria-label="下一个匹配">
        <ChevronDown size={15} />
      </button>
      <button type="button" onClick={close} className="icon-btn !h-7 !w-7" title="关闭 (Esc)" aria-label="关闭查找">
        <X size={15} />
      </button>
    </div>
  );
}
