import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Bot,
  Users,
  Briefcase,
  MapPin,
  Wrench,
  Store,
  Gift,
  ShieldAlert,
  CreditCard,
  MessageSquareWarning,
  Cpu,
  BarChart3,
  Menu,
  X,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Search,
  CheckCircle2,
  XCircle,
  Ban,
  Eye,
  Save,
  TrendingUp,
  Activity,
  FileCheck2,
  DollarSign,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { useAuth } from '../../lib/auth';
import { api } from '../../lib/api';
import { useWebSocket } from '../../lib/ws';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  StatCard,
  Toast,
} from '../../components/UI';
import { ThemeToggle } from '../../components/ThemeToggle';
import { PartTimersLogo } from '../../components/PartTimersLogo';
import { LiveMap, type LiveMapMarker } from '../../components/LiveMap';
import { AIAssistantPanel } from '../../components/AIAssistantPanel';
import { ServiceIcon } from '../../components/ServiceIcon';
import type { Booking, ServiceType } from '../../types';
import {
  ADMIN_AI_QUICK_PROMPTS,
  BOOKING_STATUS_OPTIONS,
  DEMO_REVENUE_TREND,
  PIE_COLORS,
  SERVICE_TYPE_OPTIONS,
  type AdminCustomerRow,
  type AdminDashboardPayload,
  type AdminSection,
  type AdminServiceRow,
  type AdminWorkerRow,
  formatDateTime,
  formatINR,
  statusBadgeVariant,
} from './adminData';
import {
  AdminAISettingsPanel,
  AdminCatalogPanel,
  AdminComplaintsPanel,
  AdminIncentivesPanel,
  AdminInsurancePanel,
  AdminPaymentsPanel,
  AdminReportsSettingsPanel,
} from './AdminSecondaryPanels';

interface NavGroup {
  label: string;
  items: Array<{ id: AdminSection; label: string; icon: React.ReactNode; badge?: number }>;
}

