export const globeVertex = /* glsl */ `
varying vec3 vObj;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vObj = position;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorldPos = world.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const globeFragment = /* glsl */ `
precision highp float;

uniform sampler2D uBounds;
uniform sampler2D uEarth;
uniform float uHasBounds;
uniform float uHasEarth;
uniform float uBoundRows;
uniform float uMinutes;
uniform vec3 uColors[6];
uniform float uHighlight;
uniform vec3 uSun;
uniform vec3 uSunWorld;
uniform vec3 uGold;
uniform vec3 uSunrise;
uniform vec3 uSunset;
uniform float uMode;
uniform float uShowWaves;
uniform float uShowGrid;
uniform float uTime;

varying vec3 vObj;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

float gridLine(float value, float stepSize, float thickness) {
  float wrapped = abs(mod(value + stepSize * 0.5, stepSize) - stepSize * 0.5);
  float width = max(fwidth(value) * thickness, 0.011);
  return 1.0 - smoothstep(width * 0.2, width, wrapped);
}

float parallelLine(float lat, float targetLat, float thickness) {
  float d = abs(lat - targetLat);
  float width = max(fwidth(lat) * thickness, 0.018);
  return 1.0 - smoothstep(width * 0.15, width, d);
}

float boundAt(float eventIndex, float row) {
  float u = (eventIndex + 0.5) / 18.0;
  float v = (clamp(row, 0.0, uBoundRows - 1.0) + 0.5) / uBoundRows;
  return texture2D(uBounds, vec2(u, v)).r;
}

vec3 colorForIndex(int idx) {
  if (idx == 0) return uColors[0];
  if (idx == 1) return uColors[1];
  if (idx == 2) return uColors[2];
  if (idx == 3) return uColors[3];
  if (idx == 4) return uColors[4];
  return uColors[5];
}

void evaluatePrayer(
  float lat,
  float lng,
  out vec3 prayerCol,
  out float keepMask,
  out vec3 waveCol,
  out float waveStrength,
  out float afterGlow
) {
  float row = (lat + 90.0) / 180.0 * uBoundRows - 0.5;
  float y0 = clamp(floor(row), 0.0, uBoundRows - 1.0);
  float y1 = min(y0 + 1.0, uBoundRows - 1.0);
  float blend = clamp(row - y0, 0.0, 1.0);

  vec3 col = uColors[5];
  float hiMatch = (uHighlight < -0.5 || abs(5.0 - uHighlight) < 0.5) ? 1.0 : 0.14;
  float closestAbs = 1e6;
  vec3 closestWave = uColors[0];
  float trail = 0.0;

  // Screen-space AA width in minutes so oblique polar boundaries never alias
  float aaMinutes = clamp((fwidth(lng) * 4.0 + fwidth(lat) * 2.2) * 0.85, 0.45, 3.2);

  for (int i = 0; i < 18; i++) {
    float b0 = boundAt(float(i), y0);
    float b1 = boundAt(float(i), y1);
    if (b0 < 500000.0 && b1 < 500000.0) {
      float minutes = mix(b0, b1, blend);
      float delta = uMinutes - (minutes - lng * 4.0);
      int pIdx = i - 6 * (i / 6);
      vec3 nextCol = colorForIndex(pIdx);

      float edgeT = smoothstep(-aaMinutes, aaMinutes, delta);
      col = mix(col, nextCol, edgeT);

      float targetKeep = (uHighlight < -0.5 || abs(float(pIdx) - uHighlight) < 0.5) ? 1.0 : 0.14;
      hiMatch = mix(hiMatch, targetKeep, edgeT);

      float ad = abs(delta);
      if (ad < closestAbs) {
        closestAbs = ad;
        closestWave = nextCol;
      }
      if (delta >= 0.0 && delta < 22.0) {
        float w = exp(-delta / 7.5);
        if (w > trail) {
          trail = w;
        }
      }
    }
  }

  prayerCol = col;
  keepMask = hiMatch;
  waveCol = closestWave;
  float lineWidth = max(aaMinutes * 1.15, 1.25);
  waveStrength = exp(-(closestAbs * closestAbs) / (lineWidth * lineWidth * 1.45));
  afterGlow = trail;
}

