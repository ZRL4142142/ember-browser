import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogPanel } from '@headlessui/react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Code2,
  Command as CommandIcon,
  Copy,
  Download,
  History,
  Keyboard,
  Layers,
  Maximize2,
  PanelLeftClose,
  Plus,
  RefreshCcw,
  RefreshCw,
  RotateCcw,
  ScanSearch,
  Search,
  Settings,
  Trash2,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from 'lucide-react';
import { useUI } from '@/store/ui';
import { useOcclude } from '@/lib/occlude';
import { runCommand, searchCommands, type CommandDef, type CommandGroup } from '@/lib/commands';
import { formatShortcut } from '@/lib/shortcuts';
import { cn } from '@/lib/cn';

const ICONS: Record<string, LucideIcon> = {
  plus: Plus,
  layers: Layers,
  copy: Copy,
  x: X,
  'x-circle': XCircle,
  'rotate-ccw': RotateCcw,
  'arrow-right': ArrowRight,
  'arrow-left': ArrowLeft,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'refresh-cw': RefreshCw,
  'refresh-ccw': RefreshCcw,
  search: Search,
  'scan-search': ScanSearch,
  'zoom-in': ZoomIn,
  'zoom-out': ZoomOut,
  'maximize-2': Maximize2,
  bookmark: Bookmark,
  history: History,
  bookmarks: Bookmark,
  download: Download,
  settings: Settings,
  keyboard: Keyboard,
  'panel-left': PanelLeftClose,
  code: Code2,
  'trash-2': Trash2,
  command: CommandIcon,
};

const GROUP_ORDER: CommandGroup[] = ['标签页', '导航', '页面', '工具'];

