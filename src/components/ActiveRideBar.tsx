import {AlertTriangle, Gauge, Navigation, Pause, Play, Square} from 'lucide-react';
import {ActiveRideState, Units} from '../types/ride';
import {
  convertDistanceValue,
  formatDistance,
  formatDuration,
  formatSpeed,
} from '../utils/coordinates';

interface ActiveRideBarProps {
  activeRide: ActiveRideState;
  units: Units;
  isOverSpeed?: boolean;
  speedLimitKmh?: number;
  onPauseToggle: () => void;
  onFinish: () => void;
  onOpenMap: () => void;
  onOpenCluster?: () => void;
}

export function ActiveRideBar({
  activeRide,
  units,
  isOverSpeed = false,
  speedLimitKmh,
  onPauseToggle,
  onFinish,
  onOpenMap,
  onOpenCluster,
}: ActiveRideBarProps) {
  if (activeRide.status === 'idle') return null;

  const isPaused = activeRide.status === 'paused';
  const speedUnit = units === 'imperial' ? 'mph' : 'km/h';

  return (
    <div
      className={`border-b backdrop-blur-md transition-colors ${
        isOverSpeed
          ? 'border-rose-300 dark:border-rose-800 bg-rose-50/95 dark:bg-rose-950/60'
          : 'border-slate-200 dark:border-slate-800 bg-blue-50/95 dark:bg-[#111927]/95'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 md:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onOpenMap}
          className="flex items-center gap-4 text-left min-w-0 hover:opacity-90 transition-opacity cursor-pointer"
        >
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
              isOverSpeed
                ? 'text-rose-700 dark:text-rose-300'
                : 'text-blue-700 dark:text-blue-400'
            }`}
          >
            {isOverSpeed ? (
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {isOverSpeed && speedLimitKmh
              ? `Over ${Math.round(convertDistanceValue(speedLimitKmh, units))} ${speedUnit}`
              : activeRide.mode === 'demo'
                ? isPaused
                  ? 'Demo paused'
                  : 'Demo ride'
                : isPaused
                  ? 'Ride paused'
                  : 'Recording GPS'}
          </span>

          <div className="flex items-center gap-4 text-sm font-mono-num">
            <div>
              <span className="font-semibold text-slate-900 dark:text-white">
                {formatDistance(activeRide.distanceKm, units, 2)}
              </span>
            </div>
            <div className="hidden sm:block text-slate-600 dark:text-slate-300">
              {formatSpeed(activeRide.currentSpeedKmh, units)}
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              {formatDuration(activeRide.elapsedSeconds)}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenCluster && (
            <button
              type="button"
              onClick={onOpenCluster}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
              Cluster
            </button>
          )}
          <button
            type="button"
            onClick={onPauseToggle}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPaused ? (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                Resume
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                Pause
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onFinish}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Square className="w-3 h-3 fill-current" aria-hidden="true" />
            Save Ride
          </button>
        </div>
      </div>
    </div>
  );
}
