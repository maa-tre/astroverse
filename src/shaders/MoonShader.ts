import * as THREE from 'three';

/**
 * Photorealistic lunar surface shader using NASA-derived albedo texture and
 * Lommel-Seeliger-inspired regolith diffuse shading driven by the real Sun→Moon
 * direction vector, with subtle Earthshine on the unlit limb.
 */
export function createMoonSurfaceMaterial(albedoMap: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    depthTest: true,
    uniforms: {
      uMap: { value: albedoMap },
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
      uEarthshine: { value: 0.032 },
      uSkyAlpha: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform sampler2D uMap;
      uniform vec3 uSunDir;
      uniform float uEarthshine;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 S = normalize(uSunDir);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Hardware-decoded linear lunar albedo from SRGB texture
        vec3 albedo = texture2D(uMap, vUv).rgb;
        // Subtle natural contrast boost so dark maria and bright crater rays read clearly
        float luma = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
        vec3 regolith = mix(vec3(luma), albedo, 0.65) * 1.12;

        float ndl = dot(N, S);
        float ndv = max(0.0, dot(N, V));

        // Lommel-Seeliger + Lambert blend closely approximates dusty lunar regolith
        // (flatter across the lit disk with a crisp, realistic terminator!)
        float lambert = max(0.0, ndl);
        float ls = max(0.0, ndl) / max(0.18, max(0.0, ndl) + ndv * 0.85);
        float sunlit = mix(lambert, ls * 1.15, 0.58);

        // Very soft penumbra right at the lunar terminator (~0.5° solar disk width)
        float terminator = smoothstep(-0.02, 0.05, ndl);
        vec3 litColor = regolith * vec3(1.0, 0.98, 0.94) * sunlit * 1.28;

        // Subtle cool-blue Earthshine on the unlit portion of the Moon
        vec3 earthshine = regolith * vec3(0.32, 0.48, 0.72) * uEarthshine * (0.45 + 0.55 * ndv);

        vec3 colorLinear = earthshine + litColor * terminator;
        vec3 finalSrgb = pow(clamp(colorLinear, 0.0, 1.0), vec3(1.0 / 2.2));
        gl_FragColor = vec4(finalSrgb, 1.0);
        #include <logdepthbuf_fragment>
      }
    `,
  });
}

/**
 * Loads the locally hosted lunar albedo texture with high-quality mipmapping and anisotropy.
 */
export function loadMoonTexture(maxAniso: number): Promise<THREE.Texture | null> {
  return new Promise((resolve) => {
    const loader = new THREE.TextureLoader();
    loader.load(
      `${import.meta.env.BASE_URL}textures/moon/moon_albedo_1k.jpg`,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = true;
        tex.anisotropy = Math.min(16, Math.max(1, maxAniso));
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      () => resolve(null)
    );
  });
}
