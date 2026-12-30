import {useEffect, useRef, useState} from 'react';
import {LogOut, RefreshCw} from 'lucide-react';
import {useAuth} from '../contexts/AuthContext';

export function GoogleGlyph({className = 'w-4 h-4'}: {className?: string}) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3.01h3.88c2.27-2.09 3.58-5.17 3.58-8.84z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.88-3.01c-1.07.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.11-6.7-4.94H1.29v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.29a12 12 0 0 0 0 10.8l4.01-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.6l4.01 3.1c.94-2.83 3.58-4.94 6.7-4.94z"
      />
    </svg>
  );
}

export function AccountMenu({syncingCloud}: {syncingCloud: boolean}) {
  const {user, authReady, isSigningIn, signInWithGoogle, signOutUser} = useAuth();
  const [open, setOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setImgFailed(false);
  }, [user?.photoURL]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  if (!authReady) {
    return (
      <div className="h-9 w-24 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
    );
  }

  if (!user) {
    return (
      <button
        type="button"
        onClick={() => void signInWithGoogle()}
        disabled={isSigningIn}
        className="inline-flex items-center gap-2 h-9 md:h-10 px-3.5 md:px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs md:text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
      >
        <GoogleGlyph className="w-4 h-4 shrink-0" />
        <span>{isSigningIn ? 'Signing in…' : 'Sign in'}</span>
      </button>
    );
  }

  const initial = (user.displayName || user.email || 'R').charAt(0).toUpperCase();

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Open account menu"
        aria-expanded={open}
        className="inline-flex items-center gap-2 h-9 md:h-10 pl-1.5 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
      >
        {user.photoURL && !imgFailed ? (
          <img
            src={user.photoURL}
            alt={user.displayName || 'Rider'}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-6 h-6 md:w-7 md:h-7 rounded-lg object-cover shrink-0"
          />
        ) : (
          <span className="w-6 h-6 md:w-7 md:h-7 rounded-lg bg-blue-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
            {initial}
          </span>
        )}
        <span className="text-xs font-medium text-slate-900 dark:text-white max-w-[96px] truncate hidden sm:inline">
          {user.displayName?.split(' ')[0] || 'Account'}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121822] shadow-xl p-2 z-50">
          <div className="px-3 py-2.5 border-b border-slate-100 dark:border-slate-800">
            <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {user.displayName || 'Rider'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {user.email}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {syncingCloud ? 'Syncing account…' : 'Cloud sync active'}
            </div>
          </div>

          <div className="pt-1.5 space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                void signInWithGoogle();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Switch Google account
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                void signOutUser();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
