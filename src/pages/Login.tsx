import React, { useId, useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Skeleton, InputAdornment } from '@mui/material';
import { useAuthStore, LoginPayloadSchema, SignUpPayloadSchema } from '../store/zustand/useAuthStore';
import { Card } from '../components/atoms/Card';
import { Button } from '../components/atoms/Button';
import { Input } from '../components/atoms/Input';
import { Typography } from '../components/atoms/Typography';
import { Lock, Mail, Eye, EyeOff, User } from 'lucide-react';
import { z } from 'zod';

const Login: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const isLoading = useAuthStore((state) => state.isLoading);
  const authError = useAuthStore((state) => state.error);
  const loginWithEmail = useAuthStore((state) => state.loginWithEmail);
  const signUpWithEmail = useAuthStore((state) => state.signUpWithEmail);
  const loginWithGoogle = useAuthStore((state) => state.loginWithGoogle);
  const redirectPath = useAuthStore((state) => state.redirectPath);
  const clearRedirectPath = useAuthStore((state) => state.clearRedirectPath);
  const setError = useAuthStore((state) => state.setError);

  // Local form mode and field states
  const [isSignUp, setIsSignUp] = useState(false);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  
  const [formErrors, setFormErrors] = useState<{ username?: string; email?: string; password?: string; confirmPassword?: string }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const uid = useId();

  // If user is authenticated, handle redirects. Only once: clearRedirectPath re-renders this page before
  // the navigation lands, and a second run would send everyone to '/' instead of the link they opened.
  const redirected = useRef(false);
  useEffect(() => {
    if (user && !isLoading && !redirected.current) {
      redirected.current = true;
      const target = redirectPath || '/';
      clearRedirectPath();
      navigate(target, { replace: true });
    }
  }, [user, isLoading, redirectPath, navigate, clearRedirectPath]);

  // Reset errors on mount or field/mode change
  useEffect(() => {
    setError(null);
    setFormErrors({});
  }, [email, password, username, confirmPassword, isSignUp, setError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrors({});
    setIsSubmitting(true);

    try {
      if (isSignUp) {
        // Password confirmation validation
        if (password !== confirmPassword) {
          setFormErrors({ confirmPassword: "Passwords do not match." });
          setIsSubmitting(false);
          return;
        }

        const payload = { username, email, password };
        // 1. Zod signup schema validation
        SignUpPayloadSchema.parse(payload);

        // 2. Perform signup action
        await signUpWithEmail(payload);
      } else {
        const payload = { email, password };
        // 1. Zod login schema validation
        LoginPayloadSchema.parse(payload);

        // 2. Perform signin action
        await loginWithEmail(payload);
      }
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        const errors: typeof formErrors = {};
        err.issues.forEach((issue) => {
          const path = issue.path[0] as string;
          if (path === 'username') errors.username = issue.message;
          if (path === 'email') errors.email = issue.message;
          if (path === 'password') errors.password = issue.message;
        });
        setFormErrors(errors);
      }
      // Non-Zod errors are managed in the global Zustand store (authError)
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsSubmitting(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      // Error is set in store
    } finally {
      setIsSubmitting(false);
    }
  };

  // While the auth state loads: the panel's outline, so the page doesn't jump
  if (isLoading) {
    return (
      <div className="w-full min-h-[85vh] flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md flex flex-col gap-4">
          <Skeleton variant="text" width="50%" height={40} sx={{ bgcolor: 'var(--border-subtle)', opacity: 0.3 }} />
          <Skeleton variant="rounded" width="100%" height={360} sx={{ bgcolor: 'var(--border-subtle)', borderRadius: 'var(--radius-card)', opacity: 0.3 }} />
        </div>
      </div>
    );
  }

  /** A labelled field (SYSTEM.md §5): label-role label tied to the input, the error under it as danger meta text. */
  const field = (key: 'username' | 'email' | 'password' | 'confirmPassword', label: string, input: (id: string, errorId: string) => React.ReactNode) => {
    const id = `${uid}-${key}`;
    const errorId = `${id}-error`;
    return (
      <div className="flex flex-col gap-1">
        <label htmlFor={id}><Typography variant="label">{label}</Typography></label>
        {input(id, errorId)}
        {formErrors[key] && (
          <Typography component="p" id={errorId} className="text-meta text-[var(--color-danger)]">{formErrors[key]}</Typography>
        )}
      </div>
    );
  };
  const errorBorder = (key: keyof typeof formErrors) => (formErrors[key] ? '!border-[var(--color-danger)]' : '');
  const revealButton = (shown: boolean, toggle: () => void) => (
    <InputAdornment position="end">
      <button
        type="button"
        onClick={toggle}
        aria-label={shown ? 'Hide password' : 'Show password'}
        tabIndex={-1}
        className="flex items-center justify-center size-11 -my-2.5 -mr-2 rounded-control text-[var(--text-subtle)] hover:text-[var(--text-core)] transition-colors cursor-pointer"
      >
        {shown ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </InputAdornment>
  );

  return (
    <div className="w-full min-h-[85vh] flex items-center justify-center p-4 sm:p-6">
      <Card variant="panel" padding="lg" className="w-full max-w-md flex flex-col gap-6">
        <div>
          <Typography variant="h1" className="text-title max-sm:text-2xl text-[var(--text-core)]">
            {isSignUp ? 'Create account' : 'Sign in'}
          </Typography>
          <Typography component="p" className="text-body text-[var(--text-subtle)]">
            {isSignUp
              ? 'Pick a username to use across every campaign.'
              : 'Sign in to open your Pokémon tabletop campaigns.'}
          </Typography>
        </div>

        {authError && (
          <Typography component="p" role="alert" className="text-meta font-semibold text-[var(--color-danger)]">{authError}</Typography>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {isSignUp && field('username', 'Username', (id, errorId) => (
            <Input
              id={id}
              placeholder="ash_ketchum"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              error={!!formErrors.username}
              disabled={isSubmitting}
              startIcon={<User size={18} />}
              slotProps={{ input: { className: errorBorder('username') }, htmlInput: { 'aria-describedby': formErrors.username ? errorId : undefined } }}
            />
          ))}

          {field('email', 'Email', (id, errorId) => (
            <Input
              id={id}
              placeholder="professor.oak@kanto.org"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={!!formErrors.email}
              disabled={isSubmitting}
              startIcon={<Mail size={18} />}
              slotProps={{ input: { className: errorBorder('email') }, htmlInput: { 'aria-describedby': formErrors.email ? errorId : undefined } }}
            />
          ))}

          {field('password', 'Password', (id, errorId) => (
            <Input
              id={id}
              placeholder="••••••••"
              type={showPassword ? 'text' : 'password'}
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={!!formErrors.password}
              disabled={isSubmitting}
              startIcon={<Lock size={18} />}
              slotProps={{
                input: { className: errorBorder('password'), endAdornment: revealButton(showPassword, () => setShowPassword(!showPassword)) },
                htmlInput: { 'aria-describedby': formErrors.password ? errorId : undefined },
              }}
            />
          ))}

          {isSignUp && field('confirmPassword', 'Confirm password', (id, errorId) => (
            <Input
              id={id}
              placeholder="••••••••"
              type={showConfirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              error={!!formErrors.confirmPassword}
              disabled={isSubmitting}
              startIcon={<Lock size={18} />}
              slotProps={{
                input: { className: errorBorder('confirmPassword'), endAdornment: revealButton(showConfirmPassword, () => setShowConfirmPassword(!showConfirmPassword)) },
                htmlInput: { 'aria-describedby': formErrors.confirmPassword ? errorId : undefined },
              }}
            />
          ))}

          <Button type="submit" variant="primary" fullWidth disabled={isSubmitting} className="mt-2">
            {isSubmitting
              ? (isSignUp ? 'Creating account…' : 'Signing in…')
              : (isSignUp ? 'Create account' : 'Sign in')}
          </Button>
        </form>

        <div className="flex items-center gap-3" aria-hidden="true">
          <div className="flex-1 border-t border-[var(--border-subtle)]" />
          <Typography component="span" className="text-meta text-[var(--text-subtle)]">or</Typography>
          <div className="flex-1 border-t border-[var(--border-subtle)]" />
        </div>

        <Button onClick={handleGoogleSignIn} variant="action" fullWidth disabled={isSubmitting}>
          <svg className="size-5" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
            <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
          </svg>
          Continue with Google
        </Button>

        <div className="flex flex-wrap items-center justify-center gap-1 pt-4 border-t border-[var(--border-subtle)]">
          <Typography component="span" className="text-meta text-[var(--text-subtle)]">
            {isSignUp ? 'Already have an account?' : "Don't have an account?"}
          </Typography>
          <button type="button" onClick={() => setIsSignUp(!isSignUp)} className="min-h-11 px-2 rounded-control text-meta font-semibold text-[var(--color-primary)] hover:underline cursor-pointer">
            {isSignUp ? 'Sign in' : 'Create one'}
          </button>
        </div>
      </Card>
    </div>
  );
};

export default Login;
