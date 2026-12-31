import type {
  AIMessage,
  Booking,
  Restaurant,
  ServiceType,
  UserRole,
} from '../types';
import {
  FALLBACK_GROCERY_PRODUCTS,
  FALLBACK_QUICK_PRODUCTS,
  FALLBACK_RESTAURANTS,
  HYDERABAD_LANDMARKS,
  haversineKm,
  type Landmark,
} from '../pages/customer/customerData';

export const STATIC_BOOKINGS_STORAGE_KEY = 'part_timers_demo_bookings';

const cleanName = (name: string): string => name.replace(/\s*\(Demo\)\s*/gi, '').trim();

function detectLanguage(text: string, preferredLang?: string): 'en' | 'te' | 'hi' {
  const lower = text.toLowerCase();
  // Unicode Telugu or Hindi script checks
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';

  const teWords = [
    'naaku',
    'kavali',
    'chupinchu',
    'ekkadiki',
    'eppudu',
    'bhojanam',
    'nenu',
    'velali',
    'vellali',
    'rupayalu',
    'tiffin',
    'cheppu',
    'namaskaram',
  ];
  const hiWords = [
    'mujhe',
    'chahiye',
    'kahan',
    'kitna',
    'batao',
    'khana',
    'jaana',
    'jana',
    'karo',
    'dikhao',
    'ke liye',
    'sasta',
    'paas',
    'namaste',
  ];

  if (teWords.some((w) => lower.includes(w))) return 'te';
  if (hiWords.some((w) => lower.includes(w))) return 'hi';

  const pref = (preferredLang || '').toLowerCase();
  if (pref.startsWith('te')) return 'te';
  if (pref.startsWith('hi')) return 'hi';
  return 'en';
}

function matchLandmarkFromText(text: string): Landmark | null {
  const lower = text.toLowerCase();
  const aliasMap: Array<{ keywords: string[]; landmarkIndex: number }> = [
    { keywords: ['hitech', 'hitec', 'cyber towers', 'mindspace'], landmarkIndex: 0 },
    { keywords: ['gachibowli', 'stadium', 'dlf'], landmarkIndex: 1 },
    { keywords: ['secunderabad', 'secbad'], landmarkIndex: 2 },
    { keywords: ['railway station', 'nampally', 'deccan', 'hyderabad station'], landmarkIndex: 3 },
    { keywords: ['banjara'], landmarkIndex: 4 },
    { keywords: ['jubilee'], landmarkIndex: 5 },
    { keywords: ['ameerpet'], landmarkIndex: 6 },
    { keywords: ['charminar', 'old city'], landmarkIndex: 7 },
    { keywords: ['madhapur'], landmarkIndex: 8 },
    { keywords: ['begumpet', 'airport'], landmarkIndex: 9 },
  ];

  for (const lm of HYDERABAD_LANDMARKS) {
    if (lower.includes(lm.name.toLowerCase()) || lower.includes(lm.area.toLowerCase())) {
      return lm;
    }
  }
  for (const entry of aliasMap) {
    if (entry.keywords.some((k) => lower.includes(k))) {
      return HYDERABAD_LANDMARKS[entry.landmarkIndex] || HYDERABAD_LANDMARKS[0];
    }
  }
  return null;
}

