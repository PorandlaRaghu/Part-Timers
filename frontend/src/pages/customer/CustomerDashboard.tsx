import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  MapPin,
  LocateFixed,
  Sparkles,
  Bell,
  Wallet,
  Shield,
  ChevronRight,
  Star,
  Clock,
  Tag,
  User as UserIcon,
  LogOut,
  Search,
  Navigation,
  X,
  Bike,
  ArrowRight,
  Percent,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button, Card, Badge, Modal } from '../../components/UI';
import { ThemeToggle } from '../../components/ThemeToggle';
import { PartTimersLogo } from '../../components/PartTimersLogo';
import { ServiceIcon, SERVICE_META } from '../../components/ServiceIcon';
import { AIAssistantPanel } from '../../components/AIAssistantPanel';
import { useAuth } from '../../lib/auth';
import { useSelectedLocation } from '../../lib/location';
import { api } from '../../lib/api';
import type { Booking, NotificationItem, Restaurant, ServiceType } from '../../types';
import {
  FALLBACK_RESTAURANTS,
  formatINR,
  getRestaurantCostForTwo,
  haversineKm,
} from './customerData';

const SERVICE_CARDS: Array<{
  type: ServiceType;
  title: string;
  subtitle: string;
  to: string;
  tag?: string;
}> = [
  { type: 'bike', title: 'Bike Booking', subtitle: 'Beat traffic in mins', to: '/customer/rides/bike', tag: 'Fastest' },
  { type: 'car', title: 'Car Booking', subtitle: 'AC cabs for comfort', to: '/customer/rides/car' },
  { type: 'auto', title: 'Auto Booking', subtitle: 'Affordable local rides', to: '/customer/rides/auto', tag: 'Value' },
  { type: 'food', title: 'Food Delivery', subtitle: 'Biryani & top eateries', to: '/customer/food', tag: '₹50 OFF' },
  { type: 'quick', title: 'Quick Delivery', subtitle: 'Electronics & essentials', to: '/customer/quick', tag: '20 min' },
  { type: 'grocery', title: 'Grocery Delivery', subtitle: 'Fresh veggies & dairy', to: '/customer/grocery', tag: '10 min' },
  { type: 'parcel', title: 'Parcel Pickup', subtitle: 'Send packages safely', to: '/customer/parcel' },
];

const OFFERS = [
  { code: 'PARTTIMERS50', title: 'Flat ₹50 OFF', desc: 'On food orders above ₹249', gradient: 'from-rose-500 to-orange-500' },
  { code: 'RIDE20', title: '20% OFF Rides', desc: 'On your next Bike or Auto trip', gradient: 'from-amber-400 to-orange-500' },
  { code: 'FRESH15', title: '₹40 Grocery Cashback', desc: 'On fresh fruits & dairy carts', gradient: 'from-emerald-500 to-teal-600' },
];

