import React, { useState } from 'react';
import { Modal } from '../atoms/Modal';
import { Input } from '../atoms/Input';
import { Button } from '../atoms/Button';

interface PromptModalProps {
  isOpen: boolean;
  title?: string;
  placeholder?: string;
  /** Called with the typed text, or null when cancelled. */
  onClose: (value: string | null) => void;
}

export const PromptModal: React.FC<PromptModalProps> = ({ isOpen, title, placeholder, onClose }) => {
  const [value, setValue] = useState('');
  const finish = (result: string | null) => {
    setValue('');
    onClose(result);
  };

  return (
    <Modal isOpen={isOpen} onClose={() => finish(null)} title={title}>
      <div className="space-y-4">
        <Input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          onKeyDown={(e) => { if (e.key === 'Enter') finish(value); }}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => finish(null)}>Cancel</Button>
          <Button variant="primary" onClick={() => finish(value)}>Confirm</Button>
        </div>
      </div>
    </Modal>
  );
};
