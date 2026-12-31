import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User as UserIcon,
  Mail,
  Lock,
  Smartphone,
  MapPin,
  Camera,
  LocateFixed,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { Button, Card, Input, Alert, Badge } from '../../components/UI';
import { ThemeToggle } from '../../components/ThemeToggle';
import { PartTimersLogo } from '../../components/PartTimersLogo';
import { useAuth } from '../../lib/auth';
import { useSelectedLocation } from '../../lib/location';
import { IS_STATIC_DEMO } from '../../lib/api';

export function CustomerRegisterPage() {
  const navigate = useNavigate();
  const { register, loading } = useAuth('customer');
  const {
    location: sharedLocation,
    landmarks,
    detecting,
    selectLandmark,
    detectGPS,
  } = useSelectedLocation();

  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [address, setAddress] = useState(sharedLocation.name);
  const [lat, setLat] = useState<number | undefined>(sharedLocation.lat);
  const [lng, setLng] = useState<number | undefined>(sharedLocation.lng);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [sandboxOtpHint, setSandboxOtpHint] = useState('123456');
  const [locationFeedback, setLocationFeedback] = useState<{ type: 'info' | 'warning'; text: string } | null>(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleUseLocation = async () => {
    setError(null);
    const res = await detectGPS();
    setLat(res.location.lat);
    setLng(res.location.lng);
    if (res.ok) {
      setAddress(res.location.name);
      setLocationFeedback({ type: 'info', text: res.message });
    } else {
      if (!address.trim()) {
        setAddress(res.location.name);
      }
      setLocationFeedback({ type: 'warning', text: res.message });
    }
  };

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fullName.trim() || !mobile.trim() || !email.trim() || password.length < 6) {
      setError('Please complete all required fields (password minimum 6 characters).');
      return;
    }
    if (IS_STATIC_DEMO) {
      setSandboxOtpHint('123456');
      setStep('otp');
      return;
    }
    setSendingOtp(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/auth/customer/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: mobile.trim(), phone: mobile.trim(), email: email.trim() }),
      });
      const data = await res.json();
      setSandboxOtpHint(data?.sandbox_otp || '123456');
      setStep('otp');
    } catch {
      setSandboxOtpHint('123456');
      setStep('otp');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (otp.trim().length < 4) {
      setError('Enter the 6-digit OTP to complete registration.');
      return;
    }
    try {
      await register({
        full_name: fullName.trim(),
        phone: mobile.trim(),
        mobile: mobile.trim(),
        email: email.trim(),
        password,
        address: address.trim() || 'Hyderabad, Telangana',
        default_address: address.trim() || 'Hyderabad, Telangana',
        lat,
        lng,
        otp: otp.trim(),
      });
      navigate('/customer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed. Try a different email/mobile.');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-50 via-white to-sky-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 flex flex-col">
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
        <Link to="/customer">
          <PartTimersLogo size="md" />
        </Link>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link
            to="/customer/login"
            className="text-sm font-semibold text-amber-600 dark:text-amber-400 hover:underline"
          >
            Sign In
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-6">
        <Card padding="lg" className="w-full max-w-lg shadow-xl">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                Create Customer Account
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {step === 'details'
                  ? 'Join Part-Timers for instant rides & deliveries'
                  : 'Verify your mobile number (Sandbox OTP)'}
              </p>
            </div>
            <Badge variant="primary">Step {step === 'details' ? '1' : '2'} / 2</Badge>
          </div>

          {error && (
            <Alert variant="error" className="mb-4" onClose={() => setError(null)}>
              {error}
            </Alert>
          )}

          {step === 'details' ? (
            <form onSubmit={handleContinue} className="space-y-4">
              {/* Profile Photo Preview */}
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                  {photoPreview ? (
                    <img src={photoPreview} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <UserIcon className="w-7 h-7 text-slate-400" />
                  )}
                </div>
                <div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200">
                    <Camera className="w-3.5 h-3.5" />
                    Upload Photo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoChange}
                      className="hidden"
                    />
                  </label>
                  <p className="text-[11px] text-slate-500 mt-1">Optional avatar preview</p>
                </div>
              </div>

              <Input
                label="Full Name"
                placeholder="Rahul Sharma"
                icon={<UserIcon className="w-4 h-4" />}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />

              <div className="grid sm:grid-cols-2 gap-3">
                <Input
                  label="Mobile Number"
                  type="tel"
                  placeholder="9876543210"
                  icon={<Smartphone className="w-4 h-4" />}
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  required
                />
                <Input
                  label="Email Address"
                  type="email"
                  placeholder="you@example.com"
                  icon={<Mail className="w-4 h-4" />}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <Input
                label="Password"
                type="password"
                placeholder="Minimum 6 characters"
                icon={<Lock className="w-4 h-4" />}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <div className="space-y-2">
                <Input
                  label="Delivery / Pickup Address"
                  placeholder="Flat 402, Madhapur, Hyderabad"
                  icon={<MapPin className="w-4 h-4" />}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handleUseLocation()}
                    disabled={detecting}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    <LocateFixed className={`w-3.5 h-3.5 ${detecting ? 'animate-spin' : ''}`} />
                    {detecting ? 'Detecting GPS location...' : 'Use Current Location'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {landmarks.slice(0, 5).map((lm) => (
                    <button
                      key={lm.name}
                      type="button"
                      onClick={() => {
                        setAddress(lm.name);
                        setLat(lm.lat);
                        setLng(lm.lng);
                        selectLandmark(lm);
                        setLocationFeedback(null);
                      }}
                      className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors ${
                        address === lm.name
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                          : 'border-slate-200 dark:border-slate-700 hover:border-amber-400'
                      }`}
                    >
                      {lm.area}
                    </button>
                  ))}
                </div>
                {locationFeedback && (
                  <Alert
                    variant={locationFeedback.type}
                    onClose={() => setLocationFeedback(null)}
                  >
                    {locationFeedback.text}
                  </Alert>
                )}
              </div>

              <Button type="submit" fullWidth size="lg" loading={sendingOtp}>
                Send OTP &amp; Continue
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyAndRegister} className="space-y-4">
              <Alert variant="info" title="Sandbox Verification">
                A verification OTP has been sent to <strong>{mobile}</strong> / <strong>{email}</strong>. Enter{' '}
                <code className="font-bold">{sandboxOtpHint}</code> to finish creating your account.
              </Alert>

              <Input
                label="6-Digit OTP Code"
                placeholder="123456"
                icon={<ShieldCheck className="w-4 h-4" />}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                maxLength={6}
                required
              />

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep('details')}
                  className="flex-1"
                >
                  Back
                </Button>
                <Button type="submit" variant="success" loading={loading} className="flex-1">
                  <CheckCircle2 className="w-4 h-4" />
                  Verify & Register
                </Button>
              </div>
            </form>
          )}

          <p className="mt-5 text-center text-sm text-slate-600 dark:text-slate-400">
            Already have an account?{' '}
            <Link to="/customer/login" className="font-bold text-amber-600 dark:text-amber-400 hover:underline">
              Sign in here
            </Link>
          </p>
        </Card>
      </main>
    </div>
  );
}
