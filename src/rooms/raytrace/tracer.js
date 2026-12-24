/*
 * The same lamp, written as sums. Every frame sends a few rays per pixel into the scene, bounces them off paint,
 * steel and mirror, and adds the answer to the ones before, so the picture starts rough and settles.
 * The light in the foot is never searched for: the mirror turns it into a second light above the table, and each
 * point asks that one directly, through the letters etched in the glass.
 */
import { Program, pass, pingpong, texture, GLSL, HEAD as TOPS, VERT } from '../../engine/gl.js';
import { D, LETTERS, HEAD, TILT, head } from './lamp.js';
import { clamp, hexLinear, lerp } from '../../engine/math.js';

const L = D.dims, Z0 = L.foot_h, ZT = Z0 + L.base_h, f = (v) => { const s = String(+v.toFixed(7)); return /[.e]/.test(s) ? s : s + '.'; };
const PR = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89].map((p) => f(Math.sqrt(p) % 1));

const FS = `
uniform vec3 cp, cr, cu, cf, H, A, S, N, cShade, cBase, cStem, lampC, amb, farC;
uniform vec4 map; uniform vec3 fShade, fBase, fStem; uniform int frame, spp; uniform float on, day; uniform sampler2D tEtch;
uniform vec4 lP[6]; uniform vec3 lU[6], lV[6], lE[6];
const float PI = 3.14159265;
const float BR=${f(L.base_r)}, BB=${f(L.base_bev)}, Z0=${f(Z0)}, ZT=${f(ZT)}, BM=${f((Z0 + ZT) / 2)}, BH=${f(L.base_h / 2)}, WR=${f(L.well_r)}, WI=${f(L.well_in)}, WD=${f(L.well_d)}, FR=${f(L.foot_r)};
const float LR=${f(L.lens_r)}, ZL=${f(ZT - L.well_d + .0004)}, LK=${f((L.lens_r ** 2 + L.lens_h ** 2) / (2 * L.lens_h))}, LC=${f(ZT - L.well_d + .0004 + L.lens_h - (L.lens_r ** 2 + L.lens_h ** 2) / (2 * L.lens_h))};
const float SX=${f(L.stem_x)}, SR=${f(L.stem_r)}, BZ=${f(L.ball_z)}, BA=${f(L.ball_r)}, ARM=${f(HEAD.arm)}, RR=${f(L.ring_r)}, RT=${f(L.ring_t)}, RH=${f(L.shade_t / 2 + .0008)};
const float HR=${f(L.shade_r)}, HH=${f(L.shade_t / 2)}, HB=${f(L.shade_bev)}, MR=${f(L.mirror_r)}, MI=${f(L.mirror_in)}, BEAM=${f(D.beam)};
const vec3 LED=vec3(0.,0.,${f(D.led[2])}); const float IDN=${f(92 / (4 * Math.PI))}, IUP=${f(16 / (4 * Math.PI))}; const vec3 SIG=vec3(.19,.1634,.152);
const float AL[24]=float[24](${PR.join(',')});
${GLSL.hash}
int dim; int fr;
float rnd(){ float v = fract(hash13(vec3(gl_FragCoord.xy, float(dim) * 1.37 + .5)) + float(fr) * AL[dim % 24]); dim++; return v; }
vec2 rnd2(){ return vec2(rnd(), rnd()); }

bool cyl(vec3 o, vec3 d, float R, float z0, float z1, out float t0, out float t1){
  float iz = 1. / (abs(d.z) < 1e-7 ? 1e-7 : d.z), a = (z0 - o.z) * iz, b = (z1 - o.z) * iz; t0 = min(a, b); t1 = max(a, b);
  float q = dot(d.xy, d.xy), h = dot(o.xy, d.xy), c = dot(o.xy, o.xy) - R * R;
  if (q < 1e-10) return c < 0. && t1 > max(t0, 0.);
  float k = h * h - q * c; if (k < 0.) return false; k = sqrt(k); t0 = max(t0, (-h - k) / q); t1 = min(t1, (-h + k) / q);
  return t1 > max(t0, 0.);
}
float rc(float r, float z, float R, float h, float b){ vec2 d = vec2(r - R + b, abs(z) - h + b); return min(max(d.x, d.y), 0.) + length(max(d, 0.)) - b; }
float sdBase(vec3 p){ float r = length(p.xy), z = p.z - BH, well = max((r - mix(WR, WI, clamp(-z / WD, 0., 1.))) * .83, -(z + WD)); return max(rc(r, p.z, BR, BH, BB), -well); }
float sdHead(vec3 q){ float r = length(q.xy); return max(rc(r, q.z, HR, HH, HB), -max(r - MR - .0002, q.z + HH - MI)); }
float sdRing(vec3 q){ return (length(vec2(length(q.xy) - RR, q.z) / vec2(RT, RH)) - 1.) * RT * .9; }
vec3 local(vec3 v){ return vec3(dot(v, A), dot(v, S), dot(v, N)); }
vec3 world(vec3 v){ return A * v.x + S * v.y + N * v.z; }

// 1 floor 2 base 3 well 4 stem 5 ball 6 ring 7 shade 8 mirror 9 lens 10 cork
float hT; int hI; vec3 hN; vec2 hS;
void scene(vec3 o, vec3 d){
  hT = 1e9; hI = 0; hN = vec3(0., 0., 1.); float a, b;
  if (d.z < 0.) { float t = -o.z / d.z; if (t > 0.) { hT = t; hI = 1; } }
  if (cyl(o, d, BR, 0., ZT, a, b) && a < hT) {
    float c, e; if (cyl(o, d, FR, 0., Z0, c, e) && c > 0. && c < hT) { hT = c; hI = 10; hN = normalize(vec3((o + d * c).xy, 0.)); }
    vec3 q = o - vec3(0., 0., BM); float t = max(a, 0.);
    for (int i = 0; i < 40; i++) { float s = sdBase(q + d * t); if (s < 2e-5) { if (t < hT) { hT = t; hI = 2; } break; } t += s; if (t > b) break; }
    vec3 l = o - vec3(0., 0., LC); float B = dot(l, d), C = dot(l, l) - LK * LK, k = B * B - C;
    if (k > 0.) { t = -B - sqrt(k); if (t > 0. && t < hT && o.z + d.z * t > ZL) { hT = t; hI = 9; hN = normalize(l + d * t); } }
  }
  vec3 q = o - vec3(SX, 0., 0.);
  if (cyl(q, d, SR, ZT, BZ, a, b) && a > 0. && a < hT) { hT = a; hI = 4; hN = vec3(normalize((q + d * a).xy), 0.); }
  if (cyl(q, d, SR + .0028, ZT, ZT + .003, a, b) && a > 0. && a < hT) { hT = a; hI = 4; vec3 p = q + d * a; hN = p.z > ZT + .00295 ? vec3(0., 0., 1.) : vec3(normalize(p.xy), 0.); }
  q.z -= BZ; { float B = dot(q, d), k = B * B - dot(q, q) + BA * BA; if (k > 0.) { float t = -B - sqrt(k); if (t > 0. && t < hT) { hT = t; hI = 5; hN = normalize(q + d * t); } } }
  q = local(o - H); vec3 e = local(d);
  if (cyl(q, e, HR, -HH, HH, a, b) && a < hT) { float t = max(a, 0.); for (int i = 0; i < 40; i++) { vec3 p = q + e * t; float s = sdHead(p); if (s < 1.5e-5) { if (t < hT) { hT = t; hI = length(p.xy) < MR && p.z < -HH + MI + 4e-5 ? 8 : 7; hS = p.xy; } break; } t += s; if (t > b) break; } }
  vec3 g = q + vec3(ARM, 0., 0.);
  if (cyl(g, e, RR + RT, -RH, RH, a, b) && a < hT) { float t = max(a, 0.); for (int i = 0; i < 24; i++) { float s = sdRing(g + e * t); if (s < 1.5e-5) { if (t < hT) { hT = t; hI = 6; } break; } t += s; if (t > b) break; } }
  const vec2 k = vec2(1., -1.) * 1.2e-4;
  if (hI == 2) { vec3 p = o + d * hT - vec3(0., 0., BM); hN = normalize(k.xyy * sdBase(p + k.xyy) + k.yyx * sdBase(p + k.yyx) + k.yxy * sdBase(p + k.yxy) + k.xxx * sdBase(p + k.xxx)); if (length(p.xy) < WR + .0002 && p.z < BH - .0001) hI = 3; }
  else if (hI == 7) { vec3 p = q + e * hT; hN = world(normalize(k.xyy * sdHead(p + k.xyy) + k.yyx * sdHead(p + k.yyx) + k.yxy * sdHead(p + k.yxy) + k.xxx * sdHead(p + k.xxx))); }
  else if (hI == 8) hN = -N;
  else if (hI == 6) { vec3 p = g + e * hT; hN = world(normalize(k.xyy * sdRing(p + k.xyy) + k.yyx * sdRing(p + k.yyx) + k.yxy * sdRing(p + k.yxy) + k.xxx * sdRing(p + k.xxx))); }
}
/** Is anything in the way? The head is left out when the light comes off its own mirror. */
bool shut(vec3 o, vec3 d, float tm, bool withHead){
  float a, b; const float s = .35;
  if (cyl(o, d, BR - BB * s, 0., ZT - BB * s, a, b) && a < tm && b > 0.) return true;
  vec3 q = o - vec3(SX, 0., 0.); if (cyl(q, d, SR * .97, ZT, BZ, a, b) && a > 0. && a < tm) return true;
  if (!withHead) return false;
  q.z -= BZ; float B = dot(q, d), k = B * B - dot(q, q) + BA * BA * .96; if (k > 0.) { a = -B - sqrt(k); if (a > 0. && a < tm) return true; }
  q = local(o - H); vec3 e = local(d); return cyl(q, e, HR - HB * s, -HH + HB * s, HH - HB * s, a, b) && a < tm && a > 0.;
}
vec2 disc(vec2 u){ float r = sqrt(u.x), a = 6.2831853 * u.y; return r * vec2(cos(a), sin(a)); }
/** What the mirrored light sends to x, before the surface has its say. w points back to it, k is how far the mirror is. */
float down(vec3 x, vec2 u, out vec3 w, out float k){
  vec3 M = H - N * (HH - MI), l = LED + vec3(disc(u) * .0025, 0.), v = l - 2. * dot(l - M, N) * N - x; float r2 = dot(v, v), len = sqrt(r2); w = v / len;
  k = dot(M - x, N) / dot(w, N); if (k <= 0. || k >= len) return 0.;
  vec3 m = x + w * k; vec2 st = vec2(dot(m - M, A), dot(m - M, S)); if (dot(st, st) > MR * MR || length(st + vec2(ARM, 0.)) < .0119) return 0.;
  vec3 q = m - l; float rr = length(q.xy) / q.z / BEAM, e = 1. - smoothstep(.94, 1.025, rr); if (e <= 0.) return 0.;
  return e * (1. - .34 * pow(min(rr, 1.), 2.2)) * (1. - .965 * texture(tEtch, st / MR * .5 + .5).r) / r2 * IDN * on;
}
float up(vec3 x){ vec3 q = x - LED - vec3(0., 0., .0065); if (q.z <= 0.) return 0.; float r = length(q.xy) / q.z / (BEAM * 1.05); return (1. - smoothstep(.86, 1.02, r)) / dot(q, q) * IUP * on; }
float hg(float c){ return .8775 / (12.566371 * pow(1.1225 - .7 * c, 1.5)); }
/** The thin air the beam shows up in. */
vec3 haze(vec3 o, vec3 d, float tm, inout vec3 T){
  if (on <= 0.) return vec3(0.);
  vec3 iv = 1. / d, a = (vec3(-.3, -.34, .0006) - o) * iv, b = (vec3(.95, .34, .62) - o) * iv, c = min(a, b), e = max(a, b);
  float t0 = max(max(c.x, c.y), max(c.z, 0.)), t1 = min(min(e.x, e.y), min(e.z, tm)); if (t1 <= t0) return vec3(0.);
  float s = 0., dt = (t1 - t0) / 7., j = rnd(), k; vec3 w, M = H - N * (HH - MI);
  for (int i = 0; i < 7; i++) { vec3 y = o + d * (t0 + (float(i) + j) * dt); float v = down(y, vec2(.3, .5), w, k); if (v > 0.) s += v * hg(dot(w, d)) * dt; }
  vec3 C = LED + vec3(0., 0., .0065); float D0 = dot(C - o, d), D = max(length(o + d * D0 - C), 1e-4), ta = atan((t0 - D0) / D), tb = atan((t1 - D0) / D);
  for (int i = 0; i < 2; i++) { float t = D * tan(mix(ta, tb, rnd())), pdf = D / ((tb - ta) * (D * D + t * t)); vec3 y = o + d * (t + D0); if (dot(y - M, N) < 0.) s += min(up(y) * hg(dot(normalize(C - y), d)) / pdf * .5, 60.); }
  T *= exp(-SIG * (t1 - t0) * on);
  return s * SIG * lampC;
}
vec3 room(vec3 d){ float z = d.z * .5 + .5; const vec3 a = vec3(.40, .39, .375), b = vec3(.36, .355, .345), c = vec3(.30, .297, .29), e = vec3(.50, .495, .48), g = vec3(.95, .945, .93);
  vec3 v = mix(a, b, clamp(z / .44, 0., 1.)); v = mix(v, c, clamp((z - .44) / .08, 0., 1.)); v = mix(v, e, clamp((z - .52) / .1, 0., 1.)); return mix(v, g, clamp((z - .62) / .38, 0., 1.)); }
mat3 frame3(vec3 n){ float s = n.z >= 0. ? 1. : -1., a = -1. / (s + n.z), b = n.x * n.y * a; return mat3(vec3(1. + s * n.x * n.x * a, s * b, -s * n.x), vec3(b, s + n.y * n.y * a, -n.y), n); }
struct Mat { vec3 c; float a, m; };
vec3 fres(vec3 f0, float c){ return f0 + (1. - f0) * pow(1. - c, 5.); }
float g1(float c, float a){ return 2. * c / (c + sqrt(a * a + (1. - a * a) * c * c)); }
vec3 surf(Mat m, vec3 n, vec3 v, vec3 l){
  float nl = dot(n, l), nv = max(dot(n, v), 1e-3); if (nl <= 0.) return vec3(0.); vec3 h = normalize(v + l), F = fres(mix(vec3(.04), m.c, m.m), max(dot(v, h), 0.)); float nh = max(dot(n, h), 0.), a2 = m.a * m.a, q = nh * nh * (a2 - 1.) + 1.;
  return (m.c * (1. - m.m) * (1. - F) / PI + F * (a2 / (PI * q * q)) * g1(nl, m.a) * g1(nv, m.a) / (4. * nl * nv)) * nl;
}
vec3 bend(Mat m, vec3 n, vec3 v, out vec3 W, out bool shiny){            // where the ray goes next, and what is left of it
  float nv = max(dot(n, v), 1e-3); vec3 f0 = mix(vec3(.04), m.c, m.m); float F = fres(f0, nv).g, ps = m.m > .5 ? 1. : clamp(F / (F + dot(m.c, vec3(.3, .5, .2))), .12, .8); mat3 B = frame3(n);
  shiny = rnd() < ps; vec2 u = rnd2();
  if (!shiny) { vec2 p = disc(u); W = B * vec3(p, sqrt(max(0., 1. - u.x))); return m.c * (1. - F) / (1. - ps); }
  vec3 V = v * B, Vh = normalize(vec3(m.a * V.xy, V.z)); float l2 = dot(Vh.xy, Vh.xy); vec3 T1 = l2 > 0. ? vec3(-Vh.y, Vh.x, 0.) / sqrt(l2) : vec3(1., 0., 0.), T2 = cross(Vh, T1);
  vec2 t = disc(u); float s = .5 * (1. + Vh.z); t.y = (1. - s) * sqrt(max(0., 1. - t.x * t.x)) + s * t.y; vec3 Nh = t.x * T1 + t.y * T2 + sqrt(max(0., 1. - dot(t, t))) * Vh, h = normalize(vec3(m.a * Nh.xy, max(0., Nh.z))), l = reflect(-V, h);
  if (l.z <= 0.) { W = n; return vec3(0.); } W = B * l; return fres(f0, max(dot(V, h), 0.)) * g1(l.z, m.a) / ps;
}
vec3 lights(vec3 x, vec3 n, vec3 v, Mat m, bool floor_){
  vec3 L = vec3(0.), w; float k; vec2 u = rnd2();
  float dn = down(x, u, w, k); if (dn > 0. && dot(n, w) > 0.) { if (!shut(x, w, k, false)) L += surf(m, n, v, w) * dn * lampC * exp(-SIG * k * on); }
  // of the lamps in the room, look at each and follow one
  vec3 pick = vec3(0.), pw; float pd, sum = 0.; vec2 r = rnd2(); float z = rnd();
  for (int i = 0; i < 6; i++) { if (lP[i].w > 1.5 ? floor_ : lP[i].w > .5 && !floor_) continue; vec3 q = lP[i].xyz + lU[i] * (r.x * 2. - 1.) + lV[i] * (r.y * 2. - 1.) - x; float r2 = dot(q, q), l = sqrt(r2); q /= l; vec3 c = cross(lU[i], lV[i]); float g = -dot(q, c) * 4.; if (g <= 0.) continue;
    vec3 e = surf(m, n, v, q) * lE[i] * g / r2; float s = e.r + e.g + e.b; if (s <= 0.) continue; sum += s; if (z < s / sum) { z /= s / sum; pick = e / s; pw = q; pd = l; } else z = (z - s / sum) / (1. - s / sum); }
  if (sum > 0. && !shut(x, pw, pd, true)) L += min(pick * sum, vec3(8.));
  return L;
}
vec3 trace(vec3 o, vec3 d){
  vec3 L = vec3(0.), T = vec3(1.); bool shiny = false, cam = true, air = true; int left = 4;
  for (int i = 0; i < 8; i++) {
    scene(o, d); if (air) L += T * haze(o, d, min(hT, 4.), T);
    vec3 x = o + d * hT, n = hN;
    if (hI == 0) { L += T * (cam ? farC : shiny ? room(d) * amb.g : amb); break; }
    vec3 v = -d; if (dot(n, v) < 0.) n = -n;
    if (hI == 1) {
      if (shiny && !cam && day > .02 && abs(x.x + .625) < .875 && x.y > .1 && x.y < 1.9) { float g = (x.y - .1) / 1.8; vec3 c = vec3(.80, .795, .775); c = g < .42 ? mix(c, vec3(.25, .255, .265), smoothstep(0., .42, g)) : g < .75 ? mix(vec3(.25, .255, .265), vec3(.40, .40, .405), smoothstep(.42, .75, g)) : mix(vec3(.40, .40, .405), c, smoothstep(.75, 1., g)); L += T * c * day; if (rnd() < day) break; }
      float k = smoothstep(.55, 1.9, length(x.xy - vec2(.12, 0.))); L += T * k * farC; T *= 1. - k; if (k > .995) break;
    }
    if (hI == 8) { if (rnd() > texture(tEtch, hS / MR * .5 + .5).r) { T *= vec3(.905, .912, .905); d = reflect(d, n); o = x + n * 2e-4; shiny = true; air = cam; continue; } }
    air = false;
    if (hI == 9) {
      float F = fres(vec3(.036), max(dot(n, v), 0.)).g; if (rnd() < F) { d = reflect(d, n); o = x + n * 2e-4; shiny = true; cam = false; continue; }
      vec3 r = refract(d, n, 1. / 1.47); float t = (.0197 - x.z) / r.z; vec2 p = (x + r * t).xy; float q = length(p);
      L += T * (q < .007 ? vec3(.87, .45, .02) * amb + vec3(.05, .025, .0) * day + lampC * vec3(1., 1.18, 1.3) * (cam ? 60. : shiny ? 12. : 0.) * on : q < .0222 ? vec3(.7, .69, .65) * (amb * .5 + .1 * day + lampC * on * .9 * exp(-(q - .007) * 160.)) : vec3(.004)); break;
    }
    Mat m = Mat(vec3(.716, .708, .672), .3025, 0.);
    if (hI == 2) m = Mat(cBase, fBase.x, fBase.y); else if (hI == 7) m = Mat(cShade, fShade.x, fShade.y); else if (hI == 4) m = Mat(cStem, fStem.x, fStem.y);
    else if (hI == 5) m = Mat(vec3(.69, .70, .685), .012, 1.); else if (hI == 6) m = Mat(vec3(.571, .323, .071), .05, 1.); else if (hI == 3) m = Mat(vec3(.0035, .003, .0027), .5, 0.); else if (hI == 8) m = Mat(vec3(.0116, .011, .0103), .72, 0.); else if (hI == 10) m = Mat(vec3(.40, .2, .08), .8, 0.);
    o = x + n * 2.5e-4;
    vec3 got = T * lights(o, n, v, m, hI == 1); L += cam ? got : min(got, vec3(1.5));
    if (hI == 8) { vec3 w = LED - o; float r = length(w); w /= r; L += T * surf(m, n, v, w) * up(o) * lampC; }
    if (--left <= 0) break;
    bool s; vec3 w; T *= bend(m, n, v, w, s); if (max(T.r, max(T.g, T.b)) < .004) break; d = w; shiny = s; cam = false;
  }
  return L;
}
uniform sampler2D tOld; uniform float keep;
void main(){
  vec3 c = vec3(0.);
  for (int s = 0; s < spp; s++) { fr = frame + s; dim = 0; vec2 j = rnd2(); j = vec2(j.x < .5 ? sqrt(2. * j.x) - 1. : 1. - sqrt(2. - 2. * j.x), j.y < .5 ? sqrt(2. * j.y) - 1. : 1. - sqrt(2. - 2. * j.y)) * .75; vec2 q = (gl_FragCoord.xy + j - map.xy) / map.z; vec3 r = trace(cp, normalize(cf + cr * q.x + cu * q.y)); if (r.x == r.x && r.y == r.y && r.z == r.z) c += min(r, vec3(24.)); }
  c /= float(spp); o = vec4(mix(c, texelFetch(tOld, ivec2(gl_FragCoord.xy), 0).rgb, keep), 1.);
}`;

