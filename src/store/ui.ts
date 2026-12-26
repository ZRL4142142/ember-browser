import { create } from 'zustand';
import { loadValue, saveValue } from '@/lib/storage';
import { isAndroidPlatform } from '@/lib/platform';

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface Toast {
  id: string;
  title: string;
  detail?: string;
  tone: ToastTone;
  createdAt: number;
}

interface UIState {
  overlayCount: number;
  commandOpen: boolean;
  shortcutsOpen: boolean;
  workspaceDialogOpen: boolean;
  workspaceDialogTargetId: string | null;
  clearDataOpen: boolean;
  addShortcutOpen: boolean;
  findOpen: boolean;
  findResult: { query: string; found: boolean } | null;
  focusOmniboxNonce: number;
  sidebarCollapsed: boolean;
  toasts: Toast[];

  incOverlay: () => void;
  decOverlay: () => void;
  setCommandOpen: (open: boolean) => void;
  toggleCommand: () => void;
  setShortcutsOpen: (open: boolean) => void;
  setWorkspaceDialogOpen: (open: boolean, targetId?: string | null) => void;
  setClearDataOpen: (open: boolean) => void;
  setAddShortcutOpen: (open: boolean) => void;
  openFind: () => void;
  closeFind: () => void;
  setFindResult: (query: string, found: boolean) => void;
  focusOmnibox: () => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  pushToast: (title: string, tone?: ToastTone, detail?: string) => void;
  dismissToast: (id: string) => void;
}

const UI_KEY = 'ember.ui.v1';
const savedUI = loadValue<{ sidebarCollapsed?: boolean }>(UI_KEY, {});
let toastSeq = 0;

export const useUI = create<UIState>((set, get) => ({
  overlayCount: 0,
  commandOpen: false,
  shortcutsOpen: false,
  workspaceDialogOpen: false,
  workspaceDialogTargetId: null,
  clearDataOpen: false,
  addShortcutOpen: false,
  findOpen: false,
  findResult: null,
  focusOmniboxNonce: 0,
  sidebarCollapsed:
    typeof savedUI?.sidebarCollapsed === 'boolean' ? savedUI.sidebarCollapsed : isAndroidPlatform(),
  toasts: [],

  incOverlay: () => set((s) => ({ overlayCount: s.overlayCount + 1 })),
  decOverlay: () => set((s) => ({ overlayCount: Math.max(0, s.overlayCount - 1) })),
  setCommandOpen: (open) => set({ commandOpen: open }),
  toggleCommand: () => set((s) => ({ commandOpen: !s.commandOpen })),
  setShortcutsOpen: (open) => set({ shortcutsOpen: open }),
  setWorkspaceDialogOpen: (open, targetId = null) =>
    set({ workspaceDialogOpen: open, workspaceDialogTargetId: open ? targetId : null }),
  setClearDataOpen: (open) => set({ clearDataOpen: open }),
  setAddShortcutOpen: (open) => set({ addShortcutOpen: open }),
  openFind: () => set({ findOpen: true }),
  closeFind: () => set({ findOpen: false, findResult: null }),
  setFindResult: (query, found) => {
    if (!get().findOpen) return;
    set({ findResult: { query, found } });
  },
  focusOmnibox: () => set((s) => ({ focusOmniboxNonce: s.focusOmniboxNonce + 1 })),
  toggleSidebar: () => {
    const next = !get().sidebarCollapsed;
    set({ sidebarCollapsed: next });
    saveValue(UI_KEY, { sidebarCollapsed: next });
  },
  setSidebarCollapsed: (collapsed) => {
    set({ sidebarCollapsed: collapsed });
    saveValue(UI_KEY, { sidebarCollapsed: collapsed });
  },
  pushToast: (title, tone = 'info', detail) => {
    const id = 'toast-' + Date.now().toString(36) + '-' + (++toastSeq);
    const toast: Toast = { id, title, detail, tone, createdAt: Date.now() };
    set((s) => ({ toasts: [...s.toasts.slice(-3), toast] }));
    window.setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3200);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
