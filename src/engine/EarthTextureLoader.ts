import * as THREE from 'three';

export interface HighResEarthTextures {
  dayMap: THREE.Texture;
  nightMap: THREE.Texture;
  cloudMap: THREE.Texture;
  waterMap: THREE.Texture;
  bumpMap: THREE.Texture;
  normalMap: THREE.Texture;
}

const BASE_URL = import.meta.env.BASE_URL;

const EARTH_TEXTURE_URLS = {
  dayMap: `${BASE_URL}textures/earth/earth_day_4k.jpg`,
  nightMap: `${BASE_URL}textures/earth/earth_night_2k.jpg`,
  cloudMap: `${BASE_URL}textures/earth/earth_clouds_4k.png`,
  waterMap: `${BASE_URL}textures/earth/earth_water_4k.png`,
  bumpMap: `${BASE_URL}textures/earth/earth_bump_4k.jpg`,
  normalMap: `${BASE_URL}textures/earth/earth_normal_2k.jpg`,
};

let cachedSet: HighResEarthTextures | null = null;
let inflightPromise: Promise<HighResEarthTextures | null> | null = null;

function configureLoadedTexture(
  tex: THREE.Texture,
  isColor: boolean,
  maxAniso: number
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
  tex.needsUpdate = true;
  return tex;
}

function loadSingle(loader: THREE.TextureLoader, url: string): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });
}

/**
 * Loads the locally hosted 4K NASA Blue Marble / Black Marble / Visible Earth
 * texture suite with proper color-space handling, mipmapping, and anisotropy.
 * Returns null gracefully on error so the procedural fallback remains active.
 */
export function loadHighResEarthTextures(
  maxAniso: number
): Promise<HighResEarthTextures | null> {
  if (cachedSet) return Promise.resolve(cachedSet);
  if (inflightPromise) return inflightPromise;

  const loader = new THREE.TextureLoader();

  inflightPromise = Promise.all([
    loadSingle(loader, EARTH_TEXTURE_URLS.dayMap),
    loadSingle(loader, EARTH_TEXTURE_URLS.nightMap),
    loadSingle(loader, EARTH_TEXTURE_URLS.cloudMap),
    loadSingle(loader, EARTH_TEXTURE_URLS.waterMap),
    loadSingle(loader, EARTH_TEXTURE_URLS.bumpMap),
    loadSingle(loader, EARTH_TEXTURE_URLS.normalMap),
  ])
    .then(([dayMap, nightMap, cloudMap, waterMap, bumpMap, normalMap]) => {
      cachedSet = {
        dayMap: configureLoadedTexture(dayMap, true, maxAniso),
        nightMap: configureLoadedTexture(nightMap, true, maxAniso),
        cloudMap: configureLoadedTexture(cloudMap, false, maxAniso),
        waterMap: configureLoadedTexture(waterMap, false, maxAniso),
        bumpMap: configureLoadedTexture(bumpMap, false, maxAniso),
        normalMap: configureLoadedTexture(normalMap, false, maxAniso),
      };
      return cachedSet;
    })
    .catch((err) => {
      console.warn('High-resolution Earth texture load failed; keeping procedural fallback.', err);
      inflightPromise = null;
      return null;
    });

  return inflightPromise;
}
