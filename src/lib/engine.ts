import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type { Bounds, EngineEvent, RuntimeInfo } from '@/types';
import { isAndroidPlatform } from '@/lib/platform';

export type ResizeDirection =
  | 'North'
  | 'NorthEast'
  | 'East'
  | 'SouthEast'
  | 'South'
  | 'SouthWest'
  | 'West'
  | 'NorthWest';

/** Android 原生壳注入的 WebView 桥（见 EmberWebEngine.kt）。 */
interface EmberNativeBridge {
  createTab(tabId: string, url: string, x: number, y: number, width: number, height: number): void;
  activate(tabId: string | null, x: number, y: number, width: number, height: number, focus: boolean): void;
  focusMain(): void;
  setBounds(tabId: string, x: number, y: number, width: number, height: number): void;
  navigate(tabId: string, url: string): void;
  goBack(tabId: string): void;
  goForward(tabId: string): void;
  reload(tabId: string): void;
  stop(tabId: string): void;
  setZoom(tabId: string, factor: number): void;
  find(tabId: string, query: string, forward: boolean): void;
  closeTab(tabId: string): void;
  openDevtools(tabId: string): void;
  runtimeInfo(): string | null;
}

declare global {
  interface Window {
    EmberNative?: EmberNativeBridge;
    __emberNativeEvent?: (json: string) => void;
  }
}

function androidBridge(): EmberNativeBridge | null {
  try {
    if (!isAndroidPlatform()) return null;
    const bridge = window.EmberNative;
    return bridge && typeof bridge.createTab === 'function' ? bridge : null;
  } catch {
    return null;
  }
}

/**
 * 是否处于原生桌面/移动引擎模式。
 * 桌面 Tauri 恒为 true；Android Tauri 仅在原生 WebView 桥可用时为 true，
 * 否则退回浏览器预览式的 iframe 渲染。
 */
export function inTauri(): boolean {
  try {
    if (!isTauri()) return false;
    if (isAndroidPlatform()) return androidBridge() !== null;
    return true;
  } catch {
    return false;
  }
}

export async function onEngineEvent(handler: (event: EngineEvent) => void): Promise<UnlistenFn> {
  let removeNative: (() => void) | null = null;
  if (androidBridge()) {
    const nativeHandler = (json: string) => {
      try {
        handler(JSON.parse(json) as EngineEvent);
      } catch {
        /* 忽略格式异常的原生事件 */
      }
    };
    window.__emberNativeEvent = nativeHandler;
    removeNative = () => {
      // 仅移除本实例注册的回调，避免 StrictMode 下后挂载的回调被前一次清理误删
      if (window.__emberNativeEvent === nativeHandler) delete window.__emberNativeEvent;
    };
  }
  if (!isTauri()) {
    return () => {
      if (removeNative) removeNative();
    };
  }
  try {
    const unlisten = await listen<EngineEvent>('ember-engine', (event) => handler(event.payload));
    return () => {
      unlisten();
      if (removeNative) removeNative();
    };
  } catch {
    return () => {
      if (removeNative) removeNative();
    };
  }
}

async function call<T = void>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  return invoke<T>(cmd, args);
}

