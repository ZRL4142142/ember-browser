import type { DragEvent, MouseEvent } from 'react';
import { X } from 'lucide-react';
import type { Tab } from '@/types';
import { Favicon } from '@/components/Favicon';
import { hostOf } from '@/lib/url';
import { cn } from '@/lib/cn';

interface TabItemProps {
  tab: Tab;
  active: boolean;
  isPrivate: boolean;
  dragging: boolean;
  dropTarget: boolean;
  onActivate: () => void;
  onClose: () => void;
  onContextMenu: (e: MouseEvent) => void;
  onAuxClick: (e: MouseEvent) => void;
  onDragStart: (e: DragEvent<HTMLDivElement>) => void;
  onDragOver: (e: DragEvent<HTMLDivElement>) => void;
  onDragLeave: () => void;
  onDrop: (e: DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
}

export function TabItem({
  tab,
  active,
  isPrivate,
  dragging,
  dropTarget,
  onActivate,
  onClose,
  onContextMenu,
  onAuxClick,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}: TabItemProps) {
  const subtitle = tab.url ? hostOf(tab.url) || '网页' : isPrivate ? '私密起始页' : '起始页';

  return (
    <div
      role="tab"
      aria-selected={active}
      tabIndex={0}
      draggable
      onClick={onActivate}
      onAuxClick={(e) => {
        if (e.button === 1) {
          e.preventDefault();
          onAuxClick(e);
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu(e);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onActivate();
        }
      }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={cn(
        'group relative flex cursor-default select-none items-center gap-2.5 rounded-[13px] py-2 pl-2.5 pr-1.5 outline-none transition-all duration-150',
        active
          ? 'bg-gradient-to-r from-ember-500/[0.17] via-ember-500/[0.065] to-white/[0.02] text-cream shadow-[inset_0_0_0_1px_rgba(255,107,26,0.22),0_10px_24px_-16px_rgba(255,107,26,0.55)]'
          : 'text-mist/85 hover:bg-white/[0.04] hover:text-cream focus-visible:bg-white/[0.05]',
        dragging && 'opacity-35',
        dropTarget && 'shadow-[0_-2px_0_0_#FF6B1A,inset_0_0_0_1px_rgba(255,107,26,0.22)]',
      )}
    >
      {active ? (
        <span className="absolute left-0 top-1/2 h-4 w-[2.5px] -translate-y-1/2 rounded-r-full bg-ember-500 shadow-[0_0_10px_rgba(255,107,26,0.85)]" />
      ) : null}

      <Favicon url={tab.url} title={tab.title} size={18} className="opacity-95" />

      <div className="min-w-0 flex-1">
        <div className="truncate text-[12.5px] font-semibold leading-[1.15rem] tracking-[0.005em]">
          {tab.url ? tab.title || '加载中…' : '新建标签页'}
        </div>
        <div className={cn('truncate text-[10.5px] leading-4', active ? 'text-ember-200/55' : 'text-dim')}>{subtitle}</div>
      </div>

      {tab.isLoading ? <span className="ember-spinner mr-1 shrink-0" aria-label="加载中" /> : null}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className={cn(
          'flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-dim transition-all hover:bg-white/10 hover:text-cream',
          active ? 'opacity-70' : 'opacity-0 focus-visible:opacity-100 group-hover:opacity-100',
        )}
        aria-label="关闭标签页"
        title="关闭标签页"
      >
        <X size={13} strokeWidth={2} />
      </button>
    </div>
  );
}
