import { useBrowser } from '@/store/browser';
import { useUI } from '@/store/ui';
import { Modal, ModalCloseButton, ModalHeader } from '@/components/Modal';
import { Bookmark, Download, History, Shield, Trash2, XCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

export function ClearDataDialog() {
  const open = useUI((s) => s.clearDataOpen);
  const setClearDataOpen = useUI((s) => s.setClearDataOpen);
  const clearLocalData = useBrowser((s) => s.clearLocalData);
  const historyCount = useBrowser((s) => s.history.length);
  const downloadsCount = useBrowser((s) => s.downloads.length);
  const closedCount = useBrowser((s) => s.closedTabs.length);

  const close = () => setClearDataOpen(false);
  const total = historyCount + downloadsCount + closedCount;

  const confirm = () => {
    if (total === 0) return;
    clearLocalData();
    setClearDataOpen(false);
  };

  const rows = [
    { icon: History, label: '历史记录', count: historyCount, unit: '条' },
    { icon: Download, label: '下载记录', count: downloadsCount, unit: '条' },
    { icon: XCircle, label: '已关闭标签页恢复列表', count: closedCount, unit: '条' },
  ];

  return (
    <Modal open={open} onClose={close} labelledBy="ember-clear-title" className="max-w-[480px]">
      <ModalCloseButton onClose={close} />
      <ModalHeader
        id="ember-clear-title"
        eyebrow="CLEAR LOCAL DATA"
        title="清除本地记录？"
        description="此操作不可撤销，但只影响下面列出的本机记录。"
        icon={<Trash2 size={18} strokeWidth={1.9} />}
      />

      <div className="px-6 pb-6 pt-4">
        <div className="overflow-hidden rounded-[16px] border border-white/[0.065] bg-white/[0.022]">
          {rows.map((row, idx) => {
            const Icon = row.icon;
            return (
              <div
                key={row.label}
                className={cn('flex items-center gap-3 px-3.5 py-2.5', idx > 0 && 'border-t border-white/[0.05]')}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-white/[0.06] bg-white/[0.03] text-mist/75">
                  <Icon size={14.5} strokeWidth={1.8} />
                </span>
                <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-mist">{row.label}</span>
                <span className="font-mono text-[12px] font-semibold tabular-nums text-cream">
                  {row.count}
                  <span className="ml-0.5 text-[10px] font-normal text-dim">{row.unit}</span>
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-3.5 flex items-start gap-2.5 rounded-[14px] border border-emerald-500/15 bg-emerald-500/[0.045] px-3.5 py-3 text-[11px] leading-relaxed text-mist/75">
          <Shield size={14} className="mt-0.5 shrink-0 text-emerald-300/90" />
          <div>
            <span className="font-semibold text-cream">不受影响：</span>
            书签、起始页快捷方式、设置与当前打开的标签页都会保留；磁盘上已经下载的文件也不会被删除。
          </div>
        </div>

        <div className="mt-3.5 flex items-start gap-2.5 rounded-[14px] border border-white/[0.055] bg-white/[0.02] px-3.5 py-2.5 text-[10.5px] leading-relaxed text-dim">
          <Bookmark size={13} className="mt-0.5 shrink-0" />
          <span>浏览器的 Cookie、站点缓存与网页存储由系统 WebView 自行管理，不在此次清除范围内。</span>
        </div>

        {total === 0 ? (
          <p className="mt-3 text-center text-[11px] text-dim">当前没有可清除的本地记录。</p>
        ) : null}

        <div className="mt-6 flex items-center justify-end gap-2">
          <button type="button" onClick={close} className="btn-ghost !h-10 !px-4">
            取消
          </button>
          <button type="button" onClick={confirm} disabled={total === 0} className="btn-danger !h-10 !px-5">
            <Trash2 size={14.5} />
            清除本地记录
          </button>
        </div>
      </div>
    </Modal>
  );
}
