import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { BrandLogo, GoogleSignInButton } from './BrandLogo';
import { GENERATED_ASSETS } from '../types';
import {
  registerEmailPassword,
  requestPasswordReset,
  signInEmailPassword,
  signInWithGoogle,
} from '../lib/firebase';

interface AuthViewsProps {
  mode: 'login' | 'register' | 'forgot-password';
  onSwitchMode: (mode: 'login' | 'register' | 'forgot-password') => void;
  onBackToLanding: () => void;
  onOpenClientLink: () => void;
  onAuthSuccess: (driveToken: string | null) => void;
}

export function AuthViews({
  mode,
  onSwitchMode,
  onBackToLanding,
  onOpenClientLink,
  onAuthSuccess,
}: AuthViewsProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleGoogleAuth = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const result = await signInWithGoogle(true);
      onAuthSuccess(result.driveAccessToken);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Sign-in popup was closed before completing.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!email.trim()) {
      setError('Please enter your studio email address.');
      return;
    }

    if (mode === 'forgot-password') {
      setLoading(true);
      try {
        await requestPasswordReset(email.trim());
        setInfo('Password reset link sent. Please check your inbox and spam folder.');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unable to send reset email.';
        setError(
          msg.includes('operation-not-allowed')
            ? 'Email/Password sign-in is not yet enabled in Firebase Console. Use Sign in with Google above.'
            : msg
        );
      } finally {
        setLoading(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'register' && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'register') {
        await registerEmailPassword(email.trim(), password);
      } else {
        await signInEmailPassword(email.trim(), password);
      }
      onAuthSuccess(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Email/Password login must be enabled in your Firebase Console Authentication settings. Please use "Sign in with Google" to access your studio immediately.'
        );
      } else if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
        setError('Invalid email or password. Please try again or sign in with Google.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#FAF9F6] dark:bg-[#0D0D0F] text-neutral-900 dark:text-[#F5F5F3]">
      {/* Left Editorial Photography Column */}
      <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden bg-[#121215]">
        <img
          src={GENERATED_ASSETS.preweddingPortrait}
          alt="Fine-art couple portrait framed by dark stone arches"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D0D0F] via-[#0D0D0F]/35 to-transparent" />
        <div className="absolute top-8 left-8">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-2 text-xs font-medium text-neutral-200 hover:text-white bg-black/40 backdrop-blur-sm border border-white/15 px-3.5 py-2 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to PhotoSelect Pro
          </button>
        </div>
        <div className="absolute bottom-10 inset-x-10 space-y-3 text-white">
          <BrandLogo size="md" />
          <h2 className="font-serif text-3xl font-semibold leading-snug max-w-md">
            Private client galleries powered directly by your Google Drive archive.
          </h2>
          <p className="text-sm text-neutral-300 max-w-md leading-relaxed">
            Verified photographer accounts only. Your clients never create accounts or install apps—they open their unique gallery link and curate immediately.
          </p>
        </div>
      </div>

      {/* Right Authentication Form Column */}
      <div className="lg:col-span-6 flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
        <div className="max-w-md w-full mx-auto space-y-8">
          <div className="flex items-center justify-between lg:hidden">
            <BrandLogo size="sm" />
            <button
              type="button"
              onClick={onBackToLanding}
              className="text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Home
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium tracking-[0.16em] text-[#9E7D4A] dark:text-[#C6A87C]">
              Photographer Workspace
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-neutral-950 dark:text-[#F5F5F3]">
              {mode === 'login'
                ? 'Welcome back to your studio'
                : mode === 'register'
                  ? 'Create your photographer account'
                  : 'Reset studio password'}
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {mode === 'login'
                ? 'Sign in with Gmail to manage projects, Google Drive imports, and client selections.'
                : mode === 'register'
                  ? 'Register using Google Gmail to link your studio profile and Google Drive folders.'
                  : 'Enter your photographer account email to receive a password reset link.'}
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300 text-xs leading-relaxed">
              {error}
            </div>
          )}

          {info && (
            <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs leading-relaxed">
              {info}
            </div>
          )}

          {mode !== 'forgot-password' && (
            <div className="space-y-4">
              <GoogleSignInButton
                onClick={handleGoogleAuth}
                disabled={loading}
                label={
                  loading
                    ? 'Connecting with Google...'
                    : mode === 'register'
                      ? 'Sign up with Google Gmail'
                      : 'Sign in with Google'
                }
                className="w-full"
              />
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5 justify-center">
                <ShieldCheck className="w-3.5 h-3.5 text-[#C6A87C]" />
                Recommended · Automatically enables secure read-only Google Drive browsing
              </p>

              <div className="relative flex items-center py-2">
                <div className="flex-grow border-t border-neutral-200 dark:border-neutral-800" />
                <span className="mx-3 text-xs text-neutral-400">or with studio email</span>
                <div className="flex-grow border-t border-neutral-200 dark:border-neutral-800" />
              </div>
            </div>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Photographer Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="studio@example.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm bg-white dark:bg-[#16161A] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
                />
              </div>
            </div>

            {mode !== 'forgot-password' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setInfo(null);
                        onSwitchMode('forgot-password');
                      }}
                      className="text-xs text-[#9E7D4A] dark:text-[#C6A87C] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl text-sm bg-white dark:bg-[#16161A] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'register' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Confirm Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full px-4 py-2.5 rounded-xl text-sm bg-white dark:bg-[#16161A] border border-neutral-300 dark:border-neutral-700 focus:outline-none focus:border-[#C6A87C]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {loading
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In to Studio'
                  : mode === 'register'
                    ? 'Create Photographer Account'
                    : 'Send Password Reset Email'}
            </button>
          </form>

          <div className="text-center text-xs text-neutral-500 dark:text-neutral-400 space-y-3 pt-2">
            {mode === 'login' ? (
              <p>
                New photography studio?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setInfo(null);
                    onSwitchMode('register');
                  }}
                  className="font-semibold text-neutral-900 dark:text-[#C6A87C] hover:underline"
                >
                  Create an account
                </button>
              </p>
            ) : (
              <p>
                Already have a photographer account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setInfo(null);
                    onSwitchMode('login');
                  }}
                  className="font-semibold text-neutral-900 dark:text-[#C6A87C] hover:underline"
                >
                  Sign in
                </button>
              </p>
            )}

            <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800">
              <p className="text-neutral-500 dark:text-neutral-400">
                Are you a client looking for your wedding or event photos?
              </p>
              <button
                type="button"
                onClick={onOpenClientLink}
                className="mt-1 font-medium text-[#9E7D4A] dark:text-[#C6A87C] hover:underline"
              >
                Open your private gallery link without logging in
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
