import { Fragment, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react';
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  Code2,
  Dribbble,
  Figma,
  Flame,
  Github,
  Globe,
  History,
  LockKeyhole,
  Newspaper,
  Plus,
  Search,
  Tv,
  X,
  Youtube,
} from 'lucide-react';
import type { SearchEngine, ShortcutIcon, SpeedDial } from '@/types';
import { useBrowser, selectActiveWorkspace } from '@/store/browser';
import { useUI } from '@/store/ui';
import { SEARCH_ENGINES, getSearchEngine } from '@/lib/constants';
import { formatClock, formatDateCN, formatRelative, greetingFor } from '@/lib/format';
import { hostOf, normalizeInput, prettyUrl } from '@/lib/url';
import { Favicon } from '@/components/Favicon';
import { cn } from '@/lib/cn';
import { formatShortcut } from '@/lib/shortcuts';

function EngineBadge({ engine, size = 26 }: { engine: SearchEngine; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-[9px] font-extrabold leading-none"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, Math.round(size * 0.42)),
        color: engine.color,
        background: engine.color + '1E',
        border: '1px solid ' + engine.color + '3D',
      }}
    >
      {engine.short}
    </span>
  );
}

function DialGlyph({ icon, size = 20 }: { icon: ShortcutIcon; size?: number }) {
  switch (icon) {
    case 'github':
      return <Github size={size} strokeWidth={1.8} />;
    case 'mdn':
      return <Code2 size={size} strokeWidth={1.8} />;
    case 'hn':
      return <Newspaper size={size} strokeWidth={1.8} />;
    case 'dribbble':
      return <Dribbble size={size} strokeWidth={1.8} />;
    case 'figma':
      return <Figma size={size} strokeWidth={1.8} />;
    case 'bilibili':
      return <Tv size={size} strokeWidth={1.8} />;
    case 'youtube':
      return <Youtube size={size} strokeWidth={1.8} />;
    case 'wikipedia':
      return <BookOpen size={size} strokeWidth={1.8} />;
    default:
      return <Globe size={size} strokeWidth={1.8} />;
  }
}

