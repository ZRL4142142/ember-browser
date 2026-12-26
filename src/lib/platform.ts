/** 是否运行在 Android 原生壳中（用于布局与窗口控制差异）。 */
export function isAndroidPlatform(): boolean {
  try {
    return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '');
  } catch {
    return false;
  }
}
