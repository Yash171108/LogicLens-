import React, { useEffect, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { GraduationCap, Lock, ShieldCheck } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { api, setStoredToken } from '../lib/api';
import { auth, googleProvider } from '../lib/firebase';
import type { PaletteId } from '../lib/palettes';
import type { AuthUser } from '../types';
import heroLogicBlueprint from '../assets/images/hero_logic_blueprint_1797765140306.jpg';
import { ThemePicker } from './ThemePicker';

interface AuthGateProps {
  palette: PaletteId;
  onChangePalette: (palette: PaletteId) => void;
  onCredentialSuccess: (user: AuthUser) => void;
  onPrepareGoogleIntent: (intent: 'student' | 'admin' | null) => void;
  externalError?: string;
  onClearExternalError?: () => void;
}

function formatGoogleAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before completing.';
    case 'auth/cancelled-popup-request':
      return 'Previous sign-in popup was cancelled. Please try again.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/unauthorized-domain':
      return `Domain "${host}" is not authorized for Google Sign-In in Firebase. Open the app from its authorized URL or add this domain in Firebase Console → Authentication → Settings → Authorized domains.`;
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is disabled in Firebase Console. Enable it under Authentication → Sign-in method.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Google Sign-In. Check your connection and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method.';
    case 'auth/internal-error':
      return 'Google Sign-In hit an internal error. Please try again or use your roll number/admin password.';
    default: {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google right now.';
      return code ? `${msg} (${code})` : msg;
    }
  }
}

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function AuthGate({
  palette,
  onChangePalette,
  onCredentialSuccess,
  onPrepareGoogleIntent,
  externalError = '',
  onClearExternalError,
}: AuthGateProps) {
  const [mode, setMode] = useState<'student' | 'admin'>('student');
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (externalError) {
      setError(externalError);
      setGoogleLoading(false);
    }
  }, [externalError]);

  const clearErrors = () => {
    setError('');
    onClearExternalError?.();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();
    setLoading(true);
    try {
      if (mode === 'student' && isRegister) {
        const res = await api.registerStudent({ name, rollNo: identifier, password });
        setStoredToken(res.token);
        onCredentialSuccess(res.user);
      } else {
        const res = await api.login({ mode, identifier, password });
        setStoredToken(res.token);
        onCredentialSuccess(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async (intendedRole: 'student' | 'admin') => {
    clearErrors();
    setGoogleLoading(true);
    onPrepareGoogleIntent(intendedRole);
    try {
      await signInWithPopup(auth, googleProvider);
      // onAuthStateChanged in App.tsx validates admin access, hydrates Firestore, or reports externalError
    } catch (err) {
      onPrepareGoogleIntent(null);
      setError(formatGoogleAuthError(err));
      setGoogleLoading(false);
    }
  };

  const fillDemo = (target: 'student' | 'admin') => {
    setMode(target);
    setIsRegister(false);
    setError('');
    if (target === 'student') {
      setIdentifier('26L274');
      setPassword('student123');
    } else {
      setIdentifier('admin@logiclens.edu');
      setPassword('admin123');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--ll-canvas)] text-[var(--ll-text)] transition-colors">
      <header className="h-14 px-4 sm:px-8 flex items-center justify-between border-b border-slate-200 bg-white">
        <span className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-slate-900">
          <img
            src="/assets/aistudio/file_000000000a0482118f09e77c4bfdf3c2_44eea988.png"
            alt="LogicLens logo"
            className="w-8 h-8 rounded-lg object-cover shrink-0 shadow-sm"
          />
          <span>{APP_CONFIG.name}</span>
        </span>
        <ThemePicker palette={palette} onChangePalette={onChangePalette} placement="down-right" />
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-5xl grid lg:grid-cols-12 rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
          {/* Left editorial showcase */}
          <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-between bg-slate-50 border-b lg:border-b-0 lg:border-r border-slate-200">
            <div className="space-y-4">
              <p className="text-xs font-medium text-emerald-700">
                Unit 1 · Problem Solving, Operators &amp; Control Flow
              </p>
              <h1
                className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                Understand every step before you write a line of C.
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed max-w-md">
                Sign in with your roll number and password or continue with Google to sync solved problems, bookmarks, saved C drafts, and flowcharts.
              </p>
            </div>

            <div className="mt-8 rounded-xl overflow-hidden border border-slate-200 h-44 sm:h-52 bg-slate-100">
              <img
                src={heroLogicBlueprint}
                alt="Connected geometric flowchart nodes representing structured problem solving"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Right sign-in panel */}
          <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center">
            <div className="mb-5">
              <h2 className="font-display text-2xl font-bold text-slate-900">
                {mode === 'admin'
                  ? 'Admin / Faculty Sign In'
                  : isRegister
                  ? 'Create Student Account'
                  : 'Student Sign In'}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {mode === 'admin'
                  ? 'Use your faculty email/password or your authorized admin Google account.'
                  : 'Use your roll number and password, or continue with your Google account.'}
              </p>
            </div>

            {/* Separate Student / Admin Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-5">
              <button
                type="button"
                onClick={() => {
                  setMode('student');
                  clearErrors();
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'student'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                Student
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('admin');
                  setIsRegister(false);
                  clearErrors();
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'admin'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Admin
              </button>
            </div>

            {/* Roll No. / Admin ID + Password Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'student' && isRegister && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Karthik Sundar"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {mode === 'student' ? 'Roll Number' : 'Admin Email or ID'}
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={mode === 'student' ? 'e.g. 26L274' : 'admin@logiclens.edu'}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                />
              </div>

              {error && (
                <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || googleLoading}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                {loading
                  ? 'Signing in...'
                  : mode === 'student' && isRegister
                  ? 'Register & Enter'
                  : mode === 'admin'
                  ? 'Sign In as Admin'
                  : 'Sign In as Student'}
              </button>

              {mode === 'student' && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setIsRegister(!isRegister);
                      setError('');
                    }}
                    className="text-xs font-medium text-emerald-700 hover:underline cursor-pointer"
                  >
                    {isRegister
                      ? 'Already have a roll number account? Sign in'
                      : 'New student? Create account with roll number'}
                  </button>
                </div>
              )}
            </form>

            {/* Divider */}
            <div className="relative my-4 flex items-center">
              <div className="flex-1 border-t border-slate-200" />
              <span className="px-3 text-[11px] font-medium uppercase tracking-wide text-slate-400">
                or
              </span>
              <div className="flex-1 border-t border-slate-200" />
            </div>

            {/* Separate Continue with Google Button per Role */}
            <button
              type="button"
              onClick={() => void handleGoogleSignIn(mode)}
              disabled={loading || googleLoading}
              className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 text-sm font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 hover:border-slate-400 rounded-lg shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              <GoogleIcon />
              {googleLoading
                ? 'Connecting to Google...'
                : mode === 'admin'
                ? 'Continue with Google (Admin)'
                : 'Continue with Google (Student)'}
            </button>

            <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>Quick demo fill:</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => fillDemo('student')}
                  className="text-slate-700 hover:text-emerald-700 font-medium underline underline-offset-2 cursor-pointer"
                >
                  Student (26L274)
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('admin')}
                  className="text-slate-700 hover:text-emerald-700 font-medium underline underline-offset-2 cursor-pointer"
                >
                  Admin Account
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
