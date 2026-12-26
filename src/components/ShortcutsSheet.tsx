import { Keyboard, LockKeyhole } from 'lucide-react';
import { Modal, ModalCloseButton, ModalHeader } from '@/components/Modal';
import { COMMANDS, type CommandGroup } from '@/lib/commands';
import { formatShortcut } from '@/lib/shortcuts';
import { useUI } from '@/store/ui';

const GROUP_ORDER: CommandGroup[] = ['标签页', '导航', '页面', '工具'];

export function ShortcutsSheet() {
  const open = useUI((s) => s.shortcutsOpen);
  const setShortcutsOpen = useUI((s) => s.setShortcutsOpen);
  const close = () => setShortcutsOpen(false);

  const groups = GROUP_ORDER.map((group) => ({
    group,
    items: COMMANDS.filter((c) => c.group === group && Boolean(c.shortcut)),
  })).filter((g) => g.items.length > 0);

  return (
    <Modal open={open} onClose={close} labelledBy="ember-shortcuts-title" className="max-w-[760px]">
      <ModalCloseButton onClose={close} />
      <ModalHeader
        id="ember-shortcuts-title"
        eyebrow="KEYBOARD"
        title="快捷键速查"
        description="在浏览器外框与网页内都可以使用。macOS 上 Ctrl 对应 ⌘，Alt 对应 ⌥。"
        icon={<Keyboard size={18} strokeWidth={1.9} />}
      />

      <div className="ember-scroll max-h-[min(68vh,600px)] overflow-y-auto px-6 pb-6 pt-4">
        <div className="grid gap-3.5 sm:grid-cols-2">
          {groups.map(({ group, items }) => (
            <section key={group} className="rounded-[18px] border border-white/[0.06] bg-white/[0.022] p-2.5">
              <div className="mb-1.5 flex items-center justify-between px-1.5 pt-1">
                <h3 className="text-[10px] font-bold tracking-[0.16em] text-ember-400/90">{group.toUpperCase()}</h3>
                <span className="font-mono text-[9.5px] text-dim">{items.length}</span>
              </div>
              <div className="flex flex-col">
                {items.map((cmd) => (
                  <div
                    key={cmd.id}
                    className="flex items-center justify-between gap-3 rounded-[10px] px-1.5 py-[7px] transition-colors hover:bg-white/[0.035]"
                  >
                    <span className="min-w-0 truncate text-[12px] font-medium text-mist">{cmd.label}</span>
                    <span className="kbd h-[22px] shrink-0 px-2 text-[9.5px]">{formatShortcut(cmd.shortcut ?? '')}</span>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-[16px] border border-ember-500/15 bg-ember-500/[0.045] px-3.5 py-3 text-[11px] leading-relaxed text-mist/75">
          <LockKeyhole size={14} className="mt-0.5 shrink-0 text-ember-400" />
          <div>
            <span className="font-semibold text-cream">原生快捷键桥：</span>
            当焦点在网页内时，快捷键由注入到网页的桥接脚本转发给 Ember 处理；当弹窗或命令面板打开时，全局快捷键会暂停，避免与浮层交互冲突。按 <span className="kbd !h-[18px] !px-1.5 !text-[9px]">Esc</span> 可关闭浮层；页面加载中时按 Esc 会停止加载。
          </div>
        </div>
      </div>
    </Modal>
  );
}
