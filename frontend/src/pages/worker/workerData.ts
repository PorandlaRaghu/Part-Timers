import { ServiceType } from '../../types';

export interface ServiceOption {
  id: ServiceType;
  label: string;
  shortLabel: string;
  description: string;
  bannerClass: string;
  badgeClass: string;
  accentColor: string;
}

export const WORKER_SERVICE_OPTIONS: ServiceOption[] = [
  {
    id: 'bike',
    label: 'Bike Rider',
    shortLabel: 'Bike Ride',
    description: 'Quick passenger commutes on two-wheeler',
    bannerClass: 'from-amber-500 to-orange-600',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    accentColor: '#f59e0b',
  },
  {
    id: 'car',
    label: 'Car Driver',
    shortLabel: 'Car Ride',
    description: 'Comfortable cab rides across the city',
    bannerClass: 'from-blue-600 to-indigo-700',
    badgeClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
    accentColor: '#2563eb',
  },
  {
    id: 'auto',
    label: 'Auto Driver',
    shortLabel: 'Auto Ride',
    description: 'Affordable auto-rickshaw rides',
    bannerClass: 'from-emerald-600 to-teal-700',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    accentColor: '#10b981',
  },
  {
    id: 'food',
    label: 'Food Delivery Partner',
    shortLabel: 'Food Delivery',
    description: 'Restaurant pickups to customer doorsteps',
    bannerClass: 'from-rose-500 to-red-600',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    accentColor: '#f43f5e',
  },
  {
    id: 'grocery',
    label: 'Grocery Delivery Partner',
    shortLabel: 'Grocery Delivery',
    description: 'Fresh groceries and daily essentials',
    bannerClass: 'from-green-600 to-emerald-700',
    badgeClass: 'bg-green-500/15 text-green-700 dark:text-green-300 border-green-500/30',
    accentColor: '#16a34a',
  },
  {
    id: 'quick',
    label: 'Quick Delivery Partner',
    shortLabel: 'Quick Delivery',
    description: '15–30 min electronics, fashion & essentials',
    bannerClass: 'from-violet-600 to-purple-700',
    badgeClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
    accentColor: '#7c3aed',
  },
  {
    id: 'parcel',
    label: 'Parcel Delivery Partner',
    shortLabel: 'Parcel Delivery',
    description: 'Point-to-point packages and documents',
    bannerClass: 'from-cyan-600 to-sky-700',
    badgeClass: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
    accentColor: '#0284c7',
  },
];

export function getServiceMeta(serviceType?: string): ServiceOption {
  const key = (serviceType || 'bike').toLowerCase();
  return (
    WORKER_SERVICE_OPTIONS.find((item) => item.id === key) || {
      id: 'local_delivery',
      label: 'Local Delivery Partner',
      shortLabel: 'Local Delivery',
      description: 'Point-to-point local delivery',
      bannerClass: 'from-slate-600 to-slate-800',
      badgeClass: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
      accentColor: '#475569',
    }
  );
}

export interface IncomingOfferView {
  id: number | string;
  booking_id: number;
  booking_code?: string;
  service_type: string;
  customer_name: string;
  customer_photo?: string;
  customer_rating: number;
  pickup_address: string;
  drop_address: string;
  pickup_lat?: number;
  pickup_lng?: number;
  drop_lat?: number;
  drop_lng?: number;
  distance_to_pickup_km: number;
  total_distance_km: number;
  estimated_earnings: number;
  expected_minutes: number;
  vehicle_requirement: string;
  expires_in_seconds: number;
  is_demo?: boolean;
  items_summary?: string;
}

