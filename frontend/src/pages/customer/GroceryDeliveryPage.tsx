import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  ShoppingBasket,
  Plus,
  Minus,
  Clock,
  Info,
} from 'lucide-react';
import { Button, Card, Badge, Alert, Toast } from '../../components/UI';
import { api, IS_STATIC_DEMO } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useSelectedLocation } from '../../lib/location';
import type { Product } from '../../types';
import { CustomerHeader } from './CustomerHeader';
import { FALLBACK_GROCERY_PRODUCTS, formatINR } from './customerData';

const CATEGORIES = ['All', 'Vegetables', 'Fruits', 'Dairy', 'Snacks', 'Household', 'Personal Care'];

export function GroceryDeliveryPage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth('customer');
  const { location } = useSelectedLocation();

  const [products, setProducts] = useState<Product[]>(FALLBACK_GROCERY_PRODUCTS);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<Record<number, { product: Product; qty: number }>>({});
  const [checkingOut, setCheckingOut] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    api
      .getProducts({ store_type: 'grocery' })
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
        p.category.toLowerCase().includes(q);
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
  const deliveryFee = subtotal > 0 ? (subtotal >= 199 ? 0 : 19) : 0;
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
        service_type: 'grocery',
        pickup_address: `Part-Timers Fresh Dark Store, ${location.area}`,
        pickup_lat: location.lat,
        pickup_lng: location.lng,
        drop_address: location.name,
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
      setToast(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setCheckingOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <CustomerHeader
        title="Grocery Delivery"
        subtitle="Instamart-style fresh veggies, fruits & daily essentials"
        rightSlot={
          <Badge variant="success">
            <Clock className="w-3 h-3" /> 10-15 min
          </Badge>
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        <Alert variant="info">
          <span className="inline-flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5" />
            <strong>Demo Catalogue:</strong> Sample grocery inventory & prices displayed for
            demonstration purposes.
          </span>
        </Alert>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search milk, tomatoes, snacks..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400/50"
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
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            {filtered.map((p) => {
              const qty = cart[p.id]?.qty || 0;
              return (
                <Card key={p.id} hover padding="sm" className="flex flex-col justify-between gap-3">
                  <div>
                    <div className="h-28 rounded-xl bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-slate-800 flex items-center justify-center relative mb-2.5 overflow-hidden">
                      {p.image_url ? (
                        <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" />
                      ) : (
                        <ShoppingBasket className="w-9 h-9 text-emerald-500/70" />
                      )}
                      {p.discount_pct && (
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold">
                          {p.discount_pct}% OFF
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">
                      {p.category}
                    </p>
                    <h3 className="font-bold text-xs sm:text-sm leading-snug line-clamp-2">{p.name}</h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">{p.unit || '1 pack'}</p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div>
                      <p className="font-black text-sm">{formatINR(p.price)}</p>
                      {p.mrp && (
                        <p className="text-[10px] text-slate-400 line-through">{formatINR(p.mrp)}</p>
                      )}
                    </div>
                    {qty === 0 ? (
                      <Button size="sm" variant="success" onClick={() => updateQty(p, 1)}>
                        <Plus className="w-3.5 h-3.5" /> Add
                      </Button>
                    ) : (
                      <div className="flex items-center gap-1.5 bg-emerald-600 text-white rounded-lg px-2 py-1 text-xs font-bold">
                        <button type="button" onClick={() => updateQty(p, -1)}>
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-4 text-center">{qty}</span>
                        <button type="button" onClick={() => updateQty(p, 1)}>
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          <div className="lg:col-span-4 lg:sticky lg:top-20">
            <Card className="space-y-4">
              <h3 className="font-extrabold text-base flex items-center gap-2">
                <ShoppingBasket className="w-5 h-5 text-emerald-500" />
                Grocery Basket ({cartItems.reduce((s, e) => s + e.qty, 0)})
              </h3>
              {cartItems.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  Use quick-add + buttons to build your basket.
                </p>
              ) : (
                <>
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {cartItems.map(({ product, qty }) => (
                      <div key={product.id} className="flex items-center justify-between text-xs gap-2">
                        <span className="font-semibold truncate flex-1">{product.name}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => updateQty(product, -1)}
                            className="p-0.5 rounded bg-slate-100 dark:bg-slate-800"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-4 text-center font-bold">{qty}</span>
                          <button
                            type="button"
                            onClick={() => updateQty(product, 1)}
                            className="p-0.5 rounded bg-slate-100 dark:bg-slate-800"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="font-bold w-12 text-right">{formatINR(product.price * qty)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Basket Total</span>
                      <span>{formatINR(subtotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Delivery</span>
                      <span>{deliveryFee === 0 ? 'FREE' : formatINR(deliveryFee)}</span>
                    </div>
                    <div className="flex justify-between text-sm font-black pt-2 border-t border-slate-200 dark:border-slate-800">
                      <span>To Pay</span>
                      <span>{formatINR(total)}</span>
                    </div>
                  </div>
                  <Button
                    fullWidth
                    variant="success"
                    size="lg"
                    loading={checkingOut}
                    onClick={() => void handleCheckout()}
                  >
                    Checkout Grocery • {formatINR(total)}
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
