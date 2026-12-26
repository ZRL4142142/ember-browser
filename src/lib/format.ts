export function pad2(n: number): string {
  return n < 10 ? '0' + n : String(n);
}

export function formatClock(date: Date, use24h: boolean): { time: string; suffix: string } {
  let hours = date.getHours();
  let suffix = '';
  if (!use24h) {
    suffix = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
  }
  return { time: pad2(hours) + ':' + pad2(date.getMinutes()), suffix };
}

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

export function formatDateCN(date: Date): string {
  return date.getMonth() + 1 + '月' + date.getDate() + '日 · ' + WEEKDAYS[date.getDay()];
}

export function greetingFor(date: Date): string {
  const h = date.getHours();
  if (h < 5) return '夜深了';
  if (h < 9) return '早上好';
  if (h < 12) return '上午好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

export function formatBytes(bytes?: number): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return bytes + ' B';
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return (value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2)) + ' ' + units[idx];
}

export function formatTime(ts: number): string {
  const d = new Date(ts);
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

export function formatDateTime(ts: number): string {
  const d = new Date(ts);
  return d.getFullYear() + '/' + pad2(d.getMonth() + 1) + '/' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

export function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function dayGroup(ts: number, now = Date.now()): string {
  const diff = startOfDay(now) - startOfDay(ts);
  const day = 86400000;
  if (diff <= 0) return '今天';
  if (diff === day) return '昨天';
  if (diff === day * 2) return '前天';
  const d = new Date(ts);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return (sameYear ? '' : d.getFullYear() + '年') + (d.getMonth() + 1) + '月' + d.getDate() + '日';
}

export function formatRelative(ts: number, now = Date.now()): string {
  const diff = Math.max(0, now - ts);
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
  if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前';
  if (diff < 172800000) return '昨天 ' + formatTime(ts);
  return (new Date(ts).getMonth() + 1) + '月' + new Date(ts).getDate() + '日';
}

export function formatDownloadTime(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay ? '今天 ' + formatTime(ts) : formatRelative(ts);
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, Math.max(1, max - 1)) + '…';
}
