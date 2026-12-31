import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, KeyRound, Lock, Mail, Phone, ShieldCheck } from 'lucide-react';
import { Alert, Button, Card, Input } from '../../components/UI';
import { ThemeToggle } from '../../components/ThemeToggle';
import { PartTimersLogo } from '../../components/PartTimersLogo';
import { useAuth } from '../../lib/auth';
import { api, IS_STATIC_DEMO } from '../../lib/api';

export function WorkerLoginPage() {
  const navigate = useNavigate();
  const { login, loginWithOtp } = useAuth('worker');

  const [mode, setMode] = useState<'password' | 'otp'>('password');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtpHint, setDemoOtpHint] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(identifier.trim(), password);
      navigate('/worker');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please verify your partner credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (overrideContact?: string) => {
    setError('');
    const contact = (overrideContact ?? mobile).trim();
    const isEmail = contact.includes('@');
    const digits = contact.replace(/\D/g, '');
    if (!contact || (!isEmail && digits.length < 10)) {
      setError('Enter a valid email address or 10-digit mobile number.');
      return;
    }
    if (IS_STATIC_DEMO) {
      setOtpSent(true);
      setDemoOtpHint('123456');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post<{ sandbox_otp?: string; demo_otp?: string; otp?: string }>(
        '/api/auth/worker/send-otp',
        {
          identifier: contact,
          phone: isEmail ? undefined : contact,
          email: isEmail ? contact : undefined,
        }
      );
      setOtpSent(true);
      setDemoOtpHint(res?.sandbox_otp || res?.demo_otp || res?.otp || '123456');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const switchToOtpFromForgot = () => {
    setError('');
    setMode('otp');
    const carried = identifier.trim();
    if (carried) {
      setMobile(carried);
    }
  };

  const handleOtpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await loginWithOtp(mobile.trim(), otp.trim());
      navigate('/worker');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-emerald-50/40 to-teal-50/40 dark:from-slate-950 dark:via-slate-900 dark:to-emerald-950/30">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
        <Link to="/worker" className="flex items-center">
          <PartTimersLogo subtitle="Partner & Delivery Portal" />
        </Link>
        <div className="flex items-center gap-2">
          <Link
            to="/customer"
            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Customer App
          </Link>
          <ThemeToggle />
        </div>
      </div>

      <div className="mx-auto grid max-w-5xl grid-cols-1 items-center gap-8 px-4 py-8 lg:grid-cols-2 lg:py-14">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-5"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            Earn flexibly across 7 services
          </div>
          <h1 className="text-4xl font-black tracking-tight text-slate-900 dark:text-white sm:text-5xl">
            Drive, deliver &amp; boost your daily earnings.
          </h1>
          <p className="max-w-lg text-base text-slate-600 dark:text-slate-300">
            Switch between Bike, Car, Auto, Food, Grocery, Quick, and Parcel jobs with instant incoming offer alerts, weekend bonus multipliers up to <strong>1.5x</strong>, and smart route tips.
          </p>

          <div className="grid grid-cols-3 gap-3 pt-2">
            <div className="rounded-2xl border border-slate-200 bg-white/80 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
              <p className="text-xl font-black text-emerald-600">₹500</p>
              <p className="text-xs text-slate-500">Daily bonus @ 20</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white/80 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
              <p className="text-xl font-black text-amber-500">1.5x</p>
              <p className="text-xs text-slate-500">Sat &amp; Sun bonus</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white/80 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
              <p className="text-xl font-black text-sky-600">30s</p>
              <p className="text-xs text-slate-500">Smart job offers</p>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
        >
          <Card className="p-6 shadow-xl sm:p-8">
            <div className="mb-5">
              <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">Partner Sign In</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Dedicated login for verified delivery &amp; ride partners
              </p>
            </div>

            {/* Demo hint */}
            <div className="mb-5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200">
              <p className="font-bold">Demo Partner Credentials</p>
              <p className="mt-0.5 font-mono">raghu@workon.ai / Worker@123</p>
              <button
                type="button"
                onClick={() => {
                  setMode('password');
                  setIdentifier('raghu@workon.ai');
                  setPassword('Worker@123');
                }}
                className="mt-1.5 font-semibold text-emerald-700 underline hover:text-emerald-800 dark:text-emerald-300"
              >
                Autofill Demo Account
              </button>
            </div>

            <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setMode('password')}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  mode === 'password'
                    ? 'bg-white text-slate-900 shadow dark:bg-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                }`}
              >
                Email / Mobile + Password
              </button>
              <button
                type="button"
                onClick={() => setMode('otp')}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  mode === 'otp'
                    ? 'bg-white text-slate-900 shadow dark:bg-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                }`}
              >
                OTP Login
              </button>
            </div>

            {error && (
              <div className="mb-4">
                <Alert variant="error">{error}</Alert>
              </div>
            )}

            {mode === 'password' ? (
              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Mobile or Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="raghu@workon.ai or 9123456780"
                      className="pl-9"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      required
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="pl-9"
                    />
                  </div>
                </div>
                <Button type="submit" disabled={loading} className="w-full py-3 font-bold">
                  {loading ? 'Signing in...' : 'Sign In to Partner Dashboard'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={switchToOtpFromForgot}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 hover:text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Forgot password? Login using OTP instead
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleOtpSubmit} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Registered Email or Mobile Number
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Phone className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                      <Input
                        required
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        placeholder="raghu@workon.ai or 9123456780"
                        className="pl-9"
                      />
                    </div>
                    <Button type="button" variant="secondary" onClick={() => void handleSendOtp()} disabled={loading}>
                      {otpSent ? 'Resend' : 'Send OTP'}
                    </Button>
                  </div>
                </div>

                {otpSent && (
                  <div className="space-y-2">
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                      Enter Sandbox OTP
                    </label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                      <Input
                        required
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Enter OTP"
                        className="pl-9 tracking-widest"
                      />
                    </div>
                    {demoOtpHint && (
                      <p className="text-xs text-emerald-600 dark:text-emerald-400">
                        Sandbox OTP: <span className="font-mono font-bold">{demoOtpHint}</span>
                      </p>
                    )}
                    <Button type="submit" disabled={loading} className="w-full py-3 font-bold">
                      {loading ? 'Verifying...' : 'Verify & Open Dashboard'}
                    </Button>
                  </div>
                )}
              </form>
            )}

            <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
              New to Part-Timers?{' '}
              <Link to="/worker/register" className="font-bold text-emerald-600 hover:underline">
                Register as a Partner
              </Link>
            </p>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
