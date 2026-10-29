import React, { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Toast } from '../components/molecules/Toast';
import { Card } from '../components/atoms/Card';
import { Button } from '../components/atoms/Button';
import { Input } from '../components/atoms/Input';
import { Typography } from '../components/atoms/Typography';
import { useAuthStore } from '../store/zustand/useAuthStore';
import { User, Mail, Lock } from 'lucide-react';
import { PageHeader, SectionHeader } from '../components/molecules/PageHeader';
import { BulbapediaCredit } from '../components/molecules/BulbapediaCredit';

const Settings: React.FC = () => {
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

  // Success toast message (null = hidden)
  const [toast, setToast] = useState<string | null>(null);

  const handleUpdateUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setUsernameError(null);
    setUsernameLoading(true);
    try {
      if (newUsername.trim() === user?.displayName) {
        throw new Error("New username is identical to current username.");
      }
      await updateUsername(newUsername.trim());
      setToast("Universal username updated successfully!");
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
      setToast("Email address updated successfully!");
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
      setToast("Account password updated successfully!");
    } catch (err: any) {
      setPasswordError(err.message || "Failed to update password.");
    } finally {
      setPasswordLoading(false);
    }
  };

  const uid = useId();
  const ids = { username: `${uid}-username`, email: `${uid}-email`, password: `${uid}-password`, confirm: `${uid}-confirm` };

  const errorLine = (msg: string | null) => msg && (
    <Typography component="p" role="alert" className="mb-3 text-meta font-semibold text-[var(--color-danger)]">{msg}</Typography>
  );

  return (
    <div className="w-full min-h-[88vh] p-4 md:p-8">
      <div className="max-w-3xl mx-auto flex flex-col gap-4">
        <PageHeader
          title="Account settings"
          description="Your profile handle and sign-in details."
          onBack={() => navigate('/')}
          backLabel="Back to lobby"
          className="!mb-2"
        />

        <Card variant="panel" padding="lg">
          <SectionHeader title="Username" className="!min-h-0 !mb-1" />
          <Typography component="p" className="text-meta text-[var(--text-subtle)] mb-4">
            Identifies your profile (e.g. @ash). Inside campaigns you can still name each trainer.
          </Typography>
          {errorLine(usernameError)}
          <form onSubmit={handleUpdateUsername} className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-grow w-full">
              <label htmlFor={ids.username} className="block mb-1"><Typography variant="label">Universal Username</Typography></label>
              <Input
                id={ids.username}
                placeholder="ash_ketchum"
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                disabled={usernameLoading}
                startIcon={<User size={18} />}
              />
            </div>
            <Button
              type="submit"
              variant="action"
              disabled={usernameLoading || newUsername.trim() === user?.displayName}
              className="whitespace-nowrap max-sm:w-full"
            >
              {usernameLoading ? 'Saving...' : 'Save Username'}
            </Button>
          </form>
        </Card>

        <Card variant="panel" padding="lg">
          <SectionHeader title="Email" className="!min-h-0 !mb-1" />
          <Typography component="p" className="text-meta text-[var(--text-subtle)] mb-4">
            The address you sign in with.
          </Typography>
          {errorLine(emailError)}
          <form onSubmit={handleUpdateEmail} className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-grow w-full">
              <label htmlFor={ids.email} className="block mb-1"><Typography variant="label">Email Address</Typography></label>
              <Input
                id={ids.email}
                placeholder="professor.oak@kanto.org"
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                disabled={emailLoading}
                startIcon={<Mail size={18} />}
              />
            </div>
            <Button
              type="submit"
              variant="action"
              disabled={emailLoading || newEmail.trim() === user?.email}
              className="whitespace-nowrap max-sm:w-full"
            >
              {emailLoading ? 'Saving...' : 'Save Email'}
            </Button>
          </form>
        </Card>

        <Card variant="panel" padding="lg">
          <SectionHeader title="Password" className="!min-h-0 !mb-1" />
          <Typography component="p" className="text-meta text-[var(--text-subtle)] mb-4">
            At least 6 characters.
          </Typography>
          {errorLine(passwordError)}
          <form onSubmit={handleUpdatePassword} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {([['New Password', newPassword, setNewPassword, ids.password], ['Confirm New Password', confirmPassword, setConfirmPassword, ids.confirm]] as const).map(([label, value, setValue, id]) => (
                <div key={label}>
                  <label htmlFor={id} className="block mb-1"><Typography variant="label">{label}</Typography></label>
                  <Input
                    id={id}
                    placeholder="••••••••"
                    type="password"
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    disabled={passwordLoading}
                    startIcon={<Lock size={18} />}
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                variant="action"
                disabled={passwordLoading || !newPassword || !confirmPassword}
                className="whitespace-nowrap max-sm:w-full"
              >
                {passwordLoading ? 'Updating Password...' : 'Update Password'}
              </Button>
            </div>
          </form>
        </Card>

        <Card variant="panel" padding="lg" data-testid="credits">
          <SectionHeader title="Credits" className="!min-h-0 !mb-1" />
          <BulbapediaCredit />
        </Card>
      </div>

      <Toast open={toast !== null} message={toast ?? ''} duration={4000} onClose={() => setToast(null)} />
    </div>
  );
};

export default Settings;
