import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  MapMouseEvent,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Bookmark,
  ClipboardPaste,
  Copy,
  Crosshair,
  ExternalLink,
  Navigation,
  Play,
  Route as RouteIcon,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  ActiveRideState,
  DestinationPin,
  LatLng,
  RouteSummary,
  ThemeMode,
  Units,
} from '../types/ride';
import {
  buildGoogleMapsDirUrl,
  formatCoords,
  formatDistance,
  formatFuelVolume,
  formatShortDuration,
  formatSpeed,
  isShortGoogleMapsUrl,
  parseCoordinateInput,
} from '../utils/coordinates';

interface MapWorkspaceProps {
  apiKeyPresent: boolean;
  theme: ThemeMode;
  units: Units;
  activeKmPerL: number;
  odometerKm: number;
  savedPins: DestinationPin[];
  origin: LatLng | null;
  destination: LatLng | null;
  destinationLabel: string;
  activeRide: ActiveRideState;
  routeSummary: RouteSummary | null;
  initialPasteText?: string;
  onConsumeInitialPaste?: () => void;
  onSetOrigin: (coords: LatLng | null) => void;
  onSetDestination: (coords: LatLng | null, label?: string) => void;
  onRouteComputed: (summary: RouteSummary | null) => void;
  onSavePin: (pin: Omit<DestinationPin, 'id' | 'createdAt'>) => void;
  onDeletePin: (id: string) => void;
  onStartGpsRide: () => void;
  onStartDemoRide: () => void;
  onStopRide: () => void;
  onLocateError?: (msg: string | null) => void;
  gpsError: string | null;
}

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