/** RAY in mirror coordinates, by sending each corner of each letter from the table back up to the light. */
function etching() {
  const n = 1024, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.fillStyle = '#fff'; g.filter = 'blur(1.2px)';
  const V = D.virt, h = HEAD, M = [0, 1, 2].map((i) => h.c[i] - h.n[i] * (L.shade_t / 2 - L.mirror_in));
  for (const l of LETTERS) { g.beginPath(); l.pts.forEach((p, i) => { const d = [p[0] - V[0], p[1] - V[1], p[2] - V[2]], t = ((M[0] - V[0]) * h.n[0] + (M[1] - V[1]) * h.n[1] + (M[2] - V[2]) * h.n[2]) / (d[0] * h.n[0] + d[1] * h.n[1] + d[2] * h.n[2]), q = [V[0] + d[0] * t - M[0], V[1] + d[1] * t - M[1], V[2] + d[2] * t - M[2]], s = q[0] * h.a[0] + q[2] * h.a[2], u = q[1]; g[i ? 'lineTo' : 'moveTo']((s / L.mirror_r * .5 + .5) * n, (u / L.mirror_r * .5 + .5) * n); }); g.closePath(); g.fill(); }
  return c;
}

/* the lights round the lamp, as in the Blender file: where, towards what, how wide, how tall, watts by day and by night */
const day = [1, .985, .965], AREAS = [
  [[-.85, -.25, 1.75], [.03, -.05, .1], .28, .28, 33, day, .35, [1, .88, .76], 0], [[1.4, -1.6, .8], [0, 0, .25], 1.2, .9, 1.5, [.92, .96, 1], .1, [.92, .96, 1], 0], [[.9, 1.25, 1], [0, 0, .28], .25, 1.4, 5, [1, 1, 1], 1.5, [1, .9, .8], 0],
  [[.1, -.1, 2.4], [.1, 0, 0], 4.2, 4.2, 21, day, 0, day, 1], [[-.75, 1.05, .95], [0, 0, .26], .16, 1.1, 0, [1, 1, 1], 5, [.8, .9, 1], 2], [[.55, -1.25, 1.25], [0, 0, .2], .8, .8, 0, [1, 1, 1], 1.6, [1, .86, .7], 2],
];
const lP = new Float32Array(24), lU = new Float32Array(18), lV = new Float32Array(18), lE = new Float32Array(18);
AREAS.forEach(([p, t, w, h, , , , , who], i) => {
  const n = [t[0] - p[0], t[1] - p[1], t[2] - p[2]], l = Math.hypot(...n); for (let k = 0; k < 3; k++) n[k] /= l;
  const q = Math.hypot(n[0], n[1]) || 1, r = Math.hypot(n[0], n[1]) < 1e-5 ? [1, 0, 0] : [n[1] / q, -n[0] / q, 0], u = [r[1] * n[2] - r[2] * n[1], r[2] * n[0] - r[0] * n[2], r[0] * n[1] - r[1] * n[0]];
  lP.set([...p, who], i * 4); lU.set(r.map((v) => (v * w) / 2), i * 3); lV.set(u.map((v) => (v * h) / 2), i * 3);
  const c = [r[1] * u[2] - r[2] * u[1], r[2] * u[0] - r[0] * u[2], r[0] * u[1] - r[1] * u[0]]; if (c[0] * n[0] + c[1] * n[1] + c[2] * n[2] < 0) for (let k = 0; k < 3; k++) lV[i * 3 + k] *= -1;
});

