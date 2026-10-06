import React from 'react';
import { useDialogStore } from '../../store/zustand/useDialogStore';
import { AlertModal } from '../molecules/AlertModal';
import { ConfirmModal } from '../molecules/ConfirmModal';
import { PromptModal } from '../molecules/PromptModal';

/** Renders the single app-wide dialog opened by showAlert / showConfirm / showPrompt. Mounted once in App.tsx. */
export const DialogHost: React.FC = () => {
  const dialog = useDialogStore((s) => s.dialog);
  const close = useDialogStore((s) => s.close);

  if (dialog?.kind === 'confirm') {
    return (
      <ConfirmModal
        isOpen
        onClose={() => close(false)}
        onConfirm={() => close(true)}
        title={dialog.title}
        message={dialog.message}
        confirmText={dialog.confirmText}
        cancelText={dialog.cancelText}
        isDangerous={dialog.isDangerous}
      />
    );
  }
  if (dialog?.kind === 'prompt') {
    return <PromptModal isOpen title={dialog.title} placeholder={dialog.placeholder} onClose={close} />;
  }
  return <AlertModal isOpen={dialog?.kind === 'alert'} onClose={() => close(null)} title={dialog?.title} message={dialog?.message ?? ''} />;
};
