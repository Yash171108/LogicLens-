import React, { useState } from 'react';
import { GraduationCap, Lock, ShieldCheck } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { api, setStoredToken } from '../lib/api';
import type { PaletteId } from '../lib/palettes';
import type { AuthUser } from '../types';
import { ThemePicker } from './ThemePicker';

interface AuthGateProps {
  palette: PaletteId;
  onChangePalette: (palette: PaletteId) => void;
  onSuccess: (user: AuthUser) => void;
}

export function AuthGate({ palette, onChangePalette, onSuccess }: AuthGateProps) {
  const [mode, setMode] = useState<'student' | 'admin'>('student');
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'student' && isRegister) {
        const res = await api.registerStudent({ name, rollNo: identifier, password });
        setStoredToken(res.token);
        onSuccess(res.user);
      } else {
        const res = await api.login({ mode, identifier, password });
        setStoredToken(res.token);
        onSuccess(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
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
      {/* Minimal top strip with brand + theme picker */}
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
                Sign in to unlock interactive visual walkthroughs across Number, Story, and Science lenses, flowchart building, bookmarked practice lists, and step-by-step C memory tracing.
              </p>
            </div>

            <div className="mt-8 rounded-xl overflow-hidden border border-slate-200 h-44 sm:h-52 bg-slate-100">
              <img
                src="/src/assets/images/hero_logic_blueprint_1797765140306.jpg"
                alt="Connected geometric flowchart nodes representing structured problem solving"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Right sign-in panel */}
          <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center">
            <div className="mb-6">
              <h2 className="font-display text-2xl font-bold text-slate-900">
                {mode === 'admin'
                  ? 'Admin Sign In'
                  : isRegister
                  ? 'Create Student Account'
                  : 'Sign In to Continue'}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {mode === 'admin'
                  ? 'Manage lessons, edit problems, upload PDF sheets, and track progress.'
                  : 'Use your student roll number to save bookmarks, solved progress, and C drafts.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-5">
              <button
                type="button"
                onClick={() => {
                  setMode('student');
                  setError('');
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
                  setError('');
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

            <form onSubmit={handleSubmit} className="space-y-4">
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
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                {loading
                  ? 'Signing in...'
                  : mode === 'student' && isRegister
                  ? 'Register & Enter'
                  : 'Sign In'}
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

              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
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
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
