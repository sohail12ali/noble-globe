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
uniform float uBandOpacity[6];
uniform float uFlow;
uniform float uDots;
uniform float uDotStep;
uniform float uDotSize;
uniform float uDotBase;
uniform float uDotOcean;

varying vec3 vObj;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

float opacityForIndex(int idx) {
  if (idx == 0) return uBandOpacity[0];
  if (idx == 1) return uBandOpacity[1];
  if (idx == 2) return uBandOpacity[2];
  if (idx == 3) return uBandOpacity[3];
  if (idx == 4) return uBandOpacity[4];
  return uBandOpacity[5];
}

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
  out float afterGlow,
  out float sinceOut,
  out float opacityOut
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
  float since = 1e6;
  float opac = uBandOpacity[5];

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
      opac = mix(opac, opacityForIndex(pIdx), edgeT);
      if (delta >= 0.0 && delta < since) since = delta;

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
  sinceOut = since;
  opacityOut = opac;
}

uniform vec3 uRippleDir[12];
uniform vec3 uRippleMeta[12];
uniform float uRippleCount;
uniform float uVeil;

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
  float since = 0.0;
  float bandOp = 1.0;

  if (uHasBounds > 0.5) {
    evaluatePrayer(lat, lng, prayer, keep, waveCol, waveLine, waveTrail, since, bandOp);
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
  float ice = 0.0;

  if (uHasEarth > 0.5) {
    earth = texture2D(uEarth, uv).rgb;
    float waterScore = earth.b - max(earth.r, earth.g) * 0.9;
    float landRaw = 1.0 - smoothstep(0.018, 0.068, waterScore);
    float edge = max(fwidth(landRaw), 0.0038);
    land = smoothstep(0.5 - edge, 0.5 + edge, landRaw);
    shore = 1.0 - smoothstep(0.0, edge * 1.55, abs(landRaw - 0.5));
    relief = clamp(dot(earth, vec3(0.28, 0.52, 0.2)), 0.0, 1.0);
    shallow = (1.0 - land) * smoothstep(0.16, 0.02, waterScore);
    ice = smoothstep(0.62, 0.82, min(earth.r, min(earth.g, earth.b)));
  }

  float bump = clamp((dFdx(relief) - dFdy(relief)) * 6.5, -0.14, 0.14) * land;
  float studio = 0.74 + 0.26 * clamp(dot(worldN, normalize(vec3(-0.42, 0.74, 0.44))), 0.0, 1.0);

  vec3 surface = prayer;
  float nightness = 1.0 - smoothstep(-6.0, 4.0, alt);

  if (uMode < 0.5) {
    // MODE 0: LIVING EARTH - photoreal day/night with luminous prayer veils
    float lambert = clamp(sunDot, 0.0, 1.0);
    float dayLight = smoothstep(-0.06, 0.18, sunDot) * (0.35 + 0.75 * pow(lambert, 0.65));
    vec3 day = pow(earth, vec3(0.92)) * 1.18 * (1.0 + bump * 1.4);
    day = mix(day, day * vec3(0.86, 0.96, 1.12), (1.0 - land) * 0.5);

    vec3 night = mix(vec3(0.004, 0.008, 0.02), earth * 0.06 + vec3(0.006, 0.008, 0.016), land);

    // Civil / nautical / astronomical twilight on the ground
    float civil = exp(-pow((alt + 3.0) / 3.6, 2.0));
    float deep = exp(-pow((alt + 12.0) / 6.0, 2.0));
    vec3 twilightCol = mix(vec3(0.42, 0.14, 0.08), vec3(0.95, 0.46, 0.18), smoothstep(-6.0, 1.0, alt));

    surface = mix(night, day, dayLight);
    surface += twilightCol * civil * 0.22 * (0.5 + 0.5 * land);
    surface += vec3(0.05, 0.06, 0.16) * deep * 0.35;

    // Prayer veil: a tint by day, a glow by night so the bands read on the dark side
    surface = mix(surface, surface * (0.65 + prayer * 0.7), uVeil * bandOp * 0.55 * (1.0 - nightness));
    surface += prayer * (0.03 + 0.12 * nightness) * uVeil * bandOp;
    surface *= mix(0.32, 1.0, keep);
  } else if (uMode < 1.5) {
    // MODE 1: SACRED BANDS (painted prayer cartography)
    vec3 landCol = prayer * mix(0.92, 1.12, relief) * (1.0 + bump * 0.85);
    vec3 deepOcean = mix(vec3(0.01, 0.016, 0.032), prayer * 0.52, 0.88);
    vec3 reefOcean = mix(deepOcean, prayer * 0.74, shallow * 0.45);
    surface = mix(reefOcean, landCol, land);
    surface = mix(surface, uGold, shore * 0.5);
    float dayFactor = 0.62 + 0.42 * smoothstep(-0.22, 0.65, sunDot);
    vec3 natural = earth * (0.25 + 0.85 * smoothstep(-0.1, 0.3, sunDot));
    surface = mix(natural, surface, bandOp);
    surface *= studio * dayFactor * keep;
  } else {
    // MODE 2: ASTROLABE (engraved brass & obsidian)
    vec3 obsidianOcean = mix(vec3(0.014, 0.015, 0.022), prayer * 0.22, 0.68);
    vec3 brassLand = mix(vec3(0.14, 0.115, 0.075), prayer * 0.82, 0.64) * (0.9 + 0.32 * relief + bump);
    surface = mix(obsidianOcean, brassLand, land);
    surface = mix(surface, uGold * 1.08, shore * 0.78);
    surface = mix(vec3(dot(surface, vec3(0.33))) * vec3(0.8, 0.72, 0.55), surface, bandOp);
    surface *= studio * keep;
  }

  // Dotted land: draw the continents as a grid of round dots, each wearing the prayer
  // at its centre (Dot-matrix globe style). Rows are evenly spaced in latitude; each
  // parallel holds a whole number of dots so spacing stays even toward the poles.
  if (uDots > 0.5) {
    float stepDeg = uDotStep;
    float latC = (floor(lat / stepDeg) + 0.5) * stepDeg;
    float cosC = max(cos(radians(latC)), 0.08);
    float nCells = max(1.0, floor(360.0 * cosC / stepDeg));
    float lngStep = 360.0 / nCells;
    float lngC = (floor((lng + 180.0) / lngStep) + 0.5) * lngStep - 180.0;
    float cLat = cos(radians(latC));
    vec3 cDir = vec3(-cos(radians(lngC)) * cLat, sin(radians(latC)), sin(radians(lngC)) * cLat);

    float dAng = degrees(acos(clamp(dot(n, cDir), -1.0, 1.0)));
    float rad = stepDeg * 0.5 * uDotSize;
    float aa = max(fwidth(dAng) * 0.9, 1e-4);
    float dotMask = 1.0 - smoothstep(rad - aa, rad + aa, dAng);
    // Sub-pixel dots fade instead of shimmering when the globe is far away
    dotMask *= clamp(rad / (aa * 1.6), 0.0, 1.0);

    // Land test at the dot centre so every dot is whole (never half land, half sea)
    vec3 ce = texture2D(uEarth, vec2((lngC + 180.0) / 360.0, (latC + 90.0) / 180.0)).rgb;
    float cLand = uHasEarth > 0.5 ? 1.0 - smoothstep(0.018, 0.068, ce.b - max(ce.r, ce.g) * 0.9) : 1.0;
    cLand = smoothstep(0.35, 0.65, cLand);

    // Prayer at the dot centre, so each dot is a single colour
    vec3 cPrayer = uColors[5];
    float cKeep = 1.0;
    float cOp = 1.0;
    if (uHasBounds > 0.5) {
      vec3 wc;
      float wl;
      float wt;
      float sc;
      evaluatePrayer(latC, lngC, cPrayer, cKeep, wc, wl, wt, sc, cOp);
    }

    float cSun = dot(cDir, sunDir);
    float daylight = smoothstep(-0.14, 0.18, cSun);
    vec3 neutral = mix(vec3(0.42, 0.44, 0.5), vec3(0.86, 0.84, 0.78), daylight);
    vec3 dotCol = mix(neutral, cPrayer * (1.05 + 0.25 * daylight), clamp(cOp, 0.0, 1.0));
    dotCol *= mix(0.55, 1.0, daylight) * mix(0.22, 1.0, cKeep);

    // Background: how much of the underlying map shows between the dots
    vec3 bg = mix(vec3(0.008, 0.011, 0.024), surface, uDotBase);
    float oceanDot = (1.0 - cLand) * uDotOcean;
    surface = bg;
    surface = mix(surface, dotCol, dotMask * cLand);
    surface = mix(surface, neutral * 0.35, dotMask * oceanDot * 0.6);
    land = cLand * dotMask;
  }

  // Ocean sun glint
  vec3 halfVec = normalize(sunWorld + viewDir);
  float nh = max(dot(worldN, halfVec), 0.0);
  float glint = (pow(nh, 220.0) * 1.6 + pow(nh, 28.0) * 0.18) * (1.0 - land) * (1.0 - ice) * smoothstep(-1.0, 8.0, alt);
  surface += vec3(1.0, 0.92, 0.78) * glint * (uMode < 0.5 ? 0.9 : 0.3) * keep;

  if (uShowGrid > 0.5 || uMode > 1.5) {
    float gridBoost = uMode > 1.5 ? 1.65 : (uMode < 0.5 ? 0.6 : 1.0);
    float latGrid = gridLine(lat, 15.0, 1.15);
    float lngGrid = gridLine(lng, 15.0, 1.15);
    float equator = parallelLine(lat, 0.0, 1.5);
    float tropics = max(parallelLine(lat, 23.436, 1.25), parallelLine(lat, -23.436, 1.25));
    float polars = max(parallelLine(lat, 66.564, 1.2), parallelLine(lat, -66.564, 1.2));
    float graticule = max(max(latGrid, lngGrid) * 0.14, max(equator * 0.36, max(tropics * 0.24, polars * 0.2)));
    surface = mix(surface, uGold, clamp(graticule * 0.46 * gridBoost, 0.0, 0.72));
  }

  // Adhan wavefronts: the exact curves where each prayer is beginning right now
  if (uShowWaves > 0.5 && uHasBounds > 0.5) {
    float pulse = 0.82 + 0.18 * sin(uTime * 2.4 + lat * 0.08);
    vec3 waveGlow = mix(waveCol, vec3(1.0, 0.97, 0.9), 0.45);
    surface += waveCol * waveTrail * 0.18 * keep;
    surface += waveGlow * waveLine * 0.75 * pulse * keep;
  }

  // Flowing colour waves: stripes in prayer-time space drifting westward, the direction
  // each prayer travels as the Earth turns beneath the sun
  if (uFlow > 0.001 && uHasBounds > 0.5 && since < 1e5) {
    float phase = since / 42.0 + uTime * 0.12;
    float stripe = pow(0.5 + 0.5 * sin(phase * 6.2831853), 3.0);
    float fadeIn = smoothstep(0.0, 6.0, since);
    surface += prayer * stripe * fadeIn * uFlow * bandOp * keep * (uMode < 0.5 ? (0.05 + 0.13 * nightness) : 0.16);
  }

  // Adhan ripples: rings spreading from great cities where the call has just begun
  for (int i = 0; i < 12; i++) {
    if (float(i) >= uRippleCount) break;
    float ang = degrees(acos(clamp(dot(n, normalize(uRippleDir[i])), -1.0, 1.0)));
    if (ang > 9.0) continue;
    float strength = uRippleMeta[i].x;
    vec3 rc = colorForIndex(int(uRippleMeta[i].y + 0.5));
    float phase = uRippleMeta[i].z;
    for (int k = 0; k < 3; k++) {
      float t = fract(uTime * 0.32 + phase + float(k) / 3.0);
      float radius = t * 7.5;
      float w = 0.16 + t * 0.35;
      float ring = exp(-pow((ang - radius) / w, 2.0)) * (1.0 - t) * (1.0 - t);
      surface += mix(rc, vec3(1.0), 0.3) * ring * 0.85 * strength;
    }
    surface += rc * exp(-ang * ang / 0.25) * 0.6 * strength;
  }

  // Solar terminator fire ring
  float band = exp(-alt * alt / 13.0);
  float core = exp(-alt * alt / 2.1);
  float sunLng = degrees(atan(uSun.z, -uSun.x));
  float delta = mod(lng - sunLng + 180.0, 360.0) - 180.0;
  float morning = smoothstep(8.0, -8.0, delta);
  vec3 ring = mix(uSunset, uSunrise, morning);
  float ringGain = uMode < 0.5 ? 0.4 : 1.0;
  surface += ring * (band * 0.24 + core * 0.98) * mix(0.45, 1.0, keep) * ringGain;

  // Atmospheric limb: Rayleigh blue on the lit side, prayer-tinted on the night side
  float fres = pow(1.0 - abs(dot(viewDir, worldN)), 2.2);
  float litLimb = smoothstep(-0.25, 0.4, dot(worldN, sunWorld));
  vec3 limbTint = uMode < 0.5
    ? mix(prayer * 0.35 + vec3(0.04, 0.06, 0.16), vec3(0.32, 0.56, 1.0), litLimb)
    : mix(prayer * 0.65 + uGold * 0.45, uGold, 0.55);
  surface += limbTint * fres * (uMode < 0.5 ? 0.65 : 0.3);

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
  float rim = 1.0 - abs(dot(viewDir, normal));
  float shell = pow(rim, 3.0);

  vec3 sunDir = normalize(uSunWorld);
  float sunAlign = dot(normal, sunDir);
  float dayGlow = smoothstep(-0.3, 0.6, sunAlign);
  float twilight = exp(-sunAlign * sunAlign / 0.05);
  // Forward scattering when looking toward the sun through the limb
  float forward = pow(max(dot(-viewDir, sunDir), 0.0), 6.0);

  vec3 rayleigh = vec3(0.30, 0.55, 1.0);
  vec3 dusk = vec3(1.0, 0.45, 0.22);
  vec3 nightTint = mix(vec3(0.10, 0.14, 0.34), uAccent, 0.4);

  vec3 glow = mix(nightTint * 0.7, rayleigh, dayGlow);
  glow = mix(glow, dusk, twilight * 0.6);
  glow += vec3(1.0, 0.75, 0.45) * forward * 1.2 * smoothstep(-0.2, 0.2, sunAlign);

  float alpha = shell * (0.25 + 0.85 * dayGlow + twilight * 0.4);
  gl_FragColor = vec4(glow, alpha);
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
