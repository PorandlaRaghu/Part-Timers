export type AdminSection =
  | 'overview'
  | 'assistant'
  | 'customers'
  | 'workers'
  | 'bookings'
  | 'services'
  | 'catalog'
  | 'incentives'
  | 'insurance'
  | 'payments'
  | 'complaints'
  | 'ai_settings'
  | 'reports';

export interface AdminDashboardPayload {
  kpis: {
    total_customers: number;
    total_workers: number;
    verified_workers: number;
    pending_workers: number;
    online_workers: number;
    total_bookings: number;
    active_bookings: number;
    completed_bookings: number;
    cancelled_bookings: number;
    total_revenue: number;
    total_payouts: number;
    platform_commission: number;
    open_complaints: number;
    open_accidents: number;
    pending_claims: number;
    total_policies: number;
  };
  service_breakdown: Array<{ service: string; count: number }>;
}

export interface AdminCustomerRow {
  id: number;
  user_id: number;
  full_name: string;
  email: string;
  phone?: string;
  wallet_balance: number;
  default_city?: string;
  total_bookings: number;
  rating: number;
  is_active: boolean;
  created_at?: string;
}

export interface AdminWorkerDoc {
  id: number;
  doc_type: string;
  doc_number_masked?: string;
  file_name?: string;
  status: 'pending' | 'approved' | 'rejected' | string;
  reviewer_note?: string;
}

export interface AdminWorkerRow {
  id: number;
  user_id: number;
  full_name: string;
  email: string;
  phone?: string;
  city?: string;
  service_categories: string[];
  verification_status: 'pending' | 'approved' | 'rejected' | 'suspended' | string;
  verification_note?: string;
  is_online: boolean;
  is_available?: boolean;
  is_active: boolean;
  current_lat?: number;
  current_lng?: number;
  rating: number;
  total_trips: number;
  completed_today: number;
  wallet_balance: number;
  total_earnings: number;
  bank_account_masked?: string;
  aadhaar_last4?: string;
  documents: AdminWorkerDoc[];
}

export interface AdminServiceRow {
  id: number;
  code: string;
  name: string;
  category?: string;
  base_fare: number;
  per_km_rate: number;
  per_min_rate: number;
  min_fare: number;
  commission_percent: number;
  is_active: boolean;
}

export interface AdminIncentiveRow {
  id: number;
  code?: string;
  title: string;
  incentive_type: 'daily_slab' | 'weekend_multiplier' | string;
  min_orders: number;
  max_orders?: number | null;
  bonus_amount: number;
  multiplier: number;
  day_of_week?: string | null;
  is_active: boolean;
}

export interface AdminInsuranceData {
  policies: Array<{
    id: number;
    policy_number: string;
    holder_type: string;
    plan_name: string;
    coverage_amount: number;
    status: string;
  }>;
  claims: Array<{
    id: number;
    claim_code: string;
    claim_type: string;
    claimed_amount: number;
    approved_amount?: number | null;
    status: string;
    description?: string;
    admin_note?: string;
  }>;
  accident_reports: Array<{
    id: number;
    report_code: string;
    severity: string;
    location_text?: string;
    description: string;
    photo_path?: string;
    sos_triggered: boolean;
    status: string;
    admin_note?: string;
    created_at?: string;
  }>;
}

export interface AdminPaymentRow {
  id: number;
  booking_id?: number | null;
  user_id?: number;
  amount: number;
  method: string;
  payment_type?: string;
  status: string;
  gateway?: string;
  gateway_payment_id?: string;
  created_at?: string;
}

export interface AdminComplaintData {
  complaints: Array<{
    id: number;
    ticket_code: string;
    user_role: string;
    booking_id?: number | null;
    category: string;
    subject: string;
    description: string;
    priority: string;
    status: string;
    resolution_note?: string;
    created_at?: string;
  }>;
  reviews: Array<{
    id: number;
    booking_id?: number | null;
    target_type: string;
    rating: number;
    comment?: string;
    created_at?: string;
  }>;
}

export interface AdminPlatformSetting {
  key: string;
  value: string;
  description?: string;
}

