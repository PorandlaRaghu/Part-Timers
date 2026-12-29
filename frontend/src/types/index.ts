export type UserRole = 'customer' | 'worker' | 'admin';

export type ServiceType =
  | 'bike'
  | 'car'
  | 'auto'
  | 'food'
  | 'quick'
  | 'grocery'
  | 'parcel'
  | 'local_delivery';

export type BookingStatus =
  | 'pending'
  | 'searching'
  | 'assigned'
  | 'accepted'
  | 'reached_pickup'
  | 'picked_up'
  | 'started'
  | 'in_transit'
  | 'reached_customer'
  | 'completed'
  | 'cancelled';

export interface User {
  id: number;
  email: string;
  mobile?: string;
  full_name: string;
  role: UserRole;
  avatar_url?: string;
  is_active?: boolean;
  is_verified?: boolean;
  created_at?: string;
}

export interface Customer extends User {
  customer_id?: number;
  user_id?: number;
  wallet_balance: number;
  default_address?: string;
  saved_addresses?: Array<{ label: string; address: string; lat?: number; lng?: number }>;
  total_bookings?: number;
  rating?: number;
  loyalty_points?: number;
}

export interface Worker extends User {
  worker_id?: number;
  user_id?: number;
  is_online: boolean;
  verification_status: 'pending' | 'approved' | 'rejected' | 'suspended';
  service_categories: ServiceType[];
  vehicle_type?: string;
  vehicle_number?: string;
  vehicle_model?: string;
  vehicle_photo_url?: string;
  dl_number?: string;
  aadhaar_masked?: string;
  bank_account_masked?: string;
  upi_id?: string;
  emergency_contact?: string;
  preferred_hours?: string;
  address?: string;
  current_lat?: number;
  current_lng?: number;
  rating: number;
  total_completed_orders: number;
  today_earnings?: number;
  weekly_earnings?: number;
  total_earnings?: number;
  pending_payout?: number;
  documents?: WorkerDocument[];
}

export interface WorkerDocument {
  id: number;
  worker_id: number;
  doc_type: string;
  doc_number_masked?: string;
  file_url?: string;
  status: 'pending' | 'approved' | 'rejected';
  notes?: string;
  uploaded_at?: string;
}

export interface Service {
  id: number;
  code: ServiceType | string;
  name: string;
  description?: string;
  base_fare: number;
  per_km_rate: number;
  per_min_rate?: number;
  min_fare?: number;
  commission_pct: number;
  is_active: boolean;
  icon?: string;
  eta_min?: number;
}

export interface LatLng {
  lat: number;
  lng: number;
  label?: string;
}

export interface RouteEstimate {
  distance_km: number;
  duration_min: number;
  base_fare: number;
  distance_fare: number;
  surge_multiplier?: number;
  total_fare: number;
  worker_earning?: number;
  platform_fee?: number;
  mode: 'live' | 'sandbox';
  polyline?: LatLng[];
  alternative_routes?: Array<{
    name: string;
    distance_km: number;
    duration_min: number;
    traffic_level?: 'low' | 'moderate' | 'high';
    polyline: LatLng[];
  }>;
  nearby_workers_count?: number;
  currency?: string;
}

