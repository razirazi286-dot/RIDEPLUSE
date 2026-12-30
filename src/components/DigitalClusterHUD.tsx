import {useEffect, useState} from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  BluetoothConnected,
  Gauge,
  MapPin,
  Minus,
  Navigation,
  Pause,
  Play,
  Plus,
  Square,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {ActiveRideState, RouteSummary, Units} from '../types/ride';
import {
  convertDistanceValue,
  distanceUnitLabel,
  formatDuration,
  formatEconomy,
  formatShortDuration,
} from '../utils/coordinates';

interface DigitalClusterHUDProps {
  open: boolean;
  onClose: () => void;
  bikeName: string;
  units: Units;
  activeRide: ActiveRideState;
  activeKmPerL: number;
  estimatedRangeKm: number;
  tripAKm: number;
  destinationLabel: string;
  routeSummary: RouteSummary | null;
  bluetoothDeviceName: string | null;
  phoneBattery: {level: number; charging: boolean} | null;
  networkStatus: string;
  speedLimitKmh: number;
  speedAlertEnabled: boolean;
  soundAlertEnabled: boolean;
  isOverSpeed: boolean;
  onChangeSpeedLimit: (nextKmh: number) => void;
  onToggleSound: () => void;
  onStartRide: () => void;
  onPauseToggle: () => void;
  onFinishRide: () => void;
  onSaveParked: () => void;
}

