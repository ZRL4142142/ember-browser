import type { ReactNode } from 'react';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import { X } from 'lucide-react';
import { useOcclude } from '@/lib/occlude';
import { cn } from '@/lib/cn';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  labelledBy?: string;
}

export function Modal({ open, onClose, children, className, labelledBy }: ModalProps) {
  useOcclude(open);
  return (
    <Dialog open={open} onClose={onClose} className="fixed inset-0 z-[130] overflow-y-auto" aria-labelledby={labelledBy}>
      <div className="fixed inset-0 bg-black/65 backdrop-blur-[4px] animate-fade-in" aria-hidden="true" />
      <div className="relative flex min-h-full items-center justify-center p-5">
        <DialogPanel
          className={cn(
            'relative w-full max-w-[520px] overflow-hidden rounded-[26px] border border-white/[0.085] bg-[#101014] shadow-[0_40px_100px_-16px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,107,26,0.06)] animate-modal-in',
            className,
          )}
        >
          <div className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-ember-500/70 to-transparent" />
          {children}
        </DialogPanel>
      </div>
    </Dialog>
  );
}

export function ModalCloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      className="icon-btn absolute right-4 top-4 z-10 !h-8 !w-8"
      aria-label="关闭"
    >
      <X size={16} />
    </button>
  );
}

export function ModalHeader({
  eyebrow,
  title,
  description,
  icon,
  id,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  icon?: ReactNode;
  id?: string;
}) {
  return (
    <div className="px-6 pb-2 pt-6 pr-14">
      {eyebrow ? <div className="eyebrow mb-2.5">{eyebrow}</div> : null}
      <div className="flex items-start gap-3.5">
        {icon ? (
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-ember-500/25 bg-ember-500/[0.12] text-ember-400">
            {icon}
          </div>
        ) : null}
        <div className="min-w-0">
          <DialogTitle id={id} className="text-[19px] font-bold tracking-[-0.01em] text-cream">
            {title}
          </DialogTitle>
          {description ? <p className="mt-1.5 text-[12.5px] leading-relaxed text-mist/85">{description}</p> : null}
        </div>
      </div>
    </div>
  );
}
