import { useEffect, useRef, useState } from 'react';
import {
  CircleAlert,
  CircleCheck,
  Copy,
  Download,
  File,
  FileArchive,
  FileImage,
  FileText,
  Trash2,
  X,
} from 'lucide-react';
import type { DownloadItem } from '@/types';
import { useBrowser } from '@/store/browser';
import { useUI } from '@/store/ui';
import { VIEW_META } from '@/lib/constants';
import { formatBytes, formatDownloadTime } from '@/lib/format';
import { hostOf } from '@/lib/url';
import { copyText } from '@/lib/clipboard';
import { cn } from '@/lib/cn';
import { isAndroidPlatform } from '@/lib/platform';

const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'bmp', 'ico'];
const ARCHIVE_EXT = ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz'];
const DOC_EXT = ['pdf', 'doc', 'docx', 'txt', 'md', 'csv', 'xls', 'xlsx', 'ppt', 'pptx', 'json'];

function FileGlyph({ filename }: { filename: string }) {
  const ext = filename.toLowerCase().includes('.') ? filename.toLowerCase().split('.').pop() ?? '' : '';
  if (IMAGE_EXT.includes(ext)) return <FileImage size={20} strokeWidth={1.7} />;
  if (ARCHIVE_EXT.includes(ext)) return <FileArchive size={20} strokeWidth={1.7} />;
  if (DOC_EXT.includes(ext)) return <FileText size={20} strokeWidth={1.7} />;
  return <File size={20} strokeWidth={1.7} />;
}

function StateBadge({ state }: { state: DownloadItem['state'] }) {
  if (state === 'downloading') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-ember-500/25 bg-ember-500/[0.1] px-2 py-0.5 text-[10px] font-semibold text-ember-300">
        <span className="ember-spinner !h-2.5 !w-2.5" />
        下载中
      </span>
    );
  }
  if (state === 'done') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/[0.09] px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
        <CircleCheck size={11} />
        已完成
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-500/25 bg-rose-500/[0.09] px-2 py-0.5 text-[10px] font-semibold text-rose-300">
      <CircleAlert size={11} />
      失败
    </span>
  );
}

