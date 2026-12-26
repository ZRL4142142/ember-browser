import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { Plus, RotateCw, TriangleAlert } from 'lucide-react';
import type { Tab } from '@/types';
import { useBrowser, selectActiveTab } from '@/store/browser';
import { useUI } from '@/store/ui';
import { engine, inTauri } from '@/lib/engine';
import { registerBoundsProvider } from '@/lib/layout';
import { hostOf, isHttpUrl, titleForUrl } from '@/lib/url';
import { NewTabPage } from '@/components/NewTabPage';
import { HistoryView } from '@/components/views/HistoryView';
import { BookmarksView } from '@/components/views/BookmarksView';
import { DownloadsView } from '@/components/views/DownloadsView';
import { SettingsView } from '@/components/views/SettingsView';
import { EmberMark } from '@/components/EmberMark';
import { Favicon } from '@/components/Favicon';

function NativeBackdrop({ tab }: { tab: Tab }) {
  return (
    <div className="native-backdrop relative flex h-full w-full flex-col items-center justify-center overflow-hidden">
      <div className="native-backdrop-grid pointer-events-none absolute inset-0" />
      <div className="ember-orb pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(255,107,26,0.14),transparent_70%)]" />
      <div className="relative flex flex-col items-center px-6 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-[18px] border border-white/[0.08] bg-white/[0.028] shadow-[0_18px_40px_-18px_rgba(0,0,0,0.8)]">
          <EmberMark size={28} className="opacity-90" />
        </div>
        <div className="flex max-w-[420px] items-center gap-2 text-[13px] font-semibold text-cream/90">
          <Favicon url={tab.url} title={tab.title} size={17} />
          <span className="truncate">{tab.title || titleForUrl(tab.url)}</span>
        </div>
        <div className="mt-1.5 font-mono text-[10.5px] tracking-wide text-dim">{hostOf(tab.url)}</div>
        <div className="mt-5 flex items-center gap-2 rounded-full border border-white/[0.06] bg-white/[0.025] px-3 py-1.5 text-[10.5px] text-dim">
          <span className="ember-spinner !h-2.5 !w-2.5" />
          网页视图已暂挂，关闭浮层后立即恢复
        </div>
      </div>
    </div>
  );
}

