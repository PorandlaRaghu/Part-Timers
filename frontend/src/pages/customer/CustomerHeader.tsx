import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Wallet, Shield, User as UserIcon } from 'lucide-react';
import { ThemeToggle } from '../../components/ThemeToggle';
import { useAuth } from '../../lib/auth';

export function CustomerHeader({
  title,
  subtitle,
  rightSlot,
  backTo = '/customer',
}: {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  backTo?: string;
}) {
  const { user, isAuthenticated } = useAuth('customer');

  return (
    <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to={backTo}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate leading-tight">
              {title}
            </h1>
            {subtitle && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {rightSlot}
          <Link
            to="/customer/wallet"
            className="hidden sm:inline-flex p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Wallet"
          >
            <Wallet className="w-4 h-4 text-emerald-500" />
          </Link>
          <Link
            to="/customer/insurance"
            className="hidden sm:inline-flex p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Insurance"
          >
            <Shield className="w-4 h-4 text-sky-500" />
          </Link>
          <ThemeToggle />
          {!isAuthenticated ? (
            <Link
              to="/customer/login"
              className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold"
            >
              <UserIcon className="w-3.5 h-3.5" />
              Sign In
            </Link>
          ) : (
            <div
              className="w-8 h-8 rounded-xl bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center"
              title={user?.full_name}
            >
              {(user?.full_name || 'U').charAt(0).toUpperCase()}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
