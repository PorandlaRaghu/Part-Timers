import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Sparkles,
  Star,
  Clock,
  ShoppingBag,
  Plus,
  Minus,
  Tag,
  X,
  UtensilsCrossed,
  Leaf,
} from 'lucide-react';
import { Button, Card, Badge, Alert, EmptyState, Toast } from '../../components/UI';
import { api, IS_STATIC_DEMO } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useSelectedLocation } from '../../lib/location';
import type { MenuItem, Restaurant } from '../../types';
import { CustomerHeader } from './CustomerHeader';
import {
  FALLBACK_RESTAURANTS,
  formatINR,
  getRestaurantCostForTwo,
  haversineKm,
  resolveAssetUrl,
} from './customerData';

const CATEGORIES = ['All', 'Biryani', 'Veg', 'Fast Delivery', 'South Indian', 'Chinese', 'Pizza'];

const FALLBACK_MENU: MenuItem[] = [
  { id: 501, restaurant_id: 101, name: 'Hyderabadi Chicken Dum Biryani', description: 'Slow-cooked basmati rice with tender spiced chicken & raita', category: 'Biryani', price: 269, is_veg: false, is_available: true, is_bestseller: true, image_url: resolveAssetUrl('/images/food-chicken-biryani.jpg') },
  { id: 502, restaurant_id: 101, name: 'Mutton Zafrani Biryani', description: 'Saffron-infused royal mutton dum biryani with mirchi ka salan', category: 'Biryani', price: 349, is_veg: false, is_available: true, is_bestseller: true, image_url: resolveAssetUrl('/images/food-mutton-biryani.jpg') },
  { id: 503, restaurant_id: 101, name: 'Subz Nizami Biryani', description: 'Mixed vegetables layered with saffron rice & mint raita', category: 'Biryani', price: 219, is_veg: true, is_available: true, image_url: resolveAssetUrl('/images/food-veg-biryani.jpg') },
  { id: 504, restaurant_id: 101, name: 'Chicken 65 Starter', description: 'Crispy deep-fried spicy Hyderabadi chicken bites', category: 'Starters', price: 239, is_veg: false, is_available: true, is_bestseller: true, image_url: resolveAssetUrl('/images/food-chicken-65.jpg') },
  { id: 505, restaurant_id: 103, name: 'Ghee Karam Dosa', description: 'Crisp golden dosa smeared with spicy karam podi & desi ghee', category: 'Dosa', price: 129, is_veg: true, is_available: true, is_bestseller: true, image_url: resolveAssetUrl('/images/food-ghee-dosa.jpg') },
  { id: 506, restaurant_id: 103, name: 'Babai Idli (3 pcs)', description: 'Soft steamed idlis topped with butter and podi', category: 'Tiffins', price: 99, is_veg: true, is_available: true, image_url: resolveAssetUrl('/images/food-idli.jpg') },
  { id: 507, restaurant_id: 103, name: 'Paneer Butter Masala & 2 Butter Naan', description: 'Rich tomato cashew gravy with soft naan', category: 'Meals', price: 229, is_veg: true, is_available: true, image_url: resolveAssetUrl('/images/food-paneer-naan.jpg') },
  { id: 508, restaurant_id: 102, name: 'Special Chicken Fry Piece Biryani', description: 'Spicy fried chicken pieces on fragrant dum rice', category: 'Biryani', price: 259, is_veg: false, is_available: true, is_bestseller: true, image_url: resolveAssetUrl('/images/food-fry-biryani.jpg') },
  { id: 509, restaurant_id: 102, name: 'Paneer Biryani', description: 'Marinated cottage cheese dum biryani', category: 'Biryani', price: 229, is_veg: true, is_available: true, image_url: resolveAssetUrl('/images/food-paneer-biryani.jpg') },
  { id: 510, restaurant_id: 104, name: 'Protein Quinoa Burrito Bowl', description: 'Grilled paneer, black beans, salsa & guacamole', category: 'Bowls', price: 249, is_veg: true, is_available: true, is_bestseller: true, image_url: resolveAssetUrl('/images/food-quinoa-bowl.jpg') },
  { id: 511, restaurant_id: 104, name: 'Cold Pressed Mango Glow', description: 'Fresh seasonal mango & turmeric blend', category: 'Beverages', price: 119, is_veg: true, is_available: true, image_url: resolveAssetUrl('/images/food-mango-juice.jpg') },
];

