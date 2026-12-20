import * as THREE from 'three';
import type { BodyId, QualityLevel } from '../app/types';
import { MAJOR_CITY_LIGHTS, MOUNTAIN_RIDGES, WORLD_LANDMASSES } from '../data/worldCoastlines';

export interface EarthTextureSet {
  dayMap: THREE.CanvasTexture;
  nightMap: THREE.CanvasTexture;
  specularMap: THREE.CanvasTexture;
  cloudMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

// Fast deterministic hash & smooth value noise for seamless organic detail
function hash2(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return h - Math.floor(h);
}

function vnoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * vnoise(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return value;
}

function wrapLonToX(lonDeg: number, w: number): number {
  return ((lonDeg + 180) / 360) * w;
}

function latToY(latDeg: number, h: number): number {
  return ((90 - latDeg) / 180) * h;
}

function configureTex(tex: THREE.CanvasTexture, isColor: boolean, maxAniso: number): THREE.CanvasTexture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

const textureCache = new Map<string, THREE.CanvasTexture>();
let earthSetCache: EarthTextureSet | null = null;
let cachedQuality: QualityLevel | null = null;

/**
 * Generates high-detail procedural equirectangular Earth textures using
 * real-world continent coastlines, mountain ridges, biome shading, ocean bathymetry,
 * polar ice caps, nighttime metropolitan city lights, specular mask, and swirling clouds.
 * Zero external image URLs — guaranteed offline & 404-free.
 */
export function getEarthTextures(quality: QualityLevel, maxAniso = 4): EarthTextureSet {
  if (earthSetCache && cachedQuality === quality) return earthSetCache;

  const w = quality === 'low' ? 512 : quality === 'medium' ? 1024 : 1536;
  const h = w / 2;

  // 1. Rasterize land mask canvas
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mctx = maskCanvas.getContext('2d')!;
  mctx.fillStyle = '#000000';
  mctx.fillRect(0, 0, w, h);
  mctx.fillStyle = '#ffffff';
  mctx.strokeStyle = '#ffffff';
  mctx.lineWidth = Math.max(1.5, w / 420);
  mctx.lineJoin = 'round';

  for (const poly of WORLD_LANDMASSES) {
    mctx.beginPath();
    poly.forEach(([lon, lat], i) => {
      const x = wrapLonToX(lon, w);
      const y = latToY(lat, h);
      if (i === 0) mctx.moveTo(x, y);
      else mctx.lineTo(x, y);
    });
    mctx.closePath();
    mctx.fill();
    mctx.stroke();
  }

  // Soft coastal blur pass for natural continental shelves / bathymetry
  const shelfCanvas = document.createElement('canvas');
  shelfCanvas.width = w;
  shelfCanvas.height = h;
  const sctx = shelfCanvas.getContext('2d')!;
  sctx.filter = `blur(${Math.max(4, Math.round(w / 140))}px)`;
  sctx.drawImage(maskCanvas, 0, 0);
  sctx.filter = 'none';

  const maskData = mctx.getImageData(0, 0, w, h).data;
  const shelfData = sctx.getImageData(0, 0, w, h).data;

  // 2. Day albedo, specular mask, and bump map
  const dayCanvas = document.createElement('canvas');
  dayCanvas.width = w;
  dayCanvas.height = h;
  const dctx = dayCanvas.getContext('2d')!;
  const dayImg = dctx.createImageData(w, h);

  const specCanvas = document.createElement('canvas');
  specCanvas.width = w;
  specCanvas.height = h;
  const spctx = specCanvas.getContext('2d')!;
  const specImg = spctx.createImageData(w, h);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext('2d')!;
  const bumpImg = bctx.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    const lat = 90 - (y / h) * 180;
    const absLat = Math.abs(lat);
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const lon = (x / w) * 360 - 180;
      const landVal = maskData[idx] / 255;
      const shelfVal = shelfData[idx] / 255;

      // Seamless periodic longitude sampling for noise
      const ang = (x / w) * Math.PI * 2;
      const nx = Math.cos(ang) * 2.5 + 10;
      const ny = Math.sin(ang) * 2.5 + 10;
      const detail = fbm(nx + (y / h) * 3.1, ny + (y / h) * 4.7, 4);
      const micro = fbm((x / w) * 18, (y / h) * 9, 3);

      // Mountain ridge proximity
      let mtn = 0;
      for (let i = 0; i < MOUNTAIN_RIDGES.length; i++) {
        const [mlon, mlat, mrad, mh] = MOUNTAIN_RIDGES[i];
        const d = Math.hypot((lon - mlon) * Math.cos((mlat * Math.PI) / 180), lat - mlat);
        if (d < mrad) {
          mtn = Math.max(mtn, mh * (1 - d / mrad));
        }
      }

      if (landVal > 0.45) {
        // Biome determination by latitude, longitude, and elevation noise
        const elev = Math.min(1, detail * 0.55 + micro * 0.25 + mtn * 0.85);
        let r = 56, g = 96, b = 52; // temperate forest

        // Arid belt (Sahara, Arabia, Australia, SW USA, Central Asia)
        const inSahara = lat > 14 && lat < 33 && lon > -17 && lon < 60;
        const inOutback = lat < -18 && lat > -32 && lon > 116 && lon < 144;
        const inGobi = lat > 36 && lat < 47 && lon > 75 && lon < 116;
        const inSWUS = lat > 24 && lat < 38 && lon > -118 && lon < -100;
        const isDesert = inSahara || inOutback || inGobi || inSWUS;

        if (absLat < 14 && !inOutback) {
          // Equatorial rainforest
          r = 28 + micro * 22;
          g = 78 + micro * 32;
          b = 36 + micro * 16;
        } else if (isDesert) {
          // Desert ochre / sandstone
          r = 178 + (detail - 0.5) * 42;
          g = 148 + (detail - 0.5) * 34;
          b = 104 + (detail - 0.5) * 28;
        } else if (absLat > 52) {
          // Boreal / tundra
          r = 82 + micro * 30;
          g = 94 + micro * 26;
          b = 70 + micro * 22;
        } else {
          // Temperate plains / forest blend
          r = 58 + detail * 48 + micro * 16;
          g = 96 + detail * 28 + micro * 18;
          b = 48 + detail * 22;
        }

        // Mountain rock / alpine snow
        if (mtn > 0.25) {
          const mt = Math.min(1, (mtn - 0.25) / 0.55);
          r = r * (1 - mt) + (116 + micro * 30) * mt;
          g = g * (1 - mt) + (108 + micro * 28) * mt;
          b = b * (1 - mt) + (98 + micro * 26) * mt;
          if (mtn > 0.62) {
            const st = Math.min(1, (mtn - 0.62) / 0.25);
            r = r * (1 - st) + 225 * st;
            g = g * (1 - st) + 232 * st;
            b = b * (1 - st) + 238 * st;
          }
        }

        // Polar ice sheets (Antarctica & Greenland & high Arctic)
        const greenlandIce = lat > 61 && lon > -64 && lon < -18;
        if (absLat > 68 + detail * 4 || greenlandIce) {
          const iceBlend = greenlandIce ? 0.92 : Math.min(1, (absLat - 66) / 6);
          r = r * (1 - iceBlend) + (214 + micro * 20) * iceBlend;
          g = g * (1 - iceBlend) + (224 + micro * 18) * iceBlend;
          b = b * (1 - iceBlend) + (234 + micro * 14) * iceBlend;
        }

        dayImg.data[idx] = Math.min(255, Math.max(0, r));
        dayImg.data[idx + 1] = Math.min(255, Math.max(0, g));
        dayImg.data[idx + 2] = Math.min(255, Math.max(0, b));
        dayImg.data[idx + 3] = 255;

        // Land = low specular
        specImg.data[idx] = specImg.data[idx + 1] = specImg.data[idx + 2] = greenlandIce || absLat > 70 ? 45 : 15;
        specImg.data[idx + 3] = 255;

        const bv = Math.min(255, Math.round(128 + elev * 127));
        bumpImg.data[idx] = bumpImg.data[idx + 1] = bumpImg.data[idx + 2] = bv;
        bumpImg.data[idx + 3] = 255;
      } else {
        // Ocean bathymetry: coastal cyan-blue shelf -> deep abyssal navy
        const shallow = Math.min(1, shelfVal * 2.1);
        const bathy = fbm((x / w) * 8, (y / h) * 4, 3);
        let r = 8 + shallow * 16 + bathy * 6;
        let g = 28 + shallow * 58 + bathy * 12;
        let b = 68 + shallow * 64 + bathy * 20;

        // Arctic sea ice edge near ±81°
        if (absLat > 81 + (detail - 0.5) * 4) {
          r = 185;
          g = 205;
          b = 222;
        }

        dayImg.data[idx] = Math.min(255, Math.max(0, r));
        dayImg.data[idx + 1] = Math.min(255, Math.max(0, g));
        dayImg.data[idx + 2] = Math.min(255, Math.max(0, b));
        dayImg.data[idx + 3] = 255;

        specImg.data[idx] = specImg.data[idx + 1] = specImg.data[idx + 2] = absLat > 81 ? 30 : 230;
        specImg.data[idx + 3] = 255;

        bumpImg.data[idx] = bumpImg.data[idx + 1] = bumpImg.data[idx + 2] = 110;
        bumpImg.data[idx + 3] = 255;
      }
    }
  }
  dctx.putImageData(dayImg, 0, 0);
  spctx.putImageData(specImg, 0, 0);
  bctx.putImageData(bumpImg, 0, 0);

  // 3. Night city lights placed at real world metropolitan coordinates
  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = w;
  nightCanvas.height = h;
  const nctx = nightCanvas.getContext('2d')!;
  nctx.fillStyle = '#000000';
  nctx.fillRect(0, 0, w, h);

  for (const [lon, lat, intensity] of MAJOR_CITY_LIGHTS) {
    const cx = wrapLonToX(lon, w);
    const cy = latToY(lat, h);
    const rad = (w / 110) * (0.65 + intensity * 0.75);
    const grad = nctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    grad.addColorStop(0, `rgba(255, 224, 155, ${intensity})`);
    grad.addColorStop(0.35, `rgba(255, 178, 86, ${intensity * 0.65})`);
    grad.addColorStop(1, 'rgba(255, 140, 40, 0)');
    nctx.fillStyle = grad;
    nctx.beginPath();
    nctx.arc(cx, cy, rad, 0, Math.PI * 2);
    nctx.fill();

    // Fine satellite-city pinpoints around metropolitan core
    const subCount = Math.round(intensity * 10);
    for (let s = 0; s < subCount; s++) {
      const a = hash2(lon + s * 3.1, lat) * Math.PI * 2;
      const dist = (0.3 + hash2(lat, lon + s * 7.3) * 1.45) * rad;
      nctx.fillStyle = `rgba(255, 210, 130, ${0.35 + hash2(s, lon) * 0.5})`;
      nctx.fillRect(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist * 0.7, 1.5, 1.5);
    }
  }

  // 4. Procedural global cloud layer
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = w;
  cloudCanvas.height = h;
  const cctx = cloudCanvas.getContext('2d')!;
  const cloudImg = cctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const v = y / h;
    const lat = 90 - v * 180;
    // ITCZ & mid-latitude storm track bias
    const bandBias =
      Math.exp(-Math.pow((Math.abs(lat) - 52) / 14, 2)) * 0.22 +
      Math.exp(-Math.pow(lat / 10, 2)) * 0.14;

    for (let x = 0; x < w; x++) {
      const u = x / w;
      const ang = u * Math.PI * 2;
      const swirl = Math.sin(v * Math.PI * 6 + fbm(Math.cos(ang) * 2 + 5, Math.sin(ang) * 2 + v * 5, 3) * 4) * 0.08;
      const n = fbm(Math.cos(ang) * 3.2 + 12 + swirl * 4, Math.sin(ang) * 3.2 + v * 6.5, 4);
      const density = Math.max(0, Math.min(1, (n + bandBias - 0.52) * 2.7));
      const idx = (y * w + x) * 4;
      cloudImg.data[idx] = 242;
      cloudImg.data[idx + 1] = 246;
      cloudImg.data[idx + 2] = 252;
      cloudImg.data[idx + 3] = Math.round(density * 220);
    }
  }
  cctx.putImageData(cloudImg, 0, 0);

  earthSetCache = {
    dayMap: configureTex(new THREE.CanvasTexture(dayCanvas), true, maxAniso),
    nightMap: configureTex(new THREE.CanvasTexture(nightCanvas), true, maxAniso),
    specularMap: configureTex(new THREE.CanvasTexture(specCanvas), false, maxAniso),
    cloudMap: configureTex(new THREE.CanvasTexture(cloudCanvas), true, maxAniso),
    bumpMap: configureTex(new THREE.CanvasTexture(bumpCanvas), false, maxAniso),
  };
  cachedQuality = quality;
  return earthSetCache;
}

