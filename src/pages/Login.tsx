import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Skeleton, Box, Alert, InputAdornment } from '@mui/material';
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

  // If user is authenticated, handle redirects
  useEffect(() => {
    if (user && !isLoading) {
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

  // Rendering a full-page structured Skeleton layout if authentication status is checking
  if (isLoading) {
    return (
      <Box className="w-full min-h-[85vh] flex items-center justify-center p-6 bg-[var(--bg-surface)]">
        <Box className="w-full max-w-md flex flex-col gap-6">
          <Skeleton 
            variant="circular" 
            width={72} 
            height={72} 
            className="mx-auto" 
            sx={{ bgcolor: 'var(--border-subtle)', opacity: 0.15 }} 
          />
          <Skeleton 
            variant="text" 
            width="60%" 
            height={40} 
            className="mx-auto" 
            sx={{ bgcolor: 'var(--border-subtle)', opacity: 0.15 }} 
          />
          <Skeleton 
            variant="rounded" 
            width="100%" 
            height={320} 
            sx={{ bgcolor: 'var(--border-subtle)', borderRadius: '16px', opacity: 0.15 }} 
          />
        </Box>
      </Box>
    );
  }

  return (
    <div className="w-full min-h-[85vh] flex items-center justify-center p-6 bg-[var(--bg-surface)] relative overflow-hidden select-none">
      {/* Background Decorative Accent Gradients */}
      <div className="absolute top-[-10%] right-[-10%] w-[21.875rem] h-[21.875rem] rounded-full bg-[var(--color-primary)]/10 blur-[100px] pointer-events-none" />
      <div className="absolute bottom-[-10%] left-[-10%] w-[21.875rem] h-[21.875rem] rounded-full bg-[var(--color-secondary)]/10 blur-[100px] pointer-events-none" />

      <Card variant="glass" 
        padding="lg" 
        className="w-full max-w-md z-10 shadow-2xl relative border-[var(--border-subtle)]/50 transition-all duration-300 hover:shadow-[var(--shadow-card)]" elevation={1}>
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-[var(--color-primary)]/10 border border-[var(--color-primary)]/20 flex items-center justify-center mb-4 shadow-[var(--shadow-card)] transition-all duration-300 hover:scale-105">
            <Lock className="w-8 h-8 text-[var(--color-primary)]" />
          </div>
          <Typography variant="h2" color="core" className="text-center font-display mb-1">
            {isSignUp ? 'Register Account' : 'Access Command'}
          </Typography>
          <Typography variant="caption" color="subtle" className="text-center px-4">
            {isSignUp 
              ? 'Create a universal username to enter the PokeVTT lobby' 
              : 'Sign in to access your Pokémon DnD campaigns'}
          </Typography>
        </div>

        {/* Global Error Banner */}
        {authError && (
          <Alert 
            severity="error" 
            variant="outlined" 
            className="mb-6 rounded-xl border-[var(--color-hp-low)]/50 text-[var(--color-hp-low)] font-medium"
            sx={{
              backgroundColor: 'var(--bg-error-tint)',
              '& .MuiAlert-icon': {
                color: 'var(--color-hp-low)',
              }
            }}
          >
            {authError}
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {/* Universal Username Field (Sign Up Only) */}
          {isSignUp && (
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between items-center px-1">
                <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-core)] opacity-70">
                  Universal Username
                </label>
                {formErrors.username && (
                  <Typography component="span" className="text-[11px] font-bold text-[var(--color-hp-low)]">
                    {formErrors.username}
                  </Typography>
                )}
              </div>
              <Input
                placeholder="e.g. ash_ketchum"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                error={!!formErrors.username}
                disabled={isSubmitting}
                className="w-full"
                slotProps={{
                  input: {
                    className: formErrors.username ? 'border-[var(--color-hp-low)]/60' : 'border-[var(--border-subtle)]/80',
                    startAdornment: (
                      <InputAdornment position="start" className="text-[var(--text-core)] opacity-40 select-none pointer-events-none">
                        <User className="w-5 h-5 shrink-0" />
                      </InputAdornment>
                    ),
                  }
                }}
              />
            </div>
          )}

          {/* Email field */}
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between items-center px-1">
              <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-core)] opacity-70">
                Email Address
              </label>
              {formErrors.email && (
                <Typography component="span" className="text-[11px] font-bold text-[var(--color-hp-low)]">
                  {formErrors.email}
                </Typography>
              )}
            </div>
            <Input
              placeholder="professor.oak@kanto.org"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={!!formErrors.email}
              disabled={isSubmitting}
              className="w-full"
              slotProps={{
                input: {
                  className: formErrors.email ? 'border-[var(--color-hp-low)]/60' : 'border-[var(--border-subtle)]/80',
                  startAdornment: (
                    <InputAdornment position="start" className="text-[var(--text-core)] opacity-40 select-none pointer-events-none">
                      <Mail className="w-5 h-5 shrink-0" />
                    </InputAdornment>
                  ),
                }
              }}
            />
          </div>

          {/* Password field */}
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between items-center px-1">
              <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-core)] opacity-70">
                Password
              </label>
              {formErrors.password && (
                <Typography component="span" className="text-[11px] font-bold text-[var(--color-hp-low)]">
                  {formErrors.password}
                </Typography>
              )}
            </div>
            <Input
              placeholder="••••••••"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={!!formErrors.password}
              disabled={isSubmitting}
              className="w-full"
              slotProps={{
                input: {
                  className: formErrors.password ? 'border-[var(--color-hp-low)]/60' : 'border-[var(--border-subtle)]/80',
                  startAdornment: (
                    <InputAdornment position="start" className="text-[var(--text-core)] opacity-40 select-none pointer-events-none">
                      <Lock className="w-5 h-5 shrink-0" />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        tabIndex={-1}
                        className="text-[var(--text-core)] opacity-40 hover:opacity-75 transition-opacity focus:outline-none cursor-pointer flex items-center justify-center w-11 h-11 -mr-2"
                      >
                        {showPassword ? <EyeOff className="w-5 h-5 shrink-0" /> : <Eye className="w-5 h-5 shrink-0" />}
                      </button>
                    </InputAdornment>
                  )
                }
              }}
            />
          </div>

          {/* Confirm Password field (Sign Up Only) */}
          {isSignUp && (
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between items-center px-1">
                <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-core)] opacity-70">
                  Confirm Password
                </label>
                {formErrors.confirmPassword && (
                  <Typography component="span" className="text-[11px] font-bold text-[var(--color-hp-low)]">
                    {formErrors.confirmPassword}
                  </Typography>
                )}
              </div>
              <Input
                placeholder="••••••••"
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                error={!!formErrors.confirmPassword}
                disabled={isSubmitting}
                className="w-full"
                slotProps={{
                  input: {
                    className: formErrors.confirmPassword ? 'border-[var(--color-hp-low)]/60' : 'border-[var(--border-subtle)]/80',
                    startAdornment: (
                      <InputAdornment position="start" className="text-[var(--text-core)] opacity-40 select-none pointer-events-none">
                        <Lock className="w-5 h-5 shrink-0" />
                      </InputAdornment>
                    ),
                    endAdornment: (
                      <InputAdornment position="end">
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                          tabIndex={-1}
                          className="text-[var(--text-core)] opacity-40 hover:opacity-75 transition-opacity focus:outline-none cursor-pointer flex items-center justify-center w-11 h-11 -mr-2"
                        >
                          {showConfirmPassword ? <EyeOff className="w-5 h-5 shrink-0" /> : <Eye className="w-5 h-5 shrink-0" />}
                        </button>
                      </InputAdornment>
                    )
                  }
                }}
              />
            </div>
          )}

          {/* Submit Action Button */}
          <Button
            type="submit"
            variant="primary"
            fullWidth
            disabled={isSubmitting}
            className="mt-2"
          >
            {isSubmitting 
              ? (isSignUp ? 'Creating Profile...' : 'Verifying...') 
              : (isSignUp ? 'Create Trainer Profile' : 'Authenticate')}
          </Button>
        </form>

        {/* Separator */}
        <div className="relative my-6 flex items-center justify-center">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-[var(--border-subtle)]/40"></div>
          </div>
          <Typography component="span" className="relative px-3 bg-[var(--bg-panel)] text-xs uppercase tracking-wider text-[var(--text-core)] opacity-40 font-bold">
            Or continue with
          </Typography>
        </div>

        {/* Google Authentication Button */}
        <Button
          onClick={handleGoogleSignIn}
          variant="outline"
          fullWidth
          disabled={isSubmitting}
          className="flex items-center justify-center gap-2.5 h-[44px] hover:!bg-[var(--color-primary)] hover:!text-[var(--color-on-primary)] hover:!border-[var(--color-primary)] group transition-all duration-300 mb-6"
        >
          {/* Custom high-fidelity Google G-logo */}
          <svg className="w-5 h-5 transition-transform duration-300 group-hover:scale-110" viewBox="0 0 24 24">
            <path
              fill="currentColor"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="currentColor"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="currentColor"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="currentColor"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          <Typography component="span" >Continue with Google</Typography>
        </Button>

        {/* Toggle between Login and Signup */}
        <div className="text-center pt-2 border-t border-[var(--border-subtle)]/30">
          <button
            type="button"
            onClick={() => setIsSignUp(!isSignUp)}
            className="text-xs font-semibold text-[var(--color-primary)] hover:opacity-85 hover:underline focus:outline-none transition-all cursor-pointer min-h-11 px-2"
          >
            {isSignUp 
              ? "Already have a Trainer profile? Access Command" 
              : "Don't have an account? Register a profile"}
          </button>
        </div>
      </Card>
    </div>
  );
};

export default Login;
