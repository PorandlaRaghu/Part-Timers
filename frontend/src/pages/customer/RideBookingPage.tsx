import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  MapPin,
  LocateFixed,
  Navigation,
  Clock,
  Star,
  CreditCard,
  Wallet,
  Banknote,
  Smartphone,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Button, Card, Badge, Input, Alert } from '../../components/UI';
import { LiveMap } from '../../components/LiveMap';
import { ServiceIcon, SERVICE_META } from '../../components/ServiceIcon';
import { api, IS_STATIC_DEMO } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useSelectedLocation } from '../../lib/location';
import type { RouteEstimate, ServiceType } from '../../types';
import { CustomerHeader } from './CustomerHeader';
import { formatINR, haversineKm } from './customerData';

const VEHICLES: Array<{ type: ServiceType; label: string; seats: string; base: number; perKm: number; eta: number }> = [
  { type: 'bike', label: 'Bike Taxi', seats: '1 seat', base: 25, perKm: 8, eta: 3 },
  { type: 'auto', label: 'Auto Ride', seats: '3 seats', base: 35, perKm: 12, eta: 5 },
  { type: 'car', label: 'Car AC', seats: '4 seats', base: 60, perKm: 17, eta: 6 },
];

const PAYMENT_METHODS = [
  { id: 'upi', label: 'UPI', icon: Smartphone },
  { id: 'wallet', label: 'Wallet', icon: Wallet },
  { id: 'card', label: 'Card', icon: CreditCard },
  { id: 'cod', label: 'Cash', icon: Banknote },
] as const;

const NEARBY_DRIVERS = [
  { id: 1, name: 'Raghu', rating: 4.9, distance: '0.6 km away', vehicle: 'TS 09 AB 4321' },
  { id: 2, name: 'Srinivas M.', rating: 4.7, distance: '1.1 km away', vehicle: 'TS 07 CD 8820' },
  { id: 3, name: 'Arjun V.', rating: 4.8, distance: '1.4 km away', vehicle: 'TS 08 EF 1904' },
];

