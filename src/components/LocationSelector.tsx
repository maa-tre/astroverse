import { useEffect, useRef, useState } from 'react';
import { Compass, Loader2, LocateFixed, MapPin, Search, Check } from 'lucide-react';
import type { ObserverLocation } from '../app/types';
import {
  geocodingResultToLocation,
  resolveTimezoneAndElevation,
  searchLocations,
  type GeocodingResult,
} from '../utils/geocoding';
import {
  formatCoordLat,
  formatCoordLon,
  formatUtcOffsetString,
  getUtcOffsetHours,
  resolveTimeZone,
} from '../utils/timeZone';

interface LocationSelectorProps {
  initialPending?: ObserverLocation | null;
  onConfirm: (loc: ObserverLocation) => void;
  onCancel?: () => void;
}

type InputMode = 'search' | 'coords' | 'gps';

export function LocationSelector({
  initialPending = null,
  onConfirm,
  onCancel,
}: LocationSelectorProps) {
  const [mode, setMode] = useState<InputMode>('search');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodingResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [pending, setPending] = useState<ObserverLocation | null>(initialPending);

  // Manual coordinates state
  const [latInput, setLatInput] = useState('27.7172');
  const [lonInput, setLonInput] = useState('85.3240');
  const [elevInput, setElevInput] = useState('1400');
  const [nameInput, setNameInput] = useState('');
  const [resolvingCoords, setResolvingCoords] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  // Debounced live worldwide geocoding via Open-Meteo
  useEffect(() => {
    if (mode !== 'search') return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearchError(null);
      setSearching(false);
      return;
    }

    const timer = window.setTimeout(() => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setSearching(true);
      setSearchError(null);

      searchLocations(trimmed, ctrl.signal)
        .then((list) => {
          setResults(list);
          setSearching(false);
          if (list.length === 0) {
            setSearchError('No matching locations found. Try a broader name or enter coordinates.');
          }
        })
        .catch((err: unknown) => {
          if ((err as { name?: string })?.name === 'AbortError') return;
          setSearching(false);
          setResults([]);
          setSearchError('Location search unavailable right now. Use Enter Coordinates or GPS instead.');
        });
    }, 300);

    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [query, mode]);

  const handleApplyCoords = async () => {
    const lat = Number(latInput);
    const lon = Number(lonInput);
    const elev = Number(elevInput || 0);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      setSearchError('Latitude must be between −90° and +90°.');
      return;
    }
    if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
      setSearchError('Longitude must be between −180° and +180°.');
      return;
    }
    setSearchError(null);
    setResolvingCoords(true);
    const meta = await resolveTimezoneAndElevation(lat, lon, Number.isFinite(elev) ? elev : undefined);
    setResolvingCoords(false);
    const now = new Date();
    setPending({
      name: nameInput.trim() || `Coordinates (${lat.toFixed(2)}°, ${lon.toFixed(2)}°)`,
      country: lat >= 0 ? 'Northern Hemisphere' : 'Southern Hemisphere',
      latDeg: lat,
      lonDeg: lon,
      elevationM: meta.elevationM,
      ianaTimeZone: meta.ianaTimeZone,
      timeZoneOffsetHours: getUtcOffsetHours(now, meta.ianaTimeZone, Math.round(lon / 15)),
    });
  };

  const handleUseMyLocation = () => {
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError('Browser geolocation is not supported on this device.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const elev = typeof pos.coords.altitude === 'number' && Number.isFinite(pos.coords.altitude)
          ? Math.round(pos.coords.altitude)
          : undefined;
        const meta = await resolveTimezoneAndElevation(lat, lon, elev);
        const browserTz = resolveTimeZone(
          meta.ianaTimeZone || Intl.DateTimeFormat().resolvedOptions().timeZone,
          lon
        );
        setGpsLoading(false);
        setPending({
          name: 'Current Location',
          country: lat >= 0 ? 'Northern Hemisphere' : 'Southern Hemisphere',
          latDeg: lat,
          lonDeg: lon,
          elevationM: meta.elevationM,
          ianaTimeZone: browserTz,
          timeZoneOffsetHours: getUtcOffsetHours(new Date(), browserTz, Math.round(lon / 15)),
        });
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError('Location permission was denied. Search by name or enter coordinates manually.');
        } else {
          setGpsError('Could not determine your location. Search by name or enter coordinates.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="w-full max-w-xl mx-auto">
      <div className="text-center mb-4">
        <h1 className="font-display text-[18px] sm:text-[21px] font-semibold tracking-tight text-slate-50 [text-wrap:balance] leading-tight">
          Where are you observing the sky from?
        </h1>
        <p className="mt-1 text-[11.5px] text-slate-400">
          Search any location on Earth to compute local time, solstice countdown, and sky geometry.
        </p>
      </div>

      {/* Mode tabs */}
      <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-lg bg-[#080d16] border border-slate-800/90 mb-3">
        <button
          type="button"
          onClick={() => { setMode('search'); setSearchError(null); }}
          className={`h-8 px-2 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
            mode === 'search'
              ? 'bg-sky-500/15 text-sky-200'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Search className="w-3 h-3 shrink-0" />
          <span className="truncate">Search</span>
        </button>
        <button
          type="button"
          onClick={() => { setMode('coords'); setSearchError(null); }}
          className={`h-8 px-2 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
            mode === 'coords'
              ? 'bg-sky-500/15 text-sky-200'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Compass className="w-3 h-3 shrink-0" />
          <span className="truncate">Coordinates</span>
        </button>
        <button
          type="button"
          onClick={() => { setMode('gps'); setGpsError(null); }}
          className={`h-8 px-2 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
            mode === 'gps'
              ? 'bg-sky-500/15 text-sky-200'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <LocateFixed className="w-3 h-3 shrink-0" />
          <span className="truncate">GPS</span>
        </button>
      </div>

      {/* Confirmation card when a location is staged */}
      {pending ? (
        <div className="bg-[#080d16] border border-slate-700/80 rounded-lg p-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-sky-300 text-[10.5px] font-medium mb-0.5">
                <MapPin className="w-3 h-3 shrink-0" />
                <span>Selected observation site</span>
              </div>
              <h2 className="font-display text-[16px] sm:text-[18px] font-semibold text-slate-50 truncate leading-tight">
                {pending.name}
              </h2>
              <p className="text-[11.5px] text-slate-400 mt-0.5 truncate">
                {[pending.admin1, pending.country].filter(Boolean).join(', ')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3 pt-3 border-t border-slate-800/80 text-[11px]">
            <div>
              <div className="text-slate-400 text-[9.5px] uppercase tracking-wider">Latitude</div>
              <div className="font-mono-tabular text-slate-100 mt-0.5">{formatCoordLat(pending.latDeg)}</div>
            </div>
            <div>
              <div className="text-slate-400 text-[9.5px] uppercase tracking-wider">Longitude</div>
              <div className="font-mono-tabular text-slate-100 mt-0.5">{formatCoordLon(pending.lonDeg)}</div>
            </div>
            <div>
              <div className="text-slate-400 text-[9.5px] uppercase tracking-wider">Time zone</div>
              <div className="font-mono-tabular text-slate-100 mt-0.5 truncate" title={pending.ianaTimeZone}>
                {formatUtcOffsetString(new Date(), resolveTimeZone(pending.ianaTimeZone, pending.lonDeg))}
              </div>
              <div className="text-[9.5px] text-slate-500 truncate">{pending.ianaTimeZone}</div>
            </div>
            <div>
              <div className="text-slate-400 text-[9.5px] uppercase tracking-wider">Elevation</div>
              <div className="font-mono-tabular text-slate-100 mt-0.5">{Math.round(pending.elevationM)} m</div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 mt-3.5">
            <button
              type="button"
              onClick={() => onConfirm(pending)}
              className="h-9 px-4 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>Set observation location</span>
            </button>
            <button
              type="button"
              onClick={() => setPending(null)}
              className="h-9 px-3 rounded-md border border-slate-700 hover:border-slate-500 text-slate-300 text-[12px] font-medium cursor-pointer transition-colors"
            >
              Choose another
            </button>
          </div>
        </div>
      ) : mode === 'search' ? (
        <div className="space-y-1.5">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any location on Earth..."
              autoFocus
              className="w-full h-9 pl-8.5 pr-8.5 rounded-lg bg-[#080d16] border border-slate-700/80 focus:border-sky-400 text-[12px] text-slate-100 placeholder:text-slate-500"
            />
            {searching && (
              <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-sky-400 animate-spin" />
            )}
          </div>

          {results.length > 0 && (
            <div className="bg-[#080d16] border border-slate-800 rounded-lg divide-y divide-slate-800/80 max-h-[54dvh] overflow-y-auto obs-scroll">
              {results.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setPending(geocodingResultToLocation(r))}
                  className="w-full min-h-[40px] text-left px-2.5 py-1.5 hover:bg-sky-500/10 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium text-slate-100 truncate leading-tight">
                      {r.name}
                      {r.admin1 ? <span className="text-slate-400 font-normal">, {r.admin1}</span> : null}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate leading-tight">{r.country}</div>
                  </div>
                  <div className="font-mono-tabular text-[10px] text-slate-400 sm:text-right shrink-0">
                    {formatCoordLat(r.latitude)} · {formatCoordLon(r.longitude)}
                  </div>
                </button>
              ))}
            </div>
          )}

          {searchError && (
            <p className="text-[11px] text-amber-300/90 text-center pt-1.5">{searchError}</p>
          )}
        </div>
      ) : mode === 'coords' ? (
        <div className="bg-[#09101b] border border-slate-700/70 rounded-lg p-3.5 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="space-y-0.5 text-[10.5px]">
              <span className="text-slate-400">Latitude (−90 to +90)</span>
              <input
                type="number"
                step="0.0001"
                value={latInput}
                onChange={(e) => setLatInput(e.target.value)}
                className="w-full h-8 px-2.5 rounded-md bg-[#05080f] border border-slate-700 focus:border-sky-400 focus:outline-none text-[11.5px] text-slate-100 font-mono-tabular"
              />
            </label>
            <label className="space-y-0.5 text-[10.5px]">
              <span className="text-slate-400">Longitude (−180 to +180)</span>
              <input
                type="number"
                step="0.0001"
                value={lonInput}
                onChange={(e) => setLonInput(e.target.value)}
                className="w-full h-8 px-2.5 rounded-md bg-[#05080f] border border-slate-700 focus:border-sky-400 focus:outline-none text-[11.5px] text-slate-100 font-mono-tabular"
              />
            </label>
            <label className="space-y-0.5 text-[10.5px]">
              <span className="text-slate-400">Elevation (meters)</span>
              <input
                type="number"
                step="1"
                value={elevInput}
                onChange={(e) => setElevInput(e.target.value)}
                className="w-full h-8 px-2.5 rounded-md bg-[#05080f] border border-slate-700 focus:border-sky-400 focus:outline-none text-[11.5px] text-slate-100 font-mono-tabular"
              />
            </label>
          </div>
          <label className="block space-y-0.5 text-[10.5px]">
            <span className="text-slate-400">Custom Site Label (optional)</span>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="e.g., Base Camp, Rooftop, Observatory..."
              className="w-full h-8 px-2.5 rounded-md bg-[#05080f] border border-slate-700 focus:border-sky-400 focus:outline-none text-[11.5px] text-slate-100"
            />
          </label>
          {searchError && <p className="text-[11px] text-amber-300/90">{searchError}</p>}
          <button
            type="button"
            disabled={resolvingCoords}
            onClick={handleApplyCoords}
            className="h-8 flex items-center gap-1.5 px-3 rounded-md bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-display text-[11px] font-semibold cursor-pointer transition-colors"
          >
            {resolvingCoords ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Compass className="w-3.5 h-3.5" />}
            <span>PREVIEW SITE &amp; RESOLVE TIME ZONE</span>
          </button>
        </div>
      ) : (
        <div className="bg-[#09101b] border border-slate-700/70 rounded-lg p-4 text-center space-y-2.5">
          <LocateFixed className="w-6 h-6 text-sky-400 mx-auto" />
          <p className="text-[11px] text-slate-400 max-w-md mx-auto">
            Browser geolocation is requested only when you click the button below. Coordinates stay on your device.
          </p>
          <button
            type="button"
            disabled={gpsLoading}
            onClick={handleUseMyLocation}
            className="h-8 inline-flex items-center gap-1.5 px-3.5 rounded-md bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-display text-[11px] font-semibold cursor-pointer transition-colors"
          >
            {gpsLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LocateFixed className="w-3.5 h-3.5" />}
            <span>USE MY CURRENT LOCATION</span>
          </button>
          {gpsError && <p className="text-[11px] text-amber-300/90">{gpsError}</p>}
        </div>
      )}

      {onCancel && !pending && (
        <div className="text-center mt-3">
          <button
            type="button"
            onClick={onCancel}
            className="text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            Keep current location
          </button>
        </div>
      )}
    </div>
  );
}
