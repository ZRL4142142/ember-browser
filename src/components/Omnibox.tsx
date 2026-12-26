import { useEffect, useMemo, useRef, useState } from 'react';
import { useOcclude } from '@/lib/occlude';
import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import {
  ArrowUpRight,
  Bookmark,
  Clock,
  Code2,
  Command,
  Copy,
  Globe,
  History,
  LockKeyhole,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  TriangleAlert,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useBrowser, selectActiveTab } from '@/store/browser';
import { useUI } from '@/store/ui';
import { getSearchEngine } from '@/lib/constants';
import { buildSuggestions } from '@/lib/suggestions';
import {
  hostOf,
  isLikelyUrlInput,
  normalizeInput,
  prettyUrl,
  titleForUrl,
} from '@/lib/url';
import { runCommand } from '@/lib/commands';
import { engine, inTauri } from '@/lib/engine';
import { copyText } from '@/lib/clipboard';
import { cn } from '@/lib/cn';
import { Occlude } from '@/components/Occlude';
import { Favicon } from '@/components/Favicon';
import type { Suggestion, Tab } from '@/types';

function suggestionIcon(s: Suggestion, engineColor: string, engineShort: string) {
  if (s.kind === 'search') {
    return (
      <span
        className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[7px] text-[10.5px] font-extrabold"
        style={{ color: engineColor, background: engineColor + '1F', border: '1px solid ' + engineColor + '3A' }}
      >
        {engineShort}
      </span>
    );
  }
  if (s.kind === 'command') {
    return (
      <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[7px] border border-white/[0.07] bg-white/[0.04] text-ember-300">
        <Command size={12.5} />
      </span>
    );
  }
  if ((s.kind === 'navigate' || s.kind === 'history' || s.kind === 'bookmark') && s.faviconUrl) {
    return <Favicon url={s.url ?? ''} title={s.title} size={20} roundedClass="rounded-[6px]" />;
  }
  const Icon = s.kind === 'history' ? Clock : s.kind === 'bookmark' ? Bookmark : s.kind === 'navigate' ? ArrowUpRight : Globe;
  return (
    <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[7px] border border-white/[0.07] bg-white/[0.04] text-mist">
      <Icon size={12.5} />
    </span>
  );
}

interface SitePanelProps {
  tab: Tab;
  bookmarked: boolean;
  close: () => void;
}

function SitePanelContent({ tab, bookmarked, close }: SitePanelProps) {
  const toggleBookmark = useBrowser((s) => s.toggleBookmark);
  const zoomStep = useBrowser((s) => s.zoomStep);
  const pushToast = useUI((s) => s.pushToast);

  let secure = false;
  let scheme = 'HTTP';
  try {
    const u = new URL(tab.url);
    secure = u.protocol === 'https:';
    scheme = u.protocol.replace(':', '').toUpperCase();
  } catch {
    /* ignore */
  }

  return (
    <div className="p-4">
      <div className="flex items-start gap-3">
        <div
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border',
            secure
              ? 'border-emerald-500/20 bg-emerald-500/[0.09] text-emerald-400'
              : 'border-amber-500/25 bg-amber-500/[0.09] text-amber-400',
          )}
        >
          {secure ? <ShieldCheck size={19} /> : <ShieldAlert size={19} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-bold text-cream">{secure ? '连接安全' : '连接不安全'}</span>
            <span
              className={cn(
                'rounded-md px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wider',
                secure ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-300',
              )}
            >
              {scheme}
            </span>
          </div>
          <div className="mt-1 break-all text-[11.5px] leading-relaxed text-mist/80">{prettyUrl(tab.url)}</div>
        </div>
      </div>

      <div className="mt-3.5 flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
        <div>
          <div className="text-[12px] font-semibold text-cream">页面缩放</div>
          <div className="mt-0.5 text-[10.5px] text-dim">仅作用于当前标签页</div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              zoomStep(-1);
              close();
            }}
            className="icon-btn !h-7 !w-7"
            title="缩小"
          >
            <ZoomOut size={14} />
          </button>
          <button
            type="button"
            onClick={() => {
              zoomStep(0);
              close();
            }}
            className="h-7 min-w-[52px] rounded-lg border border-white/[0.07] bg-white/[0.035] px-2 font-mono text-[11.5px] text-cream transition-colors hover:border-ember-500/40"
            title="重置为 100%"
          >
            {Math.round(tab.zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => {
              zoomStep(1);
              close();
            }}
            className="icon-btn !h-7 !w-7"
            title="放大"
          >
            <ZoomIn size={14} />
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          className="btn-ghost !h-9 !rounded-[11px] !px-3 !text-[12px]"
          onClick={() => {
            toggleBookmark(tab.id);
            close();
          }}
        >
          <Star size={13.5} className={bookmarked ? 'fill-ember-400 text-ember-400' : ''} />
          {bookmarked ? '取消收藏' : '收藏此页'}
        </button>
        <button
          type="button"
          className="btn-ghost !h-9 !rounded-[11px] !px-3 !text-[12px]"
          onClick={async () => {
            const ok = await copyText(tab.url);
            pushToast(ok ? '链接已复制' : '复制失败', ok ? 'success' : 'error');
            close();
          }}
        >
          <Copy size={13.5} />
          复制网址
        </button>
      </div>

      <div className="mt-3.5 flex items-center justify-between border-t border-white/[0.06] pt-3 text-[10.5px] text-dim">
        <span>{inTauri() ? '由系统原生 WebView 渲染' : '浏览器预览模式（iframe 渲染）'}</span>
        <button
          type="button"
          onClick={() => {
            close();
            if (tab.native && inTauri()) {
              void engine.openDevtools(tab.id).catch(() => pushToast('无法打开开发者工具', 'error'));
            } else {
              pushToast('当前环境不支持开发者工具', 'info');
            }
          }}
          className="inline-flex items-center gap-1 font-medium text-mist transition-colors hover:text-ember-300"
        >
          <Code2 size={12} />
          开发者工具
        </button>
      </div>
    </div>
  );
}

