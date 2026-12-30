import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mail,
  Lock,
  Smartphone,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  KeyRound,
  CheckCircle2,
} from 'lucide-react';
import { Button, Card, Input, Alert, Modal, Badge } from '../../components/UI';
import { ThemeToggle } from '../../components/ThemeToggle';
import { PartTimersLogo } from '../../components/PartTimersLogo';
import { useAuth } from '../../lib/auth';
import { api, IS_STATIC_DEMO } from '../../lib/api';

export function CustomerLoginPage() {
  const navigate = useNavigate();
  const { login, loginWithOtp, loading } = useAuth('customer');

  const [tab, setTab] = useState<'password' | 'otp'>('password');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [sandboxOtpHint, setSandboxOtpHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sendingOtp, setSendingOtp] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await login(identifier.trim(), password);
      navigate('/customer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed. Please check credentials.');
    }
  };

  const handleSendOtp = async () => {
    const contact = mobile.trim();
    const isEmail = contact.includes('@');
    if (!contact || (!isEmail && contact.replace(/\D/g, '').length < 10)) {
      setError('Enter a valid email address or 10-digit mobile number');
      return;
    }
    setError(null);
    if (IS_STATIC_DEMO) {
      setOtpSent(true);
      setSandboxOtpHint('123456');
      return;
    }
    setSendingOtp(true);
    try {
      const res = (await api.post('/api/auth/customer/send-otp', {
        identifier: contact,
        phone: isEmail ? undefined : contact,
        email: isEmail ? contact : undefined,
      })) as { sandbox_otp?: string; otp?: string; message?: string };
      setOtpSent(true);
      setSandboxOtpHint(res.sandbox_otp || res.otp || '123456');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP.');
    } finally {
      setSendingOtp(false);
    }
  };

  const switchToOtpFromForgot = () => {
    setError(null);
    setTab('otp');
    if (identifier.trim()) {
      setMobile(identifier.trim());
    }
  };

  const handleOtpLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await loginWithOtp(mobile.trim(), otp.trim());
      navigate('/customer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired OTP.');
    }
  };

  const fillDemo = () => {
    setTab('password');
    setIdentifier('rahul@workon.ai');
    setPassword('Customer@123');
    setError(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-50 via-white to-orange-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 flex flex-col">
      {/* Top Bar */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
        <Link to="/customer">
          <PartTimersLogo size="md" subtitle="Rides • Food • Grocery • Parcel" />
        </Link>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link
            to="/customer/register"
            className="text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-amber-600"
          >
            Create Account
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-5xl grid md:grid-cols-2 gap-8 items-center">
          {/* Left Hero */}
          <div className="hidden md:block space-y-6 pr-6">
            <Badge variant="primary" size="md">
              <Sparkles className="w-3.5 h-3.5" />
              Local Multi-Service App • Hyderabad
            </Badge>
            <h1 className="text-4xl lg:text-5xl font-black text-slate-900 dark:text-white leading-tight tracking-tight">
              One app for every ride, craving & errand.
            </h1>
            <p className="text-slate-600 dark:text-slate-400 text-base leading-relaxed">
              Book Bike, Car & Auto rides, order Hyderabadi biryani, get 15-minute groceries,
              shop Flipkart Quick gadgets, or send parcels — with live tracking and voice search in
              English, Telugu & Hindi.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-2">
              {[
                { label: 'Live GPS Tracking', desc: 'Animated real-time route' },
                { label: 'OTP Ride Safety', desc: 'Verified partner pickup' },
                { label: 'Instant Wallet', desc: 'UPI, Card & COD support' },
                { label: 'SOS Protection', desc: '1-tap emergency alert' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-3.5 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800"
                >
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{item.label}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Right Auth Card */}
          <Card padding="lg" className="w-full max-w-md mx-auto shadow-xl">
            <div className="space-y-1.5 mb-6">
              <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                Customer Sign In
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Sign in to book rides, order food & track deliveries
              </p>
            </div>

            {/* Tabs */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 mb-5">
              <button
                type="button"
                onClick={() => {
                  setTab('password');
                  setError(null);
                }}
                className={`py-2 rounded-lg text-xs font-bold transition-all ${
                  tab === 'password'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Email / Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('otp');
                  setError(null);
                }}
                className={`py-2 rounded-lg text-xs font-bold transition-all ${
                  tab === 'otp'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                OTP Login
              </button>
            </div>

            {error && (
              <Alert variant="error" className="mb-4" onClose={() => setError(null)}>
                {error}
              </Alert>
            )}

            {tab === 'password' ? (
              <form onSubmit={handlePasswordLogin} className="space-y-4">
                <Input
                  label="Email or Mobile Number"
                  placeholder="rahul@workon.ai or 9876543210"
                  icon={<Mail className="w-4 h-4" />}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  required
                />
                <Input
                  label="Password"
                  type="password"
                  placeholder="Enter your password"
                  icon={<Lock className="w-4 h-4" />}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotOpen(true);
                      setForgotSent(false);
                    }}
                    className="text-xs font-semibold text-amber-600 hover:text-amber-700 dark:text-amber-400"
                  >
                    Forgot password?
                  </button>
                </div>
                <Button type="submit" fullWidth size="lg" loading={loading}>
                  Sign In
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={switchToOtpFromForgot}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-600 hover:text-amber-700 hover:underline dark:text-amber-400"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Forgot password? Login using OTP instead
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleOtpLogin} className="space-y-4">
                <Input
                  label="Email or Mobile Number"
                  type="text"
                  placeholder="rahul@workon.ai or 9876543210"
                  icon={<Smartphone className="w-4 h-4" />}
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  required
                  rightElement={
                    <button
                      type="button"
                      onClick={() => void handleSendOtp()}
                      disabled={sendingOtp}
                      className="text-xs font-bold text-amber-600 hover:text-amber-700 px-2 py-1"
                    >
                      {sendingOtp ? 'Sending...' : otpSent ? 'Resend' : 'Send OTP'}
                    </button>
                  }
                />

                {otpSent && (
                  <>
                    <Alert variant="info">
                      Sandbox OTP sent to <strong>{mobile}</strong>.
                      {sandboxOtpHint && (
                        <span>
                          {' '}
                          Demo code: <code className="font-bold">{sandboxOtpHint}</code>
                        </span>
                      )}
                    </Alert>
                    <Input
                      label="Enter 6-digit OTP"
                      placeholder="123456"
                      icon={<KeyRound className="w-4 h-4" />}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      maxLength={6}
                      required
                    />
                  </>
                )}

                <Button type="submit" fullWidth size="lg" loading={loading} disabled={!otpSent}>
                  Verify & Sign In
                  <ShieldCheck className="w-4 h-4" />
                </Button>
              </form>
            )}

            {/* Subtle demo hint */}
            <div className="mt-5 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/30 flex items-center justify-between gap-2">
              <div className="text-[11px] text-amber-900 dark:text-amber-200 leading-snug">
                <span className="font-bold">Demo:</span> rahul@workon.ai / Customer@123
              </div>
              <button
                type="button"
                onClick={fillDemo}
                className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-500 shrink-0"
              >
                Auto-fill
              </button>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 text-center space-y-2">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                New to Part-Timers?{' '}
                <Link
                  to="/customer/register"
                  className="font-bold text-amber-600 hover:underline dark:text-amber-400"
                >
                  Create an account
                </Link>
              </p>
              <Link
                to="/customer"
                className="inline-block text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              >
                Continue browsing as guest →
              </Link>
            </div>
          </Card>
        </div>
      </main>

      {/* Forgot Password Modal */}
      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Reset Password"
        subtitle="We will send a sandbox reset link to your registered email."
        size="sm"
      >
        {forgotSent ? (
          <div className="text-center py-4 space-y-3">
            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
            <p className="text-sm text-slate-700 dark:text-slate-300">
              Password reset instructions have been sent to <strong>{forgotEmail}</strong> (sandbox
              mode).
            </p>
            <Button fullWidth onClick={() => setForgotOpen(false)}>
              Back to Sign In
            </Button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setForgotSent(true);
            }}
            className="space-y-4"
          >
            <Input
              label="Registered Email"
              type="email"
              placeholder="rahul@workon.ai"
              icon={<Mail className="w-4 h-4" />}
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
              required
            />
            <Button type="submit" fullWidth>
              Send Reset Link
            </Button>
          </form>
        )}
      </Modal>
    </div>
  );
}