function LoadingShell({ tab }: { tab: Tab }) {
  return (
    <div className="native-backdrop relative flex h-full w-full flex-col items-center justify-center overflow-hidden">
      <div className="native-backdrop-grid pointer-events-none absolute inset-0" />
      <div className="ember-orb pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(255,107,26,0.14),transparent_70%)]" />
      <div className="relative flex w-full max-w-[460px] flex-col items-center px-6">
        <div className="flex h-14 w-14 items-center justify-center rounded-[18px] border border-white/[0.08] bg-white/[0.028] shadow-[0_18px_40px_-18px_rgba(0,0,0,0.8)]">
          <EmberMark size={28} />
        </div>
        <div className="mt-4 flex items-center gap-2 text-[12.5px] font-medium text-mist">
          <span className="ember-spinner" />
          正在准备 <span className="font-mono text-[11.5px] text-ember-300">{hostOf(tab.url) || '网页'}</span>
        </div>
        <div className="mt-6 w-full space-y-2.5">
          <div className="shimmer h-3 w-2/5 rounded-full" />
          <div className="shimmer h-3 w-full rounded-full" />
          <div className="shimmer h-3 w-11/12 rounded-full" />
          <div className="shimmer h-3 w-3/4 rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function ContentArea() {
  const activeTab = useBrowser(selectActiveTab);
  const activeView = useBrowser((s) => s.activeView);
  const tabFocusNonce = useBrowser((s) => s.tabFocusNonce);
  const overlayCount = useUI((s) => s.overlayCount);
  const findOpen = useUI((s) => s.findOpen);

  const slotRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const visibleTabRef = useRef<string | null>(null);
  const lastRef = useRef<{ shownTabId: string | null; nonce: number; active: boolean }>({
    shownTabId: null,
    nonce: -1,
    active: false,
  });

  const tauri = inTauri();
  const occluded = overlayCount > 0;

  const measure = useCallback(() => {
    const rect = slotRef.current?.getBoundingClientRect();
    if (!rect) return { x: 320, y: 96, width: 960, height: 680 };
    return {
      x: Math.round(rect.left),
      y: Math.round(rect.top),
      width: Math.max(1, Math.round(rect.width)),
      height: Math.max(1, Math.round(rect.height)),
    };
  }, []);

  useEffect(() => {
    registerBoundsProvider(measure);
  }, [measure]);

  const visibleTabId =
    tauri && activeView === 'browser' && activeTab?.native && activeTab.url && !occluded ? activeTab.id : null;

  // 统一同步原生子 WebView 的显示 / 隐藏 / 位置 / 焦点
  useLayoutEffect(() => {
    if (!tauri) return;
    if (visibleTabId === null) {
      if (lastRef.current.active || lastRef.current.shownTabId !== null) {
        lastRef.current = { shownTabId: null, nonce: -1, active: false };
        visibleTabRef.current = null;
        void engine.activate(null, null, false).catch(() => {});
      }
      return;
    }
    const bounds = measure();
    const focus =
      visibleTabId !== lastRef.current.shownTabId || tabFocusNonce !== lastRef.current.nonce;
    lastRef.current = { shownTabId: visibleTabId, nonce: tabFocusNonce, active: true };
    visibleTabRef.current = visibleTabId;
    void engine.activate(visibleTabId, bounds, focus).catch(() => {});
  }, [visibleTabId, tabFocusNonce, activeView, overlayCount, measure, tauri]);

  // 窗口尺寸 / 侧边栏折叠变化时更新活动 WebView 的边界
  useEffect(() => {
    const el = slotRef.current;
    if (!el || !tauri) return;
    let raf = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const id = visibleTabRef.current;
        if (!id) return;
        void engine.setBounds(id, measure()).catch(() => {});
      });
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [measure, tauri]);

  const handleIframeLoad = () => {
    const tab = selectActiveTab(useBrowser.getState());
    if (!tab || !iframeRef.current) return;
    try {
      const href = iframeRef.current.contentWindow?.location.href;
      const title = iframeRef.current.contentDocument?.title;
      if (href && href !== 'about:blank' && isHttpUrl(href)) {
        useBrowser.getState().reconcilePreviewLocation(tab.id, href, title || undefined);
        return;
      }
      if (title && title.trim()) {
        useBrowser.setState((s) => {
          const cur = s.tabs[tab.id];
          if (!cur) return {};
          return { tabs: { ...s.tabs, [tab.id]: { ...cur, title: title.trim(), faviconFailed: false } } };
        });
      }
    } catch {
      /* 跨域 iframe 无法读取 location/title，保持 store 中的地址与标题 */
    }
    useBrowser.getState().handlePreviewIframeLoad(tab.id);
  };

  const retryTab = (tab: Tab) => {
    useBrowser.setState((s) => {
      const cur = s.tabs[tab.id];
      if (!cur) return {};
      return { tabs: { ...s.tabs, [tab.id]: { ...cur, error: null, native: false, isLoading: true } } };
    });
    useBrowser.getState().reloadTab(tab.id);
  };

  const renderBrowser = () => {
    if (!activeTab) {
      return (
        <div className="native-backdrop flex h-full w-full flex-col items-center justify-center">
          <EmberMark size={36} />
          <button
            type="button"
            onClick={() => useBrowser.getState().openNewTab({ focusOmnibox: true })}
            className="btn-primary mt-5"
          >
            <Plus size={16} />
            新建标签页
          </button>
        </div>
      );
    }

    if (!activeTab.url) return <NewTabPage />;

    if (activeTab.error && !activeTab.native) {
      return (
        <div className="native-backdrop relative flex h-full w-full items-center justify-center overflow-hidden px-6">
          <div className="native-backdrop-grid pointer-events-none absolute inset-0" />
          <div className="relative w-full max-w-[480px] rounded-[24px] border border-white/[0.075] bg-[#101014]/90 p-7 text-center shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/25 bg-amber-500/[0.09] text-amber-400">
              <TriangleAlert size={24} strokeWidth={1.8} />
            </div>
            <h2 className="mt-5 text-[18px] font-bold tracking-[-0.01em] text-cream">无法打开这个页面</h2>
            <p className="mx-auto mt-2 max-w-[360px] break-words text-[12.5px] leading-relaxed text-mist/80">
              {activeTab.error}
            </p>
            <div className="mt-3 inline-flex max-w-full items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-dim">
              <Favicon url={activeTab.url} title={activeTab.title} size={14} />
              <span className="truncate font-mono">{activeTab.url}</span>
            </div>
            <div className="mt-6 flex items-center justify-center gap-2.5">
              <button type="button" className="btn-primary" onClick={() => retryTab(activeTab)}>
                <RotateCw size={14.5} />
                重试加载
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => useBrowser.getState().openNewTab({ focusOmnibox: true })}
              >
                打开新标签页
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (!activeTab.native) return <LoadingShell tab={activeTab} />;

    if (!tauri) {
      return (
        <iframe
          ref={iframeRef}
          key={activeTab.id + ':' + activeTab.reloadNonce}
          src={activeTab.url}
          title={activeTab.title}
          onLoad={handleIframeLoad}
          className="absolute inset-0 h-full w-full border-0 bg-white"
          allow="clipboard-read; clipboard-write; fullscreen"
        />
      );
    }

    // Tauri 桌面端：原生子 WebView 覆盖在内容槽上；浮层打开期间显示品牌化底图
    return occluded ? <NativeBackdrop tab={activeTab} /> : <div className="h-full w-full bg-[#08080A]" />;
  };

  const renderView = () => {
    switch (activeView) {
      case 'history':
        return <HistoryView />;
      case 'bookmarks':
        return <BookmarksView />;
      case 'downloads':
        return <DownloadsView />;
      case 'settings':
        return <SettingsView />;
      default:
        return null;
    }
  };

  return (
    <div className="relative z-10 min-h-0 flex-1 px-[6px] pb-[6px]">
      <div ref={slotRef} className="relative h-full w-full overflow-hidden bg-[#08080A]">
        {activeView === 'browser' ? renderBrowser() : renderView()}
      </div>
    </div>
  );
}
