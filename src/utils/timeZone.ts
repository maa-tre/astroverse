/**
 * IANA time-zone formatting and compass utilities.
 * Uses native Intl.DateTimeFormat so DST transitions are handled automatically.
 */

export function isValidIanaTimeZone(tz?: string): tz is string {
  if (!tz) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function resolveTimeZone(tz?: string, lonDeg?: number): string {
  if (isValidIanaTimeZone(tz)) return tz;
  // Approximate Etc/GMT fallback from longitude when offline / unknown
  if (typeof lonDeg === 'number' && Number.isFinite(lonDeg)) {
    const rounded = Math.max(-12, Math.min(14, Math.round(lonDeg / 15)));
    if (rounded === 0) return 'UTC';
    // Note: IANA Etc/GMT sign convention is inverted!
    const etcSign = rounded > 0 ? '-' : '+';
    const clamped = Math.min(12, Math.abs(rounded));
    return `Etc/GMT${etcSign}${clamped}`;
  }
  return 'UTC';
}

export function getUtcOffsetMinutes(date: Date, ianaTimeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: ianaTimeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date);

    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    let hour = get('hour');
    if (hour === 24) hour = 0;
    const asUtc = Date.UTC(
      get('year'),
      get('month') - 1,
      get('day'),
      hour,
      get('minute'),
      get('second')
    );
    return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
  } catch {
    return 0;
  }
}

export function getUtcOffsetHours(date: Date, ianaTimeZone?: string, fallbackHours = 0): number {
  if (!isValidIanaTimeZone(ianaTimeZone)) return fallbackHours;
  return getUtcOffsetMinutes(date, ianaTimeZone) / 60;
}

export function formatUtcOffsetString(date: Date, ianaTimeZone: string): string {
  const mins = getUtcOffsetMinutes(date, ianaTimeZone);
  const sign = mins >= 0 ? '+' : '−';
  const abs = Math.abs(mins);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `UTC ${sign}${hh}:${mm}`;
}

export function formatLocalDateLong(date: Date, ianaTimeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: ianaTimeZone,
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
    .format(date)
    .toUpperCase();
}

export function formatLocalTime12(date: Date, ianaTimeZone: string, withSeconds = true): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: ianaTimeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: withSeconds ? '2-digit' : undefined,
    hour12: true,
  }).format(date);
}

