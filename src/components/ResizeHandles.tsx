import type { MouseEvent } from 'react';
import { appWindow, type ResizeDirection } from '@/lib/engine';
import { isAndroidPlatform } from '@/lib/platform';

const HANDLES: { dir: ResizeDirection; className: string }[] = [
  { dir: 'North', className: 'left-3 right-3 top-0 h-[4px] cursor-ns-resize' },
  { dir: 'South', className: 'bottom-0 left-3 right-3 h-[6px] cursor-ns-resize' },
  { dir: 'West', className: 'bottom-3 left-0 top-3 w-[5px] cursor-ew-resize' },
  { dir: 'East', className: 'bottom-3 right-0 top-3 w-[6px] cursor-ew-resize' },
  { dir: 'NorthWest', className: 'left-0 top-0 h-[12px] w-[12px] cursor-nwse-resize' },
  { dir: 'NorthEast', className: 'right-0 top-0 h-[12px] w-[12px] cursor-nesw-resize' },
  { dir: 'SouthWest', className: 'bottom-0 left-0 h-[12px] w-[12px] cursor-nesw-resize' },
  { dir: 'SouthEast', className: 'bottom-0 right-0 h-[14px] w-[14px] cursor-nwse-resize' },
];

/** 无边框窗口的自定义缩放手柄；右侧与底部留出 6px 画布留白，避免被原生子 WebView 遮挡。 */
export function ResizeHandles() {
  if (isAndroidPlatform()) return null;
  const start = (dir: ResizeDirection) => (e: MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    appWindow.startResize(dir);
  };
  return (
    <>
      {HANDLES.map((h) => (
        <div
          key={h.dir}
          onMouseDown={start(h.dir)}
          className={'fixed z-[300] ' + h.className}
          aria-hidden="true"
        />
      ))}
    </>
  );
}