export function AdminDashboard() {
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth('admin');

  const [activeSection, setActiveSection] = useState<AdminSection>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'info' | 'success' | 'warning' | 'error' } | null>(null);

  const showToast = useCallback(
    (msg: string, type: 'info' | 'success' | 'warning' | 'error' = 'info') => {
      setToast({ msg, type });
    },
    []
  );

  // Shared loaded states
  const [dashboard, setDashboard] = useState<AdminDashboardPayload | null>(null);
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [workers, setWorkers] = useState<AdminWorkerRow[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [services, setServices] = useState<AdminServiceRow[]>([]);
  const [loadingMain, setLoadingMain] = useState(false);

  // Filters & modals
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<AdminCustomerRow | null>(null);

  const [workerFilter, setWorkerFilter] = useState<'all' | 'pending' | 'approved' | 'rejected' | 'suspended'>('all');
  const [workerSearch, setWorkerSearch] = useState('');
  const [selectedWorker, setSelectedWorker] = useState<AdminWorkerRow | null>(null);

  const [bookingStatusFilter, setBookingStatusFilter] = useState('all');
  const [bookingServiceFilter, setBookingServiceFilter] = useState('all');
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);

  const [aiPromptSeed, setAiPromptSeed] = useState<string | undefined>(undefined);
  const [savingServiceId, setSavingServiceId] = useState<number | null>(null);

  // WebSocket live updates
  const { connected: wsConnected } = useWebSocket({
    path: '/ws/admin/live',
    enabled: isAuthenticated && user?.role === 'admin',
    onMessage: (payload) => {
      const type = String((payload as { type?: string })?.type || '');
      if (type.includes('sos') || type.includes('accident')) {
        showToast('New Emergency SOS / Accident Report received!', 'error');
      } else if (type.includes('booking')) {
        void loadCoreData();
      }
    },
  });

  const loadCoreData = useCallback(async () => {
    setLoadingMain(true);
    try {
      const [dash, custs, wrks, bkgs, svcs] = await Promise.all([
        api.get<AdminDashboardPayload>('/api/admin/dashboard', 'admin').catch(() => null),
        api.get<AdminCustomerRow[]>('/api/admin/customers', 'admin').catch(() => []),
        api.get<AdminWorkerRow[]>('/api/admin/workers', 'admin').catch(() => []),
        api.get<Booking[]>('/api/admin/bookings', 'admin').catch(() => []),
        api.get<AdminServiceRow[]>('/api/admin/services', 'admin').catch(() => []),
      ]);
      if (dash) setDashboard(dash);
      setCustomers(Array.isArray(custs) ? custs : []);
      setWorkers(Array.isArray(wrks) ? wrks : []);
      setBookings(Array.isArray(bkgs) ? bkgs : []);
      setServices(Array.isArray(svcs) ? svcs : []);
    } finally {
      setLoadingMain(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'admin') {
      void loadCoreData();
    }
  }, [isAuthenticated, user?.role, loadCoreData]);

  // All hooks must run before conditional redirect
  const pendingWorkersCount = useMemo(
    () => workers.filter((w) => w.verification_status === 'pending').length,
    [workers]
  );

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.full_name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const filteredWorkers = useMemo(() => {
    return workers.filter((w) => {
      if (workerFilter !== 'all' && w.verification_status !== workerFilter) return false;
      const q = workerSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        w.full_name.toLowerCase().includes(q) ||
        w.email.toLowerCase().includes(q) ||
        (w.phone || '').toLowerCase().includes(q) ||
        (w.city || '').toLowerCase().includes(q)
      );
    });
  }, [workers, workerFilter, workerSearch]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (bookingStatusFilter !== 'all' && b.status !== bookingStatusFilter) return false;
      if (bookingServiceFilter !== 'all' && b.service_type !== bookingServiceFilter) return false;
      return true;
    });
  }, [bookings, bookingStatusFilter, bookingServiceFilter]);

  const liveMapMarkers: LiveMapMarker[] = useMemo(() => {
    const active = bookings.filter(
      (b) => !['completed', 'cancelled'].includes(b.status)
    );
    const list: LiveMapMarker[] = [];
    active.slice(0, 12).forEach((b) => {
      if (b.pickup_lat && b.pickup_lng) {
        list.push({
          id: `b-${b.id}`,
          lat: b.pickup_lat,
          lng: b.pickup_lng,
          label: `${b.booking_code || `#${b.id}`} (${b.service_type})`,
          type: 'vehicle',
          serviceType: (b.service_type || 'bike') as ServiceType,
        });
      }
    });
    workers
      .filter((w) => w.is_online && w.current_lat && w.current_lng)
      .slice(0, 10)
      .forEach((w) => {
        list.push({
          id: `w-${w.id}`,
          lat: w.current_lat!,
          lng: w.current_lng!,
          label: `${w.full_name} (Online)`,
          type: 'pickup',
        });
      });
    return list;
  }, [bookings, workers]);

  const servicePieData = useMemo(() => {
    const rows = dashboard?.service_breakdown || [];
    if (rows.length > 0) {
      return rows.map((r) => ({ name: r.service.toUpperCase(), value: r.count }));
    }
    return [
      { name: 'BIKE', value: 38 },
      { name: 'FOOD', value: 26 },
      { name: 'GROCERY', value: 18 },
      { name: 'CAR', value: 10 },
      { name: 'PARCEL', value: 8 },
    ];
  }, [dashboard]);

  if (!isAuthenticated || user?.role !== 'admin') {
    return <Navigate to="/login" replace />;
  }

  const kpis = dashboard?.kpis;

  const navGroups: NavGroup[] = [
    {
      label: 'Command Center',
      items: [
        { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'assistant', label: 'Ops Assistant', icon: <Bot className="w-4 h-4" /> },
      ],
    },
    {
      label: 'Operations',
      items: [
        { id: 'customers', label: 'Customers', icon: <Users className="w-4 h-4" /> },
        {
          id: 'workers',
          label: 'Workers & KYC',
          icon: <Briefcase className="w-4 h-4" />,
          badge: kpis?.pending_workers || pendingWorkersCount || undefined,
        },
        {
          id: 'bookings',
          label: 'Live Bookings',
          icon: <MapPin className="w-4 h-4" />,
          badge: kpis?.active_bookings || undefined,
        },
      ],
    },
    {
      label: 'Catalog & Pricing',
      items: [
        { id: 'services', label: 'Services & Pricing', icon: <Wrench className="w-4 h-4" /> },
        { id: 'catalog', label: 'Restaurants & Products', icon: <Store className="w-4 h-4" /> },
        { id: 'incentives', label: 'Incentives & Bonus', icon: <Gift className="w-4 h-4" /> },
      ],
    },
    {
      label: 'Safety & Finance',
      items: [
        {
          id: 'insurance',
          label: 'Insurance & SOS',
          icon: <ShieldAlert className="w-4 h-4" />,
          badge: kpis?.open_accidents || undefined,
        },
        { id: 'payments', label: 'Payments & Refunds', icon: <CreditCard className="w-4 h-4" /> },
        {
          id: 'complaints',
          label: 'Complaints & Reviews',
          icon: <MessageSquareWarning className="w-4 h-4" />,
          badge: kpis?.open_complaints || undefined,
        },
      ],
    },
    {
      label: 'Services & Platform',
      items: [
        { id: 'ai_settings', label: 'Providers & Usage', icon: <Cpu className="w-4 h-4" /> },
        { id: 'reports', label: 'Reports & Settings', icon: <BarChart3 className="w-4 h-4" /> },
      ],
    },
  ];

  const handleToggleCustomer = async (cust: AdminCustomerRow) => {
    try {
      const res = await api.post<{ user_id: number; is_active: boolean }>(
        `/api/admin/customers/${cust.user_id}/toggle-active`,
        {},
        'admin'
      );
      setCustomers((prev) =>
        prev.map((c) => (c.user_id === cust.user_id ? { ...c, is_active: res.is_active } : c))
      );
      showToast(
        `${cust.full_name} is now ${res.is_active ? 'Active' : 'Suspended'}.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update customer', 'error');
    }
  };

  const handleVerifyWorker = async (
    workerId: number,
    action: 'approve' | 'reject' | 'suspend'
  ) => {
    try {
      await api.post(
        `/api/admin/workers/${workerId}/verify`,
        { action, note: `Worker ${action}d via Admin Command Center.` },
        'admin'
      );
      showToast(`Worker #${workerId} ${action}d.`, 'success');
      setSelectedWorker(null);
      await loadCoreData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to verify worker', 'error');
    }
  };

  const handleReviewDocument = async (docId: number, status: 'approved' | 'rejected') => {
    try {
      await api.post(
        `/api/admin/documents/${docId}/review`,
        { status, note: `Document ${status} by admin.` },
        'admin'
      );
      showToast(`Document #${docId} marked ${status}.`, 'success');
      await loadCoreData();
      if (selectedWorker) {
        const refreshed = workers.find((w) => w.id === selectedWorker.id);
        if (refreshed) {
          setSelectedWorker({
            ...refreshed,
            documents: refreshed.documents.map((d) =>
              d.id === docId ? { ...d, status } : d
            ),
          });
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to review document', 'error');
    }
  };

  const updateServiceLocal = (
    id: number,
    field: keyof AdminServiceRow,
    value: number | boolean
  ) => {
    setServices((prev) => prev.map((s) => (s.id === id ? { ...s, [field]: value } : s)));
  };

  const handleSaveService = async (svc: AdminServiceRow) => {
    setSavingServiceId(svc.id);
    try {
      await api.put(
        `/api/admin/services/${svc.id}`,
        {
          base_fare: Number(svc.base_fare),
          per_km_rate: Number(svc.per_km_rate),
          per_min_rate: Number(svc.per_min_rate),
          min_fare: Number(svc.min_fare),
          commission_percent: Number(svc.commission_percent),
          is_active: svc.is_active,
        },
        'admin'
      );
      showToast(`Saved pricing for ${svc.name}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update service', 'error');
    } finally {
      setSavingServiceId(null);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const sectionTitle =
    navGroups.flatMap((g) => g.items).find((i) => i.id === activeSection)?.label || 'Overview';

  const SidebarContent = (
    <div className="flex flex-col h-full bg-slate-950 text-slate-200 border-r border-slate-800/90">
      <div className="flex items-center justify-between px-5 py-5 border-b border-slate-800/80">
        <PartTimersLogo size="sm" variant="light" subtitle="Admin Portal" />
        <button
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5 scrollbar-thin">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">
              {group.label}
            </p>
            {group.items.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveSection(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    active
                      ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-400/20'
                      : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full ${
                        active
                          ? 'bg-slate-950 text-amber-400'
                          : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-slate-800/80 space-y-3">
        <div className="px-2">
          <p className="text-xs font-bold text-white truncate">{user?.full_name || 'Admin'}</p>
          <p className="text-[11px] text-slate-400 truncate">{user?.email}</p>
        </div>
        <Button variant="outline" size="sm" fullWidth onClick={handleLogout} className="border-slate-700 text-slate-300 hover:bg-slate-900">
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 w-64 h-full">{SidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="truncate">
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight truncate">
                {sectionTitle}
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block">
                Part-Timers Operations • Hyderabad Region
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                wsConnected
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
              }`}
            >
              <Activity className="w-3 h-3" />
              {wsConnected ? 'Live Telemetry' : 'Polling Mode'}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadCoreData()}
              loading={loadingMain}
              title="Refresh data"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </Button>
            <ThemeToggle />
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto space-y-6">
          {/* ---------------- OVERVIEW ---------------- */}
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StatCard
                  title="Total Customers"
                  value={kpis?.total_customers ?? customers.length}
                  subtitle="Registered riders & buyers"
                  icon={<Users className="w-5 h-5" />}
                  accent="sky"
                />
                <StatCard
                  title="Workers (Online / Verified)"
                  value={`${kpis?.online_workers ?? 0} / ${kpis?.verified_workers ?? 0}`}
                  subtitle={`${kpis?.pending_workers ?? pendingWorkersCount} pending KYC`}
                  icon={<Briefcase className="w-5 h-5" />}
                  accent="amber"
                />
                <StatCard
                  title="Bookings (Active / Total)"
                  value={`${kpis?.active_bookings ?? 0} / ${kpis?.total_bookings ?? bookings.length}`}
                  subtitle={`${kpis?.completed_bookings ?? 0} completed • ${kpis?.cancelled_bookings ?? 0} cancelled`}
                  icon={<TrendingUp className="w-5 h-5" />}
                  accent="violet"
                />
                <StatCard
                  title="Total Revenue"
                  value={formatINR(kpis?.total_revenue ?? 0)}
                  subtitle={`Payouts: ${formatINR(kpis?.total_payouts ?? 0)}`}
                  icon={<DollarSign className="w-5 h-5" />}
                  accent="emerald"
                />
              </div>

              <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StatCard
                  title="Platform Commission"
                  value={formatINR(kpis?.platform_commission ?? 0)}
                  icon={<BarChart3 className="w-5 h-5" />}
                  accent="slate"
                />
                <StatCard
                  title="Insurance Policies / Claims"
                  value={`${kpis?.total_policies ?? 0} / ${kpis?.pending_claims ?? 0}`}
                  subtitle="Pending claims queue"
                  icon={<ShieldCheck className="w-5 h-5" />}
                  accent="emerald"
                />
                <StatCard
                  title="Open SOS Accidents"
                  value={kpis?.open_accidents ?? 0}
                  subtitle="Requires safety review"
                  icon={<ShieldAlert className="w-5 h-5" />}
                  accent="rose"
                />
                <StatCard
                  title="Open Complaints"
                  value={kpis?.open_complaints ?? 0}
                  subtitle="Customer & worker tickets"
                  icon={<MessageSquareWarning className="w-5 h-5" />}
                  accent="amber"
                />
              </div>

              {/* Charts */}
              <div className="grid lg:grid-cols-12 gap-5">
                <Card className="lg:col-span-8 flex flex-col">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-white">
                        Revenue & Booking Trend
                      </h3>
                      <p className="text-xs text-slate-500">
                        7-day operational trend (demo series shown when historical table is sparse)
                      </p>
                    </div>
                    <Badge variant="primary">INR</Badge>
                  </div>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={DEMO_REVENUE_TREND}>
                        <defs>
                          <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                        <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0f172a',
                            borderColor: '#334155',
                            borderRadius: '12px',
                            color: '#f8fafc',
                            fontSize: '12px',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          stroke="#f59e0b"
                          strokeWidth={2.5}
                          fill="url(#revGrad)"
                          name="Revenue (₹)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </Card>

                <Card className="lg:col-span-4 flex flex-col">
                  <h3 className="font-bold text-slate-900 dark:text-white mb-1">
                    Service Breakdown
                  </h3>
                  <p className="text-xs text-slate-500 mb-3">
                    Bookings distribution across Part-Timers verticals
                  </p>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={servicePieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="45%"
                          innerRadius={52}
                          outerRadius={82}
                          paddingAngle={3}
                        >
                          {servicePieData.map((_, idx) => (
                            <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0f172a',
                            borderColor: '#334155',
                            borderRadius: '12px',
                            color: '#f8fafc',
                            fontSize: '12px',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              </div>
            </div>
          )}

          {/* ---------------- ADMIN AI ASSISTANT ---------------- */}
          {activeSection === 'assistant' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {ADMIN_AI_QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setAiPromptSeed(prompt)}
                    className="px-3 py-1.5 rounded-full text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-amber-400 hover:text-amber-500 transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
              <div className="h-[620px]">
                <AIAssistantPanel role="admin" initialPrompt={aiPromptSeed} className="h-full" />
              </div>
            </div>
          )}

          {/* ---------------- CUSTOMERS ---------------- */}
          {activeSection === 'customers' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Input
                  placeholder="Search customers by name, email, phone..."
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  icon={<Search className="w-4 h-4" />}
                  className="w-72"
                />
                <Badge variant="info">{filteredCustomers.length} customers</Badge>
              </div>

              <Card padding="none" className="overflow-hidden">
                {filteredCustomers.length === 0 ? (
                  <EmptyState title="No customers found" />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">Phone</th>
                          <th className="px-4 py-3">City</th>
                          <th className="px-4 py-3">Wallet</th>
                          <th className="px-4 py-3">Bookings</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredCustomers.map((c) => (
                          <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            <td className="px-4 py-3">
                              <p className="font-semibold">{c.full_name}</p>
                              <p className="text-xs text-slate-500">{c.email}</p>
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                              {c.phone || '—'}
                            </td>
                            <td className="px-4 py-3">{c.default_city || 'Hyderabad'}</td>
                            <td className="px-4 py-3 font-semibold">
                              {formatINR(c.wallet_balance)}
                            </td>
                            <td className="px-4 py-3">{c.total_bookings}</td>
                            <td className="px-4 py-3">
                              <Badge variant={c.is_active ? 'success' : 'danger'}>
                                {c.is_active ? 'Active' : 'Suspended'}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setSelectedCustomer(c)}
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant={c.is_active ? 'danger' : 'success'}
                                onClick={() => void handleToggleCustomer(c)}
                              >
                                {c.is_active ? 'Suspend' : 'Activate'}
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* ---------------- WORKERS & KYC ---------------- */}
          {activeSection === 'workers' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
                  {(['all', 'pending', 'approved', 'rejected', 'suspended'] as const).map((st) => (
                    <button
                      key={st}
                      onClick={() => setWorkerFilter(st)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                        workerFilter === st
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {st}
                      {st === 'pending' && pendingWorkersCount > 0 ? ` (${pendingWorkersCount})` : ''}
                    </button>
                  ))}
                </div>
                <Input
                  placeholder="Search partners..."
                  value={workerSearch}
                  onChange={(e) => setWorkerSearch(e.target.value)}
                  icon={<Search className="w-4 h-4" />}
                  className="w-60"
                />
              </div>

              <Card padding="none" className="overflow-hidden">
                {filteredWorkers.length === 0 ? (
                  <EmptyState title="No partners match this filter" />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Partner</th>
                          <th className="px-4 py-3">Categories</th>
                          <th className="px-4 py-3">KYC / Masked IDs</th>
                          <th className="px-4 py-3">Online</th>
                          <th className="px-4 py-3">Trips / Earnings</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredWorkers.map((w) => (
                          <tr key={w.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            <td className="px-4 py-3">
                              <p className="font-semibold">{w.full_name}</p>
                              <p className="text-xs text-slate-500">
                                {w.email} • {w.city || 'Hyderabad'}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1">
                                {(w.service_categories || []).slice(0, 3).map((cat) => (
                                  <Badge key={cat} variant="default">
                                    {cat}
                                  </Badge>
                                ))}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs font-mono text-slate-500">
                              <p>Aadhaar: ****{w.aadhaar_last4 || 'XXXX'}</p>
                              <p>Bank: {w.bank_account_masked || '****'}</p>
                              <p className="font-sans text-amber-500 font-semibold">
                                {w.documents.length} doc(s) uploaded
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <Badge variant={w.is_online ? 'success' : 'default'}>
                                {w.is_online ? 'Online' : 'Offline'}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 text-xs">
                              <p className="font-semibold">{w.total_trips} trips</p>
                              <p className="text-emerald-500 font-semibold">
                                {formatINR(w.total_earnings)}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <Badge variant={statusBadgeVariant(w.verification_status)}>
                                {w.verification_status}
                              </Badge>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setSelectedWorker(w)}
                                >
                                  <FileCheck2 className="w-3.5 h-3.5" />
                                  Review
                                </Button>
                                {w.verification_status === 'pending' && (
                                  <Button
                                    size="sm"
                                    variant="success"
                                    onClick={() => void handleVerifyWorker(w.id, 'approve')}
                                  >
                                    Approve
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* ---------------- BOOKINGS & LIVE MAP ---------------- */}
          {activeSection === 'bookings' && (
            <div className="space-y-5">
              <LiveMap
                title="Live Bookings & Online Fleet Monitor (Hyderabad)"
                markers={liveMapMarkers}
                height="340px"
                animateVehicle
              />

              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={bookingStatusFilter}
                  onChange={(e) => setBookingStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold capitalize"
                >
                  {BOOKING_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      Status: {st}
                    </option>
                  ))}
                </select>
                <select
                  value={bookingServiceFilter}
                  onChange={(e) => setBookingServiceFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold capitalize"
                >
                  {SERVICE_TYPE_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      Service: {st}
                    </option>
                  ))}
                </select>
                <Badge variant="info">{filteredBookings.length} bookings</Badge>
              </div>

              <Card padding="none" className="overflow-hidden">
                {filteredBookings.length === 0 ? (
                  <EmptyState title="No bookings match current filters" />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Booking</th>
                          <th className="px-4 py-3">Service</th>
                          <th className="px-4 py-3">Pickup → Drop</th>
                          <th className="px-4 py-3">Fare</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Created</th>
                          <th className="px-4 py-3">View</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredBookings.map((b) => (
                          <tr key={b.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            <td className="px-4 py-3 font-mono text-xs font-bold">
                              {b.booking_code || `#${b.id}`}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <ServiceIcon type={b.service_type} size="sm" />
                                <span className="capitalize text-xs font-semibold">
                                  {b.service_type}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs max-w-xs truncate">
                              {b.pickup_address} → {b.drop_address}
                            </td>
                            <td className="px-4 py-3 font-bold">
                              {formatINR(b.final_fare ?? b.estimated_fare)}
                            </td>
                            <td className="px-4 py-3">
                              <Badge variant={statusBadgeVariant(b.status)}>{b.status}</Badge>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-500">
                              {formatDateTime(b.created_at)}
                            </td>
                            <td className="px-4 py-3">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setSelectedBooking(b)}
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* ---------------- SERVICES & PRICING ---------------- */}
          {activeSection === 'services' && (
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
              {services.length === 0 ? (
                <Card className="md:col-span-2 xl:col-span-3">
                  <EmptyState title="No services configured" />
                </Card>
              ) : (
                services.map((svc) => (
                  <Card key={svc.id} className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <ServiceIcon type={svc.code} size="md" />
                        <div>
                          <h4 className="font-bold text-slate-900 dark:text-white">{svc.name}</h4>
                          <p className="text-xs font-mono text-slate-500">{svc.code}</p>
                        </div>
                      </div>
                      <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={svc.is_active}
                          onChange={(e) =>
                            updateServiceLocal(svc.id, 'is_active', e.target.checked)
                          }
                        />
                        Active
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <Input
                        label="Base Fare (₹)"
                        type="number"
                        value={svc.base_fare}
                        onChange={(e) =>
                          updateServiceLocal(svc.id, 'base_fare', Number(e.target.value))
                        }
                      />
                      <Input
                        label="Per KM (₹)"
                        type="number"
                        value={svc.per_km_rate}
                        onChange={(e) =>
                          updateServiceLocal(svc.id, 'per_km_rate', Number(e.target.value))
                        }
                      />
                      <Input
                        label="Min Fare (₹)"
                        type="number"
                        value={svc.min_fare}
                        onChange={(e) =>
                          updateServiceLocal(svc.id, 'min_fare', Number(e.target.value))
                        }
                      />
                      <Input
                        label="Commission (%)"
                        type="number"
                        value={svc.commission_percent}
                        onChange={(e) =>
                          updateServiceLocal(svc.id, 'commission_percent', Number(e.target.value))
                        }
                      />
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      fullWidth
                      loading={savingServiceId === svc.id}
                      onClick={() => void handleSaveService(svc)}
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save Pricing
                    </Button>
                  </Card>
                ))
              )}
            </div>
          )}

          {/* ---------------- SECONDARY MODULES ---------------- */}
          {activeSection === 'catalog' && <AdminCatalogPanel showToast={showToast} />}
          {activeSection === 'incentives' && <AdminIncentivesPanel showToast={showToast} />}
          {activeSection === 'insurance' && <AdminInsurancePanel showToast={showToast} />}
          {activeSection === 'payments' && <AdminPaymentsPanel showToast={showToast} />}
          {activeSection === 'complaints' && <AdminComplaintsPanel showToast={showToast} />}
          {activeSection === 'ai_settings' && <AdminAISettingsPanel showToast={showToast} />}
          {activeSection === 'reports' && (
            <AdminReportsSettingsPanel dashboard={dashboard} showToast={showToast} />
          )}
        </main>
      </div>

      {/* Customer Detail Modal */}
      <Modal
        open={Boolean(selectedCustomer)}
        onClose={() => setSelectedCustomer(null)}
        title={selectedCustomer?.full_name || 'Customer Details'}
        subtitle={selectedCustomer?.email}
      >
        {selectedCustomer && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-xs text-slate-500">Wallet Balance</p>
                <p className="font-bold">{formatINR(selectedCustomer.wallet_balance)}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-xs text-slate-500">Total Bookings</p>
                <p className="font-bold">{selectedCustomer.total_bookings}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-xs text-slate-500">Phone</p>
                <p className="font-bold">{selectedCustomer.phone || '—'}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-xs text-slate-500">Rating</p>
                <p className="font-bold">{selectedCustomer.rating?.toFixed(1) || '5.0'} ★</p>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Worker KYC Review Modal */}
      <Modal
        open={Boolean(selectedWorker)}
        onClose={() => setSelectedWorker(null)}
        title={`KYC Review: ${selectedWorker?.full_name || ''}`}
        subtitle="Raw Aadhaar and bank secrets are masked for data protection."
        size="lg"
      >
        {selectedWorker && (
          <div className="space-y-5">
            <div className="grid sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-slate-500">Aadhaar (Masked)</p>
                <p className="font-mono font-bold mt-0.5">
                  XXXX-XXXX-{selectedWorker.aadhaar_last4 || 'XXXX'}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-slate-500">Bank Account (Masked)</p>
                <p className="font-mono font-bold mt-0.5">
                  {selectedWorker.bank_account_masked || 'Not provided'}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-slate-500">Current Status</p>
                <Badge variant={statusBadgeVariant(selectedWorker.verification_status)} className="mt-0.5">
                  {selectedWorker.verification_status}
                </Badge>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-sm">Submitted Documents ({selectedWorker.documents.length})</h4>
              {selectedWorker.documents.length === 0 ? (
                <p className="text-xs text-slate-500">No documents uploaded yet.</p>
              ) : (
                selectedWorker.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                  >
                    <div>
                      <p className="font-semibold text-xs uppercase">{doc.doc_type}</p>
                      <p className="text-xs font-mono text-slate-500">
                        {doc.doc_number_masked || doc.file_name || 'Masked'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={statusBadgeVariant(doc.status)}>{doc.status}</Badge>
                      <Button
                        size="sm"
                        variant="success"
                        onClick={() => void handleReviewDocument(doc.id, 'approved')}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => void handleReviewDocument(doc.id, 'rejected')}
                      >
                        <XCircle className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <Button
                variant="outline"
                onClick={() => void handleVerifyWorker(selectedWorker.id, 'suspend')}
              >
                <Ban className="w-4 h-4" />
                Suspend Partner
              </Button>
              <Button
                variant="danger"
                onClick={() => void handleVerifyWorker(selectedWorker.id, 'reject')}
              >
                <XCircle className="w-4 h-4" />
                Reject
              </Button>
              <Button
                variant="success"
                onClick={() => void handleVerifyWorker(selectedWorker.id, 'approve')}
              >
                <CheckCircle2 className="w-4 h-4" />
                Approve Partner
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Booking Detail Modal */}
      <Modal
        open={Boolean(selectedBooking)}
        onClose={() => setSelectedBooking(null)}
        title={`Booking ${selectedBooking?.booking_code || ''}`}
        subtitle={`Service: ${selectedBooking?.service_type || ''}`}
      >
        {selectedBooking && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2">
              <Badge variant={statusBadgeVariant(selectedBooking.status)}>
                {selectedBooking.status}
              </Badge>
              <Badge variant="default">{selectedBooking.payment_method}</Badge>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1 text-xs">
              <p>
                <strong>Pickup:</strong> {selectedBooking.pickup_address}
              </p>
              <p>
                <strong>Drop:</strong> {selectedBooking.drop_address}
              </p>
              <p>
                <strong>Distance:</strong> {selectedBooking.distance_km} km
              </p>
              <p>
                <strong>Fare:</strong> {formatINR(selectedBooking.final_fare ?? selectedBooking.estimated_fare)}
              </p>
            </div>
          </div>
        )}
      </Modal>

      <Toast
        message={toast?.msg || null}
        type={toast?.type || 'info'}
        onClose={() => setToast(null)}
      />
    </div>
  );
}
