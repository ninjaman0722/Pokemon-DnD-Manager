import React, { useState } from 'react';
import { IconButton } from '@mui/material';
import { Toast } from '../molecules/Toast';
import { Share2 } from 'lucide-react';
import { Button } from '../atoms/Button';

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

  if (variant === 'icon') {
    return (
      <>
        <IconButton
          onClick={handleShare}
          className={`size-11 rounded-control flex items-center justify-center bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-[var(--text-core)] transition-colors hover:bg-[var(--bg-raised)] ${className}`}
          aria-label="Share page link"
          sx={{
            padding: 0,
            '&:hover': {
              borderColor: 'var(--color-primary)',
            }
          }}
        >
          <Share2 className="w-5 h-5 text-[var(--color-primary)]" />
        </IconButton>
        <Toast open={snackbarOpen} message="Link copied to clipboard!" onClose={() => setSnackbarOpen(false)} />
      </>
    );
  }

  return (
    <>
      <Button
        onClick={handleShare}
        variant="outline"
        size={size}
        className={`flex items-center gap-2 ${className}`}
      >
        <Share2 size={16} className="text-[var(--color-primary)]" aria-hidden="true" />
        Share
      </Button>
        <Toast open={snackbarOpen} message="Link copied to clipboard!" onClose={() => setSnackbarOpen(false)} />
    </>
  );
};
