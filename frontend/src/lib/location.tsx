import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { HYDERABAD_LANDMARKS, haversineKm, type Landmark } from '../pages/customer/customerData';
import { apiFetch, IS_STATIC_DEMO } from './api';

export interface SelectedLocation {
  name: string;
  area: string;
  lat: number;
  lng: number;
  source: 'manual' | 'gps';
}

export interface GpsStatus {
  type: 'idle' | 'success' | 'fallback';
  message?: string;
}

export const LOCATION_STORAGE_KEY = 'part_timers_location';

const DEFAULT_LANDMARK = HYDERABAD_LANDMARKS[0];

const DEFAULT_LOCATION: SelectedLocation = {
  name: DEFAULT_LANDMARK.name,
  area: DEFAULT_LANDMARK.area,
  lat: DEFAULT_LANDMARK.lat,
  lng: DEFAULT_LANDMARK.lng,
  source: 'manual',
};

function readStoredLocation(): SelectedLocation {
  if (typeof window === 'undefined') return DEFAULT_LOCATION;
  try {
    const raw = window.localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!raw) return DEFAULT_LOCATION;
    const parsed = JSON.parse(raw) as Partial<SelectedLocation>;
    if (
      typeof parsed.name === 'string' &&
      parsed.name.trim() &&
      typeof parsed.area === 'string' &&
      typeof parsed.lat === 'number' &&
      Number.isFinite(parsed.lat) &&
      typeof parsed.lng === 'number' &&
      Number.isFinite(parsed.lng)
    ) {
      return {
        name: parsed.name,
        area: parsed.area,
        lat: parsed.lat,
        lng: parsed.lng,
        source: parsed.source === 'gps' ? 'gps' : 'manual',
      };
    }
  } catch {
    // ignore malformed storage
  }
  return DEFAULT_LOCATION;
}

function saveStoredLocation(loc: SelectedLocation): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // ignore storage quota errors
  }
}

export function findNearestLandmark(
  coords: { lat: number; lng: number },
  landmarks: Landmark[] = HYDERABAD_LANDMARKS
): { landmark: Landmark; distanceKm: number } {
  let best = landmarks[0] || DEFAULT_LANDMARK;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const lm of landmarks) {
    const d = haversineKm(coords, lm);
    if (d < bestDist) {
      bestDist = d;
      best = lm;
    }
  }
  return { landmark: best, distanceKm: bestDist };
}

interface LocationContextValue {
  location: SelectedLocation;
  landmarks: Landmark[];
  detecting: boolean;
  gpsStatus: GpsStatus;
  selectLandmark: (nameOrLandmark: string | Landmark) => void;
  setCustomLocation: (loc: Omit<SelectedLocation, 'source'> & { source?: 'manual' | 'gps' }) => void;
  detectGPS: () => Promise<{ ok: boolean; location: SelectedLocation; message: string }>;
  clearGpsStatus: () => void;
}