export interface Booking {
  id: number;
  booking_code: string;
  customer_id: number;
  customer_name?: string;
  customer_phone_masked?: string;
  customer_avatar?: string;
  worker_id?: number | null;
  worker_name?: string;
  worker_phone_masked?: string;
  worker_avatar?: string;
  worker_rating?: number;
  worker_vehicle?: string;
  worker_vehicle_number?: string;
  worker_lat?: number;
  worker_lng?: number;
  service_type: ServiceType;
  status: BookingStatus;
  pickup_address: string;
  pickup_lat: number;
  pickup_lng: number;
  drop_address: string;
  drop_lat: number;
  drop_lng: number;
  distance_km: number;
  estimated_duration_min: number;
  estimated_fare: number;
  final_fare?: number;
  worker_earning?: number;
  discount_amount?: number;
  coupon_code?: string;
  payment_method: 'upi' | 'card' | 'wallet' | 'cod';
  payment_status: 'pending' | 'paid' | 'failed' | 'refunded';
  completion_otp?: string;
  notes?: string;
  parcel_details?: {
    category?: string;
    weight_kg?: number;
    dimensions?: string;
    photo_url?: string;
    fragile?: boolean;
  };
  items?: Array<{
    id?: number;
    name: string;
    quantity: number;
    price: number;
    image_url?: string;
  }>;
  restaurant_name?: string;
  restaurant_id?: number;
  route_polyline?: LatLng[];
  status_history?: Array<{
    status: string;
    note?: string;
    created_at: string;
  }>;
  created_at: string;
  updated_at?: string;
  completed_at?: string;
}

export interface BookingOffer {
  offer_id?: number | string;
  booking_id: number;
  booking_code?: string;
  service_type: ServiceType;
  customer_name: string;
  customer_avatar?: string;
  customer_rating?: number;
  pickup_address: string;
  pickup_lat?: number;
  pickup_lng?: number;
  drop_address: string;
  drop_lat?: number;
  drop_lng?: number;
  distance_to_pickup_km: number;
  total_distance_km: number;
  estimated_earnings: number;
  estimated_duration_min: number;
  vehicle_requirement?: string;
  expires_in_seconds: number;
  expires_at?: string;
  is_demo?: boolean;
  items_summary?: string;
}

export interface Restaurant {
  id: number;
  name: string;
  cuisine: string;
  description?: string;
  address: string;
  area?: string;
  lat: number;
  lng: number;
  rating: number;
  review_count?: number;
  delivery_time_min: number;
  distance_km?: number;
  price_for_two?: number;
  is_veg?: boolean;
  is_open?: boolean;
  open_hours?: string;
  image_url?: string;
  tags?: string[];
  offer_text?: string;
}

export interface MenuItem {
  id: number;
  restaurant_id: number;
  name: string;
  description?: string;
  category?: string;
  price: number;
  is_veg: boolean;
  is_available: boolean;
  is_bestseller?: boolean;
  rating?: number;
  image_url?: string;
}

export interface Product {
  id: number;
  name: string;
  description?: string;
  category: string;
  store_type: 'quick' | 'grocery';
  brand?: string;
  unit?: string;
  price: number;
  mrp?: number;
  discount_pct?: number;
  stock: number;
  rating?: number;
  delivery_time_min?: number;
  image_url?: string;
  is_available: boolean;
}

export interface CartItem {
  id?: number;
  item_type: 'menu' | 'product';
  item_id: number;
  restaurant_id?: number;
  name: string;
  price: number;
  quantity: number;
  image_url?: string;
  unit?: string;
  is_veg?: boolean;
}

export interface CartSummary {
  items: CartItem[];
  subtotal: number;
  delivery_fee: number;
  tax: number;
  discount: number;
  coupon_code?: string;
  total: number;
  store_type?: 'food' | 'quick' | 'grocery';
  restaurant_id?: number;
  restaurant_name?: string;
}

export interface IncentiveSlab {
  id?: number;
  min_orders: number;
  max_orders?: number;
  bonus_amount: number;
  label?: string;
  is_active?: boolean;
}

export interface WeekendMultiplier {
  day: 'friday' | 'saturday' | 'sunday' | string;
  multiplier: number;
  label?: string;
}

export interface IncentiveStatus {
  completed_today: number;
  incentive_earned_today: number;
  next_slab_orders: number;
  next_slab_bonus: number;
  orders_remaining: number;
  slabs: IncentiveSlab[];
  weekend_multipliers: WeekendMultiplier[];
  is_weekend_bonus_active: boolean;
  active_multiplier: number;
  active_day_label?: string;
  recent_transactions?: Array<{
    id: number;
    amount: number;
    reason: string;
    created_at: string;
  }>;
}

