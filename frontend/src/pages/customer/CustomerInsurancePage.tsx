import { useEffect, useState } from 'react';
import { Shield, ShieldAlert, CheckCircle2, FileText, AlertTriangle } from 'lucide-react';
import { Button, Card, Badge, Alert } from '../../components/UI';
import { EmergencySOSModal } from '../../components/EmergencySOSModal';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { InsurancePolicy } from '../../types';
import { CustomerHeader } from './CustomerHeader';
import { formatINR } from './customerData';

const DEMO_POLICY: InsurancePolicy = {
  id: 1,
  policy_number: 'WRK-PASS-DEMO-2026',
  holder_type: 'customer',
  provider_name: 'Part-Timers Shield Partner (Demo)',
  plan_name: 'Passenger Ride Protection',
  coverage_amount: 500000,
  accident_cover: 500000,
  medical_cover: 100000,
  disability_cover: 250000,
  status: 'demo',
  start_date: '2026-01-01',
  end_date: '2026-12-31',
  is_demo: true,
  eligibility_note: 'Demo/pending policy shown until issued by a licensed insurance partner.',
};

const CLAIM_STEPS = [
  { step: '1', title: 'Trigger SOS / Report', desc: 'Use the Emergency SOS button during or after any incident to alert our safety desk.' },
  { step: '2', title: 'Upload Details', desc: 'Share booking ID, location, brief description, and optional incident photo.' },
  { step: '3', title: 'Claim Verification', desc: 'Our team coordinates with the insurance partner to review eligibility and documents.' },
  { step: '4', title: 'Settlement Status', desc: 'Track claim updates directly in your Part-Timers notifications.' },
];

export function CustomerInsurancePage() {
  const { isAuthenticated } = useAuth('customer');
  const [policy, setPolicy] = useState<InsurancePolicy>(DEMO_POLICY);
  const [sosOpen, setSosOpen] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    api
      .getInsurancePolicies('customer')
      .then((res) => {
        if (Array.isArray(res) && res.length > 0) setPolicy(res[0]);
      })
      .catch(() => {});
  }, [isAuthenticated]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <CustomerHeader
        title="Passenger Ride Insurance"
        subtitle="Coverage details, claim procedure & emergency reporting"
      />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <Alert variant="warning" title="Demo / Pending Policy Notice">
          {policy.eligibility_note ||
            'Insurance details shown here are demo/pending placeholders until verified and issued by an authorized insurance provider.'}
        </Alert>

        <div className="grid md:grid-cols-12 gap-6">
          {/* Policy Card */}
          <div className="md:col-span-7 space-y-5">
            <Card className="bg-gradient-to-br from-sky-600 to-indigo-700 text-white border-0 shadow-xl space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center">
                    <Shield className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wider opacity-85">
                      {policy.provider_name}
                    </p>
                    <h2 className="text-xl font-black">{policy.plan_name}</h2>
                  </div>
                </div>
                <Badge variant="primary" size="md">
                  {policy.status.toUpperCase()}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-2 border-t border-white/20">
                <div>
                  <p className="text-[11px] opacity-80">Policy Number</p>
                  <p className="font-mono font-bold text-sm">{policy.policy_number}</p>
                </div>
                <div>
                  <p className="text-[11px] opacity-80">Total Coverage</p>
                  <p className="font-black text-2xl">{formatINR(policy.coverage_amount)}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-white/15">
                  <p className="opacity-80 text-[10px]">Accident</p>
                  <p className="font-bold">{formatINR(policy.accident_cover || policy.coverage_amount)}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-white/15">
                  <p className="opacity-80 text-[10px]">Medical</p>
                  <p className="font-bold">{formatINR(policy.medical_cover || 100000)}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-white/15">
                  <p className="opacity-80 text-[10px]">Disability</p>
                  <p className="font-bold">{formatINR(policy.disability_cover || 250000)}</p>
                </div>
              </div>
            </Card>

            <Card className="space-y-4">
              <h3 className="font-extrabold text-base flex items-center gap-2">
                <FileText className="w-5 h-5 text-sky-500" />
                How to File a Claim
              </h3>
              <div className="grid sm:grid-cols-2 gap-3">
                {CLAIM_STEPS.map((c) => (
                  <div
                    key={c.step}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1"
                  >
                    <span className="inline-flex w-6 h-6 rounded-full bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300 text-xs font-black items-center justify-center">
                      {c.step}
                    </span>
                    <p className="font-bold text-sm">{c.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{c.desc}</p>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Emergency Report Trigger */}
          <div className="md:col-span-5 space-y-5">
            <Card className="space-y-4 border-rose-200 dark:border-rose-500/30">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 flex items-center justify-center">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-lg">Report an Accident / SOS</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  If you experienced an accident or safety emergency during a Part-Timers ride,
                  submit an incident report immediately to alert the admin safety desk and dial
                  112 / 108.
                </p>
              </div>
              <Button variant="danger" fullWidth size="lg" onClick={() => setSosOpen(true)}>
                <AlertTriangle className="w-4 h-4" />
                Open Emergency SOS Report
              </Button>
            </Card>

            <Card className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
              <p className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                Eligibility Summary
              </p>
              <p>• Applies to eligible Bike, Auto, and Car rides booked inside Part-Timers.</p>
              <p>• Valid from trip OTP start until trip completion.</p>
              <p>• Status stays <strong>demo / pending</strong> until live policy issuance.</p>
            </Card>
          </div>
        </div>
      </main>

      <EmergencySOSModal open={sosOpen} onClose={() => setSosOpen(false)} role="customer" />
    </div>
  );
}
