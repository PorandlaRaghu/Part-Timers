import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  KeyRound,
  MapPin,
  Navigation,
  PhoneCall,
  Shield,
  Sparkles,
  User,
} from 'lucide-react';
import { Badge, Button, Card, Input, Modal } from '../../components/UI';
import { LiveMap } from '../../components/LiveMap';
import { ServiceIcon } from '../../components/ServiceIcon';
import {
  formatCurrency,
  getServiceMeta,
  getWorkflowSteps,
  maskPhone,
  normalizeStepIndex,
} from './workerData';

export interface ActiveJobRecord {
  id: number;
  booking_code?: string;
  service_type: string;
  status: string;
  customer_name: string;
  customer_phone?: string;
  customer_rating?: number;
  pickup_address: string;
  drop_address: string;
  pickup_lat?: number;
  pickup_lng?: number;
  drop_lat?: number;
  drop_lng?: number;
  distance_km?: number;
  estimated_minutes?: number;
  estimated_earnings: number;
  otp_hint?: string;
  is_demo?: boolean;
  items_summary?: string;
}

interface ActiveJobWorkflowProps {
  job: ActiveJobRecord | null;
  onAdvanceStep: (
    job: ActiveJobRecord,
    action: 'reached_pickup' | 'picked_up' | 'start_ride' | 'reached_customer' | 'complete_with_otp',
    otp?: string
  ) => Promise<void>;
  onClearJob?: () => void;
  busy?: boolean;
}