const LocationContext = createContext<LocationContextValue | undefined>(undefined);

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useState<SelectedLocation>(() => readStoredLocation());
  const [landmarks, setLandmarks] = useState<Landmark[]>(HYDERABAD_LANDMARKS);
  const [detecting, setDetecting] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>({ type: 'idle' });

  useEffect(() => {
    if (IS_STATIC_DEMO) return;
    let cancelled = false;
    apiFetch<{ locations?: Array<{ name: string; area?: string; lat: number; lng: number }> } | Array<{ name: string; area?: string; lat: number; lng: number }>>('/api/maps/locations')
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res) ? res : Array.isArray(res?.locations) ? res.locations : [];
        if (list.length === 0) return;
        const merged = [...HYDERABAD_LANDMARKS];
        for (const item of list) {
          if (
            item &&
            typeof item.name === 'string' &&
            typeof item.lat === 'number' &&
            typeof item.lng === 'number' &&
            !merged.some((m) => m.name.toLowerCase() === item.name.toLowerCase())
          ) {
            merged.push({
              name: item.name,
              area: item.area || item.name.split(' ')[0] || 'Hyderabad',
              lat: item.lat,
              lng: item.lng,
            });
          }
        }
        setLandmarks(merged);
      })
      .catch(() => {
        // Keep built-in Hyderabad landmarks
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setCustomLocation = useCallback(
    (loc: Omit<SelectedLocation, 'source'> & { source?: 'manual' | 'gps' }) => {
      const next: SelectedLocation = {
        name: loc.name,
        area: loc.area,
        lat: loc.lat,
        lng: loc.lng,
        source: loc.source === 'gps' ? 'gps' : 'manual',
      };
      setLocation(next);
      saveStoredLocation(next);
    },
    []
  );

  const selectLandmark = useCallback(
    (nameOrLandmark: string | Landmark) => {
      const found =
        typeof nameOrLandmark === 'string'
          ? landmarks.find(
              (lm) =>
                lm.name.toLowerCase() === nameOrLandmark.toLowerCase() ||
                lm.area.toLowerCase() === nameOrLandmark.toLowerCase()
            ) || landmarks[0] || DEFAULT_LANDMARK
          : nameOrLandmark;

      const next: SelectedLocation = {
        name: found.name,
        area: found.area,
        lat: found.lat,
        lng: found.lng,
        source: 'manual',
      };
      setLocation(next);
      saveStoredLocation(next);
      setGpsStatus({ type: 'idle' });
    },
    [landmarks]
  );

  const clearGpsStatus = useCallback(() => {
    setGpsStatus({ type: 'idle' });
  }, []);

  const detectGPS = useCallback(async (): Promise<{
    ok: boolean;
    location: SelectedLocation;
    message: string;
  }> => {
    const fallbackToManual = (message: string) => {
      const base = location.lat && location.lng ? location : DEFAULT_LOCATION;
      const manualLoc: SelectedLocation = {
        ...base,
        source: 'manual',
      };
      setLocation(manualLoc);
      saveStoredLocation(manualLoc);
      setDetecting(false);
      setGpsStatus({ type: 'fallback', message });
      return { ok: false, location: manualLoc, message };
    };

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return fallbackToManual(
        'GPS is unavailable in this browser. Using manual location selection.'
      );
    }

    setDetecting(true);
    setGpsStatus({ type: 'idle' });

    return new Promise((resolve) => {
      let settled = false;

      const finishFallback = (message: string) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(guardTimer);
        resolve(fallbackToManual(message));
      };

      const guardTimer = window.setTimeout(() => {
        finishFallback(
          'Location request timed out. Using manual location selection.'
        );
      }, 8000);

      try {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(guardTimer);

            const coords = {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            };
            const { landmark, distanceKm } = findNearestLandmark(coords, landmarks);
            const withinMetro = distanceKm <= 30;
            const gpsLoc: SelectedLocation = {
              name: withinMetro
                ? `Near ${landmark.area} (GPS)`
                : `Current GPS (${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)})`,
              area: withinMetro ? landmark.area : 'GPS Pin',
              lat: coords.lat,
              lng: coords.lng,
              source: 'gps',
            };
            const message = withinMetro
              ? `Detected GPS near ${landmark.area} (${distanceKm.toFixed(1)} km from ${landmark.name}).`
              : `GPS location pinned (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}).`;

            setLocation(gpsLoc);
            saveStoredLocation(gpsLoc);
            setDetecting(false);
            setGpsStatus({ type: 'success', message });
            resolve({ ok: true, location: gpsLoc, message });
          },
          (err) => {
            let message =
              'Could not access GPS location. Using manual location selection.';
            if (err && err.code === 1) {
              message =
                'Location permission denied. Switched cleanly to manual location selection.';
            } else if (err && err.code === 2) {
              message =
                'GPS signal unavailable. Using manual location selection.';
            } else if (err && err.code === 3) {
              message =
                'GPS detection timed out. Using manual location selection.';
            }
            finishFallback(message);
          },
          {
            enableHighAccuracy: false,
            timeout: 7000,
            maximumAge: 60000,
          }
        );
      } catch {
        finishFallback(
          'GPS could not be started in this browser context. Using manual location selection.'
        );
      }
    });
  }, [landmarks, location]);

  return (
    <LocationContext.Provider
      value={{
        location,
        landmarks,
        detecting,
        gpsStatus,
        selectLandmark,
        setCustomLocation,
        detectGPS,
        clearGpsStatus,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}

export function useOptionalSelectedLocation(): LocationContextValue | undefined {
  return useContext(LocationContext);
}

export function useSelectedLocation(): LocationContextValue {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    throw new Error('useSelectedLocation must be used inside LocationProvider');
  }
  return ctx;
}
