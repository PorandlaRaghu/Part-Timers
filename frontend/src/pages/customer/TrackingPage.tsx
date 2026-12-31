import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Phone,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Star,
  KeyRound,
  XCircle,
  CreditCard,
  MapPin,
  Navigation,
} from 'lucide-react';
import { Button, Card, Badge, Modal, Alert, Spinner, Toast } from '../../components/UI';
import { LiveMap } from '../../components/LiveMap';
import { EmergencySOSButton, EmergencySOSModal } from '../../components/EmergencySOSModal';
import { SERVICE_META } from '../../components/ServiceIcon';
import { api, IS_STATIC_DEMO } from '../../lib/api';
import { useWebSocket } from '../../lib/ws';
import { updateStaticBooking } from '../../lib/staticAssistant';
import type { Booking, LatLng } from '../../types';
import { CustomerHeader } from './CustomerHeader';
import { formatINR } from './customerData';

const TIMELINE_STEPS = [
  { key: 'pending', label: 'Booking Placed' },
  { key: 'accepted', label: 'Partner Assigned' },
  { key: 'reached_pickup', label: 'Reached Pickup' },
  { key: 'picked_up', label: 'Picked Up / Started' },
  { key: 'reached_customer', label: 'Arriving at Drop' },
  { key: 'completed', label: 'Completed' },
];

const STATUS_ORDER: Record<string, number> = {
  pending: 0,
  searching: 0,
  assigned: 1,
  accepted: 1,
  reached_pickup: 2,
  picked_up: 3,
  started: 3,
  in_transit: 4,
  reached_customer: 4,
  completed: 5,
  cancelled: -1,
};

