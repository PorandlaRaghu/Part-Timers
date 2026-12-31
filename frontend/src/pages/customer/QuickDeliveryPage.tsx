import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Zap,
  Star,
  MapPin,
  Clock,
} from 'lucide-react';
import { Button, Card, Badge, Input, Toast } from '../../components/UI';
import { api, IS_STATIC_DEMO } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useSelectedLocation } from '../../lib/location';
import type { Product } from '../../types';
import { CustomerHeader } from './CustomerHeader';
import { FALLBACK_QUICK_PRODUCTS, formatINR } from './customerData';

const CATEGORIES = ['All', 'Electronics', 'Home', 'Fashion', 'Essentials', 'Gadgets'];

export function QuickDeliveryPage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth('customer');
  const { location } = useSelectedLocation();

  const [products, setProducts] = useState<Product[]>(FALLBACK_QUICK_PRODUCTS);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [address, setAddress] = useState(location.name);
  const [cart, setCart] = useState<Record<number, { product: Product; qty: number }>>({});
  const [checkingOut, setCheckingOut] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setAddress(location.name);
  }, [location]);

  useEffect(() => {
    api
      .getProducts({ store_type: 'quick' })
      .then((res) => {
        if (Array.isArray(res) && res.length > 0) setProducts(res);
      })
      .catch(() => {});
  }, []);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q);
      const matchCat = category === 'All' || p.category.toLowerCase() === category.toLowerCase();
      return matchSearch && matchCat;
    });
  }, [products, search, category]);

  const updateQty = (product: Product, delta: number) => {
    setCart((prev) => {
      const next = (prev[product.id]?.qty || 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[product.id];
        return copy;
      }
      return { ...prev, [product.id]: { product, qty: next } };
    });
  };

  const cartItems = Object.values(cart);
  const subtotal = cartItems.reduce((s, e) => s + e.product.price * e.qty, 0);
  const deliveryFee = subtotal > 0 ? (subtotal >= 499 ? 0 : 25) : 0;
  const total = subtotal + deliveryFee;

  const handleCheckout = async () => {
    if (!IS_STATIC_DEMO && !isAuthenticated) {
      navigate('/customer/login');
      return;
    }
    if (cartItems.length === 0) return;
    setCheckingOut(true);
    try {
      const booking = await api.createBooking({
        service_type: 'quick',
        pickup_address: `Part-Timers Quick Hub, ${location.area}`,
        pickup_lat: location.lat,
        pickup_lng: location.lng,
        drop_address: address,
        drop_lat: location.lat,
        drop_lng: location.lng,
        estimated_fare: total,
        payment_method: 'upi',
        items: cartItems.map((e) => ({
          id: e.product.id,
          name: e.product.name,
          quantity: e.qty,
          price: e.product.price,
        })),
      });
      navigate(`/customer/track/${booking.id}`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Order failed.');
    } finally {
      setCheckingOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <CustomerHeader
        title="Quick Product Delivery"
        subtitle="Flipkart Quick-style electronics, gadgets & essentials in ~20 min"
        rightSlot={<Badge variant="purple"><Zap className="w-3 h-3" /> Express 20m</Badge>}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search earbuds, chargers, home..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-violet-400/50"
            />
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                  category === c
                    ? 'bg-violet-600 text-white border-violet-600'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-violet-400'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Product Grid */}
          <div className="lg:col-span-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((p) => {
              const qty = cart[p.id]?.qty || 0;
              return (
                <Card key={p.id} hover padding="none" className="overflow-hidden flex flex-col">
                  <div className="h-36 bg-gradient-to-br from-violet-100 to-indigo-100 dark:from-violet-950/60 dark:to-slate-800 relative flex items-center justify-center">
                    {p.image_url ? (
                      <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" />
                    ) : (
                      <Zap className="w-10 h-10 text-violet-500/70" />
                    )}
                    {p.discount_pct && (
                      <Badge variant="success" className="absolute top-2.5 left-2.5">
                        {p.discount_pct}% OFF
                      </Badge>
                    )}
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-slate-900/70 text-white text-[10px] font-semibold inline-flex items-center gap-1">
                      <Clock className="w-2.5 h-2.5" /> {p.delivery_time_min || 18} min
                    </span>
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <p className="text-[10px] uppercase font-bold text-violet-600 dark:text-violet-400">
                        {p.category}
                      </p>
                      <h3 className="font-bold text-sm leading-snug line-clamp-2">{p.name}</h3>
                      {p.rating && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 mt-1">
                          <Star className="w-3 h-3 fill-current" /> {p.rating}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between pt-2">
                      <div>
                        <p className="text-base font-black">{formatINR(p.price)}</p>
                        {p.mrp && (
                          <p className="text-[10px] text-slate-400 line-through">{formatINR(p.mrp)}</p>
                        )}
                      </div>
                      {qty === 0 ? (
                        <Button size="sm" variant="secondary" onClick={() => updateQty(p, 1)}>
                          <Plus className="w-3.5 h-3.5" /> Add
                        </Button>
                      ) : (
                        <div className="flex items-center gap-2 bg-violet-600 text-white rounded-xl px-2 py-1 text-xs font-bold">
                          <button type="button" onClick={() => updateQty(p, -1)}>
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span>{qty}</span>
                          <button type="button" onClick={() => updateQty(p, 1)}>
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Cart Sidebar */}
          <div className="lg:col-span-4 lg:sticky lg:top-20">
            <Card className="space-y-4">
              <h3 className="font-extrabold text-base flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-violet-500" />
                Quick Cart ({cartItems.reduce((s, e) => s + e.qty, 0)})
              </h3>

              <Input
                label="Delivery Address"
                icon={<MapPin className="w-4 h-4 text-rose-500" />}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />

              {cartItems.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  Add gadgets or essentials for express doorstep delivery.
                </p>
              ) : (
                <>
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {cartItems.map(({ product, qty }) => (
                      <div key={product.id} className="flex items-center justify-between text-xs gap-2">
                        <span className="font-semibold truncate flex-1">{product.name}</span>
                        <span className="text-slate-500">×{qty}</span>
                        <span className="font-bold">{formatINR(product.price * qty)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Subtotal</span>
                      <span>{formatINR(subtotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Delivery</span>
                      <span>{deliveryFee === 0 ? 'FREE' : formatINR(deliveryFee)}</span>
                    </div>
                    <div className="flex justify-between text-sm font-black pt-2 border-t border-slate-200 dark:border-slate-800">
                      <span>Total</span>
                      <span>{formatINR(total)}</span>
                    </div>
                  </div>
                  <Button fullWidth size="lg" loading={checkingOut} onClick={() => void handleCheckout()}>
                    Order Now • {formatINR(total)}
                  </Button>
                </>
              )}
            </Card>
          </div>
        </div>
      </main>

      <Toast message={toast} type="error" onClose={() => setToast(null)} />
    </div>
  );
}