const DEMO_OFFERS: Omit<IncomingOfferView, 'id' | 'booking_id' | 'expires_in_seconds'>[] = [
  {
    booking_code: 'WO-DEMO-4082',
    service_type: 'food',
    customer_name: 'Ananya Reddy',
    customer_rating: 4.9,
    pickup_address: 'Paradise Biryani, Secunderabad',
    drop_address: 'Begumpet Metro Enclave, Block B',
    pickup_lat: 17.4411,
    pickup_lng: 78.4876,
    drop_lat: 17.4447,
    drop_lng: 78.4664,
    distance_to_pickup_km: 1.2,
    total_distance_km: 4.6,
    estimated_earnings: 92,
    expected_minutes: 24,
    vehicle_requirement: 'Two-Wheeler + Insulated Bag',
    is_demo: true,
    items_summary: '2x Chicken Dum Biryani, 1x Mirchi Ka Salan',
  },
  {
    booking_code: 'WO-DEMO-5129',
    service_type: 'bike',
    customer_name: 'Karthik Sharma',
    customer_rating: 4.8,
    pickup_address: 'HITEC City Cyber Towers Gate 2',
    drop_address: 'Gachibowli DLF Cyber City',
    pickup_lat: 17.4504,
    pickup_lng: 78.3808,
    drop_lat: 17.4483,
    drop_lng: 78.3489,
    distance_to_pickup_km: 0.8,
    total_distance_km: 5.4,
    estimated_earnings: 78,
    expected_minutes: 18,
    vehicle_requirement: 'Bike Ride (1 Helmet Extra)',
    is_demo: true,
  },
  {
    booking_code: 'WO-DEMO-6190',
    service_type: 'grocery',
    customer_name: 'Meera Nair',
    customer_rating: 4.7,
    pickup_address: 'Part-Timers Fresh Mart, Madhapur',
    drop_address: 'Jubilee Hills Road No. 36',
    pickup_lat: 17.4486,
    pickup_lng: 78.3908,
    drop_lat: 17.4319,
    drop_lng: 78.4094,
    distance_to_pickup_km: 1.4,
    total_distance_km: 3.9,
    estimated_earnings: 84,
    expected_minutes: 20,
    vehicle_requirement: 'Two-Wheeler / Basket',
    is_demo: true,
    items_summary: 'Milk, Fresh Tomatoes, Onions, Bread, Eggs (6 items)',
  },
  {
    booking_code: 'WO-DEMO-7241',
    service_type: 'car',
    customer_name: 'Siddharth Rao',
    customer_rating: 4.9,
    pickup_address: 'Banjara Hills Road No. 12',
    drop_address: 'RGIA Airport Departure Terminal',
    pickup_lat: 17.4126,
    pickup_lng: 78.4342,
    drop_lat: 17.2403,
    drop_lng: 78.4294,
    distance_to_pickup_km: 2.1,
    total_distance_km: 26.8,
    estimated_earnings: 465,
    expected_minutes: 45,
    vehicle_requirement: 'AC Sedan / Hatchback',
    is_demo: true,
  },
];

let demoOfferSeq = 0;

export function createDemoOffer(): IncomingOfferView {
  const base = DEMO_OFFERS[demoOfferSeq % DEMO_OFFERS.length];
  demoOfferSeq += 1;
  return {
    ...base,
    id: `demo-${Date.now()}-${demoOfferSeq}`,
    booking_id: 9000 + demoOfferSeq,
    expires_in_seconds: 30,
  };
}

export interface WorkflowStepDef {
  key: string;
  label: string;
  actionLabel?: string;
  backendAction?: 'reached_pickup' | 'picked_up' | 'start_ride' | 'reached_customer' | 'complete_with_otp';
  hint: string;
  requiresOtp?: boolean;
}