function checkQuotaError(err: unknown): void {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null
        ? JSON.stringify(err)
        : String(err);
  if (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429') ||
    msg.includes('Quota')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

interface RouteLayerProps {
  origin: LatLng | null;
  destination: LatLng | null;
  trackPoints: LatLng[];
  onRouteComputed: (summary: RouteSummary | null) => void;
  onRouteError: (error: string | null) => void;
  onRouteLoading: (loading: boolean) => void;
}

/**
 * Renders the modern Routes API polyline using routesLib.Route.computeRoutes()
 * with imperative useRef overlays and primitive effect dependencies.
 */
function RouteLayer({
  origin,
  destination,
  trackPoints,
  onRouteComputed,
  onRouteError,
  onRouteLoading,
}: RouteLayerProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const breadcrumbRef = useRef<google.maps.Polyline | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);

  const onRouteComputedRef = useRef(onRouteComputed);
  const onRouteErrorRef = useRef(onRouteError);
  const onRouteLoadingRef = useRef(onRouteLoading);

  useEffect(() => {
    onRouteComputedRef.current = onRouteComputed;
    onRouteErrorRef.current = onRouteError;
    onRouteLoadingRef.current = onRouteLoading;
  });

  const originLat = origin?.lat ?? null;
  const originLng = origin?.lng ?? null;
  const destLat = destination?.lat ?? null;
  const destLng = destination?.lng ?? null;

  useEffect(() => {
    if (
      originLat === null ||
      originLng === null ||
      destLat === null ||
      destLng === null
    ) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onRouteComputedRef.current(null);
      onRouteErrorRef.current(null);
      onRouteLoadingRef.current(false);
      return;
    }

    if (!routesLib || !map) return;

    const requestKey = `${originLat.toFixed(6)},${originLng.toFixed(6)}->${destLat.toFixed(6)},${destLng.toFixed(6)}:DRIVING`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      onRouteLoadingRef.current(false);
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: {lat: originLat, lng: originLng},
        destination: {lat: destLat, lng: destLng},
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = {key: requestKey, promise: activePromise};
    }

    onRouteErrorRef.current(null);
    onRouteLoadingRef.current(true);

    activePromise
      .then(({routes}) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onRouteLoadingRef.current(false);

        if (!routes || routes.length === 0) {
          onRouteComputedRef.current(null);
          onRouteErrorRef.current('No road route found between these coordinates.');
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#3B82F6',
            strokeOpacity: 0.92,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, {
            top: 48,
            right: 48,
            bottom: 48,
            left: 48,
          });
        }

        const pathPoints: LatLng[] = [];
        if (Array.isArray(primaryRoute.path)) {
          for (const rawPt of primaryRoute.path) {
            const pt = rawPt as {lat: number | (() => number); lng: number | (() => number)};
            const lat = typeof pt.lat === 'function' ? pt.lat() : pt.lat;
            const lng = typeof pt.lng === 'function' ? pt.lng() : pt.lng;
            if (typeof lat === 'number' && typeof lng === 'number') {
              pathPoints.push({lat, lng});
            }
          }
        }

        onRouteComputedRef.current({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          path: pathPoints,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        // Keep lastFetchedKeyRef latched to prevent automatic retry loops
        lastFetchedKeyRef.current = requestKey;
        onRouteLoadingRef.current(false);
        onRouteComputedRef.current(null);
        checkQuotaError(err);
        onRouteErrorRef.current(
          err instanceof Error
            ? `Route unavailable: ${err.message}`
            : 'Unable to calculate route for these coordinates.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originLat, originLng, destLat, destLng]);

  // Live GPS / demo ride breadcrumb trail
  useEffect(() => {
    if (!map) return;
    if (trackPoints.length < 2) {
      if (breadcrumbRef.current) {
        breadcrumbRef.current.setMap(null);
        breadcrumbRef.current = null;
      }
      return;
    }

    if (!breadcrumbRef.current) {
      breadcrumbRef.current = new google.maps.Polyline({
        path: trackPoints,
        strokeColor: '#10B981',
        strokeOpacity: 1,
        strokeWeight: 4,
        zIndex: 10,
      });
      breadcrumbRef.current.setMap(map);
    } else {
      breadcrumbRef.current.setPath(trackPoints);
      if (breadcrumbRef.current.getMap() !== map) {
        breadcrumbRef.current.setMap(map);
      }
    }
  }, [map, trackPoints]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      if (breadcrumbRef.current) {
        breadcrumbRef.current.setMap(null);
        breadcrumbRef.current = null;
      }
    };
  }, []);

  return null;
}

interface CameraControllerProps {
  focusPoint: LatLng | null;
  focusTrigger: number;
  zoom?: number;
}

function CameraController({focusPoint, focusTrigger, zoom = 14}: CameraControllerProps) {
  const map = useMap();
  const lat = focusPoint?.lat ?? null;
  const lng = focusPoint?.lng ?? null;

  useEffect(() => {
    if (!map || lat === null || lng === null || focusTrigger === 0) return;
    map.panTo({lat, lng});
    const currentZoom = map.getZoom() ?? 2;
    if (currentZoom < zoom - 2) {
      map.setZoom(zoom);
    }
  }, [map, lat, lng, focusTrigger, zoom]);

  return null;
}

interface PlaceSearchProps {
  onSelectPlace: (coords: LatLng, label: string) => void;
}

function PlaceSearchInput({onSelectPlace}: PlaceSearchProps) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedQueryRef = useRef<string>('');

  useEffect(() => {
    const trimmed = query.trim();
    if (!placesLib || trimmed.length < 3) {
      setSuggestions([]);
      setSearchError(null);
      return;
    }

    if (lastFetchedQueryRef.current === trimmed) return;

    const timer = window.setTimeout(async () => {
      lastFetchedQueryRef.current = trimmed;
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const {suggestions: next} =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: trimmed,
            sessionToken: sessionTokenRef.current,
          });
        setSuggestions(next ?? []);
        setSearchError(null);
        setOpen(true);
      } catch (err) {
        checkQuotaError(err);
        setSuggestions([]);
        setSearchError('Place search unavailable. You can still paste coordinates or tap the map.');
      }
    }, 400);

    return () => window.clearTimeout(timer);
  }, [placesLib, query]);

  const handleSelect = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    const prediction = suggestion.placePrediction;
    if (!prediction) return;
    try {
      const place = prediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location'],
      });
      if (place.location) {
        const lat = place.location.lat();
        const lng = place.location.lng();
        const label =
          place.displayName || prediction.text?.text || formatCoords({lat, lng}, 4);
        onSelectPlace({lat, lng}, label);
        setQuery(label);
        setOpen(false);
        setSuggestions([]);
        // Rotate session token after a billed place fetch
        sessionTokenRef.current = null;
      }
    } catch (err) {
      checkQuotaError(err);
      setSearchError('Could not load location details for this result.');
    }
  };

  return (
    <div className="relative">
      <label htmlFor="place-search-input" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
        Search destination
      </label>
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
        <input
          id="place-search-input"
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!e.target.value.trim()) {
              setSuggestions([]);
              setOpen(false);
              lastFetchedQueryRef.current = '';
            }
          }}
          onFocus={() => suggestions.length > 0 && setOpen(true)}
          placeholder="Search city, highway, or landmark"
          className="w-full h-11 pl-9 pr-9 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-blue-500 transition-colors"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSuggestions([]);
              setOpen(false);
              lastFetchedQueryRef.current = '';
            }}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {searchError && (
        <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400">{searchError}</p>
      )}

      {open && suggestions.length > 0 && (
        <ul className="absolute left-0 right-0 mt-1.5 z-30 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {suggestions.map((item, idx) => {
            const text = item.placePrediction?.text?.text ?? 'Selected place';
            const mainText = item.placePrediction?.mainText?.text ?? text;
            const secondary = item.placePrediction?.secondaryText?.text;
            return (
              <li key={item.placePrediction?.placeId ?? idx}>
                <button
                  type="button"
                  onClick={() => handleSelect(item)}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {mainText}
                  </div>
                  {secondary && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {secondary}
                    </div>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function MapWorkspace({
  apiKeyPresent,
  theme,
  units,
  activeKmPerL,
  odometerKm,
  savedPins,
  origin,
  destination,
  destinationLabel,
  activeRide,
  routeSummary,
  initialPasteText,
  onConsumeInitialPaste,
  onSetOrigin,
  onSetDestination,
  onRouteComputed,
  onSavePin,
  onDeletePin,
  onStartGpsRide,
  onStartDemoRide,
  onStopRide,
  onLocateError,
  gpsError,
}: MapWorkspaceProps) {
  const [pasteInput, setPasteInput] = useState('');
  const [pasteLabel, setPasteLabel] = useState('');
  const [pasteFeedback, setPasteFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pinMode, setPinMode] = useState<'destination' | 'origin'>('destination');
  const [focusPoint, setFocusPoint] = useState<LatLng | null>(null);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const [locating, setLocating] = useState(false);

  const panTo = useCallback((coords: LatLng) => {
    setFocusPoint(coords);
    setFocusTrigger((n) => n + 1);
  }, []);

  const applyPasteString = useCallback(
    (raw: string, customLabel?: string) => {
      if (!raw.trim()) {
        setPasteFeedback({
          type: 'error',
          text: 'Paste coordinates (e.g. 12.9716, 77.5946) or a full Google Maps link.',
        });
        return;
      }

      if (isShortGoogleMapsUrl(raw)) {
        setPasteFeedback({
          type: 'error',
          text: 'Short maps.app.goo.gl links hide coordinates. Open the link in Maps and copy the full URL or tap-hold to copy the coordinates.',
        });
        return;
      }

      const parsed = parseCoordinateInput(raw);
      if (!parsed) {
        setPasteFeedback({
          type: 'error',
          text: 'Could not read valid latitude/longitude. Try decimal (lat, lng), DMS, or a full Google Maps URL.',
        });
        return;
      }

      const label =
        customLabel?.trim() ||
        parsed.label ||
        `Pin ${formatCoords(parsed.coords, 4)}`;

      if (pinMode === 'origin') {
        onSetOrigin(parsed.coords);
        setPasteFeedback({
          type: 'success',
          text: `Origin set via ${parsed.format}: ${formatCoords(parsed.coords, 5)}`,
        });
      } else {
        onSetDestination(parsed.coords, label);
        setPasteFeedback({
          type: 'success',
          text: `Destination set via ${parsed.format}: ${formatCoords(parsed.coords, 5)}`,
        });
      }

      panTo(parsed.coords);
    },
    [onSetDestination, onSetOrigin, panTo, pinMode]
  );

  // Consume quick-paste input sent from the Home screen
  useEffect(() => {
    if (initialPasteText) {
      setPasteInput(initialPasteText);
      applyPasteString(initialPasteText);
      onConsumeInitialPaste?.();
    }
  }, [initialPasteText, applyPasteString, onConsumeInitialPaste]);

  const handleClipboardPaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      setPasteInput(text);
      applyPasteString(text, pasteLabel);
    } catch {
      setPasteFeedback({
        type: 'error',
        text: 'Clipboard access blocked by browser. Paste directly into the box with Ctrl+V / Cmd+V.',
      });
    }
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      onLocateError?.('GPS location is not supported in this browser.');
      return;
    }
    setLocating(true);
    onLocateError?.(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {lat: pos.coords.latitude, lng: pos.coords.longitude};
        onSetOrigin(coords);
        panTo(coords);
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        onLocateError?.(
          err.code === err.PERMISSION_DENIED
            ? 'Location access denied. You can set your origin by pasting coordinates or clicking the map.'
            : 'Unable to acquire GPS fix right now. Try clicking the map to set an origin.'
        );
      },
      {enableHighAccuracy: true, timeout: 10000}
    );
  };

  const handleMapClick = (ev: MapMouseEvent) => {
    const ll = ev.detail.latLng;
    if (!ll) return;
    const coords = {lat: ll.lat, lng: ll.lng};
    if (pinMode === 'origin') {
      onSetOrigin(coords);
      setPasteFeedback({
        type: 'success',
        text: `Origin dropped on map: ${formatCoords(coords, 5)}`,
      });
    } else {
      onSetDestination(coords, `Map Pin ${formatCoords(coords, 4)}`);
      setPasteFeedback({
        type: 'success',
        text: `Destination dropped on map: ${formatCoords(coords, 5)}`,
      });
    }
  };

  const handleCopyCoords = async (coords: LatLng, id: string) => {
    try {
      await navigator.clipboard.writeText(formatCoords(coords, 6));
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // ignore
    }
  };

  const routeDistanceKm = routeSummary ? routeSummary.distanceMeters / 1000 : 0;
  const estFuelLiters = activeKmPerL > 0 ? routeDistanceKm / activeKmPerL : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-5 lg:py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left Control Rail */}
        <section className="lg:col-span-4 flex flex-col gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121822] p-5 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
                  Google Maps Route
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Paste coordinates, search a place, or tap the map
                </p>
              </div>
              <button
                type="button"
                onClick={handleLocateMe}
                disabled={locating}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                {locating ? 'Locating…' : 'Use GPS'}
              </button>
            </div>

            {gpsError && (
              <p className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-lg px-3 py-2">
                {gpsError}
              </p>
            )}

            {/* Target Mode Switcher (Origin vs Destination) */}
            <div
              role="group"
              aria-label="Choose whether pasted coordinates or map clicks set Origin or Destination"
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80"
            >
              <button
                type="button"
                onClick={() => setPinMode('destination')}
                className={`h-9 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  pinMode === 'destination'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Set Destination
              </button>
              <button
                type="button"
                onClick={() => setPinMode('origin')}
                className={`h-9 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  pinMode === 'origin'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Set Origin
              </button>
            </div>

            {/* Coordinate & Google Maps Link Paster */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                applyPasteString(pasteInput, pasteLabel);
              }}
              className="space-y-3"
            >
              <div>
                <label
                  htmlFor="coord-paste-input"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Paste Google Maps coordinate or URL
                </label>
                <div className="flex gap-2">
                  <input
                    id="coord-paste-input"
                    type="text"
                    value={pasteInput}
                    onChange={(e) => {
                      setPasteInput(e.target.value);
                      if (pasteFeedback) setPasteFeedback(null);
                    }}
                    placeholder="12.9716, 77.5946 or Maps URL"
                    className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white placeholder:text-slate-400 placeholder:font-sans focus:border-blue-500 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={handleClipboardPaste}
                    title="Paste from clipboard"
                    aria-label="Paste from clipboard"
                    className="w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <ClipboardPaste className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={pasteLabel}
                  onChange={(e) => setPasteLabel(e.target.value)}
                  placeholder="Optional label (e.g. Fuel stop)"
                  className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-blue-500 transition-colors"
                />
                <button
                  type="submit"
                  className="px-4 h-10 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Apply Pin
                </button>
              </div>

              {pasteFeedback && (
                <p
                  className={`text-xs rounded-lg px-3 py-2 border ${
                    pasteFeedback.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {pasteFeedback.text}
                </p>
              )}
            </form>

            {apiKeyPresent && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80">
                <PlaceSearchInput
                  onSelectPlace={(coords, label) => {
                    if (pinMode === 'origin') {
                      onSetOrigin(coords);
                    } else {
                      onSetDestination(coords, label);
                    }
                    panTo(coords);
                    setPasteFeedback({
                      type: 'success',
                      text: `${pinMode === 'origin' ? 'Origin' : 'Destination'} set: ${label}`,
                    });
                  }}
                />
              </div>
            )}

            {/* Active Origin / Destination Readout */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Origin</span>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-mono-num text-slate-900 dark:text-slate-100 truncate">
                    {origin ? formatCoords(origin, 4) : 'Not set (tap Use GPS)'}
                  </span>
                  {origin && (
                    <button
                      type="button"
                      onClick={() => onSetOrigin(null)}
                      aria-label="Clear origin"
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-0.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Destination</span>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-mono-num text-slate-900 dark:text-slate-100 truncate">
                    {destination ? formatCoords(destination, 4) : 'Not set'}
                  </span>
                  {destination && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCopyCoords(destination, 'dest')}
                        aria-label="Copy destination coordinates"
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-0.5 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSavePin({
                            label: destinationLabel || `Pin ${formatCoords(destination, 4)}`,
                            coords: destination,
                            source: 'paste',
                          })
                        }
                        aria-label="Save destination pin"
                        className="text-slate-400 hover:text-blue-500 p-0.5 cursor-pointer"
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetDestination(null, '')}
                        aria-label="Clear destination"
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-0.5 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
              {copiedId === 'dest' && (
                <p className="text-right text-[11px] text-emerald-600 dark:text-emerald-400">
                  Copied coordinates
                </p>
              )}
            </div>

            {/* Route Summary & Running Mileage Projection */}
            {(routeLoading || routeError || routeSummary) && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
                {routeLoading && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Calculating route via Google Maps…
                  </p>
                )}
                {routeError && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">{routeError}</p>
                )}
                {routeSummary && !routeLoading && (
                  <>
                    <div className="grid grid-cols-3 gap-3 text-left">
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Distance</div>
                        <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-white mt-0.5">
                          {formatDistance(routeDistanceKm, units, 1)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Est. Time</div>
                        <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-white mt-0.5">
                          {formatShortDuration(routeSummary.durationMillis)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Est. Fuel</div>
                        <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-white mt-0.5">
                          {formatFuelVolume(estFuelLiters, units)}
                        </div>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                      Projected odometer: {formatDistance(odometerKm + routeDistanceKm, units, 1)}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Ride & External Google Maps Actions */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-col gap-2">
              {activeRide.status === 'idle' ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onStartGpsRide}
                    className="inline-flex items-center justify-center gap-1.5 h-11 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                    Start GPS Ride
                  </button>
                  <button
                    type="button"
                    onClick={onStartDemoRide}
                    disabled={!routeSummary || routeSummary.path.length < 2}
                    title={
                      routeSummary && routeSummary.path.length >= 2
                        ? 'Preview live running mileage along this route'
                        : 'Set both Origin and Destination first to simulate'
                    }
                    className="inline-flex items-center justify-center gap-1.5 h-11 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    Demo Ride
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onStopRide}
                  className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold transition-opacity hover:opacity-90 cursor-pointer"
                >
                  Save Active Ride
                </button>
              )}

              {destination && (
                <a
                  href={buildGoogleMapsDirUrl(destination, origin)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap"
                >
                  Open in Google Maps
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          {/* Saved Coordinates quick list */}
          {savedPins.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121822] p-4">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-white mb-2.5">
                Saved Coordinates
              </h2>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-48 overflow-y-auto">
                {savedPins.slice(0, 6).map((pin) => (
                  <li key={pin.id} className="py-2 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSetDestination(pin.coords, pin.label);
                        panTo(pin.coords);
                      }}
                      className="min-w-0 text-left hover:text-blue-500 transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-medium text-slate-900 dark:text-white truncate">
                        {pin.label}
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                        {formatCoords(pin.coords, 4)}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePin(pin.id)}
                      aria-label={`Delete ${pin.label}`}
                      className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Map Canvas */}
        <section className="lg:col-span-8 min-h-[460px] lg:min-h-[640px] relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900">
          {!apiKeyPresent ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center">
              <RouteIcon className="w-8 h-8 text-slate-400 mb-3" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Google Maps API key required
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mt-1">
                Configure VITE_GOOGLE_MAPS_API_KEY in your environment to render the live interactive map and calculate routes. Coordinate parsing and mileage tracking remain available.
              </p>
            </div>
          ) : (
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={origin ?? destination ?? {lat: 20, lng: 0}}
              defaultZoom={origin || destination ? 13 : 2}
              colorScheme={theme === 'dark' ? 'DARK' : 'LIGHT'}
              gestureHandling="greedy"
              streetViewControl={false}
              mapTypeControl={true}
              fullscreenControl={false}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              onClick={handleMapClick}
              style={{width: '100%', height: '100%', minHeight: '460px'}}
            >
              <CameraController focusPoint={focusPoint} focusTrigger={focusTrigger} />
              <RouteLayer
                origin={origin}
                destination={destination}
                trackPoints={activeRide.trackPoints}
                onRouteComputed={onRouteComputed}
                onRouteError={setRouteError}
                onRouteLoading={setRouteLoading}
              />

              {origin && (
                <AdvancedMarker position={origin} title="Origin">
                  <div className="w-4 h-4 rounded-full bg-emerald-500 border-2 border-white shadow-md" />
                </AdvancedMarker>
              )}

              {destination && (
                <AdvancedMarker position={destination} title={destinationLabel || 'Destination'}>
                  <Pin
                    background="#2563EB"
                    borderColor="#1E3A8A"
                    glyphColor="#FFFFFF"
                    scale={1.1}
                  />
                </AdvancedMarker>
              )}

              {activeRide.currentPosition && activeRide.status !== 'idle' && (
                <AdvancedMarker position={activeRide.currentPosition} title="Bike position">
                  <div
                    className="w-5 h-5 rounded-full bg-blue-500 border-[3px] border-white shadow-lg flex items-center justify-center"
                    style={{
                      transform: `rotate(${activeRide.heading}deg)`,
                    }}
                  >
                    <div className="w-0 h-0 border-l-[3px] border-r-[3px] border-b-[5px] border-l-transparent border-r-transparent border-b-white -mt-0.5" />
                  </div>
                </AdvancedMarker>
              )}
            </GoogleMap>
          )}

          {/* Live HUD overlay inside map strictly during active ride */}
          {activeRide.status !== 'idle' && (
            <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:min-w-[300px] rounded-2xl bg-white/95 dark:bg-[#0D131D]/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 px-4 py-3 shadow-lg">
              <div className="grid grid-cols-3 gap-4 font-mono-num">
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">
                    Speed
                  </div>
                  <div className="text-lg font-semibold text-slate-900 dark:text-white">
                    {formatSpeed(activeRide.currentSpeedKmh, units)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">
                    Running Dist.
                  </div>
                  <div className="text-lg font-semibold text-blue-600 dark:text-blue-400">
                    {formatDistance(activeRide.distanceKm, units, 2)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">
                    Odometer
                  </div>
                  <div className="text-lg font-semibold text-slate-900 dark:text-white">
                    {formatDistance(
                      activeRide.mode === 'demo'
                        ? odometerKm
                        : odometerKm + activeRide.distanceKm,
                      units,
                      1
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
