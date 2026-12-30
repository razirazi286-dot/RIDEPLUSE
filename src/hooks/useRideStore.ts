import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {User} from 'firebase/auth';
import {
  createFuelLogDoc,
  createPinDoc,
  createRideDoc,
  deleteFuelLogDoc,
  deletePinDoc,
  deleteRideDoc,
  loadOrCreateUserAccount,
  updateServiceLastDone,
  updateUserProfileFields,
} from '../services/firestoreSync';
import {
  BikeProfile,
  DestinationPin,
  FuelLog,
  RideRecord,
  ServiceItem,
  ThemeMode,
  Units,
} from '../types/ride';

const STORAGE_KEY = 'ridepulse_state_v1';

const DEFAULT_SERVICES: ServiceItem[] = [
  {id: 'oil', name: 'Engine oil & filter', intervalKm: 4000, lastDoneOdoKm: 2800},
  {id: 'chain', name: 'Chain clean & lube', intervalKm: 500, lastDoneOdoKm: 4020},
  {id: 'tires', name: 'Tire pressure check', intervalKm: 300, lastDoneOdoKm: 4110},
];

const DEFAULT_BIKE: BikeProfile = {
  name: 'Touring 125',
  modelYear: '2026',
  odometerKm: 4280.4,
  tripAKm: 142.6,
  tripBKm: 38.2,
  tankCapacityL: 12,
  currentFuelPct: 68,
  baselineKmPerL: 42,
  currencySymbol: '$',
  services: DEFAULT_SERVICES,
};

interface PersistedState {
  bike: BikeProfile;
  fuelLogs: FuelLog[];
  rideHistory: RideRecord[];
  savedPins: DestinationPin[];
  units: Units;
  theme: ThemeMode;
}

const DEFAULT_STATE: PersistedState = {
  bike: DEFAULT_BIKE,
  fuelLogs: [],
  rideHistory: [],
  savedPins: [],
  units: 'metric',
  theme: 'dark',
};

function recomputeFuelMetrics(logs: FuelLog[]): FuelLog[] {
  const sorted = [...logs].sort((a, b) => a.odometerKm - b.odometerKm || a.date - b.date);
  let lastFullOdo: number | null = null;
  let pendingLiters = 0;

  const computed = sorted.map((entry) => {
    if (entry.fullTank) {
      if (lastFullOdo !== null && entry.odometerKm > lastFullOdo) {
        const segmentKm = entry.odometerKm - lastFullOdo;
        const totalLiters = pendingLiters + entry.liters;
        const kmPerL = totalLiters > 0 ? segmentKm / totalLiters : undefined;
        lastFullOdo = entry.odometerKm;
        pendingLiters = 0;
        return {
          ...entry,
          segmentKm: Number(segmentKm.toFixed(1)),
          calculatedKmPerL: kmPerL ? Number(kmPerL.toFixed(2)) : undefined,
        };
      }
      lastFullOdo = entry.odometerKm;
      pendingLiters = 0;
      return {...entry, segmentKm: undefined, calculatedKmPerL: undefined};
    }

    if (lastFullOdo !== null) {
      pendingLiters += entry.liters;
    }
    return {...entry, segmentKm: undefined, calculatedKmPerL: undefined};
  });

  return computed.reverse();
}

