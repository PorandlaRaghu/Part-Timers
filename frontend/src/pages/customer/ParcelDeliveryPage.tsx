import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Package,
  MapPin,
  Navigation,
  LocateFixed,
  Camera,
  Sparkles,
  Scale,
  Ruler,
  ShieldCheck,
} from 'lucide-react';
import { Button, Card, Input, Badge, Alert } from '../../components/UI';
import { api, getToken, IS_STATIC_DEMO } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useSelectedLocation } from '../../lib/location';
import { runStaticImageAnalysis } from '../../lib/staticAssistant';
import { CustomerHeader } from './CustomerHeader';
import { formatINR, haversineKm } from './customerData';

const PARCEL_CATEGORIES = ['Documents', 'Electronics', 'Food / Tiffin', 'Clothes', 'Gifts', 'Keys / Small Box'];

export function ParcelDeliveryPage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth('customer');
  const {
    location: sharedLocation,
    landmarks,
    detecting,
    selectLandmark,
    detectGPS,
  } = useSelectedLocation();

  const defaultDrop = landmarks.find((l) => l.name !== sharedLocation.name) || landmarks[4] || landmarks[0];

  const [pickup, setPickup] = useState({
    name: sharedLocation.name,
    area: sharedLocation.area,
    lat: sharedLocation.lat,
    lng: sharedLocation.lng,
  });
  const [drop, setDrop] = useState(defaultDrop);
  const [pickupText, setPickupText] = useState(sharedLocation.name);
  const [dropText, setDropText] = useState(defaultDrop.name);
  const [gpsNotice, setGpsNotice] = useState<{ type: 'success' | 'warning'; text: string } | null>(null);
  const [category, setCategory] = useState(PARCEL_CATEGORIES[0]);
  const [weightKg, setWeightKg] = useState('1.5');
  const [dimensions, setDimensions] = useState('25 x 18 x 10 cm');
  const [fragile, setFragile] = useState(false);
  const [notes, setNotes] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [estimatedFare, setEstimatedFare] = useState(85);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPickup({
      name: sharedLocation.name,
      area: sharedLocation.area,
      lat: sharedLocation.lat,
      lng: sharedLocation.lng,
    });
    setPickupText(sharedLocation.name);
  }, [sharedLocation]);

  useEffect(() => {
    const dist = Math.max(1.5, haversineKm(pickup, drop) * 1.2);
    const weight = Math.max(0.5, Number(weightKg) || 1);
    const calc = Math.round(40 + dist * 10 + weight * 12 + (fragile ? 20 : 0));
    setEstimatedFare(calc);
  }, [pickup, drop, weightKg, fragile]);

  const handleUseGPS = async () => {
    const res = await detectGPS();
    setPickup({
      name: res.location.name,
      area: res.location.area,
      lat: res.location.lat,
      lng: res.location.lng,
    });
    setPickupText(res.location.name);
    setGpsNotice({
      type: res.ok ? 'success' : 'warning',
      text: res.message,
    });
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhoto(file);
    setPhotoPreview(URL.createObjectURL(file));
    setAiResult(null);
  };

  const handleAiCheck = async () => {
    if (!photo) return;
    setAnalyzing(true);
    setAiResult(null);
    const prompt = 'Inspect this parcel photo for category, fragility, and recommended handling.';
    try {
      if (IS_STATIC_DEMO || !getToken('customer')) {
        const res = runStaticImageAnalysis(photo.name, prompt);
        setAiResult(String(res.analysis || 'Parcel verified suitable for two-wheeler courier.'));
        return;
      }
      const formData = new FormData();
      formData.append('file', photo);
      formData.append('prompt', prompt);
      const res = (await api.aiAnalyzeImage(formData)) as { analysis?: string; reply?: string; description?: string };
      setAiResult(res.analysis || res.reply || res.description || 'Parcel verified suitable for two-wheeler courier.');
    } catch {
      const res = runStaticImageAnalysis(photo.name, prompt);
      setAiResult(String(res.analysis || 'Package looks compact and safe for standard bike courier. Mark Fragile if it contains glass or electronics.'));
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!IS_STATIC_DEMO && !isAuthenticated) {
      navigate('/customer/login');
      return;
    }
    setBookingLoading(true);
    try {
      const booking = await api.createBooking({
        service_type: 'parcel',
        pickup_address: pickupText,
        pickup_lat: pickup.lat,
        pickup_lng: pickup.lng,
        drop_address: dropText,
        drop_lat: drop.lat,
        drop_lng: drop.lng,
        estimated_fare: estimatedFare,
        payment_method: 'upi',
        notes,
        parcel_details: {
          category,
          weight_kg: Number(weightKg) || 1,
          dimensions,
          fragile,
        },
      });
      navigate(`/customer/track/${booking.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create parcel booking.');
    } finally {
      setBookingLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <CustomerHeader
        title="Parcel Pickup & Drop"
        subtitle="Safe city-wide courier with OTP handoff & photo check"
        rightSlot={<Badge variant="info"><Package className="w-3 h-3" /> Same-Hour</Badge>}
      />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
        <form onSubmit={handleConfirm} className="grid md:grid-cols-12 gap-6">
          <div className="md:col-span-7 space-y-5">
            <Card className="space-y-4">
              <h2 className="font-extrabold text-base">Pickup & Drop Locations</h2>
              <Input
                label="Pickup Address"
                icon={<MapPin className="w-4 h-4 text-emerald-500" />}
                value={pickupText}
                onChange={(e) => setPickupText(e.target.value)}
                rightElement={
                  <button
                    type="button"
                    onClick={() => void handleUseGPS()}
                    disabled={detecting}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10"
                    title="Detect GPS location"
                  >
                    <LocateFixed className={`w-4 h-4 ${detecting ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">{detecting ? 'GPS...' : 'GPS'}</span>
                  </button>
                }
                required
              />
              {gpsNotice && (
                <Alert variant={gpsNotice.type} onClose={() => setGpsNotice(null)}>
                  {gpsNotice.text}
                </Alert>
              )}
              <Input
                label="Drop Address"
                icon={<Navigation className="w-4 h-4 text-rose-500" />}
                value={dropText}
                onChange={(e) => setDropText(e.target.value)}
                required
              />
              <div className="flex flex-wrap gap-1.5">
                {landmarks.slice(0, 5).map((lm) => (
                  <button
                    key={lm.name}
                    type="button"
                    onClick={() => {
                      setDrop(lm);
                      setDropText(lm.name);
                    }}
                    className="text-[11px] px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700 hover:border-indigo-400"
                  >
                    Drop: {lm.area}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {landmarks.slice(0, 4).map((lm) => (
                  <button
                    key={`p-${lm.name}`}
                    type="button"
                    onClick={() => {
                      setPickup(lm);
                      setPickupText(lm.name);
                      selectLandmark(lm);
                      setGpsNotice(null);
                    }}
                    className="text-[11px] px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700 hover:border-emerald-400"
                  >
                    Pickup: {lm.area}
                  </button>
                ))}
              </div>
            </Card>

            <Card className="space-y-4">
              <h2 className="font-extrabold text-base">Parcel Details</h2>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400 mb-2">
                  Category
                </label>
                <div className="flex flex-wrap gap-2">
                  {PARCEL_CATEGORIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCategory(c)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                        category === c
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <Input
                  label="Weight (kg)"
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="20"
                  icon={<Scale className="w-4 h-4" />}
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                />
                <Input
                  label="Dimensions (L×W×H)"
                  placeholder="25 x 18 x 10 cm"
                  icon={<Ruler className="w-4 h-4" />}
                  value={dimensions}
                  onChange={(e) => setDimensions(e.target.value)}
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={fragile}
                  onChange={(e) => setFragile(e.target.checked)}
                  className="w-4 h-4 rounded accent-indigo-600"
                />
                Handle as Fragile (+₹20 protective care)
              </label>

              <Input
                label="Delivery Instructions (Optional)"
                placeholder="Call recipient at gate, hand over only with OTP..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </Card>
          </div>

          {/* Right Panel: Photo + AI Check + Fare */}
          <div className="md:col-span-5 space-y-5">
            <Card className="space-y-4">
              <h2 className="font-extrabold text-base">Parcel Photo Check</h2>
              <label className="flex flex-col items-center justify-center gap-2 p-5 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-400 cursor-pointer transition-colors text-center">
                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt="Parcel preview"
                    className="h-36 w-full object-cover rounded-xl"
                  />
                ) : (
                  <>
                    <Camera className="w-8 h-8 text-slate-400" />
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Upload optional parcel photo
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
              </label>

              {photo && (
                <Button
                  type="button"
                  variant="outline"
                  fullWidth
                  loading={analyzing}
                  onClick={() => void handleAiCheck()}
                >
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  Check Parcel Photo
                </Button>
              )}

              {aiResult && <Alert variant="info">{aiResult}</Alert>}
            </Card>

            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">Estimated Courier Fare</span>
                <span className="text-2xl font-black text-indigo-600 dark:text-indigo-400">
                  {formatINR(estimatedFare)}
                </span>
              </div>
              <div className="text-xs text-slate-500 space-y-1">
                <p>Category: <strong>{category}</strong></p>
                <p>Weight: <strong>{weightKg} kg</strong> • {fragile ? 'Fragile Care' : 'Standard'}</p>
              </div>

              {error && <Alert variant="error">{error}</Alert>}

              <Button type="submit" fullWidth size="lg" loading={bookingLoading}>
                Confirm Parcel Pickup • {formatINR(estimatedFare)}
              </Button>

              <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                Protected OTP handoff to recipient
              </p>
            </Card>
          </div>
        </form>
      </main>
    </div>
  );
}