/**
 * Generates recognizable procedural equirectangular textures for all other Solar System bodies.
 */
export function getPlanetTexture(id: BodyId, maxAniso = 4): THREE.CanvasTexture {
  const key = `planet-${id}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = id === 'jupiter' || id === 'saturn' ? 1024 : 512;
  const h = w / 2;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    const lat = 90 - v * 180;
    const absLat = Math.abs(lat);
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const ang = u * Math.PI * 2;
      const cx = Math.cos(ang);
      const sx = Math.sin(ang);
      const n1 = fbm(cx * 3 + 4, sx * 3 + v * 6, 4);
      const n2 = fbm(cx * 7 + 15, sx * 7 + v * 14, 3);
      let r = 180, g = 180, b = 180;

      if (id === 'moon') {
        // Lunar highlands + dark basaltic maria
        const maria = Math.max(0, n1 - 0.50) * 2.2;
        const base = 165 + (n2 - 0.5) * 45 - maria * 95;
        r = base;
        g = base * 0.99;
        b = base * 0.96;
      } else if (id === 'mercury') {
        const base = 128 + (n1 - 0.5) * 58 + (n2 - 0.5) * 28;
        r = base * 1.02;
        g = base * 0.98;
        b = base * 0.94;
      } else if (id === 'venus') {
        const band = Math.sin(v * Math.PI * 10 + n1 * 4) * 0.5 + 0.5;
        r = 205 + band * 34;
        g = 172 + band * 32;
        b = 112 + band * 24;
      } else if (id === 'mars') {
        const dark = Math.max(0, n1 - 0.54) * 2.0;
        r = 188 + (n2 - 0.5) * 38 - dark * 70;
        g = 98 + (n2 - 0.5) * 28 - dark * 42;
        b = 64 + (n2 - 0.5) * 22 - dark * 24;
        if (absLat > 81 + (n1 - 0.5) * 4) {
          r = 232; g = 226; b = 220; // polar ice cap
        }
      } else if (id === 'jupiter') {
        const band = Math.sin(v * Math.PI * 14 + n1 * 1.8);
        const fine = Math.sin(v * Math.PI * 34 + n2 * 2.2) * 0.35;
        const t = band * 0.5 + fine + 0.5;
        r = 168 + t * 62;
        g = 132 + t * 60;
        b = 98 + t * 52;
        // Great Red Spot near -22° lat
        const dl = Math.hypot((u - 0.32) * 2.2, (v - 0.62) * 5.2);
        if (dl < 0.14) {
          const spot = 1 - dl / 0.14;
          r = r * (1 - spot) + 196 * spot;
          g = g * (1 - spot) + 88 * spot;
          b = b * (1 - spot) + 64 * spot;
        }
      } else if (id === 'saturn') {
        const band = Math.sin(v * Math.PI * 16 + n1 * 0.8) * 0.5 + 0.5;
        r = 196 + band * 34 + (n2 - 0.5) * 14;
        g = 176 + band * 30 + (n2 - 0.5) * 12;
        b = 130 + band * 26 + (n2 - 0.5) * 10;
      } else if (id === 'uranus') {
        const band = Math.sin(v * Math.PI * 8 + n1 * 0.5) * 0.5 + 0.5;
        r = 136 + band * 26;
        g = 204 + band * 22;
        b = 216 + band * 20;
      } else if (id === 'neptune') {
        const band = Math.sin(v * Math.PI * 10 + n1 * 1.4) * 0.5 + 0.5;
        r = 46 + band * 28;
        g = 88 + band * 44;
        b = 198 + band * 42;
      } else if (id === 'pluto') {
        const base = 152 + (n1 - 0.5) * 65;
        r = base * 1.06;
        g = base * 0.96;
        b = base * 0.84;
        // Tombaugh Regio bright icy heart approximation
        const heart = Math.hypot((u - 0.52) * 3.0, (v - 0.55) * 3.5);
        if (heart < 0.25) {
          const blend = 1 - heart / 0.25;
          r = r * (1 - blend) + 225 * blend;
          g = g * (1 - blend) + 218 * blend;
          b = b * (1 - blend) + 206 * blend;
        }
      }

      const idx = (y * w + x) * 4;
      img.data[idx] = Math.min(255, Math.max(0, r));
      img.data[idx + 1] = Math.min(255, Math.max(0, g));
      img.data[idx + 2] = Math.min(255, Math.max(0, b));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Add subtle sharp impact craters on Moon & Mercury
  if (id === 'moon' || id === 'mercury') {
    const count = id === 'moon' ? 90 : 120;
    for (let i = 0; i < count; i++) {
      const cx = hash2(i * 1.7, 3.1) * w;
      const cy = (0.08 + hash2(i * 2.3, 8.9) * 0.84) * h;
      const rad = 2 + Math.pow(hash2(i, 11.4), 2.5) * (id === 'moon' ? 22 : 16);
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(70, 72, 76, 0.26)';
      ctx.fill();
      ctx.lineWidth = Math.max(1, rad * 0.14);
      ctx.strokeStyle = 'rgba(225, 224, 218, 0.24)';
      ctx.stroke();
    }
  }

  const tex = configureTex(new THREE.CanvasTexture(canvas), true, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates radial ring texture with translucent Cassini division for Saturn / Uranus.
 */
export function getRingTexture(isSaturn: boolean): THREE.CanvasTexture {
  const key = isSaturn ? 'ring-saturn' : 'ring-uranus';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;

  for (let x = 0; x < size; x++) {
    const t = x / size;
    if (isSaturn) {
      let alpha = 0;
      let r = 218, g = 200, b = 165;
      if (t > 0.04 && t < 0.22) {
        // C ring (faint inner)
        alpha = 0.22 + Math.sin(t * 180) * 0.06;
        r = 175; g = 160; b = 135;
      } else if (t >= 0.22 && t < 0.58) {
        // B ring (bright dense)
        alpha = 0.85 + Math.sin(t * 240) * 0.1;
        r = 232; g = 215; b = 178;
      } else if (t >= 0.58 && t < 0.65) {
        // Cassini division (gap)
        alpha = 0.06;
      } else if (t >= 0.65 && t < 0.94) {
        // A ring
        alpha = 0.62 + Math.sin(t * 280) * 0.12;
        if (t > 0.87 && t < 0.888) alpha = 0.08; // Encke gap
        r = 206; g = 192; b = 162;
      } else if (t >= 0.95 && t < 0.97) {
        alpha = 0.2;
      }
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
    } else {
      const band = Math.sin(t * 90) * 0.5 + 0.5;
      const alpha = (t > 0.1 && t < 0.92 ? 0.12 + band * 0.12 : 0) * Math.sin(t * Math.PI);
      ctx.fillStyle = `rgba(170, 215, 226, ${alpha})`;
    }
    ctx.fillRect(x, 0, 1, 32);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}
