import React, {useState} from 'react';
import {
  ArrowRight,
  Check,
  ClipboardPaste,
  Fuel,
  Gauge,
  MapPin,
  Moon,
  Navigation,
  RotateCcw,
  Sun,
  Wrench,
} from 'lucide-react';
import {
  ActiveRideState,
  BikeProfile,
  LatLng,
  RouteSummary,
  ThemeMode,
  Units,
} from '../types/ride';
import {
  convertDistanceValue,
  distanceUnitLabel,
  economyUnitLabel,
  economyValue,
  formatCoords,
  formatDistance,
  formatDuration,
  formatEconomy,
  formatFuelVolume,
  formatShortDuration,
  isShortGoogleMapsUrl,
  parseCoordinateInput,
} from '../utils/coordinates';

import {GoogleGlyph} from './AccountMenu';
import {BluetoothPanel} from './BluetoothPanel';
import {CompanionFeaturesCard} from './CompanionFeaturesCard';
import {PWAInstallButton} from './PWAInstallButton';
import {ParkedLocation} from '../hooks/useRideCompanion';
import {
  BluetoothStatus,
  ConnectedScooterInfo,
  KnownBluetoothDevice,
} from '../hooks/useScooterBluetooth';

const HERO_BIKE_IMG = '/src/assets/images/hero_motorcycle_bike_1798570437579.jpg';
const COASTAL_ROUTE_IMG = '/src/assets/images/coastal_ride_route_1798570438120.jpg';

interface HomeDashboardProps {
  bike: BikeProfile;
  units: Units;
  theme: ThemeMode;
  measuredEconomy: number | null;
  activeKmPerL: number;
  fuelRemainingL: number;
  estimatedRangeKm: number;
  destination: LatLng | null;
  destinationLabel: string;
  routeSummary: RouteSummary | null;
  activeRide: ActiveRideState;
  rideCount: number;
  userEmail: string | null;
  isSigningIn: boolean;
  syncingCloud: boolean;
  onSignInGoogle: () => void;
  btSupported: boolean;
  btStatus: BluetoothStatus;
  btDeviceInfo: ConnectedScooterInfo | null;
  btKnownDevices: KnownBluetoothDevice[];
  btCanReconnect: boolean;
  btError: string | null;
  btGattNote: string | null;
  onBtConnect: (namePrefix?: string) => void;
  onBtConnectKnownDevice: (deviceId: string) => void;
  onBtReconnect: () => void;
  onBtDisconnect: () => void;
  onApplyVehiclePreset: (preset: {
    name: string;
    tankCapacityL: number;
    baselineKmPerL: number;
  }) => void;
  parkedLocation: ParkedLocation | null;
  parkedBusy: boolean;
  parkedError: string | null;
  phoneBattery: {level: number; charging: boolean} | null;
  networkStatus: string;
  speedLimitKmh: number;
  speedAlertEnabled: boolean;
  soundAlertEnabled: boolean;
  anchorCoords: LatLng | null;
  onSaveParkedHere: () => void;
  onNavigateToParked: () => void;
  onClearParked: () => void;
  onChangeSpeedLimit: (nextKmh: number) => void;
  onToggleSpeedAlert: () => void;
  onToggleSoundAlert: () => void;
  onOpenClusterHud: () => void;
  onToggleTheme: () => void;
  onSetUnits: (units: Units) => void;
  onResetTrip: (trip: 'A' | 'B') => void;
  onMarkServiceDone: (serviceId: string) => void;
  onQuickPasteToMap: (rawText: string) => void;
  onOpenMap: () => void;
  onOpenMileage: () => void;
  onStartRide: () => void;
}

