import { ChevronDown, RotateCcw } from 'lucide-react';
import type {
  BodyId,
  CameraPreset,
  ExperimentOverrides,
  ObserverLocation,
  ReferenceFrame,
} from '../app/types';
import {
  BODIES,
  EXPERIMENTS,
  MEAN_SOLAR_DAY_HOURS,
  SIDEREAL_DAY_HOURS,
  SOLAR_LUMINOSITY_W,
  SOLAR_MASS_KG,
  SOLAR_RADIUS_KM,
} from '../app/constants';
import { getBodyState, getLunarData } from '../astronomy/EphemerisEngine';
import { computeEarthOrientation } from '../astronomy/EarthOrientation';
import { computeSolarIllumination } from '../astronomy/SolarPosition';
import {
  formatDurationHM,
  formatHMS,
  formatLocalTime,
  formatUTC,
  getTimeScales,
} from '../astronomy/JulianDate';
import { computeObserverSky } from '../astronomy/ObserverMath';

export interface InspectorContentProps {
  date: Date;
  selectedBody: BodyId;
  frame: ReferenceFrame;
  observer: ObserverLocation;
  overrides: ExperimentOverrides;
  onUpdateOverrides: (next: ExperimentOverrides) => void;
  onApplyPreset: (preset: CameraPreset) => void;
}

function MetricRow({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 py-1 border-b border-slate-800/60 text-[11px]">
      <span className="text-slate-400 shrink-0">{label}</span>
      <span className="font-mono-tabular text-slate-100 text-right truncate">
        {value}
        {unit ? <span className="text-[9.5px] text-slate-400 ml-0.5">{unit}</span> : null}
      </span>
    </div>
  );
}

/**
 * Progressive-disclosure body inspector content shared between Desktop CollapsiblePanel
 * and Mobile BottomSheet. Essential metrics show immediately; technical calculations
 * and hypothetical experiments live inside expandable sections.
 */
