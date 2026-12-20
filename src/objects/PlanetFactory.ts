import * as THREE from 'three';
import type { BodyId, QualityLevel } from '../app/types';
import { BODIES, DEG2RAD } from '../app/constants';
import { getEarthTextures, getPlanetTexture, getRingTexture } from '../engine/TextureFactory';
import { loadHighResEarthTextures } from '../engine/EarthTextureLoader';
import {
  createEarthAtmosphereMaterial,
  createEarthCloudMaterial,
  createEarthInnerHazeMaterial,
  createEarthSurfaceMaterial,
} from '../shaders/EarthShaders';
import { createCoronaSpriteMaterial, createSunPhotosphereMaterial } from '../shaders/SunShaders';

/**
 * Generates a realistic multi-spectral starfield with a subtle inclined Milky Way band.
 */
export function createStarField(count = 4200): THREE.Group {
  const group = new THREE.Group();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const spectralPalette = [
    new THREE.Color('#b8d4ff'), // O/B blue-white
    new THREE.Color('#eaf1ff'), // A/F white
    new THREE.Color('#fff7e6'), // G pale yellow
    new THREE.Color('#ffe0b8'), // K warm
    new THREE.Color('#ffd0a3'), // M faint orange
  ];

  // Deterministic PRNG for consistent celestial background
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < count; i++) {
    const inBand = i < count * 0.28;
    const u = rand();
    const v = rand();
    const theta = u * Math.PI * 2;
    let phi = Math.acos(2 * v - 1);

    if (inBand) {
      // Concentrate subtle stars along ~60° inclined galactic plane
      const gauss = (rand() + rand() + rand() - 1.5) * 0.22;
      phi = Math.PI / 2 + gauss;
    }

    const r = 1800 + rand() * 1400;
    let x = r * Math.sin(phi) * Math.cos(theta);
    let y = r * Math.cos(phi);
    let z = r * Math.sin(phi) * Math.sin(theta);

    if (inBand) {
      // Tilt galactic band ~60° relative to ecliptic
      const tilt = 60.2 * DEG2RAD;
      const ny = y * Math.cos(tilt) - z * Math.sin(tilt);
      const nz = y * Math.sin(tilt) + z * Math.cos(tilt);
      y = ny;
      z = nz;
    }

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    const baseCol = spectralPalette[Math.floor(rand() * spectralPalette.length)];
    const brightness = inBand ? 0.35 + rand() * 0.5 : 0.4 + Math.pow(rand(), 2) * 0.6;
    colors[i * 3] = baseCol.r * brightness;
    colors[i * 3 + 1] = baseCol.g * brightness;
    colors[i * 3 + 2] = baseCol.b * brightness;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 2.1,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  group.add(points);
  return group;
}

/**
 * Helper to create a unit-sphere circle line at a given latitude (degrees).
 */
function buildLatitudeCircle(
  latDeg: number,
  radius: number,
  color: number,
  opacity = 0.55,
  segments = 192
): THREE.Line {
  const lat = latDeg * DEG2RAD;
  const ringR = radius * Math.cos(lat);
  const y = radius * Math.sin(lat);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(ringR * Math.cos(t), y, -ringR * Math.sin(t)));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const line = new THREE.Line(geo, mat);
  line.renderOrder = 4;
  return line;
}

function updateLatitudeCircleGeometry(
  line: THREE.Line,
  latDeg: number,
  radius: number,
  segments = 192
): void {
  const clamped = Math.max(-89.9, Math.min(89.9, latDeg));
  const lat = clamped * DEG2RAD;
  const ringR = radius * Math.cos(lat);
  const y = radius * Math.sin(lat);
  const posAttr = line.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count !== segments + 1) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      const t = (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(ringR * Math.cos(t), y, -ringR * Math.sin(t)));
    }
    line.geometry.dispose();
    line.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    return;
  }
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    posAttr.setXYZ(i, ringR * Math.cos(t), y, -ringR * Math.sin(t));
  }
  posAttr.needsUpdate = true;
}

/**
 * Helper to create a unit-sphere meridian semicircle at a given longitude (degrees).
 */
function buildMeridianLine(
  lonDeg: number,
  radius: number,
  color: number,
  opacity = 0.6,
  segments = 72
): THREE.Line {
  const lon = lonDeg * DEG2RAD;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const lat = -Math.PI / 2 + (i / segments) * Math.PI;
    const c = Math.cos(lat);
    pts.push(
      new THREE.Vector3(
        radius * c * Math.cos(lon),
        radius * Math.sin(lat),
        -radius * c * Math.sin(lon)
      )
    );
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  return new THREE.Line(geo, mat);
}

