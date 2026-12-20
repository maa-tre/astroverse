import * as THREE from 'three';
import type { LunarObserverData, ObserverSkyData } from '../app/types';
import { DEG2RAD } from '../app/constants';
import { createMoonSurfaceMaterial, loadMoonTexture } from '../shaders/MoonShader';
import { getPlanetTexture } from '../engine/TextureFactory';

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

const SKY_RADIUS = 18;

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

function createCardinalSprite(text: string, color = '#e2e8f0', scale = 1): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '600 30px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 80, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.4 * scale, 0.96 * scale, 1);
  return sprite;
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
      varying vec3 vDir;

      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        // Smooth atmospheric optical depth gradient from horizon to zenith
        float t = pow(h, 0.55);
        vec3 col = mix(uHorizonColor, uZenithColor, t);

        // Subtle horizon scattering glow toward Sun azimuth
        float sunCos = max(0.0, dot(normalize(vDir), normalize(uSunDir)));
        float mie = pow(sunCos, 6.0) * (1.0 - h * 0.65) * 0.55;
        float aureole = pow(sunCos, 48.0) * 0.35;
        col += uSunGlowColor * (mie + aureole) * uSunGlowStrength;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function buildGlowSprite(hexColor: string): THREE.Sprite {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, half * 0.08, half, half, half);
  grad.addColorStop(0, 'rgba(255, 250, 224, 0.92)');
  grad.addColorStop(0.22, 'rgba(255, 214, 128, 0.42)');
  grad.addColorStop(0.55, `${hexColor}22`);
  grad.addColorStop(1, 'rgba(255, 180, 70, 0.0)');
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

/**
 * Full 3D local observer sky observatory supporting:
 * - Sun Observatory (realistic atmospheric sky, Sun angular disc, Today & Solstice paths)
 * - Moon Observatory (photorealistic textured Moon with exact live Sun-direction phase lighting)
 * - Combined Sky (both Sun & Moon in their exact relative local ENU sky directions)
 */