export function formatLocalTime24(date: Date | null, ianaTimeZone: string): string {
  if (!date || Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: ianaTimeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatLocalDateInput(date: Date, ianaTimeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ianaTimeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '01';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function formatLocalTimeInput(date: Date, ianaTimeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: ianaTimeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  let h = parts.find((p) => p.type === 'hour')?.value ?? '00';
  if (h === '24') h = '00';
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${h}:${m}`;
}

/**
 * Converts a local calendar date ("YYYY-MM-DD") and time ("HH:MM") in an IANA time zone
 * into the exact UTC Date instant (handles DST correctly via iterative offset check).
 */
export function localDateTimeToUtc(
  dateStr: string,
  timeStr: string,
  ianaTimeZone: string
): Date | null {
  const dMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const tMatch = /^(\d{2}):(\d{2})$/.exec(timeStr);
  if (!dMatch || !tMatch) return null;
  const approxUtc = Date.UTC(
    Number(dMatch[1]),
    Number(dMatch[2]) - 1,
    Number(dMatch[3]),
    Number(tMatch[1]),
    Number(tMatch[2]),
    0
  );
  const off1 = getUtcOffsetMinutes(new Date(approxUtc), ianaTimeZone);
  const firstGuess = approxUtc - off1 * 60_000;
  const off2 = getUtcOffsetMinutes(new Date(firstGuess), ianaTimeZone);
  return new Date(approxUtc - off2 * 60_000);
}

/**
 * Returns the UTC timestamp for local midnight (00:00) of the date containing `date`.
 */
export function getLocalDayStartUtc(date: Date, ianaTimeZone: string): Date {
  const dStr = formatLocalDateInput(date, ianaTimeZone);
  return localDateTimeToUtc(dStr, '00:00', ianaTimeZone) ?? new Date(date);
}

export function formatLocalTimeHMS(date: Date | null, ianaTimeZone: string): string {
  if (!date || Number.isNaN(date.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: ianaTimeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  let h = parts.find((p) => p.type === 'hour')?.value ?? '00';
  if (h === '24') h = '00';
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const s = parts.find((p) => p.type === 'second')?.value ?? '00';
  return `${h}:${m}:${s}`;
}

export function getTimeZoneShortName(date: Date, ianaTimeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: ianaTimeZone,
      timeZoneName: 'short',
    }).formatToParts(date);
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? ianaTimeZone;
  } catch {
    return ianaTimeZone;
  }
}

export function formatLocalDateShort(date: Date, ianaTimeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: ianaTimeZone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/**
 * Returns exact UTC [start, end) instants of the local calendar date containing `date`,
 * properly accounting for 23h/25h DST transitions (including midnight spring-forward jumps).
 */
export function getLocalDayBoundsUtc(
  date: Date,
  ianaTimeZone: string
): { localDateStr: string; dayStartUTC: Date; dayEndUTC: Date; totalDayMs: number } {
  const resolveStartOfCalendarDate = (dStr: string): Date => {
    const midnight = localDateTimeToUtc(dStr, '00:00', ianaTimeZone);
    if (midnight && formatLocalDateInput(midnight, ianaTimeZone) === dStr) {
      return midnight;
    }
    // Midnight did not exist due to a 00:00 -> 01:00 spring-forward jump
    const oneAm = localDateTimeToUtc(dStr, '01:00', ianaTimeZone);
    if (oneAm && formatLocalDateInput(oneAm, ianaTimeZone) === dStr) {
      return oneAm;
    }
    return midnight ?? new Date(date);
  };

  const localDateStr = formatLocalDateInput(date, ianaTimeZone);
  const [y, m, d] = localDateStr.split('-').map(Number);
  const nextCal = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + 1, 12, 0, 0));
  const nextDateStr = `${nextCal.getUTCFullYear()}-${String(nextCal.getUTCMonth() + 1).padStart(2, '0')}-${String(nextCal.getUTCDate()).padStart(2, '0')}`;

  const dayStartUTC = resolveStartOfCalendarDate(localDateStr);
  const dayEndUTC = resolveStartOfCalendarDate(nextDateStr);
  const totalDayMs = Math.max(3600_000, dayEndUTC.getTime() - dayStartUTC.getTime());

  return { localDateStr, dayStartUTC, dayEndUTC, totalDayMs };
}

export function formatDurationHMS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export function formatDurationVerbose(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  const hUnit = h === 1 ? 'Hour' : 'Hours';
  const mUnit = m === 1 ? 'Minute' : 'Minutes';
  const sUnit = s === 1 ? 'Second' : 'Seconds';
  return `${h} ${hUnit} · ${String(m).padStart(2, '0')} ${mUnit} · ${String(s).padStart(2, '0')} ${sUnit}`;
}

export function getCompassDirection(azimuthDeg: number): string {
  const dirs = [
    'North',
    'North-East',
    'East',
    'South-East',
    'South',
    'South-West',
    'West',
    'North-West',
  ];
  const norm = ((azimuthDeg % 360) + 360) % 360;
  return dirs[Math.round(norm / 45) % 8];
}

export function formatCoordLat(latDeg: number): string {
  return `${Math.abs(latDeg).toFixed(4)}° ${latDeg >= 0 ? 'N' : 'S'}`;
}

export function formatCoordLon(lonDeg: number): string {
  return `${Math.abs(lonDeg).toFixed(4)}° ${lonDeg >= 0 ? 'E' : 'W'}`;
}
