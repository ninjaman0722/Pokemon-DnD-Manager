import React from 'react';
import { Snackbar, Alert } from '@mui/material';

interface ToastProps {
  open: boolean;
  message: string;
  onClose: () => void;
  /** ms before it hides itself */
  duration?: number;
}

/** Short bottom-centre success notification ("Link copied", "Username updated"). */
export const Toast: React.FC<ToastProps> = ({ open, message, onClose, duration = 3000 }) => {
  const handleClose = (_e?: React.SyntheticEvent | Event, reason?: string) => {
    if (reason !== 'clickaway') onClose();
  };

  return (
    <Snackbar open={open} autoHideDuration={duration} onClose={handleClose} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
      <Alert
        onClose={handleClose}
        severity="success"
        variant="filled"
        className="rounded-card shadow-pop font-display font-medium"
        sx={{
          bgcolor: 'var(--color-hp-high)',
          color: 'var(--color-on-success)',
          '& .MuiAlert-icon': { color: 'var(--color-on-success)' },
        }}
      >
        {message}
      </Alert>
    </Snackbar>
  );
};