export function FoodDeliveryPage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth('customer');
  const { location } = useSelectedLocation();

  const [restaurants, setRestaurants] = useState<Restaurant[]>(FALLBACK_RESTAURANTS);
  const [search, setSearch] = useState('');
  const [aiQuery, setAiQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [cart, setCart] = useState<Record<number, { item: MenuItem; qty: number }>>({});
  const [coupon, setCoupon] = useState('');
  const [discount, setDiscount] = useState(0);
  const [checkingOut, setCheckingOut] = useState(false);
  const [aiHint, setAiHint] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    api
      .getRestaurants()
      .then((res) => {
        if (Array.isArray(res) && res.length > 0) setRestaurants(res);
      })
      .catch(() => {});
  }, []);

  const filteredRestaurants = useMemo(() => {
    return restaurants
      .map((r) => ({
        ...r,
        name: r.name.replace(/\s*\(Demo\)\s*/gi, '').trim(),
        distance_km: Number(haversineKm(location, r).toFixed(1)),
      }))
      .filter((r) => {
        const q = search.trim().toLowerCase();
        const matchesSearch =
          !q ||
          r.name.toLowerCase().includes(q) ||
          r.cuisine.toLowerCase().includes(q) ||
          (r.area || '').toLowerCase().includes(q);
        if (!matchesSearch) return false;
        if (category === 'All') return true;
        if (category === 'Veg') return Boolean(r.is_veg);
        if (category === 'Fast Delivery') return r.delivery_time_min <= 30;
        return (
          r.cuisine.toLowerCase().includes(category.toLowerCase()) ||
          (r.tags || []).some((t) => t.toLowerCase().includes(category.toLowerCase()))
        );
      })
      .sort((a, b) => (a.distance_km ?? 99) - (b.distance_km ?? 99));
  }, [restaurants, search, category, location]);

  const openRestaurant = async (r: Restaurant) => {
    setSelectedRestaurant(r);
    try {
      const data = await api.getRestaurantMenu(r.id);
      if (data && Array.isArray(data.items) && data.items.length > 0) {
        setMenuItems(data.items);
      } else {
        const matched = FALLBACK_MENU.filter((m) => m.restaurant_id === r.id);
        setMenuItems(matched.length > 0 ? matched : FALLBACK_MENU.slice(0, 4));
      }
    } catch {
      const matched = FALLBACK_MENU.filter((m) => m.restaurant_id === r.id);
      setMenuItems(matched.length > 0 ? matched : FALLBACK_MENU.slice(0, 4));
    }
  };

  const handleAiFinder = (e: React.FormEvent) => {
    e.preventDefault();
    const q = aiQuery.trim().toLowerCase();
    if (!q) return;
    if (q.includes('biryani')) {
      setCategory('Biryani');
      setAiHint('Showing top-rated Biryani restaurants near you in Hyderabad.');
    } else if (q.includes('veg') || q.includes('affordable')) {
      setCategory('Veg');
      setAiHint('Showing affordable pure-veg options with fast delivery.');
    } else if (q.includes('pizza')) {
      setCategory('Pizza');
      setAiHint('Showing wood-fired pizza spots delivering under 30 min.');
    } else if (q.includes('fast') || q.includes('30')) {
      setCategory('Fast Delivery');
      setAiHint('Showing restaurants with ETA under 30 minutes.');
    } else {
      setSearch(aiQuery);
      setAiHint(`Showing food matching "${aiQuery}".`);
    }
  };

  const updateQty = (item: MenuItem, delta: number) => {
    setCart((prev) => {
      const cur = prev[item.id]?.qty || 0;
      const next = cur + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      }
      return { ...prev, [item.id]: { item, qty: next } };
    });
  };

  const cartEntries = Object.values(cart);
  const subtotal = cartEntries.reduce((sum, e) => sum + e.item.price * e.qty, 0);
  const deliveryFee = subtotal > 0 ? (subtotal >= 299 ? 0 : 29) : 0;
  const total = Math.max(0, subtotal + deliveryFee - discount);

  const applyCoupon = () => {
    const code = coupon.trim().toUpperCase();
    if ((code === 'PARTTIMERS50' || code === 'WORKON50') && subtotal >= 199) {
      setDiscount(50);
      setToast(`Coupon ${code} applied! ₹50 OFF.`);
    } else if (code === 'PARTTIMERS50' || code === 'WORKON50') {
      setToast(`Add items worth ₹199+ to apply ${code}.`);
    } else {
      setDiscount(0);
      setToast('Invalid coupon. Try PARTTIMERS50.');
    }
  };

  const handleCheckout = async () => {
    if (!IS_STATIC_DEMO && !isAuthenticated) {
      navigate('/customer/login');
      return;
    }
    if (cartEntries.length === 0) return;
    setCheckingOut(true);
    try {
      const booking = await api.createBooking({
        service_type: 'food',
        restaurant_id: selectedRestaurant?.id,
        restaurant_name: selectedRestaurant?.name,
        pickup_address: selectedRestaurant?.address || 'Banjara Hills, Hyderabad',
        pickup_lat: selectedRestaurant?.lat || 17.4225,
        pickup_lng: selectedRestaurant?.lng || 78.4426,
        drop_address: location.name,
        drop_lat: location.lat,
        drop_lng: location.lng,
        estimated_fare: total,
        discount_amount: discount,
        coupon_code: discount > 0 ? coupon.toUpperCase() : undefined,
        payment_method: 'upi',
        items: cartEntries.map((e) => ({
          id: e.item.id,
          name: e.item.name,
          quantity: e.qty,
          price: e.item.price,
        })),
      });
      navigate(`/customer/track/${booking.id}`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setCheckingOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <CustomerHeader
        title="Food Delivery"
        subtitle="Restaurants, biryani & fast meals delivered hot"
        rightSlot={
          cartEntries.length > 0 ? (
            <Badge variant="primary" size="md">
              <ShoppingBag className="w-3.5 h-3.5" />
              {cartEntries.reduce((s, e) => s + e.qty, 0)} • {formatINR(total)}
            </Badge>
          ) : undefined
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* AI Natural Language Restaurant Finder */}
        <Card className="bg-gradient-to-r from-rose-500/10 via-orange-500/10 to-amber-500/10 border-rose-200 dark:border-rose-500/30">
          <form onSubmit={handleAiFinder} className="flex flex-col sm:flex-row gap-2.5">
            <div className="flex-1 flex items-center gap-2 bg-white dark:bg-slate-900 rounded-xl px-3.5 py-2 border border-slate-200 dark:border-slate-700">
              <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
              <input
                value={aiQuery}
                onChange={(e) => setAiQuery(e.target.value)}
                placeholder='Food Finder: "Find best biryani restaurants near me" or "affordable vegetarian"'
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>
            <Button type="submit">Find Food</Button>
          </form>
          {aiHint && (
            <p className="text-xs font-medium text-rose-700 dark:text-rose-300 mt-2">{aiHint}</p>
          )}
        </Card>

        {/* Search & Category Chips */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search restaurants or cuisines..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400/50"
            />
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                  category === c
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* Layout: Restaurants Grid + Sticky Cart / Menu Drawer */}
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8">
            {filteredRestaurants.length === 0 ? (
              <EmptyState
                icon={<UtensilsCrossed className="w-7 h-7" />}
                title="No restaurants match your filters"
                description="Try clearing your search or selecting All categories."
                action={
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch('');
                      setCategory('All');
                    }}
                  >
                    Reset Filters
                  </Button>
                }
              />
            ) : (
              <div className="grid sm:grid-cols-2 gap-4">
                {filteredRestaurants.map((r) => (
                  <Card
                    key={r.id}
                    hover
                    padding="none"
                    onClick={() => void openRestaurant(r)}
                    className={`overflow-hidden cursor-pointer ${
                      selectedRestaurant?.id === r.id ? 'ring-2 ring-amber-400' : ''
                    }`}
                  >
                    <div className="h-40 bg-gradient-to-br from-rose-500/80 via-orange-400/80 to-amber-300/80 relative flex items-end p-3">
                      {r.image_url && (
                        <img src={r.image_url} alt={r.name} className="absolute inset-0 w-full h-full object-cover" />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
                      <div className="relative w-full flex items-center justify-between">
                        <span className="text-xs font-bold text-white bg-slate-900/60 px-2.5 py-0.5 rounded-full">
                          {r.offer_text || 'Fast Delivery'}
                        </span>
                        {r.is_veg && (
                          <Badge variant="success">
                            <Leaf className="w-3 h-3" /> Veg
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-base leading-snug">{r.name}</h3>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-xs font-bold shrink-0">
                          <Star className="w-3 h-3 fill-current" />
                          {r.rating.toFixed(1)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{r.cuisine}</p>
                      <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-amber-500" />
                          {r.delivery_time_min} min
                        </span>
                        <span>{r.distance_km ? `${r.distance_km} km` : r.area || 'Nearby'}</span>
                        {getRestaurantCostForTwo(r) > 0 && (
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {formatINR(getRestaurantCostForTwo(r))} for 2
                          </span>
                        )}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}

            {/* Inline Menu Section for Selected Restaurant */}
            {selectedRestaurant && (
              <Card className="mt-6 space-y-4">
                <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <h2 className="text-lg font-extrabold">{selectedRestaurant.name} — Menu</h2>
                    <p className="text-xs text-slate-500">{selectedRestaurant.address}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedRestaurant(null)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3">
                  {menuItems.map((item) => {
                    const qty = cart[item.id]?.qty || 0;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-4 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          {item.image_url ? (
                            <img
                              src={item.image_url}
                              alt={item.name}
                              loading="lazy"
                              className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover shrink-0 border border-slate-200/70 dark:border-slate-700"
                            />
                          ) : (
                            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center shrink-0 border border-amber-200/60 dark:border-amber-500/20">
                              <UtensilsCrossed className="w-6 h-6 text-amber-500" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                  item.is_veg ? 'bg-emerald-500' : 'bg-rose-500'
                                }`}
                              />
                              <p className="font-bold text-sm truncate">{item.name}</p>
                              {item.is_bestseller && <Badge variant="primary">Bestseller</Badge>}
                            </div>
                            {item.description && (
                              <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                                {item.description}
                              </p>
                            )}
                            <p className="text-sm font-extrabold mt-1">{formatINR(item.price)}</p>
                          </div>
                        </div>
                        <div className="shrink-0">
                          {qty === 0 ? (
                            <Button size="sm" variant="outline" onClick={() => updateQty(item, 1)}>
                              <Plus className="w-3.5 h-3.5" /> Add
                            </Button>
                          ) : (
                            <div className="flex items-center gap-2 bg-amber-400 text-slate-950 rounded-xl px-2 py-1 font-bold text-xs">
                              <button type="button" onClick={() => updateQty(item, -1)}>
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-4 text-center">{qty}</span>
                              <button type="button" onClick={() => updateQty(item, 1)}>
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}
          </div>

          {/* Sticky Cart Sidebar */}
          <div className="lg:col-span-4 lg:sticky lg:top-20">
            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-base flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-amber-500" />
                  Your Food Cart
                </h3>
                {cartEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCart({})}
                    className="text-xs text-rose-600 font-semibold hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>

              {cartEntries.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  Tap any restaurant card to browse the menu and add dishes.
                </p>
              ) : (
                <>
                  <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                    {cartEntries.map(({ item, qty }) => (
                      <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-bold truncate">{item.name}</p>
                          <p className="text-slate-500">{formatINR(item.price)} × {qty}</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateQty(item, -1)}
                            className="p-1 rounded bg-slate-100 dark:bg-slate-800"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-bold w-4 text-center">{qty}</span>
                          <button
                            type="button"
                            onClick={() => updateQty(item, 1)}
                            className="p-1 rounded bg-slate-100 dark:bg-slate-800"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Coupon */}
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        value={coupon}
                        onChange={(e) => setCoupon(e.target.value)}
                        placeholder="Coupon: PARTTIMERS50"
                        className="w-full pl-8 pr-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs uppercase"
                      />
                    </div>
                    <Button size="sm" variant="outline" onClick={applyCoupon}>
                      Apply
                    </Button>
                  </div>

                  <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Item Total</span>
                      <span className="font-semibold">{formatINR(subtotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Delivery Fee</span>
                      <span className="font-semibold">
                        {deliveryFee === 0 ? 'FREE' : formatINR(deliveryFee)}
                      </span>
                    </div>
                    {discount > 0 && (
                      <div className="flex justify-between text-emerald-600 font-semibold">
                        <span>Coupon Discount</span>
                        <span>-{formatINR(discount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-black pt-2 border-t border-slate-200 dark:border-slate-800">
                      <span>To Pay</span>
                      <span>{formatINR(total)}</span>
                    </div>
                  </div>

                  <Button fullWidth size="lg" loading={checkingOut} onClick={() => void handleCheckout()}>
                    Place Food Order • {formatINR(total)}
                  </Button>
                </>
              )}
            </Card>
            <Alert variant="info" className="mt-3">
              Demo tip: Use coupon <strong>PARTTIMERS50</strong> for ₹50 off orders ₹199+.
            </Alert>
          </div>
        </div>
      </main>

      <Toast message={toast} type="success" onClose={() => setToast(null)} />
    </div>
  );
}
