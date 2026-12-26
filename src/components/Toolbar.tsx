import { Menu, MenuButton, MenuItems, MenuItem } from '@headlessui/react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Code2,
  Download,
  History,
  Keyboard,
  Layers,
  MoreHorizontal,
  Plus,
  RotateCw,
  Settings,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useBrowser, selectActiveTab } from '@/store/browser';
import { useUI } from '@/store/ui';
import { Omnibox } from '@/components/Omnibox';
import { FindBar } from '@/components/FindBar';
import { Occlude } from '@/components/Occlude';
import { runCommand } from '@/lib/commands';
import { formatShortcut } from '@/lib/shortcuts';
import { cn } from '@/lib/cn';

function ToolbarMenuItem({
  icon,
  label,
  shortcut,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  shortcut?: string;
  onClick: () => void;
}) {
  return (
    <MenuItem>
      {({ focus }) => (
        <button
          type="button"
          onClick={onClick}
          className={cn('menu-item', focus && '!bg-ember-500/[0.13] !text-[#fff3e6]')}
        >
          <span className={cn('menu-icon flex h-5 w-5 items-center justify-center text-dim', focus && '!text-ember-400')}>{icon}</span>
          <span className="flex-1">{label}</span>
          {shortcut ? <span className="kbd !h-[18px] !px-1.5 !text-[9px]">{formatShortcut(shortcut)}</span> : null}
        </button>
      )}
    </MenuItem>
  );
}

