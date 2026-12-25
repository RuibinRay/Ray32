/* RAY[32]. The readable source is in src/. */
import{c as mt}from"../chunks/chunk-DZGBJJAS.js";import{g as ft,k as ut,m as et}from"../chunks/chunk-ETRGKAVB.js";import{C as J,D as Q,E as O,I as tt,R as lt,a as st,c as B,k as nt,y as ct}from"../chunks/chunk-OWMHUALA.js";import"../chunks/chunk-YPAWZKU3.js";var C=110,K=96,q={x:2.7,y:3,z:1.7},I=[112,64,72],H=[{name:"Swamp",c:"#7ee03a",tint:[.36,.95,.1],sigma:[1.9,.22,3.6],milk:.62,glitter:0},{name:"Bubblegum",c:"#ff7ab8",tint:[1,.3,.58],sigma:[.16,1.7,.75],milk:.8,glitter:0},{name:"Mouthwash",c:"#3aa7ff",tint:[.1,.5,1],sigma:[2.9,.72,.13],milk:.34,glitter:0},{name:"Honey",c:"#ffae1f",tint:[1,.55,.04],sigma:[.1,.78,3.9],milk:.3,glitter:0},{name:"Galaxy",c:"#5a35d6",tint:[.3,.13,.78],sigma:[2.1,3.6,.75],milk:.45,glitter:1}],V=class{constructor(){this.n=0,this.x=new Float32Array(C*3),this.p=new Float32Array(C*3),this.v=new Float32Array(C*3),this.rho=new Float32Array(C),this.near=new Float32Array(C),this.held=new Uint8Array(C),this.off=new Float32Array(C*3),this.springs=new Map,this.r=nt(5),this.h=.62,this.impact=0}add(d,m,t,v=0){if(this.n>=C)return;let E=this.n++;this.x.set([d,m,t],E*3),this.v.set([0,v,0],E*3),this.held[E]=0}blob(d,m,t,v,E=0){let T=Math.PI*(3-Math.sqrt(5));for(let w=0;w<v;w++){let N=(w+.5)/v,P=.72*Math.cbrt(this.r())*Math.cbrt(v/60),R=1-2*N,L=Math.sqrt(1-R*R),X=T*w;this.add(d+Math.cos(X)*L*P,m+R*P,t+Math.sin(X)*L*P,E)}}step(d,m){let{x:t,p:v,v:E,h:T,n:w,springs:N,held:P}=this;for(let r=0;r<w;r++)E[r*3+1]-=8.2*d;for(let r=0;r<w;r++)for(let i=r+1;i<w;i++){let n=r*3,x=i*3,e=t[x]-t[n],p=t[x+1]-t[n+1],k=t[x+2]-t[n+2],u=e*e+p*p+k*k;if(u>T*T||u<1e-9)continue;let D=1-Math.sqrt(u)/T,h=Math.min(.5,d*26*D);for(let F=0;F<3;F++){let M=(E[x+F]-E[n+F])*h*.5;E[n+F]+=M,E[x+F]-=M}}for(let r=0;r<w*3;r++)v[r]=t[r],t[r]+=E[r]*d;let R=new Float32Array(3);for(let r=0;r<w;r++)for(let i=r+1;i<w;i++){let n=r*3,x=i*3,e=t[x]-t[n],p=t[x+1]-t[n+1],k=t[x+2]-t[n+2],u=Math.sqrt(e*e+p*p+k*k)+1e-6,D=r*512+i,h=N.get(D);if(h===void 0)if(u<T*.86)N.set(D,h=Math.max(u,.2));else continue;let F=.1*h;if(u>h+F?h+=d*1.5*(u-h-F):u<h-F&&(h-=d*2.4*(h-F-u)),h>T*2.1||u>T*3.4){N.delete(D),u>T*1.6&&(this.snap=Math.max(this.snap||0,u));continue}N.set(D,h);let M=d*d*95*(1-Math.min(h,T)/(T*1.25))*(u-h)/u+(u>T?d*d*20*(u-h)/u:0);R[0]=e*M,R[1]=p*M,R[2]=k*M;for(let S=0;S<3;S++)t[n+S]+=R[S],t[x+S]-=R[S]}let{rho:L,near:X}=this;for(let r=0;r<w;r++){let i=0,n=0,x=r*3;for(let e=0;e<w;e++){if(e===r)continue;let p=e*3,k=(t[p]-t[x])**2+(t[p+1]-t[x+1])**2+(t[p+2]-t[x+2])**2;if(k<T*T){let u=1-Math.sqrt(k)/T;i+=u*u,n+=u*u*u}}L[r]=i,X[r]=n}for(let r=0;r<w;r++)for(let i=r+1;i<w;i++){let n=r*3,x=i*3,e=t[x]-t[n],p=t[x+1]-t[n+1],k=t[x+2]-t[n+2],u=Math.sqrt(e*e+p*p+k*k)+1e-6;if(u>=T)continue;let D=1-u/T,h=42*(L[r]+L[i]-2*2.7),F=95*(X[r]+X[i]),M=B(d*d*(h*D+F*D*D),-.012,.03)/u*.5;t[n]-=e*M,t[n+1]-=p*M,t[n+2]-=k*M,t[x]+=e*M,t[x+1]+=p*M,t[x+2]+=k*M}let G=.17;for(let r=0;r<w;r++){let i=r*3;if(P[r]&&m)for(let n=0;n<3;n++)t[i+n]+=(m.pos[n]+this.off[i+n]-t[i+n])*Math.min(1,d*34);else if(m?.poke){let n=t[i]-m.pos[0],x=t[i+1]-m.pos[1],e=t[i+2]-m.pos[2],p=Math.hypot(n,x,e),k=.42;if(p<k&&p>1e-4){let u=(k-p)/p*.22;t[i]+=n*u,t[i+1]+=x*u*.6,t[i+2]+=e*u}}if(t[i+1]<G){let n=-E[i+1];n>2.2&&(this.impact=Math.max(this.impact,n)),t[i+1]=G;let x=P[r]?0:Math.min(1,d*16);t[i]+=(v[i]-t[i])*x,t[i+2]+=(v[i+2]-t[i+2])*x}t[i+1]=Math.min(t[i+1],q.y-.3),t[i]=B(t[i],-q.x+.34,q.x-.34),t[i+2]=B(t[i+2],-q.z+.34,q.z-.34);for(let n=0;n<3;n++)E[i+n]=B((t[i+n]-v[i+n])/d,-9,9)*.9985}}},xt=`
uniform sampler2D uP, uC; uniform int uN, uM; uniform float uZ; uniform vec3 uDom; uniform vec2 uRes;
void main(){
  vec3 q = vec3((gl_FragCoord.x / uRes.x * 2. - 1.) * uDom.x, gl_FragCoord.y / uRes.y * uDom.y, uZ);
  const float K = 8.6; float s = 0.;
  for (int i = 0; i < uN; i++) { vec4 b = texelFetch(uP, ivec2(i, 0), 0); s += exp(-K * (length(q - b.xyz) - b.w)); }
  for (int i = 0; i < uM; i++) {
    vec4 a = texelFetch(uC, ivec2(i, 0), 0), b = texelFetch(uC, ivec2(i, 1), 0);
    vec3 pa = q - a.xyz, ba = b.xyz - a.xyz; float t = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.);
    float thin = a.w * (1. - .42 * sin(t * 3.14159)); s += exp(-K * (length(pa - ba * t) - thin));
  }
  o = vec4(-log(max(s, 1e-20)) / K, 0., 0., 1.);
}`,bt=`
precision highp sampler3D;
uniform sampler3D uField; uniform sampler2D uWord, uBub; uniform vec2 uRes; uniform vec3 uDom, uEye, uTint, uSigma, uBg; uniform mat3 uCam; uniform float uWide; uniform float uFov, uT, uMilk, uGlit; uniform int uNB;
${tt.hash}${tt.tone}
const vec3 SUN = normalize(vec3(-.55, 1., -.38));
float field(vec3 p){ return texture(uField, vec3(p.x / uDom.x * .5 + .5, p.y / uDom.y, p.z / uDom.z * .5 + .5)).r; }
vec3 grad(vec3 p){ const vec2 e = vec2(.045, 0.); return normalize(vec3(field(p+e.xyy)-field(p-e.xyy), field(p+e.yxy)-field(p-e.yxy), field(p+e.yyx)-field(p-e.yyx)) + 1e-5); }
vec2 box(vec3 ro, vec3 rd){ vec3 a = (vec3(-uDom.x, 0., -uDom.z) - ro) / rd, b = (vec3(uDom.x, uDom.y, uDom.z) - ro) / rd; vec3 n = min(a, b), f = max(a, b); return vec2(max(max(n.x, n.y), n.z), min(min(f.x, f.y), f.z)); }
float rect(vec2 p, vec2 c, vec2 s, float b){ vec2 d = abs(p - c) - s; return smoothstep(b, -b, max(d.x, d.y)); }
/* a bright studio: one window with bars, one long strip */
vec3 studio(vec3 d){
  vec3 c = mix(uBg * .62, vec3(1.02), smoothstep(-.25, .95, d.y));
  if (d.y > .02) {
    vec2 p = d.xz / d.y;
    float w = rect(p, vec2(-.62, -.34), vec2(.44, .33), .03) * (1. - rect(p, vec2(-.62, -.34), vec2(.018, .4), .012)) * (1. - rect(p, vec2(-.62, -.34), vec2(.5, .018), .012));
    c += w * 7.5 + rect(p, vec2(1.5, .2), vec2(.16, 1.3), .08) * 3.2;
  }
  return c;
}
float thick(vec3 p, vec3 d, float reach, int n){ float s = 0., st = reach / float(n); p += d * st * .5; for (int i = 0; i < n; i++) { s += smoothstep(.02, -.05, field(p)) * st; p += d * st; if (p.y > uDom.y) break; } return s; }
vec3 table(vec3 p, bool lit){
  vec2 u = vec2(p.x / uWide + .5, p.z / (uWide * .422) + .5);
  float ink = (u.x > 0. && u.x < 1. && u.y > 0. && u.y < 1.) ? texture(uWord, u).r : 0.;
  vec3 c = mix(uBg, vec3(.018, .022, .02), ink);
  if (abs(p.x) < uDom.x && abs(p.z) < uDom.z) {
    float t = lit ? thick(p + vec3(0., .02, 0.), SUN, 2.1, 14) : 0.;
    vec3 through = exp(-uSigma * t * 1.1);
    float edge = smoothstep(max(uDom.x, 0.), uDom.x - .6, abs(p.x)) * smoothstep(uDom.z, uDom.z - .4, abs(p.z));
    vec3 sh = mix(vec3(1.), through * .58 + uTint * .34 * smoothstep(.12, .7, t), smoothstep(0., .22, t) * edge);
    float ao = 1.; float d1 = field(p + vec3(0., .06, 0.)), d2 = field(p + vec3(0., .28, 0.)); ao -= .42 * smoothstep(.16, -.02, d1); ao -= .22 * smoothstep(.42, 0., d2);
    c *= sh * mix(1., ao, edge);
  }
  return c;
}
vec3 floorAt(vec3 ro, vec3 rd, bool lit){
  if (rd.y > -.001) return studio(rd) * .9;
  float t = -ro.y / rd.y; vec3 p = ro + rd * t; vec3 c = table(p, lit);
  float far = length(p.xz - vec2(0., .4)); return mix(c, uBg, smoothstep(3.6, 9.5, far));
}
bool hit(vec3 ro, vec3 rd, float t0, float t1, out float t){
  t = max(t0, 0.) + .01; float d;
  for (int i = 0; i < 72; i++) { d = field(ro + rd * t); if (d < .004) return true; t += max(d * .82, .012); if (t > t1) return false; }
  return d < .02;
}
void main(){
  vec2 uv = (gl_FragCoord.xy * 2. - uRes) / uRes.y;
  vec3 rd = normalize(uCam * vec3(uv * uFov, -1.)), ro = uEye;
  vec2 b = box(ro, rd); float t; vec3 col;
  if (b.x < b.y && b.y > 0. && hit(ro, rd, b.x, b.y, t)) {
    vec3 p = ro + rd * t, n = grad(p);
    float cosi = clamp(dot(-rd, n), 0., 1.), F = .035 + .965 * pow(1. - cosi, 5.);
    vec3 rf = reflect(rd, n), rr = refract(rd, n, 1. / 1.42);
    /* walk through the inside and find the way out */
    float s = .06, d = 0.; vec3 q = p;
    for (int i = 0; i < 34; i++) { q = p + rr * s; if (q.y < .002) break; d = field(q); if (d > .004) break; s += max(-d * .8, .03); }
    vec3 n2 = -grad(q); float c2 = clamp(dot(-rr, n2), 0., 1.), k2 = 1. - 1.42 * 1.42 * (1. - c2 * c2);
    vec3 thru = normalize(1.42 * rr + (1.42 * c2 - sqrt(max(k2, .0))) * n2), back = reflect(rr, n2);
    vec3 inside = mix(uBg * .5, vec3(.92), smoothstep(-.7, .9, back.y)) * (.55 + .45 * uTint);
    vec3 side = mix(inside, floorAt(q, thru, true), smoothstep(.0, .5, k2));
    vec3 bg = mix(table(vec3(q.x, 0., q.z), true), side, smoothstep(.0, .09, q.y));
    vec3 T = exp(-uSigma * s * .95);
    float toSun = thick(p - n * .05, SUN, 1.5, 7);
    float glow = exp(-toSun * 1.35), up = .5 + .5 * n.y;
    vec3 scatter = uTint * (.30 + .42 * up + .78 * glow) + vec3(.05) * up;
    float milk = (1. - exp(-s * 1.7)) * uMilk;
    col = mix(bg * T, scatter, milk);
    /* bubbles caught inside */
    for (int i = 0; i < uNB; i++) {
      vec4 bb = texelFetch(uBub, ivec2(i, 0), 0); vec3 oc = p - bb.xyz; float B = dot(oc, rr), C = dot(oc, oc) - bb.w * bb.w, H = B * B - C;
      if (H > 0. && -B > 0. && -B < s) { vec3 bn = (oc + rr * (-B - sqrt(H))) / bb.w; float rim = pow(1. - abs(dot(bn, rr)), 2.2); float deep = exp(-(-B) * .9);
        col += (uTint * .55 + .45) * (rim * .55 + smoothstep(.93, .99, dot(reflect(rr, bn), SUN)) * 2.2) * deep; col *= 1. - .16 * (1. - rim) * deep; }
    }
    if (uGlit > .5) for (int k = 0; k < 3; k++) {
      vec3 g = p + rr * (.05 + .16 * float(k)); vec3 cell = floor(g * 26.), r = hash33(cell + float(k) * 17.);
      float tw = pow(.5 + .5 * sin(uT * (1. + r.x * 2.) + r.y * 40. + dot(rd, vec3(60., 40., 20.)) * r.z), 14.);
      float dt = length(fract(g * 26.) - .5 - (r - .5) * .6); col += smoothstep(.2, .02, dt) * tw * step(.72, r.z) * 3.2 * mix(vec3(1., .8, .5), vec3(.5, .85, 1.), r.x) * exp(-float(k) * .6);
    }
    vec3 env = rf.y < 0. ? mix(studio(rf), floorAt(p, rf, false), .75) : studio(rf);
    col = col * (1. - F) + env * F;
    col += pow(max(dot(rf, SUN), 0.), 420.) * 5.;
    float wet = pow(clamp(1. - cosi, 0., 1.), 2.); col += uTint * wet * .10;
  } else {
    col = floorAt(ro, rd, true);
    if (rd.y < -.001) {
      vec3 p = ro + rd * (-ro.y / rd.y), rf = reflect(rd, vec3(0., 1., 0.)); vec2 bb = box(p, rf); float tt;
      float F = .03 + .5 * pow(1. + rd.y, 4.);
      if (bb.x < bb.y && bb.y > 0. && hit(p + rf * .01, rf, 0., min(bb.y, 1.6), tt)) { vec3 n = grad(p + rf * tt); col = mix(col, uTint * (.45 + .4 * n.y) + .05, F * exp(-tt * 1.6)); }
    } else col = uBg;
  }
  vec2 v = gl_FragCoord.xy / uRes - .5; col *= 1. - dot(v, v) * .22;
  col = mix(col, .82 + .18 * (1. - exp(-(col - .82) / .18)), step(.82, col));
  col = srgb(max(col, 0.));
  o = vec4(col + (hash12(gl_FragCoord.xy + fract(uT) * 61.) - .5) / 200., 1.);
}`;ut(()=>{let{ui:Z,sound:d}=ft(),m=new lt({dpr:1.75,budget:2.6,min:.4}),t=ct(m.canvas),v=m.pointer;m.canvas.style.cursor="grab",m.canvas.setAttribute("aria-label","A blob of slime on a table");let E=t.createTexture();t.bindTexture(t.TEXTURE_3D,E),t.texStorage3D(t.TEXTURE_3D,1,t.R16F,...I);for(let[o,c]of[[t.TEXTURE_MIN_FILTER,t.LINEAR],[t.TEXTURE_MAG_FILTER,t.LINEAR],[t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE],[t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE],[t.TEXTURE_WRAP_R,t.CLAMP_TO_EDGE]])t.texParameteri(t.TEXTURE_3D,o,c);let T=Array.from({length:I[2]},(o,c)=>{let l=t.createFramebuffer();return t.bindFramebuffer(t.FRAMEBUFFER,l),t.framebufferTextureLayer(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,E,0,c),{fb:l,w:I[0],h:I[1]}}),w={filter:t.NEAREST,format:"rgba32f"},N=new Float32Array(C*4),P=new Float32Array(K*8),R=new Float32Array(64),L=O(t,null,{w:C,h:1,...w}),X=O(t,null,{w:K,h:2,...w}),G=O(t,null,{w:16,h:1,...w}),r=document.createElement("canvas");r.width=2048,r.height=864;{let o=r.getContext("2d"),c=mt("RAY");o.fillStyle="#000",o.fillRect(0,0,r.width,r.height);let l=Math.min(1900/c.width,7.6);o.translate((2048-c.width*l)/2,(864-100*l)/2),o.scale(l,l),o.fillStyle="#fff";for(let a of c.items)o.save(),o.translate(a.x,0),o.fill(a.path),o.restore()}let i=O(t,r,{mip:!0});{let o=t.getExtension("EXT_texture_filter_anisotropic");o&&(t.bindTexture(t.TEXTURE_2D,i.tex),t.texParameterf(t.TEXTURE_2D,o.TEXTURE_MAX_ANISOTROPY_EXT,8))}let n=new J(t,xt),x=new J(t,bt),e=new V,p={tint:[...H[0].tint],sigma:[...H[0].sigma],milk:H[0].milk},k=0,u=Array.from({length:13},(o,c)=>({r:.028+c*7919%13/13*.05,a:c*11%56,b:(c*17+5)%56,c:(c*23+9)%56})),D=()=>{e=new V,e.blob(0,1.9,.05,62,-1)};D();for(let o=0;o<260;o++)e.step(1/120,null);let h=[0,2.55,5.4],F=[0,.52,0],M=new Float32Array(9),S=.36,pt=()=>{let o=m.h>m.w;h[1]=o?4.6:2.65,h[2]=o?8:5.3,F[1]=o?.1:.56,S=o?.46:.385,F[0]=o?0:m.h<480?-.66:-.28,h[0]=F[0]*.6;let c=[0,1,2].map(z=>h[z]-F[z]),l=Math.hypot(...c),a=c.map(z=>z/l),f=[a[2],0,-a[0]],b=Math.hypot(...f);f[0]/=b,f[2]/=b;let y=[a[1]*f[2]-a[2]*f[1],a[2]*f[0]-a[0]*f[2],a[0]*f[1]-a[1]*f[0]];M.set([...f,...y,...a])};m.onResize(pt);let ot=(o,c)=>{let l=(o*2-m.w)/m.h*S,a=(m.h-c*2)/m.h*S,f=[0,1,2].map(y=>M[y]*l+M[3+y]*a-M[6+y]),b=Math.hypot(...f);return f.map(y=>y/b)},g={pos:[0,9,0],poke:!1,plane:0,on:!1},rt=o=>{let c=-1,l=1e9;for(let a=0;a<e.n;a++){let f=a*3,b=[e.x[f]-h[0],e.x[f+1]-h[1],e.x[f+2]-h[2]],y=b[0]*o[0]+b[1]*o[1]+b[2]*o[2];Math.hypot(b[0]-o[0]*y,b[1]-o[1]*y,b[2]-o[2]*y)<.34&&y<l&&(l=y,c=a)}return c<0?null:{i:c,t:l}},Y=(o,c)=>{for(let l=0;l<3;l++)g.pos[l]=h[l]+o[l]*c;if(g.pos[1]<.18){let l=(.18-h[1])/o[1];for(let a=0;a<3;a++)g.pos[a]=h[a]+o[a]*l}g.pos[2]=B(g.pos[2],-1.3,1.3)},ht=()=>{let o=ot(v.x,v.y),c=rt(o);if(!c)return;g.t=c.t,Y(o,g.t),g.on=!0,m.canvas.style.cursor="grabbing";let l=[];for(let a=0;a<e.n;a++){let f=a*3,b=Math.hypot(e.x[f]-g.pos[0],e.x[f+1]-g.pos[1],e.x[f+2]-g.pos[2]);l.push([b,a])}l.sort((a,f)=>a[0]-f[0]).slice(0,7).forEach(([a,f])=>{if(!(a>.62)){e.held[f]=1;for(let b=0;b<3;b++)e.off[f*3+b]=(e.x[f*3+b]-g.pos[b])*.6}}),d.noise({f:500,to:180,d:.22,g:.16,q:1.4}),d.tone({f:120,to:210,d:.12,g:.1})},dt=()=>{g.on&&(g.on=!1,e.held.fill(0),m.canvas.style.cursor="grab",d.tone({f:260,to:90,d:.16,g:.12}))};m.auto=o=>{let c=o%9,l=m.w,a=m.h,f=a>l,b=[l*(f?.5:.53),a*(f?.47:.56)],y=B((c-1.2)/2.6),z=y*y*(3-2*y),s=c<5.4;return{x:b[0]+Math.sin(o*.9)*l*.012+z*l*(f?.1:.07)*Math.sin(Math.floor(o/9)*2.4+1),y:b[1]-z*a*(f?.2:.33),down:c>.9&&s}};let $=H.map((o,c)=>et("button",{type:"button",className:"dot",style:{background:o.c},title:o.name,"aria-label":o.name+" slime",ariaPressed:String(c===0),onclick:()=>{k=c,$.forEach((l,a)=>l.setAttribute("aria-pressed",a===c)),d.tone({f:300+c*70,to:420+c*70,d:.1,g:.1})}}));Z.className="dock slime-dock",$.forEach(o=>o.style.setProperty("--c",o.style.background)),Z.append(...$,et("button",{type:"button",className:"chip",onclick:()=>{e.n>C-14?D():e.blob((Math.random()-.5)*1.6,2.4,0,14,-2)}},"Drop more"));let it=null,j=0;m.run((o,c)=>{v.pressed&&ht(),(v.released||!v.down&&g.on)&&dt();let l=ot(v.x,v.y);if(g.on)Y(l,g.t),g.poke=!1;else{let s=rt(l);g.poke=!!s&&!v.auto&&v.type==="mouse",s&&Y(l,s.t-.12)}for(j=Math.min(j+o,.04);j>=1/120;)e.step(1/120,g),j-=1/120;e.impact>2.4&&(d.noise({f:300,to:90,d:.2,g:B(e.impact/16,0,.3),type:"lowpass"}),d.tone({f:150,to:60,d:.18,g:B(e.impact/20,0,.25)})),e.impact=0,e.snap>1.4&&d.on&&d.tone({f:380,to:900,d:.05,g:.06}),e.snap=0,it||=d.on?d.bed({f:420,q:1.6}):null,it?.level(g.on?B(Math.hypot(v.vx,v.vy)/9e3,0,.09):0);for(let s=0;s<e.n;s++){let A=s*3,_=B(e.rho[s]/2.2);N.set([e.x[A],e.x[A+1],e.x[A+2],.115+.075*_],s*4)}let a=[];for(let[s]of e.springs){let A=s>>9,_=s&511,U=A*3,W=_*3,at=Math.hypot(e.x[U]-e.x[W],e.x[U+1]-e.x[W+1],e.x[U+2]-e.x[W+2]);at>.36&&a.push([at,U,W])}a.sort((s,A)=>A[0]-s[0]);let f=Math.min(K,a.length);for(let s=0;s<f;s++){let[A,_,U]=a[s];P.set([e.x[_],e.x[_+1],e.x[_+2],B(.105*Math.sqrt(.4/A),.03,.1)],s*4),P.set([e.x[U],e.x[U+1],e.x[U+2],0],(K+s)*4)}let b=0;for(let s of u){if(s.a>=e.n||s.b>=e.n||s.c>=e.n)continue;let A=s.a*3,_=s.b*3,U=s.c*3;Math.hypot(e.x[A]-e.x[_],e.x[A+1]-e.x[_+1],e.x[A+2]-e.x[_+2])>1.5||R.set([0,1,2].map(W=>(e.x[A+W]*2+e.x[_+W]+e.x[U+W])/4).concat(s.r),b++*4)}L.update(N),X.update(P),G.update(R);for(let s=0;s<I[2];s++)Q(t,n,{uP:L,uC:X,uN:e.n,uM:f,uZ:((s+.5)/I[2]*2-1)*q.z,uDom:[q.x,q.y,q.z],uRes:[I[0],I[1]]},T[s]);let y=H[k],z=1-Math.exp(-o*6);for(let s=0;s<3;s++)p.tint[s]+=(y.tint[s]-p.tint[s])*z,p.sigma[s]+=(y.sigma[s]-p.sigma[s])*z;p.milk+=(y.milk-p.milk)*z,Q(t,x,{uField:{tex:E,target:t.TEXTURE_3D},uWord:i,uBub:G,uNB:b,uRes:[t.drawingBufferWidth,t.drawingBufferHeight],uDom:[q.x,q.y,q.z],uEye:h,uCam:M,uFov:S,uWide:m.h>m.w?3.3:4.5,uT:c,uTint:p.tint,uSigma:p.sigma,uMilk:p.milk,uGlit:y.glitter,uBg:[.79,.855,.755]})}),window.__room={s:e,TAU:st}});
