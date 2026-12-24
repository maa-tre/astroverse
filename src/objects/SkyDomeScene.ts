import * as THREE from 'three';
import type { LunarObserverData, ObserverSkyData } from '../app/types';
import { DEG2RAD } from '../app/constants';
import { createMoonSurfaceMaterial, loadMoonTexture } from '../shaders/MoonShader';
import { getPlanetTexture } from '../engine/TextureFactory';
import { GROUND_OBSERVER_EYE_HEIGHT } from './GroundObserverControls';

export type SkyObservatoryMode = 'sun' | 'moon' | 'combined';

export interface SkyUpdateOptions {
  mode: SkyObservatoryMode;
  sky: ObserverSkyData;
  lunar: LunarObserverData;
  latDeg: number;
  sunDistanceAU: number;
  sunAngularDiameterArcmin: number;
  showTodaySunPath: boolean;
  showSolsticeSunPaths: boolean;
  showMoonPath: boolean;
  showStars: boolean;
  /** Toggle altitude rings, meridian arcs, degree ticks, intercardinals, and zenith marker */
  showSkyGuides?: boolean;
  junePath?: Array<{ solarHour: number; altitudeDeg: number; azimuthDeg: number }>;
  decPath?: Array<{ solarHour: number; altitudeDeg: number; azimuthDeg: number }>;
}

export interface SkyDomeRig {
  scene: THREE.Scene;
  sunSphere: THREE.Mesh;
  sunGlow: THREE.Mesh;
  moonMesh: THREE.Mesh;
  pathLine: THREE.Line;
  zenithLine: THREE.Line;
  skyMat: THREE.Material;
  groundMat: THREE.MeshBasicMaterial;
  updateFromSky: (sky: ObserverSkyData) => void;
  updateFull: (opts: SkyUpdateOptions) => void;
  getSunWorldPos: () => THREE.Vector3;
  getMoonWorldPos: () => THREE.Vector3;
  dispose: () => void;
}

const SKY_RADIUS = 32;
const EYE_Y = GROUND_OBSERVER_EYE_HEIGHT;

// Pre-allocated scratch vectors to avoid GC churn during time playback
const _sunPos = new THREE.Vector3();
const _sunDir = new THREE.Vector3();
const _moonPos = new THREE.Vector3();
const _moonDir = new THREE.Vector3();
const _colA = new THREE.Color();
const _colB = new THREE.Color();
const _colZenith = new THREE.Color();
const _colHorizon = new THREE.Color();
const _colSunGlow = new THREE.Color();
const _colAntiGlow = new THREE.Color();
const _colGround = new THREE.Color();
const _colHillFar = new THREE.Color();
const _colHillMid = new THREE.Color();
const _colHillNear = new THREE.Color();
const _colHillHaze = new THREE.Color();

/**
 * Converts local horizontal coordinates (altitude, azimuth in degrees where 0=N, 90=E)
 * into a 3D point on the observer sky dome:
 *   +X = East, -Z = North, +Y = Zenith
 */
export function altAzToVec3(altDeg: number, azDeg: number, radius = SKY_RADIUS): THREE.Vector3 {
  const alt = altDeg * DEG2RAD;
  const az = azDeg * DEG2RAD;
  const c = Math.cos(alt);
  return new THREE.Vector3(
    radius * c * Math.sin(az),
    radius * Math.sin(alt),
    -radius * c * Math.cos(az)
  );
}

function createCardinalSprite(
  text: string,
  color = '#e2e8f0',
  scale = 1,
  opacity = 0.72
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '500 28px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = 8;
  ctx.fillStyle = color;
  ctx.fillText(text, 80, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.9 * scale, 1.16 * scale, 1);
  sprite.renderOrder = 6;
  return sprite;
}

function createSoftStarTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.82)');
  grad.addColorStop(0.62, 'rgba(220,234,255,0.2)');
  grad.addColorStop(1.0, 'rgba(220,234,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAtmosphereDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color(0x04070e) },
      uHorizonColor: { value: new THREE.Color(0x0b1220) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunGlowColor: { value: new THREE.Color(0xf59e0b) },
      uSunGlowStrength: { value: 0.0 },
      uAntiGlowColor: { value: new THREE.Color(0x4b3b5c) },
      uAntiGlowStrength: { value: 0.0 },
      uMoonDir: { value: new THREE.Vector3(0, 0.5, -1) },
      uMoonGlowStrength: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunGlowColor;
      uniform float uSunGlowStrength;
      uniform vec3 uAntiGlowColor;
      uniform float uAntiGlowStrength;
      uniform vec3 uMoonDir;
      uniform float uMoonGlowStrength;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Smooth atmospheric optical depth gradient from horizon haze to zenith
        float t = pow(h, 0.48);
        vec3 col = mix(uHorizonColor, uZenithColor, t);

        // Horizon Rayleigh scattering shelf
        float shelf = exp(-h * 7.5) * 0.28;
        col = mix(col, uHorizonColor * 1.12, shelf);

        // Warm forward scattering toward solar azimuth (sunrise / sunset / golden hour)
        vec3 sd = normalize(uSunDir);
        float sunCos = max(0.0, dot(d, sd));
        float horizonBand = exp(-h * 4.2);
        float mieWide = pow(sunCos, 3.8) * horizonBand * 0.62;
        float mieTight = pow(sunCos, 16.0) * (0.28 + 0.55 * horizonBand);
        float aureole = pow(sunCos, 72.0) * 0.4;
        col += uSunGlowColor * (mieWide + mieTight + aureole) * uSunGlowStrength;

        // Subtle anti-solar twilight band ("Belt of Venus" pink-violet opposite sunset)
        float antiCos = max(0.0, dot(d, vec3(-sd.x, max(0.08, -sd.y * 0.35), -sd.z)));
        float antiBand = pow(antiCos, 2.5) * smoothstep(0.0, 0.08, h) * exp(-abs(h - 0.1) * 14.0);
        col += uAntiGlowColor * antiBand * uAntiGlowStrength;

        // Delicate night lunar halo haze so Moon sits organically in the atmosphere
        vec3 md = normalize(uMoonDir);
        float moonCos = max(0.0, dot(d, md));
        float moonGlow = (pow(moonCos, 12.0) * 0.12 + pow(moonCos, 90.0) * 0.22) * uMoonGlowStrength;
        col += vec3(0.55, 0.72, 0.94) * moonGlow;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function buildGlowSprite(hexColor: string, innerAlpha = 0.9): THREE.Sprite {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, half * 0.05, half, half, half);
  grad.addColorStop(0.0, `rgba(255, 251, 235, ${innerAlpha})`);
  grad.addColorStop(0.18, `rgba(255, 224, 152, ${innerAlpha * 0.5})`);
  grad.addColorStop(0.48, `${hexColor}28`);
  grad.addColorStop(1.0, 'rgba(255, 180, 70, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
}

interface HillLayerConfig {
  radius: number;
  baseAltDeg: number;
  bottomAltDeg: number;
  ampDeg: number;
  phase: number;
  seedFreqs: [number, number, number, number];
  hazeMix: number;
  renderOrder: number;
}

/**
 * Generates a subtle 360° concentric horizon ridge ring shaded with atmospheric aerial
 * perspective so layered hills frame the observer sky organically and occlude setting
 * celestial bodies below the ridge without jarring geometry edges.
 */
function createHillLayer(cfg: HillLayerConfig): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
} {
  const segments = 256;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const [f1, f2, f3, f4] = cfg.seedFreqs;

  const ridgeAltAt = (rad: number): number => {
    const w =
      Math.sin(rad * f1 + cfg.phase) * 0.44 +
      Math.sin(rad * f2 - cfg.phase * 1.37) * 0.28 +
      Math.cos(rad * f3 + cfg.phase * 2.11) * 0.18 +
      Math.sin(rad * f4 - cfg.phase * 0.73) * 0.1;
    // Slight ridge rounding so peaks feel like calm distant hills rather than jagged spikes
    const shaped = w >= 0 ? Math.pow(w, 0.92) : -Math.pow(-w, 1.08);
    return cfg.baseAltDeg + shaped * cfg.ampDeg;
  };

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const rad = u * Math.PI * 2;
    const sinA = Math.sin(rad);
    const cosA = -Math.cos(rad);

    const topAlt = ridgeAltAt(rad) * DEG2RAD;
    const botAlt = cfg.bottomAltDeg * DEG2RAD;

    const topY = Math.tan(topAlt) * cfg.radius;
    const botY = Math.tan(botAlt) * cfg.radius;

    // Top crest vertex (v = 1)
    positions.push(cfg.radius * sinA, topY, cfg.radius * cosA);
    uvs.push(u, 1);

    // Bottom skirt vertex (v = 0)
    positions.push(cfg.radius * sinA, botY, cfg.radius * cosA);
    uvs.push(u, 0);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, c, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    depthWrite: true,
    transparent: false,
    uniforms: {
      uBaseColor: { value: new THREE.Color(0x090e18) },
      uHazeColor: { value: new THREE.Color(0x1b2b44) },
      uSunDir: { value: new THREE.Vector3(0, 0.2, -1) },
      uRimColor: { value: new THREE.Color(0xf5a25b) },
      uRimStrength: { value: 0.2 },
      uHazeMix: { value: cfg.hazeMix },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vLocalDir;
      void main() {
        vUv = uv;
        vLocalDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uHazeColor;
      uniform vec3 uSunDir;
      uniform vec3 uRimColor;
      uniform float uRimStrength;
      uniform float uHazeMix;
      varying vec2 vUv;
      varying vec3 vLocalDir;

      void main() {
        // Gentle atmospheric aerial haze climbing toward the ridge crest
        float crest = smoothstep(0.32, 1.0, vUv.y);
        vec3 col = mix(uBaseColor, uHazeColor, crest * uHazeMix);

        // Soft solar / twilight rim scattering wrapping around crests near the Sun azimuth
        vec3 horizDir = normalize(vec3(vLocalDir.x, 0.0, vLocalDir.z));
        vec3 sunHoriz = normalize(vec3(uSunDir.x, 0.0001, uSunDir.z));
        float align = max(0.0, dot(horizDir, sunHoriz));
        float crestEdge = pow(crest, 2.2);
        col += uRimColor * pow(align, 3.2) * crestEdge * uRimStrength;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = cfg.renderOrder;
  return { mesh, material };
}

/**
 * Full 3D local ground-observer sky observatory supporting:
 * - Sun Observatory (physical Rayleigh/Mie atmospheric sky, layered hills, Sun disc & optional paths)
 * - Moon Observatory (deep astronomical sky, soft lunar halo haze, textured Moon with live Sun-direction phase)
 * - Combined Sky (both Sun & Moon in their exact relative local ENU sky directions)
 *
 * Centered precisely at eye height (0, GROUND_OBSERVER_EYE_HEIGHT, 0) for zero parallax error.
 */
export function createSkyDomeScene(maxAniso = 4): SkyDomeRig {
  const scene = new THREE.Scene();
  const R = SKY_RADIUS;

  // Root anchored at eye level so all Alt/Az angles match the observer's optical axis exactly
  const observerRoot = new THREE.Group();
  observerRoot.position.set(0, EYE_Y, 0);
  scene.add(observerRoot);

  // Gradient atmospheric sky dome extending slightly beneath 0° so valleys never reveal clear void
  const skyGeo = new THREE.SphereGeometry(R + 18, 72, 42, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const skyMat = createAtmosphereDomeMaterial();
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.renderOrder = 0;
  observerRoot.add(skyMesh);

  // Multi-spectral soft round stars on upper hemisphere
  const starCount = 920;
  const starPts: number[] = [];
  const starCols: number[] = [];
  const palette = [
    new THREE.Color('#c7dbff'),
    new THREE.Color('#f1f5f9'),
    new THREE.Color('#fff4d8'),
    new THREE.Color('#ffd8b5'),
  ];
  let seed = 9187;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < starCount; i++) {
    const alt = Math.asin(Math.max(0.015, rand())) * (180 / Math.PI);
    const az = rand() * 360;
    const p = altAzToVec3(alt, az, R + 14.5);
    starPts.push(p.x, p.y, p.z);
    const c = palette[Math.floor(rand() * palette.length)];
    const b = 0.35 + Math.pow(rand(), 2.3) * 0.65;
    starCols.push(c.r * b, c.g * b, c.b * b);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPts, 3));
  starGeo.setAttribute('color', new THREE.Float32BufferAttribute(starCols, 3));
  const starSpriteTex = createSoftStarTexture();
  const starMat = new THREE.PointsMaterial({
    size: 0.42,
    map: starSpriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    sizeAttenuation: true,
    blending: THREE.AdditiveBlending,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.renderOrder = 1;
  observerRoot.add(starPoints);

  // Subtle 3-layer procedural distant horizon hills blending into horizon glow
  // Heights are tuned softly around the astronomical horizon so rising/setting Sun & Moon feel grounded
  const farHill = createHillLayer({
    radius: R + 5.2,
    baseAltDeg: 0.5,
    bottomAltDeg: -10,
    ampDeg: 2.35,
    phase: 0.65,
    seedFreqs: [3, 7, 13, 21],
    hazeMix: 0.78,
    renderOrder: 3,
  });
  const midHill = createHillLayer({
    radius: R + 3.0,
    baseAltDeg: -0.35,
    bottomAltDeg: -12,
    ampDeg: 1.45,
    phase: 2.15,
    seedFreqs: [4, 9, 15, 25],
    hazeMix: 0.48,
    renderOrder: 4,
  });
  const nearHill = createHillLayer({
    radius: R + 1.0,
    baseAltDeg: -1.35,
    bottomAltDeg: -16,
    ampDeg: 0.72,
    phase: 4.1,
    seedFreqs: [2, 6, 11, 19],
    hazeMix: 0.2,
    renderOrder: 5,
  });
  observerRoot.add(farHill.mesh, midHill.mesh, nearHill.mesh);

  // Opaque ground floor beneath the observer closing off the lower hemisphere cleanly
  const groundGeo = new THREE.CircleGeometry(R + 9, 96);
  const groundMat = new THREE.MeshBasicMaterial({
    color: 0x070a10,
    side: THREE.DoubleSide,
    depthWrite: true,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -3.4;
  ground.renderOrder = 5;
  observerRoot.add(ground);

  // Soft primary cardinal orientation letters (N, E, S, W) always quietly visible along the horizon
  const majorCardinals: Array<[string, number, string]> = [
    ['N', 0, '#f87171'],
    ['E', 90, '#cbd5e1'],
    ['S', 180, '#cbd5e1'],
    ['W', 270, '#cbd5e1'],
  ];
  for (const [label, az, color] of majorCardinals) {
    const sp = createCardinalSprite(label, color, 0.92, 0.62);
    sp.position.copy(altAzToVec3(3.1, az, R + 0.5));
    observerRoot.add(sp);
  }

  // Toggleable Sky Guides group (hidden by default for an open, natural ground-observer sky)
  const guidesGroup = new THREE.Group();
  observerRoot.add(guidesGroup);

  const makeRing = (altDeg: number, color: number, opacity: number) => {
    const pts: THREE.Vector3[] = [];
    for (let az = 0; az <= 360; az += 3) {
      pts.push(altAzToVec3(altDeg, az, R));
    }
    return new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
    );
  };
  guidesGroup.add(makeRing(0, 0x38bdf8, 0.5));
  guidesGroup.add(makeRing(30, 0x94a3b8, 0.2));
  guidesGroup.add(makeRing(60, 0x94a3b8, 0.16));

  // Cardinal tick marks every 15° around mathematical horizon
  const tickPts: number[] = [];
  for (let az = 0; az < 360; az += 15) {
    const major = az % 90 === 0;
    const len = major ? 1.4 : az % 45 === 0 ? 0.85 : 0.42;
    const p1 = altAzToVec3(0, az, R);
    const p2 = altAzToVec3(0, az, R - len);
    tickPts.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
  }
  const tickGeo = new THREE.BufferGeometry();
  tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickPts, 3));
  guidesGroup.add(
    new THREE.LineSegments(
      tickGeo,
      new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.36 })
    )
  );

  // Subtle meridian & prime vertical reference arcs
  const makeGreatArc = (azStart: number) => {
    const pts: THREE.Vector3[] = [];
    for (let alt = 0; alt <= 180; alt += 3) {
      const realAlt = alt <= 90 ? alt : 180 - alt;
      const az = alt <= 90 ? azStart : azStart + 180;
      pts.push(altAzToVec3(realAlt, az, R));
    }
    return new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.24, depthWrite: false })
    );
  };
  guidesGroup.add(makeGreatArc(0));
  guidesGroup.add(makeGreatArc(90));

  // Zenith vertical line
  const zenithLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, R, 0),
    ]),
    new THREE.LineDashedMaterial({
      color: 0x94a3b8,
      dashSize: 0.65,
      gapSize: 0.65,
      transparent: true,
      opacity: 0.32,
    })
  );
  zenithLine.computeLineDistances();
  guidesGroup.add(zenithLine);

  // Intercardinal markers & ZENITH label inside guides group
  const interCardinals: Array<[string, number]> = [
    ['NE', 45],
    ['SE', 135],
    ['SW', 225],
    ['NW', 315],
  ];
  for (const [label, az] of interCardinals) {
    const sp = createCardinalSprite(label, '#94a3b8', 0.68, 0.72);
    sp.position.copy(altAzToVec3(2.8, az, R + 0.45));
    guidesGroup.add(sp);
  }
  const zSprite = createCardinalSprite('ZENITH', '#94a3b8', 0.78, 0.72);
  zSprite.position.set(0, R + 0.9, 0);
  guidesGroup.add(zSprite);

  // Diurnal Sun path arc + subtle markers (whisper-light, non-distracting, tucked behind hills)
  const pathLineMat = new THREE.LineBasicMaterial({
    color: 0xfbe3b3,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });
  const pathLine = new THREE.Line(new THREE.BufferGeometry(), pathLineMat);
  pathLine.renderOrder = 1;
  observerRoot.add(pathLine);

  const sunriseDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 12),
    new THREE.MeshBasicMaterial({
      color: 0xfcd38d,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    })
  );
  const sunsetDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 12),
    new THREE.MeshBasicMaterial({
      color: 0xf59e6d,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    })
  );
  const noonDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 14, 14),
    new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    })
  );
  sunriseDot.renderOrder = 1;
  sunsetDot.renderOrder = 1;
  noonDot.renderOrder = 1;
  sunriseDot.visible = false;
  sunsetDot.visible = false;
  noonDot.visible = false;
  observerRoot.add(sunriseDot, sunsetDot, noonDot);

  // Solstice comparison Sun paths (soft transparent dashed arcs)
  const juneSolsticeLine = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineDashedMaterial({
      color: 0xfcd38d,
      dashSize: 0.85,
      gapSize: 0.65,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
  );
  const decSolsticeLine = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineDashedMaterial({
      color: 0x7dd3fc,
      dashSize: 0.85,
      gapSize: 0.65,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
  );
  juneSolsticeLine.renderOrder = 1;
  decSolsticeLine.renderOrder = 1;
  juneSolsticeLine.visible = false;
  decSolsticeLine.visible = false;
  observerRoot.add(juneSolsticeLine, decSolsticeLine);

  // Diurnal Moon path arc (whisper-light translucent silver-blue)
  const moonPathLineMat = new THREE.LineBasicMaterial({
    color: 0xc2d4e8,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  const moonPathLine = new THREE.Line(new THREE.BufferGeometry(), moonPathLineMat);
  moonPathLine.renderOrder = 1;
  moonPathLine.visible = false;
  observerRoot.add(moonPathLine);

  // Astronomical Sun disc placed BEHIND layered hills so sunsets & sunrises dip naturally behind terrain
  const sunSphereMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
  const sunSphere = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), sunSphereMat);
  sunSphere.renderOrder = 2;

  const sunGlowMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const sunGlow = new THREE.Mesh(new THREE.SphereGeometry(1.35, 24, 18), sunGlowMat);
  sunGlow.renderOrder = 2;

  const sunCorona = buildGlowSprite('#f59e0b', 0.92);
  sunCorona.renderOrder = 2;
  observerRoot.add(sunSphere, sunGlow, sunCorona);

  // Photorealistic 3D Moon with real surface texture + live Sun-direction phase shader
  const fallbackMoonTex = getPlanetTexture('moon', maxAniso);
  const moonMat = createMoonSurfaceMaterial(fallbackMoonTex);
  const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), moonMat);
  moonMesh.renderOrder = 2;
  observerRoot.add(moonMesh);

  let disposed = false;
  void loadMoonTexture(maxAniso).then((tex) => {
    if (!tex || disposed) return;
    moonMat.uniforms.uMap.value = tex;
  });

  const setArcPoints = (
    line: THREE.Line,
    ptsData: Array<{ altitudeDeg: number; azimuthDeg: number }>,
    radius: number,
    isDashed = false
  ) => {
    const pts = ptsData
      .filter((p) => p.altitudeDeg > -2)
      .map((p) => altAzToVec3(p.altitudeDeg, p.azimuthDeg, radius));
    line.geometry.dispose();
    if (pts.length < 2) {
      line.geometry = new THREE.BufferGeometry();
      return;
    }
    line.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    if (isDashed) line.computeLineDistances();
  };

  const applyHillColors = (
    sunDirNorm: THREE.Vector3,
    horizonCol: THREE.Color,
    groundCol: THREE.Color,
    rimCol: THREE.Color,
    rimStrength: number
  ) => {
    // 3 progressively darker silhouettes from distant ridge to near contour
    _colHillFar.copy(groundCol).lerp(horizonCol, 0.36);
    _colHillMid.copy(groundCol).lerp(horizonCol, 0.21);
    _colHillNear.copy(groundCol).lerp(horizonCol, 0.08);
    _colHillHaze.copy(horizonCol);

    const layers = [
      { mat: farHill.material, base: _colHillFar, rimMult: 1.0 },
      { mat: midHill.material, base: _colHillMid, rimMult: 0.58 },
      { mat: nearHill.material, base: _colHillNear, rimMult: 0.24 },
    ];
    for (const l of layers) {
      l.mat.uniforms.uBaseColor.value.copy(l.base);
      l.mat.uniforms.uHazeColor.value.copy(_colHillHaze);
      l.mat.uniforms.uSunDir.value.copy(sunDirNorm);
      l.mat.uniforms.uRimColor.value.copy(rimCol);
      l.mat.uniforms.uRimStrength.value = rimStrength * l.rimMult;
    }
  };

  const applySkyPalette = (
    sunAltDeg: number,
    sunPosLocal: THREE.Vector3,
    moonPosLocal: THREE.Vector3,
    moonUp: boolean,
    mode: SkyObservatoryMode,
    showStars: boolean
  ) => {
    _sunDir.copy(sunPosLocal).normalize();
    _moonDir.copy(moonPosLocal).normalize();
    skyMat.uniforms.uSunDir.value.copy(_sunDir);
    skyMat.uniforms.uMoonDir.value.copy(_moonDir);

    if (mode === 'moon') {
      // Deep obsidian-indigo sky for razor-sharp lunar contrast with soft moonlight horizon haze
      _colZenith.setHex(0x03060c);
      _colHorizon.setHex(0x0c1526);
      _colSunGlow.setHex(0x64748b);
      _colAntiGlow.setHex(0x162138);
      _colGround.setHex(0x04070d);

      skyMat.uniforms.uZenithColor.value.copy(_colZenith);
      skyMat.uniforms.uHorizonColor.value.copy(_colHorizon);
      skyMat.uniforms.uSunGlowColor.value.copy(_colSunGlow);
      skyMat.uniforms.uSunGlowStrength.value = 0.04;
      skyMat.uniforms.uAntiGlowStrength.value = 0.0;
      skyMat.uniforms.uMoonGlowStrength.value = moonUp ? 0.85 : 0.0;
      groundMat.color.copy(_colGround);

      applyHillColors(_moonDir, _colHorizon, _colGround, _colSunGlow.setHex(0x6b8cb8), moonUp ? 0.3 : 0.04);

      starMat.opacity = showStars ? 0.9 : 0.0;
      starPoints.visible = showStars;
      return;
    }

    let sunGlowStrength = 0;
    let antiGlowStrength = 0;
    let rimStrength = 0.14;
    let starOpacity = 0;

    if (sunAltDeg > 16) {
      _colZenith.setHex(0x0b2c5e);
      _colHorizon.setHex(0x5282b8);
      _colSunGlow.setHex(0xffe8ba);
      _colAntiGlow.setHex(0x5c7ca3);
      _colGround.setHex(0x10181f);
      sunGlowStrength = 0.62;
      rimStrength = 0.25;
      starOpacity = 0;
    } else if (sunAltDeg > 3) {
      const f = (sunAltDeg - 3) / 13;
      _colZenith.copy(_colA.setHex(0x14294d)).lerp(_colB.setHex(0x0b2c5e), f);
      _colHorizon.copy(_colA.setHex(0xb3643b)).lerp(_colB.setHex(0x5282b8), f);
      _colSunGlow.copy(_colA.setHex(0xffb466)).lerp(_colB.setHex(0xffe8ba), f);
      _colAntiGlow.setHex(0x88627a);
      _colGround.copy(_colA.setHex(0x0c1118)).lerp(_colB.setHex(0x10181f), f);
      sunGlowStrength = 0.82 + (1 - f) * 0.22;
      antiGlowStrength = (1 - f) * 0.45;
      rimStrength = 0.48 - f * 0.2;
      starOpacity = Math.max(0, (1 - f) * 0.12);
    } else if (sunAltDeg > -6) {
      const f = (sunAltDeg + 6) / 9;
      _colZenith.copy(_colA.setHex(0x081024)).lerp(_colB.setHex(0x14294d), f);
      _colHorizon.copy(_colA.setHex(0x4b2e42)).lerp(_colB.setHex(0xb3643b), f);
      _colSunGlow.copy(_colA.setHex(0xf97316)).lerp(_colB.setHex(0xffb466), f);
      _colAntiGlow.setHex(0x5e3d62);
      _colGround.copy(_colA.setHex(0x070a11)).lerp(_colB.setHex(0x0c1118), f);
      sunGlowStrength = 0.42 + f * 0.52;
      antiGlowStrength = 0.55 - Math.abs(f - 0.55) * 0.4;
      rimStrength = 0.34 + f * 0.2;
      starOpacity = 0.62 - f * 0.45;
    } else if (sunAltDeg > -15) {
      const f = (sunAltDeg + 15) / 9;
      _colZenith.copy(_colA.setHex(0x03060c)).lerp(_colB.setHex(0x081024), f);
      _colHorizon.copy(_colA.setHex(0x0e1628)).lerp(_colB.setHex(0x4b2e42), f);
      _colSunGlow.setHex(0x9a3412);
      _colAntiGlow.setHex(0x2d2440);
      _colGround.copy(_colA.setHex(0x04070d)).lerp(_colB.setHex(0x070a11), f);
      sunGlowStrength = f * 0.32;
      antiGlowStrength = f * 0.22;
      rimStrength = 0.08 + f * 0.22;
      starOpacity = 0.92 - f * 0.3;
    } else {
      _colZenith.setHex(0x03060c);
      _colHorizon.setHex(0x0b1322);
      _colSunGlow.setHex(0x5b7599);
      _colAntiGlow.setHex(0x162138);
      _colGround.setHex(0x04070d);
      sunGlowStrength = 0;
      rimStrength = moonUp ? 0.22 : 0.04;
      starOpacity = 0.92;
    }

    skyMat.uniforms.uZenithColor.value.copy(_colZenith);
    skyMat.uniforms.uHorizonColor.value.copy(_colHorizon);
    skyMat.uniforms.uSunGlowColor.value.copy(_colSunGlow);
    skyMat.uniforms.uSunGlowStrength.value = sunGlowStrength;
    skyMat.uniforms.uAntiGlowColor.value.copy(_colAntiGlow);
    skyMat.uniforms.uAntiGlowStrength.value = antiGlowStrength;
    skyMat.uniforms.uMoonGlowStrength.value =
      mode === 'combined' && moonUp && sunAltDeg < -2 ? 0.65 : 0.0;

    groundMat.color.copy(_colGround);

    const hillLightDir = sunAltDeg < -14 && moonUp ? _moonDir : _sunDir;
    applyHillColors(hillLightDir, _colHorizon, _colGround, _colSunGlow, rimStrength);

    starMat.opacity = showStars ? starOpacity : 0;
    starPoints.visible = showStars && starMat.opacity > 0.02;
  };

  const updateFull = (opts: SkyUpdateOptions) => {
    const {
      mode,
      sky,
      lunar,
      sunAngularDiameterArcmin,
      showTodaySunPath,
      showSolsticeSunPaths,
      showMoonPath,
      showStars,
      showSkyGuides = false,
      junePath,
      decPath,
    } = opts;

    guidesGroup.visible = showSkyGuides;

    // Place Sun beyond the layered ridge sphere so sunset/sunrise naturally tuck behind hills
    const sunDist = R + 11.2;
    _sunPos.copy(altAzToVec3(sky.altitudeDeg, sky.azimuthDeg, sunDist));
    const sunUp = sky.altitudeDeg > -2.5;
    const showSunObj = (mode === 'sun' || mode === 'combined') && sunUp;

    // Slight warm golden tint as Sun drops toward the horizon
    const lowSunT = THREE.MathUtils.clamp((sky.altitudeDeg + 1) / 14, 0, 1);
    sunSphereMat.color.copy(_colA.setHex(0xffcb80)).lerp(_colB.setHex(0xfff9e6), lowSunT);
    sunGlowMat.color.copy(_colA.setHex(0xf97316)).lerp(_colB.setHex(0xfbbf24), lowSunT);

    const sunRadius = Math.max(0.52, Math.min(1.32, (sunAngularDiameterArcmin / 32.0) * 0.88));
    sunSphere.position.copy(_sunPos);
    sunSphere.scale.setScalar(sunRadius);
    sunSphere.visible = showSunObj;

    sunGlow.position.copy(_sunPos);
    sunGlow.scale.setScalar(sunRadius * 1.48);
    sunGlow.visible = showSunObj;

    sunCorona.position.copy(_sunPos);
    sunCorona.scale.setScalar(sunRadius * (5.4 + (1 - lowSunT) * 1.8));
    sunCorona.visible = showSunObj;

    // Moon exact topocentric position & true Sun-direction phase illumination
    const moonDist = R + 10.6;
    _moonPos.copy(altAzToVec3(lunar.altitudeDeg, lunar.azimuthDeg, moonDist));
    const moonUp = lunar.altitudeDeg > -2.5;
    const showMoonObj = (mode === 'moon' || mode === 'combined') && moonUp;

    // Scale Moon proportional to calculated angular diameter (generous in Moon mode for surface inspection)
    const baseMoonR = (lunar.angularDiameterArcmin / 31.0) * (mode === 'moon' ? 2.65 : 0.98);
    moonMesh.position.copy(_moonPos);
    moonMesh.scale.setScalar(baseMoonR);
    moonMesh.visible = showMoonObj;

    // Rotate Moon near-side gently to face eye level while illuminating strictly from true Sun vector
    moonMesh.lookAt(0, EYE_Y, 0);
    moonMat.uniforms.uSunDir.value
      .set(lunar.sunDirInSky.x, lunar.sunDirInSky.y, lunar.sunDirInSky.z)
      .normalize();
    moonMat.uniforms.uEarthshine.value = mode === 'moon' ? 0.042 : 0.018;

    // Sun diurnal path arc + delicate markers placed behind terrain ridge for natural horizon occlusion
    const showSunArc = (mode === 'sun' || mode === 'combined') && showTodaySunPath;
    pathLine.visible = showSunArc;
    if (showSunArc) {
      // Gently calmer opacity in dark night sky so the arc never glows intrusively
      pathLineMat.opacity = sky.altitudeDeg > 4 ? 0.22 : sky.altitudeDeg > -6 ? 0.18 : 0.14;
      setArcPoints(pathLine, sky.diurnalPath, R + 9.4, false);

      let peakPt = sky.diurnalPath[0];
      let srPt: (typeof sky.diurnalPath)[number] | null = null;
      let ssPt: (typeof sky.diurnalPath)[number] | null = null;
      for (let i = 0; i < sky.diurnalPath.length; i++) {
        const p = sky.diurnalPath[i];
        if (p.altitudeDeg > peakPt.altitudeDeg) peakPt = p;
        if (i > 0) {
          const prev = sky.diurnalPath[i - 1];
          if (prev.altitudeDeg < -0.833 && p.altitudeDeg >= -0.833) srPt = p;
          if (prev.altitudeDeg >= -0.833 && p.altitudeDeg < -0.833) ssPt = p;
        }
      }
      noonDot.visible = peakPt.altitudeDeg > -0.833;
      if (noonDot.visible) {
        noonDot.position.copy(altAzToVec3(peakPt.altitudeDeg, peakPt.azimuthDeg, R + 9.3));
      }

      sunriseDot.visible = Boolean(srPt);
      if (srPt) sunriseDot.position.copy(altAzToVec3(0.4, srPt.azimuthDeg, R + 9.3));

      sunsetDot.visible = Boolean(ssPt);
      if (ssPt) sunsetDot.position.copy(altAzToVec3(0.4, ssPt.azimuthDeg, R + 9.3));
    } else {
      sunriseDot.visible = false;
      sunsetDot.visible = false;
      noonDot.visible = false;
    }

    // Solstice comparison paths (June & December)
    const showSolPaths = (mode === 'sun' || mode === 'combined') && showSolsticeSunPaths;
    juneSolsticeLine.visible = showSolPaths && Boolean(junePath && junePath.length > 0);
    decSolsticeLine.visible = showSolPaths && Boolean(decPath && decPath.length > 0);
    if (showSolPaths && junePath) setArcPoints(juneSolsticeLine, junePath, R + 9.1, true);
    if (showSolPaths && decPath) setArcPoints(decSolsticeLine, decPath, R + 9.0, true);

    // Moon diurnal path arc
    const showMArc = (mode === 'moon' || mode === 'combined') && showMoonPath;
    moonPathLine.visible = showMArc;
    if (showMArc) {
      moonPathLineMat.opacity = mode === 'combined' ? 0.16 : 0.2;
      setArcPoints(moonPathLine, lunar.diurnalPath, R + 9.2, false);
    }

    applySkyPalette(sky.altitudeDeg, _sunPos, _moonPos, moonUp, mode, showStars);
  };

  // Backward-compatible quick updater for ObservatoryEngine's existing Stand-on-Earth mode
  const updateFromSky = (sky: ObserverSkyData) => {
    guidesGroup.visible = true;
    _sunPos.copy(altAzToVec3(sky.altitudeDeg, sky.azimuthDeg, R + 11.2));
    _moonPos.set(0, -1, 0);
    const isUp = sky.altitudeDeg > -2.5;
    sunSphere.position.copy(_sunPos);
    sunSphere.scale.setScalar(0.96);
    sunSphere.visible = isUp;
    sunGlow.position.copy(_sunPos);
    sunGlow.scale.setScalar(1.42);
    sunGlow.visible = isUp;
    sunCorona.position.copy(_sunPos);
    sunCorona.scale.setScalar(5.4);
    sunCorona.visible = isUp;
    moonMesh.visible = false;
    pathLine.visible = true;
    pathLineMat.opacity = 0.28;
    setArcPoints(pathLine, sky.diurnalPath, R + 9.4, false);
    applySkyPalette(sky.altitudeDeg, _sunPos, _moonPos, false, 'sun', true);
  };

  const dispose = () => {
    disposed = true;
    starSpriteTex.dispose();
    const seenMats = new Set<THREE.Material>();
    const seenGeos = new Set<THREE.BufferGeometry>();
    scene.traverse((obj) => {
      const geo = (obj as THREE.Mesh).geometry;
      if (geo && !seenGeos.has(geo)) {
        seenGeos.add(geo);
        geo.dispose();
      }
      const mat = (obj as THREE.Mesh).material;
      const list = Array.isArray(mat) ? mat : mat ? [mat] : [];
      for (const m of list) {
        if (seenMats.has(m)) continue;
        seenMats.add(m);
        const map = (m as THREE.SpriteMaterial | THREE.MeshBasicMaterial).map;
        if (map && map !== fallbackMoonTex) map.dispose();
        m.dispose();
      }
    });
  };

  return {
    scene,
    sunSphere,
    sunGlow,
    moonMesh,
    pathLine,
    zenithLine,
    skyMat,
    groundMat,
    updateFromSky,
    updateFull,
    getSunWorldPos: () => sunSphere.getWorldPosition(new THREE.Vector3()),
    getMoonWorldPos: () => moonMesh.getWorldPosition(new THREE.Vector3()),
    dispose,
  };
}
