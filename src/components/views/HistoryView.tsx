import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, History, Search, Trash2, X } from 'lucide-react';
import type { HistoryEntry } from '@/types';
import { useBrowser } from '@/store/browser';
import { VIEW_META } from '@/lib/constants';
import { dayGroup, formatTime } from '@/lib/format';
import { hostOf, prettyUrl } from '@/lib/url';
import { Favicon } from '@/components/Favicon';
import { cn } from '@/lib/cn';

function HistoryRow({
  item,
  first,
  onOpen,
  onRemove,
}: {
  item: HistoryEntry;
  first: boolean;
  onOpen: () => void;
  onRemove: () => void;
}) {
  return (
    <div className={cn('group relative flex items-center gap-2 px-3 transition-colors hover:bg-white/[0.04]', !first && 'border-t border-white/[0.045]')}>
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left outline-none">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border border-white/[0.06] bg-white/[0.03]">
          <Favicon url={item.url} title={item.title} size={17} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12.5px] font-semibold text-cream">{item.title || hostOf(item.url)}</span>
          <span className="mt-0.5 block truncate font-mono text-[10.5px] text-dim">{prettyUrl(item.url)}</span>
        </span>
      </button>
      <span className="hidden shrink-0 font-mono text-[10.5px] tabular-nums text-dim sm:block">{formatTime(item.visitedAt)}</span>
      <span className="mx-1 hidden h-4 w-px bg-white/[0.07] sm:block" />
      <button
        type="button"
        onClick={onOpen}
        className="icon-btn !h-7 !w-7 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
        title="打开"
        aria-label={'打开 ' + item.title}
      >
        <ArrowUpRight size={14.5} />
      </button>
      <button
        type="button"
        onClick={onRemove}
        className="icon-btn !h-7 !w-7 shrink-0 opacity-0 transition-opacity hover:!bg-rose-500/15 hover:!text-rose-300 group-hover:opacity-100 focus-visible:opacity-100"
        title="从历史记录中移除"
        aria-label={'移除 ' + item.title}
      >
        <X size={14} />
      </button>
    </div>
  );
}

export function HistoryView() {
  const history = useBrowser((s) => s.history);
  const removeHistoryEntry = useBrowser((s) => s.removeHistoryEntry);
  const clearHistory = useBrowser((s) => s.clearHistory);
  const navigateInput = useBrowser((s) => s.navigateInput);
  const openNewTab = useBrowser((s) => s.openNewTab);
  const [query, setQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const confirmTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
    },
    [],
  );

  const meta = VIEW_META.history;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter((h) => h.title.toLowerCase().includes(q) || h.url.toLowerCase().includes(q));
  }, [history, query]);

  const groups = useMemo(() => {
    const map = new Map<string, HistoryEntry[]>();
    for (const item of filtered) {
      const label = dayGroup(item.visitedAt);
      const arr = map.get(label);
      if (arr) arr.push(item);
      else map.set(label, [item]);
    }
    return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
  }, [filtered]);

  const handleClear = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
      confirmTimer.current = window.setTimeout(() => setConfirmClear(false), 3400);
      return;
    }
    if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
    setConfirmClear(false);
    setQuery('');
    clearHistory();
  };

  return (
    <div className="view-surface ember-scroll h-full w-full select-text overflow-y-auto">
      <div className="relative z-10 mx-auto flex min-h-full w-full max-w-[1080px] flex-col px-7 pb-8 pt-7 lg:px-10">
        <header className="animate-fade-up flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <div className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-ember-500" />
              {meta.eyebrow}
            </div>
            <div className="mt-2.5 flex items-end gap-3">
              <h1 className="text-[27px] font-extrabold leading-none tracking-[-0.025em] text-cream">{meta.title}</h1>
              <span className="mb-0.5 font-mono text-[11px] tabular-nums text-dim">{history.length} 条记录</span>
            </div>
            <p className="mt-2.5 max-w-[560px] text-[12.5px] leading-relaxed text-mist/75">{meta.description}</p>
          </div>
          {history.length > 0 ? (
            <button
              type="button"
              onClick={handleClear}
              className={cn(
                'inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border px-3.5 text-[12px] font-semibold transition-all',
                confirmClear
                  ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                  : 'border-white/[0.08] bg-white/[0.03] text-mist hover:border-rose-500/35 hover:bg-rose-500/[0.08] hover:text-rose-200',
              )}
            >
              <Trash2 size={13.5} />
              {confirmClear ? '再次点击确认清空' : '清空历史'}
            </button>
          ) : null}
        </header>

        {history.length > 0 ? (
          <div className="animate-fade-up delay-1 relative mt-6 max-w-[420px]">
            <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索标题或网址…"
              spellCheck={false}
              autoComplete="off"
              aria-label="搜索历史记录"
              className="input-dark !h-10 !pl-9 !pr-9"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-dim transition-colors hover:bg-white/[0.06] hover:text-cream"
                aria-label="清除搜索"
              >
                <X size={13} />
              </button>
            ) : null}
          </div>
        ) : null}

        {history.length === 0 ? (
          <div className="animate-fade-up delay-2 mt-8 flex flex-1 flex-col items-center justify-center rounded-[26px] border border-dashed border-white/[0.09] bg-white/[0.015] px-6 py-16 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-[20px] border border-ember-500/20 bg-ember-500/[0.08] text-ember-400">
              <History size={28} strokeWidth={1.6} />
            </div>
            <h2 className="mt-5 text-[17px] font-bold tracking-[-0.01em] text-cream">还没有历史记录</h2>
            <p className="mt-2 max-w-[360px] text-[12.5px] leading-relaxed text-mist/70">
              你访问过的网页会按日期安静地存放在这里，只有这台设备能看到。
            </p>
            <button type="button" className="btn-primary mt-6" onClick={() => openNewTab({ focusOmnibox: true })}>
              新建标签页
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="animate-fade-in mt-8 flex flex-col items-center justify-center rounded-[24px] border border-dashed border-white/[0.09] bg-white/[0.015] px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-[15px] border border-white/[0.07] bg-white/[0.03] text-dim">
              <Search size={20} strokeWidth={1.7} />
            </div>
            <div className="mt-4 text-[13.5px] font-semibold text-cream">没有找到匹配的记录</div>
            <div className="mt-1.5 text-[12px] text-dim">换个关键词，或清除搜索条件。</div>
            <button
              type="button"
              onClick={() => setQuery('')}
              className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 text-[12px] font-semibold text-mist transition-colors hover:border-ember-500/35 hover:text-ember-300"
            >
              清除搜索
            </button>
          </div>
        ) : (
          <div className="animate-fade-up delay-2 mt-6 flex flex-col gap-6">
            {groups.map((group) => (
              <section key={group.label}>
                <div className="mb-2 flex items-center gap-2.5 px-1">
                  <h2 className="text-[11px] font-bold tracking-[0.12em] text-mist/80">{group.label}</h2>
                  <span className="h-px flex-1 bg-white/[0.055]" />
                  <span className="font-mono text-[10px] tabular-nums text-dim">{group.items.length}</span>
                </div>
                <div className="overflow-hidden rounded-[20px] border border-white/[0.065] bg-white/[0.022] backdrop-blur-sm">
                  {group.items.map((item, idx) => (
                    <HistoryRow
                      key={item.id}
                      item={item}
                      first={idx === 0}
                      onOpen={() => navigateInput(item.url)}
                      onRemove={() => removeHistoryEntry(item.id)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