export interface EarthRig {
  root: THREE.Group; // Positioned in scene world space
  tiltGroup: THREE.Group; // Oriented to exact NCP in inertial ecliptic frame (never follows orbit!)
  spinGroup: THREE.Group; // Rotates west-to-east by ERA/GMST
  mesh: THREE.Mesh; // Pickable Earth sphere (radius = 1, scaled on root/scaleGroup)
  scaleGroup: THREE.Group; // Scaled to active ScaleProfile radius
  surfaceMat: THREE.ShaderMaterial;
  cloudMesh: THREE.Mesh;
  cloudMat: THREE.ShaderMaterial;
  atmoMesh: THREE.Mesh;
  atmoMat: THREE.ShaderMaterial;
  innerHazeMesh: THREE.Mesh;
  innerHazeMat: THREE.ShaderMaterial;
  equatorGroup: THREE.Group;
  tropicsGroup: THREE.Group;
  polarCirclesGroup: THREE.Group;
  gridGroup: THREE.Group;
  meridianGroup: THREE.Group;
  equatorialPlane: THREE.Mesh;
  axisGroup: THREE.Group;
  rotationArrowGroup: THREE.Group;
  rotationArrowTipLocal: THREE.Vector3;
  normalAndArcGroup: THREE.Group;
  angleArcLine: THREE.Line;
  angleArcMesh: THREE.Mesh;
  tiltArcMidLocal: THREE.Vector3;
  observerPin: THREE.Group;
  subsolarPin: THREE.Group;
  eclipseRayGroup: THREE.Group;
  highlightedLatLine: THREE.Line;
  subsolarLatLine: THREE.Line;
  localEclipticRing: THREE.Group;
  sunlightVectorGroup: THREE.Group;
  updateTiltArc: (obliquityDeg: number, ncpThree: THREE.Vector3) => void;
  updateReferenceCircles: (obliquityDeg: number) => void;
  updateHighlightedLat: (latDeg: number | null) => void;
  updateSubsolarLat: (latDeg: number) => void;
}

