const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');

export function isMacPlatform(): boolean {
  return IS_MAC;
}

/** 将 'mod+Shift+T' 之类的快捷键描述渲染成平台习惯的文本。 */
export function formatShortcut(spec: string): string {
  const parts = spec.split('+').map((p) => {
    const l = p.toLowerCase();
    if (l === 'mod') return IS_MAC ? '⌘' : 'Ctrl';
    if (l === 'shift') return IS_MAC ? '⇧' : 'Shift';
    if (l === 'alt') return IS_MAC ? '⌥' : 'Alt';
    if (l === 'arrowleft') return '←';
    if (l === 'arrowright') return '→';
    if (l === 'tab') return 'Tab';
    if (l === 'plus') return '+';
    return p.length === 1 ? p.toUpperCase() : p;
  });
  return IS_MAC ? parts.join('') : parts.join(' + ');
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

/**
 * 主界面（浏览器外框）与注入脚本共用的快捷键映射。
 * 返回命令 id，未识别时返回 null。
 */
export function shortcutFromEvent(e: KeyboardEvent): string | null {
  const mod = e.metaKey || e.ctrlKey;
  const alt = e.altKey;
  const shift = e.shiftKey;
  const key = e.key;
  const lower = key.length === 1 ? key.toLowerCase() : key;

  if (mod && key === '+') return 'zoom-in';

  if (mod && shift && !alt) {
    if (lower === 't') return 'reopen-tab';
    if (key === 'Tab') return 'prev-tab';
    if (lower === 'r') return 'hard-reload';
    if (lower === 'b') return 'bookmarks';
    return null;
  }

  if (mod && !shift && !alt) {
    switch (lower) {
      case 't':
        return 'new-tab';
      case 'w':
        return 'close-tab';
      case 'l':
        return 'focus-omnibox';
      case 'k':
        return 'command-palette';
      case 'f':
        return 'find';
      case 'd':
        return 'bookmark';
      case 'h':
        return 'history';
      case 'j':
        return 'downloads';
      case 'r':
        return 'reload';
      case '[':
        return 'back';
      case ']':
        return 'forward';
      case '=':
        return 'zoom-in';
      case '-':
      case '_':
        return 'zoom-out';
      case '0':
        return 'zoom-reset';
      case 'Tab':
        return 'next-tab';
      case ',':
        return 'settings';
      default:
        return null;
    }
  }

  if (!mod && alt && !shift) {
    if (key === 'ArrowLeft') return 'back';
    if (key === 'ArrowRight') return 'forward';
  }

  if (!mod && !alt && key === 'F5') return 'reload';
  return null;
}
