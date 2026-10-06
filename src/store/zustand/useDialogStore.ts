import { create } from 'zustand';

// One app-wide alert / confirm / prompt dialog, rendered by <DialogHost /> in App.tsx.
// Callers await showAlert / showConfirm / showPrompt instead of keeping their own modal state.

interface DialogOptions {
  title?: string;
  confirmText?: string;
  cancelText?: string;
  isDangerous?: boolean;
  placeholder?: string;
}

export interface Dialog extends DialogOptions {
  kind: 'alert' | 'confirm' | 'prompt';
  message: string;
  resolve: (value: boolean | string | null) => void;
}

interface DialogState {
  dialog: Dialog | null;
  /** Close the open dialog with an answer (true/false for confirm, text or null for prompt). */
  close: (value: boolean | string | null) => void;
}

export const useDialogStore = create<DialogState>((set, get) => ({
  dialog: null,
  close: (value) => {
    const dialog = get().dialog;
    if (!dialog) return;
    set({ dialog: null });
    dialog.resolve(value);
  },
}));

const open = (kind: Dialog['kind'], message: string, options: DialogOptions = {}) =>
  new Promise<boolean | string | null>((resolve) => {
    // A new dialog replaces any open one; the old caller gets a "cancel".
    useDialogStore.getState().close(kind === 'prompt' ? null : false);
    useDialogStore.setState({ dialog: { kind, message, resolve, ...options } });
  });

export const showAlert = (message: string, title?: string) =>
  open('alert', message, { title }).then(() => undefined);

export const showConfirm = (message: string, options?: Omit<DialogOptions, 'placeholder'>) =>
  open('confirm', message, options).then((v) => v === true);

export const showPrompt = (title: string, placeholder = '') =>
  open('prompt', '', { title, placeholder }) as Promise<string | null>;