const KELVIN = [[2000, 1, .43, .09], [2700, 1, .61, .275], [3500, 1, .74, .47], [4500, 1, .87, .74], [6000, 1, .97, 1]];
export function kelvin(k) { let i = 0; while (i < KELVIN.length - 2 && k > KELVIN[i + 1][0]) i++; const a = KELVIN[i], b = KELVIN[i + 1], t = clamp((k - a[0]) / (b[0] - a[0])); return [1, 2, 3].map((j) => lerp(a[j], b[j], t)); }

/** A long shader takes the driver a moment. Ask for it, go on drawing, and look in now and then. */
class Later {
  constructor(gl, fs) {
    const make = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    this.gl = gl; this.ext = gl.getExtension('KHR_parallel_shader_compile'); this.v = make(gl.VERTEX_SHADER, VERT); this.f = make(gl.FRAGMENT_SHADER, TOPS + fs); this.p = gl.createProgram(); gl.attachShader(this.p, this.v); gl.attachShader(this.p, this.f); gl.linkProgram(this.p);
  }
  get() {
    const gl = this.gl, p = this.p; if (this.prog) return this.prog;
    if (this.ext && !gl.getProgramParameter(p, this.ext.COMPLETION_STATUS_KHR)) return null;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(this.f) || gl.getProgramInfoLog(p) || 'the tracer did not compile');
    const o = Object.create(Program.prototype); o.gl = gl; o.p = p; o.u = {}; let unit = 0;
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); o.u[a.name.replace('[0]', '')] = { loc: gl.getUniformLocation(p, a.name), type: a.type, size: a.size, unit: a.type === gl.SAMPLER_2D ? unit++ : -1 }; }
    return (this.prog = o);
  }
}

