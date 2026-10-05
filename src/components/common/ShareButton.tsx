import React, { useState } from 'react';
import { Snackbar, Alert, IconButton } from '@mui/material';
import { Share2 } from 'lucide-react';
import { Button } from '../atoms/Button';
import { Typography } from '../atoms/Typography';

interface ShareButtonProps {
  sharePath?: string; // Optional specific relative path (e.g. "/share/pokemon-123")
  shareUrl?: string;  // Optional full URL (e.g. "https://pokednd.app/share/123")
  variant?: 'button' | 'icon';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const ShareButton: React.FC<ShareButtonProps> = ({
  sharePath,
  shareUrl,
  variant = 'button',
  size = 'md',
  className = '',
}) => {
  const [snackbarOpen, setSnackbarOpen] = useState(false);

  const handleShare = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // Determine target URL to write to clipboard
    let finalUrl = window.location.href;
    if (shareUrl) {
      finalUrl = shareUrl;
    } else if (sharePath) {
      finalUrl = `${window.location.origin}${sharePath}`;
    }

    try {
      await navigator.clipboard.writeText(finalUrl);
      setSnackbarOpen(true);
    } catch (err) {
      console.error('Failed to copy share link: ', err);
    }
  };

  const handleCloseSnackbar = (
    _event?: React.SyntheticEvent | Event,
    reason?: string
  ) => {
    if (reason === 'clickaway') return;
    setSnackbarOpen(false);
  };

  if (variant === 'icon') {
    return (
      <>
        <IconButton
          onClick={handleShare}
          className={`w-[44px] h-[44px] rounded-xl flex items-center justify-center bg-[var(--bg-panel)] border border-[var(--border-subtle)]/80 text-[var(--text-core)] transition-all duration-300 hover:scale-105 hover:bg-[var(--bg-raised)] hover:border-[var(--color-primary)]/50 active:scale-95 ${className}`}
          aria-label="share page link"
          sx={{
            padding: 0,
            '&:hover': {
              borderColor: 'var(--color-primary)',
            }
          }}
        >
          <Share2 className="w-5 h-5 text-[var(--color-primary)]" />
        </IconButton>

        <Snackbar
          open={snackbarOpen}
          autoHideDuration={3000}
          onClose={handleCloseSnackbar}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        >
          <Alert 
            onClose={handleCloseSnackbar} 
            severity="success" 
            variant="filled"
            className="rounded-xl shadow-lg border border-[var(--color-hp-high)]/30 font-display font-medium"
            sx={{ 
              bgcolor: 'var(--color-hp-high)', 
              color: 'var(--color-on-success)',
              '& .MuiAlert-icon': {
                color: 'var(--color-on-success)'
              }
            }}
          >
            Link copied to clipboard!
          </Alert>
        </Snackbar>
      </>
    );
  }

  return (
    <>
      <Button
        onClick={handleShare}
        variant="outline"
        size={size}
        className={`flex items-center gap-2 group transition-all duration-300 hover:-translate-y-0.5 ${className}`}
      >
        <Share2 className="w-4 h-4 text-[var(--color-primary)] group-hover:scale-110 transition-transform duration-300" />
        <Typography variant="body" as="span">Share</Typography>
      </Button>

      <Snackbar
        open={snackbarOpen}
        autoHideDuration={3000}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert 
          onClose={handleCloseSnackbar} 
          severity="success" 
          variant="filled"
          className="rounded-xl shadow-lg border border-[var(--color-hp-high)]/30 font-display font-medium"
          sx={{ 
            bgcolor: 'var(--color-hp-high)', 
            color: 'var(--color-on-success)',
            '& .MuiAlert-icon': {
              color: 'var(--color-on-success)'
            }
          }}
        >
          Link copied to clipboard!
        </Alert>
      </Snackbar>
    </>
  );
};

export default ShareButton;