export function HomeDashboard({
  bike,
  units,
  theme,
  measuredEconomy,
  activeKmPerL,
  fuelRemainingL,
  estimatedRangeKm,
  destination,
  destinationLabel,
  routeSummary,
  activeRide,
  rideCount,
  userEmail,
  isSigningIn,
  syncingCloud,
  onSignInGoogle,
  btSupported,
  btStatus,
  btDeviceInfo,
  btKnownDevices,
  btCanReconnect,
  btError,
  btGattNote,
  onBtConnect,
  onBtConnectKnownDevice,
  onBtReconnect,
  onBtDisconnect,
  onApplyVehiclePreset,
  parkedLocation,
  parkedBusy,
  parkedError,
  phoneBattery,
  networkStatus,
  speedLimitKmh,
  speedAlertEnabled,
  soundAlertEnabled,
  anchorCoords,
  onSaveParkedHere,
  onNavigateToParked,
  onClearParked,
  onChangeSpeedLimit,
  onToggleSpeedAlert,
  onToggleSoundAlert,
  onOpenClusterHud,
  onToggleTheme,
  onSetUnits,
  onResetTrip,
  onMarkServiceDone,
  onQuickPasteToMap,
  onOpenMap,
  onOpenMileage,
  onStartRide,
}: HomeDashboardProps) {
  const [quickInput, setQuickInput] = useState('');
  const [quickError, setQuickError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [routeImgFailed, setRouteImgFailed] = useState(false);

  const liveOdoKm =
    activeRide.status !== 'idle' && activeRide.mode === 'gps'
      ? bike.odometerKm + activeRide.distanceKm
      : bike.odometerKm;

  const liveTripAKm =
    activeRide.status !== 'idle' && activeRide.mode === 'gps'
      ? bike.tripAKm + activeRide.distanceKm
      : bike.tripAKm;

  const liveTripBKm =
    activeRide.status !== 'idle' && activeRide.mode === 'gps'
      ? bike.tripBKm + activeRide.distanceKm
      : bike.tripBKm;

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickInput.trim();
    if (!raw) {
      setQuickError('Enter decimal coordinates or a full Google Maps URL.');
      return;
    }
    if (isShortGoogleMapsUrl(raw)) {
      setQuickError(
        'Short maps.app.goo.gl links hide coordinates. Paste the full URL or lat, lng.'
      );
      return;
    }
    const parsed = parseCoordinateInput(raw);
    if (!parsed) {
      setQuickError('Format not recognized. Example: 12.9716, 77.5946');
      return;
    }
    setQuickError(null);
    onQuickPasteToMap(raw);
    setQuickInput('');
  };

  const handleQuickClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      setQuickInput(text);
      if (parseCoordinateInput(text)) {
        setQuickError(null);
        onQuickPasteToMap(text);
        setQuickInput('');
      }
    } catch {
      setQuickError('Paste directly into the box using Ctrl+V / Cmd+V.');
    }
  };

  const routeDistanceKm = routeSummary ? routeSummary.distanceMeters / 1000 : 0;
  const routeFuelL = activeKmPerL > 0 ? routeDistanceKm / activeKmPerL : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-5 lg:py-8 space-y-6">
      {/* Hero Vehicle Banner */}
      <section className="relative rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 min-h-[290px] md:min-h-[340px] flex items-end">
        {!heroImgFailed ? (
          <img
            src={HERO_BIKE_IMG}
            alt="Matte graphite sport-touring motorcycle"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950" />
        )}

        {/* Measured contrast scrim for crisp WCAG AA readability */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-black/20"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/15"
        />

        <div className="relative z-10 w-full p-6 md:p-8 lg:p-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-3 max-w-xl">
            <p className="text-xs font-medium text-slate-300 tracking-wide">
              {bike.modelYear} · {rideCount} {rideCount === 1 ? 'ride' : 'rides'} logged ·{' '}
              {bike.currentFuelPct}% tank
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-semibold text-white tracking-tight leading-tight text-balance">
              {bike.name}
            </h1>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-3xl sm:text-4xl font-semibold font-mono-num text-white tracking-tight">
                {convertDistanceValue(liveOdoKm, units).toLocaleString(undefined, {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
              </span>
              <span className="text-sm font-medium text-slate-300">
                {distanceUnitLabel(units)} odometer
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onStartRide}
              className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Navigation className="w-4 h-4" aria-hidden="true" />
              {activeRide.status === 'idle' ? 'Start Live Ride' : 'View Active Ride'}
            </button>
            <button
              type="button"
              onClick={onOpenMap}
              className="inline-flex items-center justify-center gap-2 h-12 px-5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white border border-white/20 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MapPin className="w-4 h-4" aria-hidden="true" />
              Open Map
            </button>
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column Running Mileage & Trip Strip */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121822] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        {/* Running Mileage */}
        <div className="p-5 sm:p-6 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Running mileage</span>
            <Gauge className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-semibold font-mono-num text-slate-900 dark:text-white">
              {economyValue(activeKmPerL, units).toFixed(1)}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {economyUnitLabel(units)}
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenMileage}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline text-left w-fit cursor-pointer"
          >
            {measuredEconomy !== null ? 'Measured average' : 'Baseline · log fuel'}
          </button>
        </div>

        {/* Estimated Range */}
        <div className="p-5 sm:p-6 flex flex-col justify-between gap-2 border-l border-slate-200 dark:border-slate-800 lg:border-l-0">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Estimated range</span>
            <Fuel className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-semibold font-mono-num text-slate-900 dark:text-white">
              {Math.round(convertDistanceValue(estimatedRangeKm, units))}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {distanceUnitLabel(units)}
            </span>
          </div>
          <div className="space-y-1.5">
            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  bike.currentFuelPct <= 20 ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{width: `${Math.max(4, Math.min(100, bike.currentFuelPct))}%`}}
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
              {formatFuelVolume(fuelRemainingL, units)} left
            </p>
          </div>
        </div>

        {/* Trip A */}
        <div className="p-5 sm:p-6 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Trip A</span>
            <button
              type="button"
              onClick={() => onResetTrip('A')}
              aria-label="Reset Trip A"
              className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-semibold font-mono-num text-slate-900 dark:text-white">
              {convertDistanceValue(liveTripAKm, units).toFixed(1)}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {distanceUnitLabel(units)}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            {activeRide.status !== 'idle'
              ? `Active · ${formatDuration(activeRide.elapsedSeconds)}`
              : 'Since last reset'}
          </p>
        </div>

        {/* Trip B */}
        <div className="p-5 sm:p-6 flex flex-col justify-between gap-2 border-l border-slate-200 dark:border-slate-800 lg:border-l-0">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Trip B</span>
            <button
              type="button"
              onClick={() => onResetTrip('B')}
              aria-label="Reset Trip B"
              className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-semibold font-mono-num text-slate-900 dark:text-white">
              {convertDistanceValue(liveTripBKm, units).toFixed(1)}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {distanceUnitLabel(units)}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tank or tour counter
          </p>
        </div>
      </section>

      {/* Two-Column Balanced Action Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Quick Paste Coordinate Card */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121822] p-6 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white tracking-tight">
                Quick Coordinate Route
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Paste decimal coordinates, DMS, or a full Google Maps URL to pin your destination and compute distance and fuel needed.
              </p>
            </div>

            <form onSubmit={handleQuickSubmit} className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={quickInput}
                  onChange={(e) => {
                    setQuickInput(e.target.value);
                    if (quickError) setQuickError(null);
                  }}
                  placeholder="Paste lat, lng or Google Maps link"
                  aria-label="Paste Google Maps coordinate or link"
                  className="flex-1 min-w-0 h-12 px-4 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white placeholder:text-slate-400 placeholder:font-sans focus:border-blue-500 transition-colors"
                />
                <button
                  type="button"
                  onClick={handleQuickClipboard}
                  title="Paste from clipboard"
                  aria-label="Paste from clipboard"
                  className="w-12 h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <ClipboardPaste className="w-4 h-4" />
                </button>
              </div>
              {quickError && (
                <p className="text-xs text-amber-600 dark:text-amber-400">{quickError}</p>
              )}
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto h-11 px-5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
              >
                Open on Google Maps
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          </div>

          {/* Cockpit Display Preferences (Theme & Units kept out of Top Bar) */}
          <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">Units</span>
              <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => onSetUnits('metric')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    units === 'metric'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  km · km/L
                </button>
                <button
                  type="button"
                  onClick={() => onSetUnits('imperial')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    units === 'imperial'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  mi · mpg
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <PWAInstallButton />
              <button
                type="button"
                onClick={onToggleTheme}
                className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                    Day Mode
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                    Night Mode
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Featured Route Preview Card */}
        <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 min-h-[260px] flex items-end">
          {!routeImgFailed ? (
            <img
              src={COASTAL_ROUTE_IMG}
              alt="Curving coastal mountain highway at dawn"
              referrerPolicy="no-referrer"
              onError={() => setRouteImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-800 to-slate-950" />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/45 to-black/15"
          />

          <div className="relative z-10 w-full p-6 flex flex-col gap-4">
            {destination ? (
              <>
                <div className="space-y-1">
                  <p className="text-xs font-medium text-slate-300">
                    Active route pin · {formatCoords(destination, 4)}
                  </p>
                  <h2 className="text-2xl font-semibold text-white tracking-tight truncate">
                    {destinationLabel || 'Pinned destination'}
                  </h2>
                </div>
                {routeSummary ? (
                  <div className="flex flex-wrap items-center gap-5 text-sm font-mono-num text-white">
                    <span>{formatDistance(routeDistanceKm, units, 1)}</span>
                    <span className="text-slate-300">
                      {formatShortDuration(routeSummary.durationMillis)}
                    </span>
                    <span className="text-slate-300">
                      ~{formatFuelVolume(routeFuelL, units)} fuel
                    </span>
                  </div>
                ) : (
                  <p className="text-xs text-slate-300">
                    Open the map and set your GPS origin to compute distance and fuel projection.
                  </p>
                )}
              </>
            ) : (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-300">
                  Google Maps Ready · {formatEconomy(activeKmPerL, units)} fuel estimate
                </p>
                <h2 className="text-2xl font-semibold text-white tracking-tight text-balance">
                  Plan your next ride with live routing
                </h2>
                <p className="text-sm text-slate-300 max-w-md">
                  Connect your GPS location, drop a pin or paste coordinates, and track running distance and fuel usage along the way.
                </p>
              </div>
            )}

            <div>
              <button
                type="button"
                onClick={onOpenMap}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-white text-slate-950 text-xs font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
              >
                {destination ? 'Resume Navigation Map' : 'Plan Route on Map'}
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Universal Motorcycle & Scooter Bluetooth Connection */}
      <BluetoothPanel
        isSupported={btSupported}
        status={btStatus}
        deviceInfo={btDeviceInfo}
        knownDevices={btKnownDevices}
        canReconnect={btCanReconnect}
        lastDeviceName={bike.lastBluetoothDeviceName ?? null}
        error={btError}
        gattNote={btGattNote}
        bikeName={bike.name}
        onConnect={onBtConnect}
        onConnectKnownDevice={onBtConnectKnownDevice}
        onReconnect={onBtReconnect}
        onDisconnect={onBtDisconnect}
        onApplyVehiclePreset={onApplyVehiclePreset}
      />

      {/* Connected Ride Tools: Parked Bike, Over-Speed Alert, Cluster HUD, Nearby Stops */}
      <CompanionFeaturesCard
        units={units}
        parkedLocation={parkedLocation}
        parkedBusy={parkedBusy}
        parkedError={parkedError}
        phoneBattery={phoneBattery}
        networkStatus={networkStatus}
        speedLimitKmh={speedLimitKmh}
        speedAlertEnabled={speedAlertEnabled}
        soundAlertEnabled={soundAlertEnabled}
        anchorCoords={anchorCoords}
        onSaveParkedHere={onSaveParkedHere}
        onNavigateToParked={onNavigateToParked}
        onClearParked={onClearParked}
        onChangeSpeedLimit={onChangeSpeedLimit}
        onToggleSpeedAlert={onToggleSpeedAlert}
        onToggleSoundAlert={onToggleSoundAlert}
        onOpenClusterHud={onOpenClusterHud}
      />

      {/* Sign in with Google Account Card (shown only when signed out) */}
      {!userEmail && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121822] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight">
              Sync your bike across devices with Gmail
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Sign in with Google to save your odometer, fuel logs, ride history, and pinned coordinates to your private account. Guest mode stays saved on this device.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignInGoogle}
            disabled={isSigningIn}
            className="inline-flex items-center justify-center gap-2.5 h-11 px-5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <GoogleGlyph />
            {isSigningIn ? 'Signing in…' : 'Sign in with Google'}
          </button>
        </section>
      )}
      {userEmail && syncingCloud && (
        <p className="text-xs text-slate-500 dark:text-slate-400 px-1">
          Syncing your garage…
        </p>
      )}

      {/* Maintenance & Service Countdowns */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121822] p-6">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-2.5">
            <Wrench className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Service Schedule
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenMileage}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Edit intervals
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {bike.services.map((service) => {
            const elapsed = Math.max(0, liveOdoKm - service.lastDoneOdoKm);
            const remaining = service.intervalKm - elapsed;
            const pct = Math.min(100, (elapsed / Math.max(1, service.intervalKm)) * 100);
            const isOverdue = remaining <= 0;
            const isDueSoon = !isOverdue && remaining <= service.intervalKm * 0.15;

            return (
              <div key={service.id} className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-medium text-slate-900 dark:text-white">
                      {service.name}
                    </h3>
                    <p
                      className={`text-xs font-mono-num mt-0.5 ${
                        isOverdue
                          ? 'text-rose-600 dark:text-rose-400 font-medium'
                          : isDueSoon
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {isOverdue
                        ? `Overdue by ${formatDistance(Math.abs(remaining), units, 0)}`
                        : `Due in ${formatDistance(remaining, units, 0)}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onMarkServiceDone(service.id)}
                    title="Mark service done now"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
                  >
                    <Check className="w-3 h-3" aria-hidden="true" />
                    Done
                  </button>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      isOverdue
                        ? 'bg-rose-500'
                        : isDueSoon
                          ? 'bg-amber-500'
                          : 'bg-blue-600 dark:bg-blue-500'
                    }`}
                    style={{width: `${Math.max(4, pct)}%`}}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