function loadLocalState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      bike: {
        ...DEFAULT_BIKE,
        ...(parsed.bike ?? {}),
        services:
          parsed.bike?.services && parsed.bike.services.length > 0
            ? parsed.bike.services
            : DEFAULT_SERVICES,
      },
      fuelLogs: recomputeFuelMetrics(Array.isArray(parsed.fuelLogs) ? parsed.fuelLogs : []),
      rideHistory: Array.isArray(parsed.rideHistory) ? parsed.rideHistory : [],
      savedPins: Array.isArray(parsed.savedPins) ? parsed.savedPins : [],
      units: parsed.units === 'imperial' ? 'imperial' : 'metric',
      theme: parsed.theme === 'light' ? 'light' : 'dark',
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function useRideStore(user: User | null, authReady: boolean) {
  const [state, setState] = useState<PersistedState>(() => loadLocalState());
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const loadedUidRef = useRef<string | null>(null);
  const userRef = useRef<User | null>(user);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  // Persist locally only when signed out (guest mode)
  useEffect(() => {
    if (!authReady || user) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues safely
    }
  }, [state, user, authReady]);

  // Load or initialize cloud data strictly when a verified Google user signs in
  useEffect(() => {
    if (!authReady) return;

    if (!user) {
      if (loadedUidRef.current !== null) {
        loadedUidRef.current = null;
        // Clear previous user's private in-memory data immediately on sign-out
        setState(DEFAULT_STATE);
        setCloudError(null);
        setSyncingCloud(false);
      }
      return;
    }

    if (loadedUidRef.current === user.uid) return;
    loadedUidRef.current = user.uid;

    let cancelled = false;
    setSyncingCloud(true);
    setCloudError(null);

    loadOrCreateUserAccount(user, {
      bike: DEFAULT_BIKE,
      units: state.units,
      theme: state.theme,
    })
      .then((loaded) => {
        if (cancelled) return;
        setState({
          bike: loaded.bike,
          units: loaded.units,
          theme: loaded.theme,
          fuelLogs: recomputeFuelMetrics(loaded.fuelLogs),
          rideHistory: loaded.rideHistory,
          savedPins: loaded.savedPins,
        });
        setSyncingCloud(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setSyncingCloud(false);
        setCloudError(
          err instanceof Error
            ? 'Could not sync your account right now. Please try again.'
            : 'Cloud sync failed.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user]); // eslint-disable-line react-hooks/exhaustive-deps

  // Apply theme class to root HTML element for Tailwind v4 @custom-variant dark
  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.theme]);

  const measuredEconomy = useMemo(() => {
    const valid = state.fuelLogs.filter(
      (l) => typeof l.calculatedKmPerL === 'number' && l.calculatedKmPerL > 0
    );
    if (valid.length === 0) return null;
    const totalSegment = valid.reduce((sum, l) => sum + (l.segmentKm ?? 0), 0);
    const totalWeighted = valid.reduce(
      (sum, l) => sum + (l.calculatedKmPerL ?? 0) * (l.segmentKm ?? 1),
      0
    );
    if (totalSegment > 0) {
      return Number((totalWeighted / totalSegment).toFixed(1));
    }
    return Number(
      (valid.reduce((sum, l) => sum + (l.calculatedKmPerL ?? 0), 0) / valid.length).toFixed(1)
    );
  }, [state.fuelLogs]);

  const activeKmPerL = measuredEconomy ?? state.bike.baselineKmPerL;
  const fuelRemainingL =
    (state.bike.tankCapacityL * Math.max(0, Math.min(100, state.bike.currentFuelPct))) / 100;
  const estimatedRangeKm = Math.max(0, fuelRemainingL * activeKmPerL);

  const toggleTheme = useCallback(() => {
    setState((prev) => {
      const nextTheme: ThemeMode = prev.theme === 'dark' ? 'light' : 'dark';
      const uid = userRef.current?.uid;
      if (uid) {
        void updateUserProfileFields(uid, {theme: nextTheme}).catch((e) =>
          console.error(e)
        );
      }
      return {...prev, theme: nextTheme};
    });
  }, []);

  const setUnits = useCallback((units: Units) => {
    setState((prev) => {
      const uid = userRef.current?.uid;
      if (uid) {
        void updateUserProfileFields(uid, {units}).catch((e) => console.error(e));
      }
      return {...prev, units};
    });
  }, []);

  const updateBike = useCallback((patch: Partial<BikeProfile>) => {
    setState((prev) => {
      const uid = userRef.current?.uid;
      if (uid) {
        void updateUserProfileFields(uid, {
          bikeName: patch.name,
          modelYear: patch.modelYear,
          odometerKm: patch.odometerKm,
          tripAKm: patch.tripAKm,
          tripBKm: patch.tripBKm,
          tankCapacityL: patch.tankCapacityL,
          currentFuelPct: patch.currentFuelPct,
          baselineKmPerL: patch.baselineKmPerL,
          currencySymbol: patch.currencySymbol,
          lastBluetoothDeviceName: patch.lastBluetoothDeviceName,
        }).catch((e) => console.error(e));
      }
      return {
        ...prev,
        bike: {...prev.bike, ...patch},
      };
    });
  }, []);

  const resetTrip = useCallback((trip: 'A' | 'B') => {
    setState((prev) => {
      const uid = userRef.current?.uid;
      if (uid) {
        void updateUserProfileFields(
          uid,
          trip === 'A' ? {tripAKm: 0} : {tripBKm: 0}
        ).catch((e) => console.error(e));
      }
      return {
        ...prev,
        bike: {
          ...prev.bike,
          tripAKm: trip === 'A' ? 0 : prev.bike.tripAKm,
          tripBKm: trip === 'B' ? 0 : prev.bike.tripBKm,
        },
      };
    });
  }, []);

  const markServiceDone = useCallback((serviceId: string) => {
    setState((prev) => {
      const nextOdo = prev.bike.odometerKm;
      const uid = userRef.current?.uid;
      if (uid) {
        void updateServiceLastDone(uid, serviceId, nextOdo).catch((e) =>
          console.error(e)
        );
      }
      return {
        ...prev,
        bike: {
          ...prev.bike,
          services: prev.bike.services.map((s) =>
            s.id === serviceId ? {...s, lastDoneOdoKm: nextOdo} : s
          ),
        },
      };
    });
  }, []);

  const addFuelLog = useCallback(
    (entry: Omit<FuelLog, 'id' | 'calculatedKmPerL' | 'segmentKm'>) => {
      const newId = `fuel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const nextLog: FuelLog = {...entry, id: newId};

      setState((prev) => {
        const updatedLogs = recomputeFuelMetrics([...prev.fuelLogs, nextLog]);
        const nextOdo = Number(Math.max(prev.bike.odometerKm, entry.odometerKm).toFixed(1));
        const nextFuelPct = entry.fullTank
          ? 100
          : Math.min(
              100,
              Math.round(
                prev.bike.currentFuelPct +
                  (entry.liters / Math.max(1, prev.bike.tankCapacityL)) * 100
              )
            );

        const uid = userRef.current?.uid;
        if (uid) {
          void createFuelLogDoc(uid, nextLog).catch((e) => console.error(e));
          void updateUserProfileFields(uid, {
            odometerKm: nextOdo,
            currentFuelPct: nextFuelPct,
          }).catch((e) => console.error(e));
        }

        return {
          ...prev,
          fuelLogs: updatedLogs,
          bike: {
            ...prev.bike,
            odometerKm: nextOdo,
            currentFuelPct: nextFuelPct,
          },
        };
      });
    },
    []
  );

  const deleteFuelLog = useCallback((id: string) => {
    const uid = userRef.current?.uid;
    if (uid) {
      void deleteFuelLogDoc(uid, id).catch((e) => console.error(e));
    }
    setState((prev) => ({
      ...prev,
      fuelLogs: recomputeFuelMetrics(prev.fuelLogs.filter((l) => l.id !== id)),
    }));
  }, []);

  const addRideRecord = useCallback((record: Omit<RideRecord, 'id'>) => {
    const newId = `ride-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const next: RideRecord = {...record, id: newId};

    setState((prev) => {
      const addedKm = record.isDemo ? 0 : record.distanceKm;
      const fuelUsedPct =
        prev.bike.tankCapacityL > 0
          ? (record.fuelUsedLiters / prev.bike.tankCapacityL) * 100
          : 0;

      const nextOdo = Number((prev.bike.odometerKm + addedKm).toFixed(1));
      const nextTripA = Number((prev.bike.tripAKm + addedKm).toFixed(1));
      const nextTripB = Number((prev.bike.tripBKm + addedKm).toFixed(1));
      const nextFuelPct = Math.max(0, Math.round(prev.bike.currentFuelPct - fuelUsedPct));

      const uid = userRef.current?.uid;
      if (uid) {
        void createRideDoc(uid, next).catch((e) => console.error(e));
        if (!record.isDemo) {
          void updateUserProfileFields(uid, {
            odometerKm: nextOdo,
            tripAKm: nextTripA,
            tripBKm: nextTripB,
            currentFuelPct: nextFuelPct,
          }).catch((e) => console.error(e));
        }
      }

      return {
        ...prev,
        rideHistory: [next, ...prev.rideHistory],
        bike: record.isDemo
          ? prev.bike
          : {
              ...prev.bike,
              odometerKm: nextOdo,
              tripAKm: nextTripA,
              tripBKm: nextTripB,
              currentFuelPct: nextFuelPct,
            },
      };
    });
  }, []);

  const deleteRideRecord = useCallback((id: string) => {
    const uid = userRef.current?.uid;
    if (uid) {
      void deleteRideDoc(uid, id).catch((e) => console.error(e));
    }
    setState((prev) => ({
      ...prev,
      rideHistory: prev.rideHistory.filter((r) => r.id !== id),
    }));
  }, []);

  const savePin = useCallback((pin: Omit<DestinationPin, 'id' | 'createdAt'>) => {
    setState((prev) => {
      const duplicate = prev.savedPins.find(
        (p) =>
          Math.abs(p.coords.lat - pin.coords.lat) < 0.0001 &&
          Math.abs(p.coords.lng - pin.coords.lng) < 0.0001
      );
      if (duplicate) return prev;
      const created: DestinationPin = {
        ...pin,
        id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
      };
      const uid = userRef.current?.uid;
      if (uid) {
        void createPinDoc(uid, created).catch((e) => console.error(e));
      }
      return {
        ...prev,
        savedPins: [created, ...prev.savedPins],
      };
    });
  }, []);

  const deletePin = useCallback((id: string) => {
    const uid = userRef.current?.uid;
    if (uid) {
      void deletePinDoc(uid, id).catch((e) => console.error(e));
    }
    setState((prev) => ({
      ...prev,
      savedPins: prev.savedPins.filter((p) => p.id !== id),
    }));
  }, []);

  const clearAllData = useCallback(() => {
    setState(DEFAULT_STATE);
  }, []);

  return {
    ...state,
    syncingCloud,
    cloudError,
    measuredEconomy,
    activeKmPerL,
    fuelRemainingL,
    estimatedRangeKm,
    toggleTheme,
    setUnits,
    updateBike,
    resetTrip,
    markServiceDone,
    addFuelLog,
    deleteFuelLog,
    addRideRecord,
    deleteRideRecord,
    savePin,
    deletePin,
    clearAllData,
  };
}
