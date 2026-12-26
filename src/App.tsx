import { useEffect, useLayoutEffect } from 'react';
import { WorkspaceRail } from '@/components/WorkspaceRail';
import { Sidebar } from '@/components/Sidebar';
import { Titlebar } from '@/components/Titlebar';
import { Toolbar } from '@/components/Toolbar';
import { ContentArea } from '@/components/ContentArea';
import { ResizeHandles } from '@/components/ResizeHandles';
import { Toasts } from '@/components/Toasts';
import { CommandPalette } from '@/components/CommandPalette';
import { WorkspaceDialog } from '@/components/WorkspaceDialog';
import { AddShortcutDialog } from '@/components/AddShortcutDialog';
import { ClearDataDialog } from '@/components/ClearDataDialog';
import { ShortcutsSheet } from '@/components/ShortcutsSheet';
import { useBrowser, selectActiveTab } from '@/store/browser';
import { useUI } from '@/store/ui';
import { onEngineEvent } from '@/lib/engine';
import { runCommand } from '@/lib/commands';
import { isEditableTarget, shortcutFromEvent } from '@/lib/shortcuts';

export function App() {
  const glow = useBrowser((s) => s.settings.glow);
  const grain = useBrowser((s) => s.settings.grain);
  const motion = useBrowser((s) => s.settings.motion);

  // 将外观设置映射到 html[data-*]，index.css 据此调整光晕、颗粒与动效
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.glow = glow;
    root.dataset.grain = grain ? 'on' : 'off';
    root.dataset.motion = motion ? 'on' : 'off';
  }, [glow, grain, motion]);

  // 接入原生引擎事件：网页快捷键桥发来的 action 交给命令系统，其余交给 store
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;
    void onEngineEvent((ev) => {
      if (ev.type === 'action' && ev.action) {
        runCommand(ev.action);
        return;
      }
      useBrowser.getState().handleEngineEvent(ev);
    })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => {
        /* 浏览器预览模式或事件系统不可用时静默降级 */
      });
    return () => {
      disposed = true;
      if (unlisten) unlisten();
    };
  }, []);

  // 启动时懒创建当前标签页的网页视图
  useEffect(() => {
    useBrowser.getState().ensureActiveTabLoaded();
  }, []);

  // 外框全局快捷键（capture 阶段，优先于页面内控件）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      const ui = useUI.getState();
      const browser = useBrowser.getState();
      const overlayOpen =
        ui.overlayCount > 0 ||
        ui.commandOpen ||
        ui.shortcutsOpen ||
        ui.workspaceDialogOpen ||
        ui.clearDataOpen ||
        ui.addShortcutOpen;

      if (e.key === 'Escape') {
        // 浮层由 Headless UI 自行响应 Esc；这里只处理查找条与停止加载
        if (overlayOpen) return;
        if (ui.findOpen) {
          e.preventDefault();
          ui.closeFind();
          browser.bumpFocusNonce();
          return;
        }
        const tab = selectActiveTab(browser);
        if (tab?.isLoading) {
          e.preventDefault();
          browser.stopLoading(tab.id);
        }
        return;
      }

      if (overlayOpen) return;

      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (isEditableTarget(e.target)) return;
        e.preventDefault();
        ui.setShortcutsOpen(true);
        return;
      }

      const cmd = shortcutFromEvent(e);
      if (!cmd) return;
      e.preventDefault();
      runCommand(cmd);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  return (
    <div className="main-canvas ember-safe-area flex h-full w-full select-none overflow-hidden text-cream">
      <WorkspaceRail />
      <Sidebar />
      <main className="relative z-10 flex min-w-0 flex-1 flex-col">
        <Titlebar />
        <Toolbar />
        <ContentArea />
      </main>

      <ResizeHandles />
      <Toasts />

      <CommandPalette />
      <WorkspaceDialog />
      <AddShortcutDialog />
      <ClearDataDialog />
      <ShortcutsSheet />
    </div>
  );
}
