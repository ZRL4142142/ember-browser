import { create } from 'zustand';
import type {
  Bookmark,
  ClosedTab,
  DownloadItem,
  DownloadPayload,
  EngineEvent,
  HistoryEntry,
  Settings,
  ShortcutIcon,
  SpeedDial,
  Tab,
  ViewKind,
  Workspace,
} from '@/types';
import {
  DEFAULT_SETTINGS,
  DEFAULT_SHORTCUTS,
  DIAL_COLORS,
  WORKSPACE_COLORS,
  ZOOM_LEVELS,
  getSearchEngine,
} from '@/lib/constants';
import { isHttpUrl, normalizeInput, titleForUrl } from '@/lib/url';
import { STORAGE_KEYS, loadValue, saveValue, type PersistedSession } from '@/lib/storage';
import { engine, inTauri } from '@/lib/engine';
import { getContentBounds } from '@/lib/layout';
import { useUI } from '@/store/ui';

const EMPTY_TITLE = '新建标签页';
const LOAD_TIMEOUT_MS = 22000;
const HISTORY_LIMIT = 2000;
const DOWNLOAD_LIMIT = 200;

/* ------------------------------------------------------------------ */
/* Small pure helpers                                                  */
/* ------------------------------------------------------------------ */

let idSeq = 0;
function uid(prefix: string): string {
  idSeq += 1;
  return prefix + '-' + Date.now().toString(36) + '-' + idSeq.toString(36) + Math.random().toString(36).slice(2, 6);
}

function makeTab(workspaceId: string, partial: Partial<Tab> = {}): Tab {
  const url = partial.url && isHttpUrl(partial.url) ? partial.url : '';
  const history = (partial.history && partial.history.length ? partial.history : url ? [url] : []).filter(isHttpUrl);
  const rawIndex = typeof partial.historyIndex === 'number' ? partial.historyIndex : history.length - 1;
  const historyIndex = history.length ? Math.min(Math.max(rawIndex, 0), history.length - 1) : -1;
  return {
    id: partial.id ?? uid('t'),
    workspaceId,
    title: partial.title || (url ? titleForUrl(url) : EMPTY_TITLE),
    url: url || (historyIndex >= 0 ? history[historyIndex] : ''),
    isLoading: false,
    native: false,
    history,
    historyIndex,
    zoom: typeof partial.zoom === 'number' && partial.zoom >= 0.25 && partial.zoom <= 3 ? partial.zoom : 1,
    createdAt: partial.createdAt ?? Date.now(),
    reloadNonce: 0,
    faviconFailed: false,
    error: null,
  };
}

function makeWorkspace(name: string, glyph: string, color: string, isPrivate = false): { workspace: Workspace; tab: Tab } {
  const workspaceId = uid('ws');
  const tab = makeTab(workspaceId);
  return {
    workspace: { id: workspaceId, name, glyph, color, private: isPrivate, tabIds: [tab.id], activeTabId: tab.id },
    tab,
  };
}

function stripTab(tab: Tab): Tab {
  return { ...tab, native: false, isLoading: false, error: null, reloadNonce: 0, faviconFailed: false };
}

