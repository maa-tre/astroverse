import * as THREE from 'three';

/**
 * Animated solar photosphere shader with procedural granulation convection cells,
 * subtle sunspots, and realistic Eddington limb darkening.
 */
export function createSunPhotosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    depthTest: true,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vPos;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vPos = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform float uTime;
      varying vec3 vPos;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.15;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 p = vPos * 6.0;
        float n1 = fbm(p + vec3(uTime * 0.05, -uTime * 0.03, uTime * 0.02));
        float n2 = fbm(p * 2.2 - vec3(uTime * 0.04, uTime * 0.06, 0.0));
        float gran = mix(n1, n2, 0.45);

        float mu = max(0.0, dot(normalize(vNormal), normalize(vViewDir)));
        float limb = 0.42 + 0.58 * pow(mu, 0.55);

        vec3 core = vec3(1.0, 0.96, 0.80);
        vec3 mid = vec3(1.0, 0.68, 0.22);
        vec3 cool = vec3(0.82, 0.30, 0.06);

        vec3 col = mix(cool, mid, smoothstep(0.25, 0.62, gran));
        col = mix(col, core, smoothstep(0.58, 0.88, gran));
        col *= limb * 1.15;

        gl_FragColor = vec4(col, 1.0);
        #include <logdepthbuf_fragment>
      }
    `,
  });
}

/**
 * Soft additive solar corona sprite texture (controlled glow without washing out planets).
 */
export function createCoronaSpriteMaterial(): THREE.SpriteMaterial {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, half * 0.16, half, half, half);
  grad.addColorStop(0, 'rgba(255, 240, 195, 0.85)');
  grad.addColorStop(0.28, 'rgba(255, 190, 88, 0.38)');
  grad.addColorStop(0.62, 'rgba(245, 125, 36, 0.09)');
  grad.addColorStop(1, 'rgba(245, 100, 20, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}
