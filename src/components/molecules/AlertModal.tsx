import React from 'react';
import { Modal } from '../atoms/Modal';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';
import { AlertCircle } from 'lucide-react';

interface AlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  message: string;
}

export const AlertModal: React.FC<AlertModalProps> = ({ isOpen, onClose, title = "Alert", message }) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose} maxWidth="sm" title={
      <div className="flex items-center gap-2 text-[var(--color-warning)]">
        <AlertCircle size={20} />
        <Typography variant="h4" as="span">{title}</Typography>
      </div>
    }>
      <div className="space-y-6">
        <Typography variant="body" className="text-lg text-center py-4">{message}</Typography>
        <div className="flex justify-center">
          <Button variant="primary" onClick={onClose} className="px-8 py-2">
            OK
          </Button>
        </div>
      </div>
    </Modal>
  );
};