export function RideBookingPage() {
  const { vehicle } = useParams<{ vehicle: string }>();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth('customer');
  const {
    location: sharedLocation,
    landmarks,
    detecting,
    gpsStatus,
    selectLandmark,
    detectGPS,
  } = useSelectedLocation();

  const initialType: ServiceType =
    vehicle === 'car' || vehicle === 'auto' || vehicle === 'bike' ? vehicle : 'bike';

  const defaultDrop = landmarks.find((l) => l.name !== sharedLocation.name) || landmarks[2] || landmarks[0];

  const [selectedVehicle, setSelectedVehicle] = useState<ServiceType>(initialType);
  const [pickup, setPickup] = useState({
    name: sharedLocation.name,
    area: sharedLocation.area,
    lat: sharedLocation.lat,
    lng: sharedLocation.lng,
  });
  const [drop, setDrop] = useState(defaultDrop);
  const [pickupText, setPickupText] = useState(sharedLocation.name);
  const [dropText, setDropText] = useState(defaultDrop.name);
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'wallet' | 'card' | 'cod'>('upi');
  const [estimate, setEstimate] = useState<RouteEstimate | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gpsNotice, setGpsNotice] = useState<{ type: 'success' | 'fallback'; text: string } | null>(null);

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
    if (vehicle === 'car' || vehicle === 'auto' || vehicle === 'bike') {
      setSelectedVehicle(vehicle);
    }
  }, [vehicle]);

  useEffect(() => {
    const computeLocalEstimate = (): RouteEstimate => {
      const v = VEHICLES.find((x) => x.type === selectedVehicle) || VEHICLES[0];
      const dist = Math.max(1.2, haversineKm(pickup, drop) * 1.25);
      const dur = Math.max(6, Math.round(dist * (selectedVehicle === 'bike' ? 2.4 : 3.2)));
      const fare = Math.round(v.base + dist * v.perKm);
      return {
        distance_km: Number(dist.toFixed(1)),
        duration_min: dur,
        base_fare: v.base,
        distance_fare: Math.round(dist * v.perKm),
        total_fare: fare,
        mode: 'sandbox',
        nearby_workers_count: 5,
      };
    };

    if (IS_STATIC_DEMO) {
      setEstimate(computeLocalEstimate());
      setEstimating(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setEstimating(true);
      try {
        const res = await api.estimateFare({
          service_type: selectedVehicle,
          pickup_lat: pickup.lat,
          pickup_lng: pickup.lng,
          drop_lat: drop.lat,
          drop_lng: drop.lng,
          pickup_address: pickupText,
          drop_address: dropText,
        });
        if (!cancelled) setEstimate(res);
      } catch {
        if (!cancelled) setEstimate(computeLocalEstimate());
      } finally {
        if (!cancelled) setEstimating(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [selectedVehicle, pickup, drop, pickupText, dropText]);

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
      type: res.ok ? 'success' : 'fallback',
      text: res.message,
    });
  };

  const handleConfirmBooking = async () => {
    setError(null);
    if (!IS_STATIC_DEMO && !isAuthenticated) {
      navigate('/customer/login');
      return;
    }
    setBookingLoading(true);
    try {
      const booking = await api.createBooking({
        service_type: selectedVehicle,
        pickup_address: pickupText,
        pickup_lat: pickup.lat,
        pickup_lng: pickup.lng,
        drop_address: dropText,
        drop_lat: drop.lat,
        drop_lng: drop.lng,
        payment_method: paymentMethod,
        estimated_fare: estimate?.total_fare,
        distance_km: estimate?.distance_km,
        estimated_duration_min: estimate?.duration_min,
      });
      navigate(`/customer/track/${booking.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create booking. Please try again.');
    } finally {
      setBookingLoading(false);
    }
  };

  const meta = SERVICE_META[selectedVehicle];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <CustomerHeader
        title={`Book ${meta.label}`}
        subtitle="Real-time fare estimate & instant partner dispatch"
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid lg:grid-cols-12 gap-6">
        {/* Left Booking Panel */}
        <div className="lg:col-span-5 space-y-5">
          {/* Vehicle Selector Tabs */}
          <Card padding="sm">
            <div className="grid grid-cols-3 gap-2">
              {VEHICLES.map((v) => {
                const active = selectedVehicle === v.type;
                return (
                  <button
                    key={v.type}
                    type="button"
                    onClick={() => {
                      setSelectedVehicle(v.type);
                      navigate(`/customer/rides/${v.type}`, { replace: true });
                    }}
                    className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border transition-all ${
                      active
                        ? 'border-amber-400 bg-amber-50 dark:bg-amber-500/15 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <ServiceIcon type={v.type} size="sm" />
                    <span className="text-xs font-bold">{v.label}</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      {v.seats} • ~{v.eta}m
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Route Inputs */}
          <Card className="space-y-4">
            <div className="space-y-2">
              <Input
                label="Pickup Location"
                value={pickupText}
                onChange={(e) => setPickupText(e.target.value)}
                icon={<MapPin className="w-4 h-4 text-emerald-500" />}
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
              />

              <div className="flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-500 shrink-0">
                  Pickup Landmark:
                </label>
                <select
                  value={landmarks.find((l) => l.name === pickup.name)?.name || ''}
                  onChange={(e) => {
                    const lm = landmarks.find((l) => l.name === e.target.value);
                    if (lm) {
                      setPickup(lm);
                      setPickupText(lm.name);
                      selectLandmark(lm);
                      setGpsNotice(null);
                    }
                  }}
                  aria-label="Select pickup landmark"
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium"
                >
                  {!landmarks.some((l) => l.name === pickup.name) && (
                    <option value="">{pickup.name}</option>
                  )}
                  {landmarks.map((lm) => (
                    <option key={`p-opt-${lm.name}`} value={lm.name}>
                      {lm.area} — {lm.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {(gpsNotice || gpsStatus.type !== 'idle') && (
              <Alert
                variant={(gpsNotice?.type || gpsStatus.type) === 'success' ? 'success' : 'warning'}
                onClose={() => setGpsNotice(null)}
              >
                {gpsNotice?.text || gpsStatus.message}
              </Alert>
            )}

            <div className="space-y-2">
              <Input
                label="Destination"
                value={dropText}
                onChange={(e) => setDropText(e.target.value)}
                icon={<Navigation className="w-4 h-4 text-rose-500" />}
              />

              <div className="flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-500 shrink-0">
                  Drop Landmark:
                </label>
                <select
                  value={landmarks.find((l) => l.name === drop.name)?.name || ''}
                  onChange={(e) => {
                    const lm = landmarks.find((l) => l.name === e.target.value);
                    if (lm) {
                      setDrop(lm);
                      setDropText(lm.name);
                    }
                  }}
                  aria-label="Select drop landmark"
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium"
                >
                  {landmarks.map((lm) => (
                    <option key={`d-opt-${lm.name}`} value={lm.name}>
                      {lm.area} — {lm.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick Hyderabad Landmarks */}
            <div className="space-y-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                  Quick Pickup Landmarks
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {landmarks.slice(0, 5).map((lm) => (
                    <button
                      key={`pick-${lm.name}`}
                      type="button"
                      onClick={() => {
                        setPickup(lm);
                        setPickupText(lm.name);
                        selectLandmark(lm);
                        setGpsNotice(null);
                      }}
                      className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors ${
                        pickup.name === lm.name
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                      }`}
                    >
                      {lm.area}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                  Quick Drop Landmarks
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {landmarks.slice(0, 6).map((lm) => (
                    <button
                      key={`drop-${lm.name}`}
                      type="button"
                      onClick={() => {
                        setDrop(lm);
                        setDropText(lm.name);
                      }}
                      className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors ${
                        drop.name === lm.name
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                          : 'border-slate-200 dark:border-slate-700 hover:border-amber-400'
                      }`}
                    >
                      {lm.area}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </Card>

          {/* Fare Estimate & Payment */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Fare Estimate</h3>
              <Badge variant={estimate?.mode === 'live' ? 'success' : 'primary'}>
                {estimate?.mode === 'live' ? 'Live Maps' : 'Sandbox Route'}
              </Badge>
            </div>

            {estimating ? (
              <p className="text-xs text-slate-500">Calculating optimal route & fare...</p>
            ) : estimate ? (
              <div className="grid grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <div>
                  <p className="text-[10px] text-slate-500 uppercase">Distance</p>
                  <p className="text-sm font-extrabold">{estimate.distance_km.toFixed(1)} km</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500 uppercase">ETA</p>
                  <p className="text-sm font-extrabold inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-amber-500" />
                    {Math.round(estimate.duration_min)} min
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-slate-500 uppercase">Total Fare</p>
                  <p className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                    {formatINR(estimate.total_fare)}
                  </p>
                </div>
              </div>
            ) : null}

            {/* Payment Method */}
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-2">
                Payment Method
              </p>
              <div className="grid grid-cols-4 gap-2">
                {PAYMENT_METHODS.map((pm) => {
                  const Icon = pm.icon;
                  const active = paymentMethod === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`flex flex-col items-center gap-1 py-2.5 px-2 rounded-xl border text-xs font-semibold transition-all ${
                        active
                          ? 'border-amber-400 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {pm.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {error && <Alert variant="error">{error}</Alert>}

            <Button
              fullWidth
              size="lg"
              loading={bookingLoading}
              onClick={() => void handleConfirmBooking()}
            >
              Confirm {meta.shortLabel} • {formatINR(estimate?.total_fare)}
            </Button>

            <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              OTP-verified pickup • Passenger ride insurance included (demo)
            </p>
          </Card>
        </div>

        {/* Right Live Map & Nearby Drivers */}
        <div className="lg:col-span-7 space-y-5">
          <LiveMap
            pickup={{ lat: pickup.lat, lng: pickup.lng, label: pickup.area }}
            drop={{ lat: drop.lat, lng: drop.lng, label: drop.area }}
            vehicleType={selectedVehicle}
            polyline={estimate?.polyline}
            distanceKm={estimate?.distance_km}
            etaMin={estimate?.duration_min}
            height="h-80 sm:h-[420px]"
            title={`${meta.label} Route`}
          />

          <Card>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-500" />
                Nearby Available {meta.shortLabel} Partners
              </h3>
              <Badge variant="success">{NEARBY_DRIVERS.length} online</Badge>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              {NEARBY_DRIVERS.map((d) => (
                <div
                  key={d.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-xs truncate">{d.name}</p>
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-600">
                      <Star className="w-3 h-3 fill-current" />
                      {d.rating}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">{d.vehicle}</p>
                  <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
                    {d.distance}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}
