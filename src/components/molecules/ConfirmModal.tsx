import React from 'react';
import { Modal } from '../atoms/Modal';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';
import { HelpCircle } from 'lucide-react';

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDangerous?: boolean;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({ 
  isOpen, 
  onClose, 
  onConfirm, 
  title = "Confirm", 
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  isDangerous = false
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose} maxWidth="sm" title={
      <div className="flex items-center gap-2">
        <HelpCircle size={20} className={isDangerous ? "text-[var(--color-hp-low)]" : "text-[var(--color-primary)]"} />
        <Typography variant="h4" as="span" className={isDangerous ? "text-[var(--color-hp-low)] font-bold" : ""}>
          {title}
        </Typography>
      </div>
    }>
      <div className="space-y-6">
        <Typography variant="body" className="text-lg text-center py-4">{message}</Typography>
        <div className="flex justify-between gap-3">
          <Button variant="ghost" onClick={onClose} className="flex-1">
            {cancelText}
          </Button>
          <Button variant={isDangerous ? "danger" : "primary"} onClick={() => { onConfirm(); onClose(); }} className="flex-1">
            {confirmText}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
