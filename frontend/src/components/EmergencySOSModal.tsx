import React, { useState } from 'react';
import {
  AlertTriangle,
  PhoneCall,
  ShieldAlert,
  Camera,
  CheckCircle2,
  MapPin,
} from 'lucide-react';
import { Modal, Button, Input, Alert, Badge } from './UI';
import { api } from '../lib/api';
import type { UserRole } from '../types';

export interface EmergencySOSModalProps {
  open: boolean;
  onClose: () => void;
  role: UserRole;
  bookingId?: number | string | null;
  defaultLocation?: string;
  lat?: number;
  lng?: number;
}

const EMERGENCY_NUMBERS = [
  { label: 'National Emergency', number: '112', color: 'bg-rose-600 hover:bg-rose-700' },
  { label: 'Ambulance', number: '108', color: 'bg-red-600 hover:bg-red-700' },
  { label: 'Police Control', number: '100', color: 'bg-slate-800 hover:bg-slate-900 dark:bg-slate-700' },
];

export function EmergencySOSModal({
  open,
  onClose,
  role,
  bookingId,
  defaultLocation = '',
  lat,
  lng,
}: EmergencySOSModalProps) {
  const [incidentType, setIncidentType] = useState('accident');
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('high');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState(defaultLocation);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhoto(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const formData = new FormData();
      if (bookingId) formData.append('booking_id', String(bookingId));
      formData.append('incident_type', incidentType);
      formData.append('severity', severity);
      formData.append(
        'description',
        description.trim() || 'Emergency SOS triggered from Part-Timers app'
      );
      formData.append('location_address', location || 'Hyderabad (Live GPS)');
      if (lat !== undefined) formData.append('lat', String(lat));
      if (lng !== undefined) formData.append('lng', String(lng));
      formData.append('emergency_called', 'true');
      if (photo) formData.append('photo', photo);

      await api.submitAccidentReport(formData, role);
      setSubmitted(true);
    } catch (err) {
      // Even if offline/demo backend not reached, show safe confirmation guidance
      setError(
        err instanceof Error
          ? `${err.message}. Please dial 112/108 immediately if urgent.`
          : 'Could not reach server. Please dial 112 immediately.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetAndClose = () => {
    setSubmitted(false);
    setDescription('');
    setPhoto(null);
    setPhotoPreview(null);
    setError(null);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleResetAndClose}
      title={
        <span className="inline-flex items-center gap-2 text-rose-600 dark:text-rose-400">
          <ShieldAlert className="w-5 h-5" />
          Emergency SOS & Accident Report
        </span>
      }
      subtitle="Immediate assistance & incident reporting directly to Part-Timers Admin Safety Desk"
      size="md"
    >
      {submitted ? (
        <div className="text-center py-6 space-y-4">
          <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div>
            <h4 className="text-lg font-bold text-slate-900 dark:text-white">
              SOS Alert Sent to Safety Team
            </h4>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Our admin command center has received your incident report
              {bookingId ? ` for Booking #${bookingId}` : ''}. If anyone is injured, call 108 or 112 right now.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-2">
            {EMERGENCY_NUMBERS.map((item) => (
              <a
                key={item.number}
                href={`tel:${item.number}`}
                className={`${item.color} text-white rounded-xl py-2.5 px-2 text-center text-xs font-bold flex flex-col items-center gap-1`}
              >
                <PhoneCall className="w-4 h-4" />
                <span>{item.number}</span>
                <span className="opacity-85 font-normal text-[10px]">{item.label}</span>
              </a>
            ))}
          </div>
          <Button variant="secondary" fullWidth onClick={handleResetAndClose}>
            Done
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            {EMERGENCY_NUMBERS.map((item) => (
              <a
                key={item.number}
                href={`tel:${item.number}`}
                className={`${item.color} text-white rounded-2xl p-3 text-center transition-transform active:scale-95 flex flex-col items-center gap-1 shadow-sm`}
              >
                <PhoneCall className="w-5 h-5" />
                <span className="text-lg font-extrabold leading-none">{item.number}</span>
                <span className="text-[11px] opacity-90">{item.label}</span>
              </a>
            ))}
          </div>

          {bookingId && (
            <div className="flex items-center justify-between bg-slate-100 dark:bg-slate-800 rounded-xl px-3.5 py-2.5 text-xs">
              <span className="text-slate-600 dark:text-slate-300 font-medium">
                Linked Booking ID
              </span>
              <Badge variant="danger">#{bookingId}</Badge>
            </div>
          )}

          {error && <Alert variant="error">{error}</Alert>}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400 mb-1.5">
                Incident Type
              </label>
              <select
                value={incidentType}
                onChange={(e) => setIncidentType(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm px-3 py-2.5"
              >
                <option value="accident">Road Accident</option>
                <option value="medical">Medical Emergency</option>
                <option value="safety_threat">Safety / Harassment</option>
                <option value="vehicle_breakdown">Vehicle Breakdown</option>
                <option value="parcel_damage">Lost / Damaged Parcel</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400 mb-1.5">
                Severity
              </label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as 'low' | 'medium' | 'high' | 'critical')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm px-3 py-2.5"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          <Input
            label="Location / Landmark"
            placeholder="e.g. Banjara Hills Road No 12, Hyderabad"
            icon={<MapPin className="w-4 h-4" />}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400 mb-1.5">
              Incident Details
            </label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly describe what happened and any assistance needed..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-rose-400/50"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400 mb-1.5">
              Evidence / Incident Photo (Optional)
            </label>
            <label className="flex items-center gap-3 p-3 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-rose-400 cursor-pointer transition-colors">
              <Camera className="w-5 h-5 text-slate-500 shrink-0" />
              <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
                {photo ? photo.name : 'Upload photo from camera or gallery'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="hidden"
              />
            </label>
            {photoPreview && (
              <img
                src={photoPreview}
                alt="Incident preview"
                className="mt-2 h-28 w-full object-cover rounded-xl border border-slate-200 dark:border-slate-700"
              />
            )}
          </div>

          <div className="flex items-center gap-2 pt-2">
            <Button variant="outline" type="button" onClick={handleResetAndClose} className="flex-1">
              Cancel
            </Button>
            <Button variant="danger" type="submit" loading={submitting} className="flex-1">
              <AlertTriangle className="w-4 h-4" />
              Send SOS & Report
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export function EmergencySOSButton({
  onClick,
  compact = false,
  className = '',
}: {
  onClick: () => void;
  compact?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white font-bold rounded-xl shadow-sm transition-all ${
        compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
      } ${className}`}
    >
      <ShieldAlert className="w-4 h-4 animate-pulse" />
      <span>SOS</span>
    </button>
  );
}
