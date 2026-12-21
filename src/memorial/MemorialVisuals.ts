import * as THREE from 'three';

export interface MemorialWarmLightRig {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setOpacity: (opacity: number) => void;
  setGlowStrength: (strength: number) => void;
  setHaloTightness: (tightness: number) => void;
  setTime: (timeSec: number) => void;
  dispose: () => void;
}

/**
 * Restrained, symbolic warm-white point of light with delicate shader halo.
 * Designed to shrink optically via real 3D camera distance and attenuate its
 * outer glow independently as it recedes into deep space.
 */
export function createMemorialWarmLight(): MemorialWarmLightRig {
  const geometry = new THREE.PlaneGeometry(1, 1);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uOpacity: { value: 0.0 },
      uGlowStrength: { value: 1.0 },
      uHaloTightness: { value: 1.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform float uOpacity;
      uniform float uGlowStrength;
      uniform float uHaloTightness;
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        // Calm, barely perceptible breathing (~11s period)
        float breath = 0.95 + 0.05 * sin(uTime * 0.56);

        // Tight warm-white pinpoint core + delicate halo that narrows and fades as it departs
        float rHalo = r * uHaloTightness;
        float core = exp(-r * r * 150.0) * 1.15;
        float innerHalo = exp(-rHalo * rHalo * 24.0) * 0.34 * uGlowStrength;
        float outerGlow = pow(max(0.0, 1.0 - min(1.0, rHalo)), 4.6) * 0.12 * uGlowStrength;

        vec3 coreCol = vec3(1.0, 0.985, 0.95);
        vec3 warmCol = vec3(0.98, 0.89, 0.74);
        vec3 outerCol = vec3(0.90, 0.78, 0.62);

        vec3 col = coreCol * core + warmCol * innerHalo + outerCol * outerGlow;
        float alpha = (core + innerHalo + outerGlow) * breath * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        #include <logdepthbuf_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.visible = false;
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;

  return {
    mesh,
    material,
    setOpacity(opacity: number) {
      const clamped = Math.max(0, Math.min(1, opacity));
      material.uniforms.uOpacity.value = clamped;
      mesh.visible = clamped > 0.001;
    },
    setGlowStrength(strength: number) {
      material.uniforms.uGlowStrength.value = Math.max(0, Math.min(1.5, strength));
    },
    setHaloTightness(tightness: number) {
      material.uniforms.uHaloTightness.value = Math.max(0.8, Math.min(4.0, tightness));
    },
    setTime(timeSec: number) {
      material.uniforms.uTime.value = timeSec;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

export interface DepartureDissolveRig {
  points: THREE.Points;
  material: THREE.ShaderMaterial;
  setProgress: (progress: number, opacity: number, spreadScale: number) => void;
  setTime: (timeSec: number) => void;
  dispose: () => void;
}

/**
 * Extremely restrained outer-glow dissolution around the departing point of light.
 * Only 72 minute, widely dispersed warm-white specks that drift softly outward and
 * blend quietly into the dark background — never fireworks, smoke, or an explosion.
 */
export function createDepartureDissolveParticles(count = 72): DepartureDissolveRig {
  const dirs = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const radii = new Float32Array(count);
  const sizes = new Float32Array(count);
  const dummyPos = new Float32Array(count * 3);

  let s = 31337;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  for (let i = 0; i < count; i++) {
    const u = rand();
    const v = rand();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);

    dirs[i * 3] = Math.sin(phi) * Math.cos(theta);
    dirs[i * 3 + 1] = Math.cos(phi);
    dirs[i * 3 + 2] = Math.sin(phi) * Math.sin(theta);

    seeds[i] = rand();
    // Spread softly from the edge of the halo outward
    radii[i] = 0.25 + Math.pow(rand(), 0.7) * 1.45;
    sizes[i] = 1.4 + rand() * 1.9;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(dummyPos, 3));
  geometry.setAttribute('aDir', new THREE.BufferAttribute(dirs, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uProgress: { value: 0.0 },
      uOpacity: { value: 0.0 },
      uSpread: { value: 1.0 },
      uTime: { value: 0.0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 aDir;
      attribute float aSeed;
      attribute float aRadius;
      attribute float aSize;
      uniform float uProgress;
      uniform float uSpread;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;
      varying float vWarm;

      void main() {
        // Staggered quiet release of individual minute outer-glow specks
        float delay = aSeed * 0.42;
        float life = clamp((uProgress - delay) / 0.58, 0.0, 1.0);

        float driftDist = aRadius * uSpread * (0.18 + 1.15 * pow(life, 0.85));
        float swirl = uTime * 0.09 + aSeed * 6.28318;
        vec3 offset = aDir * driftDist;
        offset.x += sin(swirl) * uSpread * 0.06 * life;
        offset.y += cos(swirl * 0.83) * uSpread * 0.05 * life;

        float fadeIn = smoothstep(0.0, 0.18, life);
        float fadeOut = pow(max(0.0, 1.0 - life), 2.1);
        vAlpha = fadeIn * fadeOut;
        vWarm = aSeed;

        vec4 mvPosition = modelViewMatrix * vec4(offset, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSize * uPixelRatio * (1.0 - 0.35 * life);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform float uOpacity;
      varying float vAlpha;
      varying float vWarm;

      void main() {
        float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
        if (d > 1.0) discard;
        float soft = pow(1.0 - d, 2.8);
        vec3 col = mix(vec3(0.90, 0.94, 0.99), vec3(1.0, 0.94, 0.84), vWarm);
        gl_FragColor = vec4(col, soft * vAlpha * uOpacity);
        #include <logdepthbuf_fragment>
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.visible = false;
  points.renderOrder = 4;
  points.frustumCulled = false;

  return {
    points,
    material,
    setProgress(progress: number, opacity: number, spreadScale: number) {
      const p = Math.max(0, Math.min(1, progress));
      const o = Math.max(0, Math.min(1, opacity));
      material.uniforms.uProgress.value = p;
      material.uniforms.uOpacity.value = o;
      material.uniforms.uSpread.value = Math.max(0.05, spreadScale);
      points.visible = o > 0.002 && p > 0.001 && p < 0.999;
    },
    setTime(timeSec: number) {
      material.uniforms.uTime.value = timeSec;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

export interface MemorialParticleRig {
  points: THREE.Points;
  material: THREE.ShaderMaterial;
  setOpacity: (opacity: number) => void;
  setTime: (timeSec: number) => void;
  dispose: () => void;
}

/**
 * Ultra-restrained deep-space ambient dust particle field (low density, slow drift, subtle parallax).
 */
export function createMemorialParticles(count = 150): MemorialParticleRig {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const sizes = new Float32Array(count);

  let seed = 7919;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const palette = [
    new THREE.Color('#dfe8f5'),
    new THREE.Color('#c8daf0'),
    new THREE.Color('#f4e6d2'),
  ];

  for (let i = 0; i < count; i++) {
    const u = rand();
    const v = rand();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const radius = 260 + rand() * 1450;

    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.cos(phi);
    positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

    const col = palette[Math.floor(rand() * palette.length)];
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;

    phases[i] = rand() * Math.PI * 2;
    sizes[i] = 1.6 + rand() * 2.2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uOpacity: { value: 0.0 },
      uTime: { value: 0.0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 aColor;
      attribute float aPhase;
      attribute float aSize;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vTwinkle;

      void main() {
        vColor = aColor;
        vec3 p = position;
        float slowT = uTime * 0.045;
        p.x += sin(slowT + aPhase) * 8.0;
        p.y += cos(slowT * 0.8 + aPhase * 1.3) * 6.0;
        p.z += sin(slowT * 0.65 + aPhase * 0.7) * 8.0;

        vTwinkle = 0.65 + 0.35 * sin(uTime * 0.38 + aPhase * 2.1);

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSize * uPixelRatio;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vTwinkle;

      void main() {
        float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
        if (d > 1.0) discard;
        float soft = pow(1.0 - d, 2.4);
        gl_FragColor = vec4(vColor, soft * vTwinkle * uOpacity);
        #include <logdepthbuf_fragment>
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.visible = false;
  points.frustumCulled = false;

  return {
    points,
    material,
    setOpacity(opacity: number) {
      const clamped = Math.max(0, Math.min(1, opacity));
      material.uniforms.uOpacity.value = clamped;
      points.visible = clamped > 0.002;
    },
    setTime(timeSec: number) {
      material.uniforms.uTime.value = timeSec;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
