import type { SearchEngine, Settings, ShortcutIcon, SpeedDial, ViewKind } from '@/types';

export const SEARCH_ENGINES: SearchEngine[] = [
  {
    id: 'bing',
    name: 'Bing',
    short: 'B',
    queryUrl: 'https://www.bing.com/search?q=%s',
    color: '#22D3EE',
    note: '微软必应 · 国内访问稳定',
  },
  {
    id: 'brave',
    name: 'Brave Search',
    short: 'S',
    queryUrl: 'https://search.brave.com/search?q=%s',
    color: '#FB923C',
    note: '独立索引 · 注重隐私',
  },
  {
    id: 'duckduckgo',
    name: 'DuckDuckGo',
    short: 'D',
    queryUrl: 'https://duckduckgo.com/?q=%s',
    color: '#FBBF24',
    note: '不追踪搜索历史',
  },
  {
    id: 'google',
    name: 'Google',
    short: 'G',
    queryUrl: 'https://www.google.com/search?q=%s',
    color: '#60A5FA',
    note: '全球覆盖率最高',
  },
  {
    id: 'baidu',
    name: '百度',
    short: '百',
    queryUrl: 'https://www.baidu.com/s?wd=%s',
    color: '#818CF8',
    note: '中文内容与本地服务',
  },
];

export function getSearchEngine(id: string): SearchEngine {
  return SEARCH_ENGINES.find((e) => e.id === id) ?? SEARCH_ENGINES[0];
}

export const WORKSPACE_COLORS = [
  { name: '余烬橙', value: '#FF6B1A' },
  { name: '琥珀', value: '#F59E0B' },
  { name: '珊瑚', value: '#FB7185' },
  { name: '紫罗兰', value: '#A78BFA' },
  { name: '天青', value: '#38BDF8' },
  { name: '翡翠', value: '#34D399' },
];

export const ZOOM_LEVELS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];

export const DEFAULT_SETTINGS: Settings = {
  searchEngineId: 'bing',
  profileName: '探索者',
  clock24h: true,
  glow: 'balanced',
  grain: true,
  motion: true,
};

export const DIAL_COLORS: { from: string; to: string; accent?: string }[] = [
  { from: '#FF8A3D', to: '#C2410C' },
  { from: '#FB923C', to: '#7C2D12' },
  { from: '#A78BFA', to: '#4C1D95' },
  { from: '#38BDF8', to: '#075985' },
  { from: '#34D399', to: '#065F46' },
  { from: '#FB7185', to: '#881337' },
  { from: '#FBBF24', to: '#78350F' },
  { from: '#2B2B33', to: '#101014' },
];

export const SHORTCUT_ICONS: ShortcutIcon[] = [
  'globe',
  'github',
  'mdn',
  'hn',
  'dribbble',
  'figma',
  'bilibili',
  'youtube',
  'wikipedia',
];

export const DEFAULT_SHORTCUTS: SpeedDial[] = [
  { id: 'sd-github', title: 'GitHub', url: 'https://github.com', icon: 'github', from: '#2F2F38', to: '#101014' },
  { id: 'sd-mdn', title: 'MDN Web Docs', url: 'https://developer.mozilla.org', icon: 'mdn', from: '#FF8A3D', to: '#C2410C' },
  { id: 'sd-hn', title: 'Hacker News', url: 'https://news.ycombinator.com', icon: 'hn', from: '#FF6B1A', to: '#7C2D12' },
  { id: 'sd-dribbble', title: 'Dribbble', url: 'https://dribbble.com', icon: 'dribbble', from: '#F472B6', to: '#9D174D' },
  { id: 'sd-figma', title: 'Figma', url: 'https://www.figma.com', icon: 'figma', from: '#8B5CF6', to: '#4C1D95' },
  { id: 'sd-bilibili', title: '哔哩哔哩', url: 'https://www.bilibili.com', icon: 'bilibili', from: '#38BDF8', to: '#075985' },
  { id: 'sd-youtube', title: 'YouTube', url: 'https://www.youtube.com', icon: 'youtube', from: '#F87171', to: '#991B1B' },
  { id: 'sd-wikipedia', title: 'Wikipedia', url: 'https://www.wikipedia.org', icon: 'wikipedia', from: '#D6D3D1', to: '#57534E' },
];

export const VIEW_META: Record<Exclude<ViewKind, 'browser'>, { title: string; eyebrow: string; description: string }> = {
  history: {
    title: '历史记录',
    eyebrow: 'CHRONICLE',
    description: '按时间回看你的每一次探索。历史记录只保存在这台设备上。',
  },
  bookmarks: {
    title: '书签',
    eyebrow: 'COLLECTION',
    description: '把值得反复打开的地方收进同一个收藏夹，随时一键抵达。',
  },
  downloads: {
    title: '下载',
    eyebrow: 'DOWNLOADS',
    description: '下载文件默认保存到系统下载目录下的 Ember 文件夹。',
  },
  settings: {
    title: '设置',
    eyebrow: 'PREFERENCES',
    description: '调整搜索引擎、外观与隐私偏好。所有配置仅保存在本机。',
  },
};