export function ActiveJobWorkflow({
  job,
  onAdvanceStep,
  onClearJob,
  busy = false,
}: ActiveJobWorkflowProps) {
  const [otp, setOtp] = useState('');
  const [otpError, setOtpError] = useState('');
  const [contactOpen, setContactOpen] = useState(false);

  if (!job) {
    return (
      <Card className="p-8 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
          <Navigation className="h-7 w-7" />
        </div>
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">No Active Job Right Now</h3>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
          Stay online to receive incoming ride or delivery offers. Accepted jobs will appear here with step-by-step navigation and OTP completion.
        </p>
      </Card>
    );
  }

  const serviceMeta = getServiceMeta(job.service_type);
  const steps = getWorkflowSteps(job.service_type);
  const currentIdx = normalizeStepIndex(job.status, job.service_type);
  const isCompleted = currentIdx >= steps.length - 1 || job.status.toLowerCase() === 'completed';
  const nextStep = !isCompleted ? steps[currentIdx + 1] : null;

  const handleAction = async () => {
    if (!nextStep || !nextStep.backendAction) return;
    setOtpError('');
    if (nextStep.requiresOtp) {
      const cleaned = otp.trim();
      if (cleaned.length < 4) {
        setOtpError('Please enter the 4-digit OTP provided by the customer.');
        return;
      }
      await onAdvanceStep(job, nextStep.backendAction, cleaned);
      setOtp('');
      return;
    }
    await onAdvanceStep(job, nextStep.backendAction);
  };

  return (
    <div className="space-y-5">
      {/* Header banner */}
      <Card className="overflow-hidden border-0 p-0 shadow-lg">
        <div className={`bg-gradient-to-r ${serviceMeta.bannerClass} px-5 py-4 text-white`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                <ServiceIcon type={job.service_type} size="md" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-white/90">
                    {serviceMeta.shortLabel}
                  </span>
                  {job.booking_code && (
                    <Badge variant="info" className="bg-black/25 text-white border-white/25">
                      #{job.booking_code}
                    </Badge>
                  )}
                  {job.is_demo && (
                    <Badge variant="warning" className="bg-white/25 text-white border-white/30">
                      Demo Workflow
                    </Badge>
                  )}
                </div>
                <h2 className="text-lg font-extrabold">
                  {isCompleted ? 'Job Completed & Earnings Updated!' : steps[currentIdx]?.hint}
                </h2>
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase tracking-wider text-white/80">Est. Earnings</p>
              <p className="text-2xl font-black tabular-nums">{formatCurrency(job.estimated_earnings)}</p>
            </div>
          </div>
        </div>

        {/* Stepper */}
        <div className="bg-white px-5 py-4 dark:bg-slate-900">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {steps.map((step, idx) => {
              const done = idx < currentIdx || isCompleted;
              const active = idx === currentIdx && !isCompleted;
              return (
                <div key={step.key} className="flex items-center gap-2.5 sm:flex-col sm:items-start sm:gap-1.5">
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${
                      done
                        ? 'bg-emerald-500 text-white'
                        : active
                          ? 'bg-amber-500 text-slate-950 ring-4 ring-amber-500/20'
                          : 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {done ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      done || active
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Live Map */}
        <div className="lg:col-span-7">
          <LiveMap
            vehicleType={job.service_type as any}
            pickup={{
              lat: job.pickup_lat || 17.4411,
              lng: job.pickup_lng || 78.4876,
              label: job.pickup_address,
            }}
            drop={{
              lat: job.drop_lat || 17.4447,
              lng: job.drop_lng || 78.4664,
              label: job.drop_address,
            }}
            animateVehicle={!isCompleted}
            height="h-[340px]"
            distanceKm={job.distance_km || 4.8}
            etaMin={job.estimated_minutes || 18}
          />
        </div>

        {/* Customer details + action controls */}
        <div className="flex flex-col gap-4 lg:col-span-5">
          <Card className="p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Customer</p>
                  <p className="font-bold text-slate-900 dark:text-white">{job.customer_name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {maskPhone(job.customer_phone)}
                  </p>
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setContactOpen(true)}>
                <PhoneCall className="h-4 w-4" />
                Contact
              </Button>
            </div>

            <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
              <div className="flex items-start gap-2.5 text-sm">
                <Navigation className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Pickup</p>
                  <p className="font-medium text-slate-800 dark:text-slate-200">{job.pickup_address}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 text-sm">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Drop</p>
                  <p className="font-medium text-slate-800 dark:text-slate-200">{job.drop_address}</p>
                </div>
              </div>
              {job.items_summary && (
                <div className="rounded-xl bg-slate-50 p-2.5 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                  <span className="font-semibold">Items: </span>
                  {job.items_summary}
                </div>
              )}
            </div>
          </Card>

          {/* Action card */}
          <Card className="flex-1 p-4">
            {isCompleted ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex h-full flex-col items-center justify-center py-4 text-center"
              >
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
                  <Sparkles className="h-7 w-7" />
                </div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Earnings Updated!
                </h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {formatCurrency(job.estimated_earnings)} added to today&apos;s earnings and incentive progress.
                </p>
                {onClearJob && (
                  <Button className="mt-4 w-full" onClick={onClearJob}>
                    Ready for Next Order
                  </Button>
                )}
              </motion.div>
            ) : (
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Next Action</p>
                  <p className="mt-0.5 text-sm font-medium text-slate-700 dark:text-slate-200">
                    {nextStep?.hint}
                  </p>
                </div>

                {nextStep?.requiresOtp && (
                  <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-300">
                      <KeyRound className="h-4 w-4" />
                      Enter Customer OTP to Complete
                    </div>
                    <Input
                      placeholder="4-digit OTP (e.g. 1234)"
                      value={otp}
                      maxLength={6}
                      onChange={(e) => {
                        setOtp(e.target.value.replace(/\D/g, ''));
                        setOtpError('');
                      }}
                      className="text-center text-lg font-bold tracking-[0.4em]"
                    />
                    {job.otp_hint && (
                      <p className="text-[11px] text-amber-700/80 dark:text-amber-300/80">
                        Demo hint: {job.otp_hint}
                      </p>
                    )}
                    {otpError && <p className="text-xs font-semibold text-rose-500">{otpError}</p>}
                  </div>
                )}

                <Button
                  className="w-full py-3.5 text-base font-bold"
                  onClick={() => void handleAction()}
                  disabled={busy}
                >
                  {busy ? 'Updating Status...' : nextStep?.actionLabel || 'Advance Step'}
                </Button>
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Protected Contact Modal */}
      <Modal
        open={contactOpen}
        onClose={() => setContactOpen(false)}
        title="Protected Customer Contact"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm text-emerald-800 dark:text-emerald-200">
            <Shield className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
            <p>
              For safety and privacy, direct phone numbers are masked. Use our proxy call bridge to reach{' '}
              <strong>{job.customer_name}</strong> safely.
            </p>
          </div>
          <div className="rounded-xl bg-slate-100 p-4 text-center dark:bg-slate-800">
            <p className="text-xs uppercase tracking-wider text-slate-500">Masked Bridge Number</p>
            <p className="mt-1 text-xl font-black tracking-wider text-slate-900 dark:text-white">
              {maskPhone(job.customer_phone)}
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setContactOpen(false)}>
              Close
            </Button>
            <Button
              onClick={() => {
                setContactOpen(false);
              }}
            >
              <PhoneCall className="h-4 w-4" />
              Connect Bridge Call (Demo)
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