function resolveCurrentLandmark(lat?: number, lng?: number): Landmark {
  if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
    let best = HYDERABAD_LANDMARKS[0];
    let bestDist = Number.POSITIVE_INFINITY;
    for (const lm of HYDERABAD_LANDMARKS) {
      const d = haversineKm({ lat, lng }, lm);
      if (d < bestDist) {
        bestDist = d;
        best = lm;
      }
    }
    return {
      name: bestDist <= 30 ? best.name : `GPS (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
      area: bestDist <= 30 ? best.area : 'Hyderabad',
      lat,
      lng,
    };
  }
  return HYDERABAD_LANDMARKS[0];
}

// Static localStorage booking store
export function readStaticBookings(): Booking[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STATIC_BOOKINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Booking[]) : [];
  } catch {
    return [];
  }
}

export function writeStaticBookings(bookings: Booking[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STATIC_BOOKINGS_STORAGE_KEY, JSON.stringify(bookings.slice(0, 30)));
  } catch {
    // ignore storage errors
  }
}

export function createStaticBooking(payload: Record<string, unknown>): Booking {
  const existing = readStaticBookings();
  const nextId = existing.reduce((max, b) => Math.max(max, Number(b.id) || 0), 1000) + 1;
  const serviceType = (String(payload.service_type || 'bike') as ServiceType) || 'bike';

  const booking: Booking = {
    id: nextId,
    booking_code: `PT-${nextId}`,
    customer_id: 1,
    customer_name: 'Rahul Sharma',
    worker_id: 2,
    worker_name: 'Raghu',
    worker_phone_masked: '+91 91••••••80',
    worker_rating: 4.9,
    worker_vehicle:
      serviceType === 'car'
        ? 'Maruti Dzire AC'
        : serviceType === 'auto'
          ? 'Bajaj RE Auto'
          : 'Honda Activa 6G',
    worker_vehicle_number: 'TS 09 AB 4321',
    service_type: serviceType,
    status: 'accepted',
    pickup_address: String(payload.pickup_address || HYDERABAD_LANDMARKS[0].name),
    pickup_lat: Number(payload.pickup_lat ?? HYDERABAD_LANDMARKS[0].lat),
    pickup_lng: Number(payload.pickup_lng ?? HYDERABAD_LANDMARKS[0].lng),
    drop_address: String(payload.drop_address || HYDERABAD_LANDMARKS[2].name),
    drop_lat: Number(payload.drop_lat ?? HYDERABAD_LANDMARKS[2].lat),
    drop_lng: Number(payload.drop_lng ?? HYDERABAD_LANDMARKS[2].lng),
    distance_km: Number(payload.distance_km ?? 5.4),
    estimated_duration_min: Number(payload.estimated_duration_min ?? 18),
    estimated_fare: Number(payload.estimated_fare ?? 95),
    final_fare: Number(payload.estimated_fare ?? 95),
    payment_method: (String(payload.payment_method || 'upi') as Booking['payment_method']),
    payment_status: 'pending',
    completion_otp: String(1000 + (nextId % 8999)),
    notes: payload.notes ? String(payload.notes) : undefined,
    restaurant_name: payload.restaurant_name ? cleanName(String(payload.restaurant_name)) : undefined,
    restaurant_id: payload.restaurant_id ? Number(payload.restaurant_id) : undefined,
    items: Array.isArray(payload.items) ? (payload.items as Booking['items']) : undefined,
    created_at: new Date().toISOString(),
  };

  writeStaticBookings([booking, ...existing]);
  return booking;
}

export function getStaticBooking(bookingId: number | string): Booking | null {
  const numId = Number(bookingId);
  const found = readStaticBookings().find(
    (b) => b.id === numId || String(b.id) === String(bookingId) || b.booking_code === String(bookingId)
  );
  return found || null;
}

export function updateStaticBooking(
  bookingId: number | string,
  patch: Partial<Booking>
): Booking | null {
  const bookings = readStaticBookings();
  const numId = Number(bookingId);
  let updated: Booking | null = null;
  const next = bookings.map((b) => {
    if (b.id === numId || String(b.id) === String(bookingId)) {
      updated = { ...b, ...patch, updated_at: new Date().toISOString() };
      return updated;
    }
    return b;
  });
  if (updated) writeStaticBookings(next);
  return updated;
}

export function cancelStaticBooking(bookingId: number | string, reason?: string): Booking {
  const existing = getStaticBooking(bookingId);
  if (existing) {
    const updated = updateStaticBooking(bookingId, {
      status: 'cancelled',
      notes: reason || existing.notes,
    });
    if (updated) return updated;
  }
  return {
    id: Number(bookingId) || 1001,
    booking_code: `PT-${bookingId}`,
    customer_id: 1,
    worker_name: 'Raghu',
    service_type: 'bike',
    status: 'cancelled',
    pickup_address: HYDERABAD_LANDMARKS[0].name,
    pickup_lat: HYDERABAD_LANDMARKS[0].lat,
    pickup_lng: HYDERABAD_LANDMARKS[0].lng,
    drop_address: HYDERABAD_LANDMARKS[2].name,
    drop_lat: HYDERABAD_LANDMARKS[2].lat,
    drop_lng: HYDERABAD_LANDMARKS[2].lng,
    distance_km: 6.2,
    estimated_duration_min: 18,
    estimated_fare: 85,
    payment_method: 'upi',
    payment_status: 'pending',
    created_at: new Date().toISOString(),
  };
}

export function confirmStaticDraft(payload: {
  draft_id?: string;
  service_type: ServiceType;
  pickup_address: string;
  drop_address: string;
  estimated_fare?: number;
  lat?: number;
  lng?: number;
}): { booking_id: number; id: number; booking: Booking; message: string } {
  const pickupLm = matchLandmarkFromText(payload.pickup_address) || resolveCurrentLandmark(payload.lat, payload.lng);
  const dropLm = matchLandmarkFromText(payload.drop_address) || HYDERABAD_LANDMARKS[3];
  const dist = Math.max(1.4, Number((haversineKm(pickupLm, dropLm) * 1.25).toFixed(1)));
  const booking = createStaticBooking({
    service_type: payload.service_type || 'bike',
    pickup_address: payload.pickup_address || pickupLm.name,
    pickup_lat: pickupLm.lat,
    pickup_lng: pickupLm.lng,
    drop_address: payload.drop_address || dropLm.name,
    drop_lat: dropLm.lat,
    drop_lng: dropLm.lng,
    distance_km: dist,
    estimated_duration_min: Math.max(8, Math.round(dist * 2.6)),
    estimated_fare: payload.estimated_fare || Math.round(25 + dist * 9),
    payment_method: 'upi',
  });
  return {
    booking_id: booking.id,
    id: booking.id,
    booking,
    message: `Booking #${booking.id} confirmed! Partner Raghu is assigned.`,
  };
}

