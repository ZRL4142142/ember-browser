import type { SearchEngine } from '@/types';

const EXPLICIT_HTTP = /^https?:\/\//i;
const BLOCKED_SCHEME =
  /^(?:javascript|data|file|vbscript|blob|about|ftp|ftps|ws|wss|view-source|chrome|edge|brave|opera|mailto|tel|sms|magnet|intent|chrome-extension|moz-extension):/i;
const OTHER_SCHEME_WITH_SLASHES = /^[a-z][a-z0-9+.-]*:\/\//i;
const LOCAL_HOST = /^(?:localhost|(?:\d{1,3}\.){3}\d{1,3}|\[[0-9a-f:]+\])(?::\d{1,5})?(?:[/?#]|$)/i;
const IPV4 = /^(?:\d{1,3}\.){3}\d{1,3}$/;

export function isHttpUrl(value: string): boolean {
  if (!value) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function searchUrl(engine: SearchEngine, query: string): string {
  return engine.queryUrl.replace('%s', encodeURIComponent(query));
}

/**
 * 将地址栏输入解析成最终要访问的 URL：
 * - 完整 http(s) 链接直接访问
 * - 形如域名的输入自动补全协议（本地地址用 http，其余用 https）
 * - 其他内容（包括危险协议与普通词语）一律走搜索引擎
 */
export function normalizeInput(raw: string, engine: SearchEngine): string | null {
  const input = raw.trim();
  if (!input) return null;

  if (EXPLICIT_HTTP.test(input)) {
    try {
      const u = new URL(input);
      if (u.hostname) return u.href;
    } catch {
      /* fallthrough to search */
    }
    return searchUrl(engine, input);
  }

  if (BLOCKED_SCHEME.test(input) || OTHER_SCHEME_WITH_SLASHES.test(input)) {
    return searchUrl(engine, input);
  }

  if (!/\s/.test(input)) {
    const local = LOCAL_HOST.test(input);
    try {
      const u = new URL((local ? 'http://' : 'https://') + input);
      const host = u.hostname;
      const looksLikeHost =
        local ||
        host === 'localhost' ||
        host.indexOf('.') !== -1 ||
        IPV4.test(host) ||
        host.startsWith('[');
      if (looksLikeHost && host.length > 0) {
        if (local) {
          // 本地开发地址保留用户输入的端口与路径；其余域名走 https
          if (u.protocol !== 'http:' && u.protocol !== 'https:') return searchUrl(engine, input);
        }
        return u.href;
      }
    } catch {
      /* not a URL, search it */
    }
  }

  return searchUrl(engine, input);
}

export function isLikelyUrlInput(raw: string, engine: SearchEngine): boolean {
  const result = normalizeInput(raw, engine);
  if (!result) return false;
  const trimmed = raw.trim();
  if (EXPLICIT_HTTP.test(trimmed)) return true;
  return result !== searchUrl(engine, trimmed);
}

export function prettyUrl(url: string): string {
  if (!url) return '';
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return url;
    let host = u.hostname.replace(/^www\./i, '');
    if (u.port) host += ':' + u.port;
    const path = u.pathname === '/' ? '' : u.pathname;
    return host + path + u.search + u.hash;
  } catch {
    return url;
  }
}

export function hostOf(url: string): string {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

export function originOf(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.origin;
  } catch {
    return null;
  }
}

export function faviconUrlFor(url: string): string | null {
  const origin = originOf(url);
  if (!origin) return null;
  return origin + '/favicon.ico';
}

export function titleForUrl(url: string): string {
  return hostOf(url) || url;
}

export function zoomPercent(factor: number): string {
  return Math.round(factor * 100) + '%';
}
