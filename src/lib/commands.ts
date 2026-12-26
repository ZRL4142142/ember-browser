import type { Bookmark } from '@/types';
import { engine } from '@/lib/engine';
import { useBrowser, selectActiveTab, selectActiveWorkspace } from '@/store/browser';
import { useUI } from '@/store/ui';

export type CommandGroup = '标签页' | '导航' | '页面' | '工具';

export interface CommandDef {
  id: string;
  label: string;
  description: string;
  group: CommandGroup;
  icon: string;
  shortcut?: string;
  keywords?: string;
  run: () => void;
}

function activeTab() {
  return selectActiveTab(useBrowser.getState());
}

function activeWorkspace() {
  return selectActiveWorkspace(useBrowser.getState());
}

export const COMMANDS: CommandDef[] = [
  {
    id: 'new-tab',
    label: '新建标签页',
    description: '打开一个空白起始页并聚焦地址栏',
    group: '标签页',
    icon: 'plus',
    shortcut: 'mod+T',
    keywords: 'new tab open',
    run: () => useBrowser.getState().openNewTab({ focusOmnibox: true }),
  },
  {
    id: 'new-workspace',
    label: '新建工作区',
    description: '为项目或身份创建独立的标签空间',
    group: '标签页',
    icon: 'layers',
    keywords: 'workspace space group',
    run: () => useUI.getState().setWorkspaceDialogOpen(true),
  },
  {
    id: 'duplicate-tab',
    label: '复制当前标签页',
    description: '在当前标签页右侧创建一个相同页面的副本',
    group: '标签页',
    icon: 'copy',
    keywords: 'duplicate clone tab',
    run: () => {
      const tab = activeTab();
      if (tab) useBrowser.getState().duplicateTab(tab.id);
    },
  },
  {
    id: 'close-tab',
    label: '关闭当前标签页',
    description: '关闭当前标签页并切换到相邻标签',
    group: '标签页',
    icon: 'x',
    shortcut: 'mod+W',
    keywords: 'close tab',
    run: () => {
      const tab = activeTab();
      if (tab) useBrowser.getState().closeTab(tab.id);
    },
  },
  {
    id: 'close-others',
    label: '关闭其他标签页',
    description: '只保留当前工作区中的活动标签页',
    group: '标签页',
    icon: 'x-circle',
    keywords: 'close others tabs',
    run: () => {
      const tab = activeTab();
      if (tab) useBrowser.getState().closeOtherTabs(tab.id);
    },
  },
  {
    id: 'reopen-tab',
    label: '恢复已关闭的标签页',
    description: '重新打开最近关闭的一个标签页',
    group: '标签页',
    icon: 'rotate-ccw',
    shortcut: 'mod+Shift+T',
    keywords: 'reopen restore undo closed',
    run: () => useBrowser.getState().reopenClosedTab(),
  },
  {
    id: 'next-tab',
    label: '下一个标签页',
    description: '切换到工作区中的下一个标签页',
    group: '标签页',
    icon: 'arrow-right',
    shortcut: 'mod+Tab',
    keywords: 'next tab switch',
    run: () => useBrowser.getState().cycleTab(1),
  },
  {
    id: 'prev-tab',
    label: '上一个标签页',
    description: '切换到工作区中的上一个标签页',
    group: '标签页',
    icon: 'arrow-left',
    shortcut: 'mod+Shift+Tab',
    keywords: 'previous prev tab switch',
    run: () => useBrowser.getState().cycleTab(-1),
  },
  {
    id: 'back',
    label: '后退',
    description: '返回上一页',
    group: '导航',
    icon: 'chevron-left',
    shortcut: 'Alt+ArrowLeft',
    keywords: 'back previous history',
    run: () => useBrowser.getState().goBack(),
  },
  {
    id: 'forward',
    label: '前进',
    description: '前往下一页',
    group: '导航',
    icon: 'chevron-right',
    shortcut: 'Alt+ArrowRight',
    keywords: 'forward next history',
    run: () => useBrowser.getState().goForward(),
  },
  {
    id: 'reload',
    label: '刷新页面',
    description: '重新加载当前网页',
    group: '导航',
    icon: 'refresh-cw',
    shortcut: 'mod+R',
    keywords: 'reload refresh',
    run: () => useBrowser.getState().reloadTab(undefined, false),
  },
  {
    id: 'hard-reload',
    label: '强制刷新',
    description: '重新加载当前网页并重置加载状态（由系统 WebView 执行标准刷新）',
    group: '导航',
    icon: 'refresh-ccw',
    shortcut: 'mod+Shift+R',
    keywords: 'hard reload refresh cache',
    run: () => useBrowser.getState().reloadTab(undefined, true),
  },
  {
    id: 'focus-omnibox',
    label: '聚焦地址栏',
    description: '选中当前网址，输入新网址或搜索内容',
    group: '导航',
    icon: 'search',
    shortcut: 'mod+L',
    keywords: 'address bar url omnibox location',
    run: () => useUI.getState().focusOmnibox(),
  },
  {
    id: 'find',
    label: '在页面中查找',
    description: '在当前网页内查找文本',
    group: '页面',
    icon: 'scan-search',
    shortcut: 'mod+F',
    keywords: 'find search in page text',
    run: () => {
      const tab = activeTab();
      if (tab && tab.url) useUI.getState().openFind();
      else useUI.getState().pushToast('当前页面不支持页内查找', 'info');
    },
  },
  {
    id: 'zoom-in',
    label: '放大页面',
    description: '将当前网页放大一档',
    group: '页面',
    icon: 'zoom-in',
    shortcut: 'mod+Plus',
    keywords: 'zoom in bigger',
    run: () => useBrowser.getState().zoomStep(1),
  },
  {
    id: 'zoom-out',
    label: '缩小页面',
    description: '将当前网页缩小一档',
    group: '页面',
    icon: 'zoom-out',
    shortcut: 'mod+-',
    keywords: 'zoom out smaller',
    run: () => useBrowser.getState().zoomStep(-1),
  },
  {
    id: 'zoom-reset',
    label: '重置缩放',
    description: '将当前网页恢复到 100%',
    group: '页面',
    icon: 'maximize-2',
    shortcut: 'mod+0',
    keywords: 'zoom reset actual size',
    run: () => useBrowser.getState().zoomStep(0),
  },
  {
    id: 'bookmark',
    label: '收藏当前页面',
    description: '把当前网页加入书签，再次执行可取消',
    group: '页面',
    icon: 'bookmark',
    shortcut: 'mod+D',
    keywords: 'bookmark favorite save star',
    run: () => useBrowser.getState().toggleBookmark(),
  },
  {
    id: 'history',
    label: '打开历史记录',
    description: '按时间浏览本机保存的访问记录',
    group: '工具',
    icon: 'history',
    shortcut: 'mod+H',
    keywords: 'history chronicle visited',
    run: () => useBrowser.getState().setActiveView('history'),
  },
  {
    id: 'bookmarks',
    label: '打开书签',
    description: '查看和管理收藏的网页',
    group: '工具',
    icon: 'bookmarks',
    shortcut: 'mod+Shift+B',
    keywords: 'bookmarks favorites collection',
    run: () => useBrowser.getState().setActiveView('bookmarks'),
  },
  {
    id: 'downloads',
    label: '打开下载',
    description: '查看下载记录与文件位置',
    group: '工具',
    icon: 'download',
    shortcut: 'mod+J',
    keywords: 'downloads files',
    run: () => useBrowser.getState().setActiveView('downloads'),
  },
  {
    id: 'settings',
    label: '打开设置',
    description: '调整搜索引擎、外观与隐私偏好',
    group: '工具',
    icon: 'settings',
    shortcut: 'mod+,',
    keywords: 'settings preferences options',
    run: () => useBrowser.getState().setActiveView('settings'),
  },
  {
    id: 'shortcuts',
    label: '查看快捷键',
    description: '打开完整的快捷键速查表',
    group: '工具',
    icon: 'keyboard',
    shortcut: '?',
    keywords: 'shortcuts hotkeys keys help',
    run: () => useUI.getState().setShortcutsOpen(true),
  },
  {
    id: 'toggle-sidebar',
    label: '折叠 / 展开侧边栏',
    description: '在专注视图与完整标签列表之间切换',
    group: '工具',
    icon: 'panel-left',
    keywords: 'sidebar collapse expand focus',
    run: () => useUI.getState().toggleSidebar(),
  },
  {
    id: 'open-devtools',
    label: '打开网页开发者工具',
    description: '检查当前标签页的页面元素与控制台',
    group: '工具',
    icon: 'code',
    keywords: 'devtools inspector console developer',
    run: () => {
      const tab = activeTab();
      if (tab && tab.native) void engine.openDevtools(tab.id).catch(() => useUI.getState().pushToast('无法打开开发者工具', 'error'));
      else useUI.getState().pushToast('当前标签页没有可检查的网页', 'info');
    },
  },
  {
    id: 'clear-data',
    label: '清除本地记录…',
    description: '清除历史记录、下载记录与已关闭标签页',
    group: '工具',
    icon: 'trash-2',
    keywords: 'clear data history privacy delete',
    run: () => useUI.getState().setClearDataOpen(true),
  },
  {
    id: 'command-palette',
    label: '打开命令面板',
    description: '搜索并执行浏览器命令',
    group: '工具',
    icon: 'command',
    shortcut: 'mod+K',
    keywords: 'command palette actions',
    run: () => useUI.getState().toggleCommand(),
  },
];

export const COMMAND_MAP: Record<string, CommandDef> = Object.fromEntries(COMMANDS.map((c) => [c.id, c]));

export function runCommand(id: string): void {
  const cmd = COMMAND_MAP[id];
  if (!cmd) return;
  try {
    cmd.run();
  } catch (err) {
    useUI.getState().pushToast('命令执行失败', 'error', err instanceof Error ? err.message : String(err));
  }
}

export function searchCommands(query: string): CommandDef[] {
  const q = query.trim().toLowerCase();
  if (!q) return COMMANDS.filter((c) => c.id !== 'command-palette');
  const tokens = q.split(/\s+/);
  return COMMANDS.filter((c) => {
    const hay = (c.label + ' ' + c.description + ' ' + c.group + ' ' + (c.keywords ?? '') + ' ' + (c.shortcut ?? '')).toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
}

export function bookmarkFromCurrent(): Bookmark | null {
  const tab = activeTab();
  if (!tab || !tab.url) return null;
  return { id: '', url: tab.url, title: tab.title, addedAt: Date.now() };
}

export function currentContext() {
  return { tab: activeTab(), workspace: activeWorkspace() };
}