export function CommandPalette() {
  const open = useUI((s) => s.commandOpen);
  const setCommandOpen = useUI((s) => s.setCommandOpen);
  useOcclude(open);

  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(
    () => searchCommands(query).filter((c) => c.id !== 'command-palette'),
    [query],
  );

  const groups = useMemo(
    () =>
      GROUP_ORDER.map((group) => ({ group, items: results.filter((c) => c.group === group) })).filter(
        (g) => g.items.length > 0,
      ),
    [results],
  );

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const cmd = results[active];
    const el = cmd ? document.getElementById('ember-cmd-' + cmd.id) : null;
    el?.scrollIntoView({ block: 'nearest' });
  }, [active, results, open]);

  const close = () => setCommandOpen(false);

  const choose = (cmd: CommandDef) => {
    setCommandOpen(false);
    window.setTimeout(() => runCommand(cmd.id), 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (results.length) setActive((i) => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (results.length) setActive((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const cmd = results[active];
      if (cmd) choose(cmd);
    }
  };

  const activeCmd = results[active];

  return (
    <Dialog open={open} onClose={close} className="fixed inset-0 z-[130] overflow-y-auto" aria-label="命令面板">
      <div className="fixed inset-0 animate-fade-in bg-black/65 backdrop-blur-[4px]" aria-hidden="true" />
      <div className="relative flex min-h-full items-start justify-center px-4 pb-6 pt-[11vh]">
        <DialogPanel className="relative w-full max-w-[620px] overflow-hidden rounded-[24px] border border-white/[0.09] bg-[#101015]/[0.985] shadow-[0_44px_110px_-20px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,107,26,0.07)] animate-modal-in">
          <div className="pointer-events-none absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-ember-500/80 to-transparent" />

          <div className="flex items-center gap-3 border-b border-white/[0.065] px-4 py-3.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[11px] border border-ember-500/25 bg-ember-500/[0.11] text-ember-400">
              <CommandIcon size={15.5} strokeWidth={2} />
            </span>
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder="输入命令，例如「新建」「缩放」「书签」…"
              spellCheck={false}
              autoComplete="off"
              role="combobox"
              aria-expanded="true"
              aria-controls="ember-command-list"
              aria-autocomplete="list"
              aria-activedescendant={activeCmd ? 'ember-cmd-' + activeCmd.id : undefined}
              aria-label="搜索命令"
              className="h-9 min-w-0 flex-1 bg-transparent text-[14px] font-medium tracking-[0.005em] text-cream outline-none placeholder:font-normal placeholder:text-dim/85"
            />
            <button
              type="button"
              onClick={close}
              className="hidden h-7 items-center rounded-lg border border-white/[0.08] bg-white/[0.035] px-2 font-mono text-[10px] font-medium text-dim transition-colors hover:border-white/[0.16] hover:text-mist sm:inline-flex"
              title="关闭命令面板 (Esc)"
            >
              esc
            </button>
          </div>

          <div
            id="ember-command-list"
            role="listbox"
            aria-label="可用命令"
            className="ember-scroll max-h-[min(52vh,430px)] overflow-y-auto p-2"
          >
            {results.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-[15px] border border-white/[0.07] bg-white/[0.03] text-dim">
                  <Search size={19} strokeWidth={1.7} />
                </div>
                <div className="mt-3.5 text-[13px] font-semibold text-cream">没有匹配的命令</div>
                <div className="mt-1.5 text-[11.5px] text-dim">
                  试试「新建标签页」「放大」「书签」「历史」等关键词。
                </div>
              </div>
            ) : (
              groups.map(({ group, items }) => (
                <div key={group} role="group" aria-label={group} className="mb-1 last:mb-0">
                  <div className="flex items-center justify-between px-2.5 pb-1.5 pt-2">
                    <span className="text-[10px] font-bold tracking-[0.16em] text-dim">{group}</span>
                    <span className="font-mono text-[9.5px] text-dim/70">{items.length}</span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {items.map((cmd) => {
                      const idx = results.indexOf(cmd);
                      const Icon = ICONS[cmd.icon] ?? CommandIcon;
                      const isActive = idx === active;
                      return (
                        <button
                          key={cmd.id}
                          id={'ember-cmd-' + cmd.id}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          onMouseEnter={() => setActive(idx)}
                          onMouseMove={() => {
                            if (active !== idx) setActive(idx);
                          }}
                          onClick={() => choose(cmd)}
                          className={cn(
                            'flex w-full items-center gap-3 rounded-[13px] px-2.5 py-2 text-left outline-none transition-colors',
                            isActive ? 'bg-ember-500/[0.13] shadow-[inset_0_0_0_1px_rgba(255,107,26,0.2)]' : 'hover:bg-white/[0.035]',
                          )}
                        >
                          <span
                            className={cn(
                              'flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border transition-colors',
                              isActive
                                ? 'border-ember-500/35 bg-ember-500/[0.14] text-ember-300'
                                : 'border-white/[0.06] bg-white/[0.03] text-mist/70',
                            )}
                          >
                            <Icon size={15.5} strokeWidth={1.85} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={cn('block truncate text-[12.5px] font-semibold', isActive ? 'text-[#fff3e6]' : 'text-cream')}>
                              {cmd.label}
                            </span>
                            <span className="mt-0.5 block truncate text-[10.5px] text-dim">{cmd.description}</span>
                          </span>
                          {cmd.shortcut ? (
                            <span className="hidden shrink-0 items-center gap-1 sm:inline-flex">
                              <span className="kbd !h-[21px] !px-1.5 !text-[9px]">{formatShortcut(cmd.shortcut)}</span>
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] bg-black/20 px-4 py-2.5 text-[10.5px] text-dim">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="kbd !h-[18px] !px-1.5 !text-[9px]">↑</span>
                <span className="kbd !h-[18px] !px-1.5 !text-[9px]">↓</span>
                选择
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="kbd !h-[18px] !px-1.5 !text-[9px]">↵</span>
                执行
              </span>
              <span className="hidden items-center gap-1.5 sm:inline-flex">
                <span className="kbd !h-[18px] !px-1.5 !text-[9px]">esc</span>
                关闭
              </span>
            </div>
            <span className="font-mono tabular-nums">{results.length} 条命令</span>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