function clampIndex(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function inferDialIcon(title: string, url: string): ShortcutIcon {
  const hay = (title + ' ' + url).toLowerCase();
  if (hay.includes('github')) return 'github';
  if (hay.includes('mdn') || hay.includes('mozilla')) return 'mdn';
  if (hay.includes('hacker news') || hay.includes('ycombinator')) return 'hn';
  if (hay.includes('dribbble')) return 'dribbble';
  if (hay.includes('figma')) return 'figma';
  if (hay.includes('bilibili') || hay.includes('哔哩')) return 'bilibili';
  if (hay.includes('youtube')) return 'youtube';
  if (hay.includes('wikipedia') || hay.includes('维基')) return 'wikipedia';
  return 'globe';
}

/* ------------------------------------------------------------------ */
/* Hydration                                                           */
/* ------------------------------------------------------------------ */

interface InitialData {
  workspaces: Workspace[];
  tabs: Record<string, Tab>;
  activeWorkspaceId: string;
  history: HistoryEntry[];
  bookmarks: Bookmark[];
  downloads: DownloadItem[];
  shortcuts: SpeedDial[];
  settings: Settings;
  closedTabs: ClosedTab[];
}

function loadInitialData(): InitialData {
  const savedSettings = loadValue<Partial<Settings>>(STORAGE_KEYS.settings, {});
  const settings: Settings = { ...DEFAULT_SETTINGS, ...savedSettings };
  if (getSearchEngine(settings.searchEngineId).id !== settings.searchEngineId) settings.searchEngineId = DEFAULT_SETTINGS.searchEngineId;
  if (!settings.profileName || !settings.profileName.trim()) settings.profileName = DEFAULT_SETTINGS.profileName;
  if (!['subtle', 'balanced', 'vivid'].includes(settings.glow)) settings.glow = 'balanced';
  settings.profileName = settings.profileName.trim().slice(0, 24);

  const rawShortcuts = loadValue<SpeedDial[] | null>(STORAGE_KEYS.shortcuts, null);
  const shortcuts: SpeedDial[] = Array.isArray(rawShortcuts)
    ? rawShortcuts.filter((s) => s && typeof s.id === 'string' && isHttpUrl(s.url)).map((s) => ({
        id: s.id,
        title: String(s.title || titleForUrl(s.url)).slice(0, 40),
        url: s.url,
        icon: (s.icon || 'globe') as ShortcutIcon,
        from: s.from || DIAL_COLORS[0].from,
        to: s.to || DIAL_COLORS[0].to,
      }))
    : DEFAULT_SHORTCUTS.map((s) => ({ ...s }));

  const rawHistory = loadValue<HistoryEntry[]>(STORAGE_KEYS.history, []);
  const history: HistoryEntry[] = Array.isArray(rawHistory)
    ? rawHistory
        .filter((h) => h && typeof h.id === 'string' && isHttpUrl(h.url) && typeof h.visitedAt === 'number')
        .map((h) => ({ id: h.id, url: h.url, title: h.title || titleForUrl(h.url), visitedAt: h.visitedAt }))
        .sort((a, b) => b.visitedAt - a.visitedAt)
        .slice(0, HISTORY_LIMIT)
    : [];

  const rawBookmarks = loadValue<Bookmark[]>(STORAGE_KEYS.bookmarks, []);
  const bookmarks: Bookmark[] = Array.isArray(rawBookmarks)
    ? rawBookmarks
        .filter((b) => b && typeof b.id === 'string' && isHttpUrl(b.url))
        .map((b) => ({ id: b.id, url: b.url, title: b.title || titleForUrl(b.url), addedAt: b.addedAt || Date.now() }))
        .sort((a, b) => b.addedAt - a.addedAt)
    : [];

  const rawDownloads = loadValue<DownloadItem[]>(STORAGE_KEYS.downloads, []);
  const downloads: DownloadItem[] = Array.isArray(rawDownloads)
    ? rawDownloads
        .filter((d) => d && typeof d.id === 'string')
        .map((d) => ({
          id: d.id,
          url: d.url || '',
          filename: d.filename || 'download.bin',
          path: d.path || '',
          state: d.state === 'done' || d.state === 'failed' ? d.state : d.state === 'downloading' ? 'failed' : 'done',
          sizeBytes: d.sizeBytes,
          startedAt: d.startedAt || Date.now(),
          finishedAt: d.finishedAt,
        }))
    : [];

  const session = loadValue<PersistedSession | null>(STORAGE_KEYS.session, null);
  const tabs: Record<string, Tab> = {};
  const workspaces: Workspace[] = [];
  let activeWorkspaceId = '';
  const closedTabs: ClosedTab[] = [];

  if (session && Array.isArray(session.workspaces) && session.workspaces.length && session.tabs && typeof session.tabs === 'object') {
    for (const rawWs of session.workspaces) {
      if (!rawWs || typeof rawWs.id !== 'string' || typeof rawWs.name !== 'string') continue;
      const wsId = rawWs.id;
      const wsTabs: Tab[] = [];
      for (const tabId of Array.isArray(rawWs.tabIds) ? rawWs.tabIds : []) {
        const rawTab = session.tabs[tabId];
        if (!rawTab || typeof rawTab.id !== 'string') continue;
        const normalized = makeTab(wsId, {
          ...rawTab,
          id: rawTab.id,
          url: isHttpUrl(rawTab.url || '') ? rawTab.url : '',
          title: rawTab.title || undefined,
          history: Array.isArray(rawTab.history) ? rawTab.history.filter(isHttpUrl) : undefined,
          historyIndex: rawTab.historyIndex,
          zoom: rawTab.zoom,
          createdAt: rawTab.createdAt,
        });
        wsTabs.push(normalized);
        tabs[normalized.id] = normalized;
      }
      if (!wsTabs.length) {
        const fresh = makeTab(wsId);
        wsTabs.push(fresh);
        tabs[fresh.id] = fresh;
      }
      const activeTabId = wsTabs.some((t) => t.id === rawWs.activeTabId) ? rawWs.activeTabId : wsTabs[0].id;
      workspaces.push({
        id: wsId,
        name: rawWs.name.trim().slice(0, 24) || '工作区',
        glyph: (rawWs.glyph || rawWs.name.trim().slice(0, 1) || 'E').slice(0, 2),
        color: rawWs.color || WORKSPACE_COLORS[0].value,
        private: Boolean(rawWs.private),
        tabIds: wsTabs.map((t) => t.id),
        activeTabId,
      });
    }
    if (session.activeWorkspaceId && workspaces.some((w) => w.id === session.activeWorkspaceId)) {
      activeWorkspaceId = session.activeWorkspaceId;
    } else {
      activeWorkspaceId = workspaces[0]?.id ?? '';
    }
    if (Array.isArray(session.closedTabs)) {
      for (const item of session.closedTabs.slice(-12)) {
        if (item && item.tab && typeof item.tab.id === 'string' && typeof item.workspaceId === 'string') {
          closedTabs.push(item);
        }
      }
    }
  }

  if (!workspaces.length) {
    const { workspace, tab } = makeWorkspace('日常', '日', WORKSPACE_COLORS[0].value, false);
    workspaces.push(workspace);
    tabs[tab.id] = tab;
    activeWorkspaceId = workspace.id;
  }

  return {
    workspaces,
    tabs,
    activeWorkspaceId: activeWorkspaceId || workspaces[0].id,
    history,
    bookmarks,
    downloads,
    shortcuts,
    settings,
    closedTabs: closedTabs.slice(-12),
  };
}

/* ------------------------------------------------------------------ */
/* Store types                                                         */
/* ------------------------------------------------------------------ */

export interface CreateTabOptions {
  id?: string;
  workspaceId?: string;
  url?: string;
  title?: string;
  activate?: boolean;
  index?: number;
}

interface BrowserState {
  workspaces: Workspace[];
  tabs: Record<string, Tab>;
  activeWorkspaceId: string;
  activeView: ViewKind;
  history: HistoryEntry[];
  bookmarks: Bookmark[];
  downloads: DownloadItem[];
  shortcuts: SpeedDial[];
  settings: Settings;
  closedTabs: ClosedTab[];
  tabFocusNonce: number;

  createTab: (opts?: CreateTabOptions) => string;
  openNewTab: (opts?: { url?: string; workspaceId?: string; activate?: boolean; focusOmnibox?: boolean }) => string;
  navigateToUrl: (tabId: string, url: string) => void;
  navigateInput: (raw: string, opts?: { newTab?: boolean }) => void;
  activateTab: (tabId: string) => void;
  closeTab: (tabId: string) => void;
  closeOtherTabs: (tabId: string) => void;
  duplicateTab: (tabId: string) => void;
  reopenClosedTab: () => void;
  reorderTab: (workspaceId: string, from: number, to: number) => void;
  cycleTab: (dir: 1 | -1) => void;
  switchWorkspace: (id: string) => void;
  addWorkspace: (input: { name: string; glyph: string; color: string; private: boolean }) => void;
  updateWorkspace: (id: string, patch: Partial<Pick<Workspace, 'name' | 'glyph' | 'color' | 'private'>>) => void;
  deleteWorkspace: (id: string) => void;
  setActiveView: (view: ViewKind) => void;
  goBack: () => void;
  goForward: () => void;
  reloadTab: (tabId?: string, hard?: boolean) => void;
  stopLoading: (tabId?: string) => void;
  setZoom: (tabId: string, factor: number) => void;
  zoomStep: (dir: 1 | -1 | 0) => void;
  toggleBookmark: (tabId?: string) => void;
  addBookmark: (input: { url: string; title?: string }) => boolean;
  removeBookmark: (id: string) => void;
  removeHistoryEntry: (id: string) => void;
  clearHistory: () => void;
  removeDownload: (id: string) => void;
  clearDownloads: () => void;
  addShortcut: (input: { title: string; url: string }) => boolean;
  removeShortcut: (id: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  clearLocalData: () => void;
  ensureActiveTabLoaded: () => void;
  handleEngineEvent: (ev: EngineEvent) => void;
  handlePreviewIframeLoad: (tabId: string) => void;
  reconcilePreviewLocation: (tabId: string, href: string, title?: string) => void;
  bumpFocusNonce: () => void;
}

/* ------------------------------------------------------------------ */
/* Module-level runtime helpers                                        */
/* ------------------------------------------------------------------ */

const creatingTabs = new Set<string>();
const loadingTimers = new Map<string, number>();

function clearLoadingTimer(tabId: string): void {
  const timer = loadingTimers.get(tabId);
  if (timer) {
    window.clearTimeout(timer);
    loadingTimers.delete(tabId);
  }
}

function armLoadingTimeout(tabId: string): void {
  clearLoadingTimer(tabId);
  const timer = window.setTimeout(() => {
    loadingTimers.delete(tabId);
    const state = useBrowser.getState();
    const tab = state.tabs[tabId];
    if (tab?.isLoading) {
      useBrowser.setState((s) => {
        const cur = s.tabs[tabId];
        if (!cur) return {};
        return { tabs: { ...s.tabs, [tabId]: { ...cur, isLoading: false } } };
      });
    }
  }, LOAD_TIMEOUT_MS);
  loadingTimers.set(tabId, timer);
}

function setTabFields(tabId: string, patch: Partial<Tab>): void {
  useBrowser.setState((s) => {
    const cur = s.tabs[tabId];
    if (!cur) return {};
    return { tabs: { ...s.tabs, [tabId]: { ...cur, ...patch } } };
  });
}

function failTab(tabId: string, err: unknown): void {
  const message = err instanceof Error ? err.message : String(err);
  const label = message.replace(/^Error:\s*/i, '').slice(0, 160) || '未知错误';
  const tab = useBrowser.getState().tabs[tabId];
  if (!tab) return;
  clearLoadingTimer(tabId);
  setTabFields(tabId, { isLoading: false, error: label });
  useUI.getState().pushToast('页面加载失败', 'error', label);
}

async function ensureTabNative(tabId: string): Promise<void> {
  if (creatingTabs.has(tabId)) return;
  const first = useBrowser.getState().tabs[tabId];
  if (!first || first.native || !isHttpUrl(first.url)) return;
  creatingTabs.add(tabId);
  const createUrl = first.url;
  const tauri = inTauri();
  try {
    if (tauri) {
      await engine.createTab(tabId, createUrl, getContentBounds());
    }
    const afterCreate = useBrowser.getState().tabs[tabId];
    if (!afterCreate) {
      if (tauri) void engine.closeTab(tabId).catch(() => {});
      return;
    }
    useBrowser.setState((s) => {
      const cur = s.tabs[tabId];
      if (!cur) return {};
      return {
        tabs: { ...s.tabs, [tabId]: { ...cur, native: true } },
        tabFocusNonce: s.tabFocusNonce + 1,
      };
    });
    const latest = useBrowser.getState().tabs[tabId];
    if (!latest) return;
    if (tauri) {
      if (latest.url !== createUrl) {
        await engine.navigate(tabId, latest.url).catch((err) => failTab(tabId, err));
      }
      if (latest.zoom !== 1) void engine.setZoom(tabId, latest.zoom).catch(() => {});
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const cur = useBrowser.getState().tabs[tabId];
    if (cur) {
      clearLoadingTimer(tabId);
      setTabFields(tabId, { native: false, isLoading: false, error: message.slice(0, 180) });
      useUI.getState().pushToast('网页视图创建失败', 'error', message.slice(0, 120));
    }
  } finally {
    creatingTabs.delete(tabId);
  }
}

/** 对齐标签页 URL 历史：自动识别前进 / 后退 / 重定向替换 / 新导航。 */
function reconcileTabUrl(tabId: string, url: string, replaceTop = false): void {
  if (!url || !isHttpUrl(url)) return;
  const state = useBrowser.getState();
  const tab = state.tabs[tabId];
  if (!tab) return;
  let history = tab.history;
  let historyIndex = tab.historyIndex;
  const top = history[historyIndex];

  if (top === url) {
    if (tab.url !== url) setTabFields(tabId, { url, faviconFailed: false });
    return;
  }

  if (replaceTop && historyIndex >= 0) {
    history = history.slice();
    history[historyIndex] = url;
  } else if (historyIndex > 0 && history[historyIndex - 1] === url) {
    historyIndex -= 1;
  } else if (history[historyIndex + 1] === url) {
    historyIndex += 1;
  } else {
    history = history.slice(0, historyIndex + 1);
    history.push(url);
    historyIndex = history.length - 1;
  }

  const placeholderTitle = !tab.title || tab.title === EMPTY_TITLE || tab.title === '正在加载…';
  setTabFields(tabId, {
    url,
    history,
    historyIndex,
    faviconFailed: false,
    title: placeholderTitle ? titleForUrl(url) : tab.title,
  });
}

function updateHistoryTitle(url: string, title: string): void {
  const state = useBrowser.getState();
  if (!title || !state.history.length) return;
  const first = state.history[0];
  if (first.url !== url) return;
  if (Date.now() - first.visitedAt > 10 * 60 * 1000) return;
  if (first.title === title) return;
  const history = [{ ...first, title }, ...state.history.slice(1)];
  useBrowser.setState({ history });
}

/* ------------------------------------------------------------------ */
/* Store                                                               */
/* ------------------------------------------------------------------ */

const initial = loadInitialData();

export const useBrowser = create<BrowserState>((set, get) => ({
  workspaces: initial.workspaces,
  tabs: initial.tabs,
  activeWorkspaceId: initial.activeWorkspaceId,
  activeView: 'browser',
  history: initial.history,
  bookmarks: initial.bookmarks,
  downloads: initial.downloads,
  shortcuts: initial.shortcuts,
  settings: initial.settings,
  closedTabs: initial.closedTabs,
  tabFocusNonce: 0,

  createTab: (opts) => {
    const state = get();
    const wsId =
      opts?.workspaceId && state.workspaces.some((w) => w.id === opts.workspaceId)
        ? opts.workspaceId
        : state.activeWorkspaceId;
    const url = opts?.url && isHttpUrl(opts.url) ? opts.url : '';
    const tab = makeTab(wsId, {
      id: opts?.id ?? uid('t'),
      url,
      title: opts?.title ?? (url ? titleForUrl(url) : undefined),
    });
    const activate = opts?.activate !== false;
    const now = Date.now();
    const tabWithTime: Tab = { ...tab, createdAt: now, isLoading: Boolean(url) };
    const workspaces = state.workspaces.map((ws) => {
      if (ws.id !== wsId) return ws;
      const tabIds = [...ws.tabIds];
      if (typeof opts?.index === 'number') tabIds.splice(clampIndex(opts.index, 0, tabIds.length), 0, tabWithTime.id);
      else tabIds.push(tabWithTime.id);
      return { ...ws, tabIds, activeTabId: activate ? tabWithTime.id : ws.activeTabId };
    });
    set({
      workspaces,
      tabs: { ...state.tabs, [tabWithTime.id]: tabWithTime },
      activeWorkspaceId: activate ? wsId : state.activeWorkspaceId,
      activeView: activate ? 'browser' : state.activeView,
      tabFocusNonce: activate ? state.tabFocusNonce + 1 : state.tabFocusNonce,
    });
    if (activate) useUI.getState().closeFind();
    if (url) {
      armLoadingTimeout(tabWithTime.id);
      void ensureTabNative(tabWithTime.id);
    }
    return tabWithTime.id;
  },

  openNewTab: (opts) => {
    const id = get().createTab({
      url: opts?.url,
      workspaceId: opts?.workspaceId,
      activate: opts?.activate !== false,
    });
    if (opts?.focusOmnibox && !opts?.url) useUI.getState().focusOmnibox();
    return id;
  },

  navigateToUrl: (tabId, rawUrl) => {
    if (!isHttpUrl(rawUrl)) return;
    const state = get();
    const tab = state.tabs[tabId];
    if (!tab) return;
    const base = tab.history.slice(0, tab.historyIndex + 1);
    if (base[base.length - 1] !== rawUrl) base.push(rawUrl);
    const historyIndex = base.length - 1;
    const placeholderTitle = !tab.title || tab.title === EMPTY_TITLE;
    const nextTab: Tab = {
      ...tab,
      url: rawUrl,
      history: base,
      historyIndex,
      isLoading: true,
      error: null,
      faviconFailed: false,
      title: placeholderTitle || !inTauri() ? titleForUrl(rawUrl) : tab.title,
    };
    set({
      tabs: { ...state.tabs, [tabId]: nextTab },
      activeView: 'browser',
      tabFocusNonce: state.tabFocusNonce + 1,
    });
    armLoadingTimeout(tabId);
    const fresh = get().tabs[tabId];
    if (!fresh) return;
    if (!fresh.native) {
      void ensureTabNative(tabId);
    } else if (inTauri()) {
      void engine.navigate(tabId, rawUrl).catch((err) => failTab(tabId, err));
    }
  },

  navigateInput: (raw, opts) => {
    const state = get();
    const url = normalizeInput(raw, getSearchEngine(state.settings.searchEngineId));
    if (!url) return;
    if (opts?.newTab) {
      get().createTab({ url });
      return;
    }
    const ws = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
    const activeId = ws?.activeTabId;
    const activeTab = activeId ? state.tabs[activeId] : undefined;
    if (!activeTab) {
      get().createTab({ url });
      return;
    }
    get().navigateToUrl(activeTab.id, url);
  },

  activateTab: (tabId) => {
    const state = get();
    if (!state.tabs[tabId]) return;
    const ws = state.workspaces.find((w) => w.tabIds.includes(tabId));
    if (!ws) return;
    const workspaces = state.workspaces.map((w) => (w.id === ws.id ? { ...w, activeTabId: tabId } : w));
    set({
      workspaces,
      activeWorkspaceId: ws.id,
      activeView: 'browser',
      tabFocusNonce: state.tabFocusNonce + 1,
    });
    useUI.getState().closeFind();
    const tab = get().tabs[tabId];
    if (tab && tab.url && !tab.native) void ensureTabNative(tabId);
  },

  closeTab: (tabId) => {
    const state = get();
    const tab = state.tabs[tabId];
    if (!tab) return;
    const ws = state.workspaces.find((w) => w.tabIds.includes(tabId));
    if (!ws) return;
    clearLoadingTimer(tabId);
    if (tab.native) void engine.closeTab(tabId).catch(() => {});

    const wasActiveInWs = ws.activeTabId === tabId;
    const removedIndex = ws.tabIds.indexOf(tabId);
    const newTabs = { ...state.tabs };
    delete newTabs[tabId];

    let workspaces = state.workspaces.map((w) => {
      if (w.id !== ws.id) return w;
      let tabIds = w.tabIds.filter((id) => id !== tabId);
      let activeTabId = w.activeTabId;
      if (!tabIds.length) {
        const fresh = makeTab(w.id);
        newTabs[fresh.id] = fresh;
        tabIds = [fresh.id];
        activeTabId = fresh.id;
      } else if (wasActiveInWs) {
        activeTabId = tabIds[clampIndex(removedIndex, 0, tabIds.length - 1)];
      }
      return { ...w, tabIds, activeTabId };
    });

    const closedTabs = ws.private
      ? state.closedTabs
      : [...state.closedTabs, { tab: stripTab(tab), workspaceId: ws.id, index: removedIndex }].slice(-25);

    if (state.activeWorkspaceId === ws.id && wasActiveInWs) {
      useUI.getState().closeFind();
      workspaces = workspaces.map((w) => (w.id === ws.id ? { ...w, activeTabId: w.activeTabId } : w));
    }
    const activeChanged = state.activeWorkspaceId === ws.id && wasActiveInWs;
    set({
      tabs: newTabs,
      workspaces,
      closedTabs,
      tabFocusNonce: activeChanged ? state.tabFocusNonce + 1 : state.tabFocusNonce,
    });
  },

  closeOtherTabs: (tabId) => {
    const state = get();
    const tab = state.tabs[tabId];
    if (!tab) return;
    const ws = state.workspaces.find((w) => w.id === tab.workspaceId);
    if (!ws) return;
    const others = ws.tabIds.filter((id) => id !== tabId);
    for (const id of others) get().closeTab(id);
    get().activateTab(tabId);
  },

  duplicateTab: (tabId) => {
    const state = get();
    const tab = state.tabs[tabId];
    if (!tab) return;
    const ws = state.workspaces.find((w) => w.id === tab.workspaceId);
    if (!ws) return;
    const index = ws.tabIds.indexOf(tabId);
    get().createTab({
      workspaceId: ws.id,
      url: tab.url || undefined,
      title: tab.url ? tab.title : undefined,
      index: index >= 0 ? index + 1 : undefined,
      activate: true,
    });
  },

  reopenClosedTab: () => {
    const state = get();
    const closed = state.closedTabs[state.closedTabs.length - 1];
    if (!closed) {
      useUI.getState().pushToast('没有可恢复的标签页', 'info');
      return;
    }
    const ws = state.workspaces.find((w) => w.id === closed.workspaceId);
    const wsId = ws?.id ?? state.activeWorkspaceId;
    set({ closedTabs: state.closedTabs.slice(0, -1) });
    get().createTab({
      workspaceId: wsId,
      url: isHttpUrl(closed.tab.url) ? closed.tab.url : undefined,
      title: closed.tab.url ? closed.tab.title : undefined,
      index: closed.index,
      activate: true,
    });
  },

  reorderTab: (workspaceId, from, to) => {
    set((s) => ({
      workspaces: s.workspaces.map((w) => {
        if (w.id !== workspaceId) return w;
        const tabIds = [...w.tabIds];
        if (from < 0 || from >= tabIds.length) return w;
        const target = clampIndex(to, 0, tabIds.length - 1);
        const [moved] = tabIds.splice(from, 1);
        tabIds.splice(target, 0, moved);
        return { ...w, tabIds };
      }),
    }));
  },

  cycleTab: (dir) => {
    const state = get();
    const ws = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
    if (!ws || ws.tabIds.length < 2) return;
    const idx = ws.tabIds.indexOf(ws.activeTabId);
    const next = ws.tabIds[(idx + dir + ws.tabIds.length) % ws.tabIds.length];
    get().activateTab(next);
  },

  switchWorkspace: (id) => {
    const state = get();
    const ws = state.workspaces.find((w) => w.id === id);
    if (!ws) return;
    set({
      activeWorkspaceId: id,
      activeView: 'browser',
      tabFocusNonce: state.tabFocusNonce + 1,
    });
    useUI.getState().closeFind();
    const tab = get().tabs[ws.activeTabId];
    if (tab && tab.url && !tab.native) void ensureTabNative(tab.id);
  },

  addWorkspace: (input) => {
    const name = input.name.trim().slice(0, 24) || '新工作区';
    const color = input.color || WORKSPACE_COLORS[0].value;
    const glyph = (input.glyph.trim() || name.slice(0, 1) || 'E').slice(0, 2);
    const { workspace, tab } = makeWorkspace(name, glyph, color, input.private);
    set((s) => ({
      workspaces: [...s.workspaces, workspace],
      tabs: { ...s.tabs, [tab.id]: tab },
      activeWorkspaceId: workspace.id,
      activeView: 'browser',
      tabFocusNonce: s.tabFocusNonce + 1,
    }));
    useUI.getState().closeFind();
    useUI.getState().focusOmnibox();
  },

  updateWorkspace: (id, patch) => {
    set((s) => ({
      workspaces: s.workspaces.map((w) => {
        if (w.id !== id) return w;
        const next = { ...w, ...patch };
        if (typeof patch.name === 'string') next.name = patch.name.trim().slice(0, 24) || w.name;
        if (typeof patch.glyph === 'string') next.glyph = (patch.glyph.trim() || w.glyph).slice(0, 2);
        return next;
      }),
    }));
  },

  deleteWorkspace: (id) => {
    const state = get();
    if (state.workspaces.length <= 1) {
      useUI.getState().pushToast('至少保留一个工作区', 'warning');
      return;
    }
    const ws = state.workspaces.find((w) => w.id === id);
    if (!ws) return;
    const tabs = { ...state.tabs };
    for (const tabId of ws.tabIds) {
      const tab = tabs[tabId];
      if (tab?.native) void engine.closeTab(tabId).catch(() => {});
      clearLoadingTimer(tabId);
      delete tabs[tabId];
    }
    const workspaces = state.workspaces.filter((w) => w.id !== id);
    const activeWorkspaceId = state.activeWorkspaceId === id ? workspaces[0].id : state.activeWorkspaceId;
    const activeChanged = state.activeWorkspaceId === id;
    set({
      tabs,
      workspaces,
      activeWorkspaceId,
      closedTabs: state.closedTabs.filter((c) => c.workspaceId !== id),
      activeView: 'browser',
      tabFocusNonce: activeChanged ? state.tabFocusNonce + 1 : state.tabFocusNonce,
    });
    useUI.getState().pushToast('工作区已删除', 'info', ws.name);
    const nextWs = workspaces.find((w) => w.id === activeWorkspaceId);
    const nextTab = nextWs ? get().tabs[nextWs.activeTabId] : undefined;
    if (nextTab?.url && !nextTab.native) void ensureTabNative(nextTab.id);
  },

  setActiveView: (view) => {
    set({ activeView: view });
    if (view !== 'browser') useUI.getState().closeFind();
  },

  goBack: () => {
    const state = get();
    const ws = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
    const tab = ws ? state.tabs[ws.activeTabId] : undefined;
    if (!tab || tab.historyIndex <= 0) return;
    if (!inTauri()) {
      const targetIndex = tab.historyIndex - 1;
      const targetUrl = tab.history[targetIndex];
      set({
        tabs: {
          ...state.tabs,
          [tab.id]: {
            ...tab,
            url: targetUrl,
            historyIndex: targetIndex,
            isLoading: true,
            error: null,
            faviconFailed: false,
            title: titleForUrl(targetUrl),
          },
        },
        tabFocusNonce: state.tabFocusNonce + 1,
      });
      armLoadingTimeout(tab.id);
      return;
    }
    if (!tab.native) return;
    set({ tabFocusNonce: state.tabFocusNonce + 1 });
    void engine.goBack(tab.id).catch((err) => failTab(tab.id, err));
  },

  goForward: () => {
    const state = get();
    const ws = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
    const tab = ws ? state.tabs[ws.activeTabId] : undefined;
    if (!tab || tab.historyIndex >= tab.history.length - 1) return;
    if (!inTauri()) {
      const targetIndex = tab.historyIndex + 1;
      const targetUrl = tab.history[targetIndex];
      set({
        tabs: {
          ...state.tabs,
          [tab.id]: {
            ...tab,
            url: targetUrl,
            historyIndex: targetIndex,
            isLoading: true,
            error: null,
            faviconFailed: false,
            title: titleForUrl(targetUrl),
          },
        },
        tabFocusNonce: state.tabFocusNonce + 1,
      });
      armLoadingTimeout(tab.id);
      return;
    }
    if (!tab.native) return;
    set({ tabFocusNonce: state.tabFocusNonce + 1 });
    void engine.goForward(tab.id).catch((err) => failTab(tab.id, err));
  },

  reloadTab: (tabId, hard = false) => {
    const state = get();
    const ws = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
    const id = tabId ?? ws?.activeTabId;
    if (!id) return;
    const tab = state.tabs[id];
    if (!tab || !tab.url) return;
    if (!tab.native) {
      void ensureTabNative(id);
      return;
    }
    const nextTab: Tab = {
      ...tab,
      isLoading: true,
      error: null,
      faviconFailed: false,
      reloadNonce: tab.reloadNonce + 1,
    };
    set({
      tabs: { ...state.tabs, [id]: nextTab },
      tabFocusNonce: state.tabFocusNonce + 1,
    });
    armLoadingTimeout(id);
    if (inTauri()) {
      // 桌面端刷新统一调用系统 WebView 的 reload；hard 参数保留给未来的绕过缓存能力。
      void (hard ? engine.reload(id) : engine.reload(id)).catch((err) => failTab(id, err));
    }
  },

  stopLoading: (tabId) => {
    const state = get();
    const ws = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
    const id = tabId ?? ws?.activeTabId;
    if (!id) return;
    const tab = state.tabs[id];
    if (!tab) return;
    clearLoadingTimer(id);
    setTabFields(id, { isLoading: false });
    if (tab.native && inTauri()) void engine.stop(id).catch(() => {});
  },

  setZoom: (tabId, factor) => {
    const tab = get().tabs[tabId];
    if (!tab) return;
    const clamped = Math.min(3, Math.max(0.5, Math.round(factor * 100) / 100));
    setTabFields(tabId, { zoom: clamped });
    if (tab.native && inTauri()) void engine.setZoom(tabId, clamped).catch(() => {});
  },

  zoomStep: (dir) => {
    const state = get();
    const ws = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
    const tab = ws ? state.tabs[ws.activeTabId] : undefined;
    if (!tab) return;
    let next = 1;
    if (dir === 0) {
      next = 1;
    } else {
      const current = tab.zoom || 1;
      if (dir > 0) {
        next = ZOOM_LEVELS.find((z) => z > current + 0.001) ?? ZOOM_LEVELS[ZOOM_LEVELS.length - 1];
      } else {
        next = [...ZOOM_LEVELS].reverse().find((z) => z < current - 0.001) ?? ZOOM_LEVELS[0];
      }
    }
    get().setZoom(tab.id, next);
    useUI.getState().pushToast('页面缩放', 'info', Math.round(next * 100) + '%');
  },

  toggleBookmark: (tabId) => {
    const state = get();
    const ws = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
    const id = tabId ?? ws?.activeTabId;
    const tab = id ? state.tabs[id] : undefined;
    if (!tab || !tab.url || !isHttpUrl(tab.url)) {
      useUI.getState().pushToast('当前页面无法收藏', 'warning');
      return;
    }
    const existing = state.bookmarks.find((b) => b.url === tab.url);
    if (existing) {
      set({ bookmarks: state.bookmarks.filter((b) => b.id !== existing.id) });
      useUI.getState().pushToast('已取消收藏', 'info', existing.title);
      return;
    }
    const title = tab.title && tab.title !== EMPTY_TITLE ? tab.title : titleForUrl(tab.url);
    const bookmark: Bookmark = { id: uid('b'), url: tab.url, title, addedAt: Date.now() };
    set({ bookmarks: [bookmark, ...state.bookmarks] });
    useUI.getState().pushToast('已添加到书签', 'success', title);
  },

  addBookmark: (input) => {
    const url = input.url.trim();
    if (!isHttpUrl(url)) {
      useUI.getState().pushToast('请输入有效的 http(s) 网址', 'warning');
      return false;
    }
    const state = get();
    if (state.bookmarks.some((b) => b.url === url)) {
      useUI.getState().pushToast('该网址已在书签中', 'info');
      return false;
    }
    const title = (input.title || '').trim().slice(0, 80) || titleForUrl(url);
    const bookmark: Bookmark = { id: uid('b'), url, title, addedAt: Date.now() };
    set({ bookmarks: [bookmark, ...state.bookmarks] });
    useUI.getState().pushToast('书签已保存', 'success', title);
    return true;
  },

  removeBookmark: (id) => {
    set((s) => ({ bookmarks: s.bookmarks.filter((b) => b.id !== id) }));
  },

  removeHistoryEntry: (id) => {
    set((s) => ({ history: s.history.filter((h) => h.id !== id) }));
  },

  clearHistory: () => {
    set({ history: [] });
    useUI.getState().pushToast('历史记录已清空', 'success');
  },

  removeDownload: (id) => {
    set((s) => ({ downloads: s.downloads.filter((d) => d.id !== id) }));
  },

  clearDownloads: () => {
    set({ downloads: [] });
    useUI.getState().pushToast('下载记录已清空', 'info', '已下载的文件仍保留在磁盘上');
  },

  addShortcut: (input) => {
    let url = input.url.trim();
    if (!isHttpUrl(url)) {
      const fixed = normalizeInput(url, getSearchEngine(get().settings.searchEngineId));
      if (!fixed || !isHttpUrl(fixed)) {
        useUI.getState().pushToast('请输入有效的网址', 'warning');
        return false;
      }
      url = fixed;
    }
    const state = get();
    if (state.shortcuts.some((s) => s.url === url)) {
      useUI.getState().pushToast('该快捷方式已存在', 'info');
      return false;
    }
    const title = (input.title || '').trim().slice(0, 28) || titleForUrl(url);
    const palette = DIAL_COLORS[state.shortcuts.length % DIAL_COLORS.length];
    const shortcut: SpeedDial = {
      id: uid('sd'),
      title,
      url,
      icon: inferDialIcon(title, url),
      from: palette.from,
      to: palette.to,
    };
    set({ shortcuts: [...state.shortcuts, shortcut] });
    useUI.getState().pushToast('快捷方式已添加', 'success', title);
    return true;
  },

  removeShortcut: (id) => {
    set((s) => ({ shortcuts: s.shortcuts.filter((x) => x.id !== id) }));
  },

  updateSettings: (patch) => {
    set((s) => ({ settings: { ...s.settings, ...patch } }));
  },

  clearLocalData: () => {
    set({ history: [], downloads: [], closedTabs: [] });
    useUI.getState().pushToast('本地记录已清除', 'success', '历史记录、下载记录与已关闭标签页已移除');
  },

  ensureActiveTabLoaded: () => {
    const state = get();
    const ws = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
    const tab = ws ? state.tabs[ws.activeTabId] : undefined;
    if (tab && tab.url && !tab.native) void ensureTabNative(tab.id);
  },

  handleEngineEvent: (ev) => {
    if (ev.type === 'download') {
      const payload = ev.download;
      if (!payload) return;
      const state = get();
      if (payload.state === 'started') {
        if (state.downloads.some((d) => d.id === payload.id)) return;
        const item: DownloadItem = {
          id: payload.id,
          url: payload.url,
          filename: payload.filename,
          path: payload.path,
          state: 'downloading',
          startedAt: Date.now(),
        };
        set({ downloads: [item, ...state.downloads].slice(0, DOWNLOAD_LIMIT) });
        useUI.getState().pushToast('开始下载', 'info', payload.filename);
        return;
      }
      const finishedState = payload.success ? 'done' : 'failed';
      let found = false;
      const updated = state.downloads.map((d) => {
        if (d.id !== payload.id) return d;
        found = true;
        return {
          ...d,
          filename: payload.filename || d.filename,
          path: payload.path || d.path,
          state: finishedState,
          sizeBytes: payload.sizeBytes,
          finishedAt: Date.now(),
        } as DownloadItem;
      });
      if (!found) {
        updated.unshift({
          id: payload.id,
          url: payload.url,
          filename: payload.filename,
          path: payload.path,
          state: finishedState,
          sizeBytes: payload.sizeBytes,
          startedAt: Date.now(),
          finishedAt: Date.now(),
        });
      }
      set({ downloads: updated.slice(0, DOWNLOAD_LIMIT) });
      useUI.getState().pushToast(payload.success ? '下载完成' : '下载失败', payload.success ? 'success' : 'error', payload.filename);
      return;
    }

    if (ev.type === 'action' || ev.type === 'blocked') {
      if (ev.type === 'blocked') useUI.getState().pushToast('已拦截', 'warning', ev.message ?? '不支持的协议');
      return;
    }

    if (ev.type === 'find') {
      if (ev.query && typeof ev.found === 'boolean') useUI.getState().setFindResult(ev.query, ev.found);
      return;
    }

    const state = get();
    const tab = state.tabs[ev.tabId];
    if (!tab) return;

    if (ev.type === 'new-window') {
      if (ev.url && isHttpUrl(ev.url)) {
        state.createTab({ workspaceId: tab.workspaceId, url: ev.url, activate: true });
      }
      return;
    }

    if (ev.type === 'load-start' && ev.url) {
      reconcileTabUrl(ev.tabId, ev.url, false);
      setTabFields(ev.tabId, { isLoading: true, error: null });
      armLoadingTimeout(ev.tabId);
      return;
    }

    if (ev.type === 'load-end' && ev.url) {
      const fresh = get().tabs[ev.tabId];
      if (!fresh) return;
      const top = fresh.history[fresh.historyIndex];
      reconcileTabUrl(ev.tabId, ev.url, fresh.isLoading && top !== ev.url);
      clearLoadingTimer(ev.tabId);
      setTabFields(ev.tabId, { isLoading: false, error: null });
      get().handlePreviewIframeLoad(ev.tabId);
      return;
    }

    if (ev.type === 'url-changed' && ev.url) {
      const before = get().tabs[ev.tabId];
      if (!before) return;
      const beforeUrl = before.url;
      reconcileTabUrl(ev.tabId, ev.url, false);
      if (beforeUrl !== ev.url && !before.isLoading) {
        get().handlePreviewIframeLoad(ev.tabId);
      }
      return;
    }

    if (ev.type === 'title' && ev.title) {
      setTabFields(ev.tabId, { title: ev.title, faviconFailed: false });
      const ws = state.workspaces.find((w) => w.id === tab.workspaceId);
      if (!ws?.private) updateHistoryTitle(tab.url, ev.title);
    }
  },

  handlePreviewIframeLoad: (tabId) => {
    const state = get();
    const tab = state.tabs[tabId];
    if (!tab || !tab.url) return;
    clearLoadingTimer(tabId);
    if (tab.isLoading) setTabFields(tabId, { isLoading: false, error: null });
    const fresh = get();
    const current = fresh.tabs[tabId];
    if (!current || !isHttpUrl(current.url)) return;
    const ws = fresh.workspaces.find((w) => w.id === current.workspaceId);
    if (ws?.private) return;
    const now = Date.now();
    const title = current.title && current.title !== EMPTY_TITLE ? current.title : titleForUrl(current.url);
    const latest = fresh.history[0];
    if (latest && latest.url === current.url && now - latest.visitedAt < 5 * 60 * 1000) {
      if (latest.title !== title) {
        set({ history: [{ ...latest, title, visitedAt: now }, ...fresh.history.slice(1)] });
      }
      return;
    }
    const entry: HistoryEntry = { id: uid('h'), url: current.url, title, visitedAt: now };
    set({ history: [entry, ...fresh.history].slice(0, HISTORY_LIMIT) });
  },

  reconcilePreviewLocation: (tabId, href, title) => {
    if (!isHttpUrl(href)) return;
    reconcileTabUrl(tabId, href, false);
    if (title) setTabFields(tabId, { title: title.trim() || titleForUrl(href) });
    get().handlePreviewIframeLoad(tabId);
  },

  bumpFocusNonce: () => set((s) => ({ tabFocusNonce: s.tabFocusNonce + 1 })),
}));

/* ------------------------------------------------------------------ */
/* Selectors                                                           */
/* ------------------------------------------------------------------ */

export function selectActiveWorkspace(state: BrowserState): Workspace {
  return state.workspaces.find((w) => w.id === state.activeWorkspaceId) ?? state.workspaces[0];
}

export function selectActiveTab(state: BrowserState): Tab | null {
  const ws = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
  return ws ? state.tabs[ws.activeTabId] ?? null : null;
}

/* ------------------------------------------------------------------ */
/* Persistence (debounced)                                             */
/* ------------------------------------------------------------------ */

let sessionTimer: number | null = null;
let historyTimer: number | null = null;
let downloadsTimer: number | null = null;

function persistSession(): void {
  const state = useBrowser.getState();
  const tabs: Record<string, Tab> = {};
  for (const ws of state.workspaces) {
    for (const tabId of ws.tabIds) {
      const tab = state.tabs[tabId];
      if (tab) tabs[tabId] = stripTab(tab);
    }
  }
  const session: PersistedSession = {
    workspaces: state.workspaces,
    tabs,
    activeWorkspaceId: state.activeWorkspaceId,
    closedTabs: state.closedTabs.slice(-8),
  };
  saveValue(STORAGE_KEYS.session, session);
}

export function flushPersistedState(): void {
  if (sessionTimer) {
    window.clearTimeout(sessionTimer);
    sessionTimer = null;
    persistSession();
  }
  if (historyTimer) {
    window.clearTimeout(historyTimer);
    historyTimer = null;
    saveValue(STORAGE_KEYS.history, useBrowser.getState().history);
  }
  if (downloadsTimer) {
    window.clearTimeout(downloadsTimer);
    downloadsTimer = null;
    saveValue(STORAGE_KEYS.downloads, useBrowser.getState().downloads);
  }
}

useBrowser.subscribe((state, prev) => {
  if (
    state.workspaces !== prev.workspaces ||
    state.tabs !== prev.tabs ||
    state.activeWorkspaceId !== prev.activeWorkspaceId ||
    state.closedTabs !== prev.closedTabs
  ) {
    if (sessionTimer) window.clearTimeout(sessionTimer);
    sessionTimer = window.setTimeout(() => {
      sessionTimer = null;
      persistSession();
    }, 300);
  }
  if (state.history !== prev.history) {
    if (historyTimer) window.clearTimeout(historyTimer);
    historyTimer = window.setTimeout(() => {
      historyTimer = null;
      saveValue(STORAGE_KEYS.history, useBrowser.getState().history);
    }, 350);
  }
  if (state.bookmarks !== prev.bookmarks) saveValue(STORAGE_KEYS.bookmarks, state.bookmarks);
  if (state.downloads !== prev.downloads) {
    if (downloadsTimer) window.clearTimeout(downloadsTimer);
    downloadsTimer = window.setTimeout(() => {
      downloadsTimer = null;
      saveValue(STORAGE_KEYS.downloads, useBrowser.getState().downloads);
    }, 350);
  }
  if (state.settings !== prev.settings) saveValue(STORAGE_KEYS.settings, state.settings);
  if (state.shortcuts !== prev.shortcuts) saveValue(STORAGE_KEYS.shortcuts, state.shortcuts);
});

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', flushPersistedState);
}
