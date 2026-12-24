import { useState } from 'react';
import {
  BarChart3,
  Bookmark,
  BookOpen,
  Code2,
  GitBranch,
  Lightbulb,
  LogOut,
  Menu,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import type { PaletteId } from '../lib/palettes';
import type { AuthUser } from '../types';
import { ThemePicker } from './ThemePicker';

export type AppView = 'chapters' | 'bookmarks' | 'builder' | 'codelab' | 'admin' | 'workspace';

interface SidebarProps {
  view: AppView;
  user: AuthUser;
  totalQuestions: number;
  palette: PaletteId;
  onChangePalette: (palette: PaletteId) => void;
  onNavigate: (view: AppView) => void;
  onOpenTutor: () => void;
  onUpdateRollNo?: (rollNo: string) => void;
  onLogout: () => void;
}

export function Sidebar({
  view,
  user,
  totalQuestions,
  palette,
  onChangePalette,
  onNavigate,
  onOpenTutor,
  onUpdateRollNo,
  onLogout,
}: SidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [editingRoll, setEditingRoll] = useState(false);
  const [rollDraft, setRollDraft] = useState(user.rollNo || '');

  const isAdmin = user.role === 'admin';

  // Teachers/Admins only see Chapters (student progress analytics) and Admin Console.
  // Bookmarks, Flowchart Builder, Code Lab, and AI Tutor are excluded for admins.
  const navItems: {
    id: AppView;
    label: string;
    icon: typeof BookOpen;
    count?: number;
  }[] = isAdmin
    ? [
        { id: 'chapters', label: 'Chapters', icon: BarChart3 },
        { id: 'admin', label: 'Admin Console', icon: ShieldCheck },
      ]
    : [
        { id: 'chapters', label: 'Chapters', icon: BookOpen },
        { id: 'bookmarks', label: 'Bookmarks', icon: Bookmark, count: user.bookmarkedIds.length },
        { id: 'builder', label: 'Flowchart Builder', icon: GitBranch },
        { id: 'codelab', label: 'Code Lab', icon: Code2 },
      ];

  const isActive = (id: AppView) => view === id || (id === 'chapters' && view === 'workspace');

  const handleNav = (id: AppView) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const handleSaveRoll = () => {
    const cleaned = rollDraft.trim().toUpperCase();
    if (cleaned && onUpdateRollNo) {
      onUpdateRollNo(cleaned);
    }
    setEditingRoll(false);
  };

  const renderSidebarBody = (showClose: boolean) => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      {/* Brand header */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => handleNav('chapters')}
          className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap cursor-pointer"
        >
          <img
            src="/assets/aistudio/file_000000000a0482118f09e77c4bfdf3c2_44eea988.png"
            alt="LogicLens logo"
            className="w-8 h-8 rounded-lg object-cover shrink-0 shadow-sm"
          />
          <span>{APP_CONFIG.name}</span>
        </button>
        {showClose && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Primary vertical navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-emerald-50 text-emerald-800 font-semibold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-700' : 'text-slate-500'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && (
                <span
                  className={`text-xs font-mono tabular-nums shrink-0 ${
                    active ? 'text-emerald-700' : 'text-slate-400'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}

        {!isAdmin && (
          <div className="pt-3 mt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                onOpenTutor();
                setMobileOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium text-amber-800 bg-amber-50/70 hover:bg-amber-50 rounded-lg border border-amber-200 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Lightbulb className="w-4 h-4 shrink-0" />
              <span>AI Tutor</span>
            </button>
          </div>
        )}
      </nav>

      {/* Bottom controls: Theme picker + User profile + Sign Out */}
      <div className="p-3 border-t border-slate-200 space-y-3 shrink-0">
        <div className="space-y-1">
          <p className="px-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Color Theme
          </p>
          <ThemePicker
            palette={palette}
            onChangePalette={onChangePalette}
            placement="up-left"
            fullWidth
          />
        </div>

        <div className="px-2.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <User className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 truncate">{user.name}</p>
              <p className="text-[11px] font-mono text-slate-500 truncate">
                {isAdmin ? 'Faculty Admin' : user.rollNo || 'No roll no.'}
              </p>
            </div>
          </div>

          {!isAdmin && (
            <>
              {editingRoll ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={rollDraft}
                    onChange={(e) => setRollDraft(e.target.value)}
                    placeholder="e.g. 26L274"
                    className="flex-1 min-w-0 px-2 py-1 text-[11px] font-mono bg-white border border-slate-300 rounded"
                  />
                  <button
                    type="button"
                    onClick={handleSaveRoll}
                    className="px-2 py-1 text-[11px] font-semibold text-white bg-emerald-700 rounded cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
                  <span className="font-mono tabular-nums truncate">
                    {user.solvedIds.length}/{totalQuestions} solved · {user.totalPoints} pts
                  </span>
                  {onUpdateRollNo && (
                    <button
                      type="button"
                      onClick={() => {
                        setRollDraft(user.rollNo || '');
                        setEditingRoll(true);
                      }}
                      className="text-emerald-700 hover:underline shrink-0 cursor-pointer"
                    >
                      {user.rollNo ? 'Edit ID' : 'Add Roll'}
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onLogout();
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile compact header bar */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between gap-3 bg-white border-b border-slate-200">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="p-2 -ml-2 text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => handleNav('chapters')}
            className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap cursor-pointer"
          >
            <img
              src="/assets/aistudio/file_000000000a0482118f09e77c4bfdf3c2_44eea988.png"
              alt="LogicLens logo"
              className="w-7 h-7 rounded-lg object-cover shrink-0 shadow-sm"
            />
            <span>{APP_CONFIG.name}</span>
          </button>
        </div>

        {!isAdmin && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleNav('bookmarks')}
              aria-label="Open bookmarks"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5 text-emerald-700" />
              <span className="font-mono tabular-nums">{user.bookmarkedIds.length}</span>
            </button>
          </div>
        )}
      </header>

      {/* Mobile slide-out drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/45"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full shadow-2xl z-10">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}

      {/* Desktop vertical left sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen z-20">
        {renderSidebarBody(false)}
      </aside>
    </>
  );
}
