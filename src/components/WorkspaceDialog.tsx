import { useEffect, useState, type FormEvent } from 'react';
import { Switch } from '@headlessui/react';
import { Check, Layers, Lock, Trash2 } from 'lucide-react';
import { WORKSPACE_COLORS } from '@/lib/constants';
import { useBrowser } from '@/store/browser';
import { useUI } from '@/store/ui';
import { Modal, ModalCloseButton, ModalHeader } from '@/components/Modal';
import { cn } from '@/lib/cn';

export function WorkspaceDialog() {
  const open = useUI((s) => s.workspaceDialogOpen);
  const targetId = useUI((s) => s.workspaceDialogTargetId);
  const setWorkspaceDialogOpen = useUI((s) => s.setWorkspaceDialogOpen);
  const pushToast = useUI((s) => s.pushToast);

  const workspaces = useBrowser((s) => s.workspaces);
  const addWorkspace = useBrowser((s) => s.addWorkspace);
  const updateWorkspace = useBrowser((s) => s.updateWorkspace);
  const deleteWorkspace = useBrowser((s) => s.deleteWorkspace);

  const target = targetId ? workspaces.find((w) => w.id === targetId) ?? null : null;
  const editing = Boolean(target);

  const [name, setName] = useState('');
  const [glyph, setGlyph] = useState('');
  const [color, setColor] = useState(WORKSPACE_COLORS[0].value);
  const [isPrivate, setIsPrivate] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    if (target) {
      setName(target.name);
      setGlyph(target.glyph);
      setColor(target.color);
      setIsPrivate(target.private);
    } else {
      setName('');
      setGlyph('');
      setColor(WORKSPACE_COLORS[0].value);
      setIsPrivate(false);
    }
    // 仅在弹窗打开或目标变化时重新初始化表单
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, targetId]);

  const close = () => setWorkspaceDialogOpen(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    const finalGlyph = (glyph.trim() || clean.slice(0, 1) || 'E').slice(0, 2);
    if (editing && target) {
      updateWorkspace(target.id, { name: clean, glyph: finalGlyph, color, private: isPrivate });
      pushToast('工作区已更新', 'success', clean);
    } else {
      addWorkspace({ name: clean, glyph: finalGlyph, color, private: isPrivate });
      pushToast('工作区已创建', 'success', clean);
    }
    setWorkspaceDialogOpen(false);
  };

  const handleDelete = () => {
    if (!target) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setWorkspaceDialogOpen(false);
    deleteWorkspace(target.id);
  };

  const previewGlyph = (glyph.trim() || name.trim().slice(0, 1) || 'E').slice(0, 2);
  const canDelete = editing && workspaces.length > 1;

  return (
    <Modal open={open} onClose={close} labelledBy="ember-workspace-title" className="max-w-[520px]">
      <ModalCloseButton onClose={close} />
      <ModalHeader
        id="ember-workspace-title"
        eyebrow={editing ? 'EDIT WORKSPACE' : 'NEW WORKSPACE'}
        title={editing ? '编辑工作区' : '新建工作区'}
        description={
          editing
            ? '调整工作区的名称、图标与配色；修改会立即同步到左侧工作区栏与标签侧栏。'
            : '为项目、研究或身份创建一个独立的标签空间，让不同上下文的标签互不打扰。'
        }
        icon={<Layers size={18} strokeWidth={1.9} />}
      />

      <form onSubmit={submit} className="px-6 pb-6 pt-4">
        <div>
          <label htmlFor="ember-workspace-name" className="mb-1.5 block text-[11px] font-semibold text-mist">
            工作区名称
          </label>
          <input
            id="ember-workspace-name"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 24))}
            maxLength={24}
            placeholder="例如：设计、研究、个人"
            spellCheck={false}
            autoComplete="off"
            className="input-dark !h-11"
          />
          {!editing ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10.5px] text-dim">
              <span>灵感：</span>
              {['设计', '研究', '阅读', '个人'].map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setName(idea)}
                  className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-2 py-0.5 text-[10.5px] font-medium text-mist/80 transition-colors hover:border-ember-500/35 hover:bg-ember-500/[0.08] hover:text-ember-300"
                >
                  {idea}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="mt-4 flex items-end gap-3.5">
          <div className="shrink-0">
            <div className="mb-1.5 text-[11px] font-semibold text-mist">预览</div>
            <span
              className="flex h-11 w-11 items-center justify-center rounded-[14px] text-[16px] font-bold"
              style={{
                color: '#FFF7ED',
                backgroundImage: 'linear-gradient(155deg, ' + color + '3D, ' + color + '16)',
                border: '1px solid ' + color + 'B3',
                boxShadow: '0 12px 26px -14px ' + color + 'CC, inset 0 1px 0 rgba(255,255,255,0.10)',
              }}
            >
              <span className="font-cjk leading-none">{previewGlyph}</span>
            </span>
          </div>
          <div className="shrink-0">
            <label htmlFor="ember-workspace-glyph" className="mb-1.5 block text-[11px] font-semibold text-mist">
              图标文字
            </label>
            <input
              id="ember-workspace-glyph"
              value={glyph}
              onChange={(e) => setGlyph(e.target.value.slice(0, 2))}
              maxLength={2}
              placeholder={name.trim().slice(0, 1) || 'E'}
              spellCheck={false}
              autoComplete="off"
              className="input-dark !h-11 !w-24 !px-2 !text-center !text-[15px] !font-bold"
            />
          </div>
          <p className="mb-1 min-w-0 flex-1 pb-0.5 text-[10.5px] leading-relaxed text-dim">
            用 1 到 2 个字符或 Emoji 作为工作区徽标，留空时自动取名称首字。
          </p>
        </div>

        <div className="mt-4">
          <div className="mb-2 text-[11px] font-semibold text-mist">主题色</div>
          <div className="flex flex-wrap items-center gap-2.5" role="radiogroup" aria-label="工作区主题色">
            {WORKSPACE_COLORS.map((c) => {
              const selected = color.toLowerCase() === c.value.toLowerCase();
              return (
                <button
                  key={c.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={'主题色：' + c.name}
                  title={c.name}
                  onClick={() => setColor(c.value)}
                  className="flex h-8 w-8 items-center justify-center rounded-[11px] text-white transition-transform hover:scale-105 active:scale-95"
                  style={{
                    background: c.value,
                    boxShadow: selected ? '0 0 0 2px #101014, 0 0 0 4px ' + c.value : 'inset 0 1px 0 rgba(255,255,255,0.28)',
                  }}
                >
                  {selected ? <Check size={15} strokeWidth={2.6} /> : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex items-start justify-between gap-4 rounded-[16px] border border-white/[0.06] bg-white/[0.025] px-3.5 py-3">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className={cn(
                'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border transition-colors',
                isPrivate
                  ? 'border-ember-500/35 bg-ember-500/[0.13] text-ember-300'
                  : 'border-white/[0.07] bg-white/[0.03] text-dim',
              )}
            >
              <Lock size={15} strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <div className="text-[12.5px] font-semibold text-cream">私密空间</div>
              <p className="mt-1 text-[10.5px] leading-relaxed text-dim">
                开启后，这个工作区的访问不会写入本地历史记录，也不会记录可恢复的已关闭标签页。它不会隐藏网络请求或下载文件，也不等于匿名网络。
              </p>
            </div>
          </div>
          <Switch
            checked={isPrivate}
            onChange={setIsPrivate}
            aria-label="私密空间"
            className={cn(
              'relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ember-500/50',
              isPrivate ? 'border-ember-500/60 bg-ember-500/90' : 'border-white/[0.1] bg-white/[0.07]',
            )}
          >
            <span
              className={cn(
                'inline-block h-4 w-4 transform rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.45)] transition-transform duration-200',
                isPrivate ? 'translate-x-[22px]' : 'translate-x-[3px]',
              )}
            />
          </Switch>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          {editing ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={!canDelete}
              title={canDelete ? '删除这个工作区及其全部标签页' : '至少保留一个工作区'}
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[11.5px] font-semibold transition-colors',
                !canDelete
                  ? 'cursor-not-allowed border-white/[0.06] bg-white/[0.02] text-dim/50'
                  : confirmDelete
                    ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                    : 'border-rose-500/25 bg-rose-500/[0.06] text-rose-200/85 hover:border-rose-500/45 hover:bg-rose-500/[0.12] hover:text-rose-200',
              )}
            >
              <Trash2 size={13.5} />
              {confirmDelete ? '再次点击确认删除' : '删除工作区'}
            </button>
          ) : (
            <span className="text-[10.5px] text-dim">创建后会自动切换到新工作区</span>
          )}

          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={close} className="btn-ghost !h-10 !px-4">
              取消
            </button>
            <button type="submit" disabled={!name.trim()} className="btn-primary !h-10 !px-5">
              {editing ? '保存更改' : '创建工作区'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
