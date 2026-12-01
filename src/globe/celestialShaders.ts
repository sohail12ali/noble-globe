/** Shared 3D value noise + fbm used by the clouds, moon and sky shaders. */
const noise3 = /* glsl */ `
float hash31(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x), mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x), mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return v;
}
`

// ---------------------------------------------------------------------------------------------
// City lights: 37k cities, each colored on the GPU by the prayer it is in right now.
// The vertex shader reads the same prayer-boundary texture as the globe, so a city "ignites"
// the instant the adhan wavefront crosses it.
// ---------------------------------------------------------------------------------------------
export const cityLightsVertex = /* glsl */ `
precision highp float;
uniform sampler2D uBounds;
uniform float uBoundRows;
uniform float uHasBounds;
uniform float uMinutes;
uniform vec3 uColors[6];
uniform vec3 uSun;
uniform float uPixelRatio;
uniform float uZoom;
uniform float uHighlight;
uniform float uTime;

attribute vec2 aLatLng;
attribute float aPop;

varying vec3 vColor;
varying float vAlpha;
varying float vCore;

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

void main() {
  float lat = aLatLng.x;
  float lng = aLatLng.y;
  int current = 5;
  float since = 1e6;

  if (uHasBounds > 0.5) {
    float row = (lat + 90.0) / 180.0 * uBoundRows - 0.5;
    float y0 = clamp(floor(row), 0.0, uBoundRows - 1.0);
    float y1 = min(y0 + 1.0, uBoundRows - 1.0);
    float t = clamp(row - y0, 0.0, 1.0);
    for (int i = 0; i < 18; i++) {
      float b0 = boundAt(float(i), y0);
      float b1 = boundAt(float(i), y1);
      if (b0 < 500000.0 && b1 < 500000.0) {
        float delta = uMinutes - (mix(b0, b1, t) - lng * 4.0);
        if (delta >= 0.0 && delta < since) {
          since = delta;
          current = i - 6 * (i / 6);
        }
      }
    }
  }

  vec3 prayer = colorForIndex(current);
  vec3 n = normalize(position);
  float sunDot = dot(n, normalize(uSun));
  float night = 1.0 - smoothstep(-0.10, 0.06, sunDot);

  // Ignition: bright flare for ~10 simulated minutes after the adhan reaches the city
  float ignite = current == 1 ? 0.0 : exp(-since / 6.0);
  float flicker = 0.9 + 0.1 * sin(uTime * 7.0 + lat * 13.0 + lng * 7.0);

  float popScale = clamp(log(aPop / 15000.0) / log(10.0), 0.0, 3.4);
  float size = (0.9 + popScale * 1.25) * (0.55 + 0.45 * night);
  size *= (1.0 + ignite * 2.6);
  size *= clamp(4.4 / uZoom, 0.75, 2.6);

  float keep = (uHighlight < -0.5 || abs(float(current) - uHighlight) < 0.5) ? 1.0 : 0.15;

  vec3 sodium = vec3(1.0, 0.74, 0.42);
  vec3 base = mix(sodium, prayer, 0.55 + 0.25 * (1.0 - night));
  vColor = mix(base, mix(prayer, vec3(1.0), 0.35), ignite) * flicker;
  vAlpha = (0.12 + 0.88 * night + ignite * 0.9) * (0.45 + 0.18 * popScale) * keep;
  vCore = 0.35 + ignite * 0.65;

  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // Cull the far hemisphere so lights never shine through the planet
  vec3 viewN = normalize(mat3(modelViewMatrix) * n);
  float facing = dot(viewN, normalize(-mv.xyz));
  if (facing < 0.02) vAlpha = 0.0;
  gl_PointSize = vAlpha > 0.003 ? size * uPixelRatio * 2.2 : 0.0;
  gl_Position = projectionMatrix * mv;
}
`