export const engine = {
  async createTab(tabId: string, url: string, bounds: Bounds): Promise<void> {
    if (!inTauri()) return;
    const bridge = androidBridge();
    if (bridge) {
      bridge.createTab(tabId, url, bounds.x, bounds.y, bounds.width, bounds.height);
      return;
    }
    await call('browser_create_tab', { tabId, url, bounds });
  },
  async activate(tabId: string | null, bounds: Bounds | null, focus: boolean): Promise<void> {
    if (!inTauri()) return;
    const bridge = androidBridge();
    if (bridge) {
      bridge.activate(
        tabId,
        bounds?.x ?? 0,
        bounds?.y ?? 0,
        bounds?.width ?? 0,
        bounds?.height ?? 0,
        focus,
      );
      return;
    }
    await call('browser_activate', { tabId, bounds, focus });
  },
  /** 保持当前网页可见，但把系统键盘焦点交给浏览器外框（地址栏 / 查找条）。 */
  async focusMain(): Promise<void> {
    if (!inTauri()) return;
    const bridge = androidBridge();
    if (bridge) {
      bridge.focusMain();
      return;
    }
    await call('browser_focus_main').catch(() => {});
  },
  async setBounds(tabId: string, bounds: Bounds): Promise<void> {
    if (!inTauri()) return;
    const bridge = androidBridge();
    if (bridge) {
      bridge.setBounds(tabId, bounds.x, bounds.y, bounds.width, bounds.height);
      return;
    }
    await call('browser_set_bounds', { tabId, bounds });
  },
  async navigate(tabId: string, url: string): Promise<void> {
    if (!inTauri()) return;
    const bridge = androidBridge();
    if (bridge) {
      bridge.navigate(tabId, url);
      return;
    }
    await call('browser_navigate', { tabId, url });
  },
  async goBack(tabId: string): Promise<void> {
    if (!inTauri()) return;
    const bridge = androidBridge();
    if (bridge) {
      bridge.goBack(tabId);
      return;
    }
    await call('browser_go_back', { tabId });
  },
  async goForward(tabId: string): Promise<void> {
    if (!inTauri()) return;
    const bridge = androidBridge();
    if (bridge) {
      bridge.goForward(tabId);
      return;
    }
    await call('browser_go_forward', { tabId });
  },
  async reload(tabId: string): Promise<void> {
    if (!inTauri()) return;
    const bridge = androidBridge();
    if (bridge) {
      bridge.reload(tabId);
      return;
    }
    await call('browser_reload', { tabId });
  },
  async stop(tabId: string): Promise<void> {
    if (!inTauri()) return;
    const bridge = androidBridge();
    if (bridge) {
      bridge.stop(tabId);
      return;
    }
    await call('browser_stop', { tabId });
  },
  async setZoom(tabId: string, factor: number): Promise<void> {
    if (!inTauri()) return;
    const bridge = androidBridge();
    if (bridge) {
      bridge.setZoom(tabId, factor);
      return;
    }
    await call('browser_set_zoom', { tabId, factor });
  },
  async find(tabId: string, query: string, forward: boolean): Promise<void> {
    if (!inTauri()) return;
    const bridge = androidBridge();
    if (bridge) {
      bridge.find(tabId, query, forward);
      return;
    }
    await call('browser_find', { tabId, query, forward });
  },
  async closeTab(tabId: string): Promise<void> {
    if (!inTauri()) return;
    const bridge = androidBridge();
    if (bridge) {
      bridge.closeTab(tabId);
      return;
    }
    await call('browser_close_tab', { tabId });
  },
  async openDevtools(tabId: string): Promise<void> {
    if (!inTauri()) return;
    const bridge = androidBridge();
    if (bridge) {
      bridge.openDevtools(tabId);
      return;
    }
    await call('browser_open_devtools', { tabId });
  },
  async runtimeInfo(): Promise<RuntimeInfo | null> {
    if (!inTauri()) return null;
    const bridge = androidBridge();
    if (bridge) {
      try {
        const raw = bridge.runtimeInfo();
        return raw ? (JSON.parse(raw) as RuntimeInfo) : null;
      } catch {
        return null;
      }
    }
    try {
      return await call<RuntimeInfo>('browser_runtime_info');
    } catch {
      return null;
    }
  },
};

const canControlWindow = (): boolean => inTauri() && !isAndroidPlatform();

export const appWindow = {
  async minimize(): Promise<void> {
    if (!canControlWindow()) return;
    await call('window_minimize').catch(() => {});
  },
  async toggleMaximize(): Promise<boolean> {
    if (!canControlWindow()) return false;
    return call<boolean>('window_toggle_maximize').catch(() => false);
  },
  async isMaximized(): Promise<boolean> {
    if (!canControlWindow()) return false;
    return call<boolean>('window_is_maximized').catch(() => false);
  },
  async close(): Promise<void> {
    if (!canControlWindow()) return;
    await call('window_close').catch(() => {});
  },
  setTitle(title: string): void {
    if (!canControlWindow()) return;
    void call('window_set_title', { title }).catch(() => {});
  },
  startDrag(): void {
    if (!canControlWindow()) return;
    void call('window_start_drag').catch(() => {});
  },
  startResize(direction: ResizeDirection): void {
    if (!canControlWindow()) return;
    void call('window_start_resize', { direction }).catch(() => {});
  },
};