export function createEarthRig(quality: QualityLevel, maxAniso: number): EarthRig {
  const segs = quality === 'low' ? 64 : quality === 'medium' ? 96 : 128;
  const latSegs = Math.round(segs * 0.75);
  const textures = getEarthTextures(quality, maxAniso);

  const root = new THREE.Group();
  const scaleGroup = new THREE.Group();
  root.add(scaleGroup);

  const tiltGroup = new THREE.Group();
  scaleGroup.add(tiltGroup);

  const spinGroup = new THREE.Group();
  tiltGroup.add(spinGroup);

  // Main Earth sphere — high-resolution smooth tessellation with zero polygon facets
  const earthGeo = new THREE.SphereGeometry(1, segs, latSegs);
  const surfaceMat = createEarthSurfaceMaterial({
    dayMap: textures.dayMap,
    nightMap: textures.nightMap,
    specularMap: textures.specularMap,
    cloudMap: textures.cloudMap,
  });
  const mesh = new THREE.Mesh(earthGeo, surfaceMat);
  mesh.renderOrder = 0;
  mesh.userData = { bodyId: 'earth' as BodyId };
  spinGroup.add(mesh);

  // Thin natural troposphere cloud layer closely hugging Earth's surface
  const cloudGeo = new THREE.SphereGeometry(1.0075, segs, latSegs);
  const cloudMat = createEarthCloudMaterial(textures.cloudMap);
  const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
  cloudMesh.renderOrder = 1;
  spinGroup.add(cloudMesh);

  // Subtle inner forward-scattering horizon haze (aerial perspective veil)
  const innerHazeGeo = new THREE.SphereGeometry(1.009, 96, 72);
  const innerHazeMat = createEarthInnerHazeMaterial();
  const innerHazeMesh = new THREE.Mesh(innerHazeGeo, innerHazeMat);
  innerHazeMesh.renderOrder = 2;
  spinGroup.add(innerHazeMesh);

  // Tight, photographic outer Rayleigh + Mie atmospheric limb halo
  const atmoGeo = new THREE.SphereGeometry(1.055, 96, 72);
  const atmoMat = createEarthAtmosphereMaterial();
  const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
  atmoMesh.renderOrder = 3;
  spinGroup.add(atmoMesh);

  // Seamlessly upgrade to authentic locally hosted 4K NASA Blue Marble maps
  void loadHighResEarthTextures(maxAniso).then((nasa) => {
    if (!nasa) return;
    surfaceMat.uniforms.uDayMap.value = nasa.dayMap;
    surfaceMat.uniforms.uNightMap.value = nasa.nightMap;
    surfaceMat.uniforms.uWaterMap.value = nasa.waterMap;
    surfaceMat.uniforms.uNormalMap.value = nasa.normalMap;
    surfaceMat.uniforms.uBumpMap.value = nasa.bumpMap;
    surfaceMat.uniforms.uCloudMap.value = nasa.cloudMap;
    surfaceMat.uniforms.uUseRealMaps.value = 1.0;
    surfaceMat.needsUpdate = true;

    cloudMat.uniforms.uCloudMap.value = nasa.cloudMap;
    cloudMat.needsUpdate = true;
  });

  // Five essential astronomical reference circles (attached to spinGroup so they rotate with Earth)
  const circleRadius = 1.0105;
  const equatorGroup = new THREE.Group();
  equatorGroup.add(buildLatitudeCircle(0, circleRadius, 0x7dd3fc, 0.58)); // Equator (0°)
  spinGroup.add(equatorGroup);

  const tropicsGroup = new THREE.Group();
  const tropicCancerLine = buildLatitudeCircle(23.44, circleRadius, 0xe8b85a, 0.50);
  const tropicCapricornLine = buildLatitudeCircle(-23.44, circleRadius, 0xe8b85a, 0.50);
  tropicsGroup.add(tropicCancerLine, tropicCapricornLine);
  spinGroup.add(tropicsGroup);

  const polarCirclesGroup = new THREE.Group();
  const arcticCircleLine = buildLatitudeCircle(66.56, circleRadius, 0x93c5fd, 0.46);
  const antarcticCircleLine = buildLatitudeCircle(-66.56, circleRadius, 0x93c5fd, 0.46);
  polarCirclesGroup.add(arcticCircleLine, antarcticCircleLine);
  spinGroup.add(polarCirclesGroup);

  const gridGroup = new THREE.Group();
  for (const lat of [-60, -30, 30, 60]) {
    gridGroup.add(buildLatitudeCircle(lat, 1.014, 0x64748b, 0.24, 96));
  }
  for (let lon = -150; lon <= 180; lon += 30) {
    if (lon === 0 || lon === 180) continue;
    gridGroup.add(buildMeridianLine(lon, 1.014, 0x64748b, 0.2, 48));
  }
  spinGroup.add(gridGroup);

  const meridianGroup = new THREE.Group();
  meridianGroup.add(buildMeridianLine(0, 1.017, 0x22d3ee, 0.78)); // Prime Meridian
  meridianGroup.add(buildMeridianLine(180, 1.017, 0xa855f7, 0.6)); // International Date Line
  spinGroup.add(meridianGroup);

  // Equatorial plane disc (translucent subtle reference ring attached to tiltGroup)
  const eqPlaneGeo = new THREE.RingGeometry(1.04, 1.85, 96);
  const eqPlaneMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const equatorialPlane = new THREE.Mesh(eqPlaneGeo, eqPlaneMat);
  equatorialPlane.rotation.x = -Math.PI / 2;
  tiltGroup.add(equatorialPlane);

  // Earth's Rotational Axis (clean thin line passing through Earth's center, extending beyond both poles)
  const axisGroup = new THREE.Group();
  const axisPts = [new THREE.Vector3(0, -1.86, 0), new THREE.Vector3(0, 1.96, 0)];
  const axisLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(axisPts),
    new THREE.LineBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.90,
      depthWrite: false,
    })
  );
  axisGroup.add(axisLine);

  const northCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.048, 0.16, 16),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
  );
  northCone.position.set(0, 2.02, 0);
  axisGroup.add(northCone);

  const southCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.038, 0.13, 16),
    new THREE.MeshBasicMaterial({ color: 0x94a3b8 })
  );
  southCone.rotation.z = Math.PI;
  southCone.position.set(0, -1.91, 0);
  axisGroup.add(southCone);
  tiltGroup.add(axisGroup);

  // Subtle curved equatorial arrow showing Earth's WEST → EAST axial rotation
  // Attached to tiltGroup (fixed to tilted equatorial plane, independent of surface spin).
  // Increasing angle `a` sweeps from +Z (west/left) across +X toward -Z (east/right).
  const rotationArrowGroup = new THREE.Group();
  const rotArcPts: THREE.Vector3[] = [];
  const rotR = 1.24;
  const startA = -0.78;
  const endA = 0.78;
  for (let i = 0; i <= 40; i++) {
    const a = startA + (i / 40) * (endA - startA);
    rotArcPts.push(new THREE.Vector3(rotR * Math.cos(a), 0, -rotR * Math.sin(a)));
  }
  const rotArcLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(rotArcPts),
    new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    })
  );
  rotArcLine.renderOrder = 4;
  rotationArrowGroup.add(rotArcLine);

  const arrowHead = new THREE.Mesh(
    new THREE.ConeGeometry(0.036, 0.11, 14),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
  );
  const endPt = rotArcPts[rotArcPts.length - 1];
  const prevPt = rotArcPts[rotArcPts.length - 2];
  arrowHead.position.copy(endPt);
  const tangent = endPt.clone().sub(prevPt).normalize();
  arrowHead.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
  arrowHead.renderOrder = 4;
  rotationArrowGroup.add(arrowHead);
  const rotationArrowTipLocal = endPt.clone().addScaledVector(tangent, 0.08);
  tiltGroup.add(rotationArrowGroup);

  // Ecliptic Normal (vertical +Y in scaleGroup) + Dynamic Obliquity Angle Arc
  const normalAndArcGroup = new THREE.Group();
  const eclNormalPts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1.92, 0)];
  const eclNormalLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(eclNormalPts),
    new THREE.LineDashedMaterial({ color: 0xf59e0b, dashSize: 0.08, gapSize: 0.06, transparent: true, opacity: 0.78 })
  );
  eclNormalLine.computeLineDistances();
  normalAndArcGroup.add(eclNormalLine);

  const angleArcLine = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.95 })
  );
  normalAndArcGroup.add(angleArcLine);

  const angleArcMesh = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
  );
  normalAndArcGroup.add(angleArcMesh);
  scaleGroup.add(normalAndArcGroup);
  const tiltArcMidLocal = new THREE.Vector3(0, 1.56, -0.32);

  // Observer geographic location pin (attached to spinGroup)
  const observerPin = new THREE.Group();
  const pinStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.22, 8),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e })
  );
  pinStem.position.y = 0.11;
  const pinHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xfb7185 })
  );
  pinHead.position.y = 0.23;
  observerPin.add(pinStem, pinHead);
  spinGroup.add(observerPin);

  // Live Subsolar Point marker: small bright core, subtle tangent ring, thin vertical zenith ray
  // Oriented in scaleGroup from origin so local +Y aligns with Earth → Sun unit vector.
  const subsolarPin = new THREE.Group();
  const subsolarCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.017, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff6cf, depthWrite: false })
  );
  subsolarCore.position.set(0, 1.012, 0);
  subsolarCore.renderOrder = 5;

  const subsolarRingGeo = new THREE.RingGeometry(0.036, 0.044, 48);
  subsolarRingGeo.rotateX(-Math.PI / 2);
  const subsolarRing = new THREE.Mesh(
    subsolarRingGeo,
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  subsolarRing.position.set(0, 1.0125, 0);
  subsolarRing.renderOrder = 5;

  const zenithRayGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 1.012, 0),
    new THREE.Vector3(0, 1.16, 0),
  ]);
  const zenithRay = new THREE.Line(
    zenithRayGeo,
    new THREE.LineBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    })
  );
  zenithRay.renderOrder = 5;

  subsolarPin.add(subsolarCore, subsolarRing, zenithRay);
  scaleGroup.add(subsolarPin);

  const eclipseRayGroup = new THREE.Group();
  scaleGroup.add(eclipseRayGroup);

  // Interactive highlighted latitude parallel (clicked from Daylight vs Latitude graph)
  const highlightedLatLine = buildLatitudeCircle(0, 1.0155, 0x22d3ee, 0.96, 220);
  highlightedLatLine.visible = false;
  highlightedLatLine.renderOrder = 6;
  spinGroup.add(highlightedLatLine);

  // Subsolar latitude parallel (exact declination latitude where overhead Sun passes)
  const subsolarLatLine = buildLatitudeCircle(0, 1.013, 0xfbbf24, 0.65, 192);
  subsolarLatLine.visible = false;
  subsolarLatLine.renderOrder = 5;
  spinGroup.add(subsolarLatLine);

  // Local Ecliptic Plane ring around Earth (for isolated Daylight Visualization mode)
  const localEclipticRing = new THREE.Group();
  const eclRingDisc = new THREE.Mesh(
    new THREE.RingGeometry(1.42, 2.15, 128),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    })
  );
  eclRingDisc.rotation.x = -Math.PI / 2;
  const eclOuterPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 128; i++) {
    const a = (i / 128) * Math.PI * 2;
    eclOuterPts.push(new THREE.Vector3(Math.cos(a) * 2.15, 0, Math.sin(a) * 2.15));
  }
  const eclOuterLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(eclOuterPts),
    new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.36, depthWrite: false })
  );
  localEclipticRing.add(eclRingDisc, eclOuterLine);
  localEclipticRing.visible = false;
  scaleGroup.add(localEclipticRing);

  // Parallel incoming sunlight rays pointing FROM Sun direction TOWARD Earth (-Y when aligned to sunDirVec)
  const sunlightVectorGroup = new THREE.Group();
  const rayOffsets = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.48, 0, 0),
    new THREE.Vector3(-0.48, 0, 0),
  ];
  for (let idx = 0; idx < rayOffsets.length; idx++) {
    const off = rayOffsets[idx];
    const startY = idx === 0 ? 2.18 : 1.98;
    const endY = idx === 0 ? 1.24 : 1.18;
    const shaft = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(off.x, startY, off.z),
        new THREE.Vector3(off.x, endY + 0.06, off.z),
      ]),
      new THREE.LineBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: idx === 0 ? 0.85 : 0.48,
        depthWrite: false,
      })
    );
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(idx === 0 ? 0.038 : 0.028, idx === 0 ? 0.11 : 0.085, 14),
      new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: idx === 0 ? 0.92 : 0.65,
        depthWrite: false,
      })
    );
    tip.rotation.z = Math.PI; // points toward -Y (into Earth)
    tip.position.set(off.x, endY, off.z);
    sunlightVectorGroup.add(shaft, tip);
  }
  sunlightVectorGroup.visible = false;
  scaleGroup.add(sunlightVectorGroup);

  const updateTiltArc = (obliquityDeg: number, ncpThree: THREE.Vector3) => {
    const up = new THREE.Vector3(0, 1, 0);
    const n = ncpThree.clone().normalize();
    const angleRad = Math.min(Math.PI, Math.max(0.001, obliquityDeg * DEG2RAD));
    const arcR = 1.42;

    const pts: THREE.Vector3[] = [];
    const triVerts: number[] = [];
    const steps = 24;

    // Interpolate great circle arc between ecliptic normal (up) and NCP (n)
    let axis = up.clone().cross(n);
    if (axis.lengthSq() < 1e-6) axis = new THREE.Vector3(1, 0, 0);
    axis.normalize();

    const q = new THREE.Quaternion();
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * angleRad;
      q.setFromAxisAngle(axis, t);
      const p = up.clone().applyQuaternion(q).multiplyScalar(arcR);
      pts.push(p);
      if (i > 0) {
        const prev = pts[i - 1];
        triVerts.push(0, 0, 0, prev.x, prev.y, prev.z, p.x, p.y, p.z);
      }
    }
    angleArcLine.geometry.dispose();
    angleArcLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);

    angleArcMesh.geometry.dispose();
    const wedgeGeo = new THREE.BufferGeometry();
    wedgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(triVerts, 3));
    wedgeGeo.computeVertexNormals();
    angleArcMesh.geometry = wedgeGeo;

    // Store midpoint just outside arc for clean dynamic "AXIAL TILT: 23.44°" label placement
    q.setFromAxisAngle(axis, angleRad * 0.5);
    tiltArcMidLocal.copy(up).applyQuaternion(q).multiplyScalar(arcR + 0.14);
  };

  let lastCircleObl = 23.44;
  const updateReferenceCircles = (obliquityDeg: number) => {
    const safeObl = Math.max(0.05, Math.min(89.9, Math.abs(obliquityDeg)));
    if (Math.abs(safeObl - lastCircleObl) < 0.0005) return;
    lastCircleObl = safeObl;
    updateLatitudeCircleGeometry(tropicCancerLine, safeObl, circleRadius);
    updateLatitudeCircleGeometry(tropicCapricornLine, -safeObl, circleRadius);
    updateLatitudeCircleGeometry(arcticCircleLine, 90 - safeObl, circleRadius);
    updateLatitudeCircleGeometry(antarcticCircleLine, -(90 - safeObl), circleRadius);
  };

  let lastHighlightLat = NaN;
  const updateHighlightedLat = (latDeg: number | null) => {
    if (latDeg === null) {
      highlightedLatLine.visible = false;
      lastHighlightLat = NaN;
      return;
    }
    highlightedLatLine.visible = true;
    if (Math.abs(latDeg - lastHighlightLat) < 0.02) return;
    lastHighlightLat = latDeg;
    updateLatitudeCircleGeometry(highlightedLatLine, latDeg, 1.0155, 220);
  };

  let lastSubsolarLat = NaN;
  const updateSubsolarLat = (latDeg: number) => {
    if (Math.abs(latDeg - lastSubsolarLat) < 0.01) return;
    lastSubsolarLat = latDeg;
    updateLatitudeCircleGeometry(subsolarLatLine, latDeg, 1.013, 192);
  };

  return {
    root,
    tiltGroup,
    spinGroup,
    mesh,
    scaleGroup,
    surfaceMat,
    cloudMesh,
    cloudMat,
    atmoMesh,
    atmoMat,
    innerHazeMesh,
    innerHazeMat,
    equatorGroup,
    tropicsGroup,
    polarCirclesGroup,
    gridGroup,
    meridianGroup,
    equatorialPlane,
    axisGroup,
    rotationArrowGroup,
    rotationArrowTipLocal,
    normalAndArcGroup,
    angleArcLine,
    angleArcMesh,
    tiltArcMidLocal,
    observerPin,
    subsolarPin,
    eclipseRayGroup,
    highlightedLatLine,
    subsolarLatLine,
    localEclipticRing,
    sunlightVectorGroup,
    updateTiltArc,
    updateReferenceCircles,
    updateHighlightedLat,
    updateSubsolarLat,
  };
}

