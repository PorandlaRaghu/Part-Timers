import { useEffect, useMemo, useState } from 'react';
import {
  Navigation,
  MapPin,
  Clock,
  Route as RouteIcon,
  Layers,
  Info,
} from 'lucide-react';
import type { LatLng, ServiceType } from '../types';
import { SERVICE_META, ServiceIconGlyph } from './ServiceIcon';

export interface LiveMapMarker {
  id: string | number;
  lat: number;
  lng: number;
  label?: string;
  type: 'pickup' | 'drop' | 'store' | 'vehicle';
  serviceType?: ServiceType;
}

export interface LiveMapProps {
  pickup?: LatLng;
  drop?: LatLng;
  vehiclePosition?: LatLng;
  vehicleType?: ServiceType;
  markers?: LiveMapMarker[];
  polyline?: LatLng[];
  alternativePolyline?: LatLng[];
  distanceKm?: number;
  etaMin?: number;
  animateVehicle?: boolean;
  height?: string;
  showControls?: boolean;
  title?: string;
}

const HYD_BOUNDS = {
  minLat: 17.34,
  maxLat: 17.50,
  minLng: 78.34,
  maxLng: 78.54,
};

const LANDMARKS = [
  { name: 'Hitech City', lat: 17.4435, lng: 78.3772 },
  { name: 'Gachibowli', lat: 17.4401, lng: 78.3489 },
  { name: 'Jubilee Hills', lat: 17.4312, lng: 78.4071 },
  { name: 'Banjara Hills', lat: 17.4156, lng: 78.4347 },
  { name: 'Ameerpet', lat: 17.4375, lng: 78.4483 },
  { name: 'Begumpet', lat: 17.4447, lng: 78.4664 },
  { name: 'Secunderabad', lat: 17.4399, lng: 78.4983 },
  { name: 'Koti', lat: 17.3850, lng: 78.4867 },
  { name: 'Charminar', lat: 17.3616, lng: 78.4747 },
  { name: 'Madhapur', lat: 17.4483, lng: 78.3915 },
];

function projectToSvg(lat: number, lng: number, width = 800, height = 420) {
  const x =
    ((lng - HYD_BOUNDS.minLng) / (HYD_BOUNDS.maxLng - HYD_BOUNDS.minLng)) *
    (width - 80) +
    40;
  const y =
    (1 - (lat - HYD_BOUNDS.minLat) / (HYD_BOUNDS.maxLat - HYD_BOUNDS.minLat)) *
    (height - 70) +
    35;
  return {
    x: Math.max(24, Math.min(width - 24, x)),
    y: Math.max(24, Math.min(height - 24, y)),
  };
}

function buildCurvePath(points: Array<{ x: number; y: number }>) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) {
    const midX = (points[0].x + points[1].x) / 2;
    const midY = (points[0].y + points[1].y) / 2 - 22;
    return `M ${points[0].x} ${points[0].y} Q ${midX} ${midY} ${points[1].x} ${points[1].y}`;
  }
  return points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
}

function buildAltCurvePath(start: { x: number; y: number }, end: { x: number; y: number }) {
  const midX = (start.x + end.x) / 2 + 28;
  const midY = (start.y + end.y) / 2 + 44;
  return `M ${start.x} ${start.y} Q ${midX} ${midY} ${end.x} ${end.y}`;
}

