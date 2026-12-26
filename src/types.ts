export type ViewKind = 'browser' | 'history' | 'bookmarks' | 'downloads' | 'settings';

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Tab {
  id: string;
  workspaceId: string;
  title: string;
  /** 空字符串表示 Ember 内置的新标签页 */
  url: string;
  isLoading: boolean;
  /** 是否已经创建了原生 WebView（浏览器预览模式下为 iframe） */
  native: boolean;
  history: string[];
  historyIndex: number;
  zoom: number;
  createdAt: number;
  reloadNonce: number;
  faviconFailed: boolean;
  error: string | null;
}

export interface Workspace {
  id: string;
  name: string;
  glyph: string;
  color: string;
  /** 私密空间不会把访问写入本地历史 */
  private: boolean;
  tabIds: string[];
  activeTabId: string;
}

export interface HistoryEntry {
  id: string;
  url: string;
  title: string;
  visitedAt: number;
}

export interface Bookmark {
  id: string;
  url: string;
  title: string;
  addedAt: number;
}

export type DownloadState = 'downloading' | 'done' | 'failed';

export interface DownloadItem {
  id: string;
  url: string;
  filename: string;
  path: string;
  state: DownloadState;
  sizeBytes?: number;
  startedAt: number;
  finishedAt?: number;
}

export type ShortcutIcon =
  | 'github'
  | 'mdn'
  | 'hn'
  | 'dribbble'
  | 'figma'
  | 'bilibili'
  | 'youtube'
  | 'wikipedia'
  | 'globe';

export interface SpeedDial {
  id: string;
  title: string;
  url: string;
  icon: ShortcutIcon;
  from: string;
  to: string;
}

export interface Settings {
  searchEngineId: string;
  profileName: string;
  clock24h: boolean;
  glow: 'subtle' | 'balanced' | 'vivid';
  grain: boolean;
  motion: boolean;
}

export interface ClosedTab {
  tab: Tab;
  workspaceId: string;
  index: number;
}

export interface DownloadPayload {
  id: string;
  url: string;
  filename: string;
  path: string;
  state: 'started' | 'finished';
  success: boolean;
  sizeBytes?: number;
}

export interface EngineEvent {
  type:
    | 'load-start'
    | 'load-end'
    | 'title'
    | 'url-changed'
    | 'new-window'
    | 'action'
    | 'blocked'
    | 'find'
    | 'download';
  tabId: string;
  url?: string;
  title?: string;
  action?: string;
  query?: string;
  found?: boolean;
  download?: DownloadPayload;
  message?: string;
}

export interface RuntimeInfo {
  engine: string;
  version: string;
  platform: string;
  arch: string;
  appVersion: string;
  downloadsDir: string;
  webviewMulti: boolean;
}

export type SearchEngineId = 'bing' | 'brave' | 'duckduckgo' | 'google' | 'baidu';

export interface SearchEngine {
  id: SearchEngineId;
  name: string;
  short: string;
  queryUrl: string;
  color: string;
  note: string;
}

export interface Suggestion {
  id: string;
  kind: 'navigate' | 'search' | 'history' | 'bookmark' | 'command';
  title: string;
  subtitle: string;
  url?: string;
  command?: string;
  faviconUrl?: string;
  badge?: string;
}
