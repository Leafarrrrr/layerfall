/* Layerfall - a small WebGL2 engine, no library. Flat-shaded models lit by one key light with shadows plus a
   few point lights, an HDR picture with bloom, glowing sprites, and crisp labels on top.
   World units are board tiles: x right, y down the screen, z up towards you. */
(function (LF) {
  'use strict';
  const MAXL = 12, INST = 16, SPR = 17, LAB = 12; // lights per layer; floats per model, sprite and label
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const hexes = new Map();
  /* '#rrggbb' -> linear light [r, g, b]. The arrays are shared: never write to them. */
  const rgb = (h) => { let c = hexes.get(h); if (!c) { const n = parseInt(h.slice(1), 16); c = [lin(((n >> 16) & 255) / 255), lin(((n >> 8) & 255) / 255), lin((n & 255) / 255)]; hexes.set(h, c); } return c; };
  LF.rgb = rgb;

  /* ---------- turning things: quaternions [x, y, z, w] ---------- */
  const Q = (LF.Q = {
    id: [0, 0, 0, 1],
    yaw: (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)],
    axis: (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; },
    mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  });

  /* ---------- camera ----------
     s: pixels per tile at the target. dist: how far back the camera stands (smaller = stronger perspective).
     tilt 0 looks straight down; cx, cy: where on the screen the target sits. */
  LF.camera = function (o) {
    const { tx, ty, tz, yaw, tilt, s, dist, cx, cy, vw, vh } = o;
    const ct = Math.cos(yaw), st = Math.sin(yaw), cp = Math.cos(tilt), sp = Math.sin(tilt), f = s * dist;
    const n = Math.max(0.5, dist - 16), fr = dist + 46, A = (fr + n) / (fr - n), B = (-2 * fr * n) / (fr - n);
    // view axes as rows over (x, y, z, 1)
    const X = [ct, -st, 0, -ct * tx + st * ty], Y = [cp * st, cp * ct, -sp, -cp * (st * tx + ct * ty) + sp * tz], Z = [sp * st, sp * ct, cp, -sp * (st * tx + ct * ty) - cp * tz];
    const W = [-Z[0], -Z[1], -Z[2], dist - Z[3]], m = new Float32Array(16), kx = (2 * cx) / vw - 1, ky = 1 - (2 * cy) / vh;
    for (let i = 0; i < 4; i++) { m[i * 4] = kx * W[i] + ((2 * f) / vw) * X[i]; m[i * 4 + 1] = ky * W[i] - ((2 * f) / vh) * Y[i]; m[i * 4 + 2] = A * W[i] + (i === 3 ? B : 0); m[i * 4 + 3] = W[i]; }
    return {
      o, vp: m, s, right: [ct, -st, 0], up: [-cp * st, -cp * ct, sp], back: [Z[0], Z[1], Z[2]], eye: [tx + dist * Z[0], ty + dist * Z[1], tz + dist * Z[2]],
      /* world point -> [screen x, screen y, pixels per tile there] */
      proj(x, y, z) { const w = W[0] * x + W[1] * y + W[2] * z + W[3], k = f / w; return [cx + k * (X[0] * x + X[1] * y + X[3]), cy + k * (Y[0] * x + Y[1] * y + Y[2] * z + Y[3]), k]; },
      /* the point at height z under a screen position */
      hit(sx, sy, z) { const u = (sx - cx) / f, v = (sy - cy) / f, h = z - tz, yr = (v * (dist - h * cp) + h * sp) / (cp + v * sp), xr = u * (dist - yr * sp - h * cp); return { x: tx + xr * ct + yr * st, y: ty - xr * st + yr * ct }; },
    };
  };

  /* ---------- shaders ---------- */
  const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2DShadow;\n';
  const ROT = 'vec3 rot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }\n';
  const PLACE = `
    vec3 p = aPos;
    if (aNrm.w != 0.0) p.z += abs(p.y) * aNrm.w * (sin(uTime * 13.0 + iFx.w) * 0.9 + 0.25); // wings
    p.z *= 1.0 - iFx.x; p.xy *= 1.0 + iFx.x * 0.45;
    vec3 q = rot(iRot, p * iPos.w) + iPos.xyz;`;
  const SOLID_VS = `
    layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec4 aCol; layout(location=3) in vec4 aMat;
    layout(location=4) in vec4 iPos; layout(location=5) in vec4 iRot; layout(location=6) in vec4 iTint; layout(location=7) in vec4 iFx;
    uniform mat4 uVP, uSM; uniform float uZ, uTime; uniform vec3 uEye; uniform int uNL; uniform vec4 uLP[${MAXL}]; uniform vec3 uLC[${MAXL}];
    out vec3 vP, vN, vC, vLit, vS; out vec4 vM; out float vH; flat out vec4 vF; flat out float vFlash;
    ${ROT}
    vec3 lin(vec3 c){ return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
    void main(){ ${PLACE}
      vec3 n = normalize(rot(iRot, aNrm.xyz)), l = vec3(0.0);
      for (int i = 0; i < uNL; i++) { vec3 d = uLP[i].xyz - q; float k = 1.0 - dot(d, d) * uLP[i].w; if (k > 0.0) l += uLC[i] * k * k * (0.3 + 0.7 * max(dot(n, normalize(d)), 0.0)); }
      l /= 1.0 + 0.28 * max(l.r, max(l.g, l.b)); // many blasts at once must not bleach the colours
      vP = q; vN = n; vLit = l; vM = aMat; vF = iFx; vFlash = iTint.a; vH = p.z;
      vC = mix(lin(aCol.rgb), iTint.rgb, aCol.a);
      vec4 s = uSM * vec4(q + n * 0.03, 1.0); vS = s.xyz * 0.5 + 0.5;
      gl_Position = uVP * vec4(q.xy, q.z + uZ, 1.0);
    }`;
  const LIGHT = `
    uniform sampler2DShadow uShadow; uniform sampler2D uNoise; uniform vec3 uEye, uKey, uKeyC, uSky, uGnd, uFog, uIrisC; uniform vec4 uIris; uniform float uDim, uShOn, uShPx, uTime;
    float shade(){ if (uShOn < 0.5) return 1.0; vec2 e = min(vS.xy, 1.0 - vS.xy); if (min(e.x, e.y) < 0.0 || vS.z > 1.0) return 1.0;
      float s = texture(uShadow, vec3(vS.xy + vec2(-0.7, -0.25) * uShPx, vS.z)) + texture(uShadow, vec3(vS.xy + vec2(0.25, -0.7) * uShPx, vS.z)) + texture(uShadow, vec3(vS.xy + vec2(0.7, 0.25) * uShPx, vS.z)) + texture(uShadow, vec3(vS.xy + vec2(-0.25, 0.7) * uShPx, vS.z));
      return s * 0.25; }
    float iris(){ if (uIris.z <= 0.0) return 0.0; float d = distance(vP.xy, uIris.xy) - uIris.z; if (d < 0.0) discard; return exp(-d * 5.0); }`;
  const SOLID_FS = `
    in vec3 vP, vN, vC, vLit, vS; in vec4 vM; in float vH; flat in vec4 vF; flat in float vFlash; out vec4 o; ${LIGHT}
    void main(){
      float edge = iris();
      vec3 N = normalize(vN), V = normalize(uEye - vP), R = reflect(-V, N), alb = vC;
      float cut = 0.0;
      if (vF.z > 0.0) { float h = vF.z - vH; if (h < 0.0) discard; cut = exp(-h * 26.0); } // being put together, from the ground up
      if (vM.z > 0.0) alb *= 1.0 + (texture(uNoise, vP.xy * 0.31 + vP.z * 0.17).b - 0.5) * vM.z;
      float s = shade(), nl = max(dot(N, uKey), 0.0), rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
      vec3 c = alb * (mix(uGnd, uSky, N.z * 0.5 + 0.5) * vM.y + uKeyC * nl * s + vLit);
      float soft = smoothstep(0.62, 0.97, dot(R, uKey)) * (0.25 + 0.75 * s) + 0.22 * smoothstep(0.75, 0.95, dot(R, vec3(0.62, 0.35, 0.70)));
      c += (mix(vec3(1.0), alb * 1.6, 0.35) * soft + vLit * 0.35) * vM.w * vM.w * 1.1 + alb * rim * vM.w * 0.7;
      c += vC * vM.x * vM.x * 4.6;
      if (vF.y > 0.0) c = mix(c, vec3(0.30, 0.72, 1.0) * (0.42 + 0.75 * nl) + rim * vec3(0.7, 1.0, 1.2), vF.y * 0.78);
      c = mix(c, vec3(2.4), vFlash);
      c += cut * vec3(1.6, 2.2, 3.0);
      c = mix(c, uFog, uDim) + uIrisC * edge * 2.5;
      o = vec4(c, 1.0);
    }`;
  /* stone: chips of slightly different grey, and patches of coloured chips spilled along the road */
  const BOARD_FS = `
    in vec3 vP, vN, vC, vLit, vS; in vec4 vM; in float vH; flat in vec4 vF; flat in float vFlash; out vec4 o; ${LIGHT}
    uniform vec3 uSt0, uSt1, uSt2; uniform float uSeed;
    vec2 tri(vec2 p, float k){ vec2 g = p * k, c = floor(g), f = g - c; float h = step(1.0, f.x + f.y); return (c + mix(vec2(0.33), vec2(0.67), h)) / k; }
    float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main(){
      float edge = iris();
      vec3 N = normalize(vN), V = normalize(uEye - vP), alb = vC;
      if (vM.z > 0.0) {
        float g = texture(uNoise, vP.xy * 0.23 + vP.z * 0.21).b, w = texture(uNoise, vP.xy * 0.061 + 0.37).r;
        alb *= 1.0 + ((g - 0.5) * 0.55 + (w - 0.5) * 0.5) * vM.z;
      }
      if (vM.w > 0.5) { // the road
        vec2 q = tri(vP.xy, 6.2); float r = hash(q * 6.2 + uSeed);
        float a = texture(uNoise, q * 0.052 + uSeed).r, b = texture(uNoise, q * 0.13 + uSeed * 1.7).g, m = smoothstep(0.55, 0.70, a * 0.62 + b * 0.38 + (r - 0.5) * 0.10);
        float k = texture(uNoise, q * 0.031 - uSeed).g; vec3 st = k < 0.47 ? uSt0 : k < 0.55 ? uSt1 : uSt2;
        alb = mix(alb, st * (0.35 + 0.65 * r), m * step(0.30, r) * 0.80);
      }
      float s = shade(), nl = max(dot(N, uKey), 0.0);
      vec3 c = alb * (mix(uGnd, uSky, N.z * 0.5 + 0.5) * vM.y + uKeyC * nl * s + vLit * 1.25);
      float soft = smoothstep(0.70, 0.99, dot(reflect(-V, N), uKey)); c += (soft * 0.10 * s + vLit * 0.05) * vM.y;
      float gl = vM.x; if (vM.x > 0.0 && vM.w > 0.0 && vM.w < 0.5) { float ph = fract(vM.w * 2.04 * 2.0 - uTime * 0.30); gl *= 0.42 + 0.95 * ph * ph * ph * ph * ph; } // light running along the road
      c += vC * gl * gl * 4.6;
      c = mix(c, uFog, uDim) + uIrisC * edge * 2.5;
      o = vec4(c, 1.0);
    }`;
  const HOLO_FS = `
    in vec3 vP, vN, vC, vLit, vS; in vec4 vM; in float vH; flat in vec4 vF; flat in float vFlash; out vec4 o;
    uniform vec3 uEye; uniform float uTime, uZ; uniform vec4 uHolo;
    void main(){ vec3 base = mix(vC, uHolo.rgb, uHolo.a), N = normalize(vN), V = normalize(uEye - vP); float rim = pow(1.0 - abs(dot(N, V)), 1.6), nl = max(dot(N, vec3(-0.45, -0.52, 0.72)), 0.0);
      float scan = 0.72 + 0.28 * step(0.5, fract((vP.z + uZ) * 16.0 - uTime * 1.4)), a = vF.y;
      vec3 c = base * (0.30 + 0.55 * nl + 1.9 * rim) * scan + base * vM.x * vM.x * 3.0; o = vec4(c * a, a * 0.42); }`;
  const DEPTH_VS = `
    layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=4) in vec4 iPos; layout(location=5) in vec4 iRot; layout(location=7) in vec4 iFx;
    uniform mat4 uSM; uniform float uTime; out float vCut; ${ROT}
    void main(){ ${PLACE} vCut = iFx.z > 0.0 ? iFx.z - p.z : 1.0; gl_Position = uSM * vec4(q, 1.0); }`;
  const DEPTH_FS = 'in float vCut; void main(){ if (vCut < 0.0) discard; }';
  const FULL_VS = 'out vec2 vUv; void main(){ vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';
  /* behind the boards: the inside of a huge dark cut stone, lit softly by the layer you are on */
  const BACK_FS = `
    in vec2 vUv; out vec4 o; uniform vec2 uRes, uMid; uniform vec3 uTint; uniform float uTime, uTile, uGlow;
    float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main(){
      vec2 p = (gl_FragCoord.xy - uMid) / uTile;
      vec2 g = mat2(0.94, -0.34, 0.34, 0.94) * p * 0.17 + vec2(uTime * 0.004, 0.0) + 40.0, c = floor(g), f = g - c; float h = step(f.x * 0.8 + 0.1, f.y);
      float t = hash(c + h * 71.0), r = length(p * vec2(1.0, 0.8));
      vec3 base = mix(vec3(0.0052, 0.0058, 0.0074), vec3(0.0098, 0.0108, 0.0135), t);
      vec3 col = base * (1.0 + 1.2 * exp(-r * r * 0.012)) + uTint * uGlow * exp(-r * r * 0.016) * (0.7 + 0.6 * t);
      o = vec4(col, 1.0);
    }`;
  const SPRITE_VS = `
    layout(location=0) in vec2 aC; layout(location=1) in vec3 iP; layout(location=2) in vec3 iU; layout(location=3) in vec3 iV; layout(location=4) in vec4 iCol; layout(location=5) in vec4 iT;
    uniform mat4 uVP; out vec2 vUv; flat out vec4 vCol; flat out vec4 vT;
    void main(){ vUv = aC; vCol = iCol; vT = iT; gl_Position = uVP * vec4(iP + iU * aC.x + iV * aC.y, 1.0); gl_Position.z -= iT.w * gl_Position.w; }`;
  const SPRITE_FS = `
    in vec2 vUv; flat in vec4 vCol; flat in vec4 vT; out vec4 o; uniform sampler2D uNoise; uniform float uTime;
    void main(){
      int k = int(vT.x + 0.5); vec2 p = vUv; float a = 0.0, d = length(p); vec3 c = vCol.rgb;
      if (k == 0) { a = max(0.0, 1.0 - d * d); a *= a * a; }                                                        // soft glow
      else if (k == 1) { float w = vT.y, r = 1.0 - w; a = smoothstep(w, w * 0.25, abs(d - r)) + vT.z * smoothstep(r, r * 0.35, d) * step(d, r); } // ring
      else if (k == 2) { float t = clamp(p.x * 0.5 + 0.5, 0.0001, 1.0); a = pow(t, vT.y) * exp(-p.y * p.y * vT.z) * smoothstep(1.0, 0.94, t) * smoothstep(1.0, 0.7, abs(p.y)); } // streak, bright at the front
      else if (k == 3) { float n = texture(uNoise, p * 0.21 + vT.yz).r; a = smoothstep(1.0, 0.1, d + (n - 0.5) * 1.5); a *= a; }                 // smoke
      else if (k == 4) { float an = abs(mod(atan(p.y, p.x) + 0.5236, 1.0472) - 0.5236), x = d * cos(an), y = d * sin(an); float b = min(abs(y), min(abs(abs(x - 0.5) * 0.9 - y + 0.0) + step(0.72, x), abs(abs(x - 0.78) * 0.9 - y) + step(0.98, x))); a = smoothstep(0.11, 0.03, b) * step(x, 0.98); } // snowflake
      else if (k == 5) { float n = texture(uNoise, p * 0.17 + vT.yz).r; a = smoothstep(0.95, 0.25, d + (n - 0.5) * 0.9); }                        // scorch mark
      else if (k == 6) { float w = vT.y, r = 1.0 - w * 1.5, an = atan(p.y, p.x) / 6.28318 * vT.z; a = smoothstep(w, w * 0.4, abs(d - r)) * smoothstep(0.30, 0.24, abs(fract(an + uTime * 0.25) - 0.5)) + 0.05 * step(d, r); } // dashed circle
      else if (k == 7) { vec2 q = abs(p); float m = max(q.x, q.y), w = vT.y; a = smoothstep(1.0, 0.985, m) * smoothstep(1.0 - w, 1.0 - w * 0.8, m) * step(1.0 - vT.z, min(q.x, q.y)); } // corner brackets
      else if (k == 8) { float x = abs(p.x), y = p.y * 0.5 + 0.5; a = smoothstep(1.0, 0.0, x) * 0.32 + smoothstep(0.30, 0.0, abs(x - 0.72)) * 0.30;     // light in a shaft
        for (int i = 0; i < 5; i++) { float fi = float(i), sx = sin(fi * 12.9 + vT.y) * 0.62, yy = fract(uTime * (0.55 + 0.12 * fi) + fi * 0.37 + vT.y); a += smoothstep(0.06, 0.0, abs(p.x - sx)) * smoothstep(0.0, 0.12, y - yy) * smoothstep(0.20, 0.12, y - yy) * 1.6; } }
      else if (k == 9) { a = smoothstep(1.0, vT.y, d); }                                                             // disc
      else if (k == 10) { float t = p.x * 0.5 + 0.5; a = exp(-p.y * p.y * vT.z) * smoothstep(1.0, 0.7, abs(p.y)) * smoothstep(0.0, vT.y, t) * smoothstep(1.0, 1.0 - vT.y, t); } // even beam
      if (!(a > 0.003)) discard;
      o = vec4(min(c * a, vec3(40.0)), clamp(a, 0.0, 1.0) * vCol.a);
    }`;
  const DOWN_FS = `
    in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uCut;
    vec3 t(float x, float y){ return clamp(texture(uTex, vUv + vec2(x, y) * uTexel).rgb, vec3(0.0), vec3(24.0)); }
    void main(){
      vec3 c = t(0.0, 0.0) * 0.125 + (t(-2.0, 2.0) + t(2.0, 2.0) + t(-2.0, -2.0) + t(2.0, -2.0)) * 0.03125 + (t(0.0, 2.0) + t(-2.0, 0.0) + t(2.0, 0.0) + t(0.0, -2.0)) * 0.0625 + (t(-1.0, 1.0) + t(1.0, 1.0) + t(-1.0, -1.0) + t(1.0, -1.0)) * 0.125;
      if (uCut > 0.0) { float b = max(c.r, max(c.g, c.b)), q = clamp(b - uCut + 0.25, 0.0, 0.5); q = q * q / 1.0001; c *= max(q, b - uCut) / max(b, 1e-4); }
      o = vec4(c, 1.0);
    }`;
  const UP_FS = `
    in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uTexel;
    vec3 t(float x, float y){ return texture(uTex, vUv + vec2(x, y) * uTexel).rgb; }
    void main(){ o = vec4((t(0.0, 0.0) * 4.0 + (t(-1.0, 0.0) + t(1.0, 0.0) + t(0.0, -1.0) + t(0.0, 1.0)) * 2.0 + t(-1.0, -1.0) + t(1.0, -1.0) + t(-1.0, 1.0) + t(1.0, 1.0)) / 16.0, 1.0); }`;
  const FINAL_FS = `
    in vec2 vUv; out vec4 o; uniform sampler2D uScene, uGlowT; uniform vec2 uRes; uniform float uBloom, uVig, uExp, uSplit, uTime, uAlpha; uniform vec4 uWash;
    vec3 neutral(vec3 c){ float x = min(c.r, min(c.g, c.b)); c -= x < 0.08 ? x - 6.25 * x * x : 0.04; float p = max(c.r, max(c.g, c.b)); if (p < 0.76) return c;
      float n = 1.0 - 0.0576 / (p + 0.24 - 0.76); c *= n / p; return mix(c, vec3(n), 1.0 - 1.0 / (0.15 * (p - n) + 1.0)); }
    float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main(){
      vec2 d = vUv - 0.5; vec4 s = texture(uScene, vUv); vec3 g = texture(uGlowT, vUv).rgb;
      if (uSplit > 0.0) { vec2 k = d * uSplit; s.r = texture(uScene, vUv + k).r; s.b = texture(uScene, vUv - k).b; }
      vec3 c = s.rgb + g * uBloom; c *= 1.0 - uVig * smoothstep(0.16, 0.62, dot(d, d) * 1.35);
      c = mix(c, uWash.rgb, uWash.a);
      c = clamp(neutral(c * uExp), 0.0, 1.0); c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      c += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.014;
      float al = mix(1.0, clamp(s.a + max(g.r, max(g.g, g.b)) * uBloom * 1.1, 0.0, 1.0), uAlpha);
      o = vec4(max(c, 0.0), al);
    }`;
  const LABEL_VS = `
    layout(location=0) in vec2 aC; layout(location=1) in vec4 iR; layout(location=2) in vec4 iUv; layout(location=3) in vec4 iCol; uniform vec2 uRes; out vec2 vUv; flat out vec4 vCol; flat out float vK;
    void main(){ vec2 k = aC * 0.5 + 0.5, p = (iR.xy + iR.zw * k) / uRes; vUv = iUv.xy + iUv.zw * k; vCol = iCol; vK = iUv.z; gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0); }`;
  const LABEL_FS = `
    in vec2 vUv; flat in vec4 vCol; flat in float vK; out vec4 o; uniform sampler2D uTex;
    void main(){ if (vK <= 0.0) { o = vec4(vCol.rgb * vCol.a, vCol.a); return; } vec4 t = texture(uTex, vUv); o = vec4(t.rgb * vCol.rgb, t.a) * vCol.a; }`;

  /* ---------- helpers ---------- */
  class Prog {
    constructor(gl, vs, fs, name) {
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, HEAD + src); gl.compileShader(s); return s; };
      const p = (this.p = gl.createProgram()), a = sh(gl.VERTEX_SHADER, vs), b = sh(gl.FRAGMENT_SHADER, fs);
      gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(name + ': ' + (gl.getShaderInfoLog(a) || gl.getShaderInfoLog(b) || gl.getProgramInfoLog(p)));
      this.u = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < n; i++) { const k = gl.getActiveUniform(p, i).name; this.u[k.replace('[0]', '')] = gl.getUniformLocation(p, k); }
    }
  }
  class Floats {
    constructor(n) { this.a = new Float32Array(n); this.n = 0; }
    grow(k) { if (this.n + k > this.a.length) { const b = new Float32Array(Math.max(this.a.length * 2, this.n + k)); b.set(this.a.subarray(0, this.n)); this.a = b; } }
  }
  /* soft clouds (r, g) and fine grain (b) that tile without a seam */
  let noisePx = null;
  function noise() {
    if (noisePx) return noisePx;
    const S = 256, r = LF.rng(4711), out = new Uint8Array(S * S * 4);
    const cloud = (oct, base) => {
      const v = new Float32Array(S * S); let amp = 1, tot = 0;
      for (let o = 0, n = base; o < oct; o++, n *= 2, amp *= 0.5) {
        const g = Float32Array.from({ length: n * n }, r); tot += amp;
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
          const fx = (x / S) * n, fy = (y / S) * n, ix = fx | 0, iy = fy | 0; let u = fx - ix, w = fy - iy; u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w);
          const a = g[iy * n + ix], b = g[iy * n + ((ix + 1) % n)], c = g[((iy + 1) % n) * n + ix], d = g[((iy + 1) % n) * n + ((ix + 1) % n)];
          v[y * S + x] += amp * (a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w);
        }
      }
      return v.map((q) => q / tot);
    };
    const a = cloud(5, 8), b = cloud(4, 8), c = cloud(3, 48);
    for (let i = 0; i < S * S; i++) { out[i * 4] = a[i] * 255; out[i * 4 + 1] = b[i] * 255; out[i * 4 + 2] = Math.max(0, Math.min(1, (c[i] - 0.5) * 1.5 + 0.5)) * 255; out[i * 4 + 3] = 255; }
    return (noisePx = out);
  }

  /* one board's share of the picture */
  class Layer {
    constructor() { this.solid = new Map(); this.holo = new Map(); this.lights = []; this.board = null; }
    reset(o) { for (const b of this.solid.values()) b.n = 0; for (const b of this.holo.values()) b.n = 0; this.lights.length = 0; this.board = null; Object.assign(this, { z: 0, dim: 0, shadow: true, iris: null, irisC: null, stains: null, seed: 0, holoC: null }, o); return this; }
    /* q: turn, tint: linear colour for tintable parts, flash 0-1 white, squash 0-1, ice 0-1, rise: show only below this height, ph: wing beat */
    put(m, x, y, z, s, q, tint, flash, squash, ice, rise, ph) { this.add(this.solid, m, x, y, z, s, q, tint, flash, squash, ice, rise, ph); }
    ghost(m, x, y, z, s, q, tint, alpha) { this.add(this.holo, m, x, y, z, s, q, tint, 0, 0, alpha, 0, 0); }
    add(map, m, x, y, z, s, q, tint, flash, squash, ice, rise, ph) {
      let b = map.get(m); if (!b) map.set(m, (b = new Floats(INST * 8)));
      b.grow(INST); const a = b.a, i = b.n; b.n += INST;
      a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = s; a[i + 4] = q[0]; a[i + 5] = q[1]; a[i + 6] = q[2]; a[i + 7] = q[3];
      if (tint) { a[i + 8] = tint[0]; a[i + 9] = tint[1]; a[i + 10] = tint[2]; } else a[i + 8] = a[i + 9] = a[i + 10] = 1;
      a[i + 11] = flash || 0; a[i + 12] = squash || 0; a[i + 13] = ice || 0; a[i + 14] = rise || 0; a[i + 15] = ph || 0;
    }
    light(x, y, z, r, col, k) { this.lights.push([x, y, z, r, col, k]); }
  }

  /* ---------- the stage: one canvas ---------- */
  const QUALITY = [
    { msaa: 0, shadow: 0, bloom: 3, lights: 4 },
    { msaa: 0, shadow: 768, bloom: 4, lights: 6 },
    { msaa: 4, shadow: 1024, bloom: 5, lights: 10 },
    { msaa: 4, shadow: 2048, bloom: 6, lights: MAXL },
  ];
  class Stage {
    /* o: alpha (see-through background), keep (for reading the picture back), quality 0-3, shadowMax */
    constructor(cv, o) {
      this.cv = cv; this.o = o || {}; this.q = this.o.quality === undefined ? 2 : this.o.quality; this.w = 1; this.h = 1; this.t = 0;
      this.layers = []; this.nL = 0; this.sprites = new Floats(SPR * 256); this.decals = new Floats(SPR * 64); this.labels = new Floats(LAB * 128); this.all = new Float32Array(INST * 512);
      this.key = norm([-0.46, -0.56, 0.69]);
      const gl = (this.gl = cv.getContext('webgl2', { alpha: !!this.o.alpha, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!this.o.keep }));
      if (!gl) throw new Error('no WebGL2');
      this.lost = false;
      cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
      cv.addEventListener('webglcontextrestored', () => { this.lost = false; this.init(); if (this.onback) this.onback(); });
      this.init();
    }
    init() {
      const gl = this.gl;
      this.half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); gl.getExtension('OES_texture_float_linear');
      this.meshes = new Map(); this.targets = null; this.shadows = []; this.atlas = null; this.words = new Map();
      this.pSolid = new Prog(gl, SOLID_VS, SOLID_FS, 'solid'); this.pBoard = new Prog(gl, SOLID_VS, BOARD_FS, 'board'); this.pHolo = new Prog(gl, SOLID_VS, HOLO_FS, 'holo');
      this.pDepth = new Prog(gl, DEPTH_VS, DEPTH_FS, 'depth'); this.pBack = new Prog(gl, FULL_VS, BACK_FS, 'back'); this.pSprite = new Prog(gl, SPRITE_VS, SPRITE_FS, 'sprite');
      this.pDown = new Prog(gl, FULL_VS, DOWN_FS, 'down'); this.pUp = new Prog(gl, FULL_VS, UP_FS, 'up'); this.pFinal = new Prog(gl, FULL_VS, FINAL_FS, 'final'); this.pLabel = new Prog(gl, LABEL_VS, LABEL_FS, 'label');
      this.noise = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.noise); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, noise()); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      this.inst = gl.createBuffer(); this.empty = gl.createVertexArray();
      const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const strip = (stride, parts) => { const v = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, buf); let o = 0; parts.forEach((n, i) => { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, n, gl.FLOAT, false, stride * 4, o * 4); gl.vertexAttribDivisor(i + 1, 1); o += n; }); gl.bindVertexArray(null); return { v, buf }; };
      this.vSprite = strip(SPR, [3, 3, 3, 4, 4]); this.vLabel = strip(LAB, [4, 4, 4]);
      gl.disable(gl.CULL_FACE); gl.depthFunc(gl.LEQUAL); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    }
    get cfg() { return QUALITY[this.q]; }
    setQuality(q) { q = Math.max(0, Math.min(3, q)); if (q === this.q) return; this.q = q; this.dropTargets(); }
    dropTargets() {
      const gl = this.gl, T = this.targets;
      if (T) { for (const f of T.fbo) gl.deleteFramebuffer(f); for (const t of T.tex) gl.deleteTexture(t); for (const r of T.rb) gl.deleteRenderbuffer(r); }
      for (const s of this.shadows) if (s) { gl.deleteFramebuffer(s.fbo); gl.deleteTexture(s.tex); }
      this.targets = null; this.shadows = [];
    }
    /* w, h in real pixels */
    resize(w, h) { if (w === this.w && h === this.h && this.targets) return; this.w = w; this.h = h; this.cv.width = w; this.cv.height = h; this.dropTargets(); }
    makeTargets() {
      const gl = this.gl, T = (this.targets = { fbo: [], tex: [], rb: [], mips: [] }), W = this.w, H = this.h;
      const tex = (w, h, half) => { const t = gl.createTexture(); T.tex.push(t); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, half ? gl.RGBA16F : gl.RGBA8, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
      const fbo = (t) => { const f = gl.createFramebuffer(); T.fbo.push(f); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (t) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; };
      const rb = (fmt, n) => { const r = gl.createRenderbuffer(); T.rb.push(r); gl.bindRenderbuffer(gl.RENDERBUFFER, r); if (n) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, fmt, W, H); else gl.renderbufferStorage(gl.RENDERBUFFER, fmt, W, H); return r; };
      const good = () => gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      const build = (half, msaa) => {
        T.sceneT = tex(W, H, half); T.scene = fbo(T.sceneT);
        if (msaa) {
          const most = gl.getInternalformatParameter(gl.RENDERBUFFER, half ? gl.RGBA16F : gl.RGBA8, gl.SAMPLES), n = Math.min(msaa, most && most.length ? most[0] : 0);
          if (!n) return false;
          T.ms = fbo(); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb(half ? gl.RGBA16F : gl.RGBA8, n)); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb(gl.DEPTH_COMPONENT24, n));
        } else { T.ms = null; gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb(gl.DEPTH_COMPONENT24, 0)); }
        return good();
      };
      if (!(build(this.half, this.cfg.msaa) || build(this.half, 0) || build(false, this.cfg.msaa) || build(false, 0))) throw new Error('no picture buffer');
      let w = W, h = H;
      for (let i = 0; i < this.cfg.bloom; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); const t = tex(w, h, this.half); let f = fbo(t); if (!good()) { this.half = false; this.dropTargets(); return this.makeTargets(); } T.mips.push({ t, f, w, h }); if (Math.min(w, h) < 12) break; }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return T;
    }
    shadowMap(i) {
      const gl = this.gl, S = Math.min(this.cfg.shadow, this.o.shadowMax || 4096);
      if (!S) return null;
      if (this.shadows[i]) return this.shadows[i];
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, S, S);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
      return (this.shadows[i] = { tex: t, fbo: f, S });
    }
    /* the box of tiles that shadows are worked out for */
    setBounds(x0, y0, x1, y1, z0, z1) {
      const f = this.key, r = norm(cross([0, 1, 0], f)), u = cross(f, r), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) [r, u, f].forEach((a, i) => { const d = a[0] * x + a[1] * y + a[2] * z; lo[i] = Math.min(lo[i], d); hi[i] = Math.max(hi[i], d); });
      const m = (this.sm = new Float32Array(16)), sx = 2 / (hi[0] - lo[0]), sy = 2 / (hi[1] - lo[1]), sz = -2 / (hi[2] - lo[2]);
      for (let i = 0; i < 3; i++) { m[i * 4] = r[i] * sx; m[i * 4 + 1] = u[i] * sy; m[i * 4 + 2] = f[i] * sz; }
      m[12] = -(hi[0] + lo[0]) / (hi[0] - lo[0]); m[13] = -(hi[1] + lo[1]) / (hi[1] - lo[1]); m[14] = (hi[2] + lo[2]) / (hi[2] - lo[2]); m[15] = 1;
    }
    mesh(m) {
      let e = this.meshes.get(m);
      if (e) return e;
      const gl = this.gl, d = m.pack(), v = gl.createVertexArray(), b = gl.createBuffer();
      gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d.buf, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 24, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 24, 16);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 24, 20);
      for (let i = 4; i < 8; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
      gl.bindVertexArray(null);
      this.meshes.set(m, (e = { v, b, n: d.n })); return e;
    }
    free(m) { const e = this.meshes.get(m); if (e) { this.gl.deleteVertexArray(e.v); this.gl.deleteBuffer(e.b); this.meshes.delete(m); } for (const L of this.layers) { L.solid.delete(m); L.holo.delete(m); } }

    /* ---------- filling a frame ---------- */
    begin(cam, o) { this.cam = cam; this.nL = 0; this.sprites.n = this.decals.n = this.labels.n = 0; this.look = Object.assign({ t: 0, tint: [0.2, 0.3, 0.5], glow: 0.02, mid: [this.w / 2, this.h / 2], tile: 60, bloom: 0.5, vig: 0.35, exp: 1, split: 0, wash: [0, 0, 0, 0], back: true }, o); this.t = this.look.t; }
    layer(o) { const L = this.layers[this.nL] || (this.layers[this.nL] = new Layer()); this.nL++; return L.reset(o); }
    /* u, v: half-size arrows of the picture in the world. a: 0 adds light, 1 covers what is behind. kind: see SPRITE_FS */
    sprite(x, y, z, u, v, r, g, b, a, kind, p1, p2, near, under) {
      const F = under ? this.decals : this.sprites; F.grow(SPR); const q = F.a, i = F.n; F.n += SPR;
      q[i] = x; q[i + 1] = y; q[i + 2] = z; q[i + 3] = u[0]; q[i + 4] = u[1]; q[i + 5] = u[2]; q[i + 6] = v[0]; q[i + 7] = v[1]; q[i + 8] = v[2]; q[i + 9] = r; q[i + 10] = g; q[i + 11] = b; q[i + 12] = a; q[i + 13] = kind; q[i + 14] = p1 || 0; q[i + 15] = p2 || 0; q[i + 16] = near || 0;
    }
    /* a picture that always faces you */
    glow(x, y, z, r, c, k, a, kind, p1, p2, near) { const R = this.cam.right, U = this.cam.up; this.sprite(x, y, z, [R[0] * r, R[1] * r, R[2] * r], [U[0] * r, U[1] * r, U[2] * r], c[0] * k, c[1] * k, c[2] * k, a || 0, kind || 0, p1, p2, near === undefined ? 0.012 : near); }
    /* a picture lying on the ground */
    flat(x, y, z, r, c, k, a, kind, p1, p2) { this.sprite(x, y, z, [r, 0, 0], [0, r, 0], c[0] * k, c[1] * k, c[2] * k, a || 0, kind || 0, p1, p2, 0.0006, true); }
    /* a line of light from a to b, w wide */
    line(ax, ay, az, bx, by, bz, w, c, k, kind, p1, p2) {
      const dx = bx - ax, dy = by - ay, dz = bz - az, B = this.cam.back, n = norm([dy * B[2] - dz * B[1], dz * B[0] - dx * B[2], dx * B[1] - dy * B[0]]);
      this.sprite((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, [dx / 2, dy / 2, dz / 2], [n[0] * w, n[1] * w, n[2] * w], c[0] * k, c[1] * k, c[2] * k, 0, kind === undefined ? 2 : kind, p1 === undefined ? 1.5 : p1, p2 === undefined ? 4 : p2, 0.012);
    }
    rect(x, y, w, h, c, a) { this.label4(x, y, w, h, 0, 0, 0, 0, c, a); }
    label4(x, y, w, h, u, v, uw, vh, c, a) { const F = this.labels; F.grow(LAB); const q = F.a, i = F.n; F.n += LAB; q[i] = x; q[i + 1] = y; q[i + 2] = w; q[i + 3] = h; q[i + 4] = u; q[i + 5] = v; q[i + 6] = uw; q[i + 7] = vh; q[i + 8] = c[0]; q[i + 9] = c[1]; q[i + 10] = c[2]; q[i + 11] = a; }
    /* words, drawn once and kept: x, y is the middle, size and position in real pixels, colour as '#rrggbb' */
    text(s, x, y, size, hex, a) {
      size = Math.max(8, Math.round(size)); const k = size + '|' + s; let w = this.words.get(k);
      if (!w) {
        if (!this.atlas) { const gl = this.gl; this.atlas = { t: gl.createTexture(), x: 0, y: 0, row: 0, W: 1024, H: 1024, c: document.createElement('canvas') }; gl.bindTexture(gl.TEXTURE_2D, this.atlas.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1024, 1024); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); }
        const A = this.atlas, c = A.c, x2 = c.getContext('2d'), font = `700 ${size}px ${LF.Art.FONT_NUM}`; x2.font = font;
        const pad = Math.ceil(size * 0.22) + 1, cw = Math.ceil(x2.measureText(s).width) + pad * 2, ch = Math.ceil(size * 1.05) + pad * 2;
        if (A.x + cw > A.W) { A.x = 0; A.y += A.row; A.row = 0; }
        if (A.y + ch > A.H) { this.words.clear(); A.x = A.y = A.row = 0; } // full: start again
        c.width = cw; c.height = ch; x2.font = font; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.lineJoin = 'round'; x2.lineWidth = Math.max(2, size * 0.26); x2.strokeStyle = '#07080b'; x2.fillStyle = '#ffffff';
        x2.strokeText(s, cw / 2, ch / 2); x2.fillText(s, cw / 2, ch / 2);
        const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, A.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, A.x, A.y, gl.RGBA, gl.UNSIGNED_BYTE, c);
        w = { u: A.x / A.W, v: A.y / A.H, uw: cw / A.W, vh: ch / A.H, w: cw, h: ch }; this.words.set(k, w); A.x += cw + 1; A.row = Math.max(A.row, ch + 1);
      }
      const n = parseInt(hex.slice(1), 16);
      this.label4(Math.round(x - w.w / 2), Math.round(y - w.h / 2), w.w, w.h, w.u, w.v, w.uw, w.vh, [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255], a === undefined ? 1 : a);
    }

    /* ---------- drawing it ---------- */
    drawBatch(m, off, n) {
      const gl = this.gl, e = this.mesh(m);
      gl.bindVertexArray(e.v); gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
      for (let i = 0; i < 4; i++) gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, INST * 4, (off + i * 4) * 4);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, e.n, n);
    }
    each(map, fn) { for (const [m, b] of map) if (b.n) fn(m, b); }
    render() {
      const gl = this.gl;
      if (this.lost || gl.isContextLost()) return;
      const T = this.targets || this.makeTargets(), look = this.look, cam = this.cam, layers = this.layers.slice(0, this.nL), one = [0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0];
      // every model's places, in one go
      let n = INST;
      for (const L of layers) { this.each(L.solid, (m, b) => { b.off = n; n += b.n; }); this.each(L.holo, (m, b) => { b.off = n; n += b.n; }); }
      if (this.all.length < n) this.all = new Float32Array(n * 2);
      this.all.set(one, 0);
      for (const L of layers) { this.each(L.solid, (m, b) => this.all.set(b.a.subarray(0, b.n), b.off)); this.each(L.holo, (m, b) => this.all.set(b.a.subarray(0, b.n), b.off)); }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); gl.bufferData(gl.ARRAY_BUFFER, this.all.subarray(0, n), gl.DYNAMIC_DRAW);

      // shadows
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
      let bound = false;
      layers.forEach((L, i) => {
        L.sh = L.shadow ? this.shadowMap(i) : null;
        if (!L.sh) return;
        if (!bound) { gl.useProgram(this.pDepth.p); gl.uniformMatrix4fv(this.pDepth.u.uSM, false, this.sm); gl.uniform1f(this.pDepth.u.uTime, look.t); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 2.5); bound = true; }
        gl.bindFramebuffer(gl.FRAMEBUFFER, L.sh.fbo); gl.viewport(0, 0, L.sh.S, L.sh.S); gl.clear(gl.DEPTH_BUFFER_BIT);
        if (L.board) this.drawBatch(L.board, 0, 1);
        this.each(L.solid, (m, b) => this.drawBatch(m, b.off, b.n / INST));
      });
      if (bound) gl.disable(gl.POLYGON_OFFSET_FILL);

      // the scene, in HDR
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms || T.scene); gl.viewport(0, 0, this.w, this.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (look.back) {
        const P = this.pBack; gl.useProgram(P.p); gl.depthMask(false); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.empty);
        gl.uniform2f(P.u.uMid, look.mid[0], this.h - look.mid[1]); gl.uniform1f(P.u.uTile, look.tile); gl.uniform1f(P.u.uTime, look.t); gl.uniform3fv(P.u.uTint, look.tint); gl.uniform1f(P.u.uGlow, look.glow);
        gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
      }
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.noise);
      const setup = (P, L) => {
        const u = P.u, max = this.cfg.lights; gl.useProgram(P.p);
        gl.uniformMatrix4fv(u.uVP, false, cam.vp); gl.uniform1f(u.uZ, L.z); gl.uniform1f(u.uTime, look.t); gl.uniform3f(u.uEye, cam.eye[0], cam.eye[1], cam.eye[2] - L.z);
        if (u.uSM) gl.uniformMatrix4fv(u.uSM, false, this.sm);
        if (u.uHolo) gl.uniform4fv(u.uHolo, L.holoC || [0, 0, 0, 0]);
        if (u.uKey) {
          gl.uniform3fv(u.uKey, this.key); gl.uniform3f(u.uKeyC, 2.05, 1.98, 1.86); gl.uniform3f(u.uSky, 0.66, 0.72, 0.86); gl.uniform3f(u.uGnd, 0.20, 0.21, 0.26);
          gl.uniform3fv(u.uFog, look.fog || [0.006, 0.007, 0.0095]); gl.uniform1f(u.uDim, L.dim); gl.uniform1i(u.uNoise, 1); gl.uniform1i(u.uShadow, 2);
          gl.uniform1f(u.uShOn, L.sh ? 1 : 0); gl.uniform1f(u.uShPx, L.sh ? 1 / L.sh.S : 0); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, L.sh ? L.sh.tex : this.blankShadow());
          gl.uniform4fv(u.uIris, L.iris || [0, 0, 0, 0]); gl.uniform3fv(u.uIrisC, L.irisC || [0, 0, 0]);
        }
        const k = Math.min(L.lights.length, max); gl.uniform1i(u.uNL, k);
        if (k) { const p = new Float32Array(k * 4), c = new Float32Array(k * 3); if (L.lights.length > max) L.lights.sort((a, b) => b[5] * b[3] - a[5] * a[3]); for (let i = 0; i < k; i++) { const q = L.lights[i]; p[i * 4] = q[0]; p[i * 4 + 1] = q[1]; p[i * 4 + 2] = q[2]; p[i * 4 + 3] = 1 / (q[3] * q[3]); c[i * 3] = q[4][0] * q[5]; c[i * 3 + 1] = q[4][1] * q[5]; c[i * 3 + 2] = q[4][2] * q[5]; } gl.uniform4fv(u.uLP, p); gl.uniform3fv(u.uLC, c); }
      };
      for (const L of layers) {
        if (L.board) { setup(this.pBoard, L); const u = this.pBoard.u, s = L.stains || [[0.1, 0.1, 0.1], [0.1, 0.1, 0.1], [0.1, 0.1, 0.1]]; gl.uniform3fv(u.uSt0, s[0]); gl.uniform3fv(u.uSt1, s[1]); gl.uniform3fv(u.uSt2, s[2]); gl.uniform1f(u.uSeed, L.seed); this.drawBatch(L.board, 0, 1); }
        let ready = false; this.each(L.solid, (m, b) => { if (!ready) { setup(this.pSolid, L); ready = true; } this.drawBatch(m, b.off, b.n / INST); });
      }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.drawSprites(this.decals, look);
      for (const L of layers) { let ready = false; this.each(L.holo, (m, b) => { if (!ready) { setup(this.pHolo, L); ready = true; } this.drawBatch(m, b.off, b.n / INST); }); }
      this.drawSprites(this.sprites, look);
      gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
      if (T.ms) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.scene); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
      }

      // bloom: shrink, then add back up
      gl.bindVertexArray(this.empty); gl.activeTexture(gl.TEXTURE0);
      const D = this.pDown, M = T.mips; gl.useProgram(D.p); gl.uniform1i(D.u.uTex, 0);
      let src = T.sceneT, sw = this.w, sh = this.h;
      M.forEach((m, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, m.f); gl.viewport(0, 0, m.w, m.h); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform2f(D.u.uTexel, 1 / sw, 1 / sh); gl.uniform1f(D.u.uCut, i ? 0 : 1.05); gl.drawArrays(gl.TRIANGLES, 0, 3); src = m.t; sw = m.w; sh = m.h; });
      const U = this.pUp; gl.useProgram(U.p); gl.uniform1i(U.u.uTex, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = M.length - 1; i > 0; i--) { const m = M[i], t = M[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.viewport(0, 0, t.w, t.h); gl.bindTexture(gl.TEXTURE_2D, m.t); gl.uniform2f(U.u.uTexel, 1 / m.w, 1 / m.h); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      gl.disable(gl.BLEND);

      // finish: glow, colour, vignette, grain
      const P = this.pFinal; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h); gl.useProgram(P.p);
      gl.bindTexture(gl.TEXTURE_2D, T.sceneT); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, M[0].t);
      gl.uniform1i(P.u.uScene, 0); gl.uniform1i(P.u.uGlowT, 1); gl.uniform1f(P.u.uBloom, look.bloom / M.length); gl.uniform1f(P.u.uVig, look.vig); gl.uniform1f(P.u.uExp, look.exp); gl.uniform1f(P.u.uSplit, look.split); gl.uniform1f(P.u.uTime, look.t); gl.uniform1f(P.u.uAlpha, this.o.alpha ? 1 : 0); gl.uniform4fv(P.u.uWash, look.wash);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // labels and health bars, sharp on top
      if (this.labels.n) {
        const V = this.vLabel; gl.useProgram(this.pLabel.p); gl.uniform2f(this.pLabel.u.uRes, this.w, this.h); gl.uniform1i(this.pLabel.u.uTex, 0); gl.activeTexture(gl.TEXTURE0); if (this.atlas) gl.bindTexture(gl.TEXTURE_2D, this.atlas.t); else gl.bindTexture(gl.TEXTURE_2D, this.noise);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(V.v); gl.bindBuffer(gl.ARRAY_BUFFER, V.buf); gl.bufferData(gl.ARRAY_BUFFER, this.labels.a.subarray(0, this.labels.n), gl.DYNAMIC_DRAW);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.labels.n / LAB); gl.disable(gl.BLEND);
      }
      gl.bindVertexArray(null);
    }
    drawSprites(F, look) {
      if (!F.n) return;
      const gl = this.gl, P = this.pSprite, V = this.vSprite; gl.useProgram(P.p); gl.depthMask(false);
      gl.uniformMatrix4fv(P.u.uVP, false, this.cam.vp); gl.uniform1i(P.u.uNoise, 1); gl.uniform1f(P.u.uTime, look.t);
      gl.bindVertexArray(V.v); gl.bindBuffer(gl.ARRAY_BUFFER, V.buf); gl.bufferData(gl.ARRAY_BUFFER, F.a.subarray(0, F.n), gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, F.n / SPR); gl.depthMask(true);
    }
    /* a shadow map that never shades, for layers without one (the shader still needs something bound) */
    blankShadow() {
      if (this.blank && this.gl.isTexture(this.blank)) return this.blank;
      const gl = this.gl, t = (this.blank = gl.createTexture()); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 1, 1);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return t;
    }
  }
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  LF.vec = { cross, norm };
  LF.Stage = Stage;
})(window.LF);
