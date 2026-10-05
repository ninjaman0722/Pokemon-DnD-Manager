import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Snackbar, InputAdornment } from '@mui/material';
import { Card } from '../components/atoms/Card';
import { Button } from '../components/atoms/Button';
import { Input } from '../components/atoms/Input';
import { Typography } from '../components/atoms/Typography';
import { useAuthStore } from '../store/zustand/useAuthStore';
import { ArrowLeft, User, Mail, Lock, Check } from 'lucide-react';

export const Settings: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const updateUsername = useAuthStore((state) => state.updateUsername);
  const updateEmail = useAuthStore((state) => state.updateEmail);
  const updatePassword = useAuthStore((state) => state.updatePassword);

  // Username form states
  const [newUsername, setNewUsername] = useState(user?.displayName || '');
  const [usernameLoading, setUsernameLoading] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);

  // Email form states
  const [newEmail, setNewEmail] = useState(user?.email || '');
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);

  // Password form states
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Success Feedback Toast State
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
    open: false,
    message: '',
    severity: 'success'
  });

  const handleUpdateUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setUsernameError(null);
    setUsernameLoading(true);
    try {
      if (newUsername.trim() === user?.displayName) {
        throw new Error("New username is identical to current username.");
      }
      await updateUsername(newUsername.trim());
      setToast({
        open: true,
        message: "Universal username updated successfully!",
        severity: 'success'
      });
    } catch (err: any) {
      setUsernameError(err.message || "Failed to update username.");
    } finally {
      setUsernameLoading(false);
    }
  };

  const handleUpdateEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setEmailLoading(true);
    try {
      if (newEmail.trim() === user?.email) {
        throw new Error("New email is identical to current email.");
      }
      await updateEmail(newEmail.trim());
      setToast({
        open: true,
        message: "Email address updated successfully!",
        severity: 'success'
      });
    } catch (err: any) {
      setEmailError(err.message || "Failed to update email.");
    } finally {
      setEmailLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordLoading(true);
    try {
      if (!newPassword || newPassword.length < 6) {
        throw new Error("Password must be at least 6 characters.");
      }
      if (newPassword !== confirmPassword) {
        throw new Error("Passwords do not match.");
      }
      await updatePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      setToast({
        open: true,
        message: "Account password updated successfully!",
        severity: 'success'
      });
    } catch (err: any) {
      setPasswordError(err.message || "Failed to update password.");
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <div className="w-full min-h-[88vh] p-4 md:p-8 bg-[var(--bg-surface)] relative overflow-hidden select-none">
      {/* Background Decorative Ambient Blobs */}
      <div className="absolute top-[-5%] left-[-5%] w-[18.75rem] h-[18.75rem] rounded-full bg-[var(--color-primary)]/5 blur-[80px] pointer-events-none" />
      <div className="absolute bottom-[-5%] right-[-5%] w-[18.75rem] h-[18.75rem] rounded-full bg-[var(--color-secondary)]/5 blur-[80px] pointer-events-none" />

      <div className="max-w-3xl mx-auto z-10 relative flex flex-col gap-6">
        
        {/* Header Block */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/')}
              className="p-2 rounded-full border border-[var(--border-subtle)] hover:bg-[var(--bg-raised)] text-[var(--text-subtle)] hover:text-[var(--text-core)] transition-all cursor-pointer"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <Typography variant="h1" color="core" className="text-2xl md:text-3xl font-display">
                Account Settings
              </Typography>
              <Typography variant="body" color="subtle" className="text-sm mt-0.5">
                Customize your universal trainer profile handle and secure login credentials
              </Typography>
            </div>
          </div>
        </div>

        {/* 1. Username Modification Card */}
        <Card variant="panel" padding="md" className="border border-[var(--border-subtle)]/75" elevation={1}>
          <Typography variant="h3" color="core" className="mb-1 text-lg">
            Universal Profile Username
          </Typography>
          <Typography variant="caption" color="subtle" className="mb-4 block">
            This handle uniquely identifies your profile (e.g. `@ash`). Inside campaigns, you can still customize individual Trainer Names.
          </Typography>

          {usernameError && (
            <Alert severity="error" className="mb-4 rounded-xl border border-[var(--color-hp-low)]/20 bg-[var(--color-hp-low)]/5 text-[var(--color-hp-low)]">
              {usernameError}
            </Alert>
          )}

          <form onSubmit={handleUpdateUsername} className="flex flex-col sm:flex-row items-end gap-3">
            <div className="flex-grow w-full flex flex-col gap-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-core)] opacity-70 px-1">
                Universal Username
              </label>
              <Input
                placeholder="ash_ketchum"
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                disabled={usernameLoading}
                className="w-full"
                slotProps={{
                  input: {
                    className: 'border-[var(--border-subtle)]/80',
                    startAdornment: (
                      <InputAdornment position="start" className="text-[var(--text-core)] opacity-40 select-none">
                        <User className="w-5 h-5" />
                      </InputAdornment>
                    ),
                  }
                }}
              />
            </div>
            <Button
              type="submit"
              variant="action"
              disabled={usernameLoading || newUsername.trim() === user?.displayName}
              className="whitespace-nowrap h-[46px] w-full sm:w-auto"
            >
              {usernameLoading ? 'Saving...' : 'Save Username'}
            </Button>
          </form>
        </Card>

        {/* 2. Email Verification Card */}
        <Card variant="panel" padding="md" className="border border-[var(--border-subtle)]/75" elevation={1}>
          <Typography variant="h3" color="core" className="mb-1 text-lg">
            Email Credentials
          </Typography>
          <Typography variant="caption" color="subtle" className="mb-4 block">
            Update the email address associated with your PokeVTT login credentials.
          </Typography>

          {emailError && (
            <Alert severity="error" className="mb-4 rounded-xl border border-[var(--color-hp-low)]/20 bg-[var(--color-hp-low)]/5 text-[var(--color-hp-low)]">
              {emailError}
            </Alert>
          )}

          <form onSubmit={handleUpdateEmail} className="flex flex-col sm:flex-row items-end gap-3">
            <div className="flex-grow w-full flex flex-col gap-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-core)] opacity-70 px-1">
                Email Address
              </label>
              <Input
                placeholder="professor.oak@kanto.org"
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                disabled={emailLoading}
                className="w-full"
                slotProps={{
                  input: {
                    className: 'border-[var(--border-subtle)]/80',
                    startAdornment: (
                      <InputAdornment position="start" className="text-[var(--text-core)] opacity-40 select-none">
                        <Mail className="w-5 h-5" />
                      </InputAdornment>
                    ),
                  }
                }}
              />
            </div>
            <Button
              type="submit"
              variant="action"
              disabled={emailLoading || newEmail.trim() === user?.email}
              className="whitespace-nowrap h-[46px] w-full sm:w-auto"
            >
              {emailLoading ? 'Saving...' : 'Save Email'}
            </Button>
          </form>
        </Card>

        {/* 3. Password Modification Card */}
        <Card variant="panel" padding="md" className="border border-[var(--border-subtle)]/75" elevation={1}>
          <Typography variant="h3" color="core" className="mb-1 text-lg">
            Change Password
          </Typography>
          <Typography variant="caption" color="subtle" className="mb-4 block">
            Secure your PokeVTT account by updating your credential password. Must be at least 6 characters.
          </Typography>

          {passwordError && (
            <Alert severity="error" className="mb-4 rounded-xl border border-[var(--color-hp-low)]/20 bg-[var(--color-hp-low)]/5 text-[var(--color-hp-low)]">
              {passwordError}
            </Alert>
          )}

          <form onSubmit={handleUpdatePassword} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-core)] opacity-70 px-1">
                  New Password
                </label>
                <Input
                  placeholder="••••••••"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={passwordLoading}
                  className="w-full"
                  slotProps={{
                    input: {
                      className: 'border-[var(--border-subtle)]/80',
                      startAdornment: (
                        <InputAdornment position="start" className="text-[var(--text-core)] opacity-40 select-none">
                          <Lock className="w-5 h-5" />
                        </InputAdornment>
                      ),
                    }
                  }}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-core)] opacity-70 px-1">
                  Confirm New Password
                </label>
                <Input
                  placeholder="••••••••"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={passwordLoading}
                  className="w-full"
                  slotProps={{
                    input: {
                      className: 'border-[var(--border-subtle)]/80',
                      startAdornment: (
                        <InputAdornment position="start" className="text-[var(--text-core)] opacity-40 select-none">
                          <Lock className="w-5 h-5" />
                        </InputAdornment>
                      ),
                    }
                  }}
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                variant="action"
                disabled={passwordLoading || !newPassword || !confirmPassword}
                className="whitespace-nowrap h-[44px] w-full sm:w-auto"
              >
                {passwordLoading ? 'Updating Password...' : 'Update Password'}
              </Button>
            </div>
          </form>
        </Card>

      </div>

      {/* Snackbar feedback notification toast */}
      <Snackbar
        open={toast.open}
        autoHideDuration={4000}
        onClose={() => setToast({ ...toast, open: false })}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          onClose={() => setToast({ ...toast, open: false })}
          severity={toast.severity}
          variant="filled"
          className="rounded-xl font-medium text-sm flex items-center shadow-lg"
          icon={<Check size={18} />}
          sx={{
            bgcolor: toast.severity === 'success' ? 'var(--color-hp-high)' : 'var(--color-hp-low)',
            color: 'var(--color-white)'
          }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </div>
  );
};

export default Settings;