export function runStaticImageAnalysis(fileName: string, _prompt?: string): Record<string, unknown> {
  const lower = fileName.toLowerCase();
  if (/biryani|food|dosa|meal|burger|pizza|thali|lunch|dinner/.test(lower)) {
    return {
      provider: 'smart-local',
      category: 'food',
      analysis:
        'Detected a freshly prepared meal photo. You can order similar Hyderabadi Biryani, South Indian tiffins, or bowls from our Food Delivery restaurants with 20–28 min delivery.',
      suggestions: ['Naaku biryani kavali', 'Affordable veg food under 30 min'],
    };
  }
  if (/veg|fruit|milk|tomato|mango|grocery|apple|banana/.test(lower)) {
    return {
      provider: 'smart-local',
      category: 'grocery',
      analysis:
        'Detected fresh grocery produce / essentials. Express 10–15 min Grocery Delivery is available from nearby Part-Timers Fresh stores.',
      suggestions: ['Order fresh milk & tomatoes', 'Show grocery essentials'],
    };
  }
  if (/phone|earbud|charger|watch|laptop|gadget|headphone/.test(lower)) {
    return {
      provider: 'smart-local',
      category: 'quick',
      analysis:
        'Detected electronics/gadget item. Check Quick Delivery for 15–20 min doorstep delivery or book a Fragile Parcel courier with OTP handoff.',
      suggestions: ['Book parcel pickup', 'Show quick delivery gadgets'],
    };
  }
  return {
    provider: 'smart-local',
    category: 'parcel',
    analysis:
      'Parcel photo verified: compact package suitable for two-wheeler courier with OTP-protected handoff. Toggle "Fragile" (+₹20) if it contains glass or electronics.',
    suggestions: ['Book a parcel pickup to Banjara Hills', 'Book a bike to Hyderabad railway station'],
  };
}

