import {useCallback, useEffect, useRef, useState} from 'react';
import {LatLng} from '../types/ride';

const PARKED_KEY = 'ridepulse_parked_v1';
const PREFS_KEY = 'ridepulse_companion_prefs_v1';

export interface ParkedLocation {
  coords: LatLng;
  savedAt: number;
  label?: string;
}

interface CompanionPrefs {
  speedLimitKmh: number;
  speedAlertEnabled: boolean;
  soundAlertEnabled: boolean;
}

interface BatteryManagerLike extends EventTarget {
  level: number;
  charging: boolean;
}

interface NavigatorWithExtras extends Navigator {
  getBattery?: () => Promise<BatteryManagerLike>;
  connection?: {
    effectiveType?: string;
    addEventListener?: (type: string, cb: () => void) => void;
    removeEventListener?: (type: string, cb: () => void) => void;
  };
}

const DEFAULT_PREFS: CompanionPrefs = {
  speedLimitKmh: 60,
  speedAlertEnabled: true,
  soundAlertEnabled: false,
};

function loadParked(): ParkedLocation | null {
  try {
    const raw = localStorage.getItem(PARKED_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ParkedLocation>;
    if (
      parsed &&
      parsed.coords &&
      typeof parsed.coords.lat === 'number' &&
      typeof parsed.coords.lng === 'number' &&
      typeof parsed.savedAt === 'number'
    ) {
      return {
        coords: parsed.coords,
        savedAt: parsed.savedAt,
        label: typeof parsed.label === 'string' ? parsed.label : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function loadPrefs(): CompanionPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<CompanionPrefs>;
    return {
      speedLimitKmh:
        typeof parsed.speedLimitKmh === 'number' &&
        parsed.speedLimitKmh >= 20 &&
        parsed.speedLimitKmh <= 180
          ? Math.round(parsed.speedLimitKmh)
          : DEFAULT_PREFS.speedLimitKmh,
      speedAlertEnabled:
        typeof parsed.speedAlertEnabled === 'boolean'
          ? parsed.speedAlertEnabled
          : DEFAULT_PREFS.speedAlertEnabled,
      soundAlertEnabled:
        typeof parsed.soundAlertEnabled === 'boolean'
          ? parsed.soundAlertEnabled
          : DEFAULT_PREFS.soundAlertEnabled,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function playBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext})
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.16);
    osc.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // Ignore autoplay restrictions safely
  }
}

export function useRideCompanion(currentSpeedKmh: number, isRiding: boolean) {
  const [parkedLocation, setParkedLocation] = useState<ParkedLocation | null>(() =>
    loadParked()
  );
  const [parkedBusy, setParkedBusy] = useState(false);
  const [parkedError, setParkedError] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<CompanionPrefs>(() => loadPrefs());
  const [phoneBattery, setPhoneBattery] = useState<{
    level: number;
    charging: boolean;
  } | null>(null);
  const [networkStatus, setNetworkStatus] = useState<string>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'Offline' : 'Online'
  );

  const lastBeepRef = useRef<number>(0);

  // Persist parked location locally
  useEffect(() => {
    try {
      if (parkedLocation) {
        localStorage.setItem(PARKED_KEY, JSON.stringify(parkedLocation));
      } else {
        localStorage.removeItem(PARKED_KEY);
      }
    } catch {
      // Ignore storage quota issues
    }
  }, [parkedLocation]);

  // Persist alert preferences locally
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota issues
    }
  }, [prefs]);

  // Read real phone battery status when Battery Status API is available
  useEffect(() => {
    const nav = navigator as NavigatorWithExtras;
    if (!nav.getBattery) return;
    let active = true;
    let batteryObj: BatteryManagerLike | null = null;

    const update = () => {
      if (!active || !batteryObj) return;
      setPhoneBattery({
        level: Math.round(batteryObj.level * 100),
        charging: Boolean(batteryObj.charging),
      });
    };

    nav
      .getBattery()
      .then((bat) => {
        if (!active) return;
        batteryObj = bat;
        update();
        bat.addEventListener('levelchange', update);
        bat.addEventListener('chargingchange', update);
      })
      .catch(() => {
        // Optional browser API
      });

    return () => {
      active = false;
      if (batteryObj) {
        batteryObj.removeEventListener('levelchange', update);
        batteryObj.removeEventListener('chargingchange', update);
      }
    };
  }, []);

  // Track real online / connection status
  useEffect(() => {
    const nav = navigator as NavigatorWithExtras;
    const syncNetwork = () => {
      if (!navigator.onLine) {
        setNetworkStatus('Offline');
        return;
      }
      const type = nav.connection?.effectiveType;
      setNetworkStatus(type ? type.toUpperCase() : 'Online');
    };
    syncNetwork();
    window.addEventListener('online', syncNetwork);
    window.addEventListener('offline', syncNetwork);
    nav.connection?.addEventListener?.('change', syncNetwork);
    return () => {
      window.removeEventListener('online', syncNetwork);
      window.removeEventListener('offline', syncNetwork);
      nav.connection?.removeEventListener?.('change', syncNetwork);
    };
  }, []);

  const isOverSpeed =
    isRiding &&
    prefs.speedAlertEnabled &&
    currentSpeedKmh > prefs.speedLimitKmh;

  // Optional gentle over-speed beep rate-limited to once every 4 seconds
  useEffect(() => {
    if (!isOverSpeed || !prefs.soundAlertEnabled) return;
    const now = Date.now();
    if (now - lastBeepRef.current >= 4000) {
      lastBeepRef.current = now;
      playBeep();
    }
  }, [isOverSpeed, prefs.soundAlertEnabled]);

  const saveParkedAt = useCallback((coords: LatLng, label?: string) => {
    setParkedLocation({coords, savedAt: Date.now(), label});
    setParkedError(null);
  }, []);

  const saveParkedHere = useCallback(
    (fallbackCoords?: LatLng | null) => {
      setParkedError(null);
      if (!navigator.geolocation) {
        if (fallbackCoords) {
          saveParkedAt(fallbackCoords, 'Last ride position');
        } else {
          setParkedError('Location is unavailable in this browser.');
        }
        return;
      }

      setParkedBusy(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setParkedBusy(false);
          saveParkedAt(
            {lat: pos.coords.latitude, lng: pos.coords.longitude},
            'Parked location'
          );
        },
        () => {
          setParkedBusy(false);
          if (fallbackCoords) {
            saveParkedAt(fallbackCoords, 'Last GPS position');
          } else {
            setParkedError(
              'Could not read GPS location. Enable location access or finish a ride to save automatically.'
            );
          }
        },
        {enableHighAccuracy: true, timeout: 10000, maximumAge: 15000}
      );
    },
    [saveParkedAt]
  );

  const clearParked = useCallback(() => {
    setParkedLocation(null);
    setParkedError(null);
  }, []);

  const setSpeedLimitKmh = useCallback((limit: number) => {
    const clamped = Math.min(180, Math.max(20, Math.round(limit)));
    setPrefs((prev) => ({...prev, speedLimitKmh: clamped}));
  }, []);

  const toggleSpeedAlert = useCallback(() => {
    setPrefs((prev) => ({...prev, speedAlertEnabled: !prev.speedAlertEnabled}));
  }, []);

  const toggleSoundAlert = useCallback(() => {
    setPrefs((prev) => ({...prev, soundAlertEnabled: !prev.soundAlertEnabled}));
  }, []);

  return {
    parkedLocation,
    parkedBusy,
    parkedError,
    saveParkedAt,
    saveParkedHere,
    clearParked,
    speedLimitKmh: prefs.speedLimitKmh,
    speedAlertEnabled: prefs.speedAlertEnabled,
    soundAlertEnabled: prefs.soundAlertEnabled,
    isOverSpeed,
    setSpeedLimitKmh,
    toggleSpeedAlert,
    toggleSoundAlert,
    phoneBattery,
    networkStatus,
  };
}
