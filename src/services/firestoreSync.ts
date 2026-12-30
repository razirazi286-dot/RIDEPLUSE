import {User} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {OperationType, db, handleFirestoreError} from '../firebase';
import {
  BikeProfile,
  DestinationPin,
  FuelLog,
  RideRecord,
  ServiceItem,
  ThemeMode,
  Units,
} from '../types/ride';

const clamp = (n: number, min: number, max: number): number =>
  Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;

const safeStr = (s: string | undefined | null, maxLen: number, fallback = ''): string =>
  (s ?? fallback).trim().slice(0, maxLen);

const sanitizeId = (raw: string): string =>
  raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || `id-${Date.now()}`;

export interface LoadedCloudAccount {
  bike: BikeProfile;
  units: Units;
  theme: ThemeMode;
  fuelLogs: FuelLog[];
  rideHistory: RideRecord[];
  savedPins: DestinationPin[];
}

export async function loadOrCreateUserAccount(
  user: User,
  defaults: {
    bike: BikeProfile;
    units: Units;
    theme: ThemeMode;
  }
): Promise<LoadedCloudAccount> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!snap.exists()) {
    const email = safeStr(user.email, 254, '');
    const displayName = safeStr(user.displayName, 120, email.split('@')[0] || 'Rider');
    const photoURL = user.photoURL ? safeStr(user.photoURL, 500) : '';

    const profilePayload: Record<string, unknown> = {
      ownerId: uid,
      email,
      displayName,
      bikeName: safeStr(defaults.bike.name, 80, 'Access 125'),
      modelYear: safeStr(defaults.bike.modelYear, 10, '2026'),
      odometerKm: Number(clamp(defaults.bike.odometerKm, 0, 5000000).toFixed(1)),
      tripAKm: Number(clamp(defaults.bike.tripAKm, 0, 500000).toFixed(1)),
      tripBKm: Number(clamp(defaults.bike.tripBKm, 0, 500000).toFixed(1)),
      tankCapacityL: clamp(defaults.bike.tankCapacityL, 0.5, 200),
      currentFuelPct: Math.round(clamp(defaults.bike.currentFuelPct, 0, 100)),
      baselineKmPerL: clamp(defaults.bike.baselineKmPerL, 1, 200),
      currencySymbol: safeStr(defaults.bike.currencySymbol, 6, '$'),
      units: defaults.units === 'imperial' ? 'imperial' : 'metric',
      theme: defaults.theme === 'light' ? 'light' : 'dark',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (photoURL) {
      profilePayload.photoURL = photoURL;
    }
    if (defaults.bike.lastBluetoothDeviceName) {
      profilePayload.lastBluetoothDeviceName = safeStr(
        defaults.bike.lastBluetoothDeviceName,
        100
      );
    }

    try {
      const batch = writeBatch(db);
      batch.set(userRef, profilePayload);
      for (const svc of defaults.bike.services) {
        const svcId = sanitizeId(svc.id);
        batch.set(doc(db, 'users', uid, 'services', svcId), {
          ownerId: uid,
          name: safeStr(svc.name, 80, 'Service'),
          intervalKm: clamp(svc.intervalKm, 50, 200000),
          lastDoneOdoKm: clamp(svc.lastDoneOdoKm, 0, 5000000),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }

    return {
      bike: defaults.bike,
      units: defaults.units,
      theme: defaults.theme,
      fuelLogs: [],
      rideHistory: [],
      savedPins: [],
    };
  }

  const data = snap.data() as Record<string, unknown>;

  const servicesPath = `users/${uid}/services`;
  const fuelPath = `users/${uid}/fuelLogs`;
  const ridesPath = `users/${uid}/rides`;
  const pinsPath = `users/${uid}/pins`;

  const [servicesSnap, fuelSnap, ridesSnap, pinsSnap] = await Promise.all([
    getDocs(
      query(collection(db, servicesPath), where('ownerId', '==', uid), limit(50))
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, servicesPath)),
    getDocs(
      query(collection(db, fuelPath), where('ownerId', '==', uid), limit(100))
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, fuelPath)),
    getDocs(
      query(collection(db, ridesPath), where('ownerId', '==', uid), limit(100))
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, ridesPath)),
    getDocs(
      query(collection(db, pinsPath), where('ownerId', '==', uid), limit(100))
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, pinsPath)),
  ]);

  const services: ServiceItem[] = servicesSnap.docs.map((d) => {
    const s = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      name: String(s.name ?? 'Service'),
      intervalKm: Number(s.intervalKm ?? 1000),
      lastDoneOdoKm: Number(s.lastDoneOdoKm ?? 0),
    };
  });

  const fuelLogs: FuelLog[] = fuelSnap.docs.map((d) => {
    const f = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      date: Number(f.dateMs ?? Date.now()),
      odometerKm: Number(f.odometerKm ?? 0),
      liters: Number(f.liters ?? 0),
      totalCost: Number(f.totalCost ?? 0),
      fullTank: Boolean(f.fullTank),
      note: typeof f.note === 'string' ? f.note : undefined,
    };
  });

  const rideHistory: RideRecord[] = ridesSnap.docs
    .map((d) => {
      const r = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        title: String(r.title ?? 'Ride'),
        startedAt: Number(r.startedAtMs ?? Date.now()),
        endedAt: Number(r.endedAtMs ?? Date.now()),
        durationSeconds: Number(r.durationSeconds ?? 0),
        distanceKm: Number(r.distanceKm ?? 0),
        avgSpeedKmh: Number(r.avgSpeedKmh ?? 0),
        maxSpeedKmh: Number(r.maxSpeedKmh ?? 0),
        fuelUsedLiters: Number(r.fuelUsedLiters ?? 0),
        isDemo: Boolean(r.isDemo),
        origin:
          typeof r.originLat === 'number' && typeof r.originLng === 'number'
            ? {lat: r.originLat, lng: r.originLng}
            : undefined,
        destination:
          typeof r.destLat === 'number' && typeof r.destLng === 'number'
            ? {lat: r.destLat, lng: r.destLng}
            : undefined,
        destinationLabel:
          typeof r.destinationLabel === 'string' ? r.destinationLabel : undefined,
        pathSample: [],
      };
    })
    .sort((a, b) => b.startedAt - a.startedAt);

  const savedPins: DestinationPin[] = pinsSnap.docs
    .map((d) => {
      const p = d.data() as Record<string, unknown>;
      const src =
        p.source === 'search' || p.source === 'map-click' ? p.source : 'paste';
      return {
        id: d.id,
        label: String(p.label ?? 'Pin'),
        coords: {lat: Number(p.lat ?? 0), lng: Number(p.lng ?? 0)},
        source: src as DestinationPin['source'],
        createdAt:
          typeof (p.createdAt as {toMillis?: () => number})?.toMillis === 'function'
            ? (p.createdAt as {toMillis: () => number}).toMillis()
            : Date.now(),
      };
    })
    .sort((a, b) => b.createdAt - a.createdAt);

  const bike: BikeProfile = {
    name: String(data.bikeName ?? defaults.bike.name),
    modelYear: String(data.modelYear ?? defaults.bike.modelYear),
    odometerKm: Number(data.odometerKm ?? defaults.bike.odometerKm),
    tripAKm: Number(data.tripAKm ?? defaults.bike.tripAKm),
    tripBKm: Number(data.tripBKm ?? defaults.bike.tripBKm),
    tankCapacityL: Number(data.tankCapacityL ?? defaults.bike.tankCapacityL),
    currentFuelPct: Number(data.currentFuelPct ?? defaults.bike.currentFuelPct),
    baselineKmPerL: Number(data.baselineKmPerL ?? defaults.bike.baselineKmPerL),
    currencySymbol: String(data.currencySymbol ?? defaults.bike.currencySymbol),
    lastBluetoothDeviceName:
      typeof data.lastBluetoothDeviceName === 'string'
        ? data.lastBluetoothDeviceName
        : undefined,
    services: services.length > 0 ? services : defaults.bike.services,
  };

  return {
    bike,
    units: data.units === 'imperial' ? 'imperial' : 'metric',
    theme: data.theme === 'light' ? 'light' : 'dark',
    fuelLogs,
    rideHistory,
    savedPins,
  };
}

