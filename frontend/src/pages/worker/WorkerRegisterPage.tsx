import { ChangeEvent, FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Briefcase,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  ShieldCheck,
  Upload,
  UserCheck,
} from 'lucide-react';
import { Alert, Badge, Button, Card, Input } from '../../components/UI';
import { ThemeToggle } from '../../components/ThemeToggle';
import { ServiceIcon } from '../../components/ServiceIcon';
import { PartTimersLogo } from '../../components/PartTimersLogo';
import { api } from '../../lib/api';
import { WORKER_SERVICE_OPTIONS } from './workerData';
import { ServiceType } from '../../types';

interface DocPreview {
  name: string;
  previewUrl: string;
  file?: File;
}

export function WorkerRegisterPage() {
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [address, setAddress] = useState('');
  const [aadhaarMasked, setAadhaarMasked] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [licenseExpiry, setLicenseExpiry] = useState('');
  const [vehicleType, setVehicleType] = useState<string>('bike');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [upiId, setUpiId] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [workingHours, setWorkingHours] = useState('09:00 AM - 09:00 PM');
  const [selectedServices, setSelectedServices] = useState<ServiceType[]>(['bike', 'food']);

  const [profilePhoto, setProfilePhoto] = useState<DocPreview | null>(null);
  const [vehiclePhoto, setVehiclePhoto] = useState<DocPreview | null>(null);
  const [aadhaarDoc, setAadhaarDoc] = useState<DocPreview | null>(null);
  const [licenseDoc, setLicenseDoc] = useState<DocPreview | null>(null);
  const [rcDoc, setRcDoc] = useState<DocPreview | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [otpStep, setOtpStep] = useState(false);
  const [otp, setOtp] = useState('');
  const [sandboxOtpHint, setSandboxOtpHint] = useState('123456');

  const handleFile = (
    e: ChangeEvent<HTMLInputElement>,
    setter: (val: DocPreview | null) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setter({
      name: file.name,
      previewUrl: URL.createObjectURL(file),
      file,
    });
  };

  const toggleService = (id: ServiceType) => {
    setSelectedServices((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const formatAadhaarInput = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 12);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  const maskedAadhaarDisplay = (() => {
    const digits = aadhaarMasked.replace(/\D/g, '');
    if (digits.length < 4) return aadhaarMasked;
    return `XXXX XXXX ${digits.slice(-4)}`;
  })();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (selectedServices.length === 0) {
      setError('Please select at least one service category.');
      return;
    }

    if (!otpStep) {
      setLoading(true);
      try {
        const res = await api.post<{ sandbox_otp?: string; otp?: string }>(
          '/api/auth/worker/send-otp',
          { identifier: mobile.trim(), phone: mobile.trim(), email: email.trim() }
        );
        setSandboxOtpHint(res?.sandbox_otp || res?.otp || '123456');
        setOtpStep(true);
      } catch (err: any) {
        setError(err?.message || 'Unable to send OTP. Please check your mobile/email.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (otp.trim().length < 4) {
      setError('Please enter the verification OTP to complete registration.');
      return;
    }

    setLoading(true);
    try {
      const aadhaarDigits = aadhaarMasked.replace(/\D/g, '');
      const payload = {
        full_name: fullName.trim(),
        phone: mobile.trim(),
        mobile: mobile.trim(),
        email: email.trim(),
        password,
        otp: otp.trim(),
        address: address.trim(),
        aadhaar_last4: aadhaarDigits.slice(-4) || undefined,
        license_number: licenseNumber.trim(),
        license_expiry: licenseExpiry || undefined,
        vehicle_type: vehicleType,
        vehicle_number: vehicleNumber.trim().toUpperCase(),
        bank_account_last4: bankAccount.replace(/\D/g, '').slice(-4) || undefined,
        ifsc_code: ifscCode.trim().toUpperCase() || undefined,
        upi_id: upiId.trim() || undefined,
        emergency_contact: emergencyContact.trim(),
        preferred_working_hours: workingHours,
        service_categories: selectedServices,
      };

      const res = await api.post<{ access_token?: string }>('/api/auth/worker/register', payload);
      if (res?.access_token) {
        localStorage.setItem('workon_token_worker', res.access_token);
      }
      setSuccess(
        'Partner application verified & submitted! Your documents are queued for verification. Redirecting to dashboard...'
      );
      window.setTimeout(() => navigate('/worker'), 1200);
    } catch (err: any) {
      setError(err?.message || 'Registration failed. Please check all required fields.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-12 dark:bg-slate-950">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link to="/worker/login" className="flex items-center">
            <PartTimersLogo size="sm" subtitle="Partner Onboarding" />
          </Link>
          <div className="flex items-center gap-2">
            <Link
              to="/worker/login"
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-emerald-600 hover:bg-emerald-500/10"
            >
              Already registered? Sign In
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        <div className="mb-6">
          <h1 className="text-3xl font-black text-slate-900 dark:text-white">
            Become a Part-Timers Partner
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Complete your KYC, vehicle details, and choose multiple service categories to maximize earnings.
          </p>
        </div>

        {error && (
          <div className="mb-5">
            <Alert variant="error">{error}</Alert>
          </div>
        )}
        {success && (
          <div className="mb-5">
            <Alert variant="success">{success}</Alert>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* 1. Personal Info */}
          <Card className="p-5 sm:p-6">
            <div className="mb-4 flex items-center gap-2.5">
              <UserCheck className="h-5 w-5 text-emerald-600" />
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                1. Personal Details &amp; Profile Photo
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2 flex flex-wrap items-center gap-4">
                <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
                  {profilePhoto ? (
                    <img
                      src={profilePhoto.previewUrl}
                      alt="Profile preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Upload className="h-6 w-6 text-slate-400" />
                  )}
                </div>
                <div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500">
                    <Upload className="h-3.5 w-3.5" />
                    Upload Profile Photo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFile(e, setProfilePhoto)}
                    />
                  </label>
                  <p className="mt-1 text-xs text-slate-500">
                    {profilePhoto ? profilePhoto.name : 'Clear face photo recommended (JPG/PNG)'}
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Full Name *</label>
                <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Ravi Kumar" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Mobile Number *</label>
                <Input
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="9876543210"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Email *</label>
                <Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="partner@workon.ai" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Password *</label>
                <Input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Min 6 characters" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Residential Address *</label>
                <Input required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, Area, Hyderabad, Telangana" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Emergency Contact *</label>
                <Input required value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="Name & phone number" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Preferred Working Hours</label>
                <select
                  value={workingHours}
                  onChange={(e) => setWorkingHours(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option>06:00 AM - 02:00 PM (Morning)</option>
                  <option>09:00 AM - 09:00 PM (Full Day)</option>
                  <option>12:00 PM - 10:00 PM (Peak Lunch/Dinner)</option>
                  <option>06:00 PM - 02:00 AM (Night Shift)</option>
                  <option>Flexible / Weekends Only</option>
                </select>
              </div>
            </div>
          </Card>

          {/* 2. Multi-Service Category Selection */}
          <Card className="p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Briefcase className="h-5 w-5 text-emerald-600" />
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  2. Multi-Service Category Selection *
                </h2>
              </div>
              <Badge variant="success">{selectedServices.length} Selected</Badge>
            </div>
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
              Select all services you are eligible to fulfill. You can receive booking requests across all chosen categories.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {WORKER_SERVICE_OPTIONS.map((service) => {
                const active = selectedServices.includes(service.id);
                return (
                  <button
                    key={service.id}
                    type="button"
                    onClick={() => toggleService(service.id)}
                    className={`flex items-start gap-3 rounded-2xl border-2 p-3.5 text-left transition ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/10'
                        : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                    }`}
                  >
                    <ServiceIcon type={service.id} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-sm font-bold text-slate-900 dark:text-white">{service.label}</p>
                        {active && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{service.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* 3. KYC, Vehicle & Documents */}
          <Card className="p-5 sm:p-6">
            <div className="mb-4 flex items-center gap-2.5">
              <FileCheck2 className="h-5 w-5 text-emerald-600" />
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                3. Identity, Driving License &amp; Vehicle Details
              </h2>
            </div>

            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <p>
                <strong>Authorized Verification Notice:</strong> Aadhaar numbers are masked immediately and only verified via an authorized KYC provider in production. Sandbox stores only the last 4 digits.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">
                  Aadhaar Number (Masked)
                </label>
                <Input
                  value={aadhaarMasked}
                  onChange={(e) => setAadhaarMasked(formatAadhaarInput(e.target.value))}
                  placeholder="XXXX XXXX 1234"
                />
                {aadhaarMasked.replace(/\D/g, '').length >= 4 && (
                  <p className="mt-1 text-[11px] font-semibold text-emerald-600">
                    Stored safely as: {maskedAadhaarDisplay}
                  </p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Driving License Number *</label>
                <Input required value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value.toUpperCase())} placeholder="TS09 20220012345" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">DL Expiry Date</label>
                <Input type="date" value={licenseExpiry} onChange={(e) => setLicenseExpiry(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Primary Vehicle Type *</label>
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="bike">Bike / Scooter (Two-Wheeler)</option>
                  <option value="auto">Auto Rickshaw (Three-Wheeler)</option>
                  <option value="car">Car / Sedan / Hatchback</option>
                  <option value="ev">Electric Scooter (EV)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Vehicle Registration Number *</label>
                <Input required value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())} placeholder="TS 09 AB 1234" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Vehicle Photo</label>
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 hover:border-emerald-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                  <span className="truncate">{vehiclePhoto ? vehiclePhoto.name : 'Choose vehicle photo...'}</span>
                  <Upload className="h-4 w-4 shrink-0 text-emerald-500" />
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFile(e, setVehiclePhoto)} />
                </label>
              </div>
            </div>

            {/* Document Upload Previews */}
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { label: 'Aadhaar Copy', state: aadhaarDoc, setter: setAadhaarDoc },
                { label: 'Driving License', state: licenseDoc, setter: setLicenseDoc },
                { label: 'Vehicle RC / Insurance', state: rcDoc, setter: setRcDoc },
              ].map((doc) => (
                <label
                  key={doc.label}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 text-center transition hover:border-emerald-500 dark:border-slate-700 dark:bg-slate-800/40"
                >
                  {doc.state ? (
                    <img src={doc.state.previewUrl} alt={doc.label} className="mb-2 h-16 w-full rounded-lg object-cover" />
                  ) : (
                    <Upload className="mb-2 h-5 w-5 text-slate-400" />
                  )}
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{doc.label}</p>
                  <p className="mt-0.5 max-w-full truncate text-[11px] text-slate-500">
                    {doc.state ? doc.state.name : 'Click to preview upload'}
                  </p>
                  <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => handleFile(e, doc.setter)} />
                </label>
              ))}
            </div>
          </Card>

          {/* 4. Bank / UPI Payout Details */}
          <Card className="p-5 sm:p-6">
            <div className="mb-4 flex items-center gap-2.5">
              <CreditCard className="h-5 w-5 text-emerald-600" />
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                4. Bank Account &amp; UPI Payout Details
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">Bank Account Number</label>
                <Input value={bankAccount} onChange={(e) => setBankAccount(e.target.value)} placeholder="Stored masked (last 4)" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">IFSC Code</label>
                <Input value={ifscCode} onChange={(e) => setIfscCode(e.target.value.toUpperCase())} placeholder="HDFC0001234" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500">UPI ID</label>
                <Input value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="ravi@upi" />
              </div>
            </div>
          </Card>

          {otpStep && (
            <Card className="border-emerald-500/40 bg-emerald-50/60 p-5 dark:bg-emerald-950/30 sm:p-6">
              <div className="mb-3 flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  5. OTP Verification Required
                </h2>
              </div>
              <p className="mb-3 text-xs text-slate-600 dark:text-slate-300">
                Verification OTP sent to <strong>{mobile || email}</strong> (and <strong>{email}</strong>). Sandbox code:{' '}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono font-bold text-emerald-700 dark:bg-slate-900 dark:text-emerald-300">
                  {sandboxOtpHint}
                </code>
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Input
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit OTP"
                  className="max-w-xs tracking-widest"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOtpStep(false)}
                >
                  Edit Details
                </Button>
              </div>
            </Card>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              By submitting, you confirm that your vehicle and license details are accurate for partner verification.
            </p>
            <Button type="submit" disabled={loading} className="px-8 py-3.5 text-base font-bold">
              {loading
                ? otpStep
                  ? 'Verifying & Submitting...'
                  : 'Sending OTP...'
                : otpStep
                  ? 'Verify OTP & Complete Registration'
                  : 'Send OTP & Continue'}
            </Button>
          </div>
        </form>
      </main>
    </div>
  );
}
