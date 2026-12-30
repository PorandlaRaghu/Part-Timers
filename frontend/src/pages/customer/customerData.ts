import type { LatLng, Product, Restaurant } from '../../types';

export interface Landmark extends LatLng {
  name: string;
  area: string;
}

export const HYDERABAD_LANDMARKS: Landmark[] = [
  { name: 'Hitech City Metro', area: 'Hitech City', lat: 17.4486, lng: 78.3746 },
  { name: 'Gachibowli Stadium', area: 'Gachibowli', lat: 17.4401, lng: 78.3489 },
  { name: 'Secunderabad Railway Station', area: 'Secunderabad', lat: 17.4344, lng: 78.5013 },
  { name: 'Hyderabad Deccan (Nampally)', area: 'Nampally', lat: 17.3913, lng: 78.4673 },
  { name: 'Banjara Hills Road No 12', area: 'Banjara Hills', lat: 17.4156, lng: 78.4347 },
  { name: 'Jubilee Hills Check Post', area: 'Jubilee Hills', lat: 17.4312, lng: 78.4071 },
  { name: 'Ameerpet Metro', area: 'Ameerpet', lat: 17.4375, lng: 78.4483 },
  { name: 'Charminar', area: 'Old City', lat: 17.3616, lng: 78.4747 },
  { name: 'Madhapur Mindspace', area: 'Madhapur', lat: 17.4435, lng: 78.3812 },
  { name: 'Begumpet Airport Road', area: 'Begumpet', lat: 17.4447, lng: 78.4664 },
];

export function resolveAssetUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
  const clean = url.startsWith('/') ? url : `/${url}`;
  return `${base}${clean}`;
}

export const FALLBACK_RESTAURANTS: Restaurant[] = [
  {
    id: 101,
    name: 'Paradise Biryani House (Demo)',
    cuisine: 'Biryani, North Indian, Kebabs',
    description: 'Iconic Hyderabadi dum biryani cooked with saffron and aromatic spices.',
    address: 'Secunderabad Main Road, Hyderabad',
    area: 'Secunderabad',
    lat: 17.4412,
    lng: 78.4911,
    rating: 4.5,
    review_count: 2480,
    delivery_time_min: 28,
    distance_km: 3.2,
    price_for_two: 550,
    is_veg: false,
    is_open: true,
    open_hours: '11:00 AM - 11:30 PM',
    tags: ['Biryani', 'Fast Delivery'],
    offer_text: '₹50 OFF with PARTTIMERS50',
    image_url: resolveAssetUrl('/images/rest-paradise.jpg'),
  },
  {
    id: 102,
    name: 'Bawarchi Spice Kitchen (Demo)',
    cuisine: 'Biryani, Andhra, Chinese',
    description: 'Fiery double-masala biryani and crowd-favorite starters.',
    address: 'RTC X Roads, Hyderabad',
    area: 'Musheerabad',
    lat: 17.4062,
    lng: 78.4964,
    rating: 4.4,
    review_count: 1920,
    delivery_time_min: 25,
    distance_km: 4.1,
    price_for_two: 480,
    is_veg: false,
    is_open: true,
    open_hours: '11:30 AM - 11:00 PM',
    tags: ['Biryani', 'Chinese', 'Fast Delivery'],
    offer_text: 'Free Delivery above ₹299',
    image_url: resolveAssetUrl('/images/rest-bawarchi.jpg'),
  },
  {
    id: 103,
    name: 'Chutneys Pure Veg (Demo)',
    cuisine: 'South Indian, Tiffins, Veg',
    description: 'Steam dosa, babai idli, and signature six-chutney platters.',
    address: 'Banjara Hills Road No 3, Hyderabad',
    area: 'Banjara Hills',
    lat: 17.4225,
    lng: 78.4426,
    rating: 4.6,
    review_count: 1540,
    delivery_time_min: 22,
    distance_km: 2.5,
    price_for_two: 400,
    is_veg: true,
    is_open: true,
    open_hours: '7:00 AM - 10:30 PM',
    tags: ['Veg', 'South Indian', 'Fast Delivery'],
    offer_text: '20% OFF on combos',
    image_url: resolveAssetUrl('/images/rest-chutneys.jpg'),
  },
  {
    id: 104,
    name: 'Green Bowl Healthy Kitchen (Demo)',
    cuisine: 'Salads, Bowls, Healthy',
    description: 'Fresh grain bowls, juices and healthy meals delivered fast.',
    address: 'Jubilee Hills Road No 36, Hyderabad',
    area: 'Jubilee Hills',
    lat: 17.4325,
    lng: 78.4071,
    rating: 4.7,
    review_count: 890,
    delivery_time_min: 19,
    distance_km: 3.8,
    price_for_two: 420,
    is_veg: true,
    is_open: true,
    open_hours: '8:00 AM - 10:30 PM',
    tags: ['Veg', 'Fast Delivery'],
    offer_text: '₹75 OFF on first bowl',
    image_url: resolveAssetUrl('/images/rest-greenbowl.jpg'),
  },
];