export function LiveMap({
  pickup = { lat: 17.4435, lng: 78.3772, label: 'Hitech City' },
  drop = { lat: 17.4399, lng: 78.4983, label: 'Secunderabad' },
  vehiclePosition,
  vehicleType = 'bike',
  markers = [],
  polyline,
  alternativePolyline,
  distanceKm,
  etaMin,
  animateVehicle = true,
  height = 'h-72 sm:h-80',
  showControls = true,
  title,
}: LiveMapProps) {
  const hasGoogleKey = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);
  const [useAltRoute, setUseAltRoute] = useState(false);
  const [progress, setProgress] = useState(0.28);

  const meta = SERVICE_META[vehicleType] || SERVICE_META.bike;

  useEffect(() => {
    if (!animateVehicle || vehiclePosition) return;
    const interval = window.setInterval(() => {
      setProgress((prev) => (prev >= 0.96 ? 0.06 : prev + 0.012));
    }, 120);
    return () => window.clearInterval(interval);
  }, [animateVehicle, vehiclePosition]);

  const pickupPt = useMemo(() => projectToSvg(pickup.lat, pickup.lng), [pickup.lat, pickup.lng]);
  const dropPt = useMemo(() => projectToSvg(drop.lat, drop.lng), [drop.lat, drop.lng]);

  const primaryPoints = useMemo(() => {
    if (polyline && polyline.length >= 2) {
      return polyline.map((p) => projectToSvg(p.lat, p.lng));
    }
    return [pickupPt, dropPt];
  }, [polyline, pickupPt, dropPt]);

  const primaryPathD = useMemo(() => buildCurvePath(primaryPoints), [primaryPoints]);
  const altPathD = useMemo(() => {
    if (alternativePolyline && alternativePolyline.length >= 2) {
      return buildCurvePath(alternativePolyline.map((p) => projectToSvg(p.lat, p.lng)));
    }
    return buildAltCurvePath(pickupPt, dropPt);
  }, [alternativePolyline, pickupPt, dropPt]);

  const animatedVehiclePt = useMemo(() => {
    if (vehiclePosition) {
      return projectToSvg(vehiclePosition.lat, vehiclePosition.lng);
    }
    if (useAltRoute) {
      const midX = (pickupPt.x + dropPt.x) / 2 + 28;
      const midY = (pickupPt.y + dropPt.y) / 2 + 44;
      const t = progress;
      return {
        x: (1 - t) * (1 - t) * pickupPt.x + 2 * (1 - t) * t * midX + t * t * dropPt.x,
        y: (1 - t) * (1 - t) * pickupPt.y + 2 * (1 - t) * t * midY + t * t * dropPt.y,
      };
    }
    if (primaryPoints.length >= 2) {
      if (primaryPoints.length === 2) {
        const midX = (pickupPt.x + dropPt.x) / 2;
        const midY = (pickupPt.y + dropPt.y) / 2 - 22;
        const t = progress;
        return {
          x: (1 - t) * (1 - t) * pickupPt.x + 2 * (1 - t) * t * midX + t * t * dropPt.x,
          y: (1 - t) * (1 - t) * pickupPt.y + 2 * (1 - t) * t * midY + t * t * dropPt.y,
        };
      }
      const scaled = progress * (primaryPoints.length - 1);
      const i = Math.min(primaryPoints.length - 2, Math.floor(scaled));
      const f = scaled - i;
      return {
        x: primaryPoints[i].x + (primaryPoints[i + 1].x - primaryPoints[i].x) * f,
        y: primaryPoints[i].y + (primaryPoints[i + 1].y - primaryPoints[i].y) * f,
      };
    }
    return pickupPt;
  }, [vehiclePosition, useAltRoute, pickupPt, dropPt, primaryPoints, progress]);

  const lakePt = projectToSvg(17.4239, 78.4738);

  return (
    <div
      className={`relative w-full ${height} rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 shadow-soft select-none`}
    >
      {/* Interactive Hyderabad SVG Map */}
      <svg
        viewBox="0 0 800 420"
        className="w-full h-full object-cover"
        preserveAspectRatio="xMidYMid slice"
        aria-label={title || 'Hyderabad live route map'}
      >
        <defs>
          <pattern id="cityGrid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path
              d="M 40 0 L 0 0 0 40"
              fill="none"
              className="stroke-slate-200/90 dark:stroke-slate-800/80"
              strokeWidth="1"
            />
          </pattern>
          <linearGradient id="routeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={meta.hex} />
            <stop offset="100%" stopColor="#10b981" />
          </linearGradient>
        </defs>

        {/* Base background */}
        <rect
          width="800"
          height="420"
          className="fill-slate-100 dark:fill-slate-950"
        />
        <rect width="800" height="420" fill="url(#cityGrid)" />

        {/* Green parks / zones */}
        <ellipse cx="260" cy="185" rx="68" ry="38" className="fill-emerald-200/40 dark:fill-emerald-900/20" />
        <ellipse cx="145" cy="215" rx="52" ry="32" className="fill-emerald-200/35 dark:fill-emerald-900/20" />
        <ellipse cx="620" cy="310" rx="58" ry="28" className="fill-emerald-200/35 dark:fill-emerald-900/20" />

        {/* Hussain Sagar lake */}
        <path
          d={`M ${lakePt.x - 42} ${lakePt.y - 12} Q ${lakePt.x - 10} ${lakePt.y - 38} ${lakePt.x + 28} ${lakePt.y - 16} Q ${lakePt.x + 42} ${lakePt.y + 18} ${lakePt.x} ${lakePt.y + 28} Q ${lakePt.x - 36} ${lakePt.y + 22} ${lakePt.x - 42} ${lakePt.y - 12} Z`}
          className="fill-sky-300/60 dark:fill-sky-800/40 stroke-sky-400/50 dark:stroke-sky-600/30"
          strokeWidth="1.5"
        />

        {/* Major arterial roads */}
        <g className="stroke-white dark:stroke-slate-800" strokeWidth="6" strokeLinecap="round">
          <path d="M 30 165 Q 250 155 470 175 T 780 150" fill="none" />
          <path d="M 60 280 Q 320 260 540 245 T 780 270" fill="none" />
          <path d="M 190 20 Q 210 180 260 400" fill="none" />
          <path d="M 450 20 Q 435 190 480 400" fill="none" />
          <path d="M 610 20 Q 600 200 580 400" fill="none" />
        </g>

        {/* Secondary roads */}
        <g className="stroke-slate-200 dark:stroke-slate-800/60" strokeWidth="2.5">
          <path d="M 100 70 L 720 110" fill="none" />
          <path d="M 80 340 L 740 315" fill="none" />
          <path d="M 320 35 L 360 390" fill="none" />
        </g>

        {/* Landmark labels */}
        {LANDMARKS.map((lm) => {
          const p = projectToSvg(lm.lat, lm.lng);
          return (
            <g key={lm.name} transform={`translate(${p.x}, ${p.y})`}>
              <circle r="2.5" className="fill-slate-400 dark:fill-slate-600" />
              <text
                x="6"
                y="3"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-medium"
                style={{ fontSize: '10px' }}
              >
                {lm.name}
              </text>
            </g>
          );
        })}

        {/* Alternative route (clickable/toggleable) */}
        <path
          d={altPathD}
          fill="none"
          stroke={useAltRoute ? '#0ea5e9' : '#94a3b8'}
          strokeWidth={useAltRoute ? 5 : 3}
          strokeDasharray={useAltRoute ? '10 6' : '6 6'}
          strokeOpacity={useAltRoute ? 0.95 : 0.45}
          strokeLinecap="round"
          className={useAltRoute ? 'animate-route-dash' : ''}
        />

        {/* Primary route */}
        <path
          d={primaryPathD}
          fill="none"
          stroke={useAltRoute ? '#94a3b8' : 'url(#routeGrad)'}
          strokeWidth={useAltRoute ? 3 : 6}
          strokeOpacity={useAltRoute ? 0.4 : 0.25}
          strokeLinecap="round"
        />
        <path
          d={primaryPathD}
          fill="none"
          stroke={useAltRoute ? '#94a3b8' : 'url(#routeGrad)'}
          strokeWidth={useAltRoute ? 2.5 : 4.5}
          strokeDasharray="10 7"
          strokeOpacity={useAltRoute ? 0.55 : 1}
          strokeLinecap="round"
          className={useAltRoute ? '' : 'animate-route-dash'}
        />

        {/* Pickup Pin */}
        <g transform={`translate(${pickupPt.x}, ${pickupPt.y})`}>
          <circle r="13" fill="#10b981" fillOpacity="0.22" />
          <circle r="7" fill="#10b981" stroke="#ffffff" strokeWidth="2.5" />
          {pickup.label && (
            <g transform="translate(0, -22)">
              <rect
                x="-46"
                y="-11"
                width="92"
                height="18"
                rx="9"
                className="fill-slate-900 dark:fill-white"
              />
              <text
                textAnchor="middle"
                y="2"
                className="fill-white dark:fill-slate-900 font-semibold"
                style={{ fontSize: '9px' }}
              >
                {pickup.label.slice(0, 16)}
              </text>
            </g>
          )}
        </g>

        {/* Drop Pin */}
        <g transform={`translate(${dropPt.x}, ${dropPt.y})`}>
          <circle r="13" fill="#ef4444" fillOpacity="0.22" />
          <circle r="7" fill="#ef4444" stroke="#ffffff" strokeWidth="2.5" />
          {drop.label && (
            <g transform="translate(0, -22)">
              <rect
                x="-46"
                y="-11"
                width="92"
                height="18"
                rx="9"
                className="fill-rose-600"
              />
              <text
                textAnchor="middle"
                y="2"
                fill="#ffffff"
                className="font-semibold"
                style={{ fontSize: '9px' }}
              >
                {drop.label.slice(0, 16)}
              </text>
            </g>
          )}
        </g>

        {/* Extra Markers */}
        {markers.map((m) => {
          const mp = projectToSvg(m.lat, m.lng);
          const color =
            m.type === 'store'
              ? '#8b5cf6'
              : m.type === 'pickup'
                ? '#10b981'
                : m.type === 'drop'
                  ? '#ef4444'
                  : SERVICE_META[m.serviceType || 'bike'].hex;
          return (
            <g key={m.id} transform={`translate(${mp.x}, ${mp.y})`}>
              <circle r="9" fill={color} fillOpacity="0.25" />
              <circle r="5" fill={color} stroke="#fff" strokeWidth="2" />
            </g>
          );
        })}

        {/* Animated Vehicle Marker */}
        <g
          transform={`translate(${animatedVehiclePt.x}, ${animatedVehiclePt.y})`}
          style={{ transition: 'transform 120ms linear' }}
        >
          <circle r="18" fill={meta.hex} fillOpacity="0.25" className="animate-pulse" />
          <circle r="14" fill={meta.hex} stroke="#ffffff" strokeWidth="2.5" />
          <foreignObject x="-8" y="-8" width="16" height="16">
            <div className="w-4 h-4 flex items-center justify-center text-white">
              <ServiceIconGlyph type={vehicleType} className="w-3.5 h-3.5" />
            </div>
          </foreignObject>
        </g>
      </svg>

      {/* Top Left Mode Badge */}
      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 backdrop-blur-md shadow-sm">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          {hasGoogleKey ? 'Google Maps Live' : 'Demo Sandbox Map'}
        </span>
        {title && (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-900/80 text-white backdrop-blur-md">
            {title}
          </span>
        )}
      </div>

      {/* Top Right Alternative Route Toggle */}
      {showControls && (
        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setUseAltRoute((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold backdrop-blur-md border shadow-sm transition-all ${
              useAltRoute
                ? 'bg-sky-600 text-white border-sky-500'
                : 'bg-white/90 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            {useAltRoute ? 'Alt Route' : 'Fastest Route'}
          </button>
        </div>
      )}

      {/* Bottom Floating ETA / Distance Card */}
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto inline-flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 shadow-lg backdrop-blur-md text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
            <Clock className="w-3.5 h-3.5 text-amber-500" />
            {etaMin !== undefined ? `${Math.round(useAltRoute ? etaMin + 3 : etaMin)} min` : '14 min'}
          </span>
          <span className="w-px h-3.5 bg-slate-300 dark:bg-slate-700" />
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
            <RouteIcon className="w-3.5 h-3.5 text-emerald-500" />
            {distanceKm !== undefined ? `${(useAltRoute ? distanceKm + 0.8 : distanceKm).toFixed(1)} km` : '6.4 km'}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
            <Navigation className="w-3 h-3" />
            {meta.shortLabel}
          </span>
        </div>

        {!hasGoogleKey && (
          <div className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900/75 text-slate-100 text-[10px] backdrop-blur-sm">
            <Info className="w-3 h-3 text-amber-400" />
            Add VITE_GOOGLE_MAPS_API_KEY for live tiles
          </div>
        )}
      </div>

      {/* Tiny Legend for Screen Readers */}
      <span className="sr-only">
        <MapPin /> Route from {pickup.label || 'pickup'} to {drop.label || 'destination'}
      </span>
    </div>
  );
}
