import * as THREE from 'three';

/**
 * Photorealistic Blue Marble Earth surface shader driven by the real
 * world-space astronomical Sun direction vector (uSunDir, Earth → Sun).
 *
 * Rendering pipeline:
 * - Decodes sRGB NASA Blue Marble albedo & Black Marble lights to linear space
 * - Computes smooth tangent-space normal perturbation from 2K normal + 4K bump maps
 *   masked strictly to continents (oceans remain calm mirror-smooth water)
 * - Refines ocean coloration into realistic deep abyssal orbital blue
 * - Applies subtle dual-lobe Fresnel ocean specular sun-glint (no plastic/metallic sheen)
 * - Projects delicate soft cloud shadows onto Earth's surface offset along the Sun direction
 * - Extracts warm golden metropolitan city lights from Black Marble on the night side
 * - Models smooth Rayleigh/Mie atmospheric twilight across the terminator
 * - Outputs tone-mapped sRGB matching natural orbital photography
 */
export function createEarthSurfaceMaterial(textures: {
  dayMap: THREE.Texture;
  nightMap: THREE.Texture;
  specularMap: THREE.Texture;
  normalMap?: THREE.Texture;
  bumpMap?: THREE.Texture;
  cloudMap?: THREE.Texture;
}): THREE.ShaderMaterial {
  // Subtle fallback 1x1 neutral normal texture when procedural fallback is active
  const neutralNormal = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  neutralNormal.needsUpdate = true;

  const neutralBump = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  neutralBump.needsUpdate = true;

  const emptyCloud = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  emptyCloud.needsUpdate = true;

  return new THREE.ShaderMaterial({
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    depthTest: true,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uDayMap: { value: textures.dayMap },
      uNightMap: { value: textures.nightMap },
      uWaterMap: { value: textures.specularMap },
      uNormalMap: { value: textures.normalMap || neutralNormal },
      uBumpMap: { value: textures.bumpMap || neutralBump },
      uCloudMap: { value: textures.cloudMap || emptyCloud },
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
      uShowCityLights: { value: 1.0 },
      uShowClouds: { value: 1.0 },
      uCloudOpacity: { value: 0.78 },
      uCloudOffsetU: { value: 0.0 },
      uDayNightEnabled: { value: 1.0 },
      uTerminatorHighlight: { value: 0.0 },
      uNormalStrength: { value: 0.75 },
      uUseRealMaps: { value: textures.normalMap ? 1.0 : 0.0 },
      uShowDaylightOverlay: { value: 0.0 },
      uShowTwilightBands: { value: 0.0 },
      uShowPolarShade: { value: 0.0 },
      uSolarDecRad: { value: 0.0 },
      uHighlightLatDeg: { value: 0.0 },
      uHasHighlightLat: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldTangent;
      varying vec3 vWorldBitangent;
      varying vec3 vWorldPos;
      varying float vLatRad;

      void main() {
        vUv = uv;
        vLatRad = asin(clamp(normalize(position).y, -1.0, 1.0));
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;

        mat3 nMat = mat3(modelMatrix);
        vec3 N = normalize(nMat * normal);

        // Analytical spherical tangent aligned to +longitude (eastward)
        // Ensures seamless smooth tangent frame without UV pole flips
        vec3 localUp = vec3(0.0, 1.0, 0.0);
        vec3 localT = cross(localUp, normal);
        float tLen = length(localT);
        localT = tLen > 1e-4 ? localT / tLen : vec3(1.0, 0.0, 0.0);
        vec3 localB = normalize(cross(normal, localT));

        vWorldNormal = N;
        vWorldTangent = normalize(nMat * localT);
        vWorldBitangent = normalize(nMat * localB);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform sampler2D uDayMap;
      uniform sampler2D uNightMap;
      uniform sampler2D uWaterMap;
      uniform sampler2D uNormalMap;
      uniform sampler2D uBumpMap;
      uniform sampler2D uCloudMap;
      uniform vec3 uSunDir;
      uniform float uShowCityLights;
      uniform float uShowClouds;
      uniform float uCloudOpacity;
      uniform float uCloudOffsetU;
      uniform float uDayNightEnabled;
      uniform float uTerminatorHighlight;
      uniform float uNormalStrength;
      uniform float uUseRealMaps;
      uniform float uShowDaylightOverlay;
      uniform float uShowTwilightBands;
      uniform float uShowPolarShade;
      uniform float uSolarDecRad;
      uniform float uHighlightLatDeg;
      uniform float uHasHighlightLat;

      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldTangent;
      varying vec3 vWorldBitangent;
      varying vec3 vWorldPos;
      varying float vLatRad;

      // Subtle filmic S-curve matching orbital photography contrast
      vec3 filmicToneMap(vec3 x) {
        const float a = 2.51;
        const float b = 0.03;
        const float c = 2.43;
        const float d = 0.59;
        const float e = 0.14;
        return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      }

      void main() {
        vec3 geomN = normalize(vWorldNormal);
        vec3 T = normalize(vWorldTangent);
        vec3 B = normalize(vWorldBitangent);
        vec3 S = normalize(uSunDir);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Sample source textures
        vec3 rawDay = texture2D(uDayMap, vUv).rgb;
        vec3 rawNight = texture2D(uNightMap, vUv).rgb;
        float waterMask = texture2D(uWaterMap, vUv).r;
        float elev = texture2D(uBumpMap, vUv).r;

        // Three.js uploads SRGBColorSpace textures as SRGB8_ALPHA8, so rawDay and rawNight
        // are already linear when sampled on WebGL2 hardware (no duplicate pow(2.2) decode).
        vec3 albedo = max(rawDay, vec3(0.0));

        // Refine ocean coloration into natural deep sapphire/abyssal orbital blue
        if (uUseRealMaps > 0.5) {
          float lumLin = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
          float lumPerceptual = pow(max(lumLin, 0.0), 1.0 / 2.2);
          // Avoid turning polar sea-ice / bright shallow reefs dark blue
          float oceanLiquid = waterMask * smoothstep(0.76, 0.50, lumPerceptual);
          vec3 deepOcean = vec3(0.008, 0.032, 0.105);
          // Blend gently so real coastal reefs & shallow shelves from Blue Marble stay intact
          float shallowTint = smoothstep(0.28, 0.56, lumPerceptual);
          vec3 refinedOcean = mix(deepOcean, albedo * vec3(0.42, 0.74, 1.08), 0.42 + 0.36 * shallowTint);
          albedo = mix(albedo, refinedOcean, oceanLiquid * 0.76);

          // Very subtle desaturation / realism calibration on lush greens so land feels photographic
          float albedoLum = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
          albedo = mix(vec3(albedoLum), albedo, 0.94);
        }

        // Subtle tangent-space topographic normal mapping strictly on land
        float landMask = 1.0 - waterMask;
        float polarFade = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
        vec3 mapN = texture2D(uNormalMap, vUv).rgb * 2.0 - 1.0;
        // Verified normal map polarity: R = +East (+T), G = +South (-B)
        float reliefScale = uNormalStrength * landMask * polarFade * (0.45 + 0.85 * elev);
        vec3 N = normalize(
          geomN + (T * mapN.x * 0.65 - B * mapN.y * 0.65) * reliefScale
        );

        // Keep macro day/night lighting anchored to true spherical geometric normal
        // so mountains never cause false dark patches far inside the day side
        float macroNdl = dot(geomN, S);
        float microNdl = dot(N, S);

        // Flat diagnostic mode if user toggles day/night shading off
        if (uDayNightEnabled < 0.5) {
          vec3 flatCol = pow(filmicToneMap(albedo * 1.15), vec3(1.0 / 2.2));
          gl_FragColor = vec4(flatCol, 1.0);
          #include <logdepthbuf_fragment>
          return;
        }

        // Delicate cloud shadow offset subtly away from the Sun onto Earth's surface
        float cloudShadow = 1.0;
        if (uShowClouds > 0.5 && uCloudOpacity > 0.02 && macroNdl > -0.05) {
          float sEast = dot(S, T);
          float sNorth = dot(S, B);
          vec2 shadowUv = vec2(
            fract(vUv.x + uCloudOffsetU + sEast * 0.0024),
            clamp(vUv.y + sNorth * 0.0018, 0.001, 0.999)
          );
          vec4 sc = texture2D(uCloudMap, shadowUv);
          float sLum = dot(sc.rgb, vec3(0.333));
          float sDensity = clamp(sc.a * smoothstep(0.08, 0.85, sLum), 0.0, 1.0);
          cloudShadow = 1.0 - sDensity * uCloudOpacity * 0.34 * smoothstep(-0.02, 0.25, macroNdl);
        }

        // Direct sunlight irradiance strictly proportional to cos(theta) = max(0, n · s)
        float direct = max(0.0, mix(macroNdl, microNdl, 0.55));
        float dayMask = smoothstep(-0.08, 0.12, macroNdl);

        // Warm low-angle sunlight tint near the terminator (solar extinction)
        vec3 sunColor = mix(
          vec3(1.0, 0.60, 0.34),
          vec3(1.0, 0.98, 0.95),
          smoothstep(-0.01, 0.34, macroNdl)
        );

        vec3 dayLit = albedo * sunColor * (1.52 * direct * cloudShadow + 0.014);

        // Physically calibrated calm-ocean Fresnel specular sun-glint
        float ndv = max(0.0, dot(geomN, V));
        vec3 H = normalize(S + V);
        float ndh = max(0.0, dot(geomN, H));
        float fresnel = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
        // Tight glint + soft wide orbital shimmer
        float glintTight = pow(ndh, 110.0) * 0.62;
        float glintBroad = pow(ndh, 18.0) * 0.085;
        float specEnergy = (glintTight + glintBroad) * (0.28 + 0.72 * fresnel);
        float waterGloss = waterMask * smoothstep(0.0, 0.20, macroNdl) * cloudShadow;
        dayLit += sunColor * specEnergy * waterGloss * 0.55;

        // Subtle atmospheric Rayleigh blue aerial perspective on the sunlit globe
        float viewGrazing = pow(1.0 - ndv, 3.0);
        vec3 aerialBlue = vec3(0.16, 0.42, 0.92);
        dayLit += aerialBlue * viewGrazing * smoothstep(-0.15, 0.45, macroNdl) * 0.26;

        // Delicate warm-to-indigo twilight transition right across the terminator
        float twiWarm = exp(-pow((macroNdl + 0.015) / 0.075, 2.0));
        vec3 twilight = vec3(0.88, 0.34, 0.14) * twiWarm * 0.09;

        // Nightside: genuine dark orbital shadow + crisp extracted warm golden city lights
        vec3 nightBase = albedo * 0.008;
        float cityMask = smoothstep(0.06, -0.18, macroNdl) * uShowCityLights;

        vec3 cityColor = vec3(0.0);
        if (uUseRealMaps > 0.5) {
          // Black Marble contains a faint blue ambient tint over land/ice.
          // Isolate genuine warm golden-amber metropolitan lights in linear space!
          vec3 nightLin = max(rawNight, vec3(0.0));
          float warmth = max(0.0, nightLin.r - nightLin.b * 0.90);
          float luma = dot(nightLin, vec3(0.2126, 0.7152, 0.0722));
          float lightStrength = smoothstep(0.012, 0.22, warmth * 2.1 + max(0.0, luma - 0.035));
          vec3 warmGlow = nightLin * vec3(1.55, 1.08, 0.60);
          cityColor = warmGlow * lightStrength * 1.65;
        } else {
          cityColor = max(rawNight, vec3(0.0)) * 1.35;
        }

        vec3 nightLit = nightBase + cityColor * cityMask;
        vec3 colorLinear = mix(nightLit, dayLit, dayMask) + twilight;

        // Subtle terminator guide contour when explicitly enabled
        if (uTerminatorHighlight > 0.5) {
          float termLine = exp(-pow((macroNdl + 0.0145) / 0.011, 2.0));
          colorLinear += vec3(0.98, 0.66, 0.20) * termLine * 0.28;
        }

        // SOLAR INCIDENCE ANGLE MAP: transparent overlay strictly derived from cos(theta) = max(0, n · s)
        if (uShowDaylightOverlay > 0.5) {
          float cosTheta = clamp(macroNdl, 0.0, 1.0);
          // Multi-stop scientific incidence ramp:
          //   0.0 (90° grazing)  -> deep azure-cyan
          //   0.5 (60° oblique)  -> warm coral-amber
          //   1.0 (0° normal)    -> bright solar gold
          vec3 lowInc  = vec3(0.10, 0.44, 0.88);
          vec3 midInc  = vec3(0.92, 0.45, 0.14);
          vec3 highInc = vec3(1.00, 0.86, 0.22);
          vec3 incColor = cosTheta < 0.5
            ? mix(lowInc, midInc, cosTheta * 2.0)
            : mix(midInc, highInc, (cosTheta - 0.5) * 2.0);

          float sunlitMask = smoothstep(0.0, 0.025, macroNdl);
          // Keep continents, oceans, and polar ice recognizable underneath
          float geoLuma = clamp(dot(albedo, vec3(0.3, 0.55, 0.15)) * 1.4, 0.25, 1.0);
          vec3 overlayDay = incColor * (0.45 + 0.55 * geoLuma);
          colorLinear = mix(colorLinear, overlayDay, sunlitMask * 0.48);

          // Lift night hemisphere slightly so dark landmasses stay readable
          float darkMask = 1.0 - sunlitMask;
          colorLinear += (albedo * 0.06 + vec3(0.010, 0.025, 0.065)) * darkMask;

          // Subtle iso-incidence contours at theta = 30° (cos=0.866) and 60° (cos=0.50)
          float iso30 = exp(-pow((macroNdl - 0.8660) / 0.008, 2.0));
          float iso60 = exp(-pow((macroNdl - 0.5000) / 0.008, 2.0));
          colorLinear += vec3(1.0, 0.94, 0.65) * iso30 * 0.26;
          colorLinear += vec3(0.75, 0.88, 1.0) * iso60 * 0.20;
        }

        // Physical Civil (-6°), Nautical (-12°), and Astronomical (-18°) Twilight Zones
        if (uShowTwilightBands > 0.5) {
          float civilZone = smoothstep(-0.115, -0.095, macroNdl) * smoothstep(0.005, -0.020, macroNdl);
          float nautZone  = smoothstep(-0.218, -0.198, macroNdl) * smoothstep(-0.095, -0.115, macroNdl);
          float astroZone = smoothstep(-0.319, -0.299, macroNdl) * smoothstep(-0.198, -0.218, macroNdl);
          colorLinear += vec3(0.92, 0.44, 0.16) * civilZone * 0.14;
          colorLinear += vec3(0.18, 0.44, 0.88) * nautZone * 0.12;
          colorLinear += vec3(0.14, 0.20, 0.52) * astroZone * 0.10;
          // Delicate iso-depression boundary hairlines at -6°, -12°, -18°
          float b6  = exp(-pow((macroNdl + 0.1045) / 0.007, 2.0));
          float b12 = exp(-pow((macroNdl + 0.2079) / 0.007, 2.0));
          float b18 = exp(-pow((macroNdl + 0.3090) / 0.007, 2.0));
          colorLinear += vec3(0.96, 0.62, 0.28) * b6 * 0.18;
          colorLinear += vec3(0.38, 0.68, 0.98) * b12 * 0.15;
          colorLinear += vec3(0.45, 0.52, 0.95) * b18 * 0.12;
        }

        // Date-specific Polar Day / Polar Night cap shading (|lat| >= 90° - |declination|)
        if (uShowPolarShade > 0.5 && abs(uSolarDecRad) > 0.006) {
          float polarLimit = 1.5707963 - abs(uSolarDecRad);
          float inPolarCap = smoothstep(polarLimit - 0.012, polarLimit + 0.012, abs(vLatRad));
          float isSummerPole = step(0.0, vLatRad * uSolarDecRad);
          colorLinear += mix(
            vec3(0.015, 0.032, 0.115),
            vec3(0.14, 0.10, 0.025),
            isSummerPole
          ) * inPolarCap * 0.62;
        }

        // Interactive Latitude Highlight Band (clicked on Graph A)
        if (uHasHighlightLat > 0.5) {
          float latDeg = vLatRad * 57.2957795;
          float latGlow = exp(-pow((latDeg - uHighlightLatDeg) / 0.48, 2.0));
          colorLinear += vec3(0.16, 0.88, 1.0) * latGlow * 0.75;
        }

        // Convert linear scene light through filmic curve to display sRGB
        vec3 mapped = filmicToneMap(colorLinear);
        vec3 finalSrgb = pow(mapped, vec3(1.0 / 2.2));
        gl_FragColor = vec4(finalSrgb, 1.0);
        #include <logdepthbuf_fragment>
      }
    `,
  });
}

/**
 * Independent 4K NASA Visible Earth cloud layer shader.
 * Reads true PNG transparency + luminance to render delicate wispy cirrus
 * and thick sunlit storm systems with zero white-shell artifacts.
 */
export function createEarthCloudMaterial(cloudMap: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCloudMap: { value: cloudMap },
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
      uDayNightEnabled: { value: 1.0 },
      uOpacity: { value: 0.78 },
      uOffsetU: { value: 0.0 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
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
      uniform sampler2D uCloudMap;
      uniform vec3 uSunDir;
      uniform float uDayNightEnabled;
      uniform float uOpacity;
      uniform float uOffsetU;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec2 uv = vec2(fract(vUv.x + uOffsetU), vUv.y);
        vec4 c = texture2D(uCloudMap, uv);

        // Combine PNG alpha and grayscale density cleanly for crisp soft cloud edges
        float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
        float density = clamp(c.a * smoothstep(0.06, 0.90, lum), 0.0, 1.0);
        if (density < 0.008) discard;

        vec3 N = normalize(vWorldNormal);
        vec3 S = normalize(uSunDir);
        vec3 V = normalize(cameraPosition - vWorldPos);

        float ndl = dot(N, S);
        float lit = uDayNightEnabled < 0.5
          ? 0.94
          : smoothstep(-0.14, 0.24, ndl) * 0.96 + 0.025;

        // Warm low-sun illumination tint along the terminator
        vec3 sunTint = mix(
          vec3(1.0, 0.66, 0.42),
          vec3(0.98, 0.99, 1.0),
          smoothstep(-0.04, 0.28, ndl)
        );
        // Subtle blue-slate underside variation in thicker storms
        vec3 baseCloud = mix(vec3(0.76, 0.80, 0.86), vec3(1.0, 1.0, 1.0), smoothstep(0.15, 0.85, density));
        vec3 col = baseCloud * sunTint * lit;

        // Delicate limb-brightening silver lining on backlit edges
        float rim = pow(1.0 - max(0.0, dot(N, V)), 2.8);
        col += vec3(0.35, 0.58, 0.95) * rim * (0.08 + 0.16 * max(0.0, ndl));

        // Gently attenuate clouds deep on the night side so golden city lights shine cleanly
        float nightFade = uDayNightEnabled < 0.5 ? 1.0 : mix(0.22, 1.0, smoothstep(-0.22, 0.08, ndl));
        gl_FragColor = vec4(col, density * uOpacity * nightFade);
        #include <logdepthbuf_fragment>
      }
    `,
  });
}

/**
 * Outer Rayleigh & Mie atmospheric limb-scattering shell (BackSide).
 * Tight, delicate, photographic Earth atmosphere — sapphire blue on the sunlit
 * limb fading smoothly into deep space with subtle golden terminator scattering.
 */
export function createEarthAtmosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uSunDir;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 S = normalize(uSunDir);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Tighter, realistic orbital limb falloff (no bloated neon ring)
        float rim = pow(clamp(0.62 - dot(N, -V), 0.0, 1.0), 4.6);
        float sunFacing = dot(N, S);
        float dayWeight = smoothstep(-0.28, 0.42, sunFacing);

        // Rayleigh sky blue + subtle Mie peach/cyan tint right at the terminator
        vec3 rayleighDay = vec3(0.28, 0.58, 1.0);
        vec3 rayleighRim = vec3(0.54, 0.80, 1.0);
        vec3 col = mix(rayleighDay, rayleighRim, pow(rim, 1.4));

        float mieTerminator = exp(-pow((sunFacing + 0.04) / 0.22, 2.0));
        col += vec3(0.75, 0.42, 0.22) * mieTerminator * 0.22;

        float alpha = rim * (0.04 + 0.72 * dayWeight);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
        #include <logdepthbuf_fragment>
      }
    `,
  });
}

/**
 * Inner delicate Rayleigh atmospheric veil rendered on FrontSide just above the surface
 * for realistic aerial perspective haze along the planet's horizon curve.
 */
export function createEarthInnerHazeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uSunDir;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 S = normalize(uSunDir);
        vec3 V = normalize(cameraPosition - vWorldPos);

        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 4.2);
        float sunSide = smoothstep(-0.18, 0.40, dot(N, S));
        vec3 hazeCol = mix(vec3(0.18, 0.42, 0.88), vec3(0.55, 0.78, 1.0), fresnel);
        gl_FragColor = vec4(hazeCol, fresnel * sunSide * 0.42);
        #include <logdepthbuf_fragment>
      }
    `,
  });
}