export const cityLightsFragment = /* glsl */ `
precision highp float;
varying vec3 vColor;
varying float vAlpha;
varying float vCore;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r2 = dot(c, c) * 4.0;
  if (r2 > 1.0) discard;
  float halo = exp(-r2 * 3.2);
  float core = exp(-r2 * 26.0) * vCore;
  vec3 col = vColor * halo + vec3(1.0, 0.98, 0.92) * core;
  gl_FragColor = vec4(col * vAlpha, 1.0);
}
`

// ---------------------------------------------------------------------------------------------
// Procedural clouds: domain-warped fbm on the sphere, lit by the sun, drifting with the winds.
// ---------------------------------------------------------------------------------------------
export const cloudsVertex = /* glsl */ `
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

export const cloudsFragment = /* glsl */ `
precision highp float;
uniform vec3 uSun;
uniform float uTime;
uniform float uOpacity;
varying vec3 vObj;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
${noise3}

void main() {
  vec3 n = normalize(vObj);
  float lat = asin(clamp(n.y, -1.0, 1.0));
  // Zonal winds: trades blow west near the equator, westerlies east at mid-latitudes
  float wind = (abs(lat) < 0.52 ? -1.0 : 1.0) * 0.004 * uTime;
  float c = cos(wind), s = sin(wind);
  vec3 p = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z);

  vec3 q = p * 2.6;
  vec3 warp = vec3(fbm(q + 3.1), fbm(q + 7.7), fbm(q + 1.3));
  float d = fbm(q * 1.7 + warp * 1.6 + vec3(0.0, uTime * 0.002, 0.0));
  // Belts: ITCZ near the equator and storm tracks at ~50°, clear subtropical highs
  float latDeg = degrees(abs(lat));
  float belt = 0.55 + 0.35 * exp(-pow((latDeg - 3.0) / 9.0, 2.0)) + 0.45 * exp(-pow((latDeg - 52.0) / 14.0, 2.0)) - 0.25 * exp(-pow((latDeg - 25.0) / 8.0, 2.0));
  float cover = smoothstep(0.52, 0.78, d * belt + 0.12);

  float sunDot = dot(n, normalize(uSun));
  float lit = smoothstep(-0.12, 0.25, sunDot);
  vec3 dusk = vec3(1.0, 0.55, 0.32);
  vec3 col = mix(vec3(0.03, 0.035, 0.06), vec3(1.0), lit);
  col = mix(col, dusk, exp(-sunDot * sunDot / 0.012) * 0.7);

  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float limb = smoothstep(0.0, 0.35, abs(dot(viewDir, normalize(vWorldNormal))));
  gl_FragColor = vec4(col, cover * uOpacity * (0.25 + 0.75 * lit) * limb);
}
`

// ---------------------------------------------------------------------------------------------
// Deep sky: hashed starfield + Milky Way band on an inside-out sphere.
// ---------------------------------------------------------------------------------------------
export const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const skyFragment = /* glsl */ `
precision highp float;
uniform float uTime;
varying vec3 vDir;
${noise3}

float starLayer(vec3 d, float scale, float threshold) {
  vec3 p = d * scale;
  vec3 cell = floor(p);
  float h = hash31(cell);
  if (h < threshold) return 0.0;
  vec3 center = cell + 0.5 + (vec3(hash31(cell + 1.3), hash31(cell + 2.7), hash31(cell + 4.1)) - 0.5) * 0.7;
  float dist = length(p - center);
  float twinkle = 0.75 + 0.25 * sin(uTime * (1.0 + h * 3.0) + h * 40.0);
  return smoothstep(0.09, 0.0, dist) * (h - threshold) / (1.0 - threshold) * twinkle;
}

