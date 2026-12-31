import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Bell,
  Bot,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Clock,
  Flame,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  MapPin,
  Navigation,
  Power,
  Shield,
  Sparkles,
  Star,
  TrendingUp,
  Wallet,
  Zap,
} from 'lucide-react';
import { Alert, Badge, Button, Card, Input, Modal, StatCard } from '../../components/UI';
import { ThemeToggle } from '../../components/ThemeToggle';
import { ServiceIcon } from '../../components/ServiceIcon';
import { AIAssistantPanel } from '../../components/AIAssistantPanel';
import { EmergencySOSModal } from '../../components/EmergencySOSModal';
import { api, getToken, IS_STATIC_DEMO } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useWebSocket } from '../../lib/ws';
import type { Worker, InsurancePolicy, NotificationItem as SharedNotificationItem } from '../../types';
import { IncomingBookingPopup } from './IncomingBookingPopup';
import { ActiveJobRecord, ActiveJobWorkflow } from './ActiveJobWorkflow';
import {
  createDemoOffer,
  formatCurrency,
  getServiceMeta,
  getWeekendMultiplierInfo,
  INCENTIVE_SLABS,
  IncomingOfferView,
} from './workerData';

type WorkerTab = 'overview' | 'jobs' | 'active' | 'earnings' | 'insurance' | 'ai';

interface PayoutRecord {
  id: number | string;
  amount: number;
  method: string;
  destination: string;
  status: string;
  created_at: string;
}

interface NotificationItem {
  id: number | string;
  title: string;
  message: string;
  is_read?: boolean;
  created_at?: string;
}