export function DownloadsView() {
  const downloads = useBrowser((s) => s.downloads);
  const removeDownload = useBrowser((s) => s.removeDownload);
  const clearDownloads = useBrowser((s) => s.clearDownloads);
  const openNewTab = useBrowser((s) => s.openNewTab);
  const pushToast = useUI((s) => s.pushToast);
  const [confirmClear, setConfirmClear] = useState(false);
  const confirmTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
    },
    [],
  );

  const meta = VIEW_META.downloads;
  const activeCount = downloads.filter((d) => d.state === 'downloading').length;
  const doneCount = downloads.filter((d) => d.state === 'done').length;

  const handleClear = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
      confirmTimer.current = window.setTimeout(() => setConfirmClear(false), 3400);
      return;
    }
    if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
    setConfirmClear(false);
    clearDownloads();
  };

  const copyPath = async (item: DownloadItem) => {
    if (!item.path) return;
    const ok = await copyText(item.path);
    pushToast(ok ? '文件路径已复制' : '复制失败', ok ? 'success' : 'error');
  };

  return (
    <div className="view-surface ember-scroll h-full w-full select-text overflow-y-auto">
      <div className="relative z-10 mx-auto flex min-h-full w-full max-w-[1080px] flex-col px-7 pb-8 pt-7 lg:px-10">
        <header className="animate-fade-up flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <div className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-ember-500" />
              {meta.eyebrow}
            </div>
            <div className="mt-2.5 flex items-end gap-3">
              <h1 className="text-[27px] font-extrabold leading-none tracking-[-0.025em] text-cream">{meta.title}</h1>
              <span className="mb-0.5 font-mono text-[11px] tabular-nums text-dim">
                {downloads.length} 条记录{activeCount > 0 ? ' · ' + activeCount + ' 个进行中' : ''}
              </span>
            </div>
            <p className="mt-2.5 max-w-[580px] text-[12.5px] leading-relaxed text-mist/75">{meta.description}</p>
          </div>
          {downloads.length > 0 ? (
            <button
              type="button"
              onClick={handleClear}
              className={cn(
                'inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border px-3.5 text-[12px] font-semibold transition-all',
                confirmClear
                  ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                  : 'border-white/[0.08] bg-white/[0.03] text-mist hover:border-rose-500/35 hover:bg-rose-500/[0.08] hover:text-rose-200',
              )}
            >
              <Trash2 size={13.5} />
              {confirmClear ? '再次点击确认清空' : '清空记录'}
            </button>
          ) : null}
        </header>

        <div className="animate-fade-up delay-1 mt-5 flex items-start gap-2.5 rounded-[16px] border border-white/[0.06] bg-white/[0.022] px-3.5 py-3 text-[11.5px] leading-relaxed text-mist/75">
          <Download size={14} className="mt-0.5 shrink-0 text-ember-400" />
          <span>
            {isAndroidPlatform()
              ? '下载文件保存在系统「下载」目录下的 '
              : '下载文件保存在系统下载目录下的 '}
            <span className="font-mono text-[11px] text-ember-300/90">Ember</span>
            {isAndroidPlatform()
              ? ' 文件夹中（Android 9 及以下为应用专属下载目录）。清空记录只会移除下列列表，'
              : ' 文件夹中。清空记录只会移除下列列表，'}
            <span className="font-semibold text-mist">不会删除磁盘上的文件</span>。
          </span>
        </div>

        {downloads.length === 0 ? (
          <div className="animate-fade-up delay-2 mt-8 flex flex-1 flex-col items-center justify-center rounded-[26px] border border-dashed border-white/[0.09] bg-white/[0.015] px-6 py-16 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-[20px] border border-ember-500/20 bg-ember-500/[0.08] text-ember-400">
              <Download size={28} strokeWidth={1.6} />
            </div>
            <h2 className="mt-5 text-[17px] font-bold tracking-[-0.01em] text-cream">还没有下载记录</h2>
            <p className="mt-2 max-w-[360px] text-[12.5px] leading-relaxed text-mist/70">
              当网页触发文件下载时，任务、进度与保存位置会出现在这里。原生端由系统 WebView / 下载管理器直接下载到本地。
            </p>
            <button
              type="button"
              className="btn-primary mt-6"
              onClick={() => openNewTab({ focusOmnibox: true })}
            >
              新建标签页
            </button>
          </div>
        ) : (
          <div className="animate-fade-up delay-2 mt-6 flex flex-col gap-2.5">
            <div className="flex items-center justify-between px-1 text-[10.5px] text-dim">
              <span>{doneCount} 个已完成</span>
              <span>记录仅保存在本机</span>
            </div>
            {downloads.map((item) => (
              <div
                key={item.id}
                className="group relative overflow-hidden rounded-[18px] border border-white/[0.065] bg-white/[0.022] transition-colors hover:border-white/[0.11] hover:bg-white/[0.032]"
              >
                <div className="flex items-start gap-3.5 p-3.5">
                  <span
                    className={cn(
                      'flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border',
                      item.state === 'done'
                        ? 'border-emerald-500/20 bg-emerald-500/[0.07] text-emerald-300'
                        : item.state === 'failed'
                          ? 'border-rose-500/20 bg-rose-500/[0.07] text-rose-300'
                          : 'border-ember-500/25 bg-ember-500/[0.09] text-ember-400',
                    )}
                  >
                    <FileGlyph filename={item.filename} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="min-w-0 truncate text-[13px] font-bold text-cream" title={item.filename}>
                        {item.filename}
                      </span>
                      <StateBadge state={item.state} />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-dim">
                      {typeof item.sizeBytes === 'number' ? <span className="font-mono">{formatBytes(item.sizeBytes)}</span> : null}
                      {typeof item.sizeBytes === 'number' ? <span className="text-white/12">·</span> : null}
                      <span>
                        {item.state === 'downloading'
                          ? '开始于 ' + formatDownloadTime(item.startedAt)
                          : formatDownloadTime(item.finishedAt ?? item.startedAt)}
                      </span>
                      {hostOf(item.url) ? (
                        <>
                          <span className="text-white/12">·</span>
                          <span className="truncate">{hostOf(item.url)}</span>
                        </>
                      ) : null}
                    </div>
                    {item.path ? (
                      <div className="mt-1.5 flex items-center gap-1.5 text-[10.5px] text-mist/60">
                        <span className="min-w-0 truncate font-mono" title={item.path}>
                          {item.path}
                        </span>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    {item.path ? (
                      <button
                        type="button"
                        onClick={() => void copyPath(item)}
                        className="icon-btn !h-8 !w-8"
                        title="复制文件路径"
                        aria-label={'复制 ' + item.filename + ' 的文件路径'}
                      >
                        <Copy size={14} />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => removeDownload(item.id)}
                      className="icon-btn !h-8 !w-8 hover:!bg-rose-500/15 hover:!text-rose-300"
                      title="从列表中移除"
                      aria-label={'移除下载记录 ' + item.filename}
                    >
                      <X size={14.5} />
                    </button>
                  </div>
                </div>
                {item.state === 'downloading' ? (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-white/[0.04]">
                    <div className="ember-progress-bar h-full w-full bg-gradient-to-r from-ember-600 via-ember-400 to-amber-300" />
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
