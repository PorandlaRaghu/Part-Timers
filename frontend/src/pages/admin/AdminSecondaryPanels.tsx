import React, { useEffect, useState } from 'react';
import {
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Cpu,
  Download,
  Save,
  Star,
  Store,
  ShoppingBasket,
  RotateCcw,
  Settings2,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { api } from '../../lib/api';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  StatCard,
} from '../../components/UI';
import type { Restaurant, Product } from '../../types';
import {
  type AdminAISettingsResponse,
  type AdminAIUsageResponse,
  type AdminComplaintData,
  type AdminIncentiveRow,
  type AdminInsuranceData,
  type AdminPaymentRow,
  type AdminPlatformSetting,
  type AdminDashboardPayload,
  exportRowsToCSV,
  formatDateTime,
  formatINR,
  statusBadgeVariant,
} from './adminData';

type ToastFn = (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;

/* -------------------------------------------------------------------------- */
/*  Catalog: Restaurants & Products                                           */
/* -------------------------------------------------------------------------- */
export function AdminCatalogPanel({ showToast }: { showToast: ToastFn }) {
  const [tab, setTab] = useState<'restaurants' | 'products'>('restaurants');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  const [showAddRest, setShowAddRest] = useState(false);
  const [restForm, setRestForm] = useState({
    name: '',
    cuisine: 'Hyderabadi, Biryani',
    category: 'Biryani',
    area: 'Madhapur',
    address: '',
    delivery_time_min: 25,
    avg_price_for_two: 450,
    is_pure_veg: false,
  });

  const [showAddProd, setShowAddProd] = useState(false);
  const [prodForm, setProdForm] = useState({
    sku: '',
    name: '',
    store_type: 'grocery',
    category: 'Fresh Produce',
    unit: '500g',
    price: 99,
    mrp: 120,
    stock_qty: 40,
    delivery_time_min: 15,
  });

  const load = async () => {
    setLoading(true);
    try {
      const [r, p] = await Promise.all([
        api.getRestaurants().catch(() => []),
        api.getProducts().catch(() => []),
      ]);
      setRestaurants(Array.isArray(r) ? r : []);
      setProducts(Array.isArray(p) ? p : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreateRestaurant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restForm.name.trim() || !restForm.address.trim()) {
      showToast('Restaurant name and address are required.', 'warning');
      return;
    }
    try {
      await api.post('/api/admin/restaurants', restForm, 'admin');
      showToast('Restaurant added successfully.', 'success');
      setShowAddRest(false);
      setRestForm({
        name: '',
        cuisine: 'Hyderabadi, Biryani',
        category: 'Biryani',
        area: 'Madhapur',
        address: '',
        delivery_time_min: 25,
        avg_price_for_two: 450,
        is_pure_veg: false,
      });
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create restaurant', 'error');
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodForm.sku.trim() || !prodForm.name.trim()) {
      showToast('SKU and product name are required.', 'warning');
      return;
    }
    try {
      await api.post('/api/admin/products', prodForm, 'admin');
      showToast('Product added successfully.', 'success');
      setShowAddProd(false);
      setProdForm({
        sku: '',
        name: '',
        store_type: 'grocery',
        category: 'Fresh Produce',
        unit: '500g',
        price: 99,
        mrp: 120,
        stock_qty: 40,
        delivery_time_min: 15,
      });
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create product', 'error');
    }
  };

  const filteredRestaurants = restaurants.filter(
    (r) =>
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      (r.cuisine || '').toLowerCase().includes(search.toLowerCase()) ||
      (r.area || '').toLowerCase().includes(search.toLowerCase())
  );

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.category || '').toLowerCase().includes(search.toLowerCase()) ||
      (p.store_type || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
          <button
            onClick={() => setTab('restaurants')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              tab === 'restaurants'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Store className="w-3.5 h-3.5" />
            Restaurants ({restaurants.length})
          </button>
          <button
            onClick={() => setTab('products')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              tab === 'products'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <ShoppingBasket className="w-3.5 h-3.5" />
            Quick & Groceries ({products.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Input
            placeholder="Search catalog..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-52 py-2"
          />
          <Button variant="outline" size="sm" onClick={() => void load()} loading={loading}>
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
          {tab === 'restaurants' ? (
            <Button variant="primary" size="sm" onClick={() => setShowAddRest(true)}>
              <Plus className="w-4 h-4" />
              Add Restaurant
            </Button>
          ) : (
            <Button variant="primary" size="sm" onClick={() => setShowAddProd(true)}>
              <Plus className="w-4 h-4" />
              Add Product
            </Button>
          )}
        </div>
      </div>

      {tab === 'restaurants' ? (
        <Card padding="none" className="overflow-hidden">
          {filteredRestaurants.length === 0 ? (
            <EmptyState
              icon={<Store className="w-7 h-7" />}
              title="No restaurants found"
              description="Add partner restaurants so customers can order food."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Restaurant</th>
                    <th className="px-4 py-3">Cuisine</th>
                    <th className="px-4 py-3">Area</th>
                    <th className="px-4 py-3">ETA</th>
                    <th className="px-4 py-3">Rating</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRestaurants.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                        {r.name}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{r.cuisine}</td>
                      <td className="px-4 py-3 text-slate-500">{r.area || 'Hyderabad'}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {r.delivery_time_min} min
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-500">
                          <Star className="w-3.5 h-3.5 fill-amber-400" />
                          {r.rating?.toFixed(1) || '4.2'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={r.is_veg ? 'success' : 'default'}>
                          {r.is_veg ? 'Pure Veg' : 'Veg & Non-Veg'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={r.is_open === false ? 'danger' : 'success'}>
                          {r.is_open === false ? 'Closed' : 'Open'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden">
          {filteredProducts.length === 0 ? (
            <EmptyState
              icon={<ShoppingBasket className="w-7 h-7" />}
              title="No products found"
              description="Add quick commerce and grocery SKUs to populate the customer store."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Store</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Unit</th>
                    <th className="px-4 py-3">Price / MRP</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                        {p.name}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={p.store_type === 'quick' ? 'purple' : 'success'}>
                          {p.store_type}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{p.category}</td>
                      <td className="px-4 py-3 text-slate-500">{p.unit || '1 pc'}</td>
                      <td className="px-4 py-3 font-semibold">
                        {formatINR(p.price)}{' '}
                        {p.mrp && p.mrp > p.price && (
                          <span className="text-xs text-slate-400 line-through ml-1">
                            {formatINR(p.mrp)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {p.stock ?? 0}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={p.is_available === false ? 'danger' : 'success'}>
                          {p.is_available === false ? 'Out of Stock' : 'Available'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Add Restaurant Modal */}
      <Modal
        open={showAddRest}
        onClose={() => setShowAddRest(false)}
        title="Add Partner Restaurant"
        subtitle="New restaurant appears immediately in the Customer Food Delivery feed."
      >
        <form onSubmit={handleCreateRestaurant} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Input
              label="Name"
              value={restForm.name}
              onChange={(e) => setRestForm({ ...restForm, name: e.target.value })}
              placeholder="Deccan Spice House"
            />
            <Input
              label="Area"
              value={restForm.area}
              onChange={(e) => setRestForm({ ...restForm, area: e.target.value })}
              placeholder="Madhapur"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Input
              label="Cuisine"
              value={restForm.cuisine}
              onChange={(e) => setRestForm({ ...restForm, cuisine: e.target.value })}
            />
            <Input
              label="Category"
              value={restForm.category}
              onChange={(e) => setRestForm({ ...restForm, category: e.target.value })}
            />
          </div>
          <Input
            label="Full Address"
            value={restForm.address}
            onChange={(e) => setRestForm({ ...restForm, address: e.target.value })}
            placeholder="Road No 36, Jubilee Hills, Hyderabad"
          />
          <div className="grid sm:grid-cols-2 gap-3">
            <Input
              label="Delivery Time (min)"
              type="number"
              value={restForm.delivery_time_min}
              onChange={(e) =>
                setRestForm({ ...restForm, delivery_time_min: Number(e.target.value) })
              }
            />
            <Input
              label="Avg Price for Two (₹)"
              type="number"
              value={restForm.avg_price_for_two}
              onChange={(e) =>
                setRestForm({ ...restForm, avg_price_for_two: Number(e.target.value) })
              }
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={restForm.is_pure_veg}
              onChange={(e) => setRestForm({ ...restForm, is_pure_veg: e.target.checked })}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            Pure Vegetarian Restaurant
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowAddRest(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Create Restaurant
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Product Modal */}
      <Modal
        open={showAddProd}
        onClose={() => setShowAddProd(false)}
        title="Add Quick / Grocery Product"
        subtitle="Add an SKU to Blinkit-style Quick Delivery or Grocery catalog."
      >
        <form onSubmit={handleCreateProduct} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Input
              label="SKU"
              value={prodForm.sku}
              onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })}
              placeholder="GRO-VEG-009"
            />
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Store Type
              </label>
              <select
                value={prodForm.store_type}
                onChange={(e) => setProdForm({ ...prodForm, store_type: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
              >
                <option value="grocery">Grocery</option>
                <option value="quick">Quick Delivery</option>
              </select>
            </div>
          </div>
          <Input
            label="Product Name"
            value={prodForm.name}
            onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
            placeholder="Organic Tomatoes"
          />
          <div className="grid sm:grid-cols-2 gap-3">
            <Input
              label="Category"
              value={prodForm.category}
              onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })}
            />
            <Input
              label="Unit"
              value={prodForm.unit}
              onChange={(e) => setProdForm({ ...prodForm, unit: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Price (₹)"
              type="number"
              value={prodForm.price}
              onChange={(e) => setProdForm({ ...prodForm, price: Number(e.target.value) })}
            />
            <Input
              label="MRP (₹)"
              type="number"
              value={prodForm.mrp}
              onChange={(e) => setProdForm({ ...prodForm, mrp: Number(e.target.value) })}
            />
            <Input
              label="Stock Qty"
              type="number"
              value={prodForm.stock_qty}
              onChange={(e) => setProdForm({ ...prodForm, stock_qty: Number(e.target.value) })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowAddProd(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Create Product
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Incentives & Weekend Multipliers                                          */
/* -------------------------------------------------------------------------- */
export function AdminIncentivesPanel({ showToast }: { showToast: ToastFn }) {
  const [items, setItems] = useState<AdminIncentiveRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<number | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.get<AdminIncentiveRow[]>('/api/admin/incentives', 'admin');
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load incentives', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const updateField = (id: number, field: keyof AdminIncentiveRow, value: unknown) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, [field]: value } : it)));
  };

  const handleSave = async (row: AdminIncentiveRow) => {
    setSavingId(row.id);
    try {
      await api.put(
        `/api/admin/incentives/${row.id}`,
        {
          title: row.title,
          min_orders: Number(row.min_orders),
          max_orders: row.max_orders ? Number(row.max_orders) : null,
          bonus_amount: Number(row.bonus_amount),
          multiplier: Number(row.multiplier),
          is_active: row.is_active,
        },
        'admin'
      );
      showToast(`Saved "${row.title}"`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update incentive', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const slabs = items.filter((i) => i.incentive_type === 'daily_slab');
  const weekends = items.filter((i) => i.incentive_type !== 'daily_slab');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            Daily Incentive Slabs & Weekend Multipliers
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure partner bonuses (5-9 orders, 10=₹200, 15=₹350, 20=₹500) and Fri/Sat/Sun boosts.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} loading={loading}>
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </Button>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-slate-900 dark:text-white">Daily Order Slabs</h4>
            <Badge variant="primary">{slabs.length} slabs</Badge>
          </div>
          {slabs.length === 0 ? (
            <EmptyState title="No daily slabs configured" />
          ) : (
            <div className="space-y-3">
              {slabs.map((row) => (
                <div
                  key={row.id}
                  className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900 dark:text-white">
                      {row.title}
                    </span>
                    <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={row.is_active}
                        onChange={(e) => updateField(row.id, 'is_active', e.target.checked)}
                      />
                      Active
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Input
                      label="Min Orders"
                      type="number"
                      value={row.min_orders}
                      onChange={(e) => updateField(row.id, 'min_orders', Number(e.target.value))}
                    />
                    <Input
                      label="Max Orders"
                      type="number"
                      value={row.max_orders ?? ''}
                      onChange={(e) =>
                        updateField(
                          row.id,
                          'max_orders',
                          e.target.value ? Number(e.target.value) : null
                        )
                      }
                    />
                    <Input
                      label="Bonus (₹)"
                      type="number"
                      value={row.bonus_amount}
                      onChange={(e) => updateField(row.id, 'bonus_amount', Number(e.target.value))}
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      variant="primary"
                      loading={savingId === row.id}
                      onClick={() => void handleSave(row)}
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save Slab
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-slate-900 dark:text-white">Weekend Bonus Multipliers</h4>
            <Badge variant="success">Fri / Sat / Sun</Badge>
          </div>
          {weekends.length === 0 ? (
            <EmptyState title="No weekend multipliers configured" />
          ) : (
            <div className="space-y-3">
              {weekends.map((row) => (
                <div
                  key={row.id}
                  className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm text-slate-900 dark:text-white">
                        {row.title}
                      </p>
                      <p className="text-xs text-slate-500 capitalize">
                        Day: {row.day_of_week || 'Weekend'}
                      </p>
                    </div>
                    <Badge variant={row.is_active ? 'success' : 'default'}>
                      {row.multiplier}x Boost
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-3 items-end">
                    <Input
                      label="Multiplier (e.g. 1.5)"
                      type="number"
                      step="0.1"
                      value={row.multiplier}
                      onChange={(e) => updateField(row.id, 'multiplier', Number(e.target.value))}
                    />
                    <Button
                      size="sm"
                      variant="primary"
                      loading={savingId === row.id}
                      onClick={() => void handleSave(row)}
                    >
                      <Save className="w-3.5 h-3.5" />
                      Update Multiplier
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Insurance & Accident SOS Reports                                          */
/* -------------------------------------------------------------------------- */
export function AdminInsurancePanel({ showToast }: { showToast: ToastFn }) {
  const [subTab, setSubTab] = useState<'accidents' | 'claims' | 'policies'>('accidents');
  const [data, setData] = useState<AdminInsuranceData>({
    policies: [],
    claims: [],
    accident_reports: [],
  });
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get<AdminInsuranceData>('/api/admin/insurance', 'admin');
      setData(res || { policies: [], claims: [], accident_reports: [] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load insurance data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const updateClaimStatus = async (claimId: number, status: string, amount?: number) => {
    try {
      await api.put(
        `/api/admin/insurance/claims/${claimId}`,
        { status, approved_amount: amount, admin_note: `Updated to ${status} by admin` },
        'admin'
      );
      showToast(`Claim marked as ${status}.`, 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update claim', 'error');
    }
  };

  const updateAccidentStatus = async (reportId: number, status: string) => {
    try {
      await api.put(
        `/api/admin/insurance/accidents/${reportId}`,
        { status, admin_note: `Status updated to ${status} by admin command center.` },
        'admin'
      );
      showToast(`Accident report marked as ${status}.`, 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update report', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
          {[
            { id: 'accidents', label: `SOS Accidents (${data.accident_reports.length})` },
            { id: 'claims', label: `Claims (${data.claims.length})` },
            { id: 'policies', label: `Policies (${data.policies.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id as 'accidents' | 'claims' | 'policies')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                subTab === t.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} loading={loading}>
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </Button>
      </div>

      {subTab === 'accidents' && (
        <div className="space-y-3">
          {data.accident_reports.length === 0 ? (
            <Card>
              <EmptyState
                icon={<ShieldCheck className="w-7 h-7" />}
                title="No active SOS accident reports"
                description="Emergency incident submissions from customers and partners appear here instantly."
              />
            </Card>
          ) : (
            data.accident_reports.map((rep) => (
              <Card key={rep.id} className="space-y-3 border-l-4 border-l-rose-500">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-rose-500" />
                      <span className="font-bold text-slate-900 dark:text-white">
                        {rep.report_code}
                      </span>
                      <Badge variant={statusBadgeVariant(rep.severity)}>{rep.severity}</Badge>
                      {rep.sos_triggered && <Badge variant="danger">SOS Triggered</Badge>}
                      <Badge variant={statusBadgeVariant(rep.status)}>{rep.status}</Badge>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {rep.location_text || 'Location not specified'} • {formatDateTime(rep.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {rep.status !== 'investigating' && rep.status !== 'resolved' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void updateAccidentStatus(rep.id, 'investigating')}
                      >
                        Mark Investigating
                      </Button>
                    )}
                    {rep.status !== 'resolved' && (
                      <Button
                        size="sm"
                        variant="success"
                        onClick={() => void updateAccidentStatus(rep.id, 'resolved')}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Resolve
                      </Button>
                    )}
                  </div>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300">{rep.description}</p>
                {rep.photo_path && (
                  <p className="text-xs text-sky-500 font-mono">
                    Incident photo attached: {rep.photo_path}
                  </p>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      {subTab === 'claims' && (
        <Card padding="none" className="overflow-hidden">
          {data.claims.length === 0 ? (
            <EmptyState title="No insurance claims filed" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Claim Code</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Claimed</th>
                    <th className="px-4 py-3">Approved</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.claims.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-mono font-semibold">{c.claim_code}</td>
                      <td className="px-4 py-3 capitalize">{c.claim_type}</td>
                      <td className="px-4 py-3">{formatINR(c.claimed_amount)}</td>
                      <td className="px-4 py-3">{formatINR(c.approved_amount)}</td>
                      <td className="px-4 py-3">
                        <Badge variant={statusBadgeVariant(c.status)}>{c.status}</Badge>
                      </td>
                      <td className="px-4 py-3 flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="success"
                          onClick={() => void updateClaimStatus(c.id, 'approved', c.claimed_amount)}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => void updateClaimStatus(c.id, 'rejected', 0)}
                        >
                          Reject
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {subTab === 'policies' && (
        <Card padding="none" className="overflow-hidden">
          {data.policies.length === 0 ? (
            <EmptyState title="No policies configured" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Policy #</th>
                    <th className="px-4 py-3">Plan</th>
                    <th className="px-4 py-3">Holder</th>
                    <th className="px-4 py-3">Coverage</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.policies.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-mono font-semibold">{p.policy_number}</td>
                      <td className="px-4 py-3 font-medium">{p.plan_name}</td>
                      <td className="px-4 py-3 capitalize">{p.holder_type}</td>
                      <td className="px-4 py-3 font-semibold">{formatINR(p.coverage_amount)}</td>
                      <td className="px-4 py-3">
                        <Badge variant={statusBadgeVariant(p.status)}>{p.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Payments & Refunds                                                        */
/* -------------------------------------------------------------------------- */
export function AdminPaymentsPanel({ showToast }: { showToast: ToastFn }) {
  const [payments, setPayments] = useState<AdminPaymentRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.get<AdminPaymentRow[]>('/api/admin/payments', 'admin');
      setPayments(Array.isArray(data) ? data : []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load payments', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleRefund = async (id: number) => {
    try {
      await api.post(`/api/admin/payments/${id}/refund`, {}, 'admin');
      showToast(`Payment #${id} refunded successfully.`, 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Refund failed', 'error');
    }
  };

  const filtered = payments.filter((p) => {
    const q = search.toLowerCase();
    return (
      String(p.id).includes(q) ||
      (p.method || '').toLowerCase().includes(q) ||
      (p.status || '').toLowerCase().includes(q) ||
      (p.gateway_payment_id || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input
          placeholder="Search by ID, method, status..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-64"
        />
        <Button variant="outline" size="sm" onClick={() => void load()} loading={loading}>
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </Button>
      </div>

      <Card padding="none" className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState title="No transactions found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Txn ID</th>
                  <th className="px-4 py-3">Booking</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-semibold">#{p.id}</td>
                    <td className="px-4 py-3">{p.booking_id ? `#${p.booking_id}` : '—'}</td>
                    <td className="px-4 py-3 font-bold">{formatINR(p.amount)}</td>
                    <td className="px-4 py-3 uppercase text-xs font-semibold">{p.method}</td>
                    <td className="px-4 py-3 capitalize text-xs">{p.payment_type || 'booking'}</td>
                    <td className="px-4 py-3">
                      <Badge variant={statusBadgeVariant(p.status)}>{p.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(p.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      {p.status !== 'refunded' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleRefund(p.id)}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Refund
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-400">Refunded</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Complaints & Reviews                                                      */
/* -------------------------------------------------------------------------- */
export function AdminComplaintsPanel({ showToast }: { showToast: ToastFn }) {
  const [subTab, setSubTab] = useState<'complaints' | 'reviews'>('complaints');
  const [data, setData] = useState<AdminComplaintData>({ complaints: [], reviews: [] });
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get<AdminComplaintData>('/api/admin/complaints', 'admin');
      setData(res || { complaints: [], reviews: [] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load complaints', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleResolve = async (id: number, status: string) => {
    try {
      await api.put(
        `/api/admin/complaints/${id}`,
        { status, resolution_note: 'Reviewed and resolved by Part-Timers Admin.' },
        'admin'
      );
      showToast(`Complaint marked ${status}.`, 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update complaint', 'error');
    }
  };

  const avgRating =
    data.reviews.length > 0
      ? (data.reviews.reduce((acc, r) => acc + Number(r.rating || 0), 0) / data.reviews.length).toFixed(2)
      : '—';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
          <button
            onClick={() => setSubTab('complaints')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
              subTab === 'complaints'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Complaints ({data.complaints.length})
          </button>
          <button
            onClick={() => setSubTab('reviews')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
              subTab === 'reviews'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Reviews ({data.reviews.length}) • Avg {avgRating}★
          </button>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} loading={loading}>
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </Button>
      </div>

      {subTab === 'complaints' ? (
        <div className="space-y-3">
          {data.complaints.length === 0 ? (
            <Card>
              <EmptyState title="No complaints logged" />
            </Card>
          ) : (
            data.complaints.map((c) => (
              <Card key={c.id} className="space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-amber-500">
                        {c.ticket_code}
                      </span>
                      <Badge variant="info">{c.user_role}</Badge>
                      <Badge variant={statusBadgeVariant(c.priority)}>{c.priority}</Badge>
                      <Badge variant={statusBadgeVariant(c.status)}>{c.status}</Badge>
                    </div>
                    <h4 className="font-bold text-slate-900 dark:text-white mt-1">{c.subject}</h4>
                  </div>
                  {c.status !== 'resolved' && (
                    <Button
                      size="sm"
                      variant="success"
                      onClick={() => void handleResolve(c.id, 'resolved')}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Resolve
                    </Button>
                  )}
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300">{c.description}</p>
                <p className="text-xs text-slate-500">
                  Category: {c.category} • {formatDateTime(c.created_at)}
                </p>
              </Card>
            ))
          )}
        </div>
      ) : (
        <Card padding="none" className="overflow-hidden">
          {data.reviews.length === 0 ? (
            <EmptyState title="No reviews submitted yet" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Booking</th>
                    <th className="px-4 py-3">Target</th>
                    <th className="px-4 py-3">Rating</th>
                    <th className="px-4 py-3">Comment</th>
                    <th className="px-4 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.reviews.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-mono">{r.booking_id ? `#${r.booking_id}` : '—'}</td>
                      <td className="px-4 py-3 capitalize">{r.target_type}</td>
                      <td className="px-4 py-3 font-bold text-amber-500">{r.rating} ★</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {r.comment || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDateTime(r.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  AI Provider Settings & Monitoring (Zero Secret Key Exposure)              */
/* -------------------------------------------------------------------------- */
export function AdminAISettingsPanel({ showToast }: { showToast: ToastFn }) {
  const [settings, setSettings] = useState<AdminAISettingsResponse>({
    default_provider: 'gemini',
    fallback_provider: 'openai',
    gemini_enabled: true,
    openai_enabled: true,
    gemini_model: 'gemini-2.0-flash',
    openai_model: 'gpt-4o-mini',
    rate_limit_per_min: 30,
    supported_languages: ['en', 'te', 'hi'],
    allow_sandbox_fallback: true,
  });
  const [usage, setUsage] = useState<AdminAIUsageResponse>({
    summary: { total_requests: 0, total_tokens: 0, estimated_cost_usd: 0, error_count: 0 },
    by_provider: [],
    recent_logs: [],
    error_logs: [],
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [cfg, usg] = await Promise.all([
        api.get<AdminAISettingsResponse>('/api/ai/admin/settings', 'admin'),
        api.get<AdminAIUsageResponse>('/api/ai/admin/usage?limit=30', 'admin'),
      ]);
      if (cfg) {
        setSettings((prev) => ({
          ...prev,
          ...cfg,
          supported_languages: cfg.supported_languages || prev.supported_languages,
        }));
      }
      if (usg) setUsage(usg);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load settings', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const geminiConfigured = Boolean(
    settings.gemini_configured ??
      settings.has_gemini_key ??
      settings.providers?.gemini?.configured ??
      settings.providers?.gemini?.has_key
  );
  const openaiConfigured = Boolean(
    settings.openai_configured ??
      settings.has_openai_key ??
      settings.providers?.openai?.configured ??
      settings.providers?.openai?.has_key
  );

  const toggleLanguage = (lang: string) => {
    setSettings((prev) => {
      const exists = prev.supported_languages.includes(lang);
      const next = exists
        ? prev.supported_languages.filter((l) => l !== lang)
        : [...prev.supported_languages, lang];
      return { ...prev, supported_languages: next.length ? next : ['en'] };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.put(
        '/api/ai/admin/settings',
        {
          gemini_enabled: settings.gemini_enabled,
          openai_enabled: settings.openai_enabled,
          default_provider: settings.default_provider,
          fallback_provider: settings.fallback_provider,
          gemini_model: settings.gemini_model,
          openai_model: settings.openai_model,
          rate_limit_per_min: Number(settings.rate_limit_per_min),
          supported_languages: settings.supported_languages,
          allow_sandbox_fallback: settings.allow_sandbox_fallback ?? true,
        },
        'admin'
      );
      showToast('Provider configuration saved.', 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const chartData =
    usage.by_provider.length > 0
      ? usage.by_provider
      : [
          { provider: 'gemini', requests: 0, total_tokens: 0, estimated_cost_usd: 0 },
          { provider: 'openai', requests: 0, total_tokens: 0, estimated_cost_usd: 0 },
          { provider: 'sandbox', requests: 0, total_tokens: 0, estimated_cost_usd: 0 },
        ];

  return (
    <div className="space-y-6">
      <Alert variant="info" title="API Key Security Guarantee">
        Secret API keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`) are managed solely via backend
        environment variables and are <strong>never</strong> displayed or returned in API responses.
        Only their <strong>Configured / Not configured</strong> status is shown below.
      </Alert>

      {/* Usage KPI cards */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Total Requests"
          value={usage.summary.total_requests}
          icon={<Cpu className="w-5 h-5" />}
          accent="sky"
        />
        <StatCard
          title="Tokens Consumed"
          value={usage.summary.total_tokens.toLocaleString('en-IN')}
          icon={<Settings2 className="w-5 h-5" />}
          accent="violet"
        />
        <StatCard
          title="Estimated Cost (USD)"
          value={`$${Number(usage.summary.estimated_cost_usd || 0).toFixed(4)}`}
          icon={<Save className="w-5 h-5" />}
          accent="emerald"
        />
        <StatCard
          title="Provider Errors"
          value={usage.summary.error_count}
          icon={<AlertTriangle className="w-5 h-5" />}
          accent="rose"
        />
      </div>

      {/* Provider controls */}
      <div className="grid lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7 space-y-5">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-slate-900 dark:text-white">
              Dual-Provider Routing Configuration
            </h4>
            <Button variant="outline" size="sm" onClick={() => void load()} loading={loading}>
              <RefreshCw className="w-3.5 h-3.5" />
            </Button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {/* Gemini Card */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm">Google Gemini</span>
                <Badge variant={geminiConfigured ? 'success' : 'warning'}>
                  {geminiConfigured ? 'Configured' : 'Not configured'}
                </Badge>
              </div>
              <Input
                label="Model"
                value={settings.gemini_model}
                onChange={(e) => setSettings({ ...settings, gemini_model: e.target.value })}
              />
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.gemini_enabled}
                  onChange={(e) => setSettings({ ...settings, gemini_enabled: e.target.checked })}
                />
                Enable Gemini Provider
              </label>
            </div>

            {/* OpenAI Card */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm">OpenAI</span>
                <Badge variant={openaiConfigured ? 'success' : 'warning'}>
                  {openaiConfigured ? 'Configured' : 'Not configured'}
                </Badge>
              </div>
              <Input
                label="Model"
                value={settings.openai_model}
                onChange={(e) => setSettings({ ...settings, openai_model: e.target.value })}
              />
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.openai_enabled}
                  onChange={(e) => setSettings({ ...settings, openai_enabled: e.target.checked })}
                />
                Enable OpenAI Provider
              </label>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Default Provider
              </label>
              <select
                value={settings.default_provider}
                onChange={(e) => setSettings({ ...settings, default_provider: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
              >
                <option value="gemini">Gemini</option>
                <option value="openai">OpenAI</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Fallback Provider
              </label>
              <select
                value={settings.fallback_provider}
                onChange={(e) => setSettings({ ...settings, fallback_provider: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
              >
                <option value="openai">OpenAI</option>
                <option value="gemini">Gemini</option>
              </select>
            </div>
            <Input
              label="Rate Limit / min"
              type="number"
              value={settings.rate_limit_per_min}
              onChange={(e) =>
                setSettings({ ...settings, rate_limit_per_min: Number(e.target.value) })
              }
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase text-slate-500">Languages:</span>
              {[
                { code: 'en', label: 'EN' },
                { code: 'te', label: 'TE' },
                { code: 'hi', label: 'HI' },
              ].map((lang) => {
                const active = settings.supported_languages.includes(lang.code);
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => toggleLanguage(lang.code)}
                    className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors ${
                      active
                        ? 'bg-amber-400 text-slate-950 border-amber-400'
                        : 'border-slate-300 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {lang.label}
                  </button>
                );
              })}
            </div>

            <Button variant="primary" onClick={() => void handleSave()} loading={saving}>
              <Save className="w-4 h-4" />
              Save Settings
            </Button>
          </div>
        </Card>

        {/* Token Usage Chart */}
        <Card className="lg:col-span-5 flex flex-col">
          <h4 className="font-bold text-slate-900 dark:text-white mb-1">
            Token Usage by Provider
          </h4>
          <p className="text-xs text-slate-500 mb-4">
            Aggregated tokens & requests across Gemini, OpenAI, and Sandbox fallback.
          </p>
          <div className="flex-1 min-h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="provider" tick={{ fontSize: 12 }} />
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
                <Bar dataKey="total_tokens" fill="#f59e0b" radius={[8, 8, 0, 0]} name="Tokens" />
                <Bar dataKey="requests" fill="#0ea5e9" radius={[8, 8, 0, 0]} name="Requests" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Error Logs */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h4 className="font-bold text-sm text-slate-900 dark:text-white">Provider Error Logs</h4>
          <Badge variant={usage.error_logs.length > 0 ? 'danger' : 'success'}>
            {usage.error_logs.length} errors
          </Badge>
        </div>
        {usage.error_logs.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="w-6 h-6 text-emerald-500" />}
            title="No provider errors"
            description="Dual-provider routing and automatic fallback are healthy."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Provider</th>
                  <th className="px-4 py-3">Endpoint</th>
                  <th className="px-4 py-3">Error</th>
                  <th className="px-4 py-3">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {usage.error_logs.map((err) => (
                  <tr key={err.id}>
                    <td className="px-4 py-3 font-semibold uppercase text-xs">{err.provider}</td>
                    <td className="px-4 py-3 font-mono text-xs">{err.endpoint || '—'}</td>
                    <td className="px-4 py-3 text-rose-500 text-xs">{err.error_message || 'Error'}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(err.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Reports & Platform Settings                                               */
/* -------------------------------------------------------------------------- */
export function AdminReportsSettingsPanel({
  dashboard,
  showToast,
}: {
  dashboard: AdminDashboardPayload | null;
  showToast: ToastFn;
}) {
  const [settings, setSettings] = useState<AdminPlatformSetting[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const rows = await api.get<AdminPlatformSetting[]>('/api/admin/settings', 'admin');
      setSettings(Array.isArray(rows) ? rows : []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load platform settings', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const updateSettingLocal = (key: string, value: string) => {
    setSettings((prev) => prev.map((s) => (s.key === key ? { ...s, value } : s)));
  };

  const handleSaveSetting = async (key: string, value: string) => {
    setSavingKey(key);
    try {
      await api.put('/api/admin/settings', { key, value }, 'admin');
      showToast(`Updated setting "${key}".`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update setting', 'error');
    } finally {
      setSavingKey(null);
    }
  };

  const handleExportKPIs = () => {
    if (!dashboard) return;
    exportRowsToCSV('part_timers_kpis.csv', [
      dashboard.kpis as unknown as Record<string, unknown>,
    ]);
    showToast('Exported KPI report to CSV.', 'success');
  };

  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            Executive Reports & Analytics Export
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Download platform performance snapshots for finance, operations, and compliance audits.
          </p>
        </div>
        <Button variant="primary" onClick={handleExportKPIs} disabled={!dashboard}>
          <Download className="w-4 h-4" />
          Export KPIs CSV
        </Button>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="font-bold text-slate-900 dark:text-white">Platform Settings</h4>
            <p className="text-xs text-slate-500">
              Global commission, support helpline, and maintenance mode controls.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void load()} loading={loading}>
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>

        {settings.length === 0 ? (
          <EmptyState title="No platform settings loaded" />
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {settings.map((s) => (
              <div
                key={s.key}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5"
              >
                <div>
                  <p className="font-mono text-xs font-bold text-amber-500">{s.key}</p>
                  {s.description && (
                    <p className="text-xs text-slate-500 mt-0.5">{s.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    value={s.value}
                    onChange={(e) => updateSettingLocal(s.key, e.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={savingKey === s.key}
                    onClick={() => void handleSaveSetting(s.key, s.value)}
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
