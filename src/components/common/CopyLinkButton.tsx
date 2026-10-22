import React, { useState } from 'react';
import { Link2 } from 'lucide-react';
import { Toast } from '../molecules/Toast';
import { Button } from '../atoms/Button';

interface CopyLinkButtonProps {
  /** A path on this site ("/join/abc"); the current origin is put in front of it. */
  path: string;
  label?: string;
  toastMessage?: string;
  fullWidth?: boolean;
  className?: string;
}

/** Copies `${origin}${path}` to the clipboard and confirms with a Toast. */
export const CopyLinkButton: React.FC<CopyLinkButtonProps> = ({
  path,
  label = 'Copy link',
  toastMessage = 'Link copied',
  fullWidth = false,
  className = '',
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      setCopied(true);
    } catch (err) {
      console.error('Failed to copy link: ', err);
    }
  };

  return (
    <>
      <Button onClick={handleCopy} variant="action" fullWidth={fullWidth} className={className}>
        <Link2 size={16} aria-hidden="true" />
        {label}
      </Button>
      <Toast open={copied} message={toastMessage} onClose={() => setCopied(false)} />
    </>
  );
};