export function Omnibox() {
  const activeTab = useBrowser(selectActiveTab);
  const history = useBrowser((s) => s.history);
  const bookmarks = useBrowser((s) => s.bookmarks);
  const settings = useBrowser((s) => s.settings);
  const focusNonce = useUI((s) => s.focusOmniboxNonce);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);

  const engineCfg = getSearchEngine(settings.searchEngineId);

  const suggestions = useMemo(
    () => buildSuggestions(draft, { history, bookmarks, engine: engineCfg }, activeTab),
    [draft, history, bookmarks, engineCfg, activeTab],
  );

  const showDropdown = focused && open && suggestions.length > 0;
  useOcclude(showDropdown);

  const activeId = activeTab?.id ?? '';
  const activeUrl = activeTab?.url ?? '';

  // Ctrl/Cmd+L：聚焦地址栏并全选当前网址（不主动展开下拉）
  useEffect(() => {
    if (focusNonce === 0) return;
    const el = inputRef.current;
    if (!el) return;
    const tab = selectActiveTab(useBrowser.getState());
    setDraft(tab?.url ?? '');
    setOpen(false);
    setHighlight(-1);
    el.focus();
    void engine.focusMain();
    requestAnimationFrame(() => {
      el.select();
    });
  }, [focusNonce]);

  // 切换标签页或网址变化时同步输入框
  useEffect(() => {
    const el = inputRef.current;
    if (el && document.activeElement === el) {
      const tab = selectActiveTab(useBrowser.getState());
      setDraft(tab?.url ?? '');
    }
    setOpen(false);
    setHighlight(-1);
  }, [activeId, activeUrl]);

  useEffect(() => {
    if (!showDropdown || highlight < 0) return;
    const node = listRef.current?.querySelector('[data-idx="' + highlight + '"]');
    if (node && typeof (node as HTMLElement).scrollIntoView === 'function') {
      (node as HTMLElement).scrollIntoView({ block: 'nearest' });
    }
  }, [highlight, showDropdown]);

  const closeSuggestions = (blur = false) => {
    setOpen(false);
    setHighlight(-1);
    if (blur) {
      setFocused(false);
      inputRef.current?.blur();
    }
  };

  const goToUrl = (url: string) => {
    closeSuggestions(true);
    const st = useBrowser.getState();
    const tab = selectActiveTab(st);
    if (tab) st.navigateToUrl(tab.id, url);
    else st.createTab({ url });
  };

  const commitDraft = () => {
    const url = normalizeInput(draft, engineCfg);
    if (!url) return;
    goToUrl(url);
  };

  const executeSuggestion = (s: Suggestion) => {
    if (s.kind === 'command' && s.command) {
      closeSuggestions(true);
      runCommand(s.command);
      return;
    }
    if (s.url) goToUrl(s.url);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlight(suggestions.length ? 0 : -1);
      } else if (suggestions.length) {
        setHighlight((h) => (h + 1) % suggestions.length);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlight(suggestions.length ? suggestions.length - 1 : -1);
      } else if (suggestions.length) {
        setHighlight((h) => (h - 1 + suggestions.length) % suggestions.length);
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (showDropdown && highlight >= 0 && suggestions[highlight]) executeSuggestion(suggestions[highlight]);
      else commitDraft();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (open) {
        setOpen(false);
        setHighlight(-1);
      } else {
        setDraft(activeUrl);
        closeSuggestions(true);
      }
    }
  };

  const displayValue = focused ? draft : activeUrl ? prettyUrl(activeUrl) : '';
  const bookmarked = Boolean(activeUrl && bookmarks.some((b) => b.url === activeUrl));
  const draftIsUrl = isLikelyUrlInput(draft, engineCfg);
  const showEngineBadge = focused && (!draft || !draftIsUrl);

  let secure = false;
  try {
    secure = activeUrl ? new URL(activeUrl).protocol === 'https:' : false;
  } catch {
    secure = false;
  }

  return (
    <div className="relative min-w-0 flex-1">
      <div
        className={cn(
          'relative flex h-10 items-center gap-2 rounded-[15px] border border-white/[0.075] bg-[#111116]/92 pl-2.5 pr-1.5 transition-all duration-200',
          'hover:border-white/[0.13] hover:bg-[#131318]',
          'focus-within:border-ember-500/50 focus-within:bg-[#141419] focus-within:shadow-[0_0_0_3px_rgba(255,107,26,0.10),0_14px_34px_-18px_rgba(255,107,26,0.45)]',
        )}
        onMouseDown={(e) => {
          const target = e.target as HTMLElement;
          if (!target.closest('button, input')) {
            e.preventDefault();
            inputRef.current?.focus();
          }
        }}
      >
        {/* Leading indicator */}
        <span className="flex h-6 w-6 shrink-0 items-center justify-center">
          {!focused && activeUrl ? (
            secure ? (
              <LockKeyhole size={14.5} strokeWidth={2} className="text-ember-400" />
            ) : (
              <TriangleAlert size={15} strokeWidth={2} className="text-amber-400" />
            )
          ) : showEngineBadge ? (
            <span
              className="flex h-[21px] w-[21px] items-center justify-center rounded-[7px] text-[10.5px] font-extrabold leading-none"
              style={{ color: engineCfg.color, background: engineCfg.color + '1C', border: '1px solid ' + engineCfg.color + '38' }}
              title={'当前搜索引擎：' + engineCfg.name}
            >
              {engineCfg.short}
            </span>
          ) : draft && draftIsUrl ? (
            <Globe size={15} strokeWidth={1.9} className="text-ember-400" />
          ) : (
            <Search size={15} strokeWidth={1.9} className="text-ember-400/80" />
          )}
        </span>

        <input
          ref={inputRef}
          type="text"
          value={displayValue}
          onChange={(e) => {
            setDraft(e.target.value);
            setOpen(true);
            setHighlight(-1);
          }}
          onFocus={() => {
            const tab = selectActiveTab(useBrowser.getState());
            setFocused(true);
            setDraft(tab?.url ?? '');
            setOpen(false);
            setHighlight(-1);
            requestAnimationFrame(() => inputRef.current?.select());
          }}
          onBlur={() => {
            setFocused(false);
            setOpen(false);
            setHighlight(-1);
          }}
          onKeyDown={handleKeyDown}
          placeholder="搜索互联网，或输入网址"
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          aria-label="地址栏与搜索栏"
          aria-expanded={showDropdown}
          role="combobox"
          className="h-full min-w-0 flex-1 bg-transparent pr-1 text-[13.5px] font-medium tracking-[0.003em] text-cream outline-none placeholder:font-normal placeholder:text-dim/90"
        />

        {/* Bookmark star */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (activeTab) useBrowser.getState().toggleBookmark(activeTab.id);
          }}
          disabled={!activeUrl}
          className={cn(
            'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors',
            !activeUrl && 'opacity-25',
            bookmarked ? 'text-ember-400 hover:bg-ember-500/10' : 'text-dim hover:bg-white/[0.06] hover:text-ember-300',
          )}
          aria-label={bookmarked ? '取消收藏' : '收藏此页'}
          title={bookmarked ? '取消收藏' : '收藏此页 (' + (bookmarked ? '' : 'Ctrl D') + ')'}
        >
          <Star size={15} strokeWidth={1.9} className={bookmarked ? 'fill-ember-400' : ''} />
        </button>

        {activeUrl ? (
          <Popover className="relative flex shrink-0 items-center">
            {({ open: popOpen, close }) => (
              <>
                <Occlude active={popOpen} />
                <PopoverButton
                  onMouseDown={(e) => e.preventDefault()}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-dim transition-colors hover:bg-white/[0.06] hover:text-cream data-[open]:bg-white/[0.07] data-[open]:text-cream"
                  aria-label="站点信息"
                  title="站点信息"
                >
                  {secure ? <ShieldCheck size={16} strokeWidth={1.8} /> : <ShieldAlert size={16} strokeWidth={1.8} />}
                </PopoverButton>
                <PopoverPanel
                  transition
                  className="absolute right-0 top-[calc(100%+16px)] z-[130] w-[356px] origin-top-right overflow-hidden rounded-[20px] border border-white/[0.085] bg-[#111116]/98 shadow-[0_28px_70px_-12px_rgba(0,0,0,0.8)] transition duration-150 ease-out data-[closed]:scale-95 data-[closed]:opacity-0"
                >
                  {activeTab ? <SitePanelContent tab={activeTab} bookmarked={bookmarked} close={close} /> : null}
                </PopoverPanel>
              </>
            )}
          </Popover>
        ) : null}
      </div>

      {showDropdown ? (
        <div
          className="ember-omnibox-panel animate-dropdown-in absolute left-0 right-0 top-[calc(100%+8px)] z-[125] overflow-hidden rounded-[20px] border border-white/[0.085] bg-[#111116]/98 shadow-[0_30px_80px_-14px_rgba(0,0,0,0.82),0_0_0_1px_rgba(255,107,26,0.05)]"
          onMouseDown={(e) => e.preventDefault()}
        >
          <div ref={listRef} className="ember-scroll max-h-[372px] overflow-y-auto p-1.5" role="listbox" aria-label="地址栏建议">
            {suggestions.map((s, idx) => {
              const active = idx === highlight;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  data-idx={idx}
                  onMouseEnter={() => setHighlight(idx)}
                  onClick={() => executeSuggestion(s)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-[12px] px-3 py-2.5 text-left transition-colors',
                    active ? 'bg-ember-500/[0.14] shadow-[inset_0_0_0_1px_rgba(255,107,26,0.22)]' : 'hover:bg-white/[0.035]',
                  )}
                >
                  {suggestionIcon(s, engineCfg.color, engineCfg.short)}
                  <span className="min-w-0 flex-1">
                    <span className={cn('block truncate text-[13px] font-semibold leading-5', active ? 'text-[#fff3e6]' : 'text-cream')}>
                      {s.kind === 'search' ? '搜索 “' + s.title + '”' : s.title}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] leading-4 text-mist/65">{s.subtitle}</span>
                  </span>
                  {s.badge ? (
                    <span className="shrink-0 rounded-md border border-white/[0.07] bg-white/[0.035] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-dim">
                      {s.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between border-t border-white/[0.06] bg-white/[0.018] px-4 py-2 text-[10px] text-dim">
            <span className="flex items-center gap-2">
              <span><span className="kbd !h-[17px] !px-1 !text-[9px]">↑</span> <span className="kbd !h-[17px] !px-1 !text-[9px]">↓</span> 选择</span>
              <span><span className="kbd !h-[17px] !px-1.5 !text-[9px]">Enter</span> 打开</span>
              <span><span className="kbd !h-[17px] !px-1.5 !text-[9px]">Esc</span> 关闭</span>
            </span>
            <span className="flex items-center gap-1.5 text-dim/75">
              <LockKeyhole size={9.5} />
              建议仅在本机生成
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

