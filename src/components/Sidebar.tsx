import { useEffect, useState, type DragEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { Menu, MenuButton, MenuItems, MenuItem } from '@headlessui/react';
import {
  Bookmark,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  Ellipsis,
  ExternalLink,
  History,
  Layers,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useBrowser, selectActiveWorkspace } from '@/store/browser';
import { useUI } from '@/store/ui';
import { TabItem } from '@/components/TabItem';
import { Favicon } from '@/components/Favicon';
import { cn } from '@/lib/cn';
import { formatShortcut } from '@/lib/shortcuts';
import { prettyUrl } from '@/lib/url';
import { copyText } from '@/lib/clipboard';

interface ContextState {
  x: number;
  y: number;
  tabId: string;
}

const FOOTER_VIEWS = [
  { view: 'history', label: '历史', icon: History },
  { view: 'bookmarks', label: '书签', icon: Bookmark },
  { view: 'downloads', label: '下载', icon: Download },
  { view: 'settings', label: '设置', icon: Settings },
] as const;

export function Sidebar() {
  const collapsed = useUI((s) => s.sidebarCollapsed);
  const activeWs = useBrowser(selectActiveWorkspace);
  const tabs = useBrowser((s) => s.tabs);
  const bookmarks = useBrowser((s) => s.bookmarks);
  const downloads = useBrowser((s) => s.downloads);
  const activeView = useBrowser((s) => s.activeView);
  const workspaces = useBrowser((s) => s.workspaces);

  const activateTab = useBrowser((s) => s.activateTab);
  const closeTab = useBrowser((s) => s.closeTab);
  const closeOtherTabs = useBrowser((s) => s.closeOtherTabs);
  const duplicateTab = useBrowser((s) => s.duplicateTab);
  const reopenClosedTab = useBrowser((s) => s.reopenClosedTab);
  const reorderTab = useBrowser((s) => s.reorderTab);
  const reloadTab = useBrowser((s) => s.reloadTab);
  const toggleBookmark = useBrowser((s) => s.toggleBookmark);
  const deleteWorkspace = useBrowser((s) => s.deleteWorkspace);
  const navigateInput = useBrowser((s) => s.navigateInput);
  const setActiveView = useBrowser((s) => s.setActiveView);

  const setWorkspaceDialogOpen = useUI((s) => s.setWorkspaceDialogOpen);
  const pushToast = useUI((s) => s.pushToast);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [ctx, setCtx] = useState<ContextState | null>(null);

  useEffect(() => {
    if (!ctx) return;
    const close = () => setCtx(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('blur', close);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('blur', close);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [ctx]);

  const ws = activeWs;

  const openNewTab = () => {
    useBrowser.getState().openNewTab({ focusOmnibox: true });
  };

  const handleDragStart = (e: DragEvent<HTMLDivElement>, tabId: string) => {
    setDraggingId(tabId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', tabId);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>, targetId: string) => {
    if (!draggingId || draggingId === targetId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropTargetId !== targetId) setDropTargetId(targetId);
  };

  const finishDrag = () => {
    setDraggingId(null);
    setDropTargetId(null);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>, targetId: string) => {
    e.preventDefault();
    if (!draggingId || draggingId === targetId) {
      finishDrag();
      return;
    }
    const from = ws.tabIds.indexOf(draggingId);
    const to = ws.tabIds.indexOf(targetId);
    if (from >= 0 && to >= 0) reorderTab(ws.id, from, to);
    finishDrag();
  };

  const handleDropAtEnd = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!draggingId) return;
    const from = ws.tabIds.indexOf(draggingId);
    const to = ws.tabIds.length - 1;
    if (from >= 0 && to >= 0 && from !== to) reorderTab(ws.id, from, to);
    finishDrag();
  };

  const activeDownloads = downloads.filter((d) => d.state === 'downloading').length;
  const quickBookmarks = bookmarks.slice(0, 3);
  const ctxTab = ctx ? tabs[ctx.tabId] : null;

  const openUrl = (url: string) => {
    navigateInput(url);
  };

  const copyLink = async (url: string) => {
    if (!url) return;
    const ok = await copyText(url);
    pushToast(ok ? '链接已复制' : '复制失败', ok ? 'success' : 'error');
  };

  const menuLeft = ctx ? Math.min(Math.max(60, ctx.x), 86) : 0;
  const menuTop = ctx ? Math.min(Math.max(12, ctx.y), Math.max(12, window.innerHeight - 344)) : 0;

  return (
    <aside
      className={cn(
        'ember-sidebar relative z-20 h-full shrink-0 select-none overflow-hidden border-r border-white/[0.055] bg-[#0B0B0E] transition-[width,opacity] duration-200 ease-out',
        collapsed ? 'w-0 border-r-0 opacity-0' : 'w-[264px] opacity-100',
      )}
    >
      <div className="flex h-full w-[264px] flex-col">
        {/* Workspace header — 36px, aligned with the titlebar */}
        <div className="flex h-9 shrink-0 items-center justify-between pl-4 pr-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[7px] text-[10.5px] font-bold"
              style={{
                color: ws.color,
                backgroundImage: 'linear-gradient(150deg, ' + ws.color + '2E, ' + ws.color + '10)',
                border: '1px solid ' + ws.color + '38',
              }}
            >
              <span className="font-cjk leading-none">{ws.glyph}</span>
            </span>
            <span className="truncate text-[13px] font-bold tracking-[0.005em] text-cream">{ws.name}</span>
            {ws.private ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-ember-500/25 bg-ember-500/[0.09] px-1.5 py-0.5 text-[9.5px] font-semibold text-ember-300">
                <Lock size={8.5} strokeWidth={2.4} />
                私密
              </span>
            ) : null}
          </div>

          <Menu as="div" className="relative">
            {({ open }) => (
              <>
                <MenuButton
                  className="icon-btn !h-7 !w-7"
                  aria-label="工作区菜单"
                  title="工作区菜单"
                >
                  <Ellipsis size={16} strokeWidth={1.9} />
                </MenuButton>
                <MenuItems
                  transition
                  className={cn(
                    'menu-panel right-0 top-8 w-[214px] origin-top-right transition duration-150 ease-out',
                    'data-[closed]:scale-95 data-[closed]:opacity-0',
                    open ? '' : '',
                  )}
                >
                  <MenuItem>
                    {({ focus }) => (
                      <button
                        type="button"
                        onClick={() => setWorkspaceDialogOpen(true, null)}
                        className={cn('menu-item', focus && '!bg-ember-500/[0.13] !text-[#fff3e6]')}
                      >
                        <Plus size={15} className="menu-icon text-dim" />
                        新建工作区
                      </button>
                    )}
                  </MenuItem>
                  <MenuItem>
                    {({ focus }) => (
                      <button
                        type="button"
                        onClick={() => setWorkspaceDialogOpen(true, ws.id)}
                        className={cn('menu-item', focus && '!bg-ember-500/[0.13] !text-[#fff3e6]')}
                      >
                        <Pencil size={14.5} className="menu-icon text-dim" />
                        重命名与外观
                      </button>
                    )}
                  </MenuItem>
                  <div className="menu-sep" />
                  <MenuItem disabled={workspaces.length <= 1}>
                    {({ focus, disabled }) => (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => deleteWorkspace(ws.id)}
                        className={cn(
                          'menu-item',
                          focus && !disabled && '!bg-ember-500/[0.13] !text-[#fff3e6]',
                          disabled && 'cursor-not-allowed opacity-35',
                        )}
                      >
                        <Trash2 size={14.5} className="menu-icon text-dim" />
                        删除工作区
                      </button>
                    )}
                  </MenuItem>
                </MenuItems>
              </>
            )}
          </Menu>
        </div>

        {/* New tab */}
        <div className="px-3 pt-2">
          <button
            type="button"
            onClick={openNewTab}
            className="group flex h-10 w-full items-center gap-2.5 rounded-[13px] border border-white/[0.065] bg-white/[0.028] px-3 text-[12.5px] font-semibold text-mist transition-all duration-150 hover:border-ember-500/35 hover:bg-ember-500/[0.075] hover:text-cream"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-ember-500/[0.13] text-ember-400 transition-colors group-hover:bg-ember-500 group-hover:text-[#190b02]">
              <Plus size={14.5} strokeWidth={2.2} />
            </span>
            <span className="flex-1 text-left">新建标签页</span>
            <span className="kbd !h-[18px] !px-1.5 !text-[9px]">{formatShortcut('mod+T')}</span>
          </button>
        </div>

        {/* Tabs */}
        <div className="mt-3.5 flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center justify-between px-4 pb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-dim">标签页</span>
            <span className="font-mono text-[10px] font-medium tabular-nums text-dim/80">{ws.tabIds.length}</span>
          </div>

          <div className="ember-scroll min-h-0 flex-1 overflow-y-auto px-2.5 pb-2">
            <div className="flex flex-col gap-1" role="tablist" aria-label="标签页列表">
              {ws.tabIds.map((tabId) => {
                const tab = tabs[tabId];
                if (!tab) return null;
                return (
                  <TabItem
                    key={tab.id}
                    tab={tab}
                    active={ws.activeTabId === tab.id}
                    isPrivate={ws.private}
                    dragging={draggingId === tab.id}
                    dropTarget={dropTargetId === tab.id}
                    onActivate={() => activateTab(tab.id)}
                    onClose={() => closeTab(tab.id)}
                    onAuxClick={() => closeTab(tab.id)}
                    onContextMenu={(e) => setCtx({ x: e.clientX, y: e.clientY, tabId: tab.id })}
                    onDragStart={(e) => handleDragStart(e, tab.id)}
                    onDragOver={(e) => handleDragOver(e, tab.id)}
                    onDragLeave={() => setDropTargetId((cur) => (cur === tab.id ? null : cur))}
                    onDrop={(e) => handleDrop(e, tab.id)}
                    onDragEnd={finishDrag}
                  />
                );
              })}
              {draggingId ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    setDropTargetId('__end__');
                  }}
                  onDrop={handleDropAtEnd}
                  className={cn(
                    'flex h-9 items-center justify-center rounded-xl border border-dashed text-[10.5px] transition-colors',
                    dropTargetId === '__end__'
                      ? 'border-ember-500/60 bg-ember-500/[0.1] text-ember-300'
                      : 'border-white/[0.08] text-dim',
                  )}
                >
                  移到列表末尾
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Quick bookmarks */}
        <div className="shrink-0 px-3 pb-2">
          <div className="mb-1 flex items-center justify-between px-1">
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-dim">书签</span>
            {bookmarks.length > 0 ? (
              <button
                type="button"
                onClick={() => setActiveView('bookmarks')}
                className="text-[10.5px] font-medium text-dim transition-colors hover:text-ember-400"
              >
                全部 {bookmarks.length}
              </button>
            ) : null}
          </div>
          {quickBookmarks.length ? (
            <div className="flex flex-col gap-0.5">
              {quickBookmarks.map((bm) => (
                <button
                  key={bm.id}
                  type="button"
                  onClick={() => openUrl(bm.url)}
                  className="group flex h-[30px] w-full items-center gap-2.5 rounded-[9px] px-2 text-left text-[11.5px] text-mist/80 transition-colors hover:bg-white/[0.045] hover:text-cream"
                  title={bm.title + ' — ' + prettyUrl(bm.url)}
                >
                  <Favicon url={bm.url} title={bm.title} size={15} roundedClass="rounded-[4px]" />
                  <span className="min-w-0 flex-1 truncate">{bm.title}</span>
                  <ExternalLink size={11.5} className="shrink-0 text-dim opacity-0 transition-opacity group-hover:opacity-100" />
                </button>
              ))}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setActiveView('bookmarks')}
              className="flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.08] text-[11px] text-dim transition-colors hover:border-ember-500/35 hover:text-ember-300"
            >
              <BookmarkPlus size={13} />
              收藏网页后在这里快速打开
            </button>
          )}
        </div>

        {/* Footer navigation */}
        <div className="shrink-0 border-t border-white/[0.055] p-2.5">
          <div className="grid grid-cols-4 gap-1">
            {FOOTER_VIEWS.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.view;
              return (
                <button
                  key={item.view}
                  type="button"
                  onClick={() => setActiveView(active ? 'browser' : item.view)}
                  className={cn(
                    'relative flex h-[52px] flex-col items-center justify-center gap-1.5 rounded-xl text-[10px] font-semibold transition-all duration-150',
                    active
                      ? 'bg-ember-500/[0.12] text-ember-300 shadow-[inset_0_0_0_1px_rgba(255,107,26,0.22)]'
                      : 'text-mist/65 hover:bg-white/[0.045] hover:text-cream',
                  )}
                  aria-pressed={active}
                >
                  <span className="relative">
                    <Icon size={17} strokeWidth={1.8} />
                    {item.view === 'downloads' && activeDownloads > 0 ? (
                      <span className="ember-dot-pulse absolute -right-1.5 -top-1 h-1.5 w-1.5 rounded-full bg-ember-500" />
                    ) : null}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tab context menu — kept inside the sidebar column so it never needs to cover native webviews */}
      {ctx && ctxTab
        ? createPortal(
            <div className="fixed inset-0 z-[140]" onMouseDown={() => setCtx(null)} onContextMenu={(e) => { e.preventDefault(); setCtx(null); }}>
              <div
                className="menu-panel animate-fade-in fixed w-[226px]"
                style={{ left: menuLeft, top: menuTop }}
                onMouseDown={(e) => e.stopPropagation()}
                role="menu"
              >
                <button type="button" className="menu-item" onClick={() => { reloadTab(ctxTab.id); setCtx(null); }}>
                  <RefreshCw size={14.5} className="menu-icon text-dim" />
                  <span className="flex-1">刷新页面</span>
                  <span className="kbd !h-[18px] !px-1.5 !text-[9px]">{formatShortcut('mod+R')}</span>
                </button>
                <button type="button" className="menu-item" onClick={() => { duplicateTab(ctxTab.id); setCtx(null); }}>
                  <Copy size={14.5} className="menu-icon text-dim" />
                  复制标签页
                </button>
                <button
                  type="button"
                  className={cn('menu-item', !ctxTab.url && 'pointer-events-none opacity-35')}
                  onClick={() => { if (ctxTab.url) void copyLink(ctxTab.url); setCtx(null); }}
                >
                  <ExternalLink size={14.5} className="menu-icon text-dim" />
                  复制链接
                </button>
                <button
                  type="button"
                  className={cn('menu-item', !ctxTab.url && 'pointer-events-none opacity-35')}
                  onClick={() => { if (ctxTab.url) toggleBookmark(ctxTab.id); setCtx(null); }}
                >
                  <Bookmark size={14.5} className="menu-icon text-dim" />
                  {bookmarks.some((b) => b.url === ctxTab.url) ? '取消收藏' : '收藏此页'}
                </button>
                <div className="menu-sep" />
                <button type="button" className="menu-item" onClick={() => { reopenClosedTab(); setCtx(null); }}>
                  <History size={14.5} className="menu-icon text-dim" />
                  <span className="flex-1">恢复已关闭标签页</span>
                  <span className="kbd !h-[18px] !px-1.5 !text-[9px]">{formatShortcut('mod+Shift+T')}</span>
                </button>
                <div className="menu-sep" />
                <button type="button" className="menu-item" onClick={() => { closeTab(ctxTab.id); setCtx(null); }}>
                  <X size={14.5} className="menu-icon text-dim" />
                  <span className="flex-1">关闭标签页</span>
                  <span className="kbd !h-[18px] !px-1.5 !text-[9px]">{formatShortcut('mod+W')}</span>
                </button>
                <button
                  type="button"
                  disabled={ws.tabIds.length <= 1}
                  className={cn('menu-item', ws.tabIds.length <= 1 && 'pointer-events-none opacity-35')}
                  onClick={() => { closeOtherTabs(ctxTab.id); setCtx(null); }}
                >
                  <XCircle size={14.5} className="menu-icon text-dim" />
                  关闭其他标签页
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </aside>
  );
}
