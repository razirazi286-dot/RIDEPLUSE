/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {useCallback, useEffect, useRef, useState} from 'react';
import {APIProvider} from '@vis.gl/react-google-maps';
import {Clock, Gauge, Home, MapPin, X} from 'lucide-react';
import {AccountMenu} from './components/AccountMenu';
import {ActiveRideBar} from './components/ActiveRideBar';
import {DigitalClusterHUD} from './components/DigitalClusterHUD';
import {ErrorBoundary} from './components/ErrorBoundary';
import {HomeDashboard} from './components/HomeDashboard';
import {MapWorkspace} from './components/MapWorkspace';
import {MileageTracker} from './components/MileageTracker';
import {OfflineIndicator} from './components/OfflineIndicator';
import {RideHistory} from './components/RideHistory';
import {AuthProvider, useAuth} from './contexts/AuthContext';
import {useRideCompanion} from './hooks/useRideCompanion';
import {useRideStore} from './hooks/useRideStore';
import {useScooterBluetooth} from './hooks/useScooterBluetooth';
import {ActiveRideState, AppTab, LatLng, RouteSummary} from './types/ride';
import {computeBearingDeg, haversineKm} from './utils/coordinates';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

const INITIAL_RIDE: ActiveRideState = {
  status: 'idle',
  mode: 'gps',
  startedAt: null,
  elapsedSeconds: 0,
  distanceKm: 0,
  currentSpeedKmh: 0,
  maxSpeedKmh: 0,
  currentPosition: null,
  heading: 0,
  trackPoints: [],
  demoProgress: 0,
};

