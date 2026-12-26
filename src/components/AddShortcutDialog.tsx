import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Globe, Plus } from 'lucide-react';
import { useBrowser } from '@/store/browser';
import { useUI } from '@/store/ui';
import { Modal, ModalCloseButton, ModalHeader } from '@/components/Modal';
import { getSearchEngine } from '@/lib/constants';
import { isHttpUrl, normalizeInput, prettyUrl } from '@/lib/url';

const EXAMPLES = ['github.com', 'developer.mozilla.org', 'news.ycombinator.com'];

export function AddShortcutDialog() {
  const open = useUI((s) => s.addShortcutOpen);
  const setAddShortcutOpen = useUI((s) => s.setAddShortcutOpen);
  const addShortcut = useBrowser((s) => s.addShortcut);
  const engineId = useBrowser((s) => s.settings.searchEngineId);

  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const urlRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setUrl('');
    setTitle('');
    const timer = window.setTimeout(() => urlRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [open]);

  const close = () => setAddShortcutOpen(false);

  const preview = useMemo(() => {
    const raw = url.trim();
    if (!raw) return null;
    const normalized = normalizeInput(raw, getSearchEngine(engineId));
    if (normalized && isHttpUrl(normalized)) return normalized;
    return null;
  }, [url, engineId]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    const ok = addShortcut({ title, url });
    if (ok) close();
  };

  return (
    <Modal open={open} onClose={close} labelledBy="ember-shortcut-title" className="max-w-[480px]">
      <ModalCloseButton onClose={close} />
      <ModalHeader
        id="ember-shortcut-title"
        eyebrow="SPEED DIAL"
        title="添加快捷方式"
        description="把常用站点放到起始页的「快捷访问」里，一键直达。快捷方式只保存在这台设备上。"
        icon={<Plus size={18} strokeWidth={2} />}
      />

      <form onSubmit={submit} className="px-6 pb-6 pt-4">
        <div>
          <label htmlFor="ember-shortcut-url" className="mb-1.5 block text-[11px] font-semibold text-mist">
            网址
          </label>
          <input
            id="ember-shortcut-url"
            ref={urlRef}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com 或直接输入 example.com"
            spellCheck={false}
            autoComplete="off"
            className="input-dark !h-11 !font-mono !text-[12.5px]"
          />
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10.5px] text-dim">
            <span>试试：</span>
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setUrl(ex)}
                className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-mist/80 transition-colors hover:border-ember-500/35 hover:bg-ember-500/[0.08] hover:text-ember-300"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4">
          <label htmlFor="ember-shortcut-name" className="mb-1.5 block text-[11px] font-semibold text-mist">
            显示名称 <span className="font-normal text-dim">（可选）</span>
          </label>
          <input
            id="ember-shortcut-name"
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, 28))}
            maxLength={28}
            placeholder={preview ? prettyUrl(preview).split('/')[0] : '例如：MDN Web Docs'}
            spellCheck={false}
            autoComplete="off"
            className="input-dark !h-11 !text-[13px]"
          />
          <p className="mt-1.5 text-[10.5px] text-dim">留空时会自动使用域名作为名称，最多 28 个字符。</p>
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-[14px] border border-white/[0.06] bg-white/[0.022] px-3 py-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-white/[0.07] bg-white/[0.035] text-dim">
            <Globe size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-dim">将添加到起始页</div>
            <div className="mt-0.5 truncate text-[11.5px] font-medium text-mist/85">
              {preview ? (
                <>
                  <span className="font-semibold text-cream">{(title.trim() || prettyUrl(preview).split('/')[0]).slice(0, 28)}</span>
                  <span className="mx-1.5 text-white/15">·</span>
                  <span className="font-mono text-[10.5px] text-ember-300/85">{prettyUrl(preview)}</span>
                </>
              ) : (
                <span className="text-dim">输入网址后，这里会预览快捷方式的信息。</span>
              )}
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button type="button" onClick={close} className="btn-ghost !h-10 !px-4">
            取消
          </button>
          <button type="submit" disabled={!preview} className="btn-primary !h-10 !px-5">
            <Plus size={15} />
            添加快捷方式
          </button>
        </div>
      </form>
    </Modal>
  );
}
