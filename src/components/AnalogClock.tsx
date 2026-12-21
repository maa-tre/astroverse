import { useEffect, useMemo, useRef } from 'react';

interface AnalogClockProps {
  timeZone: string;
  size?: number;
  className?: string;
}

interface DialTick {
  index: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  isHour: boolean;
  isCardinal: boolean;
}

// Precompute 60 minimal ticks once at module scope (zero GC allocations)
const DIAL_TICKS: DialTick[] = Array.from({ length: 60 }, (_, i) => {
  const angleRad = ((i * 6 - 90) * Math.PI) / 180;
  const isHour = i % 5 === 0;
  const isCardinal = i % 15 === 0;
  const rOuter = 45.5;
  const rInner = isCardinal ? 38.2 : isHour ? 40.2 : 43.2;
  return {
    index: i,
    x1: 50 + Math.cos(angleRad) * rInner,
    y1: 50 + Math.sin(angleRad) * rInner,
    x2: 50 + Math.cos(angleRad) * rOuter,
    y2: 50 + Math.sin(angleRad) * rOuter,
    isHour,
    isCardinal,
  };
});

/**
 * Compact astronomical-observatory analog clock with continuously sweeping hands.
 * - Uses Date.now() directly inside requestAnimationFrame (zero drift, zero CSS desync).
 * - Resolves local hour/minute/second via cached Intl.DateTimeFormat in the selected IANA time zone
 *   so DST transitions are always exact.
 * - Updates hand transforms directly via SVG refs (zero React re-renders per frame).
 */
export function AnalogClock({ timeZone, size = 84, className = '' }: AnalogClockProps) {
  const hourHandRef = useRef<SVGGElement | null>(null);
  const minuteHandRef = useRef<SVGGElement | null>(null);
  const secondHandRef = useRef<SVGGElement | null>(null);

  const formatter = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('en-GB', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
    } catch {
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'UTC',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
    }
  }, [timeZone]);

  useEffect(() => {
    let raf = 0;
    let lastWholeSec = -1;
    let localHour = 0;
    let localMinute = 0;
    let localSecond = 0;

    const resolveLocalHMS = (wholeSec: number) => {
      const parts = formatter.formatToParts(new Date(wholeSec * 1000));
      let h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
      if (h === 24) h = 0;
      const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
      const s = Number(parts.find((p) => p.type === 'second')?.value ?? 0);
      localHour = h;
      localMinute = m;
      localSecond = s;
    };

    const renderFrame = () => {
      const nowMs = Date.now();
      const wholeSec = Math.floor(nowMs / 1000);
      const ms = nowMs - wholeSec * 1000;

      // Re-resolve exact IANA local time on every whole-second boundary (also catches DST & NTP jumps)
      if (wholeSec !== lastWholeSec) {
        lastWholeSec = wholeSec;
        resolveLocalHMS(wholeSec);
      }

      const seconds = localSecond + ms / 1000;
      const minutes = localMinute + seconds / 60;
      const hour = (localHour % 12) + minutes / 60;

      const secondAngle = seconds * 6;
      const minuteAngle = minutes * 6;
      const hourAngle = hour * 30;

      hourHandRef.current?.setAttribute('transform', `rotate(${hourAngle.toFixed(3)} 50 50)`);
      minuteHandRef.current?.setAttribute('transform', `rotate(${minuteAngle.toFixed(3)} 50 50)`);
      secondHandRef.current?.setAttribute('transform', `rotate(${secondAngle.toFixed(3)} 50 50)`);

      raf = requestAnimationFrame(renderFrame);
    };

    const handleResume = () => {
      cancelAnimationFrame(raf);
      lastWholeSec = -1;
      renderFrame();
    };

    // Draw initial frame synchronously before next paint
    renderFrame();
    window.addEventListener('focus', handleResume);
    document.addEventListener('visibilitychange', handleResume);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('focus', handleResume);
      document.removeEventListener('visibilitychange', handleResume);
    };
  }, [formatter]);

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role="img"
      aria-label={`Analog local clock for ${timeZone.replace(/_/g, ' ')}`}
      className={`shrink-0 block select-none ${className}`}
    >
      {/* Dial base */}
      <circle cx="50" cy="50" r="48" fill="#050912" stroke="#243247" strokeWidth="1.25" />
      <circle cx="50" cy="50" r="45.8" fill="none" stroke="#162235" strokeWidth="0.6" />

      {/* Minimal 60 ticks (12 hour markers, 4 subtle cardinal accents, 48 fine minute markers) */}
      <g>
        {DIAL_TICKS.map((t) => (
          <line
            key={t.index}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke={t.isCardinal ? '#94a3b8' : t.isHour ? '#64748b' : '#263449'}
            strokeWidth={t.isCardinal ? 1.5 : t.isHour ? 1.05 : 0.65}
            strokeLinecap="round"
          />
        ))}
      </g>

      {/* Smooth Hour Hand */}
      <g ref={hourHandRef}>
        <line
          x1="50"
          y1="54"
          x2="50"
          y2="27"
          stroke="#cbd5e1"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </g>

      {/* Smooth Minute Hand */}
      <g ref={minuteHandRef}>
        <line
          x1="50"
          y1="55.5"
          x2="50"
          y2="16.5"
          stroke="#f1f5f9"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </g>

      {/* Smooth Continuously Sweeping Second Hand */}
      <g ref={secondHandRef}>
        <line
          x1="50"
          y1="61"
          x2="50"
          y2="13.5"
          stroke="#f5b942"
          strokeWidth="0.95"
          strokeLinecap="round"
        />
        <circle cx="50" cy="58.5" r="1.2" fill="#f5b942" />
      </g>

      {/* Central pivot */}
      <circle cx="50" cy="50" r="2.7" fill="#050912" stroke="#f5b942" strokeWidth="1.15" />
      <circle cx="50" cy="50" r="0.9" fill="#f1f5f9" />
    </svg>
  );
}