export function runStaticAssistant(
  role: UserRole,
  payload: {
    message: string;
    language?: string;
    preferred_language?: string;
    lat?: number;
    lng?: number;
  }
): Record<string, unknown> {
  const text = payload.message.trim();
  const lower = text.toLowerCase();
  const lang = detectLanguage(text, payload.preferred_language || payload.language);
  const pickupLm = resolveCurrentLandmark(payload.lat, payload.lng);

  if (role === 'worker') {
    if (lower.includes('bonus') || lower.includes('incentive') || lower.includes('200')) {
      return {
        provider: 'smart-local',
        language: lang,
        intent: 'incentive_status',
        reply:
          'You have completed **7 orders today**! Complete **3 more orders** to unlock the **₹200 Silver Slab bonus** (10 orders), and 8 more for the ₹350 Gold bonus. Sat & Sun orders also earn **1.5x weekend multiplier**.',
        tool_calls: [{ tool: 'get_worker_incentives' }],
        suggestions: ['Which nearby order should I accept?', 'Which route has less traffic?'],
      };
    }
    if (lower.includes('route') || lower.includes('traffic')) {
      return {
        provider: 'smart-local',
        language: lang,
        intent: 'route_advice',
        reply:
          '**Traffic-Smart Route Tip:** Banjara Hills Road No. 12 via Jubilee Hills Check Post is currently smooth (~14 min). Avoid Panjagutta junction during peak hours and use the Begumpet flyover bypass for Secunderabad trips.',
        tool_calls: [{ tool: 'check_traffic_routes' }],
        suggestions: ['Which nearby order should I accept?', 'Show my earnings today'],
      };
    }
    if (lower.includes('earning') || lower.includes('today') || lower.includes('wallet')) {
      return {
        provider: 'smart-local',
        language: lang,
        intent: 'worker_earnings',
        reply:
          "Today's earnings: **₹1,240** across 7 completed trips (₹3,680 available for instant UPI payout to `raghu@upi`). Weekly earnings stand at **₹8,420**.",
        tool_calls: [{ tool: 'get_worker_earnings' }],
        suggestions: ['How many more orders for my ₹200 bonus?', 'Which nearby order should I accept?'],
      };
    }
    return {
      provider: 'smart-local',
      language: lang,
      intent: 'nearby_orders',
      reply:
        '**Top Nearby Match:** Food Delivery from **Paradise Biryani House (Secunderabad)** to **Begumpet Metro Enclave** (4.6 km • **₹92 payout** • 1.2 km to pickup). Accept it to move closer to your ₹200 daily bonus!',
      tool_calls: [{ tool: 'scan_nearby_offers' }],
      suggestions: [
        'How many more orders for my ₹200 bonus?',
        'Which route has less traffic?',
        'Show my earnings today',
      ],
    };
  }

  if (role === 'admin') {
    if (lower.includes('pending') || lower.includes('verification')) {
      return {
        provider: 'smart-local',
        language: lang,
        intent: 'pending_verifications',
        reply:
          '**Verification Queue:** 3 partner applications awaiting KYC review (Driving License & Aadhaar masked check). Approved verified partner **Raghu** (`raghu@workon.ai`) is active across all 7 categories.',
        tool_calls: [{ tool: 'list_pending_kyc' }],
        suggestions: ['How many workers are online today?', 'How much incentive has been paid?'],
      };
    }
    if (lower.includes('online') || lower.includes('worker')) {
      return {
        provider: 'smart-local',
        language: lang,
        intent: 'admin_workers',
        reply:
          '**Live Fleet Status:** 18 partners online across Hyderabad (6 in Hitech City/Madhapur, 5 in Secunderabad, 4 in Banjara Hills, 3 in Gachibowli). Verified partner **Raghu** is active with a 4.9★ rating.',
        tool_calls: [{ tool: 'query_online_workers' }],
        suggestions: ['Show total completed bookings this week', 'Which area has highest demand?'],
      };
    }
    if (lower.includes('area') || lower.includes('demand') || lower.includes('hotspot')) {
      return {
        provider: 'smart-local',
        language: lang,
        intent: 'demand_hotspots',
        reply:
          '**Top Demand Hotspots:** 1) Hitech City & Madhapur (34% of ride/quick orders), 2) Secunderabad Railway Station (24% bike & biryani runs), 3) Banjara Hills & Jubilee Hills (21% car & veg food orders).',
        tool_calls: [{ tool: 'analyze_demand_zones' }],
        suggestions: ['Pending worker verification requests', 'Summarize customer complaints'],
      };
    }
    if (lower.includes('complaint') || lower.includes('review')) {
      return {
        provider: 'smart-local',
        language: lang,
        intent: 'complaints_summary',
        reply:
          '**Support Summary:** 2 open tickets (1 minor ETA delay, 1 coupon query). Average customer rating across completed orders is **4.78★**.',
        tool_calls: [{ tool: 'summarize_complaints' }],
        suggestions: ['How many workers are online today?', 'Show total completed bookings this week'],
      };
    }
    return {
      provider: 'smart-local',
      language: lang,
      intent: 'admin_analytics',
      reply:
        '**Weekly Platform Summary:** 876 completed bookings this week, **₹1,29,650** gross revenue, **₹18,400** partner incentives paid, and 98.4% on-time fulfillment.',
      tool_calls: [{ tool: 'get_admin_dashboard' }],
      suggestions: [
        'How many workers are online today?',
        'Which area has highest demand?',
        'Pending worker verification requests',
      ],
    };
  }

  // CUSTOMER ROLE
  // 1. Parcel intent
  if (lower.includes('parcel') || lower.includes('package') || lower.includes('courier')) {
    const dropLm = matchLandmarkFromText(text) || HYDERABAD_LANDMARKS[4];
    const dist = Math.max(1.5, Number((haversineKm(pickupLm, dropLm) * 1.2).toFixed(1)));
    const fare = Math.round(45 + dist * 10);
    const replyByLang = {
      en: `Prepared a **Parcel Courier** draft from **${pickupLm.name}** to **${dropLm.name}** (~${dist} km, **₹${fare}**). Tap **Confirm Booking** below to dispatch partner Raghu with OTP protection.`,
      te: `**${pickupLm.area}** నుండి **${dropLm.area}** వరకు **Parcel Pickup** సిద్ధంగా ఉంది (~${dist} km, **₹${fare}**). Confirm Booking నొక్కితే పార్టనర్ Raghu వస్తారు.`,
      hi: `**${pickupLm.area}** से **${dropLm.area}** के लिए **Parcel Pickup** तैयार है (~${dist} km, **₹${fare}**). नीचे Confirm Booking दबाएं।`,
    };
    return {
      provider: 'smart-local',
      language: lang,
      intent: 'parcel_delivery',
      reply: replyByLang[lang],
      tool_calls: [{ tool: 'create_booking_draft' }],
      booking_draft: {
        draft_id: `draft-${Date.now()}`,
        service_type: 'parcel',
        pickup_address: pickupLm.name,
        drop_address: dropLm.name,
        estimated_fare: fare,
        distance_km: dist,
        duration_min: Math.max(10, Math.round(dist * 2.5)),
        requires_confirmation: true,
      },
      suggestions: ['Book a bike to Hyderabad railway station', 'Naaku biryani kavali'],
    };
  }

  // 2. Ride booking intent (bike / auto / car)
  const isRide =
    lower.includes('bike') ||
    lower.includes('auto') ||
    lower.includes('car') ||
    lower.includes('cab') ||
    lower.includes('ride') ||
    lower.includes('taxi') ||
    lower.includes('station') ||
    lower.includes('vellali') ||
    lower.includes('velali') ||
    lower.includes('jaana') ||
    lower.includes('jana');

  if (isRide) {
    const vehicle: ServiceType = lower.includes('car') || lower.includes('cab')
      ? 'car'
      : lower.includes('auto')
        ? 'auto'
        : 'bike';

    const dropLm = matchLandmarkFromText(text) || HYDERABAD_LANDMARKS[3];
    const effectivePickup =
      pickupLm.name === dropLm.name
        ? HYDERABAD_LANDMARKS.find((l) => l.name !== dropLm.name) || HYDERABAD_LANDMARKS[0]
        : pickupLm;

    const dist = Math.max(1.5, Number((haversineKm(effectivePickup, dropLm) * 1.25).toFixed(1)));
    const rate = vehicle === 'car' ? { base: 60, perKm: 17 } : vehicle === 'auto' ? { base: 35, perKm: 12 } : { base: 25, perKm: 8 };
    const fare = Math.round(rate.base + dist * rate.perKm);
    const eta = Math.max(7, Math.round(dist * (vehicle === 'bike' ? 2.3 : 3.0)));
    const vehicleLabel = vehicle === 'car' ? 'Car AC' : vehicle === 'auto' ? 'Auto' : 'Bike Taxi';

    const replyByLang = {
      en: `Found a **${vehicleLabel}** from **${effectivePickup.name}** to **${dropLm.name}** (~${dist} km, ~${eta} min). Estimated fare is **₹${fare}**. Tap **Confirm Booking** to assign partner Raghu.`,
      te: `**${effectivePickup.area}** నుండి **${dropLm.area}** కి **${vehicleLabel}** సిద్ధంగా ఉంది (~${dist} km, ~${eta} నిమిషాలు, అంచనా ఛార్జీ **₹${fare}**). Confirm Booking నొక్కండి!`,
      hi: `**${effectivePickup.area}** से **${dropLm.area}** के लिए **${vehicleLabel}** तैयार है (~${dist} km, ~${eta} मिनट, अनुमानित किराया **₹${fare}**). Confirm Booking पर टैप करें।`,
    };

    return {
      provider: 'smart-local',
      language: lang,
      intent: 'book_ride',
      reply: replyByLang[lang],
      tool_calls: [{ tool: 'estimate_route_fare' }, { tool: 'create_booking_draft' }],
      booking_draft: {
        draft_id: `draft-${Date.now()}`,
        service_type: vehicle,
        pickup_address: effectivePickup.name,
        drop_address: dropLm.name,
        estimated_fare: fare,
        distance_km: dist,
        duration_min: eta,
        requires_confirmation: true,
      },
      suggestions: ['Mujhe Banjara Hills ke liye auto chahiye', 'Naaku biryani kavali, nearby restaurants chupinchu'],
    };
  }

  // 3. Food / Restaurant search intent
  const isFood =
    lower.includes('biryani') ||
    lower.includes('food') ||
    lower.includes('eat') ||
    lower.includes('veg') ||
    lower.includes('restaurant') ||
    lower.includes('dosa') ||
    lower.includes('tiffin') ||
    lower.includes('lunch') ||
    lower.includes('dinner') ||
    lower.includes('salad') ||
    lower.includes('khana') ||
    lower.includes('bhojanam');

  if (isFood) {
    const wantVeg = lower.includes('veg') || lower.includes('salad') || lower.includes('healthy') || lower.includes('dosa');
    const wantBiryani = lower.includes('biryani');

    const ranked: Restaurant[] = FALLBACK_RESTAURANTS.map((r) => ({
      ...r,
      name: cleanName(r.name),
      distance_km: Number(haversineKm(pickupLm, r).toFixed(1)),
    }))
      .filter((r) => {
        if (wantVeg) return Boolean(r.is_veg);
        if (wantBiryani) return r.cuisine.toLowerCase().includes('biryani');
        return true;
      })
      .sort((a, b) => (a.distance_km || 0) - (b.distance_km || 0));

    const list = ranked.length > 0 ? ranked : FALLBACK_RESTAURANTS.map((r) => ({ ...r, name: cleanName(r.name) }));
    const summaryLines = list
      .slice(0, 3)
      .map((r) => `• **${r.name}** (${r.rating}★ • ${r.delivery_time_min} min • ${r.distance_km ?? 2.5} km)`)
      .join('\n');

    const replyByLang = {
      en: `Here are the top nearby spots from **${pickupLm.area}**:\n${summaryLines}\n\nUse coupon **PARTTIMERS50** for ₹50 OFF!`,
      te: `**${pickupLm.area}** దగ్గర ఉన్న బెస్ట్ రెస్టారెంట్లు:\n${summaryLines}\n\n**PARTTIMERS50** కూపన్‌తో ₹50 తగ్గింపు పొందండి!`,
      hi: `**${pickupLm.area}** के पास के टॉप रेस्टोरेंट:\n${summaryLines}\n\n**PARTTIMERS50** कूपन से ₹50 की छूट पाएं!`,
    };

    return {
      provider: 'smart-local',
      language: lang,
      intent: 'food_search',
      reply: replyByLang[lang],
      tool_calls: [{ tool: 'search_nearby_restaurants' }],
      restaurants: list,
      suggestions: ['Affordable veg food under 30 min', 'Book a bike to Hyderabad railway station'],
    };
  }

  // 4. Grocery / Quick commerce intent
  if (
    lower.includes('milk') ||
    lower.includes('tomato') ||
    lower.includes('mango') ||
    lower.includes('grocery') ||
    lower.includes('fruit') ||
    lower.includes('veg') ||
    lower.includes('charger') ||
    lower.includes('earbud') ||
    lower.includes('quick')
  ) {
    const isQuick = lower.includes('charger') || lower.includes('earbud') || lower.includes('quick');
    const items = (isQuick ? FALLBACK_QUICK_PRODUCTS : FALLBACK_GROCERY_PRODUCTS)
      .slice(0, 3)
      .map((p) => `• **${cleanName(p.name)}** — ₹${p.price} (${p.delivery_time_min || 14} min)`)
      .join('\n');

    return {
      provider: 'smart-local',
      language: lang,
      intent: isQuick ? 'quick_delivery' : 'grocery_order',
      reply: `Available for fast delivery to **${pickupLm.area}**:\n${items}`,
      tool_calls: [{ tool: isQuick ? 'search_quick_products' : 'search_grocery_products' }],
      suggestions: ['Naaku biryani kavali', 'Book a bike to Hyderabad railway station'],
    };
  }

  // Default greeting / help
  const greetingByLang = {
    en: `Hi! I am your **Part-Timers Assistant** (active location: **${pickupLm.area}**). Tell me what you need — book a Bike/Auto/Car, find nearby Biryani or Veg meals, order 10-min Groceries, or send a Parcel.`,
    te: `నమస్కారం! నేను మీ **Part-Timers Assistant** (ప్రస్తుత లొకేషన్: **${pickupLm.area}**). బైక్/ఆటో బుక్ చేయడానికి, బిర్యానీ లేదా టిఫిన్ ఆర్డర్ చేయడానికి అడగండి!`,
    hi: `नमस्ते! मैं आपका **Part-Timers Assistant** हूँ (वर्तमान लोकेशन: **${pickupLm.area}**). बाइक/ऑटो बुक करने, खाना ऑर्डर करने या पार्सल भेजने के लिए लिखें या बोलें।`,
  };

  return {
    provider: 'smart-local',
    language: lang,
    intent: 'general_help',
    reply: greetingByLang[lang],
    suggestions: [
      'Book a bike to Hyderabad railway station',
      'Naaku biryani kavali, nearby restaurants chupinchu',
      'Mujhe Banjara Hills ke liye auto chahiye',
    ],
  };
}

export type StaticAIMessage = AIMessage;