export class Tracer {
  static begin(gl, farDay, farDark) { return new Tracer(gl, farDay, farDark); }
  ready() { if (!this.prog && !this.bad) try { this.prog = this.later.get(); } catch (e) { this.bad = true; console.warn('the live lamp could not start:', e.message); } return !!this.prog; }
  constructor(gl, farDay, farDark) {
    this.gl = gl; this.later = new Later(gl, FS); this.prog = null; this.etch = texture(gl, etching(), {}); this.n = 0; this.far = [farDay, farDark]; this.u = { spp: 1, frame: 0, keep: 0 }; this.fmt = gl.getExtension('EXT_color_buffer_float') ? 'rgba32f' : 'rgba16f';
    this.look = { shade: '#d9402a', base: '#d9402a', stem: '#d4d5d2', shadeF: [.42, 0], baseF: [.42, 0], stemF: [.36, 1], k: 2700, on: 1, day: 0, tilt: TILT, roll: 0 };
  }
  size(w, h) { if (this.w === w && this.h === h) return; this.pp?.free(); this.pp = pingpong(this.gl, w, h, { format: this.fmt, filter: this.gl.NEAREST }); this.w = w; this.h = h; this.reset(); }
  reset() { this.n = 0; }
  get tex() { return this.pp.read; }
  /** v: a View in CSS pixels, k: target pixels per CSS pixel, ch: CSS height of the canvas. */
  step(v, k, ch, spp) {
    const q = this.look, u = this.u;
    if (!this.n) {
      const h = head(q.tilt, q.roll), d = q.day, rough = ([r, m]) => [r * r, m, 0];
      u.H = h.c; u.A = h.a; u.S = h.side; u.N = h.n; u.cShade = hexLinear(q.shade); u.cBase = hexLinear(q.base); u.cStem = hexLinear(q.stem); u.fShade = rough(q.shadeF); u.fBase = rough(q.baseF); u.fStem = rough(q.stemF);
      u.lampC = kelvin(q.k); u.on = q.on; u.day = d; u.amb = [[.96, 1], [.975, .9], [1, .8]].map(([a, b]) => .45 * d * a + .02 * (1 - d) * b); u.farC = this.far[0].map((a, i) => a * d + this.far[1][i] * (1 - d));
      AREAS.forEach(([, , w, hh, e1, c1, e2, c2], i) => { for (let j = 0; j < 3; j++) lE[i * 3 + j] = (e1 * d * c1[j] + e2 * (1 - d) * c2[j]) / (4 * w * hh); });
      u.lP = lP; u.lU = lU; u.lV = lV; u.lE = lE; u.tEtch = this.etch;
    }
    u.cp = v.pos; u.cr = v.r; u.cu = v.u; u.cf = v.f; u.map = [v.cx * k, (ch - v.cy) * k, v.k * k, 0];
    u.frame = this.n; u.spp = spp; u.keep = this.n / (this.n + spp); u.tOld = this.pp.read;
    pass(this.gl, this.prog, u, this.pp.write); this.pp.swap(); this.n += spp;
  }
}
