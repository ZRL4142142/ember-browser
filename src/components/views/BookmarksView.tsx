import { useMemo, useState, type FormEvent } from 'react';
import { Bookmark, ExternalLink, Plus, Search, Trash2, X } from 'lucide-react';
import { useBrowser } from '@/store/browser';
import { VIEW_META } from '@/lib/constants';
import { formatRelative } from '@/lib/format';
import { hostOf, prettyUrl } from '@/lib/url';
import { Favicon } from '@/components/Favicon';

export function BookmarksView() {
  const bookmarks = useBrowser((s) => s.bookmarks);
  const removeBookmark = useBrowser((s) => s.removeBookmark);
  const addBookmark = useBrowser((s) => s.addBookmark);
  const navigateInput = useBrowser((s) => s.navigateInput);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const meta = VIEW_META.bookmarks;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return bookmarks;
    return bookmarks.filter((b) => b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q));
  }, [bookmarks, query]);

  const openAdd = () => {
    setAdding(true);
    setTitle('');
    setUrl('');
  };

  const closeAdd = () => {
    setAdding(false);
    setTitle('');
    setUrl('');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    const ok = addBookmark({ url, title });
    if (ok) closeAdd();
  };

  const handleRemove = (id: string) => {
    if (confirmId === id) {
      removeBookmark(id);
      setConfirmId(null);
    } else {
      setConfirmId(id);
      window.setTimeout(() => setConfirmId((cur) => (cur === id ? null : cur)), 2600);
    }
  };

  return (
    <div className="view-surface ember-scroll h-full w-full select-text overflow-y-auto">
      <div className="relative z-10 mx-auto flex min-h-full w-full max-w-[1120px] flex-col px-7 pb-8 pt-7 lg:px-10">
        <header className="animate-fade-up flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <div className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-ember-500" />
              {meta.eyebrow}
            </div>
            <div className="mt-2.5 flex items-end gap-3">
              <h1 className="text-[27px] font-extrabold leading-none tracking-[-0.025em] text-cream">{meta.title}</h1>
              <span className="mb-0.5 font-mono text-[11px] tabular-nums text-dim">{bookmarks.length} 个收藏</span>
            </div>
            <p className="mt-2.5 max-w-[560px] text-[12.5px] leading-relaxed text-mist/75">{meta.description}</p>
          </div>
          <button
            type="button"
            onClick={() => (adding ? closeAdd() : openAdd())}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border border-ember-500/35 bg-ember-500/[0.12] px-3.5 text-[12px] font-semibold text-ember-300 transition-all hover:border-ember-500/55 hover:bg-ember-500/[0.18] hover:text-ember-200"
          >
            {adding ? <X size={14} /> : <Plus size={14} />}
            {adding ? '取消添加' : '添加书签'}
          </button>
        </header>

        {adding ? (
          <form
            onSubmit={submit}
            className="animate-fade-in mt-5 rounded-[20px] border border-ember-500/25 bg-[#111116]/90 p-4 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.8)]"
          >
            <div className="mb-3 flex items-center gap-2 text-[11.5px] font-semibold text-mist">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-ember-500/[0.14] text-ember-400">
                <Bookmark size={13} />
              </span>
              手动添加书签
            </div>
            <div className="grid gap-2.5 sm:grid-cols-[1fr_1.4fr_auto]">
              <input
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="标题（可选）"
                maxLength={80}
                spellCheck={false}
                aria-label="书签标题"
                className="input-dark !h-10 !text-[12.5px]"
              />
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com 或 example.com"
                spellCheck={false}
                autoComplete="off"
                aria-label="书签网址"
                className="input-dark !h-10 !font-mono !text-[12px]"
              />
              <button type="submit" disabled={!url.trim()} className="btn-primary !h-10 !px-4">
                <Plus size={14.5} />
                保存书签
              </button>
            </div>
            <p className="mt-2.5 text-[11px] leading-relaxed text-dim">书签只保存在这台设备上；保存后点击卡片即可在起始页或任意标签页打开。</p>
          </form>
        ) : null}

        {bookmarks.length > 0 ? (
          <div className="animate-fade-up delay-1 relative mt-6 max-w-[420px]">
            <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索书签…"
              spellCheck={false}
              autoComplete="off"
              aria-label="搜索书签"
              className="input-dark !h-10 !pl-9 !pr-9"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-dim transition-colors hover:bg-white/[0.06] hover:text-cream"
                aria-label="清除搜索"
              >
                <X size={13} />
              </button>
            ) : null}
          </div>
        ) : null}

        {bookmarks.length === 0 ? (
          <div className="animate-fade-up delay-2 mt-8 flex flex-1 flex-col items-center justify-center rounded-[26px] border border-dashed border-white/[0.09] bg-white/[0.015] px-6 py-16 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-[20px] border border-ember-500/20 bg-ember-500/[0.08] text-ember-400">
              <Bookmark size={28} strokeWidth={1.6} />
            </div>
            <h2 className="mt-5 text-[17px] font-bold tracking-[-0.01em] text-cream">书签夹还是空的</h2>
            <p className="mt-2 max-w-[360px] text-[12.5px] leading-relaxed text-mist/70">
              浏览网页时按下 Ctrl + D 或点击地址栏右侧的星标，就能把喜欢的页面收进这里。
            </p>
            <button type="button" className="btn-primary mt-6" onClick={openAdd}>
              <Plus size={15} />
              添加第一个书签
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="animate-fade-in mt-8 flex flex-col items-center justify-center rounded-[24px] border border-dashed border-white/[0.09] bg-white/[0.015] px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-[15px] border border-white/[0.07] bg-white/[0.03] text-dim">
              <Search size={20} strokeWidth={1.7} />
            </div>
            <div className="mt-4 text-[13.5px] font-semibold text-cream">没有匹配的书签</div>
            <div className="mt-1.5 text-[12px] text-dim">试试其它标题或域名。</div>
          </div>
        ) : (
          <div className="animate-fade-up delay-2 mt-6 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((bm) => (
              <div
                key={bm.id}
                className="group relative flex flex-col rounded-[18px] border border-white/[0.065] bg-white/[0.025] p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-ember-500/30 hover:bg-white/[0.045] hover:shadow-[0_20px_44px_-26px_rgba(255,107,26,0.55)]"
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => navigateInput(bm.url)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left outline-none"
                    title={bm.url}
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-white/[0.07] bg-white/[0.035]">
                      <Favicon url={bm.url} title={bm.title} size={21} roundedClass="rounded-[6px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-bold text-cream">{bm.title}</span>
                      <span className="mt-1 block truncate font-mono text-[10.5px] text-dim">{prettyUrl(bm.url)}</span>
                    </span>
                  </button>
                  <div className="flex shrink-0 flex-col gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                    <button
                      type="button"
                      onClick={() => navigateInput(bm.url, { newTab: true })}
                      className="icon-btn !h-7 !w-7"
                      title="在新标签页打开"
                      aria-label={'在新标签页打开 ' + bm.title}
                    >
                      <ExternalLink size={13.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(bm.id)}
                      className={
                        'flex h-7 w-7 items-center justify-center rounded-[10px] transition-colors ' +
                        (confirmId === bm.id
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'text-mist/70 hover:bg-rose-500/15 hover:text-rose-300')
                      }
                      title={confirmId === bm.id ? '再次点击确认移除' : '移除书签'}
                      aria-label={'移除书签 ' + bm.title}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-white/[0.05] pt-2.5 text-[10.5px] text-dim">
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <span className="h-1 w-1 shrink-0 rounded-full bg-ember-500/70" />
                    <span className="truncate">{hostOf(bm.url)}</span>
                  </span>
                  <span className="shrink-0 font-mono">{formatRelative(bm.addedAt)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