void main() {
  vec3 d = normalize(vDir);
  // Galactic plane, tilted like the real one relative to the celestial equator (~63°)
  vec3 galN = normalize(vec3(0.0, cos(1.1), sin(1.1)));
  float g = dot(d, galN);
  float band = exp(-g * g / 0.018);
  float dust = fbm(d * 5.0 + vec3(2.0));
  float clouds = fbm(d * 2.2) * band;
  vec3 milky = vec3(0.55, 0.58, 0.75) * clouds * 0.22;
  milky += vec3(0.85, 0.7, 0.5) * band * smoothstep(0.35, 0.75, fbm(d * 3.1 + 7.0)) * 0.12;
  milky *= 1.0 - smoothstep(0.45, 0.7, dust) * band * 0.85;

  float stars = starLayer(d, 180.0, 0.92) * 1.1 + starLayer(d, 420.0, 0.955) * 0.7 + starLayer(d, 900.0, 0.97) * 0.45 * (0.3 + band * 2.0);
  vec3 starCol = mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.9, 0.75), hash31(floor(d * 180.0)));
  vec3 col = vec3(0.004, 0.006, 0.014) + milky + starCol * stars;
  gl_FragColor = vec4(col, 1.0);
}
`

// ---------------------------------------------------------------------------------------------
// The Moon: procedural maria and craters, lit by the true sun direction so the phase is real.
// ---------------------------------------------------------------------------------------------
export const moonVertex = /* glsl */ `
varying vec3 vObj;
varying vec3 vWorldNormal;
void main() {
  vObj = position;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const moonFragment = /* glsl */ `
precision highp float;
uniform vec3 uSunWorld;
uniform vec3 uEarthWorld;
varying vec3 vObj;
varying vec3 vWorldNormal;
${noise3}

void main() {
  vec3 n = normalize(vObj);
  float maria = smoothstep(0.48, 0.62, fbm(n * 1.6 + vec3(4.0, 1.0, 2.0)));
  float crater = fbm(n * 9.0);
  float fine = vnoise(n * 40.0);
  vec3 albedo = mix(vec3(0.78, 0.76, 0.72), vec3(0.42, 0.42, 0.44), maria);
  albedo *= 0.82 + crater * 0.3 + fine * 0.08;

  vec3 N = normalize(vWorldNormal);
  float lambert = max(dot(N, normalize(uSunWorld)), 0.0);
  // Earthshine: faint blue fill on the night side of the moon
  float earthshine = max(dot(N, normalize(uEarthWorld)), 0.0) * 0.04;
  vec3 col = albedo * (pow(lambert, 0.85) * 1.35) + vec3(0.35, 0.45, 0.7) * earthshine;
  gl_FragColor = vec4(col, 1.0);
}
`

// ---------------------------------------------------------------------------------------------
// The Sun: camera-facing glow disc with corona streaks.
// ---------------------------------------------------------------------------------------------
export const sunVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv - 0.5;
  // Billboard: keep the quad facing the camera
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec2 scale = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
  mv.xy += position.xy * scale;
  gl_Position = projectionMatrix * mv;
}
`

export const sunFragment = /* glsl */ `
precision highp float;
uniform float uTime;
varying vec2 vUv;

void main() {
  float r = length(vUv) * 2.0;
  float a = atan(vUv.y, vUv.x);
  float disc = smoothstep(0.075, 0.06, r);
  float glow = exp(-r * 7.0) * 1.2 + exp(-r * 2.4) * 0.35;
  float rays = pow(abs(sin(a * 6.0 + uTime * 0.05)), 18.0) * exp(-r * 3.5) * 0.35;
  rays += pow(abs(sin(a * 11.0 - uTime * 0.03)), 30.0) * exp(-r * 4.5) * 0.25;
  vec3 col = vec3(1.0, 0.97, 0.9) * disc * 2.0 + vec3(1.0, 0.82, 0.55) * glow + vec3(1.0, 0.85, 0.6) * rays;
  float alpha = clamp(disc + glow + rays, 0.0, 1.0) * smoothstep(1.0, 0.7, r);
  gl_FragColor = vec4(col, alpha);
}
`