export function NewTabPage() {
  const settings = useBrowser((s) => s.settings);
  const shortcuts = useBrowser((s) => s.shortcuts);
  const history = useBrowser((s) => s.history);
  const bookmarks = useBrowser((s) => s.bookmarks);
  const tabs = useBrowser((s) => s.tabs);
  const activeWs = useBrowser(selectActiveWorkspace);
  const updateSettings = useBrowser((s) => s.updateSettings);
  const navigateInput = useBrowser((s) => s.navigateInput);
  const removeShortcut = useBrowser((s) => s.removeShortcut);
  const setActiveView = useBrowser((s) => s.setActiveView);
  const setAddShortcutOpen = useUI((s) => s.setAddShortcutOpen);
  const pushToast = useUI((s) => s.pushToast);

  const [now, setNow] = useState(() => new Date());
  const [query, setQuery] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const engine = getSearchEngine(settings.searchEngineId);
  const clock = formatClock(now, settings.clock24h);
  const dateStr = formatDateCN(now);
  const greeting = greetingFor(now);
  const wsTabCount = activeWs.tabIds.filter((id) => Boolean(tabs[id])).length;
  const recent = useMemo(() => history.slice(0, 3), [history]);

  const submitSearch = (e: FormEvent) => {
    e.preventDefault();
    const raw = query.trim();
    if (!raw) return;
    if (!normalizeInput(raw, engine)) return;
    setQuery('');
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    navigateInput(raw);
  };

  const handleRemoveShortcut = (s: SpeedDial) => {
    removeShortcut(s.id);
    pushToast('已移除快捷方式', 'info', s.title);
  };

  return (
    <div className="newtab-surface ember-scroll relative h-full w-full select-text overflow-y-auto overflow-x-hidden">
      {/* Decorative orbit: purely visual, sits behind everything */}
      <div className="pointer-events-none absolute right-[-140px] top-[-120px] z-0 hidden h-[520px] w-[520px] md:block" aria-hidden="true">
        <div className="ember-orb absolute inset-8 rounded-full bg-[radial-gradient(circle_at_35%_30%,rgba(255,150,72,0.28),rgba(255,107,26,0.06)_45%,transparent_70%)]" />
        <div className="ember-ring-slow absolute inset-0 rounded-full border border-ember-500/[0.12]" />
        <div className="absolute inset-[52px] rounded-full border border-dashed border-ember-500/[0.11]" />
        <div className="absolute inset-[128px] rounded-full border border-white/[0.05]" />
        <div className="absolute left-[74px] top-[96px] h-2 w-2 rounded-full bg-ember-400/80 shadow-[0_0_18px_4px_rgba(255,150,72,0.45)]" />
        <div className="absolute bottom-[92px] right-[64px] h-1.5 w-1.5 rounded-full bg-ember-300/70 shadow-[0_0_14px_3px_rgba(255,180,120,0.4)]" />
      </div>

      <div className="relative z-10 mx-auto flex min-h-full w-full max-w-[1180px] flex-col px-7 pb-5 pt-6 lg:px-10 lg:pt-7">
        {/* Page header */}
        <header className="flex items-center justify-between">
          <div className="eyebrow">
            <span className="ember-dot-pulse h-1.5 w-1.5 rounded-full bg-ember-500" />
            Ember <span className="text-dim/70">/</span> <span className="text-mist/75">起始页</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.025] px-3 py-1.5 text-[11px] font-medium text-mist/85">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: activeWs.color, boxShadow: '0 0 8px ' + activeWs.color }} />
              {activeWs.name}
              {activeWs.private ? <LockKeyhole size={10.5} className="text-ember-300" /> : null}
            </span>
          </div>
        </header>

        {/* Hero */}
        <section className="animate-fade-up mt-6">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 text-[13px] font-semibold text-mist">
                <span className="h-px w-6 bg-gradient-to-r from-ember-500 to-ember-500/0" />
                {greeting}，<span className="text-cream">{settings.profileName}</span>
              </div>
              <div className="mt-2 flex flex-wrap items-end gap-x-3 gap-y-1">
                <span className="font-mono text-[64px] font-extralight leading-[0.95] tracking-[-0.05em] text-cream font-tabular min-[1360px]:text-[80px]">
                  {clock.time}
                </span>
                {clock.suffix ? <span className="mb-2 font-mono text-[13px] font-semibold text-ember-400">{clock.suffix}</span> : null}
                <span className="mb-2 ml-1 inline-flex items-center gap-2 text-[12px] font-medium text-dim">
                  <span className="hidden h-1 w-1 rounded-full bg-ember-500/80 sm:block" />
                  {dateStr}
                </span>
              </div>
              <p className="mt-3 max-w-[460px] text-[13px] leading-relaxed text-mist/70">
                从一个问题、一个灵感，或一个网址开始。Ember 已经就绪，只等你落下第一笔。
              </p>
            </div>

            <div className="hidden items-stretch gap-2.5 pb-1 min-[1220px]:flex">
              {[
                { label: '标签页', value: wsTabCount },
                { label: '书签', value: bookmarks.length },
                { label: '历史', value: history.length },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="w-[94px] rounded-[18px] border border-white/[0.065] bg-white/[0.025] px-3.5 py-3 backdrop-blur-sm"
                >
                  <div className="font-mono text-[22px] font-medium leading-none tracking-[-0.02em] text-cream font-tabular">
                    {stat.value > 999 ? '999+' : stat.value}
                  </div>
                  <div className="mt-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-dim">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Hero search */}
          <form onSubmit={submitSearch} className="relative mt-6 max-w-[780px]">
            <div className="relative flex h-[60px] items-center rounded-[20px] border border-white/[0.09] bg-[#111116]/92 pl-2 pr-2 shadow-[0_26px_60px_-28px_rgba(0,0,0,0.85)] transition-all duration-200 focus-within:border-ember-500/55 focus-within:shadow-[0_0_0_4px_rgba(255,107,26,0.10),0_26px_60px_-26px_rgba(255,107,26,0.35)]">
              <Listbox value={engine.id} onChange={(id) => updateSettings({ searchEngineId: id })}>
                <div className="relative shrink-0">
                  <ListboxButton
                    className="flex h-11 items-center gap-2 rounded-[14px] border border-white/[0.07] bg-white/[0.035] pl-2 pr-2.5 text-left transition-colors hover:border-white/[0.14] hover:bg-white/[0.055] data-[open]:border-ember-500/40"
                    title="切换默认搜索引擎"
                  >
                    <EngineBadge engine={engine} size={26} />
                    <span className="hidden text-[12px] font-semibold text-cream sm:block">{engine.name}</span>
                    <ChevronDown size={13} className="text-dim" />
                  </ListboxButton>
                  <ListboxOptions
                    transition
                    className="ember-scroll absolute left-0 top-[calc(100%+8px)] z-50 max-h-[300px] w-[256px] overflow-y-auto rounded-[18px] border border-white/[0.085] bg-[#141419]/98 p-1.5 shadow-[0_26px_60px_-12px_rgba(0,0,0,0.8)] transition duration-150 ease-out data-[closed]:scale-95 data-[closed]:opacity-0"
                  >
                    {SEARCH_ENGINES.map((e) => (
                      <ListboxOption key={e.id} value={e.id} as={Fragment}>
                        {({ focus, selected }) => (
                          <li
                            className={cn(
                              'flex cursor-pointer items-center gap-2.5 rounded-[12px] px-2.5 py-2 text-[12px] transition-colors',
                              focus ? 'bg-ember-500/[0.13]' : '',
                            )}
                          >
                            <EngineBadge engine={e} size={24} />
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold text-cream">{e.name}</span>
                              <span className="mt-0.5 block truncate text-[10px] text-dim">{e.note}</span>
                            </span>
                            {selected ? <Check size={13.5} className="shrink-0 text-ember-400" /> : null}
                          </li>
                        )}
                      </ListboxOption>
                    ))}
                  </ListboxOptions>
                </div>
              </Listbox>

              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索互联网，或直接输入网址…"
                spellCheck={false}
                autoComplete="off"
                aria-label="搜索或输入网址"
                className="h-full min-w-0 flex-1 bg-transparent px-3.5 text-[15px] font-medium tracking-[0.002em] text-cream outline-none placeholder:font-normal placeholder:text-dim/85"
              />

              <button
                type="submit"
                disabled={!query.trim()}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-br from-ember-400 via-ember-500 to-ember-600 text-[#1b0c02] shadow-[0_12px_26px_-10px_rgba(255,107,26,0.7),inset_0_1px_0_rgba(255,255,255,0.3)] transition-all hover:brightness-110 active:scale-95 disabled:opacity-35 disabled:shadow-none"
                aria-label="搜索或访问"
                title="搜索或访问 (Enter)"
              >
                <ArrowUpRight size={19} strokeWidth={2.3} />
              </button>
            </div>
          </form>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 pl-1 text-[10.5px] text-dim">
            <span className="inline-flex items-center gap-1.5">
              <Search size={10.5} className="text-ember-400/80" />
              默认搜索引擎：<span className="font-medium text-mist/80">{engine.name}</span>
            </span>
            <span className="text-white/10">·</span>
            <span>{engine.note}</span>
            <span className="hidden text-white/10 sm:inline">·</span>
            <span className="hidden sm:inline">支持直接输入网址，Enter 立即前往</span>
          </div>
        </section>

        {/* Content grid */}
        <section className="animate-fade-up delay-2 mt-8 grid flex-1 grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Speed dials */}
          <div className="lg:col-span-8">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-baseline gap-2.5">
                <h2 className="text-[15px] font-bold tracking-[0.005em] text-cream">快捷访问</h2>
                <span className="font-mono text-[10px] text-dim">{shortcuts.length} 个站点</span>
              </div>
              <button
                type="button"
                onClick={() => setAddShortcutOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-white/[0.07] bg-white/[0.025] px-2.5 text-[11px] font-semibold text-mist transition-colors hover:border-ember-500/35 hover:bg-ember-500/[0.08] hover:text-ember-300"
              >
                <Plus size={12.5} />
                添加快捷方式
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 min-[1460px]:grid-cols-4">
              {shortcuts.map((s) => (
                <div
                  key={s.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => navigateInput(s.url)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigateInput(s.url);
                    }
                  }}
                  className="group relative flex h-[92px] cursor-pointer items-center gap-3 rounded-[18px] border border-white/[0.065] bg-white/[0.025] p-3.5 outline-none transition-all duration-200 hover:-translate-y-0.5 hover:border-ember-500/30 hover:bg-white/[0.045] hover:shadow-[0_20px_44px_-24px_rgba(255,107,26,0.55)] focus-visible:border-ember-500/50"
                  title={prettyUrl(s.url)}
                >
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_12px_22px_-12px_rgba(0,0,0,0.7)] transition-transform duration-200 group-hover:scale-[1.04]"
                    style={{ backgroundImage: 'linear-gradient(140deg, ' + s.from + ', ' + s.to + ')' }}
                  >
                    <DialGlyph icon={s.icon} size={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.5px] font-bold text-cream">{s.title}</div>
                    <div className="mt-0.5 truncate text-[10.5px] text-dim">{hostOf(s.url)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveShortcut(s);
                    }}
                    className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-black/45 text-mist opacity-0 backdrop-blur transition-all hover:bg-rose-500 hover:text-white group-hover:opacity-100"
                    title="移除快捷方式"
                    aria-label={'移除 ' + s.title}
                  >
                    <X size={10.5} strokeWidth={2.2} />
                  </button>
                </div>
              ))}

              {shortcuts.length < 12 ? (
                <button
                  type="button"
                  onClick={() => setAddShortcutOpen(true)}
                  className="group flex h-[92px] items-center gap-3 rounded-[18px] border border-dashed border-white/[0.1] bg-transparent p-3.5 text-left transition-all duration-200 hover:border-ember-500/40 hover:bg-ember-500/[0.045]"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-white/[0.08] bg-white/[0.025] text-dim transition-colors group-hover:border-ember-500/35 group-hover:text-ember-400">
                    <Plus size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] font-bold text-mist transition-colors group-hover:text-cream">添加快捷方式</span>
                    <span className="mt-0.5 block truncate text-[10.5px] text-dim">收藏常用站点到起始页</span>
                  </span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Continue browsing */}
          <div className="lg:col-span-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-baseline gap-2.5">
                <h2 className="text-[15px] font-bold tracking-[0.005em] text-cream">继续浏览</h2>
                <span className="font-mono text-[10px] text-dim">最近访问</span>
              </div>
              {history.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setActiveView('history')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-dim transition-colors hover:text-ember-300"
                >
                  全部
                  <ArrowUpRight size={12} />
                </button>
              ) : null}
            </div>

            {recent.length ? (
              <div className="flex flex-col gap-1 rounded-[20px] border border-white/[0.065] bg-white/[0.022] p-2">
                {recent.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => navigateInput(h.url)}
                    className="group flex items-center gap-3 rounded-[14px] px-2.5 py-2.5 text-left transition-colors hover:bg-white/[0.045]"
                  >
                    <Favicon url={h.url} title={h.title} size={32} roundedClass="rounded-[10px]" className="border border-white/[0.06] bg-white/[0.03] p-1.5" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-semibold text-cream">{h.title || hostOf(h.url)}</span>
                      <span className="mt-0.5 flex items-center gap-1.5 truncate text-[10.5px] text-dim">
                        <span className="truncate">{hostOf(h.url)}</span>
                        <span className="text-white/12">·</span>
                        <span className="shrink-0">{formatRelative(h.visitedAt, now.getTime())}</span>
                      </span>
                    </span>
                    <ArrowUpRight size={14} className="shrink-0 text-dim opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100 group-hover:text-ember-400" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex h-[184px] flex-col items-center justify-center rounded-[20px] border border-dashed border-white/[0.09] bg-white/[0.015] px-5 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-[14px] border border-white/[0.07] bg-white/[0.03] text-dim">
                  <Clock size={19} strokeWidth={1.7} />
                </div>
                <div className="mt-3 text-[12.5px] font-semibold text-mist">还没有访问记录</div>
                <div className="mt-1 text-[11px] leading-relaxed text-dim">打开一个网页后，它会安静地出现在这里。</div>
              </div>
            )}
          </div>
        </section>

        {/* Footer strip */}
        <footer className="animate-fade-up delay-3 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.055] pt-4">
          <div className="flex items-center gap-2.5 text-[11px] text-mist/65">
            <Flame size={13} className="shrink-0 text-ember-400" />
            <span>保持好奇，是抵达新世界最快的方式。</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10.5px] text-dim">
            <span className="inline-flex items-center gap-1.5">
              <span className="kbd !h-[18px] !px-1.5 !text-[9px]">{formatShortcut('mod+K')}</span> 命令面板
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="kbd !h-[18px] !px-1.5 !text-[9px]">{formatShortcut('mod+L')}</span> 地址栏
            </span>
            <span className="hidden items-center gap-1.5 sm:inline-flex">
              <History size={11} />
              本地优先 · 无遥测
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
