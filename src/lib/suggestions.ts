import type { SearchEngine, Suggestion, Tab } from '@/types';
import { COMMANDS } from '@/lib/commands';
import { faviconUrlFor, isLikelyUrlInput, normalizeInput, prettyUrl, searchUrl } from '@/lib/url';
import type { Bookmark, HistoryEntry } from '@/types';

interface SuggestionSource {
  history: HistoryEntry[];
  bookmarks: Bookmark[];
  engine: SearchEngine;
}

/**
 * 生成地址栏下拉建议：访问 / 搜索 / 历史 / 书签 / 命令。
 * 所有建议都在本机生成，不向第三方发送输入内容。
 */
export function buildSuggestions(input: string, source: SuggestionSource, _tab?: Tab | null): Suggestion[] {
  const q = input.trim();
  const items: Suggestion[] = [];
  const seenUrls = new Set<string>();
  const seenCommands = new Set<string>();

  if (!q) {
    let added = 0;
    for (const h of source.history) {
      if (seenUrls.has(h.url)) continue;
      seenUrls.add(h.url);
      items.push({
        id: 'recent-' + h.id,
        kind: 'history',
        title: h.title || prettyUrl(h.url),
        subtitle: prettyUrl(h.url),
        url: h.url,
        faviconUrl: faviconUrlFor(h.url) ?? undefined,
        badge: '最近',
      });
      added += 1;
      if (added >= 4) break;
    }
    for (const b of source.bookmarks) {
      if (seenUrls.has(b.url)) continue;
      seenUrls.add(b.url);
      items.push({
        id: 'bm-' + b.id,
        kind: 'bookmark',
        title: b.title,
        subtitle: prettyUrl(b.url),
        url: b.url,
        faviconUrl: faviconUrlFor(b.url) ?? undefined,
        badge: '书签',
      });
      added += 1;
      if (added >= 6) break;
    }
    if (!added) {
      for (const cmd of COMMANDS.filter((c) => ['history', 'bookmarks', 'downloads', 'shortcuts'].includes(c.id))) {
        seenCommands.add(cmd.id);
        items.push({ id: 'cmd-' + cmd.id, kind: 'command', title: cmd.label, subtitle: cmd.description, command: cmd.id, badge: '命令' });
      }
    }
    return items;
  }

  const normalized = normalizeInput(q, source.engine);
  const search = searchUrl(source.engine, q);
  const likelyUrl = isLikelyUrlInput(q, source.engine);

  if (normalized && likelyUrl) {
    seenUrls.add(normalized);
    items.push({
      id: 'navigate',
      kind: 'navigate',
      title: prettyUrl(normalized) || normalized,
      subtitle: '访问网址',
      url: normalized,
      faviconUrl: faviconUrlFor(normalized) ?? undefined,
      badge: '打开',
    });
  }

  items.push({
    id: 'search',
    kind: 'search',
    title: q,
    subtitle: '使用 ' + source.engine.name + ' 搜索',
    url: search,
    badge: source.engine.short,
  });

  const lower = q.toLowerCase();
  let historyCount = 0;
  for (const h of source.history) {
    if (seenUrls.has(h.url)) continue;
    if (!h.title.toLowerCase().includes(lower) && !h.url.toLowerCase().includes(lower)) continue;
    seenUrls.add(h.url);
    items.push({
      id: 'history-' + h.id,
      kind: 'history',
      title: h.title || prettyUrl(h.url),
      subtitle: prettyUrl(h.url),
      url: h.url,
      faviconUrl: faviconUrlFor(h.url) ?? undefined,
      badge: '历史',
    });
    historyCount += 1;
    if (historyCount >= 4) break;
  }

  let bookmarkCount = 0;
  for (const b of source.bookmarks) {
    if (seenUrls.has(b.url)) continue;
    if (!b.title.toLowerCase().includes(lower) && !b.url.toLowerCase().includes(lower)) continue;
    seenUrls.add(b.url);
    items.push({
      id: 'bookmark-' + b.id,
      kind: 'bookmark',
      title: b.title,
      subtitle: prettyUrl(b.url),
      url: b.url,
      faviconUrl: faviconUrlFor(b.url) ?? undefined,
      badge: '书签',
    });
    bookmarkCount += 1;
    if (bookmarkCount >= 3) break;
  }

  const tokens = lower.split(/\s+/);
  let commandCount = 0;
  for (const cmd of COMMANDS) {
    if (cmd.id === 'command-palette' || seenCommands.has(cmd.id)) continue;
    const hay = (cmd.label + ' ' + cmd.description + ' ' + (cmd.keywords ?? '')).toLowerCase();
    if (!tokens.every((t) => hay.includes(t))) continue;
    seenCommands.add(cmd.id);
    items.push({
      id: 'command-' + cmd.id,
      kind: 'command',
      title: cmd.label,
      subtitle: cmd.description,
      command: cmd.id,
      badge: '命令',
    });
    commandCount += 1;
    if (commandCount >= 3) break;
  }

  return items.slice(0, 10);
}