export function createSkyDomeScene(maxAniso = 4): SkyDomeRig {
  const scene = new THREE.Scene();
  const R = SKY_RADIUS;

  // Gradient atmospheric sky dome
  const skyGeo = new THREE.SphereGeometry(R + 4.5, 64, 36, 0, Math.PI * 2, 0, Math.PI / 2);
  const skyMat = createAtmosphereDomeMaterial();
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // Opaque ground plane strictly hiding celestial objects below the horizon
  const groundGeo = new THREE.CircleGeometry(R + 4.5, 96);
  const groundMat = new THREE.MeshBasicMaterial({
    color: 0x070a10,
    side: THREE.DoubleSide,
    depthWrite: true,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.renderOrder = 2;
  scene.add(ground);

  // Clean subtle horizon compass ring + concentric altitude rings (30°, 60°)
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
  scene.add(makeRing(0, 0x38bdf8, 0.58));
  scene.add(makeRing(30, 0x64748b, 0.18));
  scene.add(makeRing(60, 0x64748b, 0.14));

  // Cardinal tick marks every 45° around horizon
  const tickPts: number[] = [];
  for (let az = 0; az < 360; az += 15) {
    const major = az % 90 === 0;
    const len = major ? 0.85 : az % 45 === 0 ? 0.5 : 0.25;
    const p1 = altAzToVec3(0, az, R);
    const p2 = altAzToVec3(0, az, R - len);
    tickPts.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
  }
  const tickGeo = new THREE.BufferGeometry();
  tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickPts, 3));
  scene.add(
    new THREE.LineSegments(
      tickGeo,
      new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.35 })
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
      new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.22, depthWrite: false })
    );
  };
  scene.add(makeGreatArc(0));
  scene.add(makeGreatArc(90));

  // Zenith vertical line
  const zenithLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, R, 0),
    ]),
    new THREE.LineDashedMaterial({
      color: 0x64748b,
      dashSize: 0.45,
      gapSize: 0.45,
      transparent: true,
      opacity: 0.35,
    })
  );
  zenithLine.computeLineDistances();
  scene.add(zenithLine);

  // Cardinal labels
  const cardinals: Array<[string, number, string]> = [
    ['N', 0, '#fb7185'],
    ['NE', 45, '#64748b'],
    ['E', 90, '#cbd5e1'],
    ['SE', 135, '#64748b'],
    ['S', 180, '#cbd5e1'],
    ['SW', 225, '#64748b'],
    ['W', 270, '#cbd5e1'],
    ['NW', 315, '#64748b'],
  ];
  for (const [label, az, color] of cardinals) {
    const isMajor = label.length === 1;
    const sp = createCardinalSprite(label, color, isMajor ? 1.0 : 0.72);
    sp.position.copy(altAzToVec3(isMajor ? 4.5 : 3.2, az, R + 0.55));
    scene.add(sp);
  }
  const zSprite = createCardinalSprite('ZENITH', '#94a3b8', 0.85);
  zSprite.position.set(0, R + 0.9, 0);
  scene.add(zSprite);

  // Multi-spectral subtle stars on upper hemisphere
  const starCount = 720;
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
    const alt = Math.asin(Math.max(0.02, rand())) * (180 / Math.PI);
    const az = rand() * 360;
    const p = altAzToVec3(alt, az, R + 2.8);
    starPts.push(p.x, p.y, p.z);
    const c = palette[Math.floor(rand() * palette.length)];
    const b = 0.4 + Math.pow(rand(), 2) * 0.6;
    starCols.push(c.r * b, c.g * b, c.b * b);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPts, 3));
  starGeo.setAttribute('color', new THREE.Float32BufferAttribute(starCols, 3));
  const starMat = new THREE.PointsMaterial({
    size: 0.14,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  scene.add(starPoints);

  // Diurnal Sun path arc + markers (Sunrise, Solar Noon, Sunset)
  const pathLine = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.82 })
  );
  scene.add(pathLine);

  const sunriseDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
  );
  const sunsetDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xf97316 })
  );
  const noonDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 14, 14),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  sunriseDot.visible = false;
  sunsetDot.visible = false;
  noonDot.visible = false;
  scene.add(sunriseDot, sunsetDot, noonDot);

  // Solstice comparison Sun paths
  const juneSolsticeLine = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineDashedMaterial({
      color: 0xfbbf24,
      dashSize: 0.55,
      gapSize: 0.35,
      transparent: true,
      opacity: 0.55,
    })
  );
  const decSolsticeLine = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineDashedMaterial({
      color: 0x38bdf8,
      dashSize: 0.55,
      gapSize: 0.35,
      transparent: true,
      opacity: 0.55,
    })
  );
  juneSolsticeLine.visible = false;
  decSolsticeLine.visible = false;
  scene.add(juneSolsticeLine, decSolsticeLine);

  // Diurnal Moon path arc
  const moonPathLine = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.55 })
  );
  moonPathLine.visible = false;
  scene.add(moonPathLine);

  // Astronomical Sun disc (scaled proportionally to calculated angular diameter!)
  const sunSphere = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff8dc })
  );
  const sunGlow = new THREE.Mesh(
    new THREE.SphereGeometry(1.35, 24, 18),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
  );
  const sunCorona = buildGlowSprite('#f59e0b');
  sunCorona.scale.set(2.4, 2.4, 1);
  scene.add(sunSphere, sunGlow, sunCorona);

  // Photorealistic 3D Moon with real surface texture + live Sun-direction phase shader
  const fallbackMoonTex = getPlanetTexture('moon', maxAniso);
  const moonMat = createMoonSurfaceMaterial(fallbackMoonTex);
  const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), moonMat);
  scene.add(moonMesh);

  void loadMoonTexture(maxAniso).then((tex) => {
    if (!tex) return;
    moonMat.uniforms.uMap.value = tex;
    moonMat.needsUpdate = true;
  });

  // Helper to clip diurnal paths nicely above horizon (still keep slight fade below)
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

  const applySkyPalette = (sunAltDeg: number, sunPos: THREE.Vector3, mode: SkyObservatoryMode, showStars: boolean) => {
    const sunDir = sunPos.clone().normalize();
    skyMat.uniforms.uSunDir.value.copy(sunDir);

    if (mode === 'moon') {
      // Dedicated Moon observatory keeps a crisp deep dark astronomical sky for maximum lunar contrast
      skyMat.uniforms.uZenithColor.value.setHex(0x03050a);
      skyMat.uniforms.uHorizonColor.value.setHex(0x0a111f);
      skyMat.uniforms.uSunGlowStrength.value = 0.04;
      groundMat.color.setHex(0x06080d);
      starMat.opacity = showStars ? 0.88 : 0.0;
      starPoints.visible = showStars;
      return;
    }

    if (sunAltDeg > 14) {
      skyMat.uniforms.uZenithColor.value.setHex(0x0d2d5c);
      skyMat.uniforms.uHorizonColor.value.setHex(0x4b7cb3);
      skyMat.uniforms.uSunGlowColor.value.setHex(0xffe6b3);
      skyMat.uniforms.uSunGlowStrength.value = 0.65;
      groundMat.color.setHex(0x11191a);
      starMat.opacity = 0.0;
    } else if (sunAltDeg > 2) {
      const f = (sunAltDeg - 2) / 12;
      skyMat.uniforms.uZenithColor.value.setHex(0x14264a).lerp(new THREE.Color(0x0d2d5c), f);
      skyMat.uniforms.uHorizonColor.value.setHex(0x9a5634).lerp(new THREE.Color(0x4b7cb3), f);
      skyMat.uniforms.uSunGlowColor.value.setHex(0xffb36b);
      skyMat.uniforms.uSunGlowStrength.value = 0.85;
      groundMat.color.setHex(0x0e1316);
      starMat.opacity = showStars ? Math.max(0, (1 - f) * 0.15) : 0;
    } else if (sunAltDeg > -6) {
      const f = (sunAltDeg + 6) / 8;
      skyMat.uniforms.uZenithColor.value.setHex(0x091124).lerp(new THREE.Color(0x14264a), f);
      skyMat.uniforms.uHorizonColor.value.setHex(0x422a3a).lerp(new THREE.Color(0x9a5634), f);
      skyMat.uniforms.uSunGlowColor.value.setHex(0xf97316);
      skyMat.uniforms.uSunGlowStrength.value = 0.35 + f * 0.45;
      groundMat.color.setHex(0x090c11);
      starMat.opacity = showStars ? 0.55 - f * 0.35 : 0;
    } else if (sunAltDeg > -14) {
      const f = (sunAltDeg + 14) / 8;
      skyMat.uniforms.uZenithColor.value.setHex(0x04070e).lerp(new THREE.Color(0x091124), f);
      skyMat.uniforms.uHorizonColor.value.setHex(0x0f172a).lerp(new THREE.Color(0x422a3a), f);
      skyMat.uniforms.uSunGlowColor.value.setHex(0x9a3412);
      skyMat.uniforms.uSunGlowStrength.value = f * 0.25;
      groundMat.color.setHex(0x06080d);
      starMat.opacity = showStars ? 0.88 - f * 0.3 : 0;
    } else {
      skyMat.uniforms.uZenithColor.value.setHex(0x03050a);
      skyMat.uniforms.uHorizonColor.value.setHex(0x0a101d);
      skyMat.uniforms.uSunGlowStrength.value = 0.0;
      groundMat.color.setHex(0x05070b);
      starMat.opacity = showStars ? 0.92 : 0;
    }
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
      junePath,
      decPath,
    } = opts;

    const sunDist = R - 0.5;
    const sunPos = altAzToVec3(sky.altitudeDeg, sky.azimuthDeg, sunDist);
    const sunUp = sky.altitudeDeg > -0.833;
    const showSunObj = (mode === 'sun' || mode === 'combined') && sunUp;

    // Realistic apparent angular diameter scaled for clear sky dome readability
    const sunRadius = Math.max(0.24, Math.min(0.62, (sunAngularDiameterArcmin / 32.0) * 0.36));
    sunSphere.position.copy(sunPos);
    sunSphere.scale.setScalar(sunRadius);
    sunSphere.visible = showSunObj;

    sunGlow.position.copy(sunPos);
    sunGlow.scale.setScalar(sunRadius * 1.4);
    sunGlow.visible = showSunObj;

    sunCorona.position.copy(sunPos);
    sunCorona.scale.setScalar(sunRadius * 5.6);
    sunCorona.visible = showSunObj;

    // Moon exact topocentric position & true Sun-direction phase illumination
    const moonDist = R - 0.9;
    const moonPos = altAzToVec3(lunar.altitudeDeg, lunar.azimuthDeg, moonDist);
    const moonUp = lunar.altitudeDeg > -0.25;
    const showMoonObj = (mode === 'moon' || mode === 'combined') && moonUp;

    // Scale Moon proportional to calculated angular diameter (slightly larger in Moon-only view for crater inspection)
    const baseMoonR = (lunar.angularDiameterArcmin / 31.0) * (mode === 'moon' ? 1.15 : 0.42);
    moonMesh.position.copy(moonPos);
    moonMesh.scale.setScalar(baseMoonR);
    moonMesh.visible = showMoonObj;

    // Rotate Moon near-side gently to face observer while illuminating strictly from true Sun vector
    moonMesh.lookAt(0, 0, 0);
    moonMat.uniforms.uSunDir.value.set(
      lunar.sunDirInSky.x,
      lunar.sunDirInSky.y,
      lunar.sunDirInSky.z
    ).normalize();
    moonMat.uniforms.uEarthshine.value = mode === 'moon' ? 0.036 : 0.015;

    // Sun path arc + key point markers
    const showSunArc = (mode === 'sun' || mode === 'combined') && showTodaySunPath;
    pathLine.visible = showSunArc;
    if (showSunArc) {
      setArcPoints(pathLine, sky.diurnalPath, R - 0.15, false);

      // Mark sunrise, solar noon (peak alt), and sunset along today's arc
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
      if (noonDot.visible) noonDot.position.copy(altAzToVec3(peakPt.altitudeDeg, peakPt.azimuthDeg, R - 0.12));

      sunriseDot.visible = Boolean(srPt);
      if (srPt) sunriseDot.position.copy(altAzToVec3(0.4, srPt.azimuthDeg, R - 0.12));

      sunsetDot.visible = Boolean(ssPt);
      if (ssPt) sunsetDot.position.copy(altAzToVec3(0.4, ssPt.azimuthDeg, R - 0.12));
    } else {
      sunriseDot.visible = false;
      sunsetDot.visible = false;
      noonDot.visible = false;
    }

    // Solstice comparison paths (June & December)
    const showSolPaths = (mode === 'sun' || mode === 'combined') && showSolsticeSunPaths;
    juneSolsticeLine.visible = showSolPaths && Boolean(junePath && junePath.length > 0);
    decSolsticeLine.visible = showSolPaths && Boolean(decPath && decPath.length > 0);
    if (showSolPaths && junePath) setArcPoints(juneSolsticeLine, junePath, R - 0.25, true);
    if (showSolPaths && decPath) setArcPoints(decSolsticeLine, decPath, R - 0.28, true);

    // Moon diurnal path arc
    const showMArc = (mode === 'moon' || mode === 'combined') && showMoonPath;
    moonPathLine.visible = showMArc;
    if (showMArc) {
      setArcPoints(moonPathLine, lunar.diurnalPath, R - 0.2, false);
    }

    applySkyPalette(sky.altitudeDeg, sunPos, mode, showStars);
  };

  // Backward-compatible quick updater for ObservatoryEngine's existing Stand-on-Earth mode
  const updateFromSky = (sky: ObserverSkyData) => {
    const sunPos = altAzToVec3(sky.altitudeDeg, sky.azimuthDeg, R - 0.5);
    const isUp = sky.altitudeDeg > -0.833;
    sunSphere.position.copy(sunPos);
    sunSphere.scale.setScalar(0.42);
    sunSphere.visible = isUp;
    sunGlow.position.copy(sunPos);
    sunGlow.scale.setScalar(0.62);
    sunGlow.visible = isUp;
    sunCorona.position.copy(sunPos);
    sunCorona.scale.setScalar(2.4);
    sunCorona.visible = isUp;
    moonMesh.visible = false;
    pathLine.visible = true;
    setArcPoints(pathLine, sky.diurnalPath, R - 0.15, false);
    applySkyPalette(sky.altitudeDeg, sunPos, 'sun', true);
  };

  const dispose = () => {
    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      const mat = (obj as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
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
    getSunWorldPos: () => sunSphere.position.clone(),
    getMoonWorldPos: () => moonMesh.position.clone(),
    dispose,
  };
}