export function DigitalClusterHUD({
  open,
  onClose,
  bikeName,
  units,
  activeRide,
  activeKmPerL,
  estimatedRangeKm,
  tripAKm,
  destinationLabel,
  routeSummary,
  bluetoothDeviceName,
  phoneBattery,
  networkStatus,
  speedLimitKmh,
  speedAlertEnabled,
  soundAlertEnabled,
  isOverSpeed,
  onChangeSpeedLimit,
  onToggleSound,
  onStartRide,
  onPauseToggle,
  onFinishRide,
  onSaveParked,
}: DigitalClusterHUDProps) {
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})
  );

  useEffect(() => {
    if (!open) return;
    const tick = () => {
      setClockText(
        new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})
      );
    };
    tick();
    const id = window.setInterval(tick, 15000);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;

  const speedDisplay = Math.round(
    convertDistanceValue(activeRide.currentSpeedKmh, units)
  );
  const speedLimitDisplay = Math.round(
    convertDistanceValue(speedLimitKmh, units)
  );
  const speedUnit = units === 'imperial' ? 'mph' : 'km/h';
  const maxGaugeKmh = 140;
  const speedPct = Math.min(100, Math.max(0, (activeRide.currentSpeedKmh / maxGaugeKmh) * 100));
  const limitPct = Math.min(100, Math.max(0, (speedLimitKmh / maxGaugeKmh) * 100));

  const liveTripA =
    activeRide.status !== 'idle' && activeRide.mode === 'gps'
      ? tripAKm + activeRide.distanceKm
      : tripAKm;

  const isOffline = networkStatus === 'Offline';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Digital instrument cluster"
      className={`fixed inset-0 z-50 flex flex-col justify-between p-5 sm:p-8 transition-colors ${
        isOverSpeed
          ? 'bg-gradient-to-b from-rose-950 via-[#12070A] to-[#05080D]'
          : 'bg-[#05080D]'
      } text-white overflow-y-auto`}
    >
      {/* Top Status Strip: Auto-synced phone clock, battery, network, BT */}
      <header className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-slate-300">
          <span className="font-mono-num text-base sm:text-lg font-semibold text-white">
            {clockText}
          </span>
          <span className="font-medium text-slate-200 truncate max-w-[160px] sm:max-w-xs">
            {bikeName}
          </span>
          {bluetoothDeviceName && (
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <BluetoothConnected className="w-4 h-4" aria-hidden="true" />
              <span className="truncate max-w-[140px]">{bluetoothDeviceName}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="hidden sm:flex items-center gap-4 text-xs text-slate-300 font-mono-num">
            {phoneBattery && (
              <span className="inline-flex items-center gap-1">
                <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                {phoneBattery.level}%
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              {isOffline ? (
                <WifiOff className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              ) : (
                <Wifi className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              )}
              {networkStatus}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close digital cluster"
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Center Digital Speedometer & Navigation Summary */}
      <div className="flex-1 flex flex-col items-center justify-center py-6 gap-6 max-w-3xl w-full mx-auto">
        {isOverSpeed && (
          <div
            role="alert"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold"
          >
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            Over speed limit ({speedLimitDisplay} {speedUnit})
          </div>
        )}

        <div className="text-center">
          <div
            className={`font-mono-num text-[88px] sm:text-[136px] leading-none font-bold tracking-tight ${
              isOverSpeed ? 'text-rose-400' : 'text-white'
            }`}
          >
            {speedDisplay}
          </div>
          <div className="text-sm sm:text-base font-medium uppercase tracking-widest text-slate-400 mt-1">
            {speedUnit}
            {activeRide.status === 'idle'
              ? ' · Ready to ride'
              : activeRide.mode === 'demo'
                ? ' · Demo preview'
                : activeRide.status === 'paused'
                  ? ' · Paused'
                  : ' · Live GPS'}
          </div>
        </div>

        {/* Linear Tachometer-style Speed Bar with Limit Marker */}
        <div className="w-full max-w-xl space-y-2">
          <div className="relative h-3 rounded-full bg-white/10 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isOverSpeed ? 'bg-rose-500' : 'bg-blue-500'
              }`}
              style={{width: `${speedPct}%`}}
            />
            {speedAlertEnabled && (
              <div
                aria-hidden="true"
                className="absolute top-0 bottom-0 w-0.5 bg-amber-400"
                style={{left: `${limitPct}%`}}
              />
            )}
          </div>
          <div className="flex justify-between text-[11px] font-mono-num text-slate-500">
            <span>0</span>
            <span>
              Alert {speedAlertEnabled ? `${speedLimitDisplay} ${speedUnit}` : 'Off'}
            </span>
            <span>{Math.round(convertDistanceValue(maxGaugeKmh, units))}</span>
          </div>
        </div>

        {/* Telemetry Grid */}
        <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 pt-2">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
            <div className="text-[11px] text-slate-400">Trip A</div>
            <div className="font-mono-num text-xl sm:text-2xl font-semibold mt-1">
              {convertDistanceValue(liveTripA, units).toFixed(1)}
            </div>
            <div className="text-[11px] text-slate-500">{distanceUnitLabel(units)}</div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
            <div className="text-[11px] text-slate-400">Ride Time</div>
            <div className="font-mono-num text-xl sm:text-2xl font-semibold mt-1">
              {formatDuration(activeRide.elapsedSeconds)}
            </div>
            <div className="text-[11px] text-slate-500">
              {convertDistanceValue(activeRide.distanceKm, units).toFixed(2)}{' '}
              {distanceUnitLabel(units)}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
            <div className="text-[11px] text-slate-400 inline-flex items-center gap-1">
              <Gauge className="w-3 h-3" aria-hidden="true" />
              Mileage
            </div>
            <div className="font-mono-num text-xl sm:text-2xl font-semibold mt-1">
              {formatEconomy(activeKmPerL, units)}
            </div>
            <div className="text-[11px] text-slate-500">avg</div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
            <div className="text-[11px] text-slate-400">Est. Range</div>
            <div className="font-mono-num text-xl sm:text-2xl font-semibold mt-1">
              {Math.round(convertDistanceValue(estimatedRangeKm, units))}
            </div>
            <div className="text-[11px] text-slate-500">{distanceUnitLabel(units)}</div>
          </div>
        </div>

        {/* Active Route Bar inside Cluster */}
        {routeSummary && (
          <div className="w-full rounded-2xl border border-blue-500/30 bg-blue-950/30 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <Navigation className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
              <span className="font-medium truncate">
                {destinationLabel || 'Pinned destination'}
              </span>
            </div>
            <div className="flex items-center gap-4 font-mono-num text-xs sm:text-sm text-blue-200 shrink-0">
              <span>
                {convertDistanceValue(routeSummary.distanceMeters / 1000, units).toFixed(1)}{' '}
                {distanceUnitLabel(units)}
              </span>
              <span>ETA {formatShortDuration(routeSummary.durationMillis)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Handlebar Controls */}
      <footer className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4 max-w-3xl w-full mx-auto">
        <div className="flex items-center gap-2">
          {activeRide.status === 'idle' ? (
            <button
              type="button"
              onClick={onStartRide}
              className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              Start Ride
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onPauseToggle}
                className="inline-flex items-center gap-2 h-11 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                {activeRide.status === 'recording' ? (
                  <>
                    <Pause className="w-4 h-4" aria-hidden="true" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" aria-hidden="true" />
                    Resume
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onFinishRide}
                className="inline-flex items-center gap-2 h-11 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                End Ride
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onSaveParked}
            className="inline-flex items-center gap-1.5 h-11 px-3.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            Save Parked
          </button>
        </div>

        {/* Speed Limit Adjuster & Audio Toggle */}
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2 h-11">
            <button
              type="button"
              onClick={() => onChangeSpeedLimit(speedLimitKmh - 5)}
              aria-label="Decrease speed limit"
              className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-mono-num px-1.5 whitespace-nowrap">
              Limit {speedLimitDisplay} {speedUnit}
            </span>
            <button
              type="button"
              onClick={() => onChangeSpeedLimit(speedLimitKmh + 5)}
              aria-label="Increase speed limit"
              className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundAlertEnabled ? 'Mute speed alert chime' : 'Enable speed alert chime'}
            title={soundAlertEnabled ? 'Speed alert sound ON' : 'Speed alert sound OFF'}
            className={`w-11 h-11 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
              soundAlertEnabled
                ? 'border-blue-500 bg-blue-600/20 text-blue-300'
                : 'border-white/15 bg-white/5 text-slate-400 hover:bg-white/15'
            }`}
          >
            {soundAlertEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
          </button>
        </div>
      </footer>
    </div>
  );
}