export interface AdminAISettingsResponse {
  default_provider: 'gemini' | 'openai' | string;
  fallback_provider: 'gemini' | 'openai' | string;
  gemini_enabled: boolean;
  openai_enabled: boolean;
  gemini_model: string;
  openai_model: string;
  gemini_configured?: boolean;
  openai_configured?: boolean;
  has_gemini_key?: boolean;
  has_openai_key?: boolean;
  providers?: {
    gemini?: { enabled?: boolean; configured?: boolean; has_key?: boolean; model?: string };
    openai?: { enabled?: boolean; configured?: boolean; has_key?: boolean; model?: string };
  };
  rate_limit_per_min: number;
  supported_languages: string[];
  allow_sandbox_fallback?: boolean;
  sandbox_fallback_enabled?: boolean;
}

export interface AdminAIUsageResponse {
  summary: {
    total_requests: number;
    total_tokens: number;
    estimated_cost_usd: number;
    error_count: number;
  };
  by_provider: Array<{
    provider: string;
    requests: number;
    total_tokens: number;
    estimated_cost_usd: number;
  }>;
  recent_logs: Array<{
    id: number;
    role: string;
    provider: string;
    model?: string;
    endpoint?: string;
    language?: string;
    intent?: string;
    total_tokens: number;
    estimated_cost_usd: number;
    latency_ms?: number;
    status: string;
    created_at?: string;
  }>;
  error_logs: Array<{
    id: number;
    provider: string;
    endpoint?: string;
    error_message?: string;
    created_at?: string;
  }>;
}

export const DEMO_REVENUE_TREND = [
  { day: 'Mon', revenue: 12450, bookings: 84 },
  { day: 'Tue', revenue: 14120, bookings: 96 },
  { day: 'Wed', revenue: 13800, bookings: 91 },
  { day: 'Thu', revenue: 16240, bookings: 112 },
  { day: 'Fri', revenue: 21890, bookings: 148 },
  { day: 'Sat', revenue: 26400, bookings: 179 },
  { day: 'Sun', revenue: 24750, bookings: 166 },
];

export const PIE_COLORS = [
  '#f59e0b',
  '#0ea5e9',
  '#10b981',
  '#f43f5e',
  '#8b5cf6',
  '#14b8a6',
  '#6366f1',
  '#84cc16',
];

export const ADMIN_AI_QUICK_PROMPTS = [
  'How many workers are online today?',
  'Show total completed bookings this week',
  'Which area has highest demand?',
  'How much incentive has been paid?',
  'Pending worker verification requests',
  'Summarize customer complaints',
];

export const SERVICE_TYPE_OPTIONS = [
  'all',
  'bike',
  'car',
  'auto',
  'food',
  'quick',
  'grocery',
  'parcel',
  'local_delivery',
];

export const BOOKING_STATUS_OPTIONS = [
  'all',
  'pending',
  'offered',
  'accepted',
  'reached_pickup',
  'picked_up',
  'in_transit',
  'reached_customer',
  'completed',
  'cancelled',
];

export function formatINR(value: number | undefined | null): string {
  const num = Number(value || 0);
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function statusBadgeVariant(
  status?: string
): 'success' | 'warning' | 'danger' | 'info' | 'primary' | 'purple' | 'default' {
  switch ((status || '').toLowerCase()) {
    case 'approved':
    case 'completed':
    case 'active':
    case 'paid':
    case 'resolved':
    case 'ok':
    case 'success':
      return 'success';
    case 'pending':
    case 'under_review':
    case 'in_progress':
    case 'submitted':
    case 'offered':
    case 'demo':
      return 'warning';
    case 'rejected':
    case 'suspended':
    case 'cancelled':
    case 'failed':
    case 'critical':
    case 'high':
    case 'error':
      return 'danger';
    case 'accepted':
    case 'reached_pickup':
    case 'picked_up':
    case 'in_transit':
    case 'started':
    case 'reached_customer':
    case 'investigating':
      return 'info';
    case 'refunded':
      return 'purple';
    default:
      return 'default';
  }
}

export function exportRowsToCSV(filename: string, rows: Array<Record<string, unknown>>) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csv = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((h) => {
          const raw = row[h] ?? '';
          const escaped = String(raw).replace(/"/g, '""');
          return `"${escaped}"`;
        })
        .join(',')
    ),
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
