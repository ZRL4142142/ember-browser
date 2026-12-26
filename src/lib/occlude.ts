import { useLayoutEffect } from 'react';
import { useUI } from '@/store/ui';

/**
 * 原生子 WebView 的层级永远高于浏览器外框 DOM。任何会绘制到内容区的浮层
 * （地址栏下拉、菜单、Popover、Dialog）在打开期间都要登记遮挡，
 * ContentArea 会在遮挡期间隐藏原生 WebView，关闭后再显示。
 */
export function useOcclude(active: boolean): void {
  useLayoutEffect(() => {
    if (!active) return;
    useUI.getState().incOverlay();
    return () => useUI.getState().decOverlay();
  }, [active]);
}
