import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Wallet, Shield, User as UserIcon, MapPin, LocateFixed, X } from 'lucide-react';
import { ThemeToggle } from '../../components/ThemeToggle';
import { useAuth } from '../../lib/auth';
import { useSelectedLocation } from '../../lib/location';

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
  const {
    location,
    landmarks,
    detecting,
    gpsStatus,
    selectLandmark,
    detectGPS,
    clearGpsStatus,
  } = useSelectedLocation();

  const matchedLandmark = landmarks.find((lm) => lm.name === location.name)?.name || '';

  return (
    <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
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
          {/* Compact Location Switcher + GPS Trigger (visible on both mobile & desktop) */}
          <div className="flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 max-w-[160px] sm:max-w-[220px]">
            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            <select
              value={matchedLandmark}
              onChange={(e) => {
                if (e.target.value) selectLandmark(e.target.value);
              }}
              aria-label="Change active location"
              className="bg-transparent text-[11px] sm:text-xs font-semibold truncate focus:outline-none cursor-pointer min-w-0"
            >
              {!matchedLandmark && (
                <option value="" className="text-slate-900">
                  {location.area} ({location.source === 'gps' ? 'GPS' : 'Pin'})
                </option>
              )}
              {landmarks.map((lm) => (
                <option key={lm.name} value={lm.name} className="text-slate-900">
                  {lm.area}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void detectGPS()}
              disabled={detecting}
              title="Detect GPS location"
              aria-label="Detect GPS location"
              className="p-1 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-emerald-600 dark:text-emerald-400 transition-colors shrink-0"
            >
              <LocateFixed className={`w-3.5 h-3.5 ${detecting ? 'animate-spin' : ''}`} />
            </button>
          </div>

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

      {gpsStatus.type !== 'idle' && gpsStatus.message && (
        <div
          className={`px-4 py-1.5 text-[11px] font-medium border-t flex items-center justify-between gap-2 ${
            gpsStatus.type === 'success'
              ? 'bg-emerald-50/90 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-amber-50/90 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
          }`}
        >
          <span className="truncate max-w-7xl mx-auto w-full">{gpsStatus.message}</span>
          <button
            type="button"
            onClick={clearGpsStatus}
            aria-label="Dismiss location notice"
            className="p-0.5 rounded hover:bg-black/10 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </header>
  );
}
