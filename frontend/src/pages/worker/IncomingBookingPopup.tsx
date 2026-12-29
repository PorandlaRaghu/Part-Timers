import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  ShieldCheck,
  Star,
  Timer,
  XCircle,
  Zap,
} from 'lucide-react';
import { ServiceIcon } from '../../components/ServiceIcon';
import { formatCurrency, getServiceMeta, IncomingOfferView } from './workerData';

interface IncomingBookingPopupProps {
  offer: IncomingOfferView | null;
  onAccept: (offer: IncomingOfferView) => void | Promise<void>;
  onReject: (offer: IncomingOfferView) => void | Promise<void>;
  onExpire: (offer: IncomingOfferView) => void | Promise<void>;
  accepting?: boolean;
  rejecting?: boolean;
}

export function IncomingBookingPopup({
  offer,
  onAccept,
  onReject,
  onExpire,
  accepting = false,
  rejecting = false,
}: IncomingBookingPopupProps) {
  const [secondsLeft, setSecondsLeft] = useState(30);
  const totalSeconds = offer?.expires_in_seconds || 30;

  useEffect(() => {
    if (!offer) return;
    setSecondsLeft(Math.max(1, Math.min(30, offer.expires_in_seconds || 30)));
  }, [offer?.id]);

  useEffect(() => {
    if (!offer) return;
    if (secondsLeft <= 0) {
      void onExpire(offer);
      return;
    }
    const timer = window.setTimeout(() => {
      setSecondsLeft((prev) => prev - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [offer, secondsLeft, onExpire]);

  const serviceMeta = getServiceMeta(offer?.service_type);
  const progressPct = Math.max(0, Math.min(100, (secondsLeft / Math.max(1, totalSeconds)) * 100));
  const timerBarClass =
    secondsLeft > 15
      ? 'bg-emerald-400'
      : secondsLeft > 7
        ? 'bg-amber-400'
        : 'bg-rose-500';

  const initials = (offer?.customer_name || 'C')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <AnimatePresence>
      {offer && (
        <motion.div
          key={String(offer.id)}
          initial={{ y: '-110%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '-110%', opacity: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 24 }}
          className="fixed inset-x-0 top-0 z-50 flex max-h-[82vh] flex-col overflow-y-auto border-b-4 border-emerald-400 bg-slate-950 text-white shadow-[0_24px_80px_rgba(0,0,0,0.65)]"
          role="dialog"
          aria-live="assertive"
          aria-label="Incoming booking request"
        >
          {/* Color-coded top banner */}
          <div className={`bg-gradient-to-r ${serviceMeta.bannerClass} px-4 py-2.5 sm:px-6`}>
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm ring-2 ring-white/40">
                  <ServiceIcon type={offer.service_type} size="md" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                      <Zap className="h-3 w-3 animate-pulse text-yellow-300" />
                      New {serviceMeta.shortLabel} Request
                    </span>
                    {offer.is_demo && (
                      <span className="rounded-full bg-white/25 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                        Demo Offer
                      </span>
                    )}
                    {offer.booking_code && (
                      <span className="text-[11px] font-medium text-white/90">#{offer.booking_code}</span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-white/95">
                    {offer.vehicle_requirement}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-xl bg-black/30 px-3 py-1.5 backdrop-blur-sm">
                <Timer className={`h-5 w-5 ${secondsLeft <= 7 ? 'animate-bounce text-rose-300' : 'text-emerald-300'}`} />
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-wider text-white/75 leading-none">Expires in</p>
                  <p className={`text-xl font-black leading-tight tabular-nums ${secondsLeft <= 7 ? 'text-rose-300' : 'text-white'}`}>
                    {secondsLeft}s
                  </p>
                </div>
              </div>
            </div>

            {/* 30-second countdown progress bar */}
            <div className="mx-auto mt-2 h-2 max-w-6xl overflow-hidden rounded-full bg-black/30">
              <motion.div
                className={`h-full rounded-full ${timerBarClass}`}
                initial={false}
                animate={{ width: `${progressPct}%` }}
                transition={{ duration: 0.9, ease: 'linear' }}
              />
            </div>
          </div>

          {/* Main high-contrast offer content */}
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-3 sm:px-6">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              {/* Customer & Earnings */}
              <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-slate-800 bg-slate-900/90 p-3 lg:col-span-5">
                <div className="flex items-center gap-3">
                  {offer.customer_photo ? (
                    <img
                      src={offer.customer_photo}
                      alt={offer.customer_name}
                      className="h-12 w-12 rounded-xl object-cover ring-2 ring-emerald-400/50"
                    />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-lg font-black text-white ring-2 ring-emerald-400/50">
                      {initials}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      Customer
                    </p>
                    <h3 className="truncate text-lg font-bold leading-tight text-white">{offer.customer_name}</h3>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 font-semibold text-amber-300">
                        <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
                        {offer.customer_rating.toFixed(1)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-300">
                        <ShieldCheck className="h-3 w-3" />
                        Verified
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-end justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                      Estimated Earnings
                    </p>
                    <p className="text-3xl font-black leading-none tracking-tight text-emerald-400 tabular-nums sm:text-4xl">
                      {formatCurrency(offer.estimated_earnings)}
                    </p>
                  </div>
                  <div className="text-right text-[11px] text-slate-300">
                    <div className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 font-semibold text-white">
                      <Clock className="h-3 w-3 text-sky-400" />
                      ~{offer.expected_minutes} mins
                    </div>
                    <p className="mt-0.5 text-slate-400">Incl. base fare</p>
                  </div>
                </div>
              </div>

              {/* Route & Distance Metrics */}
              <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-slate-800 bg-slate-900/90 p-3 lg:col-span-7">
                <div className="space-y-2">
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5 flex flex-col items-center">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 ring-2 ring-emerald-500/40">
                        <Navigation className="h-3 w-3" />
                      </span>
                      <span className="my-0.5 h-5 w-0.5 bg-gradient-to-b from-emerald-500 to-rose-500" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                        Pickup Location
                      </p>
                      <p className="truncate text-sm font-semibold text-white sm:text-base">
                        {offer.pickup_address}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500/20 text-rose-400 ring-2 ring-rose-500/40">
                      <MapPin className="h-3 w-3" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-rose-400">
                        Destination Location
                      </p>
                      <p className="truncate text-sm font-semibold text-white sm:text-base">
                        {offer.drop_address}
                      </p>
                    </div>
                  </div>

                  {offer.items_summary && (
                    <div className="truncate rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-[11px] text-slate-200">
                      <span className="font-semibold text-amber-300">Items: </span>
                      {offer.items_summary}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl bg-slate-800/90 px-2 py-1.5 text-center">
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">To Pickup</p>
                    <p className="text-base font-extrabold text-amber-300 tabular-nums">
                      {offer.distance_to_pickup_km.toFixed(1)} km
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-800/90 px-2 py-1.5 text-center">
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">Total Dist.</p>
                    <p className="text-base font-extrabold text-sky-300 tabular-nums">
                      {offer.total_distance_km.toFixed(1)} km
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-800/90 px-2 py-1.5 text-center">
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">Est. Time</p>
                    <p className="text-base font-extrabold text-white tabular-nums">
                      {offer.expected_minutes} min
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Two large Accept / Reject buttons — always visible without scrolling */}
            <div className="grid grid-cols-2 gap-3 pt-0.5">
              <button
                type="button"
                disabled={rejecting || accepting}
                onClick={() => void onReject(offer)}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 border-rose-500/70 bg-rose-600/20 px-4 py-2.5 text-sm font-black uppercase tracking-wider text-rose-200 transition hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-60 sm:text-base"
              >
                <XCircle className="h-5 w-5" />
                {rejecting ? 'Rejecting...' : 'Reject Booking'}
              </button>

              <button
                type="button"
                disabled={accepting || rejecting}
                onClick={() => void onAccept(offer)}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-black uppercase tracking-wider text-slate-950 shadow-lg shadow-emerald-500/30 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60 sm:text-base"
              >
                <CheckCircle2 className="h-5 w-5" />
                {accepting ? 'Accepting...' : `Accept Booking • ${formatCurrency(offer.estimated_earnings)}`}
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
