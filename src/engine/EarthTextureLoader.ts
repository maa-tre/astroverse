import * as THREE from 'three';

export interface HighResEarthTextures {
  dayMap: THREE.Texture;
  nightMap: THREE.Texture;
  cloudMap: THREE.Texture;
  waterMap: THREE.Texture;
  bumpMap: THREE.Texture;
  normalMap: THREE.Texture;
}

export type EarthTextureKey = keyof HighResEarthTextures;

const BASE_URL = import.meta.env.BASE_URL;

const EARTH_TEXTURE_SPEC: ReadonlyArray<{
  key: EarthTextureKey;
  url: string;
  isColor: boolean;
  priority: 'high' | 'low';
}> = [
  // Priority 1: Core continents/oceans & water mask so the real globe appears immediately
  { key: 'dayMap', url: `${BASE_URL}textures/earth/earth_day_4k.jpg`, isColor: true, priority: 'high' },
  { key: 'waterMap', url: `${BASE_URL}textures/earth/earth_water_4k.png`, isColor: false, priority: 'high' },
  // Priority 2: Night city lights & topographic relief
  { key: 'nightMap', url: `${BASE_URL}textures/earth/earth_night_2k.jpg`, isColor: true, priority: 'low' },
  { key: 'normalMap', url: `${BASE_URL}textures/earth/earth_normal_2k.jpg`, isColor: false, priority: 'low' },
  { key: 'bumpMap', url: `${BASE_URL}textures/earth/earth_bump_4k.jpg`, isColor: false, priority: 'low' },
  // Priority 3: Largest asset (4.9 MB PNG clouds) streams in without blocking the globe
  { key: 'cloudMap', url: `${BASE_URL}textures/earth/earth_clouds_4k.png`, isColor: false, priority: 'low' },
];

const cachedTextures: Partial<HighResEarthTextures> = {};
const inflightMap = new Map<EarthTextureKey, Promise<THREE.Texture | null>>();
let preloadStarted = false;

function configureLoadedTexture(
  tex: THREE.Texture,
  isColor: boolean,
  maxAniso: number,
  fromImageBitmap: boolean
): THREE.Texture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  // Horizontal wrap avoids any visible seam along the ±180° anti-meridian;
  // vertical clamp prevents polar bleed / stretching artifacts.
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(16, Math.max(1, maxAniso));
  // Three.js forbids flipY=true for ImageBitmap (orientation is baked in createImageBitmap)
  if (fromImageBitmap) {
    tex.flipY = false;
  }
  tex.needsUpdate = true;
  return tex;
}

async function decodeTextureOffThread(
  url: string,
  isColor: boolean,
  maxAniso: number,
  priority: 'high' | 'low'
): Promise<THREE.Texture> {
  // Prefer fetch + off-thread createImageBitmap so 4K JPEG/PNG decoding never stalls the main thread
  if (typeof createImageBitmap === 'function' && typeof fetch === 'function') {
    try {
      const res = await fetch(url, { priority } as RequestInit);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const bitmap = await createImageBitmap(blob, {
        imageOrientation: 'flipY',
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none',
      });
      const tex = new THREE.Texture(bitmap);
      return configureLoadedTexture(tex, isColor, maxAniso, true);
    } catch {
      // Fall through to standard TextureLoader if createImageBitmap options are unsupported
    }
  }

  return new Promise((resolve, reject) => {
    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      (tex) => resolve(configureLoadedTexture(tex, isColor, maxAniso, false)),
      undefined,
      reject
    );
  });
}

function loadSingleKey(
  key: EarthTextureKey,
  maxAniso: number
): Promise<THREE.Texture | null> {
  const existing = cachedTextures[key];
  if (existing) {
    // Upgrade anisotropy lazily if the renderer reports higher capability after preload
    const clampedAniso = Math.min(16, Math.max(1, maxAniso));
    if (existing.anisotropy < clampedAniso) {
      existing.anisotropy = clampedAniso;
    }
    return Promise.resolve(existing);
  }

  const inflight = inflightMap.get(key);
  if (inflight) return inflight;

  const spec = EARTH_TEXTURE_SPEC.find((s) => s.key === key)!;
  const promise = decodeTextureOffThread(spec.url, spec.isColor, maxAniso, spec.priority)
    .then((tex) => {
      cachedTextures[key] = tex;
      return tex;
    })
    .catch((err) => {
      console.warn(`Earth texture "${key}" failed to load; keeping fallback.`, err);
      inflightMap.delete(key);
      return null;
    });

  inflightMap.set(key, promise);
  return promise;
}

/**
 * Progressively loads the locally hosted NASA Blue Marble / Black Marble / Visible Earth
 * texture suite off the main thread, invoking `onTextureReady` immediately as each map
 * finishes decoding (dayMap & waterMap first, large 4.9 MB cloud PNG last).
 *
 * Consumers should apply at most one texture per animation frame to eliminate GPU upload hitches.
 */
export function loadHighResEarthTexturesProgressive(
  maxAniso: number,
  onTextureReady: (key: EarthTextureKey, tex: THREE.Texture) => void
): void {
  // Dispatch Priority 1 first so core globe maps win bandwidth contention immediately
  for (const spec of EARTH_TEXTURE_SPEC) {
    if (spec.priority !== 'high') continue;
    void loadSingleKey(spec.key, maxAniso).then((tex) => {
      if (tex) onTextureReady(spec.key, tex);
    });
  }
  for (const spec of EARTH_TEXTURE_SPEC) {
    if (spec.priority !== 'low') continue;
    void loadSingleKey(spec.key, maxAniso).then((tex) => {
      if (tex) onTextureReady(spec.key, tex);
    });
  }
}

/**
 * Quietly warms the network cache & decodes NASA Earth textures in the background
 * before the user enters the Earth 3D view. Safe to call multiple times.
 */
export function preloadHighResEarthTextures(maxAniso = 8): void {
  if (preloadStarted) return;
  preloadStarted = true;
  // Stagger Priority 1 immediately, then Priority 2/3 shortly after so Home UI stays snappy
  for (const spec of EARTH_TEXTURE_SPEC) {
    if (spec.priority === 'high') {
      void loadSingleKey(spec.key, maxAniso);
    }
  }
  window.setTimeout(() => {
    for (const spec of EARTH_TEXTURE_SPEC) {
      if (spec.priority === 'low') {
        void loadSingleKey(spec.key, maxAniso);
      }
    }
  }, 450);
}

/**
 * Legacy helper returning the full set once all maps finish loading.
 */
export function loadHighResEarthTextures(
  maxAniso: number
): Promise<HighResEarthTextures | null> {
  return Promise.all(EARTH_TEXTURE_SPEC.map((s) => loadSingleKey(s.key, maxAniso))).then(
    (results) => {
      if (results.some((t) => !t)) return null;
      return {
        dayMap: results[0]!,
        waterMap: results[1]!,
        nightMap: results[2]!,
        normalMap: results[3]!,
        bumpMap: results[4]!,
        cloudMap: results[5]!,
      };
    }
  );
}
