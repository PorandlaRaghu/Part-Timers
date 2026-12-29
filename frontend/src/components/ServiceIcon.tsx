import {
  Bike,
  Car,
  CarTaxiFront,
  UtensilsCrossed,
  Zap,
  ShoppingBasket,
  Package,
  Truck,
} from 'lucide-react';
import type { ServiceType } from '../types';

export interface ServiceMeta {
  label: string;
  shortLabel: string;
  bg: string;
  text: string;
  ring: string;
  hex: string;
  gradient: string;
}

export const SERVICE_META: Record<ServiceType, ServiceMeta> = {
  bike: {
    label: 'Bike Taxi',
    shortLabel: 'Bike',
    bg: 'bg-amber-100 dark:bg-amber-500/20',
    text: 'text-amber-700 dark:text-amber-300',
    ring: 'ring-amber-400/40',
    hex: '#f59e0b',
    gradient: 'from-amber-400 to-orange-500',
  },
  car: {
    label: 'Car Ride',
    shortLabel: 'Car',
    bg: 'bg-sky-100 dark:bg-sky-500/20',
    text: 'text-sky-700 dark:text-sky-300',
    ring: 'ring-sky-400/40',
    hex: '#0ea5e9',
    gradient: 'from-sky-400 to-blue-600',
  },
  auto: {
    label: 'Auto Ride',
    shortLabel: 'Auto',
    bg: 'bg-lime-100 dark:bg-lime-500/20',
    text: 'text-lime-700 dark:text-lime-300',
    ring: 'ring-lime-400/40',
    hex: '#84cc16',
    gradient: 'from-lime-400 to-emerald-500',
  },
  food: {
    label: 'Food Delivery',
    shortLabel: 'Food',
    bg: 'bg-rose-100 dark:bg-rose-500/20',
    text: 'text-rose-700 dark:text-rose-300',
    ring: 'ring-rose-400/40',
    hex: '#f43f5e',
    gradient: 'from-rose-500 to-orange-500',
  },
  quick: {
    label: 'Quick Delivery',
    shortLabel: 'Quick',
    bg: 'bg-violet-100 dark:bg-violet-500/20',
    text: 'text-violet-700 dark:text-violet-300',
    ring: 'ring-violet-400/40',
    hex: '#8b5cf6',
    gradient: 'from-violet-500 to-purple-600',
  },
  grocery: {
    label: 'Grocery Delivery',
    shortLabel: 'Grocery',
    bg: 'bg-emerald-100 dark:bg-emerald-500/20',
    text: 'text-emerald-700 dark:text-emerald-300',
    ring: 'ring-emerald-400/40',
    hex: '#10b981',
    gradient: 'from-emerald-400 to-teal-600',
  },
  parcel: {
    label: 'Parcel Delivery',
    shortLabel: 'Parcel',
    bg: 'bg-indigo-100 dark:bg-indigo-500/20',
    text: 'text-indigo-700 dark:text-indigo-300',
    ring: 'ring-indigo-400/40',
    hex: '#6366f1',
    gradient: 'from-indigo-500 to-blue-600',
  },
  local_delivery: {
    label: 'Local Delivery',
    shortLabel: 'Local',
    bg: 'bg-teal-100 dark:bg-teal-500/20',
    text: 'text-teal-700 dark:text-teal-300',
    ring: 'ring-teal-400/40',
    hex: '#14b8a6',
    gradient: 'from-teal-400 to-cyan-600',
  },
};

export function ServiceIconGlyph({
  type,
  className = 'w-5 h-5',
}: {
  type: ServiceType | string;
  className?: string;
}) {
  switch (type) {
    case 'bike':
      return <Bike className={className} />;
    case 'car':
      return <Car className={className} />;
    case 'auto':
      return <CarTaxiFront className={className} />;
    case 'food':
      return <UtensilsCrossed className={className} />;
    case 'quick':
      return <Zap className={className} />;
    case 'grocery':
      return <ShoppingBasket className={className} />;
    case 'parcel':
      return <Package className={className} />;
    default:
      return <Truck className={className} />;
  }
}

export function ServiceIcon({
  type,
  size = 'md',
  className = '',
}: {
  type: ServiceType | string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const key = (type in SERVICE_META ? type : 'local_delivery') as ServiceType;
  const meta = SERVICE_META[key];
  const sizes = {
    sm: { box: 'w-8 h-8 rounded-lg', icon: 'w-4 h-4' },
    md: { box: 'w-11 h-11 rounded-xl', icon: 'w-5 h-5' },
    lg: { box: 'w-14 h-14 rounded-2xl', icon: 'w-7 h-7' },
  };

  return (
    <div
      className={`inline-flex items-center justify-center shrink-0 ${meta.bg} ${meta.text} ${sizes[size].box} ${className}`}
    >
      <ServiceIconGlyph type={key} className={sizes[size].icon} />
    </div>
  );
}