void main() {
  vec3 n = normalize(vObj);
  float lat = degrees(asin(clamp(n.y, -1.0, 1.0)));
  float lng = degrees(atan(n.z, -n.x));
  vec2 uv = vec2((lng + 180.0) / 360.0, (lat + 90.0) / 180.0);

  vec3 prayer = uColors[5];
  float keep = 1.0;
  vec3 waveCol = uGold;
  float waveLine = 0.0;
  float waveTrail = 0.0;

  if (uHasBounds > 0.5) {
    evaluatePrayer(lat, lng, prayer, keep, waveCol, waveLine, waveTrail);
  }

  vec3 worldN = normalize(vWorldNormal);
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  vec3 sunDir = normalize(uSun);
  vec3 sunWorld = normalize(uSunWorld);
  float sunDot = dot(n, sunDir);
  float alt = degrees(asin(clamp(sunDot, -1.0, 1.0)));

  vec3 earth = vec3(0.06, 0.08, 0.14);
  float land = 0.0;
  float shore = 0.0;
  float relief = 0.3;
  float shallow = 0.0;

  if (uHasEarth > 0.5) {
    earth = texture2D(uEarth, uv).rgb;
    float waterScore = earth.b - max(earth.r, earth.g) * 0.9;
    float landRaw = 1.0 - smoothstep(0.018, 0.068, waterScore);
    float edge = max(fwidth(landRaw), 0.0038);
    land = smoothstep(0.5 - edge, 0.5 + edge, landRaw);
    shore = 1.0 - smoothstep(0.0, edge * 1.55, abs(landRaw - 0.5));
    relief = clamp(dot(earth, vec3(0.28, 0.52, 0.2)), 0.0, 1.0);
    shallow = (1.0 - land) * smoothstep(0.16, 0.02, waterScore);
  }

  // Subtle topographic micro-emboss from earth luminance derivatives
  float bump = clamp((dFdx(relief) - dFdy(relief)) * 6.5, -0.14, 0.14) * land;
  float studio = 0.74 + 0.26 * clamp(dot(worldN, normalize(vec3(-0.42, 0.74, 0.44))), 0.0, 1.0);

  vec3 surface = prayer;

  if (uMode < 0.5) {
    // MODE 0: SACRED BANDS (Next-Gen Signature)
    vec3 landCol = prayer * mix(0.92, 1.12, relief) * (1.0 + bump * 0.85);
    vec3 deepOcean = mix(vec3(0.01, 0.016, 0.032), prayer * 0.52, 0.88);
    vec3 reefOcean = mix(deepOcean, prayer * 0.74, shallow * 0.45);
    surface = mix(reefOcean, landCol, land);
    surface = mix(surface, uGold, shore * 0.5);

    float dayFactor = 0.86 + 0.16 * smoothstep(-0.22, 0.65, sunDot);
    surface *= studio * dayFactor * keep;
  } else if (uMode < 1.5) {
    // MODE 1: OBSERVATORY (Natural Satellite Day/Night + Twilight + City Shimmer)
    float dayMask = smoothstep(-5.0, 7.0, alt);
    float twilightMask = exp(-(alt + 4.0) * (alt + 4.0) / 58.0);

    vec3 dayLand = mix(earth * 1.28, prayer, 0.26) * (1.0 + bump);
    vec3 dayOcean = mix(vec3(0.025, 0.065, 0.145) + shallow * 0.05, prayer * 0.42, 0.34);
    vec3 daySurface = mix(dayOcean, dayLand, land);

    vec3 nightOcean = mix(vec3(0.006, 0.01, 0.024), prayer * 0.18, 0.55);
    vec3 nightLand = mix(vec3(0.016, 0.02, 0.036), prayer * 0.26, 0.6) * (0.85 + 0.3 * relief);

    // Subtle procedural nocturnal civilization glow near temperate/tropical coasts & lowlands
    float habitable = smoothstep(64.0, 42.0, abs(lat)) * (1.0 - smoothstep(0.55, 0.85, relief));
    float speckle = fract(sin(dot(floor(uv * vec2(720.0, 360.0)), vec2(12.9898, 78.233))) * 43758.5453);
    float urban = land * habitable * (shore * 0.65 + smoothstep(0.76, 0.98, speckle) * 0.55);
    nightLand += vec3(1.0, 0.78, 0.44) * urban * 0.48;

    vec3 nightSurface = mix(nightOcean, nightLand, land);
    nightSurface = mix(nightSurface, uGold * 0.55, shore * 0.28);

    surface = mix(nightSurface, daySurface, dayMask);
    surface = mix(surface, prayer * 0.95, twilightMask * 0.46);
    surface *= studio * keep;
  } else {
    // MODE 2: ASTROLABE (Engraved Celestial Brass & Obsidian)
    vec3 obsidianOcean = mix(vec3(0.014, 0.015, 0.022), prayer * 0.22, 0.68);
    vec3 brassLand = mix(vec3(0.14, 0.115, 0.075), prayer * 0.82, 0.64) * (0.9 + 0.32 * relief + bump);
    surface = mix(obsidianOcean, brassLand, land);
    surface = mix(surface, uGold * 1.08, shore * 0.78);
    surface *= studio * keep;
  }

  // Ocean solar specular glint
  vec3 halfVec = normalize(sunWorld + viewDir);
  float spec = pow(max(dot(worldN, halfVec), 0.0), 48.0) * (1.0 - land) * smoothstep(-2.0, 12.0, alt);
  surface += mix(uSunrise, vec3(1.0, 0.96, 0.88), 0.5) * spec * 0.28 * keep;

  // Cartographic graticule + Tropics & Polar Circles
  if (uShowGrid > 0.5 || uMode > 1.5) {
    float gridBoost = uMode > 1.5 ? 1.65 : 1.0;
    float latGrid = gridLine(lat, 15.0, 1.15);
    float lngGrid = gridLine(lng, 15.0, 1.15);
    float equator = parallelLine(lat, 0.0, 1.5);
    float tropics = max(parallelLine(lat, 23.436, 1.25), parallelLine(lat, -23.436, 1.25));
    float polars = max(parallelLine(lat, 66.564, 1.2), parallelLine(lat, -66.564, 1.2));

    float graticule = max(max(latGrid, lngGrid) * 0.14, max(equator * 0.36, max(tropics * 0.24, polars * 0.2)));
    surface = mix(surface, uGold, clamp(graticule * 0.46 * gridBoost, 0.0, 0.72));
  }

  // Adhan Wavefront curves (exact real-time prayer transition meridians)
  if (uShowWaves > 0.5 && uHasBounds > 0.5) {
    float pulse = 0.86 + 0.14 * sin(uTime * 2.4 + lat * 0.08);
    vec3 waveGlow = mix(waveCol, vec3(1.0, 0.96, 0.88), 0.42);
    surface += waveCol * waveTrail * 0.16 * keep;
    surface += waveGlow * waveLine * 0.62 * pulse * keep;
  }

  // Solar Sunrise / Sunset terminator fire ring
  float band = exp(-alt * alt / 13.0);
  float core = exp(-alt * alt / 2.1);
  float sunLng = degrees(atan(uSun.z, -uSun.x));
  float delta = mod(lng - sunLng + 180.0, 360.0) - 180.0;
  float morning = smoothstep(8.0, -8.0, delta);
  vec3 ring = mix(uSunset, uSunrise, morning);
  surface += ring * (band * 0.24 + core * 0.98) * mix(0.45, 1.0, keep);

  // Atmospheric limb Fresnel
  float fres = pow(1.0 - abs(dot(viewDir, worldN)), 1.85);
  vec3 limbTint = mix(prayer * 0.65 + uGold * 0.45, uGold, 0.55);
  surface += limbTint * fres * 0.3;

  gl_FragColor = vec4(surface, 1.0);
}
`

export const atmosphereVertex = /* glsl */ `
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorldPos = world.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const atmosphereFragment = /* glsl */ `
precision highp float;

uniform vec3 uSunWorld;
uniform vec3 uAccent;

varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec3 normal = normalize(vWorldNormal);
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float fres = pow(1.0 - abs(dot(viewDir, normal)), 2.75);

  float sunAlign = dot(normal, normalize(uSunWorld));
  float dayGlow = smoothstep(-0.35, 0.75, sunAlign);
  float twilight = exp(-sunAlign * sunAlign / 0.14);

  vec3 nightTint = mix(vec3(0.22, 0.30, 0.62), uAccent, 0.35);
  vec3 dayTint = vec3(0.95, 0.82, 0.54);
  vec3 duskTint = vec3(1.0, 0.52, 0.34);

  vec3 glow = mix(nightTint, dayTint, dayGlow);
  glow = mix(glow, duskTint, twilight * 0.45);

  gl_FragColor = vec4(glow, fres * (0.72 + 0.28 * dayGlow));
}
`

export const qiblaArcVertex = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const qiblaArcFragment = /* glsl */ `
precision highp float;

uniform vec3 uStartColor;
uniform vec3 uEndColor;
uniform float uTime;

varying vec2 vUv;

void main() {
  float t = vUv.x;
  vec3 base = mix(uStartColor, uEndColor, smoothstep(0.0, 1.0, t));

  // Travelling light packets flowing from the selected place toward Makkah (t = 0 -> 1)
  float wave1 = fract(t * 2.2 - uTime * 0.48);
  float packet1 = smoothstep(0.72, 0.98, wave1) * (1.0 - smoothstep(0.98, 1.0, wave1));

  float endFade = smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.95, t);
  vec3 col = mix(base, vec3(1.0, 0.97, 0.88), packet1 * 0.85);
  float alpha = (0.48 + packet1 * 0.52) * endFade;

  gl_FragColor = vec4(col, alpha);
}
`
