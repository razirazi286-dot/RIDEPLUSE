import {LatLng, ParsedCoordResult, Units} from '../types/ride';

const KM_TO_MI = 0.621371;
const L_TO_GAL = 0.264172;
const KMPL_TO_MPG_US = 2.352145;

export function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function dmsToDecimal(
  deg: number,
  min: number,
  sec: number,
  hemi: string
): number {
  const abs = Math.abs(deg) + min / 60 + sec / 3600;
  const upper = hemi.toUpperCase();
  return upper === 'S' || upper === 'W' ? -abs : abs;
}

/**
 * Parses pasted Google Maps links, decimal coordinates, geo URIs, or DMS strings
 * strictly on the client without external API calls.
 */
export function parseCoordinateInput(raw: string): ParsedCoordResult | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Try URL decoding in case of encoded Google Maps links
  let text = trimmed;
  try {
    text = decodeURIComponent(trimmed);
  } catch {
    text = trimmed;
  }

  // 1. geo: URI -> geo:13.0827,80.2707
  const geoMatch = text.match(/geo:\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/i);
  if (geoMatch) {
    const lat = Number(geoMatch[1]);
    const lng = Number(geoMatch[2]);
    if (isValidLatLng(lat, lng)) {
      return {coords: {lat, lng}, format: 'Geo URI'};
    }
  }

  // 2. Google Maps URLs (prioritize exact place pin !3d...!4d... over viewport @...)
  const looksLikeUrl = /google\.[^/\s]+\/maps|maps\.google\.|maps\.app\.goo\.gl|goo\.gl\/maps|[?&](q|ll|destination|origin|center)=/i.test(
    text
  );

  if (looksLikeUrl) {
    // Pattern: !3d13.0827!4d80.2707 (exact place coordinate in Maps URL)
    const bangMatch = text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
    if (bangMatch) {
      const lat = Number(bangMatch[1]);
      const lng = Number(bangMatch[2]);
      if (isValidLatLng(lat, lng)) {
        const placeNameMatch = text.match(/\/maps\/place\/([^/@]+)/i);
        const label = placeNameMatch
          ? placeNameMatch[1].replace(/\+/g, ' ').trim()
          : undefined;
        return {coords: {lat, lng}, format: 'Google Maps URL', label};
      }
    }

    // Pattern: query parameters q=, ll=, destination=, center=, query=
    const paramMatch = text.match(
      /[?&](?:q|ll|destination|center|query)=(?:loc:)?\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/i
    );
    if (paramMatch) {
      const lat = Number(paramMatch[1]);
      const lng = Number(paramMatch[2]);
      if (isValidLatLng(lat, lng)) {
        return {coords: {lat, lng}, format: 'Google Maps URL'};
      }
    }

    // Pattern: @13.0827,80.2707,15z
    const atMatch = text.match(/@\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    if (atMatch) {
      const lat = Number(atMatch[1]);
      const lng = Number(atMatch[2]);
      if (isValidLatLng(lat, lng)) {
        return {coords: {lat, lng}, format: 'Google Maps URL'};
      }
    }

    // Pattern: /dir/.../13.0827,80.2707
    const dirMatches = [
      ...text.matchAll(/\/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/g),
    ];
    if (dirMatches.length > 0) {
      const last = dirMatches[dirMatches.length - 1];
      const lat = Number(last[1]);
      const lng = Number(last[2]);
      if (isValidLatLng(lat, lng)) {
        return {coords: {lat, lng}, format: 'Google Maps URL'};
      }
    }

    // Short link notice handled cleanly by returning null
    return null;
  }

  // 3. DMS format -> 13°04'57.7"N 80°16'14.5"E
  const dmsRegex =
    /(\d{1,3})\s*[°d]\s*(\d{1,2})\s*['′m]\s*(\d{1,2}(?:\.\d+)?)\s*["″s]?\s*([NSEW])/gi;
  const dmsMatches = [...text.matchAll(dmsRegex)];
  if (dmsMatches.length === 2) {
    const first = dmsMatches[0];
    const second = dmsMatches[1];
    const v1 = dmsToDecimal(Number(first[1]), Number(first[2]), Number(first[3]), first[4]);
    const v2 = dmsToDecimal(Number(second[1]), Number(second[2]), Number(second[3]), second[4]);
    const h1 = first[4].toUpperCase();
    const h2 = second[4].toUpperCase();

    let lat = v1;
    let lng = v2;
    if ((h1 === 'E' || h1 === 'W') && (h2 === 'N' || h2 === 'S')) {
      lat = v2;
      lng = v1;
    }
    if (isValidLatLng(lat, lng)) {
      return {coords: {lat, lng}, format: 'DMS'};
    }
  }

  // 4. Decimal degrees with hemisphere letters -> 13.0827 N, 80.2707 E
  const hemiDecimal = text.match(
    /^\s*(\d{1,3}(?:\.\d+)?)\s*°?\s*([NS])[\s,;]+(\d{1,3}(?:\.\d+)?)\s*°?\s*([EW])\s*$/i
  );
  if (hemiDecimal) {
    const lat =
      hemiDecimal[2].toUpperCase() === 'S'
        ? -Number(hemiDecimal[1])
        : Number(hemiDecimal[1]);
    const lng =
      hemiDecimal[4].toUpperCase() === 'W'
        ? -Number(hemiDecimal[3])
        : Number(hemiDecimal[3]);
    if (isValidLatLng(lat, lng)) {
      return {coords: {lat, lng}, format: 'Decimal Degrees'};
    }
  }

  // 5. Standard decimal degrees -> "13.0827, 80.2707" or "13.0827 80.2707"
  const plainDecimal = text.match(
    /^\s*\(?\s*(-?\d{1,3}(?:\.\d+)?)\s*°?\s*[\s,;]+\s*(-?\d{1,3}(?:\.\d+)?)\s*°?\s*\)?\s*$/
  );
  if (plainDecimal) {
    const lat = Number(plainDecimal[1]);
    const lng = Number(plainDecimal[2]);
    if (isValidLatLng(lat, lng)) {
      return {coords: {lat, lng}, format: 'Decimal Degrees'};
    }
  }

  return null;
}

export function isShortGoogleMapsUrl(raw: string): boolean {
  return /maps\.app\.goo\.gl|goo\.gl\/maps/i.test(raw.trim());
}

export function formatCoords(coords: LatLng, precision = 5): string {
  return `${coords.lat.toFixed(precision)}, ${coords.lng.toFixed(precision)}`;
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function computeBearingDeg(a: LatLng, b: LatLng): number {
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function buildGoogleMapsDirUrl(
  destination: LatLng,
  origin?: LatLng | null
): string {
  const base = 'https://www.google.com/maps/dir/?api=1';
  const destParam = `&destination=${destination.lat.toFixed(6)},${destination.lng.toFixed(6)}`;
  const originParam = origin
    ? `&origin=${origin.lat.toFixed(6)},${origin.lng.toFixed(6)}`
    : '';
  return `${base}${originParam}${destParam}&travelmode=driving`;
}

export function formatDistance(km: number, units: Units, decimals = 1): string {
  if (units === 'imperial') {
    return `${(km * KM_TO_MI).toFixed(decimals)} mi`;
  }
  return `${km.toFixed(decimals)} km`;
}

export function convertDistanceValue(km: number, units: Units): number {
  return units === 'imperial' ? km * KM_TO_MI : km;
}

export function distanceUnitLabel(units: Units): string {
  return units === 'imperial' ? 'mi' : 'km';
}

export function formatSpeed(kmh: number, units: Units): string {
  if (units === 'imperial') {
    return `${Math.round(kmh * KM_TO_MI)} mph`;
  }
  return `${Math.round(kmh)} km/h`;
}

export function speedValue(kmh: number, units: Units): number {
  return units === 'imperial' ? Math.round(kmh * KM_TO_MI) : Math.round(kmh);
}

export function speedUnitLabel(units: Units): string {
  return units === 'imperial' ? 'mph' : 'km/h';
}

export function formatEconomy(kmPerL: number, units: Units): string {
  if (units === 'imperial') {
    return `${(kmPerL * KMPL_TO_MPG_US).toFixed(1)} mpg`;
  }
  return `${kmPerL.toFixed(1)} km/L`;
}

export function economyValue(kmPerL: number, units: Units): number {
  return units === 'imperial' ? kmPerL * KMPL_TO_MPG_US : kmPerL;
}

export function economyUnitLabel(units: Units): string {
  return units === 'imperial' ? 'mpg' : 'km/L';
}

export function formatFuelVolume(liters: number, units: Units): string {
  if (units === 'imperial') {
    return `${(liters * L_TO_GAL).toFixed(2)} gal`;
  }
  return `${liters.toFixed(2)} L`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatShortDuration(millis: number): string {
  const mins = Math.max(1, Math.round(millis / 60000));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  return `${mins} min`;
}

export function downloadCsv(filename: string, rows: string[][]): void {
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          const escaped = String(cell ?? '').replace(/"/g, '""');
          return /[",\n]/.test(escaped) ? `"${escaped}"` : escaped;
        })
        .join(',')
    )
    .join('\n');
  const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