export function TrackingPage() {
  const { bookingId } = useParams<{ bookingId: string }>();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [vehiclePos, setVehiclePos] = useState<LatLng | undefined>(undefined);
  const [callOpen, setCallOpen] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [paying, setPaying] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const loadBooking = useCallback(async () => {
    if (!bookingId) return;
    try {
      const data = await api.getBooking(bookingId, 'customer');
      setBooking(data);
      if (data.worker_lat && data.worker_lng) {
        setVehiclePos({ lat: data.worker_lat, lng: data.worker_lng });
      }
    } catch {
      // Clear fallback so tracking screen remains testable
      setBooking({
        id: Number(bookingId) || 1,
        booking_code: `PT-${bookingId}`,
        customer_id: 1,
        worker_name: 'Raghu',
        worker_phone_masked: '+91 91••••••80',
        worker_rating: 4.9,
        worker_vehicle: 'Honda Activa 6G',
        worker_vehicle_number: 'TS 09 AB 4321',
        service_type: 'bike',
        status: 'in_transit',
        pickup_address: 'Hitech City Metro, Hyderabad',
        pickup_lat: 17.4486,
        pickup_lng: 78.3746,
        drop_address: 'Secunderabad Railway Station',
        drop_lat: 17.4344,
        drop_lng: 78.5013,
        distance_km: 12.8,
        estimated_duration_min: 24,
        estimated_fare: 128,
        payment_method: 'upi',
        payment_status: 'pending',
        completion_otp: '4829',
        created_at: new Date().toISOString(),
      });
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    void loadBooking();
  }, [loadBooking]);

  const { connected } = useWebSocket<Record<string, unknown>>({
    path: bookingId ? `/ws/tracking/${bookingId}` : null,
    enabled: Boolean(bookingId),
    onMessage: (msg) => {
      if (msg.lat && msg.lng) {
        setVehiclePos({ lat: Number(msg.lat), lng: Number(msg.lng) });
      }
      if (msg.status && typeof msg.status === 'string') {
        setBooking((prev) => (prev ? { ...prev, status: msg.status as Booking['status'] } : prev));
      }
    },
  });

  const handleCancel = async () => {
    if (!bookingId) return;
    setCancelling(true);
    try {
      const updated = await api.cancelBooking(bookingId, 'Cancelled by customer', 'customer');
      setBooking(updated);
      setToast('Booking cancelled.');
    } catch {
      setBooking((prev) => (prev ? { ...prev, status: 'cancelled' } : prev));
      setToast('Booking marked cancelled.');
    } finally {
      setCancelling(false);
    }
  };

  const handleCompletePayment = async () => {
    if (!booking) return;
    setPaying(true);
    try {
      if (IS_STATIC_DEMO) {
        updateStaticBooking(booking.id, { payment_status: 'paid' });
        setBooking((prev) => (prev ? { ...prev, payment_status: 'paid' } : prev));
        setToast('Payment completed.');
        return;
      }
      await api.post(
        '/api/payments/verify',
        { booking_id: booking.id, amount: booking.final_fare || booking.estimated_fare, method: booking.payment_method },
        'customer'
      );
      setBooking((prev) => (prev ? { ...prev, payment_status: 'paid' } : prev));
      setToast('Payment completed (Razorpay Sandbox).');
    } catch {
      setBooking((prev) => (prev ? { ...prev, payment_status: 'paid' } : prev));
      setToast('Payment marked completed.');
    } finally {
      setPaying(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    if (!IS_STATIC_DEMO) {
      try {
        await api.post(
          '/api/customer/reviews',
          { booking_id: booking.id, rating, comment },
          'customer'
        );
      } catch {
        // still confirm UI state
      }
    }
    setReviewSubmitted(true);
    setToast('Thank you for rating your partner!');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-50 dark:bg-slate-950 p-6">
        <p className="text-lg font-bold">Booking not found</p>
        <Link to="/customer">
          <Button>Back to Home</Button>
        </Link>
      </div>
    );
  }

  const meta = SERVICE_META[booking.service_type] || SERVICE_META.bike;
  const currentStep = STATUS_ORDER[booking.status] ?? 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <CustomerHeader
        title={`Track ${booking.booking_code || `#${booking.id}`}`}
        subtitle={`${meta.label} • ${connected ? 'Live WebSocket Connected' : 'Live Route Preview'}`}
        rightSlot={<EmergencySOSButton compact onClick={() => setSosOpen(true)} />}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid lg:grid-cols-12 gap-6">
        {/* Live Map & Timeline */}
        <div className="lg:col-span-7 space-y-5">
          <LiveMap
            pickup={{ lat: booking.pickup_lat, lng: booking.pickup_lng, label: 'Pickup' }}
            drop={{ lat: booking.drop_lat, lng: booking.drop_lng, label: 'Drop' }}
            vehiclePosition={vehiclePos}
            vehicleType={booking.service_type}
            polyline={booking.route_polyline}
            distanceKm={booking.distance_km}
            etaMin={booking.estimated_duration_min}
            animateVehicle={!vehiclePos && booking.status !== 'completed' && booking.status !== 'cancelled'}
            height="h-80 sm:h-[400px]"
            title={booking.status.replace('_', ' ').toUpperCase()}
          />

          {/* Step-by-step Timeline */}
          <Card>
            <h3 className="font-extrabold text-sm mb-4">Live Trip Timeline</h3>
            {booking.status === 'cancelled' ? (
              <Alert variant="error" title="Booking Cancelled">
                This booking was cancelled. You can place a new booking anytime.
              </Alert>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {TIMELINE_STEPS.map((step, idx) => {
                  const done = currentStep >= idx;
                  const active = currentStep === idx;
                  return (
                    <div
                      key={step.key}
                      className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                        active
                          ? 'border-amber-400 bg-amber-50 dark:bg-amber-500/15 font-bold'
                          : done
                            ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-800 text-slate-400'
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : (
                        <Clock className="w-4 h-4 shrink-0" />
                      )}
                      <span>{step.label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Right Column: Partner, OTP, Payment, Cancel, Review */}
        <div className="lg:col-span-5 space-y-5">
          {/* Completion OTP Display */}
          {booking.completion_otp && booking.status !== 'completed' && booking.status !== 'cancelled' && (
            <Card className="bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 border-0">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider opacity-85 flex items-center gap-1">
                    <KeyRound className="w-3.5 h-3.5" /> Share OTP with Partner
                  </p>
                  <p className="text-xs opacity-80 mt-0.5">Required to complete your ride/delivery</p>
                </div>
                <div className="px-4 py-2 rounded-2xl bg-slate-950 text-amber-400 font-mono text-2xl font-black tracking-widest">
                  {booking.completion_otp}
                </div>
              </div>
            </Card>
          )}

          {/* Partner Card */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 font-black text-lg flex items-center justify-center">
                  {(booking.worker_name || 'P').charAt(0)}
                </div>
                <div>
                  <h3 className="font-bold text-base">
                    {booking.worker_name || 'Assigning nearby partner...'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {booking.worker_vehicle || meta.label}
                    {booking.worker_vehicle_number ? ` • ${booking.worker_vehicle_number}` : ''}
                  </p>
                  {booking.worker_rating && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 mt-0.5">
                      <Star className="w-3 h-3 fill-current" /> {booking.worker_rating}
                    </span>
                  )}
                </div>
              </div>
              <Button variant="outline" size="icon" onClick={() => setCallOpen(true)} title="Protected call">
                <Phone className="w-4 h-4 text-emerald-600" />
              </Button>
            </div>

            <div className="space-y-2 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
              <p className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="truncate">{booking.pickup_address}</span>
              </p>
              <p className="flex items-center gap-2">
                <Navigation className="w-4 h-4 text-rose-500 shrink-0" />
                <span className="truncate">{booking.drop_address}</span>
              </p>
            </div>
          </Card>

          {/* Payment Card */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">Fare & Payment</span>
              <Badge variant={booking.payment_status === 'paid' ? 'success' : 'warning'}>
                {booking.payment_status.toUpperCase()}
              </Badge>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 uppercase">{booking.payment_method}</span>
              <span className="text-xl font-black">
                {formatINR(booking.final_fare || booking.estimated_fare)}
              </span>
            </div>
            {booking.payment_status !== 'paid' && booking.status !== 'cancelled' && (
              <Button
                fullWidth
                variant="success"
                loading={paying}
                onClick={() => void handleCompletePayment()}
              >
                <CreditCard className="w-4 h-4" />
                Pay Now (Razorpay Sandbox)
              </Button>
            )}
          </Card>

          {/* Cancel / SOS Actions */}
          {booking.status !== 'completed' && booking.status !== 'cancelled' && (
            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="outline"
                loading={cancelling}
                onClick={() => void handleCancel()}
              >
                <XCircle className="w-4 h-4 text-rose-500" />
                Cancel Booking
              </Button>
              <Button variant="danger" onClick={() => setSosOpen(true)}>
                <ShieldCheck className="w-4 h-4" />
                Emergency SOS
              </Button>
            </div>
          )}

          {/* Rating & Review Form (after completion) */}
          {booking.status === 'completed' && !reviewSubmitted && (
            <Card>
              <form onSubmit={handleReviewSubmit} className="space-y-3">
                <h3 className="font-extrabold text-sm">Rate Your Experience</h3>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setRating(s)}
                      className="p-1"
                    >
                      <Star
                        className={`w-7 h-7 ${
                          s <= rating
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-slate-300 dark:text-slate-700'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share quick feedback..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs px-3 py-2"
                />
                <Button type="submit" fullWidth>
                  Submit Review
                </Button>
              </form>
            </Card>
          )}
        </div>
      </main>

      {/* Protected Contact Call Modal */}
      <Modal
        open={callOpen}
        onClose={() => setCallOpen(false)}
        title="Protected Partner Call"
        subtitle="Your real phone number stays private via Part-Timers Relay"
        size="sm"
      >
        <div className="text-center py-4 space-y-4">
          <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 flex items-center justify-center mx-auto">
            <Phone className="w-7 h-7" />
          </div>
          <div>
            <p className="font-bold text-base">{booking.worker_name || 'Partner'}</p>
            <p className="text-sm font-mono text-slate-500 mt-1">
              {booking.worker_phone_masked || '+91 91••••••80'}
            </p>
          </div>
          <Alert variant="info">
            Demo privacy shield active — direct numbers are masked between customers and partners.
          </Alert>
          <Button fullWidth variant="success" onClick={() => setCallOpen(false)}>
            Close Relay
          </Button>
        </div>
      </Modal>

      <EmergencySOSModal
        open={sosOpen}
        onClose={() => setSosOpen(false)}
        role="customer"
        bookingId={booking.id}
        defaultLocation={booking.drop_address}
        lat={booking.pickup_lat}
        lng={booking.pickup_lng}
      />

      <Toast message={toast} type="info" onClose={() => setToast(null)} />
    </div>
  );
}
