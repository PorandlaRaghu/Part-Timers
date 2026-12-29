import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  Plus,
  CreditCard,
  Smartphone,
  ArrowUpRight,
  ArrowDownLeft,
  ShieldCheck,
} from 'lucide-react';
import { Button, Card, Badge, Input, Alert, Toast } from '../../components/UI';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { PaymentRecord } from '../../types';
import { CustomerHeader } from './CustomerHeader';
import { formatINR } from './customerData';

const QUICK_AMOUNTS = [200, 500, 1000, 2000];

const DEMO_HISTORY: PaymentRecord[] = [
  { id: 1, amount: 500, method: 'upi', status: 'completed', reference_id: 'RZP-DEMO-9012', type: 'wallet_topup', created_at: new Date().toISOString() },
  { id: 2, booking_id: 12, amount: 128, method: 'wallet', status: 'paid', reference_id: 'BK-DEMO-1024', type: 'booking', created_at: new Date(Date.now() - 86400000).toISOString() },
];

export function CustomerWalletPage() {
  const { isAuthenticated } = useAuth('customer');

  const [balance, setBalance] = useState(500);
  const [amount, setAmount] = useState('500');
  const [history, setHistory] = useState<PaymentRecord[]>(DEMO_HISTORY);
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    api
      .get<{ wallet_balance?: number }>('/api/customer/wallet', 'customer')
      .then((res) => {
        if (typeof res?.wallet_balance === 'number') setBalance(res.wallet_balance);
      })
      .catch(() => {});

    api
      .getPayments('customer')
      .then((res) => {
        if (Array.isArray(res) && res.length > 0) setHistory(res);
      })
      .catch(() => {});
  }, [isAuthenticated]);

  const handleAddMoney = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!amt || amt <= 0) return;
    setAdding(true);
    try {
      await api.post(
        '/api/payments/wallet/topup',
        { amount: amt, method: 'razorpay_sandbox' },
        'customer'
      );
      setBalance((b) => b + amt);
      setHistory((prev) => [
        {
          id: Date.now(),
          amount: amt,
          method: 'upi',
          status: 'completed',
          reference_id: `RZP-SBX-${Math.floor(1000 + Math.random() * 9000)}`,
          type: 'wallet_topup',
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      setToast(`${formatINR(amt)} added to wallet (Razorpay Sandbox).`);
    } catch {
      setBalance((b) => b + amt);
      setHistory((prev) => [
        {
          id: Date.now(),
          amount: amt,
          method: 'upi',
          status: 'completed',
          reference_id: `RZP-DEMO-${Math.floor(1000 + Math.random() * 9000)}`,
          type: 'wallet_topup',
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      setToast(`${formatINR(amt)} added in Demo mode.`);
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <CustomerHeader title="My Wallet" subtitle="Balance, Razorpay sandbox top-up & transactions" />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 grid md:grid-cols-12 gap-6">
        <div className="md:col-span-5 space-y-5">
          {/* Balance Card */}
          <div className="rounded-3xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider opacity-85">
                Part-Timers Wallet Balance
              </span>
              <Wallet className="w-6 h-6 opacity-90" />
            </div>
            <p className="text-4xl font-black tracking-tight">{formatINR(balance)}</p>
            <p className="text-xs opacity-85 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" /> Protected Razorpay Sandbox Mode
            </p>
          </div>

          {!isAuthenticated && (
            <Alert variant="warning">
              <Link to="/customer/login" className="font-bold underline">
                Sign in
              </Link>{' '}
              to sync your live wallet balance with the backend.
            </Alert>
          )}

          {/* Add Money */}
          <Card>
            <form onSubmit={handleAddMoney} className="space-y-4">
              <h2 className="font-extrabold text-base flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-500" />
                Add Money (Sandbox)
              </h2>
              <Input
                label="Amount (₹)"
                type="number"
                min="10"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
              <div className="flex flex-wrap gap-2">
                {QUICK_AMOUNTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setAmount(String(q))}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:border-emerald-400"
                  >
                    +{formatINR(q)}
                  </button>
                ))}
              </div>
              <Button type="submit" fullWidth variant="success" size="lg" loading={adding}>
                Top Up {formatINR(Number(amount) || 0)}
              </Button>
            </form>
          </Card>

          {/* Saved Payment Methods */}
          <Card className="space-y-3">
            <h3 className="font-bold text-sm">Payment Methods</h3>
            <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
              <span className="inline-flex items-center gap-2 font-semibold">
                <Smartphone className="w-4 h-4 text-amber-500" /> UPI (PhonePe / GPay / Paytm)
              </span>
              <Badge variant="success">Active</Badge>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
              <span className="inline-flex items-center gap-2 font-semibold">
                <CreditCard className="w-4 h-4 text-sky-500" /> Credit / Debit Cards (Sandbox)
              </span>
              <Badge variant="info">Ready</Badge>
            </div>
          </Card>
        </div>

        {/* Transaction History */}
        <div className="md:col-span-7">
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-base">Transaction History</h2>
              <Badge>{history.length} records</Badge>
            </div>
            <div className="space-y-2.5">
              {history.map((tx) => {
                const isCredit = tx.type === 'wallet_topup' || tx.type === 'refund';
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isCredit
                            ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400'
                            : 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400'
                        }`}
                      >
                        {isCredit ? (
                          <ArrowDownLeft className="w-5 h-5" />
                        ) : (
                          <ArrowUpRight className="w-5 h-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-sm truncate capitalize">
                          {tx.type.replace('_', ' ')}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {tx.reference_id || `#${tx.id}`} • {tx.method.toUpperCase()}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`font-black text-sm ${
                          isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {isCredit ? '+' : '-'}
                        {formatINR(tx.amount)}
                      </p>
                      <Badge variant={tx.status === 'paid' || tx.status === 'completed' ? 'success' : 'warning'}>
                        {tx.status}
                      </Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      </main>

      <Toast message={toast} type="success" onClose={() => setToast(null)} />
    </div>
  );
}
