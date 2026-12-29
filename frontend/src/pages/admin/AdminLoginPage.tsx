import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Lock,
  Mail,
  ArrowRight,
  KeyRound,
  Cpu,
  Activity,
  Eye,
  EyeOff,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useAuth } from '../../lib/auth';
import { Alert, Button, Input } from '../../components/UI';
import { ThemeToggle } from '../../components/ThemeToggle';
import { PartTimersLogo } from '../../components/PartTimersLogo';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { login, loading } = useAuth('admin');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFillDemo = () => {
    setEmail('admin@workon.ai');
    setPassword('Admin@12345');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Please enter both admin email and password.');
      return;
    }

    try {
      const user = await login(email.trim(), password);
      if (user.role !== 'admin') {
        setError('Access denied. This portal is restricted to Part-Timers administrators.');
        return;
      }
      navigate('/', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Invalid admin credentials. Please verify your email and password.'
      );
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 relative overflow-hidden flex flex-col">
      {/* Ambient grid & gradient glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
          backgroundSize: '42px 42px',
        }}
      />
      <div className="pointer-events-none absolute -top-40 -left-40 w-[520px] h-[520px] rounded-full bg-amber-500/15 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 w-[520px] h-[520px] rounded-full bg-sky-500/15 blur-[120px]" />

      {/* Top minimal bar */}
      <header className="relative z-10 flex items-center justify-between px-6 sm:px-10 py-5">
        <PartTimersLogo size="md" variant="light" subtitle="Admin Portal" />
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 rounded-full">
            <Activity className="w-3.5 h-3.5" />
            Protected Admin Gateway
          </span>
          <ThemeToggle />
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-5xl grid lg:grid-cols-12 gap-8 items-center">
          {/* Left hero column */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.35 }}
            className="hidden lg:block lg:col-span-6 space-y-6 pr-4"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/90 border border-slate-800 text-xs font-medium text-slate-300">
              <Cpu className="w-3.5 h-3.5 text-amber-400" />
              Operations Command Suite
            </div>
            <h1 className="text-4xl xl:text-5xl font-extrabold tracking-tight leading-tight text-white">
              Centralized Control for{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500">
                Part-Timers
              </span>
            </h1>
            <p className="text-slate-400 text-base leading-relaxed max-w-lg">
              Monitor live bookings across Hyderabad, verify partner KYC documents safely,
              configure dynamic pricing & incentives, manage emergency SOS reports, and control
              Gemini & OpenAI routing from one isolated portal.
            </p>

            <div className="grid grid-cols-2 gap-3 pt-2">
              {[
                { label: 'RBAC Isolation', desc: 'Dedicated admin JWT session' },
                { label: 'Live Telemetry', desc: 'WebSocket fleet monitoring' },
                { label: 'Zero Secret Leaks', desc: 'Masked Aadhaar, bank & API keys' },
                { label: 'Usage Analytics', desc: 'Cost, token & error observability' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800/90"
                >
                  <p className="text-xs font-bold text-amber-400">{item.label}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Right login card */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="lg:col-span-6 w-full max-w-md mx-auto"
          >
            <div className="rounded-3xl bg-slate-900/90 border border-slate-800 shadow-2xl shadow-black/50 backdrop-blur-xl p-7 sm:p-8">
              <div className="mb-6">
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 text-xs font-semibold mb-3">
                  <Lock className="w-3.5 h-3.5" />
                  Administrator Sign In
                </div>
                <h2 className="text-2xl font-extrabold text-white tracking-tight">
                  Access Command Center
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  This authentication gateway is strictly separate from customer and worker logins.
                </p>
              </div>

              {error && (
                <Alert variant="error" className="mb-5" onClose={() => setError(null)}>
                  {error}
                </Alert>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  label="Admin Email"
                  type="email"
                  autoComplete="email"
                  placeholder="admin@workon.ai"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  icon={<Mail className="w-4 h-4" />}
                  className="bg-slate-950/90 border-slate-700 text-white placeholder:text-slate-500"
                />

                <Input
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  icon={<KeyRound className="w-4 h-4" />}
                  className="bg-slate-950/90 border-slate-700 text-white placeholder:text-slate-500"
                  rightElement={
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="p-1.5 text-slate-400 hover:text-white transition-colors"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  }
                />

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  fullWidth
                  loading={loading}
                  className="mt-2"
                >
                  Sign In to Command Center
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </form>

              {/* Demo credentials hint */}
              <div className="mt-6 p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                    Demo Admin Credentials
                  </span>
                  <button
                    type="button"
                    onClick={handleFillDemo}
                    className="text-xs font-semibold text-sky-400 hover:text-sky-300 underline underline-offset-2 transition-colors"
                  >
                    Autofill
                  </button>
                </div>
                <div className="text-xs font-mono text-slate-300 space-y-1">
                  <p>
                    Email: <span className="text-white font-semibold">admin@workon.ai</span>
                  </p>
                  <p>
                    Password: <span className="text-white font-semibold">Admin@12345</span>
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
