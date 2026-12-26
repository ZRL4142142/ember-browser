import type { Bounds } from '@/types';

const FALLBACK: Bounds = { x: 320, y: 100, width: 960, height: 680 };
let provider: (() => Bounds) | null = null;

/** ContentArea 挂载后注册真实内容槽的坐标（逻辑像素，相对窗口客户区）。 */
export function registerBoundsProvider(fn: () => Bounds): void {
  provider = fn;
}

export function getContentBounds(): Bounds {
  if (provider) {
    try {
      const b = provider();
      if (b && Number.isFinite(b.width) && Number.isFinite(b.height) && b.width > 1 && b.height > 1) {
        return b;
      }
    } catch {
      /* ignore */
    }
  }
  return { ...FALLBACK };
}