export function InspectorContent({
  date,
  selectedBody,
  frame,
  observer,
  overrides,
  onUpdateOverrides,
  onApplyPreset,
}: InspectorContentProps) {
  const body = BODIES[selectedBody];
  const state = getBodyState(selectedBody, date, frame, overrides.forceCircularOrbit);
  const ts = getTimeScales(date);
  const orient = computeEarthOrientation(
    date,
    overrides.axialTiltDeg,
    overrides.exaggeratePrecession
  );
  const solar = computeSolarIllumination(date, overrides);
  const lunar = getLunarData(date);
  const sky = computeObserverSky(date, observer, overrides.axialTiltDeg);

  const effectiveTilt =
    overrides.axialTiltDeg !== null ? overrides.axialTiltDeg : orient.trueObliquityDeg;

  const isHypothetical =
    overrides.axialTiltDeg !== null ||
    overrides.rotationRateMultiplier !== 1 ||
    overrides.forceCircularOrbit ||
    overrides.exaggeratePrecession;

  const resetExperiments = () => {
    onUpdateOverrides({
      active: false,
      label: null,
      axialTiltDeg: null,
      rotationRateMultiplier: 1,
      forceCircularOrbit: false,
      exaggeratePrecession: false,
    });
  };

  return (
    <div className="space-y-2.5">
      {/* Hypothetical model warning */}
      {isHypothetical && (
        <div className="p-2 rounded-md bg-amber-500/10 border border-amber-400/40 text-[10.5px] text-amber-200 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-semibold leading-tight">Hypothetical model active</div>
            <div className="text-amber-200/80 text-[10px] mt-0.5 leading-snug">
              {overrides.label || 'Custom override'} — reset to return to true ephemeris.
            </div>
          </div>
          <button
            type="button"
            onClick={resetExperiments}
            title="Reset to actual Earth"
            aria-label="Reset hypothetical model"
            className="p-1 rounded text-amber-200 hover:bg-amber-500/20 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Essential Readings (always visible) */}
      <section>
        <p className="text-[10.5px] text-slate-400 leading-snug mb-1.5">{body.summary}</p>
        {selectedBody === 'sun' ? (
          <>
            <MetricRow label="Earth Distance" value={solar.sunEarthDistanceAU.toFixed(5)} unit="AU" />
            <MetricRow label="Declination" value={`${solar.solarDeclinationDeg >= 0 ? '+' : ''}${solar.solarDeclinationDeg.toFixed(2)}`} unit="°" />
            <MetricRow label="Angular Diameter" value={solar.angularDiameterArcmin.toFixed(2)} unit="arcmin" />
            <MetricRow label="Light Travel Time" value={solar.lightTravelTimeMinutes.toFixed(2)} unit="min" />
          </>
        ) : selectedBody === 'moon' ? (
          <>
            <MetricRow label="Phase" value={lunar.phaseName} />
            <MetricRow label="Illumination" value={(lunar.illuminationFraction * 100).toFixed(1)} unit="%" />
            <MetricRow label="Earth Distance" value={Math.round(lunar.distanceKm).toLocaleString()} unit="km" />
            <MetricRow label="Elongation" value={lunar.elongationDeg.toFixed(1)} unit="°" />
          </>
        ) : (
          <>
            <MetricRow label="Distance" value={state.distanceAU.toFixed(4)} unit="AU" />
            <MetricRow label="Orbital Speed" value={state.speedKmS.toFixed(2)} unit="km/s" />
            <MetricRow
              label="Axial Tilt"
              value={(selectedBody === 'earth' ? effectiveTilt : body.axialTiltDeg).toFixed(2)}
              unit="°"
            />
            {selectedBody === 'earth' && (
              <>
                <MetricRow
                  label="Subsolar Point"
                  value={`${Math.abs(solar.subsolarLatDeg).toFixed(1)}°${solar.subsolarLatDeg >= 0 ? 'N' : 'S'}, ${Math.abs(solar.subsolarLonDeg).toFixed(1)}°${solar.subsolarLonDeg >= 0 ? 'E' : 'W'}`}
                />
                <MetricRow label="Season (North)" value={solar.activeSeasonNorthern} />
              </>
            )}
          </>
        )}
      </section>

      {/* Expandable: Orbital & Physical Details */}
      <details className="obs-details pt-1.5 border-t border-slate-800/80">
        <summary className="py-1 flex items-center justify-between text-[11px] font-medium text-slate-300 hover:text-slate-100">
          <span>Physical &amp; orbital details</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        </summary>
        <div className="pt-1">
          <MetricRow label="Mean Radius" value={body.radiusKm.toLocaleString()} unit="km" />
          <MetricRow label="Mass" value={body.massKg.toExponential(3)} unit="kg" />
          {selectedBody === 'sun' ? (
            <>
              <MetricRow label="Solar Radius" value={SOLAR_RADIUS_KM.toLocaleString()} unit="km" />
              <MetricRow label="Solar Mass" value={SOLAR_MASS_KG.toExponential(3)} unit="kg" />
              <MetricRow label="Luminosity" value={SOLAR_LUMINOSITY_W.toExponential(3)} unit="W" />
            </>
          ) : selectedBody === 'moon' ? (
            <>
              <MetricRow label="Lunar Age" value={lunar.ageDays.toFixed(2)} unit="days" />
              <MetricRow label="Orbit Inclination" value={lunar.inclinationDeg.toFixed(3)} unit="°" />
            </>
          ) : (
            <>
              <MetricRow label="Distance (km)" value={(state.distanceKm / 1e6).toFixed(2)} unit="M km" />
              <MetricRow
                label="Eccentricity"
                value={(selectedBody === 'earth' && overrides.forceCircularOrbit ? 0 : body.orbit.eccentricity).toFixed(5)}
              />
              <MetricRow label="Inclination" value={body.orbit.inclinationDeg.toFixed(3)} unit="°" />
              <MetricRow label="True Anomaly" value={state.trueAnomalyDeg.toFixed(2)} unit="°" />
              <MetricRow label="Orbital Period" value={body.orbit.orbitalPeriodDays.toFixed(2)} unit="d" />
              <MetricRow
                label="Sidereal Spin"
                value={Math.abs(body.siderealRotationPeriodHours).toFixed(2)}
                unit={body.rotationPeriodHours < 0 ? 'h (retro)' : 'h'}
              />
            </>
          )}
        </div>
      </details>

      {/* Earth-Specific Expandable Sections */}
      {selectedBody === 'earth' && (
        <>
          <details className="obs-details pt-1.5 border-t border-slate-800/80">
            <summary className="py-1 flex items-center justify-between text-[11px] font-medium text-amber-200 hover:text-amber-100">
              <span>Solar illumination &amp; orientation</span>
              <ChevronDown className="w-3.5 h-3.5 text-amber-300/80" />
            </summary>
            <div className="pt-1 space-y-1.5">
              <div>
                <MetricRow
                  label="Solar Declination"
                  value={`${solar.solarDeclinationDeg >= 0 ? '+' : ''}${solar.solarDeclinationDeg.toFixed(3)}`}
                  unit="°"
                />
                <MetricRow label="TOA Irradiance" value={solar.irradianceWM2.toFixed(1)} unit="W/m²" />
                <MetricRow label="Illuminated Globe" value={(solar.illuminatedFraction * 100).toFixed(2)} unit="%" />
                <MetricRow label="Earth Rotation Angle" value={orient.eraDeg.toFixed(2)} unit="°" />
                <MetricRow label="GMST" value={formatHMS(orient.gmstHours)} />
                <MetricRow
                  label="Equation of Time"
                  value={`${solar.equationOfTimeMinutes >= 0 ? '+' : ''}${solar.equationOfTimeMinutes.toFixed(2)}`}
                  unit="min"
                />
                <MetricRow label="True Obliquity" value={orient.trueObliquityDeg.toFixed(4)} unit="°" />
              </div>
              <button
                type="button"
                onClick={() => onApplyPreset('earth-tilt-side')}
                className="h-7 px-2.5 rounded-md border border-slate-700/70 text-[10.5px] text-sky-300 hover:bg-slate-800 cursor-pointer"
              >
                Switch to axial tilt side view
              </button>
              <p className="text-[10px] text-slate-400 leading-snug">
                Sidereal day ({SIDEREAL_DAY_HOURS.toFixed(4)} h) differs from mean solar day ({MEAN_SOLAR_DAY_HOURS.toFixed(1)} h) by ~3m 56s due to orbital motion.
              </p>
            </div>
          </details>

          <details className="obs-details pt-1.5 border-t border-slate-800/80">
            <summary className="py-1 flex items-center justify-between text-[11px] font-medium text-slate-300 hover:text-slate-100">
              <span>Observer: {observer.name}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </summary>
            <div className="pt-1">
              <MetricRow label="Solar Elevation" value={sky.altitudeDeg.toFixed(2)} unit="°" />
              <MetricRow label="Solar Azimuth" value={sky.azimuthDeg.toFixed(1)} unit="°" />
              <MetricRow
                label="Daylight"
                value={
                  sky.polarState === 'polar-day'
                    ? '24h (Polar Day)'
                    : sky.polarState === 'polar-night'
                      ? '0h (Polar Night)'
                      : formatDurationHM(sky.daylightHours)
                }
              />
              <MetricRow label="Sky Condition" value={sky.twilightStage} />
            </div>
          </details>

          <details className="obs-details pt-1.5 border-t border-slate-800/80">
            <summary className="py-1 flex items-center justify-between text-[11px] font-medium text-slate-300 hover:text-slate-100">
              <span>Hypothetical tilt &amp; orbit lab</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </summary>
            <div className="pt-1.5 space-y-2">
              <div>
                <div className="flex justify-between text-[10.5px] mb-1">
                  <span className="text-slate-400">Experimental tilt</span>
                  <span className="font-mono-tabular text-amber-300">{effectiveTilt.toFixed(1)}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={65}
                  step={0.5}
                  value={effectiveTilt}
                  aria-label="Experimental axial tilt"
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onUpdateOverrides({
                      ...overrides,
                      active: true,
                      label: `Custom Tilt ${val.toFixed(1)}°`,
                      axialTiltDeg: val,
                    });
                  }}
                  className="obs-slider obs-slider-amber"
                />
              </div>

              <div className="space-y-1">
                {EXPERIMENTS.map((exp) => {
                  const selected =
                    overrides.axialTiltDeg === exp.axialTiltDeg &&
                    overrides.rotationRateMultiplier === exp.rotationRateMultiplier &&
                    overrides.forceCircularOrbit === exp.forceCircularOrbit;
                  return (
                    <button
                      key={exp.id}
                      type="button"
                      onClick={() =>
                        onUpdateOverrides({
                          active: exp.isHypothetical,
                          label: exp.isHypothetical ? exp.title : null,
                          axialTiltDeg: exp.axialTiltDeg,
                          rotationRateMultiplier: exp.rotationRateMultiplier,
                          forceCircularOrbit: exp.forceCircularOrbit,
                          exaggeratePrecession: false,
                        })
                      }
                      className={`w-full text-left px-2 py-1.5 rounded-md text-[10.5px] cursor-pointer border transition-colors ${
                        selected
                          ? exp.isHypothetical
                            ? 'bg-amber-500/15 border-amber-400/45 text-amber-200'
                            : 'bg-sky-500/15 border-sky-400/45 text-sky-200'
                          : 'border-slate-800 text-slate-300 hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="font-medium leading-tight">{exp.title}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{exp.shortDesc}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </details>
        </>
      )}

      {/* Expandable: Advanced Astronomical Time Scales & Sources (hidden by default) */}
      <details className="obs-details pt-1.5 border-t border-slate-800/80">
        <summary className="py-1 flex items-center justify-between text-[11px] font-medium text-slate-400 hover:text-slate-200">
          <span>Advanced settings &amp; sources</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
        </summary>
        <div className="pt-1.5 space-y-1.5 text-[10.5px] text-slate-400">
          <div>
            <div className="font-mono-tabular text-sky-300">{formatUTC(date)}</div>
            <div className="font-mono-tabular text-slate-400">
              {formatLocalTime(date, observer.timeZoneOffsetHours)}
            </div>
          </div>
          <MetricRow label="Reference Frame" value={frame} />
          <MetricRow label="JD (UT1 approx)" value={ts.jdUT1.toFixed(5)} />
          <MetricRow label="JD (TT)" value={ts.jdTT.toFixed(5)} />
          <MetricRow label="ΔT (TT − UT1)" value={ts.deltaTSeconds.toFixed(2)} unit="s" />
          <div className="pt-0.5 text-[10px] leading-snug text-slate-500">
            Ephemeris: Astronomy Engine (VSOP87/ELP2000; ±1 arcmin solar/planetary, ±2 arcmin lunar, 1800–2200 CE). Epoch {body.epoch}.
          </div>
        </div>
      </details>
    </div>
  );
}
