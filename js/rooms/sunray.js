/* RAY[32]. The readable source is in src/. */
import{a as Be,b as Jt}from"../chunks/chunk-DZGBJJAS.js";import{e as Yt,f as $t,g as be}from"../chunks/chunk-H6G6ATSU.js";import{A as jt,B as j,E as Ce,F as mt,G as ne,J as vt,L as Zt,b as Me,c as V,d as W,f as U,g as lt,i as G,k as Ot,o as Ht,u as Xt,v as Vt,w as Wt,y as ft,z as E}from"../chunks/chunk-XTYT5S2U.js";var S=Math.PI/180,No={London:[51.5,0],Dublin:[53,-6],Lisbon:[39,-9],Madrid:[40,-4],Paris:[49,2],Brussels:[51,4],Amsterdam:[52,5],Berlin:[52,13],Zurich:[47,8.5],Vienna:[48,16],Rome:[42,12.5],Prague:[50,14],Warsaw:[52,21],Stockholm:[59,18],Oslo:[60,11],Copenhagen:[56,12.5],Helsinki:[60,25],Athens:[38,24],Istanbul:[41,29],Bucharest:[44,26],Kyiv:[50,30],Kiev:[50,30],Moscow:[56,38],Cairo:[30,31],Lagos:[6.5,3],Nairobi:[-1,37],Johannesburg:[-26,28],Casablanca:[34,-8],Jerusalem:[32,35],Riyadh:[25,47],Dubai:[25,55],Tehran:[36,51],Karachi:[25,67],Kolkata:[23,80],Calcutta:[23,80],Dhaka:[24,90],Bangkok:[14,100],Jakarta:[-6,107],Singapore:[1,104],Manila:[15,121],Hong_Kong:[22,114],Shanghai:[31,121],Taipei:[25,121.5],Seoul:[37.5,127],Tokyo:[36,140],Sydney:[-34,151],Melbourne:[-38,145],Brisbane:[-27,153],Perth:[-32,116],Auckland:[-37,175],Honolulu:[21,-158],Anchorage:[61,-150],Los_Angeles:[34,-118],Vancouver:[49,-123],Phoenix:[33.5,-112],Denver:[40,-105],Chicago:[42,-88],Mexico_City:[19.5,-99],Guatemala:[15,-90],Costa_Rica:[10,-84],Panama:[9,-79.5],Bogota:[5,-74],Lima:[-12,-77],Caracas:[10.5,-67],New_York:[41,-74],Toronto:[44,-79],Halifax:[45,-63.5],Puerto_Rico:[18,-66],Santo_Domingo:[18.5,-70],Havana:[23,-82],Sao_Paulo:[-23.5,-46.5],Buenos_Aires:[-34.5,-58.5],Santiago:[-33.5,-70.5],Montevideo:[-35,-56],La_Paz:[-16.5,-68]};function Io(o){let q=-o.getTimezoneOffset()/60,i=o.getFullYear(),e="";try{e=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch{}let m=new Date(i,0,1).getTimezoneOffset()<new Date(i,6,1).getTimezoneOffset(),[T,x]=No[e.split("/").pop()]||[m?-34:42,q*15],b=Math.round((o-new Date(i,0,0))/864e5),u=Me*(b-81)/364,h=23.44*Math.sin(u)*S,f=9.87*Math.sin(2*u)-7.53*Math.cos(u)-1.5*Math.sin(u),l=12-(4*(x-15*q)+f)/60,p=V(T,-62,62)*S,v=Math.acos(V((Math.sin(-.833*S)-Math.sin(p)*Math.sin(h))/(Math.cos(p)*Math.cos(h)),-.93,.93))/S/15;return{rise:G(l-v,24),set:G(l+v,24),half:v,noon:l,top:90-Math.abs(p-h)/S}}var Ue=`
#define PI 3.14159265
const float RG = 6360., RT = 6460., HH = 1132.2544;
uniform float uHaze;
void air(float h, out vec3 sr, out float sm, out vec3 ext){
  sr = vec3(5.802, 13.558, 33.1) * 1e-3 * exp(-h / 8.); float m = exp(-h / 1.2) * uHaze; sm = 3.996e-3 * m;
  ext = sr + 4.44e-3 * m + vec3(.650, 1.881, .085) * 1.5e-3 * max(0., 1. - abs(h - 25.) / 15.);
}
float exitTop(float r, float mu){ return -r * mu + sqrt(max((RT - r) * (RT + r) + r * r * mu * mu, 0.)); }`,dt=`
uniform sampler2D uTr;
vec3 trans(float r, float mu){
  float rho = sqrt(max((r - RG) * (r + RG), 0.)), d = exitTop(r, mu), lo = RT - r, hi = rho + HH;
  return textureLod(uTr, (vec2(clamp((d - lo) / (hi - lo), 0., 1.), rho / HH) * vec2(255., 63.) + .5) / vec2(256., 64.), 0.).rgb;
}
vec3 beam(float r, float mu){ float mh = -sqrt(max((r - RG) * (r + RG), 0.)) / r; return trans(r, mu) * smoothstep(-.006, .006, mu - mh); }`,Bo=Ue+`
uniform vec2 uRes;
void main(){
  vec2 uv = (gl_FragCoord.xy - .5) / (uRes - 1.);
  float rho = HH * uv.y, r = sqrt(rho * rho + RG * RG), lo = RT - r, hi = rho + HH, d = lo + uv.x * (hi - lo);
  float mu = d < .001 ? 1. : clamp((HH * HH - rho * rho - d * d) / (2. * r * d), -1., 1.), dt = d / 48.; vec3 tau = vec3(0.);
  for (int i = 0; i < 48; i++) { float t = (float(i) + .5) * dt, h = sqrt(r * r + t * t + 2. * r * mu * t) - RG; vec3 a, e; float m; air(max(h, 0.), a, m, e); tau += e * dt; }
  o = vec4(exp(-tau), 1.);
}`,Uo=Ue+dt+`
void main(){
  vec2 uv = (gl_FragCoord.xy - .5) / 31.; float mus = uv.x * 2. - 1., r0 = RG + .02 + uv.y * uv.y * 99.; vec3 sun = vec3(sqrt(1. - mus * mus), mus, 0.), sum = vec3(0.), back = vec3(0.);
  for (int i = 0; i < 64; i++) {
    float a = (float(i % 8) + .5) / 8. * 2. * PI, c = 1. - (float(i / 8) + .5) / 4., s = sqrt(1. - c * c); vec3 d = vec3(cos(a) * s, c, sin(a) * s);
    float disc = r0 * r0 * c * c - (r0 - RG) * (r0 + RG), tm = exitTop(r0, c); bool ground = c < 0. && disc > 0.; if (ground) tm = -r0 * c - sqrt(disc);
    vec3 T = vec3(1.), L = vec3(0.), F = vec3(0.); float dt = tm / 20.;
    for (int k = 0; k < 20; k++) { vec3 p = vec3(0., r0, 0.) + d * (float(k) + .4) * dt; float r = length(p); vec3 sr, e; float m; air(max(r - RG, 0.), sr, m, e); vec3 S = sr + m, A = exp(-e * dt), w = (1. - A) / e; L += T * S * w * beam(r, dot(p, sun) / r) * .0795775; F += T * S * w; T *= A; }
    if (ground) { vec3 p = normalize(vec3(0., r0, 0.) + d * tm); float m = dot(p, sun); L += T * beam(RG + .01, m) * max(m, 0.) * .08 / PI; }
    sum += L; back += F;
  }
  sum /= 64.; back /= 64.; o = vec4(sum / (1. - back), 1.);
}`,Qt=Ue+dt+`
uniform sampler2D uMs; uniform vec3 uSun, uMoon, uMoonC;
vec3 many(float h, float mu){ return textureLod(uMs, (vec2(mu * .5 + .5, sqrt(clamp(h / 99., 0., 1.))) * 31. + .5) / 32., 0.).rgb; }
float phR(float c){ return .0596831 * (1. + c * c); }
float phM(float c, float g){ float q = 1. + g * g - 2. * g * c; return .1193662 * (1. - g * g) * (1. + c * c) / ((2. + g * g) * q * sqrt(q)); }
vec3 scatter(vec3 d, vec3 sun, vec3 moon, vec3 moonC){
  float r0 = RG + .06, tm = exitTop(r0, d.y), t0 = 0.; vec3 T = vec3(1.), L = vec3(0.);
  float c1 = dot(d, sun), c2 = dot(d, moon), r1 = phR(c1), m1 = mix(phM(c1, .8), phM(c1, .93), .12), r2 = phR(c2), m2 = phM(c2, .8);
  for (int i = 0; i < 34; i++) {
    float x = float(i + 1) / 34., t1 = tm * x * x, dt = t1 - t0, t = t0 + dt * .4; t0 = t1;
    vec3 p = vec3(0., r0, 0.) + d * t; float r = length(p), h = max(r - RG, 0.), sm; vec3 sr, e; air(h, sr, sm, e); p /= r;
    float u1 = dot(p, sun), u2 = dot(p, moon);
    vec3 S = beam(r, u1) * (sr * r1 + sm * m1) + many(h, u1) * (sr + sm);
    S += moonC * (beam(r, u2) * (sr * r2 + sm * m2) + many(h, u2) * (sr + sm));
    vec3 A = exp(-e * dt); L += T * S * (1. - A) / e; T *= A;
  }
  return L;
}`,Oo=Qt+`
uniform vec2 uRes; uniform float uExp;
void main(){ vec2 uv = gl_FragCoord.xy / uRes; float az = (uv.x - .5) * 2. * PI, e = uv.y * uv.y * PI * .5; o = vec4(uExp * scatter(vec3(sin(az) * cos(e), sin(e), cos(az) * cos(e)), uSun, uMoon, uMoonC), 1.); }`,Ho=Qt+`
uniform vec2 uRes, uPath;
void main(){
  int k = int(gl_FragCoord.x), j = k / 4; float e = mix(-40., 30., (gl_FragCoord.y - .5) / (uRes.y - 1.)) * PI / 180.;
  float az = k == 0 ? uPath.x + .16 : k == 1 ? uPath.x : (float(k) - 2.) / 14. * 2. * PI + .2, el = k < 2 ? .12 : (k % 3 == 0 ? .05 : k % 3 == 1 ? .25 : .6);
  vec3 s = vec3(sin(uPath.x) * cos(e), sin(e), cos(uPath.x) * cos(e)), m = vec3(sin(uPath.y) * cos(-e), sin(-e), cos(uPath.y) * cos(-e));
  o = vec4(scatter(vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el)), s, m, uMoonC), 1.);
}`,Xo=`
uniform float uZ; ${Ce.hash}
vec3 h3(vec3 p, float n, float s){ return hash33(mod(p, n) + s); }
float worley(vec3 p, float n, float s){ p *= n; vec3 i = floor(p), f = p - i; float d = 1.; for (int k = 0; k < 27; k++) { vec3 g = vec3(k % 3, (k / 3) % 3, k / 9) - 1., r = g + h3(i + g, n, s) - f; d = min(d, dot(r, r)); } return 1. - sqrt(d); }
float grad(vec3 p, float n, float s){ p *= n; vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.); float r = 0.;
  for (int k = 0; k < 8; k++) { vec3 g = vec3(k & 1, (k >> 1) & 1, k >> 2), w = mix(1. - u, u, g); r += w.x * w.y * w.z * dot(normalize(h3(i + g, n, s) - .5), f - g); } return r; }
void main(){
  vec3 p = vec3(gl_FragCoord.xy / 64., uZ);
  float a = .5 + .5 * (grad(p, 4., 1.) + .5 * grad(p, 8., 2.) + .25 * grad(p, 16., 3.)) * 1.15, w = worley(p, 4., 5.) * .6 + worley(p, 8., 6.) * .28 + worley(p, 16., 7.) * .12;
  float pw = clamp((a - (w - 1.) * -.62 + .02) * 1.25, 0., 1.);
  o = vec4(pw, worley(p, 8., 9.) * .6 + worley(p, 16., 10.) * .4, .5 + .5 * (grad(p, 5., 11.) + .5 * grad(p, 10., 12.) + .3 * grad(p, 20., 13.)), 1.);
}`,eo=`
uniform sampler2D uSky; uniform sampler3D uN3; uniform vec3 uKeyDir, uKeyE; uniform vec4 uWind; uniform float uExp, uStarI; uniform mat3 uStar;
vec3 dome(vec3 d){ return textureLod(uSky, vec2(atan(d.x, d.z) * .15915494 + .5, sqrt(clamp(asin(clamp(d.y, 0., 1.)) * .63661977, 0., 1.))), 0.).rgb; }
const float C0 = 3.4, C1 = 4.7;
float puff(vec3 p, float h, float lod){
  vec2 w = p.xz + uWind.xy; float big = textureLod(uN3, vec3(w * .011, .3), 0.).b;
  vec4 n = textureLod(uN3, vec3(w.x * .085, h * .22 + .1, w.y * .125), lod);
  float cover = mix(.24, .66, smoothstep(.36, .64, big)), prof = smoothstep(0., .3, h) * smoothstep(1., .4, h);
  float d = clamp((n.r * mix(.72, 1., prof) - (1. - cover)) / cover, 0., 1.) * prof;
  float f = textureLod(uN3, vec3(w.x, p.y, w.y) * .36, lod + .4).g * .62 + textureLod(uN3, vec3(w.y, p.y, w.x) * .97, lod + 1.).g * .38; return clamp(d * 1.12 - f * .62 * (1. - d), 0., 1.);
}
float hg(float c, float g){ float q = 1. + g * g - 2. * g * c; return .0795775 * (1. - g * g) / (q * sqrt(q)); }
/* returns light and how much of the sky behind still shows */
vec4 clouds(vec3 d, vec3 clear){
  float mu = max(d.y, .012), t0 = -RG * mu + sqrt(RG * RG * mu * mu + 2. * RG * C0), t1 = -RG * mu + sqrt(RG * RG * mu * mu + 2. * RG * C1), dt = (t1 - t0) / float(CSTEPS);
  float lod = clamp(log2(dt * .4 / .18), 0., 5.), c = dot(d, uKeyDir), ph = mix(hg(c, .78), hg(c, -.1), .45) + .02, T = 1.; vec3 L = vec3(0.);
  float rc = RG + 4., mc = (rc * rc - RG * RG + t0 * t0) / (2. * rc * t0);
  vec3 lit = uKeyE * beam(rc, dot(normalize(vec3(0., RG, 0.) + d * t0), uKeyDir)), amb = (dome(vec3(0., 1., 0.)) * 1.5 + dome(normalize(vec3(-uKeyDir.x, .5, -uKeyDir.z))) * .5 + dome(normalize(vec3(uKeyDir.x, .05, uKeyDir.z))) * .22) * .42;
  if (d.y > .004) for (int i = 0; i < CSTEPS; i++) {
    float t = t0 + (float(i) + .5) * dt; vec3 p = d * t; float h = (p.y + dot(p.xz, p.xz) / (2. * RG) - C0) / (C1 - C0), n = puff(p, h, lod); if (n < .004) continue;
    float s = 0.; for (int k = 0; k < CLIGHT; k++) { float l = (k == 0 ? .16 : k == 1 ? .5 : k == 2 ? 1.2 : 2.4) * CGROW; vec3 q = p + uKeyDir * l; float hq = h + uKeyDir.y * l / (C1 - C0) + dot(uKeyDir.xz, uKeyDir.xz) * l * l / (2. * RG * (C1 - C0)); if (hq > 0. && hq < 1.) s += puff(q, hq, lod + .6) * (k == 0 ? .26 : k == 1 ? .46 : .9) * CGROW; }
    float a = 1. - exp(-n * dt * 3.1), glow = exp(-s * 6.5) + .32 * exp(-s * 1.5) + .1 * exp(-s * .4);
    L += T * a * (lit * ph * glow * 2.6 + amb * mix(.5, 1.12, h)); T *= 1. - a; if (T < .02) break;
  }
  /* a veil of ice far above, the last thing the sun lets go of */
  { float hi = 9.5, t = -RG * mu + sqrt(RG * RG * mu * mu + 2. * RG * hi); vec2 w = d.xz * t + uWind.zw; vec3 q = vec3(w.x * .013 + w.y * .008, .7, w.y * .042 - w.x * .012);
    float n1 = textureLod(uN3, q + .02 * textureLod(uN3, q * 3.1, 1.).bgr, 0.).b, n2 = textureLod(uN3, q * vec3(4.7, 1., 3.1), 1.).b, a = smoothstep(.47, .86, n1 * .72 + n2 * .28) * .52 / (1. + .025 * t);
    vec3 li = uKeyE * beam(RG + hi, dot(normalize(vec3(0., RG, 0.) + d * t), uKeyDir)); L += T * a * (li * (hg(c, .7) + .045) * 1.1 + amb * .5); T *= 1. - a; }
  /* the air between here and the cloud */
  vec3 Tv = clamp(trans(RG + .06, mu) / max(trans(rc, mc), vec3(1e-5)), 0., 1.); float lumT = dot(Tv, vec3(.3, .5, .2)), all = dot(trans(RG + .06, mu), vec3(.3, .5, .2));
  vec3 fog = clear * clamp((1. - lumT) / max(1. - all, .02), 0., 1.);
  return vec4(L * Tv + fog * (1. - T), T);
}
vec3 milky(vec3 d){
  vec3 s = uStar * d; const vec3 pole = vec3(.42, .55, .722); float b = dot(s, pole), l = atan(dot(s, vec3(.795, -.607, 0.)), dot(s, cross(pole, vec3(.795, -.607, 0.))));
  vec3 q = s * .9; float n = textureLod(uN3, q, 0.).b, m = textureLod(uN3, q * 2.7 + .3, 0.).b, k = textureLod(uN3, q * 6.1 + .6, 0.).b;
  float band = exp(-b * b * 26.) * (.55 + .45 * cos(l - 1.1)), dust = smoothstep(.42, .62, n * .5 + m * .32 + k * .18) * exp(-pow((b + (n - .5) * .22) * 9., 2.));
  return (vec3(.62, .70, 1.) * band * (.35 + 1.1 * m * m + .4 * k) + vec3(1., .72, .5) * band * band * .35) * (1. - .85 * dust);
}`,to=o=>`precision highp sampler3D;
#define CSTEPS ${o?8:16}
#define CLIGHT ${o?2:4}
#define CGROW ${o?"1.7":"1."}
`+Ue+dt,Vo=o=>to(o)+eo+`
uniform vec2 uRes, uLens;
void main(){
  vec2 uv = (gl_FragCoord.xy * 2. - uRes) / uRes.y; vec3 d = normalize(vec3(uv.x * uLens.x, max((uv.y + uLens.y) * uLens.x, .0005), 1.)); vec3 s = dome(d);
  if ((uv.y + uLens.y) * uLens.x < -.02) { o = vec4(s, 1.); return; }
  vec4 c = clouds(d, s); if (uStarI > .001) s += milky(d) * uStarI * .045 * smoothstep(.02, .3, d.y); o = vec4(s * c.a + c.rgb, c.a);
}`,Wo=o=>to(!0)+eo+`
uniform vec2 uRes;
void main(){ vec2 uv = gl_FragCoord.xy / uRes; float az = (uv.x - .5) * 2. * PI, e = uv.y * uv.y * PI * .5; vec3 d = vec3(sin(az) * cos(e), sin(e), cos(az) * cos(e)), s = dome(d); vec4 c = clouds(d, s); o = vec4(s * c.a + c.rgb, c.a); }`,jo=`
uniform sampler2D uH0; uniform float uT; uniform int uN; uniform vec3 uL;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); int c = p.x / uN; ivec2 i = ivec2(p.x - c * uN, p.y); vec2 m = vec2(i.x < uN / 2 ? i.x : i.x - uN, i.y < uN / 2 ? i.y : i.y - uN);
  vec2 k = m * 6.2831853 / uL[c]; float l = length(k); if (l < 1e-6) { o = vec4(0.); return; }
  vec4 h = texelFetch(uH0, p, 0); float w = sqrt(9.81 * l * (1. + l * l / 136900.)) * uT, cs = cos(w), sn = sin(w);
  vec2 a = vec2(h.x * cs - h.y * sn, h.x * sn + h.y * cs) + vec2(h.z * cs + h.w * sn, h.w * cs - h.z * sn);
  o = vec4(a * (1. + k.x / l), vec2(a.y, -a.x) * k.y / l);
}`,Zo=`
uniform sampler2D uA; uniform int uN, uS, uV, uOff;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); p.x += uOff; int c = p.x / uN; ivec2 i = ivec2(p.x - c * uN, p.y); int j = uV == 1 ? i.y : i.x, e = (j / uS) * (uS / 2) + j % (uS / 2), f = e + uN / 2;
  vec4 a = texelFetch(uA, uV == 1 ? ivec2(p.x, e) : ivec2(c * uN + e, p.y), 0), b = texelFetch(uA, uV == 1 ? ivec2(p.x, f) : ivec2(c * uN + f, p.y), 0);
  float w = 6.2831853 * float(j % uS) / float(uS), x = cos(w), y = sin(w); o = a + vec4(x * b.x - y * b.y, x * b.y + y * b.x, x * b.z - y * b.w, x * b.w + y * b.z);
}`,Yo=`
uniform sampler2D uD; uniform float uLen, uSize, uChop;
void main(){
  vec2 x = gl_FragCoord.xy / uSize, q = x; for (int i = 0; i < 4; i++) q = x - textureLod(uD, q, 0.).yz * uChop / uLen;
  float e = 1. / uSize, w = 2. * uLen * e; vec4 a = (textureLod(uD, q + vec2(e, 0.), 0.) - textureLod(uD, q - vec2(e, 0.), 0.)) / w, b = (textureLod(uD, q + vec2(0., e), 0.) - textureLod(uD, q - vec2(0., e), 0.)) / w;
  float xx = 1. + uChop * a.y, yy = 1. + uChop * b.z, xy = uChop * a.z, yx = uChop * b.y, det = max(xx * yy - xy * yx, .22);
  vec2 s = vec2(yy * a.x - xy * b.x, xx * b.x - yx * a.x) / det; s *= min(1., 1.1 / max(length(s), 1e-4)); o = vec4(textureLod(uD, q, 0.).x, s, dot(s, s));
}`,$o=`
uniform vec4 uSeg[96]; uniform vec3 uCount; uniform vec2 uRes;
float shape(vec2 p, int a, int b){
  float d = 1e9, s = 1.; for (int i = a; i < b; i++) { vec2 u = uSeg[i].xy, v = uSeg[i].zw, e = v - u, w = p - u; vec2 q = w - e * clamp(dot(w, e) / dot(e, e), 0., 1.); d = min(d, dot(q, q));
    bvec3 c = bvec3(p.y >= u.y, p.y < v.y, e.x * w.y > e.y * w.x); if (all(c) || all(not(c))) s = -s; } return s * sqrt(d);
}
void main(){ vec2 p = gl_FragCoord.xy / uRes * vec2(281., 140.) - 20.; ivec3 n = ivec3(uCount + .5); o = vec4(shape(p, 0, n.x), shape(p, n.x, n.y), shape(p, n.y, n.z), 1.); }`,Jo=`
precision highp sampler3D; uniform sampler3D uN3; uniform vec2 uRes;
void main(){
  vec2 u = (gl_FragCoord.xy / uRes - .5) / .48; float r = length(u), z = sqrt(max(1. - r * r, 0.)); const vec3 M[10] = vec3[10](vec3(-.26, .50, .30), vec3(.24, .44, .19), vec3(.42, .14, .22), vec3(.74, .28, .10), vec3(.67, -.08, .15), vec3(.48, -.26, .10), vec3(-.20, -.34, .20), vec3(-.52, -.40, .12), vec3(-.62, .14, .30), vec3(.02, .16, .14));
  vec2 w = u + (vec2(textureLod(uN3, vec3(u * .55, .2), 0.).b, textureLod(uN3, vec3(u * .55, .7), 0.).b) - .5) * .42; float sea = 0.; for (int i = 0; i < 10; i++) sea = max(sea, smoothstep(1.25, .62, length((w - M[i].xy) * vec2(1. / max(z, .5), 1.) * .92) / M[i].z)); sea *= .85;
  vec2 t = u - vec2(-.10, -.70), tw = w - vec2(-.10, -.70); float craters = textureLod(uN3, vec3(u * .62, .8), 0.).g * (1. - .7 * sea) + .5 * exp(-dot(tw, tw) * 90.) + .12 * smoothstep(.5, 0., length(t));
  o = vec4((1. - .46 * sea) * (.8 + .34 * craters) * (.72 + .28 * sqrt(z)) * .7);
}`,we=o=>`
precision highp sampler3D;
#define BOUNCE ${o?3:5}
#define PI 3.14159265
uniform sampler2D uVista, uPano, uGeo, uCol, uFace, uS0, uS1, uS2, uGlyph; uniform sampler3D uN3; uniform int uK; /* always 1: loops the compiler cannot count are loops it does not unroll, which turns 9 s of compiling into 1 */ uniform vec4 uZone[4];
uniform vec2 uRes, uLens, uPlace; uniform vec3 uEye, uKey, uKeyC, uSun, uSunC, uMoon, uMoonC, uL, uAmp, uAmb; uniform vec4 uDisc; uniform float uT, uExp, uNight, uStarI, uCalm; uniform mat3 uStar;
${Ce.hash}
const float S = .36, DP = 16., BEV = .8, SINK = 3.;
float sat(float x){ return clamp(x, 0., 1.); }

/* ------ sky all round */
vec3 pano(vec3 d, float blur){ float v = sqrt(clamp(asin(clamp(d.y, 0., 1.)) * .63661977, 0., 1.)); return textureLod(uPano, vec2(atan(d.x, d.z) * .15915494 + .5, max(v, .02)), log2(max(blur * 128. * .32 / max(v, .16), 1.))).rgb; }
/* the sharp picture of the sky where the lens can see it, the small one everywhere else */
vec3 look(vec3 d){ vec2 c = vec2(d.x * uRes.y / uRes.x, d.y - uLens.y * uLens.x * d.z) / max(d.z, .05) / uLens.x * .5 + .5, e = smoothstep(.5, .46, abs(c - .5)); return mix(pano(d, .012), textureLod(uVista, c, 0.).rgb, e.x * e.y * step(.05, d.z)); }
vec3 disc(vec3 d, float soft){ float c = dot(d, uKey), r = uDisc.x * soft; return uKeyC * smoothstep(1. - r * r * .62, 1. - r * r * .38, c) * uDisc.z / (soft * soft); }

/* ------ the letters, in units of a hundredth of their height */
vec3 toWord(vec3 p){ return vec3((p.x - uPlace.x) / S + 120.5, p.y / S + SINK, (p.z - uPlace.y) / S); }
vec3 flat3(vec2 q){ vec2 c = clamp(q, vec2(-19.5), vec2(260.5, 119.5)); return textureLod(uGlyph, (c + 20.) / vec2(281., 140.), 0.).rgb + length(q - c); }
float slab(float d, float z){ vec2 w = vec2(d + BEV, abs(z) - DP + BEV); return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - BEV; }
float towers(vec3 q){ vec3 g = flat3(q.xy); return slab(min(g.r, g.b), q.z); }
vec3 facing(vec3 q){ const vec2 e = vec2(.35, -.35); return normalize(e.xyy * towers(q + e.xyy) + e.yyx * towers(q + e.yyx) + e.yxy * towers(q + e.yxy) + e.xxx * towers(q + e.xxx)); }
vec2 crate(vec3 o, vec3 d, float m){ vec3 a = (vec3(-m, -12., -DP - m) - o) / d, b = (vec3(241. + m, 100. + m, DP + m) - o) / d, n = min(a, b), f = max(a, b); return vec2(max(max(n.x, n.y), max(n.z, 0.)), min(min(f.x, f.y), f.z)); }
bool walk(vec3 o, vec3 d, int steps, out float t){ vec2 b = crate(o, d, .5); t = b.x; if (b.x > b.y) return false; for (int i = 0; i < steps * uK; i++) { float h = towers(o + d * t); if (h < .03) return true; t += max(h, .05); if (t > b.y) return false; } return false; }
/* how much of the light gets past R and Y */
float shade(vec3 o, vec3 d, int steps, float k){ vec2 b = crate(o, d, 5.); if (b.x > b.y) return 1.; float t = max(b.x, .5), r = 1.; for (int i = 0; i < steps * uK; i++) { float h = towers(o + d * t); r = min(r, .5 + .5 * h / (k * t + .15)); if (r < 0. || t > b.y) break; t += clamp(abs(h), .6, 22.); } r = sat(r); return r * r * (3. - 2. * r); }

/* ------ the glass A: five planes, so the way in and the way out are exact */
vec2 prism(vec3 o, vec3 d, out vec3 n0, out vec3 n1){
  const vec3 N[5] = vec3[5](vec3(-.8799, .4751, 0.), vec3(.8799, .4751, 0.), vec3(0., 0., 1.), vec3(0., 0., -1.), vec3(0., -1., 0.)); float D[5] = float[5](-69.51, 164.54, DP, DP, 12.);
  float a = -1e9, b = 1e9; n0 = n1 = vec3(0.); for (int i = 0; i < 5 * uK; i++) { vec3 n = N[i]; float c = dot(d, n), h = D[i] - dot(o, n), t = h / (abs(c) < 1e-6 ? 1e-6 : c); if (c < 0.) { if (t > a) { a = t; n0 = n; } } else if (t < b) { b = t; n1 = n; } } return vec2(a, b);
}
/* the same block with its long edges cut off, the way glass is cut */
vec2 crystal(vec3 o, vec3 d, out vec3 n0, out vec3 n1, out float k0, out float gap){
  const float C = .70710678; const vec3 N[9] = vec3[9](vec3(-.8799, .4751, 0.), vec3(.8799, .4751, 0.), vec3(0., 0., 1.), vec3(0., 0., -1.), vec3(0., -1., 0.), vec3(-.8799 * C, .4751 * C, C), vec3(.8799 * C, .4751 * C, C), vec3(-.8799 * C, .4751 * C, -C), vec3(.8799 * C, .4751 * C, -C));
  const float W = 7.5; float D[9] = float[9](-69.51, 164.54, DP, DP, 12., (DP - 69.51 - W) * C, (DP + 164.54 - W) * C, (DP - 69.51 - W) * C, (DP + 164.54 - W) * C);
  float a = -1e9, b = 1e9, a2 = -1e9; n0 = n1 = vec3(0.); k0 = 0.; for (int i = 0; i < 9 * uK; i++) { vec3 n = N[i]; float c = dot(d, n), h = D[i] - dot(o, n), t = h / (abs(c) < 1e-6 ? 1e-6 : c); if (c < 0.) { if (t > a) { a2 = a; a = t; n0 = n; k0 = float(i); } else a2 = max(a2, t); } else if (t < b) { b = t; n1 = n; } } gap = min(a - a2, (b - a) * .35); return vec2(a, b);
}
float glint(vec3 v, vec2 slope, float s2){ vec3 h = normalize(v + uKey); vec2 z = -h.xz / max(h.y, .02) - slope; float hv = max(dot(h, v), 0.), f = .02 + .98 * pow(1. - hv, 5.); return f * exp(-.5 * dot(z, z) / s2) / (2. * PI * s2) / (4. * pow(max(h.y, .05), 4.) * (max(v.y, 0.) + .55 * sqrt(s2))); }
/* the sea without what stands in it, for whatever looks at it through something */
vec3 openSea(vec3 q, vec3 d, float px, float soft){
  float t = max(q.y - SINK, .3) * S / max(-d.y, .003), w = (t + 98.) * px; vec2 f = normalize(d.xz + 1e-5), x = vec2((q.x - 120.5) * S + uPlace.x, q.z * S + uPlace.y) + d.xz * min(t, 9e3), gx = vec2(f.y, -f.x) * w, gy = f * min(w / max(-d.y, .01), 60.);
  vec4 a = textureGrad(uS0, x / uL.x, gx / uL.x, gy / uL.x), b = textureGrad(uS1, x / uL.y, gx / uL.y, gy / uL.y), c = textureGrad(uS2, x / uL.z, gx / uL.z, gy / uL.z); vec2 m = a.yz * uAmp.x + b.yz * uAmp.y + c.yz * uAmp.z;
  float s2 = .5 * (max(a.w - dot(a.yz, a.yz), 0.) * uAmp.x * uAmp.x + max(b.w - dot(b.yz, b.yz), 0.) * uAmp.y * uAmp.y + max(c.w - dot(c.yz, c.yz), 0.) * uAmp.z * uAmp.z) + soft, sg = sqrt(s2), tv = 1. / max(-d.y, .01), k = s2 * tv / (1. + 1.25 * sg * tv);
  vec3 nv = normalize(vec3(-m.x - f.x * k, 1., -m.y - f.y * k)), r = reflect(d, nv); r.y = abs(r.y) + .004; float cv = max(dot(-d, nv), 0.), F = .02 + .98 * pow(1. - cv, 5. * exp(-2.69 * sg)) / (1. + 22.7 * pow(sg, 1.5));
  vec3 col = pano(normalize(r), .02 + 2.2 * sg) * F + uKeyC * glint(-d, m, s2) + (1. - F) * vec3(.0045, .021, .034) * (uAmb + uKeyC * (.25 + .75 * max(uKey.y, 0.)));
  return mix(col, pano(vec3(d.x, .012, d.z), .06), 1. - exp(-pow(t / 7200., 1.35)));
}
/* the world as seen by something shiny: sky above, a plain sea below */
vec3 world(vec3 p, vec3 d, float soft){
  if (d.y > 0.) return pano(d, .012 * soft) + disc(d, 1.6 * soft) * .5;
  vec3 r = normalize(vec3(d.x, abs(d.y) + .05, d.z)); float f = .02 + .98 * pow(1. - abs(d.y), 5.) * .72; return pano(r, .12) * f + uAmb * vec3(.010, .034, .042) + uKeyC * glint(-d, vec2(0.), .010) * .8;
}
vec3 glass(vec3 q, vec3 d, vec3 n, float rim, float px){
  float c = max(-dot(d, n), 0.), F = .04 + .96 * pow(1. - c, 5.), keep = 1., path = 0.; const vec3 IOR = vec3(1.45, 1.482, 1.514); vec3 p = q, a, e = n, r = refract(d, n, 1. / IOR.r), k = refract(d, n, 1. / IOR.g), b = refract(d, n, 1. / IOR.b); bool free = false;
  for (int i = 0; i < BOUNCE * uK; i++) { float id, t; vec2 h = crystal(p + k * .02, k, a, e, id, t); h.y = max(h.y, 0.); p += k * h.y; path += h.y; float z = dot(k, e); free = IOR.g * IOR.g * (1. - z * z) < 1.; if (free) break; r = reflect(r, e); k = reflect(k, e); b = reflect(b, e); keep *= .97; }
  vec3 col = vec3(0.), lost = exp(-path * vec3(.0042, .0016, .0021)) * keep;
  for (int w = 0; w < 3 * uK; w++) {
    vec3 v = w == 0 ? r : w == 1 ? k : b, u = free ? refract(v, -e, w == 0 ? IOR.r : w == 1 ? IOR.g : IOR.b) : v; if (dot(u, u) < .5) u = normalize(v - e * dot(v, e) + e * .01); float fo = free ? .04 + .96 * pow(1. - max(dot(u, e), 0.), 5.) : .2;
    vec3 got = (u.y < 0. ? min(openSea(p, u, px * 3., mix(.0012, .006, uNight)), vec3(mix(16., .55, uNight))) : look(u) + disc(u, 1.5) * .5) * (1. - fo); col += got * (w == 0 ? vec3(1., 0., 0.) : w == 1 ? vec3(0., 1., 0.) : vec3(0., 0., 1.));
  }
  vec3 m = reflect(d, n); return mix(col * lost, world(q, m, 1.), F) + rim * (world(q, normalize(m + vec3(0., .5, 0.)), 6.) * .45 + uKeyC * .05);
}
/* sunlight through the two cut edges comes out turned, each colour by its own angle, and the two fans cross.
   for a spot on the water: which part of the spectrum arrives from the left edge, and which from the right */
vec3 hue(float x){ x *= 3.2; return clamp(vec3(1.55 - abs(x - .35) * 1.35 + .35 * smoothstep(2.5, 3.2, x), 1.45 - abs(x - 1.45) * 1.2, 1.5 - abs(x - 2.6) * 1.15), 0., 1.); }
float into(vec3 q, vec3 l, float x, float s){ float an = .27 + .17 * x, c = cos(an), n = sin(an) * s; vec3 d = vec3(c * l.x - n * l.z, l.y, n * l.x + c * l.z), h = q + d * max(-q.z / max(d.z, .05), 0.); return 54. * (1. - h.y / 100.) - (133. - h.x) * s; }
vec3 rainbow(vec3 q, vec3 l){
  vec3 sum = vec3(0.); if (q.z > -DP * .5) return sum;
  for (int k = 0; k < 2 * uK; k++) { float s = k == 0 ? 1. : -1., a = into(q, l, 0., s); for (int i = 0; i < 3 * uK; i++) { float x = float(i) / 3., b = into(q, l, x + 1. / 3., s), w = b - a; w = abs(w) < 1e-3 ? 1e-3 : w; vec2 t = clamp(vec2(-a, 10. - a) / w, 0., 1.); sum += (hue(x + mix(t.x, t.y, .25) / 3.) + hue(x + mix(t.x, t.y, .75) / 3.)) * abs(t.y - t.x) / 6.; a = b; } }
  return sum * 3.;
}

/* ------ stone: arcades, floor over floor, with somebody home */
float arch(vec2 u){ return u.y < .72 ? max(abs(u.x) - 1.12, -u.y - 1.86) : length(u - vec2(0., .72)) - 1.12; }
vec3 stone(vec3 q, vec3 n, vec3 rd, float far){
  bool front = abs(n.z) > .6; float letter = step(120., q.x); vec2 m = (front ? vec2(q.x - letter * 141., q.y) : vec2(q.z + DP, q.y)) * S; vec3 v = front ? vec3(rd.x, rd.y, abs(rd.z)) : vec3(rd.z, rd.y, abs(rd.x)); float aa = far * S * .6 + .004;
  float grain = textureLod(uN3, vec3(m * .05, .2 + letter * .3), 0.).b, fine = textureLod(uN3, vec3(m * vec2(.22, .9), .6), 0.).b, stain = textureLod(uN3, vec3(m.x * .16, m.y * .014, .9), 0.).b;
  vec3 alb = vec3(.80, .745, .655) * (.80 + .40 * grain) * (.88 + .24 * fine) * mix(1., .76, smoothstep(.5, .72, stain) * smoothstep(38., 8., m.y));
  const vec2 C = vec2(4.5, 4.95); vec2 o0 = front ? vec2(.9, 1.75) : vec2(1.26, 1.75), g = (m - o0) / C, id = floor(g), u = (g - id - .5) * C, mid = ((id + .5) * C + o0) / S;
  float open = front ? min(flat3(vec2(mid.x + letter * 141., mid.y)).r, flat3(vec2(mid.x + letter * 141., mid.y)).b) : (abs(n.y) < .62 && mid.x > 5. && mid.x < 27. && mid.y > 8. && mid.y < 92. ? -9. : 9.); bool has = open < -5.4 && id.y >= 0.;
  /* a ledge under every floor, a joint round every block */
  float ly = (g.y - floor(g.y)) * C.y, ledge = smoothstep(.30 + aa, .30 - aa, ly), under = smoothstep(C.y - .34 - aa, C.y - .06, ly); alb *= mix(1., 1.13, ledge) * (1. - .34 * under);
  float row = m.y / .825, r = floor(row), jy = abs(fract(row) - .5), sh = hash11(r + 3.) * .8, jx = abs(fract(m.x / 1.9 + sh) - .5), joint = max(smoothstep(.5 - (.012 + aa) / .825, .5, jy), smoothstep(.5 - (.010 + aa) / 1.9, .5, jx)) * sat(1.25 - aa * 9.); alb *= (.93 + .14 * hash12(vec2(r, floor(m.x / 1.9 + sh)))) * (1. - .30 * joint);
  float wet = smoothstep(1.9, .5, m.y - SINK * S - .7 * grain); alb *= mix(vec3(1.), vec3(.26, .31, .26), wet);
  vec3 up = pano(normalize(vec3(n.x * .8, .5, n.z)), 1.0), E = up * (.80 + .20 * n.y) * 3.0 + uAmb * vec3(.10, .15, .17); float nl = max(dot(n, uKey), 0.); if (nl > 0.) E += uKeyC * nl * shade(q + n * 1.2, uKey, ${o?10:18}, .02);
  float ao = .70 + .30 * smoothstep(0., 34., q.y); vec3 c = alb * E * .3183 * ao;
  float d = arch(u); if (has) {
    float who = hash12(id + letter * 31. + (front ? 0. : 7. + step(0., n.x) * 3.)), lamp = step(who, .46) * smoothstep(who * 1.5, who * 1.5 + .22, uNight * 1.02) * (.65 + .7 * hash11(who * 47.)); vec3 warm = mix(vec3(1., .46, .13), vec3(1., .66, .34), hash11(who * 91.));
    /* look into the opening: how deep before you meet the side of it */
    vec2 go = v.xy / max(v.z, .05) * 2.1; float a = 0., b = 1.; if (arch(u + go) < 0.) a = 1.; else for (int i = 0; i < 6 * uK; i++) { float k = .5 * (a + b); if (arch(u + go * k) < 0.) a = k; else b = k; }
    vec2 uh = u + go * a, sn = uh.y > .72 ? -normalize(uh - vec2(0., .72)) : uh.y < -1.84 ? vec2(0., 1.) : vec2(-sign(uh.x), 0.); vec3 nr = front ? vec3(sn, 0.) : vec3(0., sn.y, sn.x);
    vec3 side = alb * ao * pano(normalize(nr + (front ? vec3(0., .12, -.45) : vec3(n.x * .45, .12, 0.))), .8) * .92 * mix(.95, .30, a), in1 = a > .999 ? c * .085 + warm * lamp * (.45 + .95 * smoothstep(-1.9, 1.5, uh.y)) : side + warm * lamp * a * .75; c = mix(c, in1, smoothstep(aa, -aa, d));
  }
  float fr = pow(1. - max(dot(-rd, n), 0.), 5.); c += pano(reflect(rd, n) + vec3(0., .02, 0.), .5) * (fr * .10 + wet * .10);
  return c;
}
/* the same wall as the water sees it */
vec3 brief(vec3 q){
  float letter = step(120., q.x); vec2 m = vec2(q.x - letter * 141., q.y) * S; const vec2 C = vec2(4.5, 4.95), o0 = vec2(.9, 1.75); vec2 g = (m - o0) / C, id = floor(g), u = (g - id - .5) * C, mid = ((id + .5) * C + o0) / S; vec3 f = flat3(vec2(mid.x + letter * 141., mid.y));
  vec3 c = vec3(.76, .70, .61) * (pano(vec3(0., .447, -.894), 1.) * 2.4 + uAmb * vec3(.10, .15, .17)) * .3183 * (.70 + .30 * smoothstep(0., 34., q.y));
  if (min(f.r, f.b) < -5.4 && id.y >= 0.) { float who = hash12(id + letter * 31.), lamp = step(who, .46) * smoothstep(who * 1.5, who * 1.5 + .22, uNight * 1.02) * (.65 + .7 * hash11(who * 47.)); c = mix(c, c * .12 + mix(vec3(1., .46, .13), vec3(1., .66, .34), hash11(who * 91.)) * lamp * .9, smoothstep(.1, -.1, arch(u))); }
  return c;
}
/* a red lamp on each roof, for the ships */
vec3 beacon(vec2 q, float px){ vec3 c = vec3(0.); float on = smoothstep(.15, .5, uNight) * (.25 + .75 * smoothstep(.2, .9, sin(uT * 2.1))); float a = length(q - vec2(20., 101.6)), b = length(q - vec2(160., 101.6)); float r = max(.55, px * .9); c += vec3(1., .05, .02) * on * (exp(-a * a / (r * r)) + exp(-b * b / (r * r))) * 5.; return c; }

/* ------ the night */
vec3 starfield(vec3 d, float px){
  vec3 s = uStar * d, a = abs(s), c = vec3(0.); vec2 u; float f; if (a.x > a.y && a.x > a.z) { u = s.yz / a.x; f = s.x > 0. ? 0. : 1.; } else if (a.y > a.z) { u = s.xz / a.y; f = s.y > 0. ? 2. : 3.; } else { u = s.xy / a.z; f = s.z > 0. ? 4. : 5.; }
  for (int k = 0; k < 2 * uK; k++) { float n = k == 0 ? 26. : 74.; vec2 g = u * n, id = floor(g); vec3 h = hash33(vec3(id, f + float(k) * 9.)); vec2 r = fract(g) - .5 - (h.xy - .5) * .8; float q = dot(r, r) / pow(n * px * (k == 0 ? 1.15 : .8), 2.), m = k == 0 ? .25 + pow(h.z, 7.) * 6. : .5 * pow(h.z, 3.);
    c += exp(-q) * m * mix(vec3(1., .76, .56), vec3(.62, .76, 1.), fract(h.z * 57.)) * (.78 + .22 * sin(uT * (2. + h.x * 4.) + h.y * 40.)); }
  return c;
}
vec3 moonFace(vec3 d, vec3 back){
  vec3 x = normalize(cross(vec3(0., 1., 0.), uMoon)), y = cross(uMoon, x); vec2 u = vec2(dot(d, x), dot(d, y)) / uDisc.y; float r = length(u); if (r > 1.15 || dot(d, uMoon) < 0.) return back;
  float in1 = smoothstep(1.02, .97, r); return back * mix(1., .35, uNight * in1) + uMoonC * textureLod(uFace, u * .48 + .5, 0.).r * uDisc.w * in1 / .7;
}

/* ------ the water */
float height(vec2 p, float w){ return textureLod(uS0, p / uL.x, log2(max(w / uL.x * SEA, 1.))).r * uAmp.x + textureLod(uS1, p / uL.y, log2(max(w / uL.y * SEA, 1.))).r * uAmp.y; }

/* the sun's path keeps its shape behind words and loses its glare */
float hush(vec2 u){ float q = 0.; for (int i = 0; i < 3 * uK; i++) if (uZone[i].y < .5) { vec2 d = max(abs(u - uZone[i].xy) - uZone[i].zw, 0.) * vec2(uRes.x / uRes.y, 1.); q = max(q, smoothstep(.20, .0, length(d)) * step(.001, uZone[i].z)); } return mix(1., .035, q); }
#define RAY vec2 fc = gl_FragCoord.xy; vec4 G = texelFetch(uGeo, ivec2(fc), 0); vec2 uv = (fc * 2. - uRes) / uRes.y; vec3 dir = vec3(uv.x * uLens.x, (uv.y + uLens.y) * uLens.x, 1.); float len = length(dir), e = 2. * uLens.x / uRes.y, px = e / len; vec3 rd = dir / len, ro = uEye, qo = toWord(ro), col;
#define FAR(t, h, k) 1. - exp(-pow(t / h, k))
`,oo=o=>`
vec4 find(vec2 fc){
  vec2 uv = (fc * 2. - uRes) / uRes.y; vec3 dir = vec3(uv.x * uLens.x, (uv.y + uLens.y) * uLens.x, 1.); float len = length(dir), px = 2. * uLens.x / uRes.y / len; vec3 rd = dir / len, ro = uEye;
  vec3 qo = toWord(ro), n0, n1; float tT, face, gap; bool hT = walk(qo, rd, ${o?40:64}, tT); vec2 g = crystal(qo, rd, n0, n1, face, gap); bool hG = g.x < g.y && g.x > 0.; float tL = 1e9, tS = 1e9, hgt = 0.; if (hT) tL = tT; if (hG) tL = min(tL, g.x); if (hT || hG) tL *= S;
  if (dir.y < -1e-4) {
    /* find the wave this ray really meets */
    float top = .95 * uAmp.x + .1, a = (ro.y - top) / -rd.y, b = (ro.y + top) / -rd.y; tS = ro.y / -rd.y;
    if (tS < 420.) { float t = a, st = (b - a) / float(${o?7:12}), w = t * px / max(-rd.y, .03) * .35, last = 1., now; for (int i = 0; i < ${o?7:12} * uK; i++) { vec3 k = ro + rd * t; now = k.y - height(k.xz, w); if (now < 0.) break; last = now; t += st; } t -= st * (-now) / max(last - now, 1e-4) * step(now, 0.); vec3 k = ro + rd * t; now = k.y - height(k.xz, w); t += now / max(-rd.y, .06) * .6; tS = mix(t, tS, smoothstep(300., 420., tS)); }
    hgt = height((ro + rd * tS).xz, tS * px);
  }
  if (tL < tS) return hG && g.x * S <= tL + 1e-3 ? vec4(tL, .2 + .03 * face, gap, 0.) : vec4(tL, .1 + .04 * step(.6, abs(facing(qo + rd * tL / S).z)), 0., 0.);
  return tS < 1e8 ? vec4(tS, 0., hgt, 0.) : vec4(1e9, 1., 0., 0.);
}`,Qo=o=>we(o)+oo(o)+"void main(){ o = find(gl_FragCoord.xy); }",ea=o=>we(o)+`
void main(){
  RAY if (G.y < .05 || G.y > .19) discard; float tL = G.x; vec3 q = qo + rd * tL / S; col = stone(q, facing(q), rd, px * tL / S); col = mix(col, pano(vec3(rd.x, .01, rd.z), .1), 1. - exp(-tL / 9000.));
  if (uNight > .05) { float t = (-DP - qo.z) / rd.z; col += beacon((qo + rd * t).xy, e * t) * .5; } o = vec4(col, 1.);
}`,ta=o=>we(o)+`
void main(){
  RAY if (G.y < .19 || G.y > .9) discard; vec3 n0, n1; float face, gap, tL = G.x, w = .55 + px * tL / S; vec2 g = crystal(qo, rd, n0, n1, face, gap); vec3 q = qo + rd * g.x, p = ro + rd * g.x * S;
  /* where two faces meet there is a hair of polished edge */
  col = glass(q, rd, n0, .8 * smoothstep(1.5 * w, .5 * w, gap), e); col *= 1. - .35 * smoothstep(2.2, .0, q.y - SINK - height(p.xz, tL * px) / S); o = vec4(min(mix(col, pano(vec3(rd.x, .01, rd.z), .1), 1. - exp(-tL / 9000.)), vec3(260.)), 1.);
}`,oa=o=>we(o)+`
void main(){
  RAY if (G.y < .9) discard; vec4 s = textureLod(uVista, fc / uRes, 0.); col = s.rgb;
  if (uStarI > .001 && rd.y > .0) { float m = step(1. - uDisc.y * uDisc.y * .5, dot(rd, uMoon)); col += starfield(rd, px) * uStarI * s.a * s.a * smoothstep(.0, .22, rd.y) * (1. - m); }
  /* the disc is squashed near the sea, because the air bends its lower edge up more than its upper edge */
  vec3 x = normalize(cross(vec3(0., 1., 0.), uSun)), y = cross(uSun, x); vec2 u = vec2(dot(rd, x), dot(rd, y) / mix(.80, 1., smoothstep(0., .12, uSun.y))) / uDisc.x; float r = length(u);
  if (dot(rd, uSun) > 0. && r < 1.2) col += uSunC * smoothstep(1. + px / uDisc.x, 1. - px / uDisc.x, r) * (.45 + .55 * sqrt(max(1. - r * r, 0.))) * uDisc.z * pow(s.a, 1.5) * smoothstep(-.004, .004, rd.y);
  col = mix(col, moonFace(rd, col), s.a * smoothstep(-.10, .06, -uSun.y) * smoothstep(0., .01, rd.y));
  if (uNight > .05) { float t = (-DP - qo.z) / rd.z; col += beacon((qo + rd * t).xy, e * t) * .5; } o = vec4(min(col, vec3(260.)), 1.);
}`,aa=o=>we(o)+`
void main(){
  RAY if (G.y > .05) discard; float tS = G.x, hgt = G.z; vec3 p = ro + rd * tS;
  float k = ro.y / -dir.y; vec2 gx = vec2(e * k, 0.), gy = dir.xz * (ro.y * e / (dir.y * dir.y)); gy *= min(1., 60. / length(gy));
  vec4 a = textureGrad(uS0, p.xz / uL.x, gx / uL.x, gy / uL.x), b = textureGrad(uS1, p.xz / uL.y, gx / uL.y, gy / uL.y), c = textureGrad(uS2, p.xz / uL.z, gx / uL.z, gy / uL.z);
  vec2 m = a.yz * uAmp.x + b.yz * uAmp.y + c.yz * uAmp.z; float s2 = .5 * (max(a.w - dot(a.yz, a.yz), 0.) * uAmp.x * uAmp.x + max(b.w - dot(b.yz, b.yz), 0.) * uAmp.y * uAmp.y + max(c.w - dot(c.yz, c.yz), 0.) * uAmp.z * uAmp.z) + .00035, sg = sqrt(s2);
  vec3 v = -rd; float tv = length(v.xz) / max(v.y, 1e-3); vec2 vh = v.xz / max(length(v.xz), 1e-4);
  vec3 nv = normalize(vec3(-m.x + vh.x * s2 * tv / (1. + 1.25 * sg * tv), 1., -m.y + vh.y * s2 * tv / (1. + 1.25 * sg * tv)));
  vec3 r = reflect(rd, nv); r.y = abs(r.y) + .004; r = normalize(r); float cv = max(dot(v, nv), 0.), F = .02 + .98 * pow(1. - cv, 5. * exp(-2.69 * sg)) / (1. + 22.7 * pow(sg, 1.5));
  vec3 q = toWord(p), mir = pano(r, .02 + 2.2 * sg); float seaD = towers(q) * S;
  /* what stands in the water stands on its head in it too */
  vec2 bx = crate(q, r, 8.); float cov = 0.; if (bx.x < bx.y) {
    float t = max(bx.x, .4), wide = .02 + 1.6 * sg, best = 0.; vec3 at = q; for (int i = 0; i < ${o?12:22} * uK; i++) { vec3 z = q + r * t; float h = towers(z), w = wide * t + .25, cc = sat(.5 - .5 * h / w); if (cc > best) { best = cc; at = z; } if (best > .98 || t > bx.y) break; t += max(abs(h) * .9, w * .45); }
    if (best > .01) { mir = mix(mir, brief(at), best); cov = best; }
    vec3 a0, a1; vec2 h = prism(q, r, a0, a1); float inA = smoothstep(0., 6. + 40. * sg, h.y - h.x) * step(0., h.y); vec3 thru = pano(normalize(r + vec3(sign(a0.x) * -.22, .12, 0.)), .1) * vec3(.80, .93, .90); mir = mix(mir, thru * .9 + pano(vec3(-r.x, .3, -r.z), .4) * .08, inA * (1. - cov) * .9);
  }
  float sh = shade(q + vec3(0., .5, 0.), uKey, ${o?14:28}, .011); vec3 a0, a1; vec2 ha = prism(q, uKey, a0, a1); float thick = max(ha.y - max(ha.x, 0.), 0.) * step(0., ha.y); vec3 lit = vec3(sh * mix(1., .30, smoothstep(0., 5., thick)));
  float still = hush(fc / uRes); col = mir * F + uKeyC * lit * glint(v, m, s2 + .0002) * still;
  vec3 bow = tS < 420. ? rainbow(q, uKey) * mix(.35, 1., still) : vec3(0.);
  col += uKeyC * bow * glint(v, m, s2 + .03) * .45;
  /* light coming back up out of the water */
  float shoal = exp(-max(seaD, 0.) * .055) * .8, crest = sat((hgt + .15) * 1.1); vec3 body = mix(vec3(.0045, .021, .034), vec3(.014, .085, .090), shoal * .62 + .12 * crest);
  col += (1. - F) * body * (uAmb + uKeyC * lit * (.25 + .75 * max(uKey.y, 0.)));
  col += (1. - F) * uKeyC * bow * (.105 + .10 * sat(m.y * 3. + .3));
  col += (1. - F) * uKeyC * lit * vec3(.006, .040, .036) * pow(max(dot(rd, normalize(vec3(uKey.x, 0., uKey.z))), 0.), 6.) * crest * crest * .8;
  /* a little foam where the swell meets the walls */
  float ring = min(seaD, max(max(dot(q, vec3(-.8799, .4751, 0.)) + 69.51, dot(q, vec3(.8799, .4751, 0.)) - 164.54), abs(q.z) - DP) * S), fz = textureLod(uN3, vec3(p.xz * .21 + vec2(uT * .02, 0.), uT * .03), 0.).g; float foam = smoothstep(1.15, .0, ring + (fz - .45) * 2.4 - hgt * 1.4) * smoothstep(-.4, .1, ring) * sat(1.2 - tS / 260.);
  col = mix(col, (uAmb * .55 + uKeyC * lit * .28 * (uKey.y + .1)) * vec3(.93, .97, 1.) * .42, foam * .62);
  col = mix(col, pano(vec3(rd.x, .012, rd.z), .06), 1. - exp(-pow(tS / 7200., 1.35)));
  o = vec4(min(col, vec3(260.)), 1.);
}`,ra=o=>we(o)+oo(o)+`
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), top = ivec2(uRes) - 1; vec4 c = texelFetch(uCol, p, 0); float id = texelFetch(uGeo, p, 0).y, d = 0.; for (int i = 0; i < 4 * uK; i++) { ivec2 k = i == 0 ? ivec2(1, 0) : i == 1 ? ivec2(-1, 0) : i == 2 ? ivec2(0, 1) : ivec2(0, -1); d = max(d, abs(texelFetch(uGeo, clamp(p + k, ivec2(0), top), 0).y - id)); }
  if (d < .01) { o = vec4(c.rgb, id); return; }
  vec4 sum = vec4(0.); float ids = 0.; for (int i = 0; i < 4 * uK; i++) {
    float s = find(gl_FragCoord.xy + (i == 0 ? vec2(.375, .125) : i == 1 ? vec2(-.125, .375) : i == 2 ? vec2(-.375, -.125) : vec2(.125, -.375))).y, near = abs(id - s); vec3 v = c.rgb;
    for (int j = 0; j < 9 * uK; j++) { ivec2 k = clamp(p + ivec2(j % 3 - 1, j / 3 - 1), ivec2(0), top); float q = abs(texelFetch(uGeo, k, 0).y - s); if (q < near - .001) { near = q; v = texelFetch(uCol, k, 0).rgb; } }
    float w = 1. / (1. + max(v.r, max(v.g, v.b))); sum += vec4(v, 1.) * w; ids += s * .25;
  }
  o = vec4(sum.rgb / sum.a, ids);
}`,ca="uniform sampler2D uA; uniform vec2 uPx; void main(){ vec2 c = gl_FragCoord.xy * 2. * uPx; vec4 s = textureLod(uA, c, 0.) * 4.; s += textureLod(uA, c + uPx * vec2(1.5, 1.5), 0.) + textureLod(uA, c + uPx * vec2(-1.5, 1.5), 0.) + textureLod(uA, c + uPx * vec2(1.5, -1.5), 0.) + textureLod(uA, c - uPx * 1.5, 0.); o = s / 8.; }",sa="uniform sampler2D uA, uB; uniform vec2 uPx, uRes; uniform float uK; void main(){ vec2 c = gl_FragCoord.xy / uRes; vec3 s = vec3(0.); for (int i = 0; i < 9; i++) { vec2 g = vec2(i % 3, i / 3) - 1.; s += textureLod(uB, c + g * uPx, 0.).rgb * (2. - abs(g.x)) * (2. - abs(g.y)); } o = vec4(mix(textureLod(uA, c, 0.).rgb, s / 16., uK), 1.); }",na="uniform sampler2D uA; uniform vec2 uRes, uAt; uniform float uAsp, uTight; void main(){ vec2 c = gl_FragCoord.xy / uRes, q = (c - uAt) * vec2(uAsp, 1.); vec4 a = textureLod(uA, c, 0.); o = vec4(min(a.rgb * smoothstep(.45, 1., a.a), vec3(5.)) * exp(-dot(q, q) * uTight), 1.); }",ua="uniform sampler2D uA; uniform vec2 uRes, uAt; uniform float uStep; void main(){ vec2 c = gl_FragCoord.xy / uRes, d = (uAt - c) * uStep; vec3 s = vec3(0.); float w = 0., k = 1.; for (int i = 0; i < 12; i++) { s += textureLod(uA, c + d * float(i), 0.).rgb * k; w += k; k *= .93; } o = vec4(s / w, 1.); }",ia=`
uniform sampler2D uA, uB, uC; uniform vec2 uRes; uniform float uBloom, uShaft, uT; uniform vec4 uZone[4]; uniform vec3 uCast; ${Ce.hash}
vec3 film(vec3 c){ c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.); }
void main(){
  vec2 u = gl_FragCoord.xy / uRes; vec3 c = mix(textureLod(uA, u, 0.).rgb, textureLod(uB, u, 0.).rgb, uBloom) + textureLod(uC, u, 0.).rgb * uShaft;
  vec2 v = u - .5; c *= 1. - .32 * dot(v, v);
  /* behind words the picture is held down, the way a photographer slides a grey filter over part of the lens */
  float lim = 4.; for (int i = 0; i < 4; i++) { bool up = uZone[i].y > .5; vec2 d = max(abs(u - uZone[i].xy) - uZone[i].zw, 0.) * vec2(uRes.x / uRes.y, 1.); lim = min(lim, mix(4., up ? -1.78 : -2.2, smoothstep(up ? .17 : .16, .0, length(d)) * step(.001, uZone[i].z))); }
  if (lim < 3.99) { float l = dot(c, vec3(.25, .6, .15)), h = exp(lim); float g = h * (1. - exp(-l / h)) / max(l, 1e-5); c *= g; c = mix(c, dot(c, vec3(.25, .6, .15)) * vec3(.60, 1.0, 1.55), .62 * (1. - g)); }
  c = film(c * uCast * 1.45); c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); o = vec4(c, dot(c, vec3(.299, .587, .114)));
}`,la=`
uniform sampler2D uA; uniform vec2 uRes; uniform float uT; ${Ce.hash}
void main(){
  vec2 p = 1. / uRes, u = gl_FragCoord.xy * p; vec4 m = textureLod(uA, u, 0.); float a = textureLod(uA, u + vec2(-p.x, -p.y), 0.).a, b = textureLod(uA, u + vec2(p.x, -p.y), 0.).a, c = textureLod(uA, u + vec2(-p.x, p.y), 0.).a, d = textureLod(uA, u + p, 0.).a;
  float lo = min(m.a, min(min(a, b), min(c, d))), hi = max(m.a, max(max(a, b), max(c, d))); vec3 r = m.rgb;
  if (hi - lo > max(.035, hi * .11)) { vec2 g = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); float q = 1. / (min(abs(g.x), abs(g.y)) + max((a + b + c + d) * .03125, .0078)); g = clamp(g * q, -8., 8.) * p;
    vec3 x = .5 * (textureLod(uA, u - g / 6., 0.).rgb + textureLod(uA, u + g / 6., 0.).rgb), y = x * .5 + .25 * (textureLod(uA, u - g * .5, 0.).rgb + textureLod(uA, u + g * .5, 0.).rgb); float l = dot(y, vec3(.299, .587, .114)); r = l < lo || l > hi ? x : y; }
  o = vec4(r + (hash12(gl_FragCoord.xy + fract(uT) * 61.) - .5) / 220., 1.);
}`;async function fa(o,q){let i=o.getExtension("KHR_parallel_shader_compile"),e=(u,h)=>{let f=o.createShader(u);return o.shaderSource(f,h),o.compileShader(f),f},m=e(o.VERTEX_SHADER,Vt),T={},x=Object.entries(q).map(([u,h])=>{let f=o.createProgram();return o.attachShader(f,m),o.attachShader(f,e(o.FRAGMENT_SHADER,Wt+h)),o.linkProgram(f),[u,h,f]});if(i&&!ne)for(let[,,u]of x)for(;!o.getProgramParameter(u,i.COMPLETION_STATUS_KHR);)await new Promise(h=>setTimeout(h,20));let b=[o.SAMPLER_2D,o.SAMPLER_3D,o.SAMPLER_CUBE,o.INT_SAMPLER_2D];for(let[u,h,f]of x){if(!o.getProgramParameter(f,o.LINK_STATUS)){T[u]=new ft(o,h);continue}let l={},p=0;for(let v=0,R=o.getProgramParameter(f,o.ACTIVE_UNIFORMS);v<R;v++){let z=o.getActiveUniform(f,v);l[z.name.replace("[0]","")]={loc:o.getUniformLocation(f,z.name),type:z.type,size:z.size,unit:b.includes(z.type)?p++:-1}}T[u]=Object.assign(Object.create(ft.prototype),{gl:o,p:f,u:l})}return T}function ma(o){let q=[],i=[];for(let e of Jt(o).items){let m=Be[e.ch].d.match(/[MLHVAZ]|-?\d*\.?\d+/g),T=[],x=0,b="",u=0,h=0;for(;x<m.length;)if(/[MLHVAZ]/.test(m[x])&&(b=m[x++]),b!=="Z"){if(b==="A"){let f=+m[x],l=+m[x+4],p=+m[x+5],v=+m[x+6];x+=7;let R=p-u,z=v-h,P=Math.hypot(R,z),k=Math.sqrt(Math.max(0,f*f-P*P/4)),ue=[(u+p)/2-z/P*k,(h+v)/2+R/P*k],Se=[(u+p)/2+z/P*k,(h+v)/2-R/P*k],K=[ue,Se].map(A=>{let N=Math.atan2(h-A[1],u-A[0]),X=Math.atan2(v-A[1],p-A[0]),O=X-N;return l&&O<0&&(O+=Me),!l&&O>0&&(O-=Me),{c:A,a0:N,d:O}}).sort((A,N)=>Math.abs(A.d)-Math.abs(N.d))[+m[x-4]];for(let A=1;A<=14;A++){let N=K.a0+K.d*A/14;T.push([K.c[0]+Math.cos(N)*f,K.c[1]+Math.sin(N)*f])}u=p,h=v;continue}b==="H"?u=+m[x++]:(b==="V"||(u=+m[x++]),h=+m[x++]),T.push([u,h])}T.forEach((f,l)=>{let p=T[(l+1)%T.length];Math.hypot(f[0]-p[0],f[1]-p[1])>.001&&q.push(f[0]+e.x,100-f[1],p[0]+e.x,100-p[1])}),i.push(q.length/4)}return{data:new Float32Array(q),ends:i}}function va(o,q,i){let e=new Float32Array(3*o*o*4),m=Ot(11),T=9.81,x=5.2,b=22*Math.cbrt(T*T/(x*7e4)),u=.0081,h=[-.42,-.907];for(let f=0;f<3;f++){let l=new Float32Array(o*o*2),p=Me/q[f];for(let v=0;v<o;v++)for(let R=0;R<o;R++){let z=(R<o/2?R:R-o)*p,P=(v<o/2?v:v-o)*p,k=Math.hypot(z,P),ue=m.gauss(),Se=m.gauss();if(k<i[f]||k>=i[f+1]||k<1e-6)continue;let K=Math.sqrt(T*k*(1+k*k/136900)),A=T/(2*K)*(1+3*k*k/136900),N=K<b?.07:.09,X=Math.exp(-((K-b)**2)/(2*N*N*b*b)),O=u*T*T/K**5*Math.exp(-1.25*(b/K)**4)*3.3**X,Oe=(z*h[0]+P*h[1])/k,$=1+5*Math.exp(-(Math.log(K/b)**2)*1.6),He=Math.max(0,.5+.5*Oe)**$*(.28+$*.09),d=Math.sqrt(Math.max(0,O*A/k*He*p*p))*.5;l[(v*o+R)*2]=ue*d,l[(v*o+R)*2+1]=Se*d}for(let v=0;v<o;v++)for(let R=0;R<o;R++){let z=(v*3*o+f*o+R)*4,P=(v*o+R)*2,k=((o-v)%o*o+(o-R)%o)*2;e[z]=l[P],e[z+1]=l[P+1],e[z+2]=l[k],e[z+3]=-l[k+1]}}return e}$t(async()=>{window.__ready=!1;let{ui:o,sound:q}=Yt(),i=new Zt({dpr:1.75,budget:2.4,min:.5}),e=Xt(i.canvas),m=i.pointer;i.canvas.setAttribute("aria-label","The letters R, A and Y standing in the sea under a sky that follows the sun"),i.canvas.style.cursor="grab";let T=(()=>{let t=e.getExtension("WEBGL_debug_renderer_info");return t?String(e.getParameter(t.UNMASKED_RENDERER_WEBGL)):""})(),x=mt.get("q")==="low"||mt.get("q")!=="high"&&!ne&&(/Intel|UHD|Iris|Mali|Adreno|PowerVR|SwiftShader|Basic Render/i.test(T)||matchMedia("(pointer: coarse)").matches),b={uHaze:1.25},u=x?128:256,h=[286,37.3,6.1];ne||Object.assign(i.canvas.style,{opacity:0,transition:"opacity 1.1s"});let f=t=>t(x).replaceAll("SEA)",u.toFixed(1)+")").replaceAll("* SEA,","* "+u.toFixed(1)+","),l=await fa(e,{lutT:Bo,lutM:Uo,noise:Xo,glyph:$o,survey:Ho,face:Jo,waves:jo,fft:Zo,crest:Yo,sky:Oo,vista:Vo(x),pano:Wo(x),geo:f(Qo),air:f(oa),sea:f(aa),stone:f(ea),glass:f(ta),mend:f(ra),down:ca,up:sa,cut:na,smear:ua,grade:ia,edges:la}),p=(t,a,r,s,y)=>{let g=j(e,a,r,y);return E(e,t,{uRes:[a,r],...s},g),g},v=p(l.lutT,256,64,b),R=p(l.lutM,32,32,{...b,uTr:v}),z=e.createTexture();e.bindTexture(e.TEXTURE_3D,z),e.texStorage3D(e.TEXTURE_3D,7,e.RGBA8,64,64,64);{let t=l.noise,a=e.createFramebuffer();for(let r=0;r<64;r++)e.bindFramebuffer(e.FRAMEBUFFER,a),e.framebufferTextureLayer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,z,0,r),E(e,t,{uZ:r/64},{fb:a,w:64,h:64});e.bindTexture(e.TEXTURE_3D,z),e.generateMipmap(e.TEXTURE_3D);for(let[r,s]of[[e.TEXTURE_MIN_FILTER,e.LINEAR_MIPMAP_LINEAR],[e.TEXTURE_MAG_FILTER,e.LINEAR],[e.TEXTURE_WRAP_S,e.REPEAT],[e.TEXTURE_WRAP_T,e.REPEAT],[e.TEXTURE_WRAP_R,e.REPEAT]])e.texParameteri(e.TEXTURE_3D,r,s)}let P={tex:z,target:e.TEXTURE_3D},k=ma("RAY"),ue=p(l.glyph,1024,512,{uSeg:k.data,uCount:k.ends}),Se=p(l.face,256,256,{uN3:P},{format:"r8"}),K=ne?new Date(2026,8,22,10,24):new Date,A=ne?{rise:6.4,set:18.6,half:6.1,noon:12.5,top:50}:Io(K),N=()=>{let t=ne?K:new Date;return t.getHours()+t.getMinutes()/60+t.getSeconds()/3600},X=G(A.set-A.rise,24),O=V(30*(1-Math.exp(-A.top/30)),21,27),Oe=34,$=t=>{let a=G(t-A.rise,24);return a<X?180-180*a/X:-180*(a-X)/(24-X)},He=t=>(t=G(t,360),G(t<=180?A.rise+(180-t)/180*X:A.set+(360-t)/180*(24-X),24)),d={f:.46,s:.2,az0:-30,az1:14,top:O},ie=t=>{let a=Math.sin(t*S),r=Math.cos(t*S);return{el:(a>0?d.top:Oe)*a,az:W(d.az0,d.az1,.5+.5*r)}},Xe=({el:t,az:a})=>[Math.sin(a*S)*Math.cos(t*S),Math.sin(t*S),Math.cos(a*S)*Math.cos(t*S)],qe=[.0021,.0025,.0033],J=141,H=16,ao=p(l.survey,H,J,{...b,uTr:v,uMs:R,uMoonC:qe,uPath:[d.az1*S,d.az0*S]},{format:"rgba32f",filter:e.NEAREST}),le=new Float32Array(H*J*4);e.bindFramebuffer(e.FRAMEBUFFER,ao.fb),e.readPixels(0,0,H,J,e.RGBA,e.FLOAT,le);let ht=[];for(let t=0;t<J;t++){let a=0;for(let r=2;r<H;r++){let s=(t*H+r)*4;a+=le[s]*.21+le[s+1]*.72+le[s+2]*.07}ht.push(a/(H-2))}let xt=t=>V((t+40)/70)*(J-1),pt=(t,a)=>{let r=xt(a),s=Math.min(J-2,Math.floor(r));return W(t[s],t[s+1],r-s)},yt=t=>{let a=pt(ht,t);return .19*(a/.037)**.37/a},Ve=3*u,Pe={format:"rgba32f",filter:e.NEAREST},ro=jt(e,null,{w:Ve,h:u,...Pe,data:va(u,h,[0,2.4,15,1e9])}),Q=j(e,Ve,u,Pe),ve=j(e,Ve,u,Pe),gt=h.map(()=>j(e,u,u,{wrap:e.REPEAT})),de=h.map(()=>j(e,u,u,{wrap:e.REPEAT,mip:!0}));{let t=e.getExtension("EXT_texture_filter_anisotropic");if(t)for(let a of de)e.bindTexture(e.TEXTURE_2D,a.tex),e.texParameterf(e.TEXTURE_2D,t.TEXTURE_MAX_ANISOTROPY_EXT,x?4:12)}let co=l.waves,We=l.fft,so=l.crest,no=t=>{E(e,co,{uH0:ro,uT:t,uN:u,uL:h},Q);for(let a=2;a<=u;a*=2)E(e,We,{uA:Q,uN:u,uS:a,uV:0,uOff:0},ve),[Q,ve]=[ve,Q];for(let a=2;a<u;a*=2)E(e,We,{uA:Q,uN:u,uS:a,uV:1,uOff:0},ve),[Q,ve]=[ve,Q];h.forEach((a,r)=>{E(e,We,{uA:Q,uN:u,uS:u,uV:1,uOff:r*u},gt[r]),E(e,so,{uD:gt[r],uLen:a,uSize:u,uChop:r===0?1.15:.9},de[r]),e.bindTexture(e.TEXTURE_2D,de[r].tex),e.generateMipmap(e.TEXTURE_2D)})},je=j(e,256,128),he=j(e,x?256:512,128,{mip:!0});for(let t of[je,he])e.bindTexture(e.TEXTURE_2D,t.tex),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.REPEAT);let uo=l.sky,io=l.vista,lo=l.pano,fo=l.down,mo=l.up,vo=l.cut,bt=l.smear,wt=l.grade,ho=l.edges,c=null,xo=j(e,24,15,{format:"rgba8"}),po=()=>{let t=e.drawingBufferWidth,a=e.drawingBufferHeight;if(c&&c.w===t&&c.h===a)return;if(c)for(let y of c.all)y.free();let r=[],s=(y,g)=>{let C=j(e,Math.max(2,Math.round(t/y)),Math.max(2,Math.round(a/y)),g);return r.push(C),C};c={w:t,h:a,all:r,vista:s(x?3:2),geo:s(1,Pe),raw:s(1),hdr:s(1),down:[2,4,8,16,32,64].map(y=>s(y)),shaft:s(4),shaft2:s(4),ldr:s(1,{format:"rgba8"})},c.up=[2,4,8,16,32].map(y=>s(y))},St=[0,7.2,0],Ze=[6,98],Rt=1;i.onResize((t,a)=>{let r=t/a;Rt=r,d.f=r>1.25?.462:V(.52/r,.462,1.12),d.s=r>1?.2:.16,Ze[0]=r>1.25?6:0;let s=d.f/.462;d.top=r>1?O:O*1.25,d.az1=Math.atan((Ze[0]+23.8)/98)/S,d.az0=r>1.25?-30:-Math.atan(r*d.f*.84)/S,d.k=s});let zt=t=>[(t[0]/t[2]/d.f*i.h+i.w)/2,(i.h-(t[1]/t[2]/d.f-d.s)*i.h)/2],yo=(t,a)=>{let r=(t*2-i.w)/i.h*d.f,s=((i.h-a*2)/i.h+d.s)*d.f;return{az:Math.atan(r)/S,el:Math.atan(s/Math.hypot(r,1))/S}},Re=new Float32Array(16),go=document.documentElement.classList.contains("clean"),bo=()=>{Re.fill(0),!go&&[document.querySelector(".label"),document.querySelector(".next"),o,document.querySelector(".top")].forEach((t,a)=>{let r=t.getBoundingClientRect();Re.set([(r.left+r.right)/2/i.w,1-(r.top+r.bottom)/2/i.h,r.width/2/i.w,r.height/2/i.h],a*4)})},L=N(),ee=null,xe=-99,fe=null,At="",Lt=0,wo=(t,a)=>{let r=Math.cos(t*S)<0;return a>9?Math.abs(G(L-A.noon+12,24)-12)<1.4?"Midday":r?"Morning":"Afternoon":a>.9?r?"Early light":"Golden hour":a>-1.6?r?"Sunrise":"Sunset":a>-4?r?"Dawn":"Afterglow":a>-9?"Blue hour":a>-15?r?"First light":"Last light":"Night"},me=[[0,9.1],[1,10.4],[2.3,15.2],[3.2,17.72],[3.75,18.36],[4.35,18.66],[4.95,19.35],[5.45,21.6],[5.95,26.2],[6.35,29.7],[6.62,30.75],[7,34.4],[8.3,39.2]],So=t=>{t=t<=7?t:1+(t-1)%6;let a=0;for(;a<me.length-2&&t>me[a+1][0];)a++;let r=M=>{let Z=me[Math.max(0,M-1)],I=me[Math.min(me.length-1,M+1)];return(I[1]-Z[1])/(I[0]-Z[0])},[s,y]=[me[a],me[a+1]],g=y[0]-s[0],C=V((t-s[0])/g),_=C*C,D=_*C;return(2*D-3*_+1)*s[1]+(D-2*_+C)*g*r(a)+(3*_-2*D)*y[1]+(D-_)*g*r(a+1)},Et=be("span",{className:"sun-clock",ariaHidden:"true",html:`<svg viewBox="0 0 374 100">${[0,1,2,3].map(t=>`<path transform="translate(${[0,88,206,294][t]})"/>`).join("")}<path d="M180 26h18v18h-18zM180 62h18v18h-18z"/></svg>`}),Tt=[...Et.querySelectorAll("path")],Ye=be("span",{className:"sun-phase"}),te=be("input",{type:"range",min:0,max:1439,step:1,className:"sun-slide","aria-label":"Time of day"}),Ro=be("button",{type:"button",className:"chip",onclick:()=>{ee=N(),xe=i.t}},"Now"),zo=()=>{ee=null,L=te.value/60,xe=i.t};te.addEventListener("input",zo),o.className="sun-dock",o.append(be("div",{className:"sun-read"},Et,Ye,Ro),te);{let t=document.createElement("canvas");t.width=288,t.height=1;let a=t.getContext("2d"),r=a.createImageData(288,1);for(let s=0;s<288;s++){let y=$(s/12),g=ie(y).el,C=yt(g)*1.5,_=Math.cos(y*S)<0?1:0;for(let D=0;D<3;D++){let M=pt(Array.from({length:J},(Z,I)=>le[(I*H+_)*4+D]),g)*C;r.data[s*4+D]=255*Ht(1-Math.exp(-M*1.1))}r.data[s*4+3]=255}a.putImageData(r,0,0),te.style.setProperty("--day",`url(${t.toDataURL()})`)}i.auto=()=>({x:i.w*.5,y:i.h*.4,down:!1});let oe={light:!0,top:!0},$e=e.createBuffer(),ze=new Uint8Array(360*4),pe=null;e.bindBuffer(e.PIXEL_PACK_BUFFER,$e),e.bufferData(e.PIXEL_PACK_BUFFER,ze.length,e.STREAM_COPY),e.bindBuffer(e.PIXEL_PACK_BUFFER,null);let Ao=document.querySelector(".top"),Lo=()=>{let t=y=>(y/=255,y<=.04045?y/12.92:((y+.055)/1.055)**2.4),a=(y,g,C,_)=>{let D=0,M=0;for(let Z=Math.floor(C*15);Z<=Math.min(14,_*15);Z++)for(let I=Math.floor(y*24);I<=Math.min(23,g*24);I++){let Le=(Z*24+I)*4;D+=t(ze[Le])*.2126+t(ze[Le+1])*.7152+t(ze[Le+2])*.0722,M++}return D/M},r=a(0,Rt>1?.34:.9,.03,.24),s=a(0,.999,.93,.999);oe.light=r<(oe.light?.22:.16),oe.top=s<(oe.top?.25:.18),window.__ink=[r,s],document.body.dataset.ink=oe.light?"light":"dark",document.body.style.setProperty("--bg",oe.light?"#0d1c2b":"#e8eff4"),Ao.style.setProperty("--ink",oe.top?"#fff":"#101114"),o.style.setProperty("--top-ink",oe.top?"#fff":"#101114")},ye={x:0,y:0},Je,kt,Ae=0,De=0,_e=0,Eo=(t,a)=>{if(po(),i.frame%40===2&&bo(),ne&&m.auto)L=G(So(a),24);else if(m.auto&&!vt()&&a-xe>14&&a>4.5){let n=ie($(L)).el;L=G(L+t*W(.16,.85,U(3,13,Math.abs(n+1.5)))*U(4.5,7,a),24)}if(ee!==null){let n=G(ee-L+12,24)-12;L=G(L+n*(1-Math.exp(-t*3.4)),24),Math.abs(n)<.004&&(ee=null)}let r=$(L),s=ie(r),y=ie(r+180);if(m.pressed&&!m.auto){let n=s.el>-1.5?0:180,w=zt(Xe(n?y:s)),B=Math.hypot(w[0]-m.x,w[1]-m.y)<70;fe={body:n,dx:B?w[0]-m.x:0,dy:B?w[1]-m.y:0},ee=null,i.canvas.style.cursor="grabbing",q.tone({f:330,to:440,d:.4,g:.05,wet:.6})}if(!m.down&&fe&&(fe=null,i.canvas.style.cursor="grab"),fe){xe=a;let n=yo(m.x+fe.dx,m.y+fe.dy),w=(d.az1-d.az0)/2,B=Math.atan2(n.el/(n.el>0?d.top:15),(n.az-(d.az0+d.az1)/2)/w)/S+fe.body,se=G(He(B)-L+12,24)-12,F=s.el;L=G(L+V(se*(1-Math.exp(-t*13)),-9*t,9*t),24),r=$(L),s=ie(r),y=ie(r+180),F*s.el<0&&q.tone({f:s.el<0?196:294,d:2.4,a:.05,g:.12,wet:.9})}let g=s.el,C=Xe(s),_=Xe(y),D=U(-1.5,-9,g),M=yt(g),Z=U(9,0,Math.abs(g+1));ye.x=lt(ye.x,m.auto?0:-V(m.nx,-1,1)*2.6,2.5,t),ye.y=lt(ye.y,m.auto?0:V(m.ny,-1,1)*.9,2.5,t);let I=vt()?.22:1;De+=t*I,_e+=t*I;let Le=[St[0]+ye.x+Math.sin(De*.31)*.12,St[1]+ye.y+Math.sin(De*.47)*.1,0],Mt=n=>{let w=n[1],B=[0,0,0],se=40,F=6360.06,Go=-F*w+Math.sqrt(Math.max(0,(6460-F)*(6460+F)+F*F*w*w)),rt=0;for(let ke=1;ke<=se;ke++){let Ut=Go*(ke/se)**2,Ie=Ut-rt,ct=rt+Ie/2;rt=Ut;let st=Math.max(0,Math.sqrt(F*F+ct*ct+2*F*w*ct)-6360),nt=Math.exp(-st/8),ut=Math.exp(-st/1.2)*b.uHaze,it=Math.max(0,1-Math.abs(st-25)/15);B[0]+=(5.802*nt+4.44*ut+.975*it)*Ie*.001,B[1]+=(13.558*nt+4.44*ut+2.82*it)*Ie*.001,B[2]+=(33.1*nt+4.44*ut+.13*it)*Ie*.001}let Ko=U(-.009,.006,w);return B.map(ke=>Math.exp(-ke)*Ko)},Ct=Mt([0,Math.max(C[1],-.004),0]),qt=Mt([0,Math.max(_[1],-.004),0]),To=U(-.9,.6,g),ko=Ct.map(n=>n*M*To),Mo=qt.map((n,w)=>n*qe[w]*M),Qe=g>-.35,Pt=Qe?C:_,Co=Qe?ko:Mo.map(n=>n*U(-.35,-3,g)),Dt=g>-5.2,qo=Dt?C:_,Po=Dt?[M,M,M]:qe.map(n=>n*M);no(De*1+40),E(e,uo,{...b,uTr:v,uMs:R,uSun:C,uMoon:_,uMoonC:qe,uRes:[256,128],uExp:M},je);let _t=-(L-6)*15*S-_e*.002,Ft=38*S,Do=[0,Math.sin(Ft),-Math.cos(Ft)],Fe=Math.cos(_t),ge=Math.sin(_t),Y=1-Fe,[ae,re,ce]=Do,Gt=[Fe+ae*ae*Y,re*ae*Y+ce*ge,ce*ae*Y-re*ge,ae*re*Y-ce*ge,Fe+re*re*Y,ce*re*Y+ae*ge,ae*ce*Y+re*ge,re*ce*Y-ae*ge,Fe+ce*ce*Y],_o=[L/24*(3/.011)*.5+_e*.012,L/24*(1/.011)*-.5,L/24*120,_e*.006],Kt={...b,uTr:v,uSky:je,uN3:P,uKeyDir:qo,uKeyE:Po,uWind:_o,uExp:M,uStar:Gt,uStarI:D};E(e,lo,{...Kt,uRes:[he.w,he.h]},he),e.bindTexture(e.TEXTURE_2D,he.tex),e.generateMipmap(e.TEXTURE_2D),E(e,io,{...Kt,uRes:[c.vista.w,c.vista.h],uLens:[d.f,d.s]},c.vista);let Fo=[0,1,2].map(n=>{let w=0,B=xt(g),se=Math.min(J-2,Math.floor(B));for(let F=2;F<H;F++)w+=W(le[(se*H+F)*4+n],le[((se+1)*H+F)*4+n],B-se);return w/(H-2)*Math.PI*M}),et=W(1,.72,Z),Nt=d.k,tt=U(-1.6,-4.5,g)*W(1,.55,U(-9,-14,g)),It=[W(1,.8,tt),W(1,.97,tt),W(1,1.24,tt)],Ee={uK:1,uFace:Se,uVista:c.vista,uPano:he,uS0:de[0],uS1:de[1],uS2:de[2],uGlyph:ue,uN3:P,uRes:[c.w,c.h],uLens:[d.f,d.s],uPlace:Ze,uEye:Le,uKey:Pt,uKeyC:Co,uSun:C,uSunC:Ct.map(n=>n*M*U(-1.6,-.6,g)),uMoon:_,uMoonC:qt.map((n,w)=>n*[.95,.97,1][w]),uL:h,uAmp:[.62*et,.62*et,.5*et],uAmb:Fo,uGeo:ue,uCol:ue,uDisc:[.0118*Nt,.0165*Nt,90,1.25],uT:a,uExp:M,uNight:D,uStarI:D,uStar:Gt,uZone:Re};E(e,l.geo,Ee,c.geo),Ee.uGeo=c.geo;for(let n of[l.air,l.sea,l.stone,l.glass])E(e,n,Ee,c.raw);Ee.uCol=c.raw,E(e,l.mend,Ee,c.hdr);let Ge=c.hdr;for(let n of c.down)E(e,fo,{uA:Ge,uPx:[1/Ge.w,1/Ge.h]},n),Ge=n;let Ke=c.down[5];for(let n=4;n>=0;n--)E(e,mo,{uA:c.down[n],uB:Ke,uPx:[1/Ke.w,1/Ke.h],uRes:[c.up[n].w,c.up[n].h],uK:.62},c.up[n]),Ke=c.up[n];let Bt=zt(Pt),ot={uRes:[c.shaft.w,c.shaft.h],uAt:[Bt[0]/i.w,1-Bt[1]/i.h]};if(E(e,vo,{...ot,uA:c.down[1],uAsp:c.w/c.h,uTight:22},c.shaft),E(e,bt,{...ot,uA:c.shaft,uStep:.075},c.shaft2),E(e,bt,{...ot,uA:c.shaft2,uStep:.0065},c.shaft),E(e,wt,{uA:c.hdr,uB:c.up[0],uC:c.shaft,uRes:[c.w,c.h],uBloom:.13,uShaft:Qe?.3*U(22,3,g):.12,uT:a,uZone:Re,uCast:It},c.ldr),E(e,ho,{uA:c.ldr,uRes:[c.w,c.h],uT:a}),!pe&&a>Lt)Lt=a+.12,E(e,wt,{uA:c.up[4],uB:c.up[4],uC:c.shaft,uRes:[24,15],uBloom:0,uShaft:0,uZone:Re,uCast:It},xo),e.bindBuffer(e.PIXEL_PACK_BUFFER,$e),e.readPixels(0,0,24,15,e.RGBA,e.UNSIGNED_BYTE,0),e.bindBuffer(e.PIXEL_PACK_BUFFER,null),pe=e.fenceSync(e.SYNC_GPU_COMMANDS_COMPLETE,0),e.flush();else if(pe){let n=e.clientWaitSync(pe,0,0);(n===e.ALREADY_SIGNALED||n===e.CONDITION_SATISFIED)&&(e.deleteSync(pe),pe=null,e.bindBuffer(e.PIXEL_PACK_BUFFER,$e),e.getBufferSubData(e.PIXEL_PACK_BUFFER,0,ze),e.bindBuffer(e.PIXEL_PACK_BUFFER,null),Lo())}let Ne=Math.floor(L*60+1e-6)%1440,Te=String(Math.floor(Ne/60)).padStart(2,"0")+String(Ne%60).padStart(2,"0");Te!==At&&(At=Te,[...Te].forEach((n,w)=>{Tt[w].setAttribute("d",Be[n].d),Tt[w].setAttribute("transform",`translate(${[0,88,206,294][w]+(80-Be[n].w)/2})`)}),(document.activeElement!==te||ee!==null||!(a-xe<.1))&&(te.value=Ne),te.style.setProperty("--p",Ne/1439*100+"%"));let at=wo(r,g);Ye.textContent!==at&&(Ye.textContent=at),te.setAttribute("aria-valuetext",`${Te.slice(0,2)}:${Te.slice(2)}, ${at}`),q.on&&(Je||=q.bed({type:"lowpass",f:420,q:.3}),kt||=q.bed({f:900,q:.5}),Ae+=t*I,Je.level(.055+.04*Math.sin(Ae*.62)*Math.sin(Ae*.23+1)),Je.freq(360+200*Math.sin(Ae*.62)),kt.level(.006+.006*(.5+.5*Math.sin(Ae*.17))))};i.run(Eo),window.__ready=!0,i.canvas.style.opacity=1,window.__room={set:t=>{L=G(t,24),ee=null,xe=i.t+1e6},get:()=>({hour:L,sun:A,el:ie($(L)).el,ink:window.__ink,lo:x,chip:T}),ready:performance.now()}});
