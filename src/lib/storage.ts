import type {
  Bookmark,
  ClosedTab,
  DownloadItem,
  HistoryEntry,
  Settings,
  SpeedDial,
  Tab,
  Workspace,
} from '@/types';

export const STORAGE_KEYS = {
  session: 'ember.session.v1',
  history: 'ember.history.v1',
  bookmarks: 'ember.bookmarks.v1',
  downloads: 'ember.downloads.v1',
  settings: 'ember.settings.v1',
  shortcuts: 'ember.shortcuts.v1',
} as const;

export interface PersistedSession {
  workspaces: Workspace[];
  tabs: Record<string, Tab>;
  activeWorkspaceId: string;
  closedTabs: ClosedTab[];
}

export function loadValue<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed == null ? fallback : parsed;
  } catch {
    return fallback;
  }
}

export function saveValue(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 存储空间不足或隐私模式时静默失败，不影响浏览 */
  }
}