export async function updateUserProfileFields(
  uid: string,
  patch: Partial<{
    bikeName: string;
    modelYear: string;
    odometerKm: number;
    tripAKm: number;
    tripBKm: number;
    tankCapacityL: number;
    currentFuelPct: number;
    baselineKmPerL: number;
    currencySymbol: string;
    units: Units;
    theme: ThemeMode;
    lastBluetoothDeviceName: string;
  }>
): Promise<void> {
  const path = `users/${uid}`;
  const clean: Record<string, unknown> = {updatedAt: serverTimestamp()};
  if (patch.bikeName !== undefined) clean.bikeName = safeStr(patch.bikeName, 80, 'Bike');
  if (patch.modelYear !== undefined) clean.modelYear = safeStr(patch.modelYear, 10, '2026');
  if (patch.odometerKm !== undefined)
    clean.odometerKm = Number(clamp(patch.odometerKm, 0, 5000000).toFixed(1));
  if (patch.tripAKm !== undefined)
    clean.tripAKm = Number(clamp(patch.tripAKm, 0, 500000).toFixed(1));
  if (patch.tripBKm !== undefined)
    clean.tripBKm = Number(clamp(patch.tripBKm, 0, 500000).toFixed(1));
  if (patch.tankCapacityL !== undefined)
    clean.tankCapacityL = clamp(patch.tankCapacityL, 0.5, 200);
  if (patch.currentFuelPct !== undefined)
    clean.currentFuelPct = Math.round(clamp(patch.currentFuelPct, 0, 100));
  if (patch.baselineKmPerL !== undefined)
    clean.baselineKmPerL = clamp(patch.baselineKmPerL, 1, 200);
  if (patch.currencySymbol !== undefined)
    clean.currencySymbol = safeStr(patch.currencySymbol, 6, '$');
  if (patch.units !== undefined)
    clean.units = patch.units === 'imperial' ? 'imperial' : 'metric';
  if (patch.theme !== undefined)
    clean.theme = patch.theme === 'light' ? 'light' : 'dark';
  if (patch.lastBluetoothDeviceName !== undefined && patch.lastBluetoothDeviceName.trim()) {
    clean.lastBluetoothDeviceName = safeStr(patch.lastBluetoothDeviceName, 100);
  }

  try {
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateServiceLastDone(
  uid: string,
  serviceId: string,
  lastDoneOdoKm: number
): Promise<void> {
  const safeId = sanitizeId(serviceId);
  const path = `users/${uid}/services/${safeId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'services', safeId), {
      lastDoneOdoKm: Number(clamp(lastDoneOdoKm, 0, 5000000).toFixed(1)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createFuelLogDoc(uid: string, log: FuelLog): Promise<void> {
  const safeId = sanitizeId(log.id);
  const path = `users/${uid}/fuelLogs/${safeId}`;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    dateMs: clamp(log.date, 0, 9000000000000),
    odometerKm: Number(clamp(log.odometerKm, 0, 5000000).toFixed(1)),
    liters: Number(clamp(log.liters, 0.01, 500).toFixed(2)),
    totalCost: Number(clamp(log.totalCost, 0, 100000).toFixed(2)),
    fullTank: Boolean(log.fullTank),
    createdAt: serverTimestamp(),
  };
  if (log.note && log.note.trim()) {
    payload.note = safeStr(log.note, 140);
  }
  try {
    await setDoc(doc(db, 'users', uid, 'fuelLogs', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteFuelLogDoc(uid: string, logId: string): Promise<void> {
  const safeId = sanitizeId(logId);
  const path = `users/${uid}/fuelLogs/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'fuelLogs', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createRideDoc(uid: string, ride: RideRecord): Promise<void> {
  const safeId = sanitizeId(ride.id);
  const path = `users/${uid}/rides/${safeId}`;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    title: safeStr(ride.title, 120, 'Ride'),
    startedAtMs: clamp(ride.startedAt, 0, 9000000000000),
    endedAtMs: clamp(ride.endedAt, 0, 9000000000000),
    durationSeconds: Math.round(clamp(ride.durationSeconds, 0, 604800)),
    distanceKm: Number(clamp(ride.distanceKm, 0, 50000).toFixed(2)),
    avgSpeedKmh: Number(clamp(ride.avgSpeedKmh, 0, 400).toFixed(1)),
    maxSpeedKmh: Number(clamp(ride.maxSpeedKmh, 0, 500).toFixed(1)),
    fuelUsedLiters: Number(clamp(ride.fuelUsedLiters, 0, 1000).toFixed(2)),
    isDemo: Boolean(ride.isDemo),
    createdAt: serverTimestamp(),
  };
  if (ride.origin) {
    payload.originLat = clamp(ride.origin.lat, -90, 90);
    payload.originLng = clamp(ride.origin.lng, -180, 180);
  }
  if (ride.destination) {
    payload.destLat = clamp(ride.destination.lat, -90, 90);
    payload.destLng = clamp(ride.destination.lng, -180, 180);
  }
  if (ride.destinationLabel && ride.destinationLabel.trim()) {
    payload.destinationLabel = safeStr(ride.destinationLabel, 120);
  }

  try {
    await setDoc(doc(db, 'users', uid, 'rides', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteRideDoc(uid: string, rideId: string): Promise<void> {
  const safeId = sanitizeId(rideId);
  const path = `users/${uid}/rides/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'rides', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createPinDoc(uid: string, pin: DestinationPin): Promise<void> {
  const safeId = sanitizeId(pin.id);
  const path = `users/${uid}/pins/${safeId}`;
  const payload = {
    ownerId: uid,
    label: safeStr(pin.label, 120, 'Saved Pin'),
    lat: clamp(pin.coords.lat, -90, 90),
    lng: clamp(pin.coords.lng, -180, 180),
    source: pin.source,
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'pins', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deletePinDoc(uid: string, pinId: string): Promise<void> {
  const safeId = sanitizeId(pinId);
  const path = `users/${uid}/pins/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'pins', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
