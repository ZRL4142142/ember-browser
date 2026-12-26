import { Command, Lock, PanelLeftClose, PanelLeftOpen, Plus, Settings } from 'lucide-react';
import { useBrowser, selectActiveWorkspace } from '@/store/browser';
import { useUI } from '@/store/ui';
import { EmberMark } from '@/components/EmberMark';
import { cn } from '@/lib/cn';
import { formatShortcut } from '@/lib/shortcuts';

export function WorkspaceRail() {
  const workspaces = useBrowser((s) => s.workspaces);
  const activeWorkspace = useBrowser(selectActiveWorkspace);
  const activeView = useBrowser((s) => s.activeView);
  const activeId = activeWorkspace?.id;
  const switchWorkspace = useBrowser((s) => s.switchWorkspace);
  const openNewTab = useBrowser((s) => s.openNewTab);
  const setActiveView = useBrowser((s) => s.setActiveView);
  const collapsed = useUI((s) => s.sidebarCollapsed);
  const toggleSidebar = useUI((s) => s.toggleSidebar);
  const setWorkspaceDialogOpen = useUI((s) => s.setWorkspaceDialogOpen);
  const toggleCommand = useUI((s) => s.toggleCommand);

  const tip = (text: string) => (collapsed ? { title: text } : { 'data-tip': text });

  return (
    <aside className="ember-rail relative z-40 flex h-full w-[56px] shrink-0 select-none flex-col items-center border-r border-white/[0.055] bg-[#08080A] py-3">
      <button
        type="button"
        onClick={() => openNewTab({ focusOmnibox: true })}
        className="group relative flex h-9 w-9 items-center justify-center rounded-[13px] border border-white/[0.09] bg-gradient-to-br from-[#1D1D24] to-[#0E0E12] shadow-[0_8px_24px_-8px_rgba(255,107,26,0.45)] transition-transform duration-200 hover:scale-[1.05] active:scale-95"
        aria-label="Ember 新建标签页"
        {...tip('Ember · 新建标签页')}
      >
        <EmberMark size={21} />
        <span className="pointer-events-none absolute inset-0 rounded-[13px] ring-1 ring-inset ring-ember-500/20 transition group-hover:ring-ember-500/45" />
      </button>

      <div className="my-2.5 h-px w-6 bg-white/[0.07]" />

      <div className="no-scrollbar flex w-full min-h-0 flex-1 flex-col items-center gap-2 overflow-y-auto pb-2">
        {workspaces.map((ws) => {
          const active = ws.id === activeId;
          return (
            <div key={ws.id} className="relative flex w-full shrink-0 items-center justify-center">
              {active ? (
                <span
                  className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full"
                  style={{ background: ws.color, boxShadow: '0 0 14px ' + ws.color }}
                />
              ) : null}
              <button
                type="button"
                onClick={() => switchWorkspace(ws.id)}
                className={cn(
                  'rail-tip relative flex h-[38px] w-[38px] items-center justify-center rounded-[13px] text-[13px] font-bold transition-all duration-200',
                  active ? 'scale-100' : 'opacity-75 hover:scale-[1.04] hover:opacity-100',
                )}
                style={{
                  color: active ? '#FFF7ED' : ws.color,
                  backgroundImage: 'linear-gradient(155deg, ' + ws.color + (active ? '3D' : '22') + ', ' + ws.color + (active ? '16' : '0A') + ')',
                  border: '1px solid ' + ws.color + (active ? 'B3' : '26'),
                  boxShadow: active ? '0 10px 26px -12px ' + ws.color + 'CC, inset 0 1px 0 rgba(255,255,255,0.10)' : undefined,
                }}
                aria-label={ws.name + (ws.private ? '（私密空间）' : '')}
                aria-pressed={active}
                {...tip(ws.name + (ws.private ? ' · 私密空间' : '') + ' · ' + ws.tabIds.length + ' 个标签页')}
              >
                <span className="font-cjk leading-none">{ws.glyph}</span>
                {ws.private ? (
                  <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-white/10 bg-[#0B0B0E] text-ember-300">
                    <Lock size={8.5} strokeWidth={2.4} />
                  </span>
                ) : null}
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => setWorkspaceDialogOpen(true, null)}
          className="rail-tip mt-0.5 flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[13px] border border-dashed border-white/[0.14] text-mist/70 transition-all hover:border-ember-500/60 hover:bg-ember-500/[0.08] hover:text-ember-400"
          aria-label="新建工作区"
          {...tip('新建工作区')}
        >
          <Plus size={16} strokeWidth={1.8} />
        </button>
      </div>

      <div className="my-2 h-px w-6 bg-white/[0.07]" />

      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={toggleCommand}
          className={cn('rail-tip icon-btn !h-9 !w-9', collapsed ? '' : '')}
          aria-label="命令面板"
          {...tip('命令面板 · ' + formatShortcut('mod+K'))}
        >
          <Command size={16.5} strokeWidth={1.8} />
        </button>
        <button
          type="button"
          onClick={() => setActiveView('settings')}
          className={cn('rail-tip icon-btn !h-9 !w-9', activeView === 'settings' ? 'bg-ember-500/[0.13] !text-ember-400' : '')}
          aria-label="设置"
          {...tip('设置')}
        >
          <Settings size={16.5} strokeWidth={1.8} />
        </button>
        <button
          type="button"
          onClick={toggleSidebar}
          className="rail-tip icon-btn !h-9 !w-9"
          aria-label={collapsed ? '展开侧边栏' : '折叠侧边栏'}
          {...tip(collapsed ? '展开侧边栏' : '折叠侧边栏 · 专注视图')}
        >
          {collapsed ? <PanelLeftOpen size={16.5} strokeWidth={1.8} /> : <PanelLeftClose size={16.5} strokeWidth={1.8} />}
        </button>
      </div>
    </aside>
  );
}
