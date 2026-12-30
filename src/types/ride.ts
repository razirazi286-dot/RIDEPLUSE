export interface LatLng {
  lat: number;
  lng: number;
}

export type Units = 'metric' | 'imperial';
export type ThemeMode = 'dark' | 'light';
export type AppTab = 'home' | 'map' | 'mileage' | 'history';

export interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
  path: LatLng[];
}

export interface DestinationPin {
  id: string;
  label: string;
  coords: LatLng;
  source: 'paste' | 'search' | 'map-click';
  rawInput?: string;
  createdAt: number;
}

export interface RideRecord {
  id: string;
  title: string;
  startedAt: number;
  endedAt: number;
  durationSeconds: number;
  distanceKm: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  fuelUsedLiters: number;
  origin?: LatLng;
  destination?: LatLng;
  destinationLabel?: string;
  isDemo?: boolean;
  pathSample: LatLng[];
}

export interface FuelLog {
  id: string;
  date: number;
  odometerKm: number;
  liters: number;
  totalCost: number;
  fullTank: boolean;
  note?: string;
  calculatedKmPerL?: number;
  segmentKm?: number;
}

export interface ServiceItem {
  id: string;
  name: string;
  intervalKm: number;
  lastDoneOdoKm: number;
}

export interface BikeProfile {
  name: string;
  modelYear: string;
  odometerKm: number;
  tripAKm: number;
  tripBKm: number;
  tankCapacityL: number;
  currentFuelPct: number;
  baselineKmPerL: number;
  currencySymbol: string;
  lastBluetoothDeviceName?: string;
  services: ServiceItem[];
}

export type RideStatus = 'idle' | 'recording' | 'paused';

export interface ActiveRideState {
  status: RideStatus;
  mode: 'gps' | 'demo';
  startedAt: number | null;
  elapsedSeconds: number;
  distanceKm: number;
  currentSpeedKmh: number;
  maxSpeedKmh: number;
  currentPosition: LatLng | null;
  heading: number;
  trackPoints: LatLng[];
  demoProgress: number;
}

export interface ParsedCoordResult {
  coords: LatLng;
  format: 'Decimal Degrees' | 'DMS' | 'Google Maps URL' | 'Geo URI';
  label?: string;
}