export function getWorkflowSteps(serviceType: string): WorkflowStepDef[] {
  const type = (serviceType || '').toLowerCase();
  if (type === 'food') {
    return [
      { key: 'accepted', label: 'Accepted', hint: 'Navigate to restaurant to collect the order.' },
      {
        key: 'reached_pickup',
        label: 'Reached Restaurant',
        actionLabel: 'Reached Restaurant',
        backendAction: 'reached_pickup',
        hint: 'Confirm order items with the restaurant staff.',
      },
      {
        key: 'picked_up',
        label: 'Order Picked Up',
        actionLabel: 'Order Picked Up',
        backendAction: 'picked_up',
        hint: 'Navigate safely to the customer location.',
      },
      {
        key: 'reached_customer',
        label: 'Reached Customer',
        actionLabel: 'Reached Customer Location',
        backendAction: 'reached_customer',
        hint: 'Ask customer for the 4-digit delivery OTP.',
      },
      {
        key: 'completed',
        label: 'Completed',
        actionLabel: 'Complete Delivery',
        backendAction: 'complete_with_otp',
        hint: 'Enter customer OTP to finish & credit earnings.',
        requiresOtp: true,
      },
    ];
  }

  if (type === 'grocery' || type === 'quick' || type === 'parcel' || type === 'local_delivery') {
    return [
      { key: 'accepted', label: 'Accepted', hint: 'Navigate to store / pickup point.' },
      {
        key: 'reached_pickup',
        label: 'Reached Store',
        actionLabel: 'Reached Store',
        backendAction: 'reached_pickup',
        hint: 'Verify and collect the package carefully.',
      },
      {
        key: 'picked_up',
        label: 'Package Picked Up',
        actionLabel: 'Package Picked Up',
        backendAction: 'picked_up',
        hint: 'Navigate to the customer delivery address.',
      },
      {
        key: 'reached_customer',
        label: 'Reached Customer',
        actionLabel: 'Reached Customer Location',
        backendAction: 'reached_customer',
        hint: 'Confirm handover with customer OTP.',
      },
      {
        key: 'completed',
        label: 'Completed',
        actionLabel: 'Confirm Delivery',
        backendAction: 'complete_with_otp',
        hint: 'Enter OTP to complete delivery & update earnings.',
        requiresOtp: true,
      },
    ];
  }

  // Ride workflow: bike, car, auto
  return [
    { key: 'accepted', label: 'Accepted', hint: 'Navigate to customer pickup point.' },
    {
      key: 'reached_pickup',
      label: 'Reached Pickup',
      actionLabel: 'Reached Customer Location',
      backendAction: 'reached_pickup',
      hint: 'Wait for the customer to board safely.',
    },
    {
      key: 'in_progress',
      label: 'Ride Started',
      actionLabel: 'Start Ride',
      backendAction: 'start_ride',
      hint: 'Navigate smoothly toward the destination.',
    },
    {
      key: 'reached_customer',
      label: 'Arrived at Drop',
      actionLabel: 'Reached Destination',
      backendAction: 'reached_customer',
      hint: 'Ask passenger for the ride completion OTP.',
    },
    {
      key: 'completed',
      label: 'Completed',
      actionLabel: 'Complete Ride',
      backendAction: 'complete_with_otp',
      hint: 'Enter OTP to finish ride & update earnings.',
      requiresOtp: true,
    },
  ];
}

export function normalizeStepIndex(status: string, serviceType: string): number {
  const s = (status || '').toLowerCase();
  const isRide = ['bike', 'car', 'auto'].includes((serviceType || '').toLowerCase());
  if (s === 'completed' || s === 'delivered') return 4;
  if (s === 'reached_customer' || s === 'arrived_drop') return 3;
  if (s === 'picked_up' || s === 'in_transit' || s === 'in_progress' || s === 'started') return 2;
  if (s === 'reached_pickup' || s === 'reached_restaurant' || s === 'reached_store' || s === 'arrived_pickup') {
    return 1;
  }
  if (s === 'accepted' || s === 'assigned' || s === 'confirmed') return 0;
  return isRide ? 0 : 0;
}

export function getWeekendMultiplierInfo(date: Date = new Date()): {
  dayName: string;
  multiplier: number;
  label: string;
  isActive: boolean;
} {
  const day = date.getDay(); // 0 Sun, 5 Fri, 6 Sat
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayName = names[day];
  if (day === 5) return { dayName, multiplier: 1.2, label: 'Friday Bonus 1.2x', isActive: true };
  if (day === 6) return { dayName, multiplier: 1.5, label: 'Saturday Bonus 1.5x', isActive: true };
  if (day === 0) return { dayName, multiplier: 1.5, label: 'Sunday Bonus 1.5x', isActive: true };
  return { dayName, multiplier: 1.0, label: 'Weekend Bonus: Fri 1.2x • Sat 1.5x • Sun 1.5x', isActive: false };
}

export const INCENTIVE_SLABS = [
  { orders: 5, bonus: 75, label: 'Starter (5–9 orders)' },
  { orders: 10, bonus: 200, label: 'Silver (10 orders)' },
  { orders: 15, bonus: 350, label: 'Gold (15 orders)' },
  { orders: 20, bonus: 500, label: 'Platinum (20 orders)' },
];

export const WORKER_AI_QUICK_PROMPTS = [
  'Which nearby order should I accept?',
  'How many more orders for my ₹200 bonus?',
  'Which route has less traffic?',
  'How much can I earn today?',
];

export function formatCurrency(amount?: number | null): string {
  const num = Number(amount || 0);
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

export function maskPhone(phone?: string): string {
  if (!phone) return 'Protected (+91 ••••• ••••0)';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return 'Protected Number';
  return `Protected (+91 ••••• ••${digits.slice(-2)})`;
}