function RidePulseShell() {
  const {user, authReady, authError, clearAuthError, signInWithGoogle, isSigningIn} =
    useAuth();
  const store = useRideStore(user, authReady);
  const {updateBike} = store;
  const handleRememberBtDevice = useCallback(
    (name: string) => {
      updateBike({lastBluetoothDeviceName: name});
    },
    [updateBike]
  );
  const bluetooth = useScooterBluetooth(handleRememberBtDevice);
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [dismissedCloudError, setDismissedCloudError] = useState<string | null>(null);

  // Route planning state
  const [origin, setOrigin] = useState<LatLng | null>(null);
  const [destination, setDestination] = useState<LatLng | null>(null);
  const [destinationLabel, setDestinationLabel] = useState('');
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [pendingPasteText, setPendingPasteText] = useState<string>('');
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Active ride telemetry state
  const [activeRide, setActiveRide] = useState<ActiveRideState>(INITIAL_RIDE);
  const [clusterOpen, setClusterOpen] = useState(false);
  const companion = useRideCompanion(
    activeRide.currentSpeedKmh,
    activeRide.status === 'recording'
  );
  const watchIdRef = useRef<number | null>(null);
  const demoIndexRef = useRef(0);
  const routePathRef = useRef<LatLng[]>([]);

  useEffect(() => {
    routePathRef.current = routeSummary?.path ?? [];
  }, [routeSummary]);

  // Listen for Tier 1 & Tier 2 Google Maps quota exhaustion events
  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Stop GPS watcher helper
  const clearGpsWatch = useCallback(() => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearGpsWatch();
  }, [clearGpsWatch]);

  // Elapsed timer while ride is actively recording
  useEffect(() => {
    if (activeRide.status !== 'recording') return;
    const id = window.setInterval(() => {
      setActiveRide((prev) =>
        prev.status === 'recording'
          ? {...prev, elapsedSeconds: prev.elapsedSeconds + 1}
          : prev
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeRide.status]);

  // Live GPS tracking while recording in GPS mode
  useEffect(() => {
    if (activeRide.status !== 'recording' || activeRide.mode !== 'gps') {
      clearGpsWatch();
      return;
    }
    if (!navigator.geolocation) {
      setGpsError('GPS tracking is unavailable in this browser.');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const nextPt: LatLng = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        const rawSpeedMs = pos.coords.speed;
        const speedKmh =
          typeof rawSpeedMs === 'number' && Number.isFinite(rawSpeedMs) && rawSpeedMs >= 0
            ? rawSpeedMs * 3.6
            : null;

        setActiveRide((prev) => {
          const last = prev.trackPoints[prev.trackPoints.length - 1];
          const deltaKm = last ? haversineKm(last, nextPt) : 0;
          // Ignore tiny GPS jitter under 4 meters
          if (last && deltaKm < 0.004) {
            return {
              ...prev,
              currentSpeedKmh: speedKmh ?? prev.currentSpeedKmh,
            };
          }
          const heading = last ? computeBearingDeg(last, nextPt) : prev.heading;
          const computedSpeed = speedKmh ?? (deltaKm > 0 ? Math.min(180, deltaKm * 3600) : 0);
          return {
            ...prev,
            distanceKm: prev.distanceKm + deltaKm,
            currentSpeedKmh: computedSpeed,
            maxSpeedKmh: Math.max(prev.maxSpeedKmh, computedSpeed),
            currentPosition: nextPt,
            heading,
            trackPoints: [...prev.trackPoints, nextPt],
          };
        });

        setOrigin((prevOrigin) => prevOrigin ?? nextPt);
        setGpsError(null);
      },
      (err) => {
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? 'GPS permission denied. Enable location access or run a Demo Ride on a computed route.'
            : 'Waiting for GPS signal…'
        );
      },
      {enableHighAccuracy: true, maximumAge: 2000, timeout: 10000}
    );

    watchIdRef.current = watchId;
    return () => clearGpsWatch();
  }, [activeRide.status, activeRide.mode, clearGpsWatch]);

  // Smooth demo ride playback along the computed Google Maps polyline
  useEffect(() => {
    if (activeRide.status !== 'recording' || activeRide.mode !== 'demo') return;

    const timer = window.setInterval(() => {
      const path = routePathRef.current;
      if (path.length < 2) return;

      const nextIdx = Math.min(path.length - 1, demoIndexRef.current + 1);
      const prevPt = path[demoIndexRef.current];
      const nextPt = path[nextIdx];
      demoIndexRef.current = nextIdx;

      const segKm = haversineKm(prevPt, nextPt);
      const heading = computeBearingDeg(prevPt, nextPt);
      // Realistic simulated motorcycle speed scaled cleanly (36-64 km/h)
      const simSpeed = 46 + Math.sin(nextIdx * 0.45) * 14;

      setActiveRide((prev) => {
        const nextDist = prev.distanceKm + segKm;
        const done = nextIdx >= path.length - 1;
        return {
          ...prev,
          distanceKm: nextDist,
          currentSpeedKmh: done ? 0 : simSpeed,
          maxSpeedKmh: Math.max(prev.maxSpeedKmh, simSpeed),
          currentPosition: nextPt,
          heading,
          trackPoints: [...prev.trackPoints, nextPt],
          demoProgress: nextIdx / Math.max(1, path.length - 1),
          status: done ? 'paused' : prev.status,
        };
      });
    }, 650);

    return () => window.clearInterval(timer);
  }, [activeRide.status, activeRide.mode]);

  const startGpsRide = useCallback(() => {
    clearGpsWatch();
    setGpsError(null);
    setActiveRide({
      status: 'recording',
      mode: 'gps',
      startedAt: Date.now(),
      elapsedSeconds: 0,
      distanceKm: 0,
      currentSpeedKmh: 0,
      maxSpeedKmh: 0,
      currentPosition: origin,
      heading: 0,
      trackPoints: origin ? [origin] : [],
      demoProgress: 0,
    });
    setActiveTab('map');
  }, [clearGpsWatch, origin]);

  const startDemoRide = useCallback(() => {
    const path = routeSummary?.path ?? [];
    if (path.length < 2) return;
    clearGpsWatch();
    demoIndexRef.current = 0;
    setActiveRide({
      status: 'recording',
      mode: 'demo',
      startedAt: Date.now(),
      elapsedSeconds: 0,
      distanceKm: 0,
      currentSpeedKmh: 42,
      maxSpeedKmh: 42,
      currentPosition: path[0],
      heading: computeBearingDeg(path[0], path[1]),
      trackPoints: [path[0]],
      demoProgress: 0,
    });
    setActiveTab('map');
  }, [clearGpsWatch, routeSummary]);

  const handlePauseToggle = useCallback(() => {
    setActiveRide((prev) => ({
      ...prev,
      status: prev.status === 'recording' ? 'paused' : 'recording',
    }));
  }, []);

  const handleFinishRide = useCallback(() => {
    clearGpsWatch();
    const snap = activeRide;
    const now = Date.now();
    const avgSpeed =
      snap.elapsedSeconds > 0
        ? (snap.distanceKm / snap.elapsedSeconds) * 3600
        : 0;
    const fuelUsed =
      store.activeKmPerL > 0 ? snap.distanceKm / store.activeKmPerL : 0;

    if (snap.distanceKm >= 0.01 || snap.elapsedSeconds >= 5) {
      store.addRideRecord({
        title: destinationLabel
          ? `Ride to ${destinationLabel}`
          : snap.mode === 'demo'
            ? 'Route Preview Ride'
            : `Ride · ${new Date(snap.startedAt ?? now).toLocaleDateString(undefined, {month: 'short', day: 'numeric'})}`,
        startedAt: snap.startedAt ?? now,
        endedAt: now,
        durationSeconds: snap.elapsedSeconds,
        distanceKm: Number(snap.distanceKm.toFixed(2)),
        avgSpeedKmh: Number(Math.min(200, avgSpeed).toFixed(1)),
        maxSpeedKmh: Number(snap.maxSpeedKmh.toFixed(1)),
        fuelUsedLiters: Number(fuelUsed.toFixed(2)),
        origin: snap.trackPoints[0] ?? origin ?? undefined,
        destination: destination ?? snap.trackPoints[snap.trackPoints.length - 1] ?? undefined,
        destinationLabel: destinationLabel || undefined,
        isDemo: snap.mode === 'demo',
        pathSample: snap.trackPoints.slice(0, 60),
      });
    }

    if (snap.mode === 'gps' && snap.trackPoints.length > 0) {
      const endPt = snap.trackPoints[snap.trackPoints.length - 1];
      companion.saveParkedAt(endPt, 'Last ride end');
    }

    setActiveRide(INITIAL_RIDE);
    setActiveTab('history');
  }, [activeRide, clearGpsWatch, companion, destination, destinationLabel, origin, store]);

  const handleSetDestination = useCallback((coords: LatLng | null, label = '') => {
    setDestination(coords);
    setDestinationLabel(label);
    if (!coords) setRouteSummary(null);
  }, []);

  const handleQuickPasteToMap = useCallback((rawText: string) => {
    setPendingPasteText(rawText);
    setActiveTab('map');
  }, []);

  const handleLoadDestinationFromHistory = useCallback((coords: LatLng, label: string) => {
    setDestination(coords);
    setDestinationLabel(label);
    setActiveTab('map');
  }, []);

  const navItems: {id: AppTab; label: string; icon: React.ComponentType<{className?: string}>}[] = [
    {id: 'home', label: 'Home', icon: Home},
    {id: 'map', label: 'Map', icon: MapPin},
    {id: 'mileage', label: 'Mileage', icon: Gauge},
    {id: 'history', label: 'History', icon: Clock},
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#0B0F15] dark:text-slate-100">
      <OfflineIndicator />
      {/* Required Case A Demo Key quota banner */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Strict 3-Zone Top Bar Contract (Desktop) & Compact Header (Mobile) */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#0B0F15]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 md:px-6 h-14 md:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="font-display text-lg md:text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            RidePulse
          </button>

          {/* Zone 2: Clean single-line text navigation links (Desktop) */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                    isActive
                      ? 'text-slate-900 dark:text-white border-blue-600 dark:border-blue-500'
                      : 'text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Google account sign-in / profile menu */}
          <div className="flex items-center shrink-0">
            <AccountMenu syncingCloud={store.syncingCloud} />
          </div>
        </div>
      </header>

      {/* Active ride telemetry bar (strictly shown only during an active ride) */}
      <ActiveRideBar
        activeRide={activeRide}
        units={store.units}
        isOverSpeed={companion.isOverSpeed}
        speedLimitKmh={companion.speedLimitKmh}
        onPauseToggle={handlePauseToggle}
        onFinish={handleFinishRide}
        onOpenMap={() => setActiveTab('map')}
        onOpenCluster={() => setClusterOpen(true)}
      />

      {/* Dismissible auth or cloud sync error notice */}
      {(authError || (store.cloudError && store.cloudError !== dismissedCloudError)) && (
        <div
          role="alert"
          className="bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-900/70 px-4 md:px-6 py-2.5"
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 text-xs md:text-sm text-rose-800 dark:text-rose-200">
            <span>{authError ?? store.cloudError}</span>
            <button
              type="button"
              onClick={() => {
                if (authError) clearAuthError();
                if (store.cloudError) setDismissedCloudError(store.cloudError);
              }}
              aria-label="Dismiss error"
              className="p-1 rounded-md hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area (padded bottom on mobile for thumb nav bar) */}
      <main className="flex-1 pb-20 md:pb-8">
        {activeTab === 'home' && (
          <HomeDashboard
            bike={store.bike}
            units={store.units}
            theme={store.theme}
            measuredEconomy={store.measuredEconomy}
            activeKmPerL={store.activeKmPerL}
            fuelRemainingL={store.fuelRemainingL}
            estimatedRangeKm={store.estimatedRangeKm}
            destination={destination}
            destinationLabel={destinationLabel}
            routeSummary={routeSummary}
            activeRide={activeRide}
            rideCount={store.rideHistory.length}
            userEmail={user?.email ?? null}
            isSigningIn={isSigningIn}
            syncingCloud={store.syncingCloud}
            onSignInGoogle={() => void signInWithGoogle()}
            btSupported={bluetooth.isSupported}
            btStatus={bluetooth.status}
            btDeviceInfo={bluetooth.deviceInfo}
            btKnownDevices={bluetooth.knownDevices}
            btCanReconnect={bluetooth.canReconnect}
            btError={bluetooth.error}
            btGattNote={bluetooth.gattNote}
            onBtConnect={bluetooth.connect}
            onBtConnectKnownDevice={bluetooth.connectKnownDevice}
            onBtReconnect={bluetooth.reconnect}
            onBtDisconnect={bluetooth.disconnect}
            onApplyVehiclePreset={(preset) =>
              store.updateBike({
                name: preset.name,
                tankCapacityL: preset.tankCapacityL,
                baselineKmPerL: preset.baselineKmPerL,
              })
            }
            parkedLocation={companion.parkedLocation}
            parkedBusy={companion.parkedBusy}
            parkedError={companion.parkedError}
            phoneBattery={companion.phoneBattery}
            networkStatus={companion.networkStatus}
            speedLimitKmh={companion.speedLimitKmh}
            speedAlertEnabled={companion.speedAlertEnabled}
            soundAlertEnabled={companion.soundAlertEnabled}
            anchorCoords={activeRide.currentPosition ?? origin}
            onSaveParkedHere={() =>
              companion.saveParkedHere(activeRide.currentPosition ?? origin)
            }
            onNavigateToParked={() => {
              if (!companion.parkedLocation) return;
              setDestination(companion.parkedLocation.coords);
              setDestinationLabel('Last Parked Location');
              setActiveTab('map');
            }}
            onClearParked={companion.clearParked}
            onChangeSpeedLimit={companion.setSpeedLimitKmh}
            onToggleSpeedAlert={companion.toggleSpeedAlert}
            onToggleSoundAlert={companion.toggleSoundAlert}
            onOpenClusterHud={() => setClusterOpen(true)}
            onToggleTheme={store.toggleTheme}
            onSetUnits={store.setUnits}
            onResetTrip={store.resetTrip}
            onMarkServiceDone={store.markServiceDone}
            onQuickPasteToMap={handleQuickPasteToMap}
            onOpenMap={() => setActiveTab('map')}
            onOpenMileage={() => setActiveTab('mileage')}
            onStartRide={() => {
              if (activeRide.status === 'idle') {
                startGpsRide();
              } else {
                setActiveTab('map');
              }
            }}
          />
        )}

        {activeTab === 'map' && (
          <MapWorkspace
            apiKeyPresent={Boolean(MAPS_API_KEY)}
            theme={store.theme}
            units={store.units}
            activeKmPerL={store.activeKmPerL}
            odometerKm={store.bike.odometerKm}
            savedPins={store.savedPins}
            origin={origin}
            destination={destination}
            destinationLabel={destinationLabel}
            activeRide={activeRide}
            routeSummary={routeSummary}
            initialPasteText={pendingPasteText}
            onConsumeInitialPaste={() => setPendingPasteText('')}
            onSetOrigin={setOrigin}
            onSetDestination={handleSetDestination}
            onRouteComputed={setRouteSummary}
            onSavePin={store.savePin}
            onDeletePin={store.deletePin}
            onStartGpsRide={startGpsRide}
            onStartDemoRide={startDemoRide}
            onStopRide={handleFinishRide}
            onLocateError={setGpsError}
            gpsError={gpsError}
          />
        )}

        {activeTab === 'mileage' && (
          <MileageTracker
            bike={store.bike}
            fuelLogs={store.fuelLogs}
            measuredEconomy={store.measuredEconomy}
            activeKmPerL={store.activeKmPerL}
            fuelRemainingL={store.fuelRemainingL}
            estimatedRangeKm={store.estimatedRangeKm}
            units={store.units}
            onAddFuelLog={store.addFuelLog}
            onDeleteFuelLog={store.deleteFuelLog}
            onUpdateBike={store.updateBike}
            onMarkServiceDone={store.markServiceDone}
          />
        )}

        {activeTab === 'history' && (
          <RideHistory
            rides={store.rideHistory}
            savedPins={store.savedPins}
            units={store.units}
            onDeleteRide={store.deleteRideRecord}
            onDeletePin={store.deletePin}
            onLoadDestination={handleLoadDestinationFromHistory}
            onOpenMap={() => setActiveTab('map')}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="hidden md:block border-t border-slate-200 dark:border-slate-800/80 py-5 px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>RidePulse · Personal motorcycle companion</span>
          <span>
            Map data & routing powered by Google Maps Platform ·{' '}
            <a
              href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-900 dark:hover:text-white underline"
            >
              Terms
            </a>
          </span>
        </div>
      </footer>

      {/* Mobile Bottom Thumb-Zone Navigation Bar (compact height <= 64px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0B0F15]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-4 h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors cursor-pointer ${
                  isActive
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className="text-[11px] font-medium whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Full-screen Digital Instrument Cluster / Handlebar HUD */}
      <DigitalClusterHUD
        open={clusterOpen}
        onClose={() => setClusterOpen(false)}
        bikeName={store.bike.name}
        units={store.units}
        activeRide={activeRide}
        activeKmPerL={store.activeKmPerL}
        estimatedRangeKm={store.estimatedRangeKm}
        tripAKm={store.bike.tripAKm}
        destinationLabel={destinationLabel}
        routeSummary={routeSummary}
        bluetoothDeviceName={
          bluetooth.status === 'connected' ? bluetooth.deviceInfo?.name ?? null : null
        }
        phoneBattery={companion.phoneBattery}
        networkStatus={companion.networkStatus}
        speedLimitKmh={companion.speedLimitKmh}
        speedAlertEnabled={companion.speedAlertEnabled}
        soundAlertEnabled={companion.soundAlertEnabled}
        isOverSpeed={companion.isOverSpeed}
        onChangeSpeedLimit={companion.setSpeedLimitKmh}
        onToggleSound={companion.toggleSoundAlert}
        onStartRide={startGpsRide}
        onPauseToggle={handlePauseToggle}
        onFinishRide={() => {
          setClusterOpen(false);
          handleFinishRide();
        }}
        onSaveParked={() =>
          companion.saveParkedHere(activeRide.currentPosition ?? origin)
        }
      />
    </div>
  );
}

export default function App() {
  const shell = (
    <ErrorBoundary>
      <AuthProvider>
        <RidePulseShell />
      </AuthProvider>
    </ErrorBoundary>
  );

  if (!MAPS_API_KEY) {
    return shell;
  }

  return (
    <ErrorBoundary>
      <AuthProvider>
        <APIProvider apiKey={MAPS_API_KEY} language="en">
          <RidePulseShell />
        </APIProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