export interface InsurancePolicy {
  id: number;
  policy_number: string;
  holder_type: 'customer' | 'worker';
  holder_id?: number;
  provider_name: string;
  plan_name: string;
  coverage_amount: number;
  accident_cover?: number;
  medical_cover?: number;
  disability_cover?: number;
  death_cover?: number;
  premium_amount?: number;
  status: 'active' | 'pending' | 'demo' | 'expired' | 'cancelled';
  start_date?: string;
  end_date?: string;
  is_demo?: boolean;
  eligibility_note?: string;
}

export interface AccidentReport {
  id: number;
  booking_id?: number | null;
  reporter_role: UserRole;
  reporter_id: number;
  reporter_name?: string;
  incident_type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  location_address?: string;
  lat?: number;
  lng?: number;
  photo_url?: string;
  status: 'open' | 'investigating' | 'resolved' | 'closed';
  emergency_called?: boolean;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: 'info' | 'booking' | 'offer' | 'payment' | 'alert' | 'incentive' | 'emergency';
  is_read: boolean;
  booking_id?: number;
  created_at: string;
}

export interface AIMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  language?: string;
  provider?: 'gemini' | 'openai' | 'sandbox' | string;
  model?: string;
  intent?: string;
  image_url?: string;
  tool_calls?: Array<{
    tool: string;
    args?: Record<string, unknown>;
    result?: unknown;
  }>;
  booking_draft?: {
    draft_id?: string;
    service_type: ServiceType;
    pickup_address: string;
    drop_address: string;
    estimated_fare: number;
    distance_km?: number;
    duration_min?: number;
    requires_confirmation: boolean;
    confirmed?: boolean;
    booking_id?: number;
  };
  restaurants?: Restaurant[];
  suggestions?: string[];
  timestamp: string;
}

export interface AISettings {
  default_provider: 'gemini' | 'openai' | 'sandbox';
  fallback_provider?: 'gemini' | 'openai' | 'sandbox' | 'none';
  gemini_enabled: boolean;
  openai_enabled: boolean;
  gemini_model: string;
  openai_model: string;
  has_gemini_key: boolean;
  has_openai_key: boolean;
  rate_limit_per_min: number;
  supported_languages: string[];
  sandbox_fallback_enabled: boolean;
  updated_at?: string;
}

export interface AdminAnalytics {
  total_customers: number;
  total_workers: number;
  online_workers: number;
  verified_workers: number;
  pending_workers: number;
  total_bookings: number;
  active_bookings: number;
  completed_bookings: number;
  cancelled_bookings: number;
  total_revenue: number;
  today_revenue: number;
  total_payouts: number;
  incentives_paid: number;
  open_complaints: number;
  open_accidents: number;
  active_policies: number;
  revenue_trend?: Array<{ date: string; revenue: number; bookings: number }>;
  service_breakdown?: Array<{ name: string; value: number; revenue?: number }>;
  top_areas?: Array<{ area: string; demand: number }>;
}

export interface PaymentRecord {
  id: number;
  booking_id?: number;
  user_id?: number;
  user_name?: string;
  amount: number;
  method: string;
  status: 'pending' | 'paid' | 'completed' | 'failed' | 'refunded';
  reference_id?: string;
  type: 'booking' | 'wallet_topup' | 'payout' | 'refund' | 'incentive';
  created_at: string;
}

export interface ComplaintItem {
  id: number;
  user_id: number;
  user_name?: string;
  user_role: string;
  booking_id?: number;
  category: string;
  subject: string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  resolution_note?: string;
  created_at: string;
}

export interface ReviewItem {
  id: number;
  booking_id: number;
  reviewer_name?: string;
  target_name?: string;
  rating: number;
  comment?: string;
  created_at: string;
}