export function CustomerDashboard() {
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth('customer');
  const {
    location,
    landmarks,
    detecting,
    gpsStatus,
    selectLandmark,
    detectGPS,
    clearGpsStatus,
  } = useSelectedLocation();

  const [aiQuery, setAiQuery] = useState('');
  const [aiOpen, setAiOpen] = useState(false);
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | undefined>(undefined);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const [restaurants, setRestaurants] = useState<Restaurant[]>(FALLBACK_RESTAURANTS);
  const [activeBooking, setActiveBooking] = useState<Booking | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    api
      .getRestaurants({ limit: 8 })
      .then((res) => {
        if (Array.isArray(res) && res.length > 0) setRestaurants(res);
      })
      .catch(() => {
        // fallback restaurants already set
      });
  }, []);

  const sortedRestaurants = useMemo(() => {
    return restaurants
      .map((r) => ({
        ...r,
        name: r.name.replace(/\s*\(Demo\)\s*/gi, '').trim(),
        distance_km: Number(haversineKm(location, r).toFixed(1)),
      }))
      .sort((a, b) => (a.distance_km ?? 99) - (b.distance_km ?? 99));
  }, [restaurants, location]);

  const matchedLandmarkName = landmarks.find((lm) => lm.name === location.name)?.name || '';

  useEffect(() => {
    if (!isAuthenticated) return;
    api
      .get<NotificationItem[]>('/api/notifications', 'customer')
      .then((res) => {
        if (Array.isArray(res)) setNotifications(res);
      })
      .catch(() => {});

    api
      .get<{ active_booking?: Booking; recent_bookings?: Booking[] }>('/api/customer/dashboard', 'customer')
      .then((res) => {
        if (res?.active_booking) {
          setActiveBooking(res.active_booking);
        } else if (Array.isArray(res?.recent_bookings)) {
          const act = res.recent_bookings.find(
            (b) => b.status !== 'completed' && b.status !== 'cancelled'
          );
          if (act) setActiveBooking(act);
        }
      })
      .catch(() => {});
  }, [isAuthenticated]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleAiSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = aiQuery.trim();
    if (!q) {
      setAiInitialPrompt(undefined);
      setAiOpen(true);
      return;
    }
    setAiInitialPrompt(q);
    setAiOpen(true);
  };

  const quickPrompt = (text: string) => {
    setAiInitialPrompt(text);
    setAiOpen(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Navigation — NO Admin Portal link anywhere */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand + Location Selector */}
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/customer" className="shrink-0">
              <PartTimersLogo size="sm" className="sm:hidden" showWordmark={false} />
              <PartTimersLogo size="md" className="hidden sm:inline-flex" />
            </Link>

            <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 max-w-[270px]">
              <MapPin className="w-4 h-4 text-rose-500 shrink-0" />
              <select
                value={matchedLandmarkName}
                onChange={(e) => {
                  if (e.target.value) selectLandmark(e.target.value);
                }}
                aria-label="Select location"
                className="bg-transparent text-xs font-semibold truncate focus:outline-none cursor-pointer min-w-0"
              >
                {!matchedLandmarkName && (
                  <option value="" className="text-slate-900">
                    {location.name}
                  </option>
                )}
                {landmarks.map((lm) => (
                  <option key={lm.name} value={lm.name} className="text-slate-900">
                    {lm.area} — {lm.name}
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
                <LocateFixed className={`w-4 h-4 ${detecting ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                setAiInitialPrompt(undefined);
                setAiOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-opacity"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Assistant</span>
            </button>

            <Link
              to="/customer/wallet"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold"
              title="Wallet"
            >
              <Wallet className="w-4 h-4 text-emerald-500" />
              <span className="hidden lg:inline">Wallet</span>
            </Link>

            <Link
              to="/customer/insurance"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold"
              title="Ride Insurance"
            >
              <Shield className="w-4 h-4 text-sky-500" />
              <span className="hidden lg:inline">Insurance</span>
            </Link>

            <Link
              to="/worker"
              className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-amber-400 transition-colors"
            >
              <Bike className="w-3.5 h-3.5 text-amber-500" />
              Become a Partner
            </Link>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              className="relative p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <ThemeToggle />

            {isAuthenticated ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  className="flex items-center gap-2 pl-2 pr-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                >
                  <div className="w-7 h-7 rounded-lg bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center">
                    {(user?.full_name || 'U').charAt(0).toUpperCase()}
                  </div>
                  <span className="hidden sm:inline text-xs font-semibold max-w-[90px] truncate">
                    {user?.full_name?.split(' ')[0]}
                  </span>
                </button>
                <AnimatePresence>
                  {profileMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      className="absolute right-0 mt-2 w-52 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-2 z-40"
                    >
                      <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                        <p className="text-sm font-bold truncate">{user?.full_name}</p>
                        <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                      </div>
                      <Link
                        to="/customer/wallet"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Wallet className="w-4 h-4 text-emerald-500" />
                        My Wallet
                      </Link>
                      <Link
                        to="/customer/insurance"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Shield className="w-4 h-4 text-sky-500" />
                        Ride Insurance
                      </Link>
                      <Link
                        to="/worker"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 md:hidden"
                      >
                        <Bike className="w-4 h-4 text-amber-500" />
                        Become a Partner
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          logout();
                          setProfileMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-600 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-500/10"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <Link to="/customer/login">
                <Button size="sm">
                  <UserIcon className="w-3.5 h-3.5" />
                  Sign In
                </Button>
              </Link>
            )}
          </div>
        </div>

        {/* Mobile Location Bar (visible below md so mobile users can select landmark or GPS) */}
        <div className="md:hidden border-t border-slate-200/70 dark:border-slate-800 px-4 py-2 bg-slate-50/90 dark:bg-slate-900/90 flex items-center gap-2">
          <div className="flex-1 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 min-w-0">
            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            <select
              value={matchedLandmarkName}
              onChange={(e) => {
                if (e.target.value) selectLandmark(e.target.value);
              }}
              aria-label="Select location mobile"
              className="w-full bg-transparent text-xs font-semibold truncate focus:outline-none"
            >
              {!matchedLandmarkName && (
                <option value="" className="text-slate-900">
                  {location.name}
                </option>
              )}
              {landmarks.map((lm) => (
                <option key={lm.name} value={lm.name} className="text-slate-900">
                  {lm.area} — {lm.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => void detectGPS()}
            disabled={detecting}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold shrink-0"
          >
            <LocateFixed className={`w-3.5 h-3.5 ${detecting ? 'animate-spin' : ''}`} />
            {detecting ? 'GPS...' : 'GPS'}
          </button>
        </div>

        {/* Non-blocking GPS status / manual fallback banner */}
        {gpsStatus.type !== 'idle' && gpsStatus.message && (
          <div
            className={`border-t px-4 py-1.5 text-xs font-medium flex items-center justify-between gap-2 ${
              gpsStatus.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
            }`}
          >
            <span className="max-w-7xl mx-auto w-full truncate">{gpsStatus.message}</span>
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

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        {/* Active Booking Banner */}
        {activeBooking && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-lg"
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center">
                <Navigation className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-full">
                    Live • {activeBooking.status.replace('_', ' ')}
                  </span>
                  <span className="text-xs opacity-90">#{activeBooking.booking_code || activeBooking.id}</span>
                </div>
                <p className="font-bold text-sm sm:text-base mt-0.5">
                  {SERVICE_META[activeBooking.service_type]?.label || activeBooking.service_type} →{' '}
                  {activeBooking.drop_address}
                </p>
              </div>
            </div>
            <Link to={`/customer/track/${activeBooking.id}`}>
              <Button variant="secondary" size="sm">
                Track Live
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </motion.div>
        )}

        {/* Hero + AI Natural Language Search Bar */}
        <section className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-amber-950/40 text-white p-6 sm:p-10 shadow-xl">
          <div className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-amber-400/20 blur-3xl pointer-events-none" />
          <div className="absolute -left-20 -bottom-24 w-72 h-72 rounded-full bg-orange-500/15 blur-3xl pointer-events-none" />

          <div className="relative max-w-3xl space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-400/30 text-amber-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              Multi-Service Local Platform • English • Telugu • Hindi
            </div>

            <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
              What do you need in{' '}
              <span className="text-amber-400">{location.area || location.name.split(' ')[0]}</span> today?
            </h1>

            <form
              onSubmit={handleAiSearchSubmit}
              className="flex flex-col sm:flex-row gap-2.5 bg-white dark:bg-slate-950 p-2 rounded-2xl shadow-2xl border border-white/10"
            >
              <div className="flex-1 flex items-center gap-2.5 px-3 py-2">
                <Search className="w-5 h-5 text-amber-500 shrink-0" />
                <input
                  type="text"
                  value={aiQuery}
                  onChange={(e) => setAiQuery(e.target.value)}
                  placeholder='Try "Book a bike to Hyderabad railway station" or "Naaku biryani kavali"'
                  className="w-full bg-transparent text-slate-900 dark:text-white placeholder:text-slate-400 text-sm focus:outline-none"
                />
              </div>
              <Button type="submit" size="md" className="shrink-0">
                <Sparkles className="w-4 h-4" />
                Search
              </Button>
            </form>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs text-slate-400">Quick try:</span>
              {[
                'Book a bike to Hyderabad railway station',
                'Naaku biryani kavali',
                'Affordable veg food under 30 min',
                'Mujhe Banjara Hills auto chahiye',
              ].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => quickPrompt(chip)}
                  className="text-xs px-3 py-1 rounded-full bg-white/10 hover:bg-amber-400 hover:text-slate-950 border border-white/15 transition-colors"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Service Cards Grid */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">All Services</h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Rides, meals, groceries & instant deliveries at your fingertips
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {SERVICE_CARDS.map((svc) => (
              <Link key={svc.type} to={svc.to} className="group">
                <Card hover padding="md" className="h-full flex flex-col justify-between relative overflow-hidden">
                  {svc.tag && (
                    <Badge variant="primary" size="sm" className="absolute top-3 right-3">
                      {svc.tag}
                    </Badge>
                  )}
                  <ServiceIcon
                    type={svc.type}
                    size="lg"
                    className="group-hover:scale-105 transition-transform"
                  />
                  <div className="mt-4">
                    <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white flex items-center justify-between">
                      {svc.title}
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {svc.subtitle}
                    </p>
                  </div>
                </Card>
              </Link>
            ))}

            {/* Quick AI Concierge Card */}
            <button
              type="button"
              onClick={() => {
                setAiInitialPrompt(undefined);
                setAiOpen(true);
              }}
              className="text-left group"
            >
              <div className="h-full p-5 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-soft hover:shadow-glow-amber hover:-translate-y-0.5 transition-all flex flex-col justify-between">
                <div className="w-14 h-14 rounded-2xl bg-white/30 flex items-center justify-center">
                  <Sparkles className="w-7 h-7" />
                </div>
                <div className="mt-4">
                  <h3 className="font-extrabold text-sm sm:text-base flex items-center justify-between">
                    Voice & Photo
                    <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                  </h3>
                  <p className="text-xs font-medium opacity-85 mt-0.5">
                    Book by voice or scan parcel
                  </p>
                </div>
              </div>
            </button>
          </div>
        </section>

        {/* Offers Strip */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Percent className="w-5 h-5 text-amber-500" />
            <h2 className="text-xl font-extrabold tracking-tight">Offers & Coupons</h2>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            {OFFERS.map((offer) => (
              <div
                key={offer.code}
                className={`rounded-2xl p-5 text-white bg-gradient-to-r ${offer.gradient} shadow-md flex items-center justify-between gap-3`}
              >
                <div>
                  <p className="text-lg font-black">{offer.title}</p>
                  <p className="text-xs opacity-90">{offer.desc}</p>
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-white/20 border border-white/30 text-xs font-mono font-bold shrink-0">
                  <Tag className="w-3 h-3 inline mr-1" />
                  {offer.code}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Nearby Restaurants Carousel */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                Top Restaurants Near You
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Curated Hyderabad picks with fast delivery
              </p>
            </div>
            <Link
              to="/customer/food"
              className="text-xs sm:text-sm font-bold text-amber-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1"
            >
              See all
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-thin">
            {sortedRestaurants.map((r) => (
              <Link
                key={r.id}
                to="/customer/food"
                className="min-w-[260px] sm:min-w-[290px] shrink-0 group"
              >
                <Card hover padding="none" className="overflow-hidden h-full">
                  <div className="h-36 bg-gradient-to-br from-rose-500/80 via-orange-400/80 to-amber-300/80 relative flex items-end p-3">
                    {r.image_url && (
                      <img
                        src={r.image_url}
                        alt={r.name}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
                    <div className="relative flex items-center justify-between w-full">
                      <span className="text-[11px] font-bold text-white bg-slate-900/60 backdrop-blur-sm px-2.5 py-0.5 rounded-full">
                        {r.offer_text || `${r.delivery_time_min} min delivery`}
                      </span>
                      {r.is_veg && (
                        <Badge variant="success" size="sm">Pure Veg</Badge>
                      )}
                    </div>
                  </div>
                  <div className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-sm truncate text-slate-900 dark:text-white">
                        {r.name}
                      </h3>
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-bold shrink-0">
                        <Star className="w-3 h-3 fill-current" />
                        {r.rating.toFixed(1)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {r.cuisine}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {r.delivery_time_min} min
                      </span>
                      <span>{r.distance_km ? `${r.distance_km} km` : r.area}</span>
                      {getRestaurantCostForTwo(r) > 0 && (
                        <span>{formatINR(getRestaurantCostForTwo(r))} for two</span>
                      )}
                    </div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </section>

        {/* Popular Services / Footer Strip (NO Admin Link) */}
        <footer className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <p>© {new Date().getFullYear()} Part-Timers • Demo Super-App Platform</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/customer/wallet" className="hover:text-amber-600">Wallet</Link>
            <Link to="/customer/insurance" className="hover:text-amber-600">Ride Insurance</Link>
            <Link to="/customer/parcel" className="hover:text-amber-600">Send Parcel</Link>
            <Link to="/worker" className="hover:text-amber-600 font-semibold">Become a Partner</Link>
          </div>
        </footer>
      </main>

      {/* AI Assistant Drawer / Modal */}
      <AnimatePresence>
        {aiOpen && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAiOpen(false)}
              className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative z-10 w-full max-w-lg h-full bg-white dark:bg-slate-900 shadow-2xl p-3 flex flex-col"
            >
              <AIAssistantPanel
                role="customer"
                initialPrompt={aiInitialPrompt}
                lat={location.lat}
                lng={location.lng}
                onClose={() => setAiOpen(false)}
                onBookingConfirmed={(id) => {
                  setAiOpen(false);
                  navigate(`/customer/track/${id}`);
                }}
                className="h-full border-0 shadow-none"
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Notifications Modal */}
      <Modal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Notifications"
        subtitle={isAuthenticated ? 'Your latest booking & offer alerts' : 'Sign in to view personalized alerts'}
        size="sm"
      >
        {notifications.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            <Bell className="w-8 h-8 mx-auto mb-2 opacity-40" />
            No new notifications right now.
          </div>
        ) : (
          <div className="space-y-2.5">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`p-3 rounded-xl border text-xs ${
                  n.is_read
                    ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                    : 'border-amber-300 bg-amber-50/70 dark:bg-amber-500/10'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold text-slate-900 dark:text-white">{n.title}</p>
                  <button
                    type="button"
                    onClick={() => {
                      void api.markNotificationRead(n.id, 'customer');
                      setNotifications((prev) =>
                        prev.map((item) => (item.id === n.id ? { ...item, is_read: true } : item))
                      );
                    }}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-slate-600 dark:text-slate-300 mt-1">{n.message}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
