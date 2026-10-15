import React from 'react';
import { Dialog, DialogContent, IconButton } from '@mui/material';
import { X } from 'lucide-react';
import { Card } from './Card';
import { Typography } from './Typography';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl' | 'full';
  hideCloseButton?: boolean;
  zIndex?: number;
}

export const Modal: React.FC<ModalProps> = ({ 
  isOpen, 
  onClose, 
  title, 
  children,
  maxWidth = '2xl',
  hideCloseButton = false,
  zIndex = 50
}) => {
  const maxWidths = {
    sm: '24rem',      // 384px
    md: '28rem',      // 448px
    lg: '32rem',      // 512px
    xl: '36rem',      // 576px
    '2xl': '42rem',    // 672px
    '3xl': '48rem',    // 768px
    '4xl': '56rem',    // 896px
    '5xl': '64rem',    // 1024px
    'full': '90vw'
  };

  return (
    <Dialog
      open={isOpen}
      onClose={(_, reason) => {
        // Modal Exit Protocol: handle backdrop click and escape key press
        if (reason === 'backdropClick' || reason === 'escapeKeyDown') {
          onClose();
        }
      }}
      maxWidth={false}
      fullWidth
      aria-modal="true"
      aria-labelledby={typeof title === 'string' ? "modal-title" : undefined}
      style={{ zIndex } as React.CSSProperties}
      slotProps={{
        backdrop: {
          className: "bg-black/60 backdrop-blur-sm transition-all duration-200"
        },
        paper: {
          className: "bg-transparent shadow-none border-none overflow-hidden my-4 mx-auto max-h-[90dvh] flex flex-col outline-none w-[calc(100%-2rem)] sm:w-full animate-in zoom-in-95 duration-200",
          style: {
            maxWidth: maxWidths[maxWidth]
          }
        }
      }}
    >
      <Card variant="glass" padding="none" className="flex flex-col h-full overflow-hidden border border-[var(--border-subtle)] shadow-2xl shadow-black/60" elevation={1}>
        {title && (
          <div className="p-5 border-b border-[var(--border-subtle)] flex justify-between items-center bg-[var(--bg-surface)]/50">
            {typeof title === 'string' ? (
              <Typography variant="h3" id="modal-title">{title}</Typography>
            ) : (
              title
            )}
            {!hideCloseButton && (
              <IconButton 
                onClick={onClose} 
                aria-label="Close modal"
                className="text-[var(--text-subtle)] hover:text-[var(--text-core)] hover:text-[var(--color-hp-low)] transition-colors duration-150 p-2 rounded-full hover:bg-[var(--bg-surface)] w-11 h-11" // Exactly 44x44px
              >
                <X size={20} />
              </IconButton>
            )}
          </div>
        )}
        <DialogContent className="p-4 sm:p-6 overflow-y-auto bg-transparent">
          {children}
        </DialogContent>
      </Card>
    </Dialog>
  );
};