export function Toolbar() {
  const activeTab = useBrowser(selectActiveTab);
  const downloads = useBrowser((s) => s.downloads);
  const findOpen = useUI((s) => s.findOpen);
  const goBack = useBrowser((s) => s.goBack);
  const goForward = useBrowser((s) => s.goForward);
  const reloadTab = useBrowser((s) => s.reloadTab);
  const stopLoading = useBrowser((s) => s.stopLoading);
  const zoomStep = useBrowser((s) => s.zoomStep);
  const setActiveView = useBrowser((s) => s.setActiveView);

  const canBack = Boolean(activeTab && activeTab.historyIndex > 0);
  const canForward = Boolean(activeTab && activeTab.historyIndex < activeTab.history.length - 1);
  const activeDownloads = downloads.filter((d) => d.state === 'downloading').length;
  const loading = Boolean(activeTab?.isLoading && activeTab.url);
  const zoom = activeTab?.zoom ?? 1;

  return (
    <div className="ember-toolbar relative z-40 flex h-[60px] shrink-0 select-none items-center gap-1.5 px-3">
      {/* Navigation controls */}
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={goBack}
          disabled={!canBack}
          className="icon-btn !h-9 !w-9 !rounded-xl"
          title={'后退 (' + formatShortcut('mod+[') + ')'}
          aria-label="后退"
        >
          <ChevronLeft size={19} strokeWidth={1.9} />
        </button>
        <button
          type="button"
          onClick={goForward}
          disabled={!canForward}
          className="icon-btn !h-9 !w-9 !rounded-xl"
          title={'前进 (' + formatShortcut('mod+]') + ')'}
          aria-label="前进"
        >
          <ChevronRight size={19} strokeWidth={1.9} />
        </button>
        <button
          type="button"
          onClick={() => {
            if (!activeTab) return;
            if (loading) stopLoading(activeTab.id);
            else reloadTab(activeTab.id);
          }}
          disabled={!activeTab || !activeTab.url}
          className={cn('icon-btn !h-9 !w-9 !rounded-xl', loading && '!text-ember-400')}
          title={loading ? '停止加载 (Esc)' : '刷新 (' + formatShortcut('mod+R') + ')'}
          aria-label={loading ? '停止加载' : '刷新'}
        >
          {loading ? <X size={16.5} strokeWidth={2} /> : <RotateCw size={15.5} strokeWidth={2} />}
        </button>
      </div>

      <Omnibox />

      {/* Right controls */}
      <div className="flex shrink-0 items-center gap-0.5 pl-0.5">
        {zoom !== 1 ? (
          <button
            type="button"
            onClick={() => zoomStep(0)}
            className="mr-1 hidden h-8 items-center gap-1 rounded-[10px] border border-ember-500/25 bg-ember-500/[0.09] px-2 font-mono text-[11px] font-semibold text-ember-300 transition-colors hover:bg-ember-500/[0.16] md:inline-flex"
            title="重置缩放到 100%"
          >
            {Math.round(zoom * 100)}%
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => setActiveView('downloads')}
          className="icon-btn relative !h-9 !w-9 !rounded-xl"
          title={'下载 (' + formatShortcut('mod+J') + ')'}
          aria-label="下载"
        >
          <Download size={17} strokeWidth={1.8} />
          {activeDownloads > 0 ? (
            <span className="absolute right-0.5 top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-ember-500 px-1 text-[8.5px] font-extrabold leading-none text-[#190b02]">
              {activeDownloads}
            </span>
          ) : null}
        </button>

        <Menu as="div" className="relative">
          {({ open }) => (
            <>
              <Occlude active={open} />
              <MenuButton className="icon-btn !h-9 !w-9 !rounded-xl" aria-label="浏览器菜单" title="菜单">
                <MoreHorizontal size={18} strokeWidth={1.9} />
              </MenuButton>
              <MenuItems
                transition
                className="menu-panel right-0 top-[calc(100%+10px)] w-[264px] origin-top-right transition duration-150 ease-out data-[closed]:scale-95 data-[closed]:opacity-0"
              >
                <ToolbarMenuItem icon={<Plus size={15} />} label="新建标签页" shortcut="mod+T" onClick={() => runCommand('new-tab')} />
                <ToolbarMenuItem icon={<Layers size={14.5} />} label="新建工作区" onClick={() => runCommand('new-workspace')} />
                <div className="menu-sep" />
                <ToolbarMenuItem icon={<History size={14.5} />} label="历史记录" shortcut="mod+H" onClick={() => runCommand('history')} />
                <ToolbarMenuItem icon={<Bookmark size={14.5} />} label="书签" shortcut="mod+Shift+B" onClick={() => runCommand('bookmarks')} />
                <ToolbarMenuItem icon={<Download size={14.5} />} label="下载" shortcut="mod+J" onClick={() => runCommand('downloads')} />
                <div className="menu-sep" />

                <div className="flex items-center justify-between px-2.5 py-1.5">
                  <span className="text-[12px] font-medium text-mist">页面缩放</span>
                  <div className="flex items-center gap-0.5 rounded-[10px] border border-white/[0.07] bg-white/[0.03] p-0.5">
                    <button type="button" onClick={() => zoomStep(-1)} className="flex h-7 w-7 items-center justify-center rounded-lg text-mist transition-colors hover:bg-white/[0.07] hover:text-cream" title="缩小">
                      <ZoomOut size={13.5} />
                    </button>
                    <button type="button" onClick={() => zoomStep(0)} className="h-7 min-w-[46px] rounded-lg px-1 font-mono text-[10.5px] font-semibold text-cream transition-colors hover:bg-white/[0.06]" title="重置为 100%">
                      {Math.round(zoom * 100)}%
                    </button>
                    <button type="button" onClick={() => zoomStep(1)} className="flex h-7 w-7 items-center justify-center rounded-lg text-mist transition-colors hover:bg-white/[0.07] hover:text-cream" title="放大">
                      <ZoomIn size={13.5} />
                    </button>
                  </div>
                </div>

                <div className="menu-sep" />
                <ToolbarMenuItem icon={<Keyboard size={14.5} />} label="快捷键速查" shortcut="?" onClick={() => runCommand('shortcuts')} />
                <ToolbarMenuItem icon={<Code2 size={14.5} />} label="网页开发者工具" onClick={() => runCommand('open-devtools')} />
                <ToolbarMenuItem icon={<Trash2 size={14.5} />} label="清除本地记录…" onClick={() => runCommand('clear-data')} />
                <div className="menu-sep" />
                <ToolbarMenuItem icon={<Settings size={14.5} />} label="设置" shortcut="mod+," onClick={() => runCommand('settings')} />
              </MenuItems>
            </>
          )}
        </Menu>
      </div>

      {findOpen && activeTab?.url ? <FindBar /> : null}

      {/* Loading progress line */}
      {loading ? (
        <div className="pointer-events-none absolute inset-x-3 bottom-0 h-[2px] overflow-hidden rounded-full bg-white/[0.04]">
          <div className="ember-progress-bar h-full w-full rounded-full bg-gradient-to-r from-ember-600 via-ember-400 to-amber-300" />
        </div>
      ) : null}
    </div>
  );
}
