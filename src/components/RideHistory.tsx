import React, {useMemo, useState} from 'react';
import {
  Copy,
  Download,
  ExternalLink,
  MapPin,
  Navigation,
  Search,
  Trash2,
} from 'lucide-react';
import {DestinationPin, LatLng, RideRecord, Units} from '../types/ride';
import {
  buildGoogleMapsDirUrl,
  downloadCsv,
  formatCoords,
  formatDistance,
  formatDuration,
  formatFuelVolume,
  formatSpeed,
} from '../utils/coordinates';

interface RideHistoryProps {
  rides: RideRecord[];
  savedPins: DestinationPin[];
  units: Units;
  onDeleteRide: (id: string) => void;
  onDeletePin: (id: string) => void;
  onLoadDestination: (coords: LatLng, label: string) => void;
  onOpenMap: () => void;
}

export function RideHistory({
  rides,
  savedPins,
  units,
  onDeleteRide,
  onDeletePin,
  onLoadDestination,
  onOpenMap,
}: RideHistoryProps) {
  const [section, setSection] = useState<'rides' | 'pins'>('rides');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const q = query.trim().toLowerCase();

  const filteredRides = useMemo(
    () =>
      rides.filter(
        (r) =>
          !q ||
          r.title.toLowerCase().includes(q) ||
          (r.destinationLabel?.toLowerCase().includes(q) ?? false)
      ),
    [rides, q]
  );

  const filteredPins = useMemo(
    () =>
      savedPins.filter(
        (p) =>
          !q ||
          p.label.toLowerCase().includes(q) ||
          formatCoords(p.coords, 5).includes(q)
      ),
    [savedPins, q]
  );

  const totalDistanceKm = rides
    .filter((r) => !r.isDemo)
    .reduce((sum, r) => sum + r.distanceKm, 0);

  const handleCopy = async (coords: LatLng, id: string) => {
    try {
      await navigator.clipboard.writeText(formatCoords(coords, 6));
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // ignore
    }
  };

  const handleExportRides = () => {
    const rows: string[][] = [
      ['Date', 'Title', 'Distance (km)', 'Duration (s)', 'Avg Speed (km/h)', 'Max Speed (km/h)', 'Fuel Used (L)', 'Destination'],
      ...rides.map((r) => [
        new Date(r.startedAt).toISOString(),
        r.title,
        r.distanceKm.toFixed(2),
        String(r.durationSeconds),
        r.avgSpeedKmh.toFixed(1),
        r.maxSpeedKmh.toFixed(1),
        r.fuelUsedLiters.toFixed(2),
        r.destination ? formatCoords(r.destination, 6) : '',
      ]),
    ];
    downloadCsv('ridepulse-ride-history.csv', rows);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
            History & Saved Pins
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 font-mono-num">
            {rides.length} rides · {formatDistance(totalDistanceKm, units, 1)} GPS distance · {savedPins.length} saved pins
          </p>
        </div>

        {rides.length > 0 && section === 'rides' && (
          <button
            type="button"
            onClick={handleExportRides}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </button>
        )}
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="History view toggle"
          className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 w-fit"
        >
          <button
            role="tab"
            type="button"
            aria-selected={section === 'rides'}
            onClick={() => setSection('rides')}
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              section === 'rides'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Ride Log ({rides.length})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={section === 'pins'}
            onClick={() => setSection('pins')}
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              section === 'pins'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Saved Coordinates ({savedPins.length})
          </button>
        </div>

        <div className="relative sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={section === 'rides' ? 'Filter rides…' : 'Filter pins or coords…'}
            className="w-full h-10 pl-9 pr-3 rounded-xl bg-white dark:bg-[#121822] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* Content */}
      {section === 'rides' ? (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121822] overflow-hidden">
          {filteredRides.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Navigation className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {rides.length === 0 ? 'No rides recorded yet' : 'No matching rides'}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Start a live GPS ride or run a route preview on the Google Maps view to log distance, speed, and estimated fuel usage.
              </p>
              <button
                type="button"
                onClick={onOpenMap}
                className="inline-flex items-center justify-center h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Open Map
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredRides.map((ride) => (
                <div
                  key={ride.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {ride.title}
                      </h3>
                      {ride.isDemo && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          · Demo
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {new Date(ride.startedAt).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      {ride.destinationLabel ? ` · ${ride.destinationLabel}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-5 text-xs font-mono-num shrink-0">
                    <div>
                      <span className="block text-[11px] font-sans text-slate-500 dark:text-slate-400">Distance</span>
                      <span className="text-slate-900 dark:text-white font-semibold">
                        {formatDistance(ride.distanceKm, units, 2)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] font-sans text-slate-500 dark:text-slate-400">Time</span>
                      <span className="text-slate-900 dark:text-white">
                        {formatDuration(ride.durationSeconds)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] font-sans text-slate-500 dark:text-slate-400">Avg Speed</span>
                      <span className="text-slate-900 dark:text-white">
                        {formatSpeed(ride.avgSpeedKmh, units)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] font-sans text-slate-500 dark:text-slate-400">Est. Fuel</span>
                      <span className="text-slate-900 dark:text-white">
                        {formatFuelVolume(ride.fuelUsedLiters, units)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {ride.destination && (
                        <button
                          type="button"
                          onClick={() =>
                            onLoadDestination(
                              ride.destination!,
                              ride.destinationLabel || ride.title
                            )
                          }
                          title="Load destination on map"
                          className="p-2 rounded-lg text-slate-500 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <MapPin className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteRide(ride.id)}
                        aria-label={`Delete ${ride.title}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121822] overflow-hidden">
          {filteredPins.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <MapPin className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {savedPins.length === 0 ? 'No saved coordinates yet' : 'No matching pins'}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Paste any Google Maps coordinate or URL on the Map screen and tap the bookmark icon to keep it handy for quick routing.
              </p>
              <button
                type="button"
                onClick={onOpenMap}
                className="inline-flex items-center justify-center h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Paste Coordinates
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredPins.map((pin) => (
                <div
                  key={pin.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {pin.label}
                    </h3>
                    <p className="text-xs font-mono-num text-slate-500 dark:text-slate-400 mt-0.5">
                      {formatCoords(pin.coords, 6)}
                      {copiedId === pin.id && (
                        <span className="ml-2 font-sans text-emerald-600 dark:text-emerald-400">
                          Copied
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onLoadDestination(pin.coords, pin.label)}
                      className="h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Route Here
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(pin.coords, pin.id)}
                      aria-label="Copy coordinates"
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <a
                      href={buildGoogleMapsDirUrl(pin.coords)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open in Google Maps"
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onDeletePin(pin.id)}
                      aria-label={`Delete ${pin.label}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