export function WorkerDashboard() {
  const location = useLocation();
  const navigate = useNavigate();
  const { bookingId } = useParams<{ bookingId?: string }>();
  const auth = useAuth('worker');

  const inferTab = (): WorkerTab => {
    if (location.pathname.includes('/earnings')) return 'earnings';
    if (location.pathname.includes('/insurance')) return 'insurance';
    if (location.pathname.includes('/jobs')) return 'jobs';
    if (location.pathname.includes('/active')) return 'active';
    return 'overview';
  };

  const [tab, setTab] = useState<WorkerTab>(inferTab);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [togglingOnline, setTogglingOnline] = useState(false);

  const [profile, setProfile] = useState<any>(null);
  const [stats, setStats] = useState({
    today_earnings: 1240,
    weekly_earnings: 8420,
    total_earnings: 42650,
    completed_today: 7,
    total_completed: 318,
    pending_orders: 2,
    incentives_earned: 2150,
    rating: 4.86,
    wallet_balance: 3680,
  });

  const [offers, setOffers] = useState<IncomingOfferView[]>([]);
  const [popupOffer, setPopupOffer] = useState<IncomingOfferView | null>(null);
  const [acceptingOffer, setAcceptingOffer] = useState(false);
  const [rejectingOffer, setRejectingOffer] = useState(false);

  const [activeJob, setActiveJob] = useState<ActiveJobRecord | null>(null);
  const [jobBusy, setJobBusy] = useState(false);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);

  // Payout form
  const [payoutMethod, setPayoutMethod] = useState<'upi' | 'bank'>('upi');
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutDest, setPayoutDest] = useState('raghu@upi');
  const [payoutSubmitting, setPayoutSubmitting] = useState(false);
  const [payouts, setPayouts] = useState<PayoutRecord[]>([
    {
      id: 'PO-1042',
      amount: 2500,
      method: 'UPI',
      destination: 'raghu@upi',
      status: 'completed',
      created_at: '2026-12-23',
    },
    {
      id: 'PO-1019',
      amount: 1800,
      method: 'Bank',
      destination: 'HDFC •••• 4821',
      status: 'completed',
      created_at: '2026-12-16',
    },
  ]);

  // Insurance & Claim modal
  const [insurance, setInsurance] = useState({
    policy_number: 'WO-INS-WK-DEMO-2026',
    provider: 'Part-Timers Shield (Demo Partner)',
    status: 'pending_verification',
    valid_from: '2026-01-01',
    valid_to: '2026-12-31',
    personal_accident: 500000,
    disability: 300000,
    medical: 100000,
    death_coverage: 1000000,
  });
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimType, setClaimType] = useState('medical');
  const [claimDesc, setClaimDesc] = useState('');
  const [claimSubmitting, setClaimSubmitting] = useState(false);

  const weekend = useMemo(() => getWeekendMultiplierInfo(), []);

  useEffect(() => {
    setTab(inferTab());
  }, [location.pathname]);

  const showToast = useCallback((type: 'success' | 'info' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4500);
  }, []);

  const normalizeOffer = (raw: any): IncomingOfferView => ({
    id: raw.id ?? raw.offer_id ?? raw.booking_id ?? Date.now(),
    booking_id: Number(raw.booking_id ?? raw.id ?? 0),
    booking_code: raw.booking_code ?? raw.code ?? `WO-${raw.booking_id ?? raw.id}`,
    service_type: raw.service_type ?? raw.service ?? 'bike',
    customer_name: raw.customer_name ?? raw.customer?.full_name ?? 'Part-Timers Customer',
    customer_photo: raw.customer_photo ?? raw.customer_avatar ?? raw.customer?.profile_photo,
    customer_rating: Number(raw.customer_rating ?? raw.customer?.rating ?? 4.8),
    pickup_address: raw.pickup_address ?? raw.pickup_location ?? 'Pickup location',
    drop_address: raw.drop_address ?? raw.destination_address ?? raw.drop_location ?? 'Destination location',
    pickup_lat: raw.pickup_lat,
    pickup_lng: raw.pickup_lng,
    drop_lat: raw.drop_lat,
    drop_lng: raw.drop_lng,
    distance_to_pickup_km: Number(raw.distance_to_pickup_km ?? raw.pickup_distance_km ?? 1.1),
    total_distance_km: Number(raw.total_distance_km ?? raw.distance_km ?? 4.5),
    estimated_earnings: Number(raw.estimated_earnings ?? raw.worker_earnings ?? raw.fare ?? 75),
    expected_minutes: Number(raw.expected_minutes ?? raw.estimated_duration_min ?? raw.eta_minutes ?? 20),
    vehicle_requirement: raw.vehicle_requirement ?? `${getServiceMeta(raw.service_type).shortLabel} Partner`,
    expires_in_seconds: Number(raw.expires_in_seconds ?? 30),
    is_demo: Boolean(raw.is_demo),
    items_summary: raw.items_summary,
  });

  const loadDashboard = useCallback(async () => {
    if (IS_STATIC_DEMO || !getToken('worker')) return;
    try {
      const data = await api.get<Worker & Record<string, any>>('/api/worker/profile', 'worker');
      if (data) {
        setProfile(data);
        if (typeof data.is_online === 'boolean') setIsOnline(data.is_online);
        if (data.upi_id) setPayoutDest(data.upi_id);
        setStats((prev) => ({
          ...prev,
          today_earnings: Number(data.today_earnings ?? prev.today_earnings),
          weekly_earnings: Number(data.weekly_earnings ?? prev.weekly_earnings),
          total_earnings: Number(data.total_earnings ?? prev.total_earnings),
          completed_today: Number(data.completed_today ?? prev.completed_today),
          total_completed: Number(data.total_completed_orders ?? data.completed_orders ?? prev.total_completed),
          pending_orders: Number(data.pending_orders ?? prev.pending_orders),
          incentives_earned: Number(data.incentives_earned ?? prev.incentives_earned),
          rating: Number(data.rating ?? prev.rating),
          wallet_balance: Number(data.wallet_balance ?? prev.wallet_balance),
        }));
      }
    } catch {
      // Keep clean demo fallback when unauthenticated or offline
    }

    try {
      const earnings = await api.get<Record<string, any>>('/api/worker/earnings', 'worker');
      if (earnings) {
        setStats((prev) => ({
          ...prev,
          today_earnings: Number(earnings.today_earnings ?? prev.today_earnings),
          weekly_earnings: Number(earnings.weekly_earnings ?? prev.weekly_earnings),
          total_earnings: Number(earnings.total_earnings ?? prev.total_earnings),
          incentives_earned: Number(earnings.incentives_earned ?? prev.incentives_earned),
          completed_today: Number(earnings.completed_today ?? prev.completed_today),
          wallet_balance: Number(earnings.available_balance ?? earnings.wallet_balance ?? prev.wallet_balance),
        }));
        if (Array.isArray(earnings.payouts)) {
          setPayouts(earnings.payouts);
        }
      }
    } catch {
      // ignore
    }

    try {
      const policies = await api.getInsurancePolicies('worker');
      const p = Array.isArray(policies) ? policies[0] : (policies as unknown as { policy?: InsurancePolicy })?.policy;
      if (p) {
        setInsurance((prev) => ({
          ...prev,
          policy_number: p.policy_number ?? prev.policy_number,
          provider: p.provider_name ?? prev.provider,
          status: p.status ?? prev.status,
          valid_from: p.start_date ?? prev.valid_from,
          valid_to: p.end_date ?? prev.valid_to,
          personal_accident: Number(p.accident_cover ?? prev.personal_accident),
          disability: Number(p.disability_cover ?? prev.disability),
          medical: Number(p.medical_cover ?? prev.medical),
          death_coverage: Number(p.death_cover ?? prev.death_coverage),
        }));
      }
    } catch {
      // ignore
    }

    try {
      const notifs = await api.getNotifications('worker');
      if (Array.isArray(notifs)) setNotifications(notifs as SharedNotificationItem[]);
    } catch {
      // ignore
    }
  }, []);

  const pollOffers = useCallback(async () => {
    if (IS_STATIC_DEMO || !getToken('worker') || !isOnline) return;
    try {
      const res = await api.getWorkerOffers();
      const list = Array.isArray(res) ? res : [];
      const normalized = list.map(normalizeOffer);
      setOffers(normalized);
      if (normalized.length > 0 && !popupOffer && !activeJob) {
        setPopupOffer(normalized[0]);
      }
    } catch {
      // silent polling error
    }
  }, [isOnline, popupOffer, activeJob]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  // Poll /api/worker/offers every 10 seconds when online
  useEffect(() => {
    void pollOffers();
    const interval = window.setInterval(() => {
      void pollOffers();
    }, 10000);
    return () => window.clearInterval(interval);
  }, [pollOffers]);

  // Load specific booking if navigated to /worker/active/:bookingId
  useEffect(() => {
    if (!bookingId) return;
    (async () => {
      try {
        const b = await api.getBooking(bookingId, 'worker');
        if (b) {
          setActiveJob({
            id: Number(b.id),
            booking_code: b.booking_code,
            service_type: b.service_type || 'bike',
            status: b.status || 'accepted',
            customer_name: b.customer_name || 'Customer',
            customer_phone: b.customer_phone_masked,
            pickup_address: b.pickup_address || 'Pickup',
            drop_address: b.drop_address || 'Destination',
            pickup_lat: b.pickup_lat,
            pickup_lng: b.pickup_lng,
            drop_lat: b.drop_lat,
            drop_lng: b.drop_lng,
            distance_km: Number(b.distance_km || 4.5),
            estimated_minutes: Number(b.estimated_duration_min || 18),
            estimated_earnings: Number(b.worker_earning || b.estimated_fare || 80),
          });
          setTab('active');
        }
      } catch {
        // ignore
      }
    })();
  }, [bookingId]);

  // WebSocket live incoming booking offers
  const workerId = profile?.id ?? profile?.worker_id ?? auth.user?.id;
  const wsPath = workerId && isOnline ? `/ws/worker/${workerId}` : null;
  useWebSocket<Record<string, any>>({
    path: wsPath,
    enabled: Boolean(wsPath),
    onMessage: (event) => {
      if (!event) return;
      if (event.type === 'booking_offer' || event.event === 'booking_offer' || event.offer) {
        const incoming = normalizeOffer(event.offer ?? event.data ?? event);
        setPopupOffer(incoming);
        setOffers((prev) => [incoming, ...prev.filter((o) => o.booking_id !== incoming.booking_id)]);
        showToast('info', `New ${getServiceMeta(incoming.service_type).shortLabel} offer arrived!`);
      } else if (event.type === 'notification') {
        setNotifications((prev) => [
          {
            id: Date.now(),
            title: String(event.title || 'Update'),
            message: String(event.message || 'New partner update'),
            is_read: false,
          },
          ...prev,
        ]);
      }
    },
  });

  const handleToggleOnline = async () => {
    const next = !isOnline;
    setTogglingOnline(true);
    try {
      await api.toggleWorkerOnline(next);
    } catch {
      // still update local UI for demo responsiveness
    } finally {
      setIsOnline(next);
      setTogglingOnline(false);
      showToast('info', next ? 'You are now ONLINE and receiving offers.' : 'You are now OFFLINE.');
    }
  };

  const handleAcceptOffer = async (offer: IncomingOfferView) => {
    setAcceptingOffer(true);
    try {
      if (!offer.is_demo && offer.booking_id) {
        await api.acceptOffer(offer.booking_id);
      }
      setActiveJob({
        id: offer.booking_id,
        booking_code: offer.booking_code,
        service_type: offer.service_type,
        status: 'accepted',
        customer_name: offer.customer_name,
        pickup_address: offer.pickup_address,
        drop_address: offer.drop_address,
        pickup_lat: offer.pickup_lat,
        pickup_lng: offer.pickup_lng,
        drop_lat: offer.drop_lat,
        drop_lng: offer.drop_lng,
        distance_km: offer.total_distance_km,
        estimated_minutes: offer.expected_minutes,
        estimated_earnings: offer.estimated_earnings,
        otp_hint: offer.is_demo ? 'Use any 4-digit OTP (e.g. 1234)' : undefined,
        is_demo: offer.is_demo,
        items_summary: offer.items_summary,
      });
      setPopupOffer(null);
      setOffers((prev) => prev.filter((o) => o.id !== offer.id));
      setTab('active');
      showToast('success', `Accepted ${getServiceMeta(offer.service_type).shortLabel} job!`);
    } catch (err: any) {
      showToast('error', err?.message || 'Could not accept booking offer.');
    } finally {
      setAcceptingOffer(false);
    }
  };

  const handleRejectOffer = async (offer: IncomingOfferView) => {
    setRejectingOffer(true);
    try {
      if (!offer.is_demo && offer.booking_id) {
        await api.rejectOffer(offer.booking_id);
      }
      setPopupOffer(null);
      setOffers((prev) => prev.filter((o) => o.id !== offer.id));
      showToast('info', 'Booking offer rejected.');
    } catch {
      setPopupOffer(null);
    } finally {
      setRejectingOffer(false);
    }
  };

  const handleExpireOffer = useCallback(async (offer: IncomingOfferView) => {
    setPopupOffer(null);
    setOffers((prev) => prev.filter((o) => o.id !== offer.id));
    if (!offer.is_demo && offer.booking_id) {
      try {
        await api.rejectOffer(offer.booking_id);
      } catch {
        // ignore
      }
    }
    showToast('info', 'Offer expired after 30 seconds.');
  }, [showToast]);

  const handleAdvanceStep = async (
    job: ActiveJobRecord,
    action: 'reached_pickup' | 'picked_up' | 'start_ride' | 'reached_customer' | 'complete_with_otp',
    otp?: string
  ) => {
    setJobBusy(true);
    try {
      if (!job.is_demo) {
        await api.post(`/api/worker/bookings/${job.id}/${action}`, otp ? { otp } : {}, 'worker');
      }
      const nextStatusMap: Record<string, string> = {
        reached_pickup: 'reached_pickup',
        picked_up: 'picked_up',
        start_ride: 'in_progress',
        reached_customer: 'reached_customer',
        complete_with_otp: 'completed',
      };
      const nextStatus = nextStatusMap[action];
      setActiveJob((prev) => (prev ? { ...prev, status: nextStatus } : null));

      if (action === 'complete_with_otp') {
        const earned = Math.round(job.estimated_earnings * (weekend.isActive ? weekend.multiplier : 1));
        setStats((prev) => ({
          ...prev,
          today_earnings: prev.today_earnings + earned,
          weekly_earnings: prev.weekly_earnings + earned,
          total_earnings: prev.total_earnings + earned,
          completed_today: prev.completed_today + 1,
          total_completed: prev.total_completed + 1,
          wallet_balance: prev.wallet_balance + earned,
        }));
        showToast('success', `Job completed! ${formatCurrency(earned)} credited to earnings.`);
      } else {
        showToast('success', `Status updated to ${nextStatus.replace('_', ' ')}.`);
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update job status. Verify OTP if completing.');
    } finally {
      setJobBusy(false);
    }
  };

  const handlePayoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const amt = Number(payoutAmount);
    if (!amt || amt < 100) {
      showToast('error', 'Minimum withdrawal amount is ₹100.');
      return;
    }
    setPayoutSubmitting(true);
    try {
      await api.post(
        '/api/payments/payout',
        {
          amount: amt,
          method: payoutMethod,
          destination: payoutDest,
        },
        'worker'
      );
    } catch {
      // allow sandbox record update
    } finally {
      setPayouts((prev) => [
        {
          id: `PO-${Math.floor(1000 + Math.random() * 9000)}`,
          amount: amt,
          method: payoutMethod.toUpperCase(),
          destination: payoutDest,
          status: 'processing',
          created_at: new Date().toISOString().slice(0, 10),
        },
        ...prev,
      ]);
      setStats((prev) => ({ ...prev, wallet_balance: Math.max(0, prev.wallet_balance - amt) }));
      setPayoutAmount('');
      setPayoutSubmitting(false);
      showToast('success', `Payout request for ${formatCurrency(amt)} submitted!`);
    }
  };

  const handleInsuranceClaim = async (e: FormEvent) => {
    e.preventDefault();
    setClaimSubmitting(true);
    try {
      await api.post(
        '/api/insurance/claims',
        {
          policy_number: insurance.policy_number,
          claim_type: claimType,
          description: claimDesc,
        },
        'worker'
      );
    } catch {
      // sandbox fallback
    } finally {
      setClaimSubmitting(false);
      setClaimOpen(false);
      setClaimDesc('');
      showToast('success', 'Insurance claim submitted for review (demo/pending).');
    }
  };

  const handleLogout = () => {
    auth.logout();
    navigate('/worker/login');
  };

  // Incentive calculations
  const nextSlab = INCENTIVE_SLABS.find((s) => stats.completed_today < s.orders) || INCENTIVE_SLABS[INCENTIVE_SLABS.length - 1];
  const remainingForNext = Math.max(0, nextSlab.orders - stats.completed_today);
  const progressTo20 = Math.min(100, Math.round((stats.completed_today / 20) * 100));
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const displayName = profile?.full_name || auth?.user?.full_name || 'Raghu';
  const verificationStatus = String(profile?.verification_status || 'approved').toLowerCase();
  const isVerifiedPartner =
    verificationStatus === 'approved' ||
    verificationStatus === 'verified' ||
    profile?.is_verified === true;

  const navItems: { id: WorkerTab; label: string; icon: any; path: string }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, path: '/worker' },
    { id: 'jobs', label: 'Available Jobs', icon: ClipboardList, path: '/worker/jobs' },
    { id: 'active', label: 'Active Job', icon: Navigation, path: '/worker/active/current' },
    { id: 'earnings', label: 'Earnings & Incentives', icon: Wallet, path: '/worker/earnings' },
    { id: 'insurance', label: 'Insurance', icon: Shield, path: '/worker/insurance' },
    { id: 'ai', label: 'Partner Helper', icon: Bot, path: '/worker' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white">
      {/* CRITICAL: Large ~50vh Incoming Booking Popup at TOP */}
      <IncomingBookingPopup
        offer={popupOffer}
        onAccept={handleAcceptOffer}
        onReject={handleRejectOffer}
        onExpire={handleExpireOffer}
        accepting={acceptingOffer}
        rejecting={rejectingOffer}
      />

      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-base font-black text-white shadow-md">
              {profile?.profile_photo ? (
                <img
                  src={profile.profile_photo}
                  alt={displayName}
                  className="h-full w-full rounded-2xl object-cover"
                />
              ) : (
                displayName.slice(0, 2).toUpperCase()
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-black leading-tight sm:text-lg">{displayName}</h1>
                <Badge variant={isVerifiedPartner ? 'success' : 'warning'}>
                  {isVerifiedPartner ? 'Verified Partner' : 'Pending KYC'}
                </Badge>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Part-Timers Multi-Service Partner Portal
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Online / Offline Toggle */}
            <button
              type="button"
              onClick={() => void handleToggleOnline()}
              disabled={togglingOnline}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-black uppercase tracking-wider transition ${
                isOnline
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25 hover:bg-emerald-400'
                  : 'bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {isOnline ? 'Online' : 'Offline'}
            </button>

            {/* Demo Offer Trigger for testing */}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                const demo = createDemoOffer();
                setPopupOffer(demo);
                showToast('info', 'Demo incoming offer triggered (30s countdown).');
              }}
              title="Simulate a live incoming booking offer popup"
            >
              <Zap className="h-4 w-4 text-amber-500" />
              <span className="hidden sm:inline">Simulate Demo Offer</span>
              <span className="sm:hidden">Demo</span>
            </Button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                    Notifications
                  </p>
                  {notifications.length === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-500">All caught up!</p>
                  ) : (
                    <div className="max-h-60 space-y-2 overflow-y-auto">
                      {notifications.slice(0, 5).map((n) => (
                        <div key={String(n.id)} className="rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-slate-800">
                          <p className="font-bold">{n.title}</p>
                          <p className="text-slate-500 dark:text-slate-400">{n.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <ThemeToggle />

            {/* Emergency SOS */}
            <button
              type="button"
              onClick={() => setSosOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-xs font-black uppercase tracking-wider text-white shadow-sm hover:bg-rose-500"
            >
              <AlertTriangle className="h-4 w-4" />
              SOS
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              title="Logout"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-1.5 overflow-x-auto px-4 pb-2.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition sm:text-sm ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                {item.label}
                {item.id === 'active' && activeJob && (
                  <span className="h-2 w-2 rounded-full bg-amber-300" />
                )}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        {toast && (
          <Alert variant={toast.type === 'error' ? 'error' : toast.type === 'success' ? 'success' : 'info'}>
            {toast.text}
          </Alert>
        )}

        {/* Weekend Bonus Banner */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
            weekend.isActive
              ? 'border-amber-500/40 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-rose-500/10'
              : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-slate-950">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-black">
                {weekend.isActive ? `ACTIVE: ${weekend.label}` : 'Weekend Bonus Multipliers'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Fri <strong>1.2x</strong> • Sat <strong>1.5x</strong> • Sun <strong>1.5x</strong> on eligible rides &amp; deliveries
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={weekend.dayName === 'Friday' ? 'warning' : 'default'}>Fri 1.2x</Badge>
            <Badge variant={weekend.dayName === 'Saturday' ? 'warning' : 'default'}>Sat 1.5x</Badge>
            <Badge variant={weekend.dayName === 'Sunday' ? 'warning' : 'default'}>Sun 1.5x</Badge>
          </div>
        </div>

        {/* KPI Cards Row */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <StatCard
            title="Today's Earnings"
            value={formatCurrency(stats.today_earnings)}
            icon={<IndianRupee className="h-5 w-5" />}
            trend={weekend.isActive ? `${weekend.multiplier}x Day` : '+12% vs avg'}
            trendUp
            accent="emerald"
          />
          <StatCard
            title="Weekly Earnings"
            value={formatCurrency(stats.weekly_earnings)}
            icon={<TrendingUp className="h-5 w-5" />}
            accent="sky"
          />
          <StatCard
            title="Completed Orders"
            value={String(stats.total_completed)}
            icon={<CheckCircle2 className="h-5 w-5" />}
            accent="emerald"
          />
          <StatCard
            title="Pending Orders"
            value={String(offers.length || stats.pending_orders)}
            icon={<Clock className="h-5 w-5" />}
            accent="amber"
          />
          <StatCard
            title="Incentives Earned"
            value={formatCurrency(stats.incentives_earned)}
            icon={<Sparkles className="h-5 w-5" />}
            accent="violet"
          />
          <StatCard
            title="Customer Rating"
            value={`${stats.rating.toFixed(2)} ★`}
            icon={<Star className="h-5 w-5" />}
            accent="amber"
          />
        </div>

        {/* OVERVIEW TAB */}
        {tab === 'overview' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-8">
              {/* Incentive Progress Bar */}
              <Card className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-extrabold">Today&apos;s Incentive Progress</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {stats.completed_today} completed today •{' '}
                      {remainingForNext > 0
                        ? `${remainingForNext} more order${remainingForNext === 1 ? '' : 's'} for ₹${nextSlab.bonus} bonus`
                        : 'Top Platinum slab unlocked!'}
                    </p>
                  </div>
                  <Badge variant="success">Next: {formatCurrency(nextSlab.bonus)}</Badge>
                </div>

                <div className="mt-4 h-4 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${progressTo20}%` }}
                    transition={{ duration: 0.7 }}
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-400"
                  />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {INCENTIVE_SLABS.map((slab) => {
                    const reached = stats.completed_today >= slab.orders;
                    return (
                      <div
                        key={slab.orders}
                        className={`rounded-xl border p-3 text-center ${
                          reached
                            ? 'border-emerald-500/40 bg-emerald-500/10'
                            : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50'
                        }`}
                      >
                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                          {slab.orders} Orders
                        </p>
                        <p className={`text-lg font-black ${reached ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
                          {formatCurrency(slab.bonus)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </Card>

              {/* Active Job preview or CTA */}
              {activeJob ? (
                <Card className="border-emerald-500/40 bg-emerald-500/5 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <Badge variant="success">Active Job In Progress</Badge>
                      <h3 className="mt-1 text-lg font-bold">
                        {getServiceMeta(activeJob.service_type).shortLabel} • {activeJob.customer_name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {activeJob.pickup_address} → {activeJob.drop_address}
                      </p>
                    </div>
                    <Button onClick={() => setTab('active')}>Open Workflow</Button>
                  </div>
                </Card>
              ) : (
                <Card className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-extrabold">Test the Live Booking Alert</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        When online, incoming ride &amp; delivery offers slide in at the top occupying ~50% of the screen with a 30-second countdown.
                      </p>
                    </div>
                    <Button
                      onClick={() => {
                        setPopupOffer(createDemoOffer());
                      }}
                    >
                      <Zap className="h-4 w-4" />
                      Simulate Demo Offer
                    </Button>
                  </div>
                </Card>
              )}
            </div>

            {/* Quick AI Card */}
            <div className="lg:col-span-4">
              <AIAssistantPanel role="worker" compact />
            </div>
          </div>
        )}

        {/* AVAILABLE JOBS TAB */}
        {tab === 'jobs' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-black">Available Nearby Offers</h2>
                <p className="text-xs text-slate-500">
                  Live polling /api/worker/offers every 10s • WebSocket connected when online
                </p>
              </div>
              <Button variant="secondary" onClick={() => setPopupOffer(createDemoOffer())}>
                <Zap className="h-4 w-4 text-amber-500" />
                Simulate Demo Offer
              </Button>
            </div>

            {offers.length === 0 ? (
              <Card className="p-8 text-center">
                <Briefcase className="mx-auto mb-3 h-10 w-10 text-slate-400" />
                <p className="font-bold">No live offers waiting right now</p>
                <p className="mt-1 text-xs text-slate-500">
                  Keep your status ONLINE to receive offers automatically, or click &ldquo;Simulate Demo Offer&rdquo; to preview the popup workflow.
                </p>
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {offers.map((offer) => (
                  <Card key={String(offer.id)} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <ServiceIcon type={offer.service_type} size="md" />
                        <div>
                          <p className="font-bold">{getServiceMeta(offer.service_type).shortLabel}</p>
                          <p className="text-xs text-slate-500">{offer.customer_name} • ★ {offer.customer_rating}</p>
                        </div>
                      </div>
                      <p className="text-xl font-black text-emerald-600">
                        {formatCurrency(offer.estimated_earnings)}
                      </p>
                    </div>
                    <div className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                      <p className="flex items-center gap-1.5">
                        <Navigation className="h-3.5 w-3.5 text-emerald-500" />
                        {offer.pickup_address}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-rose-500" />
                        {offer.drop_address}
                      </p>
                    </div>
                    <div className="mt-4 flex gap-2">
                      <Button variant="secondary" className="flex-1" onClick={() => setPopupOffer(offer)}>
                        Inspect Offer
                      </Button>
                      <Button className="flex-1" onClick={() => void handleAcceptOffer(offer)}>
                        Accept
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ACTIVE JOB TAB */}
        {tab === 'active' && (
          <ActiveJobWorkflow
            job={activeJob}
            onAdvanceStep={handleAdvanceStep}
            onClearJob={() => {
              setActiveJob(null);
              setTab('overview');
            }}
            busy={jobBusy}
          />
        )}

        {/* EARNINGS & INCENTIVES TAB */}
        {tab === 'earnings' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <Card className="p-5">
                <h2 className="text-lg font-extrabold">Earnings Breakdown</h2>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/70">
                    <p className="text-xs text-slate-500">Daily</p>
                    <p className="text-2xl font-black text-emerald-600">{formatCurrency(stats.today_earnings)}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/70">
                    <p className="text-xs text-slate-500">Weekly</p>
                    <p className="text-2xl font-black">{formatCurrency(stats.weekly_earnings)}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/70">
                    <p className="text-xs text-slate-500">Lifetime Total</p>
                    <p className="text-2xl font-black">{formatCurrency(stats.total_earnings)}</p>
                  </div>
                </div>
              </Card>

              <Card className="p-5">
                <h2 className="mb-3 text-lg font-extrabold">Payout History</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs uppercase text-slate-400 dark:border-slate-800">
                        <th className="py-2">ID</th>
                        <th className="py-2">Date</th>
                        <th className="py-2">Destination</th>
                        <th className="py-2">Amount</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {payouts.map((p) => (
                        <tr key={String(p.id)}>
                          <td className="py-2.5 font-mono text-xs">{p.id}</td>
                          <td className="py-2.5 text-xs">{p.created_at}</td>
                          <td className="py-2.5 text-xs">
                            {p.method} • {p.destination}
                          </td>
                          <td className="py-2.5 font-bold">{formatCurrency(p.amount)}</td>
                          <td className="py-2.5">
                            <Badge variant={p.status === 'completed' ? 'success' : 'warning'}>
                              {p.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>

            <div className="lg:col-span-5">
              <Card className="p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-extrabold">Withdraw Earnings</h2>
                    <p className="text-xs text-slate-500">Available Balance</p>
                  </div>
                  <p className="text-2xl font-black text-emerald-600">
                    {formatCurrency(stats.wallet_balance)}
                  </p>
                </div>

                <form onSubmit={handlePayoutSubmit} className="space-y-4">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPayoutMethod('upi')}
                      className={`rounded-xl border py-2 text-xs font-bold ${
                        payoutMethod === 'upi'
                          ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Instant UPI
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayoutMethod('bank')}
                      className={`rounded-xl border py-2 text-xs font-bold ${
                        payoutMethod === 'bank'
                          ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Bank Transfer
                    </button>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-slate-500">
                      Amount (₹)
                    </label>
                    <Input
                      type="number"
                      min={100}
                      max={stats.wallet_balance}
                      required
                      value={payoutAmount}
                      onChange={(e) => setPayoutAmount(e.target.value)}
                      placeholder="e.g. 1000"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-slate-500">
                      {payoutMethod === 'upi' ? 'UPI ID' : 'Bank Account (Masked)'}
                    </label>
                    <Input
                      required
                      value={payoutDest}
                      onChange={(e) => setPayoutDest(e.target.value)}
                      placeholder={payoutMethod === 'upi' ? 'raghu@upi' : 'HDFC •••• 4821'}
                    />
                  </div>
                  <Button type="submit" disabled={payoutSubmitting} className="w-full py-3 font-bold">
                    {payoutSubmitting ? 'Submitting...' : 'Request Payout'}
                  </Button>
                </form>
              </Card>
            </div>
          </div>
        )}

        {/* INSURANCE TAB */}
        {tab === 'insurance' && (
          <div className="space-y-5">
            <Alert variant="warning">
              <strong>Policy Status Note:</strong> Coverage figures below are clearly marked as{' '}
              <strong>Demo / Pending Verification</strong> until your policy is officially issued by an authorized insurer.
            </Alert>

            <Card className="p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-600">
                    <Shield className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-black">{insurance.provider}</h2>
                      <Badge variant={insurance.status === 'active' ? 'success' : 'warning'}>
                        {insurance.status === 'active' ? 'Active' : 'Demo / Pending Issuance'}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500">
                      Policy #{insurance.policy_number} • Valid {insurance.valid_from} to {insurance.valid_to}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={() => setClaimOpen(true)}>
                    Initiate Claim
                  </Button>
                  <Button
                    className="bg-rose-600 hover:bg-rose-500 text-white"
                    onClick={() => setSosOpen(true)}
                  >
                    <AlertTriangle className="h-4 w-4" />
                    Emergency SOS
                  </Button>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Personal Accident Cover', value: insurance.personal_accident },
                  { label: 'Disability Coverage', value: insurance.disability },
                  { label: 'Medical / Hospitalization', value: insurance.medical },
                  { label: 'Accidental Death Cover', value: insurance.death_coverage },
                ].map((c) => (
                  <div key={c.label} className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{c.label}</p>
                    <p className="mt-1 text-2xl font-black text-sky-600 dark:text-sky-400">
                      {formatCurrency(c.value)}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {/* AI ASSISTANT TAB */}
        {tab === 'ai' && (
          <div className="mx-auto max-w-4xl">
            <AIAssistantPanel role="worker" />
          </div>
        )}
      </main>

      {/* Claim Modal */}
      <Modal open={claimOpen} onClose={() => setClaimOpen(false)} title="Initiate Insurance Claim">
        <form onSubmit={handleInsuranceClaim} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Claim Category</label>
            <select
              value={claimType}
              onChange={(e) => setClaimType(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="medical">Medical / Hospitalization</option>
              <option value="accident">Personal Accident</option>
              <option value="disability">Disability Support</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Incident Description</label>
            <textarea
              required
              rows={4}
              value={claimDesc}
              onChange={(e) => setClaimDesc(e.target.value)}
              placeholder="Describe the incident date, time, location, and medical details..."
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setClaimOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={claimSubmitting}>
              {claimSubmitting ? 'Submitting...' : 'Submit Claim'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Emergency SOS Modal */}
      <EmergencySOSModal
        open={sosOpen}
        onClose={() => setSosOpen(false)}
        bookingId={activeJob?.id}
        role="worker"
      />
    </div>
  );
}