export const FALLBACK_QUICK_PRODUCTS: Product[] = [
  {
    id: 201,
    name: 'Boat Airdopes 141 ANC (Demo)',
    description: '42H playback, ENx tech, fast charge TWS earbuds.',
    category: 'Electronics',
    store_type: 'quick',
    brand: 'boAt',
    unit: '1 unit',
    price: 1299,
    mrp: 4490,
    discount_pct: 71,
    stock: 25,
    rating: 4.4,
    delivery_time_min: 18,
    is_available: true,
  },
  {
    id: 202,
    name: '65W GaN Fast USB-C Charger (Demo)',
    description: 'Compact travel adapter for phones, tablets, and laptops.',
    category: 'Gadgets',
    store_type: 'quick',
    brand: 'Anker-Style',
    unit: '1 unit',
    price: 899,
    mrp: 1799,
    discount_pct: 50,
    stock: 40,
    rating: 4.5,
    delivery_time_min: 15,
    is_available: true,
  },
  {
    id: 203,
    name: 'Ceramic Coffee Mug Set (Demo)',
    description: 'Set of 2 matte stoneware mugs, microwave safe.',
    category: 'Home',
    store_type: 'quick',
    brand: 'HomeCraft',
    unit: 'Set of 2',
    price: 349,
    mrp: 599,
    discount_pct: 42,
    stock: 30,
    rating: 4.3,
    delivery_time_min: 20,
    is_available: true,
  },
  {
    id: 204,
    name: 'Classic Cotton Crew T-Shirt (Demo)',
    description: 'Breathable 100% combed cotton, unisex regular fit.',
    category: 'Fashion',
    store_type: 'quick',
    brand: 'UrbanThread',
    unit: 'Size L',
    price: 399,
    mrp: 799,
    discount_pct: 50,
    stock: 18,
    rating: 4.2,
    delivery_time_min: 24,
    is_available: true,
  },
  {
    id: 205,
    name: 'Insulated Steel Bottle 1L (Demo)',
    description: 'Double-wall vacuum keeps drinks cold for 24 hours.',
    category: 'Essentials',
    store_type: 'quick',
    brand: 'HydroMax',
    unit: '1 L',
    price: 449,
    mrp: 899,
    discount_pct: 50,
    stock: 50,
    rating: 4.6,
    delivery_time_min: 16,
    is_available: true,
  },
  {
    id: 206,
    name: 'Magnetic Phone Mount (Demo)',
    description: '360° rotatable dashboard & AC vent car mount.',
    category: 'Gadgets',
    store_type: 'quick',
    brand: 'RideGear',
    unit: '1 unit',
    price: 299,
    mrp: 699,
    discount_pct: 57,
    stock: 35,
    rating: 4.1,
    delivery_time_min: 19,
    is_available: true,
  },
];

export const FALLBACK_GROCERY_PRODUCTS: Product[] = [
  {
    id: 301,
    name: 'Fresh Farm Tomatoes (Demo)',
    description: 'Handpicked ripe red tomatoes sourced daily.',
    category: 'Vegetables',
    store_type: 'grocery',
    unit: '500 g',
    price: 28,
    mrp: 38,
    discount_pct: 26,
    stock: 80,
    rating: 4.5,
    delivery_time_min: 12,
    is_available: true,
  },
  {
    id: 302,
    name: 'Alphonso / Banganapalli Mangoes (Demo)',
    description: 'Naturally ripened sweet seasonal mangoes.',
    category: 'Fruits',
    store_type: 'grocery',
    unit: '1 kg',
    price: 120,
    mrp: 160,
    discount_pct: 25,
    stock: 45,
    rating: 4.7,
    delivery_time_min: 14,
    is_available: true,
  },
  {
    id: 303,
    name: 'Toned Fresh Milk Pouch (Demo)',
    description: 'Pasteurized toned milk, rich in calcium.',
    category: 'Dairy',
    store_type: 'grocery',
    unit: '500 ml',
    price: 30,
    mrp: 32,
    discount_pct: 6,
    stock: 120,
    rating: 4.8,
    delivery_time_min: 10,
    is_available: true,
  },
  {
    id: 304,
    name: 'Masala Potato Chips Pack (Demo)',
    description: 'Crispy kettle-style spiced potato chips.',
    category: 'Snacks',
    store_type: 'grocery',
    unit: '150 g',
    price: 45,
    mrp: 55,
    discount_pct: 18,
    stock: 90,
    rating: 4.3,
    delivery_time_min: 11,
    is_available: true,
  },
  {
    id: 305,
    name: 'Dishwash Lemon Gel (Demo)',
    description: 'Tough grease removal with gentle citrus scent.',
    category: 'Household',
    store_type: 'grocery',
    unit: '500 ml',
    price: 109,
    mrp: 135,
    discount_pct: 19,
    stock: 60,
    rating: 4.4,
    delivery_time_min: 15,
    is_available: true,
  },
  {
    id: 306,
    name: 'Herbal Aloe Face Wash (Demo)',
    description: 'Soothing gentle cleanser for daily skin care.',
    category: 'Personal Care',
    store_type: 'grocery',
    unit: '100 ml',
    price: 149,
    mrp: 199,
    discount_pct: 25,
    stock: 40,
    rating: 4.5,
    delivery_time_min: 14,
    is_available: true,
  },
];

export function formatINR(amount?: number | null): string {
  const n = Number(amount || 0);
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export function getRestaurantCostForTwo(r: Restaurant): number {
  const raw = r as Restaurant & {
    avg_price_for_two?: number;
    avg_cost_for_two?: number;
    cost_for_two?: number;
  };
  const val = Number(
    raw.avg_price_for_two ?? raw.price_for_two ?? raw.avg_cost_for_two ?? raw.cost_for_two ?? 0
  );
  return Number.isFinite(val) && val > 0 ? val : 0;
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLng / 2) * Math.sin(dLng / 2) * Math.cos(lat1) * Math.cos(lat2);
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}
