import {
  AlertTriangle,
  BatteryCharging,
  ExternalLink,
  Fuel,
  Gauge,
  MapPin,
  Minus,
  ParkingSquare,
  Plus,
  Trash2,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import {ParkedLocation} from '../hooks/useRideCompanion';
import {LatLng, Units} from '../types/ride';
import {convertDistanceValue, formatCoords} from '../utils/coordinates';

interface CompanionFeaturesCardProps {
  units: Units;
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
}

function buildMapsSearchUrl(query: string, anchor: LatLng | null): string {
  const encoded = encodeURIComponent(query);
  if (anchor) {
    return `https://www.google.com/maps/search/${encoded}/@${anchor.lat.toFixed(5)},${anchor.lng.toFixed(5)},14z`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encoded}`;
}

export function CompanionFeaturesCard({
  units,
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
}: CompanionFeaturesCardProps) {
  const speedUnit = units === 'imperial' ? 'mph' : 'km/h';
  const limitDisplay = Math.round(convertDistanceValue(speedLimitKmh, units));
  const poiAnchor = parkedLocation?.coords ?? anchorCoords;

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121822] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight">
            Connected Ride Tools
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Parked bike locator, over-speed warnings, handlebar cluster view, and nearby rider stops
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenClusterHud}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Gauge className="w-4 h-4" aria-hidden="true" />
          Open Digital Cluster
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-1 border-t border-slate-100 dark:border-slate-800">
        {/* Column 1: Last Parked Location */}
        <div className="space-y-3 pt-4 lg:pt-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-white">
              <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              Last Parked Location
            </span>
            {parkedLocation && (
              <button
                type="button"
                onClick={onClearParked}
                aria-label="Clear saved parked location"
                className="text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {parkedLocation ? (
            <div className="space-y-1">
              <p className="text-xs font-mono-num text-slate-700 dark:text-slate-200">
                {formatCoords(parkedLocation.coords, 5)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Saved{' '}
                {new Date(parkedLocation.savedAt).toLocaleString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No parked spot saved yet. Ending a live GPS ride saves your location automatically.
            </p>
          )}

          {parkedError && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">{parkedError}</p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={parkedBusy}
              onClick={onSaveParkedHere}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              {parkedBusy ? 'Locating…' : 'Save Here'}
            </button>
            {parkedLocation && (
              <button
                type="button"
                onClick={onNavigateToParked}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                Locate on Map
              </button>
            )}
          </div>
        </div>

        {/* Column 2: Over-Speed Alert */}
        <div className="space-y-3 pt-4 lg:pt-3 lg:border-l lg:border-slate-100 dark:lg:border-slate-800 lg:pl-6">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-white">
              <AlertTriangle className="w-4 h-4 text-amber-500" aria-hidden="true" />
              Over-Speed Alert
            </span>
            <button
              type="button"
              onClick={onToggleSpeedAlert}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                speedAlertEnabled
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
              }`}
            >
              {speedAlertEnabled ? 'On' : 'Off'}
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onChangeSpeedLimit(speedLimitKmh - 5)}
              aria-label="Decrease speed limit"
              className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <div className="flex-1 text-center">
              <span className="font-mono-num text-xl font-semibold text-slate-900 dark:text-white">
                {limitDisplay}
              </span>{' '}
              <span className="text-xs text-slate-500 dark:text-slate-400">{speedUnit}</span>
            </div>
            <button
              type="button"
              onClick={() => onChangeSpeedLimit(speedLimitKmh + 5)}
              aria-label="Increase speed limit"
              className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleSoundAlert}
            className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            {soundAlertEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
            )}
            {soundAlertEnabled ? 'Chime alert enabled' : 'Visual warning only'}
          </button>
        </div>

        {/* Column 3: Nearby Rider Stops & Phone Status */}
        <div className="space-y-3 pt-4 lg:pt-3 lg:border-l lg:border-slate-100 dark:lg:border-slate-800 lg:pl-6">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-900 dark:text-white">
              Nearby Essential Stops
            </span>
            <div className="flex items-center gap-2 text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
              {phoneBattery && (
                <span className="inline-flex items-center gap-0.5">
                  <BatteryCharging className="w-3 h-3" aria-hidden="true" />
                  {phoneBattery.level}%
                </span>
              )}
              <span>{networkStatus}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <a
              href={buildMapsSearchUrl('fuel station', poiAnchor)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors"
            >
              <Fuel className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span className="inline-flex items-center gap-0.5">
                Fuel
                <ExternalLink className="w-2.5 h-2.5 opacity-60" aria-hidden="true" />
              </span>
            </a>
            <a
              href={buildMapsSearchUrl('parking', poiAnchor)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors"
            >
              <ParkingSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span className="inline-flex items-center gap-0.5">
                Parking
                <ExternalLink className="w-2.5 h-2.5 opacity-60" aria-hidden="true" />
              </span>
            </a>
            <a
              href={buildMapsSearchUrl('motorcycle repair shop', poiAnchor)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors"
            >
              <Wrench className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span className="inline-flex items-center gap-0.5">
                Repair
                <ExternalLink className="w-2.5 h-2.5 opacity-60" aria-hidden="true" />
              </span>
            </a>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Browser apps cannot read SIM/WhatsApp call notifications or send SMS auto-replies.
          </p>
        </div>
      </div>
    </section>
  );
}