export interface SunRig {
  root: THREE.Group;
  mesh: THREE.Mesh;
  photosphereMat: THREE.ShaderMaterial;
  corona: THREE.Sprite;
  light: THREE.PointLight;
}

export function createSunRig(): SunRig {
  const root = new THREE.Group();
  const photosphereMat = createSunPhotosphereMaterial();
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 36), photosphereMat);
  mesh.userData = { bodyId: 'sun' as BodyId };
  root.add(mesh);

  const coronaMat = createCoronaSpriteMaterial();
  const corona = new THREE.Sprite(coronaMat);
  corona.scale.set(4.6, 4.6, 1);
  root.add(corona);

  // Primary solar point light for illuminating Moon & outer planets physically from Sun
  const light = new THREE.PointLight(0xfff4e0, 2.8, 0, 0);
  root.add(light);

  return { root, mesh, photosphereMat, corona, light };
}

export interface SimplePlanetRig {
  id: BodyId;
  root: THREE.Group;
  tiltGroup: THREE.Group;
  mesh: THREE.Mesh;
  ringMesh?: THREE.Mesh;
}

export function createPlanetRig(id: BodyId, maxAniso: number): SimplePlanetRig {
  const data = BODIES[id];
  const root = new THREE.Group();
  const tiltGroup = new THREE.Group();
  tiltGroup.rotation.x = -data.axialTiltDeg * DEG2RAD;
  root.add(tiltGroup);

  const tex = getPlanetTexture(id, maxAniso);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: id === 'moon' || id === 'mercury' ? 0.92 : id === 'mars' ? 0.85 : 0.72,
    metalness: 0.04,
  });
  const segs = id === 'jupiter' || id === 'saturn' || id === 'moon' ? 40 : 28;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, segs, Math.round(segs * 0.75)), mat);
  mesh.userData = { bodyId: id };
  tiltGroup.add(mesh);

  let ringMesh: THREE.Mesh | undefined;
  if (data.hasRings && data.ringInnerFactor && data.ringOuterFactor) {
    const rGeo = new THREE.RingGeometry(data.ringInnerFactor, data.ringOuterFactor, 96);
    // Map radial UVs [0..1] from inner to outer edge
    const pos = rGeo.attributes.position;
    const uv = rGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const dist = Math.hypot(x, y);
      const t = (dist - data.ringInnerFactor) / (data.ringOuterFactor - data.ringInnerFactor);
      uv.setXY(i, t, 0.5);
    }
    const rMat = new THREE.MeshBasicMaterial({
      map: getRingTexture(id === 'saturn'),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: id === 'saturn' ? 0.88 : 0.55,
      depthWrite: false,
    });
    ringMesh = new THREE.Mesh(rGeo, rMat);
    ringMesh.rotation.x = -Math.PI / 2;
    tiltGroup.add(ringMesh);
  }

  return { id, root, tiltGroup, mesh, ringMesh };
}
