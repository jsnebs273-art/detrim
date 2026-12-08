/* DeTrim 0.4: WebGL2 engine and shader library */
(() => {
const DT = window.DT;

const VS_FULL = `#version 300 es
in vec2 a; out vec2 v; void main(){ v = a*.5+.5; gl_Position = vec4(a,0.,1.); }`;
const VS_LAYER = `#version 300 es
in vec4 a_pos; in vec2 a_q; out vec2 v; void main(){ v = a_q; gl_Position = a_pos; }`;

const HEAD = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D u_tex, u_tex2;
uniform vec2 u_res; uniform float u_time, u_seed, u_k;
uniform float u_p[12]; uniform vec3 u_c[3];
const float PI = 3.14159265;
vec4 T(vec2 p){ return texture(u_tex, p); }
vec4 T2(vec2 p){ return texture(u_tex2, p); }
float lum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
vec3 unp(vec4 s){ return s.a > 1e-5 ? s.rgb / s.a : vec3(0.); }
vec4 pre(vec3 c, float a){ return vec4(clamp(c,0.,1.)*a, a); }
float h11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
vec2 h22(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*vec3(.1031,.103,.0973)); p3 += dot(p3, p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+1.), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++){ s += a*vn(p); p = p*2.03+7.1; a *= .5; } return s; }
vec2 px(){ return 1./u_res; }
vec2 asp(){ return vec2(u_res.x/u_res.y, 1.); }
vec3 rgb2hsv(vec3 c){ vec4 K = vec4(0.,-1./3.,2./3.,-1.); vec4 p = mix(vec4(c.bg,K.wz), vec4(c.gb,K.xy), step(c.b,c.g)); vec4 q = mix(vec4(p.xyw,c.r), vec4(c.r,p.yzx), step(p.x,c.r)); float d = q.x-min(q.w,q.y); return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-10)), d/(q.x+1e-10), q.x); }
vec3 hsv2rgb(vec3 c){ vec3 p = abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.); return c.z*mix(vec3(1.), clamp(p-1.,0.,1.), c.y); }
vec3 hueRot(vec3 c, float deg){ float a = radians(deg), s = sin(a), k = cos(a); mat3 m = mat3(.213+.787*k-.213*s, .213-.213*k+.143*s, .213-.213*k-.787*s, .715-.715*k-.715*s, .715+.285*k+.140*s, .715-.715*k+.715*s, .072-.072*k+.928*s, .072-.072*k-.283*s, .072+.928*k+.072*s); return m*c; }
vec3 blendMode(vec3 b, vec3 s, float m){
  if (m < .5) return s;
  if (m < 1.5) return 1.-(1.-b)*(1.-s);
  if (m < 2.5) return b*s;
  if (m < 3.5) return mix(2.*b*s, 1.-2.*(1.-b)*(1.-s), step(.5,b));
  if (m < 4.5) return mix(b-(1.-2.*s)*b*(1.-b), b+(2.*s-1.)*(sqrt(b)-b), step(.5,s));
  return b+s;
}
vec2 cen(){ return vec2(u_p[10], 1.-u_p[11]); }
`;

/* Grading shared by the layer and grade shaders */
const GRADE = `
uniform float u_cc[10]; uniform float u_lk[7]; uniform float u_lkm, u_lka; uniform vec3 u_lkc;
vec3 sepiaM(vec3 c){ return vec3(dot(c,vec3(.393,.769,.189)), dot(c,vec3(.349,.686,.168)), dot(c,vec3(.272,.534,.131))); }
vec3 filt(vec3 c, float b, float k, float s, float sp, float g, float h){
  c *= b; c = (c-.5)*k+.5; c = mix(vec3(lum(c)), c, s); c = mix(c, sepiaM(c), sp); c = mix(c, vec3(lum(c)), g); if (abs(h) > .01) c = hueRot(c, h); return c;
}
vec3 grade(vec3 c){
  c = filt(c, u_cc[0], u_cc[1], u_cc[2], u_cc[6], u_cc[7], u_cc[4]);
  c += vec3(u_cc[3]*.12, u_cc[3]*.02, -u_cc[3]*.12);
  c = mix(c, c*.82+.1, u_cc[5]);
  c = mix(c, 1.-c, u_cc[8]);
  if (u_lka > 0.) {
    vec3 l = filt(c, u_lk[0], u_lk[1], u_lk[2], u_lk[3], u_lk[4], u_lk[5]);
    if (u_lk[6] > 0.) { vec3 t = u_lkc, b = clamp(l,0.,1.); vec3 r = u_lkm < .5 ? mix(b-(1.-2.*t)*b*(1.-b), b+(2.*t-1.)*(sqrt(b)-b), step(.5,t)) : u_lkm < 1.5 ? 1.-(1.-b)*(1.-t) : b*t; l = mix(l, r, u_lk[6]); }
    c = mix(c, l, u_lka);
  }
  return clamp(c, 0., 1.);
}
uniform vec4 u_mk; uniform vec4 u_mr; uniform float u_mrot;
float userMask(vec2 cu){
  if (u_mk.x < .5) return 1.;
  vec2 p = cu - u_mr.xy; float a = radians(u_mrot); p = mat2(cos(a), sin(a), -sin(a), cos(a))*p; p.x *= u_res.x/u_res.y;
  vec2 hs = u_mr.zw*.5; hs.x *= u_res.x/u_res.y; float f = max(u_mk.y, .001), m;
  if (u_mk.x < 1.5) { vec2 d = abs(p)-hs; float sd = length(max(d,0.))+min(max(d.x,d.y),0.); m = 1.-smoothstep(-f, f, sd); }
  else if (u_mk.x < 2.5) { float sd = length(p/max(hs,vec2(1e-4)))-1.; m = 1.-smoothstep(-f*3., f*3., sd); }
  else if (u_mk.x < 3.5) { m = 1.-smoothstep(-f, f, p.y); }
  else if (u_mk.x < 11.5) {
    vec2 q = p/max(hs,vec2(1e-4)); float sd; if (u_mk.x < 5.5 || u_mk.x > 8.5) q = p/max(min(hs.x, hs.y), 1e-4);
    if (u_mk.x < 4.5) { // star
      const vec2 k1 = vec2(0.809016994375, -0.587785252292), k2 = vec2(-k1.x, k1.y); vec2 s = vec2(abs(q.x), -q.y);
      s -= 2.*max(dot(k1, s), 0.)*k1; s -= 2.*max(dot(k2, s), 0.)*k2; s.x = abs(s.x); s.y -= 1.;
      vec2 ba = .45*vec2(-k1.y, k1.x) - vec2(0, 1); float h = clamp(dot(s, ba)/dot(ba, ba), 0., .45);
      sd = length(s - ba*h)*sign(s.y*ba.x - s.x*ba.y);
    } else if (u_mk.x < 5.5) { // heart
      vec2 s = vec2(abs(q.x), .62 - q.y*.95)*.82;
      if (s.y + s.x > 1.) sd = sqrt(dot(s - vec2(.25, .75), s - vec2(.25, .75))) - .3535;
      else sd = sqrt(min(dot(s - vec2(0, 1), s - vec2(0, 1)), dot(s - .5*max(s.x + s.y, 0.), s - .5*max(s.x + s.y, 0.))))*sign(s.x - s.y);
    } else if (u_mk.x < 6.5) { sd = (abs(q.x) + abs(q.y) - 1.)*.7071; } // diamond
    else if (u_mk.x < 7.5) { float r = clamp(u_mk.w, 0., 1.)*min(hs.x, hs.y); vec2 d = abs(p) - hs + r; sd = (length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r)/max(min(hs.x, hs.y), 1e-4); } // rounded rectangle
    else if (u_mk.x < 8.5) { sd = abs(q.y) - 1.; } // mirror band
    else if (u_mk.x < 9.5) { const vec3 k = vec3(-0.866025404, 0.5, 0.577350269); vec2 s = abs(q); s -= 2.*min(dot(k.xy, s), 0.)*k.xy; s -= vec2(clamp(s.x, -k.z, k.z), 1.); sd = length(s)*sign(s.y); } // hexagon
    else if (u_mk.x < 10.5) { const float k = sqrt(3.); vec2 s = vec2(abs(q.x) - 1., -q.y + 1./k); if (s.x + k*s.y > 0.) s = vec2(s.x - k*s.y, -k*s.x - s.y)/2.; s.x -= clamp(s.x, -2., 0.); sd = -length(s)*sign(s.y); } // triangle
    else { sd = length(q) - 1.; float a2 = atan(q.y, q.x); sd += .12*sin(a2*8.); } // flower
    m = 1.-smoothstep(-f*3., f*3., sd);
  }
  else { m = 1.-smoothstep(-f*4., f*4., p.y + (hs.y - .5)); } // linear fade
  return u_mk.z > .5 ? 1.-m : m;
}
`;

const LAYER_FS = HEAD + GRADE + `
uniform vec4 u_crop; uniform vec2 u_size; uniform float u_rad, u_bw, u_op, u_grade; uniform vec3 u_bc; uniform vec4 u_ov; uniform vec4 u_tm;
float sdRB(vec2 p, vec2 b, float r){ vec2 q = abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
void main(){
  vec2 uv = vec2(u_crop.x + v.x*(1.-u_crop.x-u_crop.y), u_crop.w + v.y*(1.-u_crop.z-u_crop.w));
  vec4 s = texture(u_tex, uv);
  vec3 c = unp(s); float a = s.a;
  if (u_grade > .5) c = grade(c);
  vec2 lp = (v-.5)*u_size; float r = min(u_rad, min(u_size.x,u_size.y)*.5);
  float d = sdRB(lp, u_size*.5, r);
  float edge = clamp(.5-d, 0., 1.);
  if (u_bw > 0.) { float inner = clamp(.5-(d+u_bw), 0., 1.); c = mix(u_bc, c, inner); a = mix(1., a, inner); }
  a *= edge;
  c = mix(c, u_ov.rgb, u_ov.a);
  float tm = 1.;
  float p = u_tm.y;
  if (u_tm.x > .5) {
    float t = u_tm.x;
    if (t < 1.5) { vec2 dir = vec2(cos(u_tm.z), sin(u_tm.z)); float x = dot(v-.5, dir)+.5; tm = smoothstep(x-.04, x+.04, p*1.08); }
    else if (t < 2.5) { float dd = length((v-.5)*u_size/max(u_size.x,u_size.y)); tm = 1.-smoothstep(p*.75-.02, p*.75+.02, dd); }
    else if (t < 3.5) { tm = 1.-smoothstep(p*.5-.01, p*.5+.01, abs(v.x-.5)); }
    else if (t < 4.5) { float ang = fract(atan(v.x-.5, v.y-.5)/(2.*PI)+.5); tm = 1.-smoothstep(p-.01, p+.01, ang); }
    else if (t < 5.5) { tm = 1.-step(p, fract(v.y*u_tm.z)); }
    else { float L = lum(c); tm = smoothstep(L-.1, L+.1, p*1.2-.1); }
  }
  a *= tm * u_op * userMask(vec2(gl_FragCoord.x/u_res.x, 1.-gl_FragCoord.y/u_res.y));
  o = pre(c, a);
}`;

const GRADE_FS = HEAD + GRADE + `void main(){ vec4 s = T(v); o = pre(grade(unp(s)), s.a); }`;
const COPY_FS = HEAD + `void main(){ o = T(v); }`;
const CLEAR_FS = HEAD + `uniform vec4 u_col; void main(){ o = u_col; }`;
const BLEND_FS = HEAD + `uniform float u_mode, u_op;
void main(){ vec4 b = T(v), s = T2(v)*u_op;
  if (u_mode < .5) { o = s + b*(1.-s.a); return; }
  vec3 cb = unp(b), cs = unp(s), r;
  float m = u_mode;
  if (m < 1.5) r = cb+cs; else if (m < 2.5) r = 1.-(1.-cb)*(1.-cs); else if (m < 3.5) r = cb*cs;
  else if (m < 4.5) r = mix(2.*cb*cs, 1.-2.*(1.-cb)*(1.-cs), step(.5,cb));
  else if (m < 5.5) r = mix(cb-(1.-2.*cs)*cb*(1.-cb), cb+(2.*cs-1.)*(sqrt(cb)-cb), step(.5,cs));
  else if (m < 6.5) r = abs(cb-cs); else if (m < 7.5) r = min(cb,cs); else if (m < 8.5) r = max(cb,cs);
  else if (m < 9.5) r = mix(2.*cb*cs, 1.-2.*(1.-cb)*(1.-cs), step(.5,cs)); else if (m < 10.5) r = cb+cs-2.*cb*cs;
  else if (m < 11.5) r = min(vec3(1.), cb/max(1.-cs, 1e-3)); else r = 1.-min(vec3(1.), (1.-cb)/max(cs,1e-3));
  r = clamp(r,0.,1.);
  vec3 co = cs*s.a*(1.-b.a) + cb*b.a*(1.-s.a) + s.a*b.a*r;
  o = vec4(co, s.a + b.a*(1.-s.a));
}`;
const MIX_FS = HEAD + GRADE + `uniform float u_t; void main(){ float m = u_t*userMask(vec2(v.x, 1.-v.y)); o = mix(T(v), T2(v), m); }`;
const XFORM_FS = HEAD + `uniform mat2 u_m; uniform vec2 u_cxy, u_d; uniform float u_edge;
void main(){ vec2 q = vec2(gl_FragCoord.x, u_res.y-gl_FragCoord.y); vec2 s = u_cxy + u_m*(q-u_cxy-u_d); vec2 uv = vec2(s.x/u_res.x, 1.-s.y/u_res.y);
  if (u_edge > .5) { vec2 m = mod(uv, 2.); uv = mix(m, 2.-m, step(1., m)); o = T(uv); }
  else { o = (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) ? vec4(0.) : T(uv); } }`;
/* helpers for multipass */
const BLUR1_FS = HEAD + `uniform vec2 u_dir; uniform float u_rad;
void main(){ if (u_rad < .5) { o = T(v); return; } vec4 s = vec4(0.); float w = 0.; float st = max(u_rad/12., 1.);
  for (int i = -12; i <= 12; i++){ float x = float(i); float g = exp(-x*x/(2.*36.)); s += T(v + u_dir*px()*x*st)*g; w += g; } o = s/w; }`;
const BRIGHT_FS = HEAD + `uniform float u_thr; uniform vec3 u_tint; void main(){ vec4 s = T(v); vec3 c = unp(s); float l = lum(c); o = vec4(c*u_tint*smoothstep(u_thr, u_thr+.15, l)*s.a, s.a*smoothstep(u_thr, u_thr+.15, l)); }`;
const ADD_FS = HEAD + `uniform float u_amt; void main(){ vec4 b = T(v), g = T2(v); vec3 x = b.rgb + g.rgb*u_amt; vec3 sh = mix(x, .75 + .25*(1. - exp(-(x - .75)*4.)), step(.75, x)); o = vec4(max(b.rgb, sh), clamp(b.a + g.a*u_amt*.5, 0., 1.)); o.rgb = min(o.rgb, vec3(o.a)); }`;
const SCREEN_FS = HEAD + `uniform float u_amt; void main(){ vec4 b = T(v), g = T2(v)*u_amt; o = vec4(1.-(1.-b.rgb)*(1.-g.rgb), max(b.a, g.a)); o.rgb = min(o.rgb, vec3(o.a)); }`;
const RADIAL_FS = HEAD + `uniform vec2 u_cen; uniform float u_amt;
void main(){ vec2 d = v-u_cen; vec4 s = vec4(0.); float w = 0.; for (int i = 0; i < 32; i++){ float t = float(i)/31.; float g = 1.-t*.6; s += T(u_cen + d*(1.-u_amt*t))*g; w += g; } o = s/w; }`;
const DIRB_FS = HEAD + `uniform vec2 u_dv; void main(){ vec4 s = vec4(0.); for (int i = 0; i < 24; i++){ float t = float(i)/23.-.5; s += T(v + u_dv*px()*t); } o = s/24.; }`;
const DIFF_FS = HEAD + `uniform float u_amt, u_mode; void main(){ vec4 s = T(v), b = T2(v); vec3 c = unp(s), bl = unp(b); vec3 d = c-bl;
  if (u_mode < .5) c += d*u_amt; else { c += d*u_amt*1.6; c = mix(vec3(lum(c)), c, 1.+u_amt*.35); }
  o = pre(c, s.a); }`;
const MIXMASK_FS = HEAD + `uniform vec4 u_m; void main(){ vec4 a = T(v), b = T2(v); float m;
  if (u_m.x < .5) { float d = abs(v.y-(1.-u_m.y)); m = smoothstep(u_m.z*.5, u_m.z*.5+.25, d); }
  else { float d = length((v-vec2(u_m.y, 1.-u_m.z))*asp()); m = smoothstep(u_m.w, u_m.w+.3, d); }
  o = mix(a, b, m); }`;
/* track matte: show this layer only where the layer above is (alpha) or bright (luma) */
const MATTE_FS = HEAD + `uniform float u_mode; void main(){ vec4 a = T(v), m = T2(v); float k = u_mode < 2.5 ? m.a : lum(unp(m))*m.a; if (u_mode > 1.5 && u_mode < 2.5 || u_mode > 3.5) k = 1.-k; o = a*k; }`;
/* transitions between two clips: u_tex = outgoing clip, u_tex2 = incoming clip, u_t = 0..1 */
const XT_FS = HEAD + `uniform float u_t, u_mode; uniform vec2 u_dir;
vec4 SA(vec2 p){ return (p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1.) ? vec4(0.) : texture(u_tex, p); }
vec4 SB(vec2 p){ return (p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1.) ? vec4(0.) : texture(u_tex2, p); }
vec4 over(vec4 top, vec4 bot){ return top + bot*(1.-top.a); }
float ez(float x){ x = clamp(x, 0., 1.); return x*x*(3.-2.*x); }
float ez2(float x){ x = clamp(x, 0., 1.); return x < .5 ? 4.*x*x*x : 1.-pow(-2.*x+2., 3.)/2.; }
vec2 zoomAt(vec2 p, float s){ return (p-.5)/s+.5; }
vec2 rot(vec2 p, float a){ vec2 q = (p-.5)*asp(); float c = cos(a), s = sin(a); q = vec2(c*q.x-s*q.y, s*q.x+c*q.y); return q/asp()+.5; }
vec4 radialA(vec2 p, float s, float amt){ vec4 c = vec4(0.); for (int i = 0; i < 12; i++){ float k = 1.+amt*float(i)/11.; c += SA(zoomAt(p, s*k)); } return c/12.; }
vec4 radialB(vec2 p, float s, float amt){ vec4 c = vec4(0.); for (int i = 0; i < 12; i++){ float k = 1.+amt*float(i)/11.; c += SB(zoomAt(p, s*k)); } return c/12.; }
vec2 alongScale(vec2 p, vec2 d, float sh, float sc){ vec2 q = p-.5; float al = dot(q, d); vec2 pe = q-d*al; return .5+pe+d*((al-sh)/sc); }
void main(){
  float t = clamp(u_t, 0., 1.), m = u_mode, mid = sin(PI*t); vec2 d = u_dir; vec4 a = SA(v), b = SB(v);
  if (m < .5) { o = mix(a, b, t); return; }
  if (m < 1.5) { vec4 k = vec4(0.,0.,0.,1.); o = t < .5 ? mix(a, k, ez(t*2.)) : mix(k, b, ez(t*2.-1.)); return; }
  if (m < 2.5) { vec4 k = vec4(1.); o = t < .5 ? mix(a, k, ez(t*2.)) : mix(k, b, ez(t*2.-1.)); return; }
  if (m < 3.5) { vec4 x = mix(a, b, smoothstep(.42, .58, t)); float f = exp(-pow((t-.5)*7., 2.)); o = vec4(mix(x.rgb, vec3(x.a), f*.92), x.a); return; }
  if (m < 4.5) { float p = ez2(t); o = over(SA(v-d*p), SB(v-d*p+d)); return; }
  if (m < 5.5) { float p = ez2(t); o = over(SB(v-d*p+d), a); return; }
  if (m < 6.5) { float p = smoothstep(.18, .82, t), amt = pow(mid, 4.)*.3; vec4 c = vec4(0.); for (int i = 0; i < 16; i++){ vec2 off = d*amt*(float(i)/15.-.5); c += over(SA(v-d*p+off), SB(v-d*p+d+off)); } o = c/16.; return; }
  if (m < 7.5) { if (t < .5) { float x = ez(t*2.); o = radialA(v, 1.+x*x*2.5, x*.35); } else { float x = 1.-ez(t*2.-1.); o = radialB(v, 1.+x*x*2.5, x*.35); } return; }
  if (m < 8.5) { float x = ez(t); vec4 ca = radialA(v, max(.05, 1.-x*.7), mid*.25), cb = radialB(v, 1.+(1.-x)*1.6, mid*.25); o = mix(ca, cb, smoothstep(.35, .65, t)); return; }
  if (m < 9.5) { float ang = (t < .5 ? ez(t*2.) : ez(t*2.-1.)-1.)*PI*.9, sc = 1.+mid*.8; vec4 c = vec4(0.); for (int i = 0; i < 10; i++){ float aa = ang-mid*.5*float(i)/9.; vec2 p = zoomAt(rot(v, aa), sc); c += t < .5 ? SA(p) : SB(p); } o = c/10.; return; }
  if (m < 10.5) { float x = dot(v-.5, d)+.5, e = ez(t)*1.12-.06; o = mix(a, b, 1.-smoothstep(e-.04, e+.04, x)); return; }
  if (m < 11.5) { float r = length((v-.5)*asp()), R = ez(t)*length(asp()*.5)*1.05; o = mix(a, b, 1.-smoothstep(R-.02, R+.02, r)); return; }
  if (m < 12.5) { vec2 q = (v-.5)*asp(); float ang = fract(atan(q.x, q.y)/(2.*PI)+1.); o = mix(a, b, 1.-smoothstep(t-.01, t+.01, ang)*step(t, .999)); return; }
  if (m < 13.5) { float n = mix(vn(v*u_res/6.), fbm(v*7.), .5); o = mix(a, b, smoothstep(n-.06, n+.06, t*1.15-.07)); return; }
  if (m < 14.5) { float l = lum(unp(a)); o = mix(a, b, smoothstep(l-.12, l+.12, t*1.3-.15)); return; }
  if (m < 15.5) { float g = mid*mid, fr = floor(u_time*24.), by = floor(v.y*18.+h11(fr)*3.); float sh = (h21(vec2(by, fr))-.5)*g*.22*step(.62, h21(vec2(by+3., fr))); vec2 p = v+vec2(sh, 0.); float off = g*.025;
    vec4 r = t < .5 ? SA(p+vec2(off,0.)) : SB(p+vec2(off,0.)), gg = t < .5 ? SA(p) : SB(p), bb = t < .5 ? SA(p-vec2(off,0.)) : SB(p-vec2(off,0.)); o = vec4(r.r, gg.g, bb.b, max(gg.a, max(r.a, bb.a))); return; }
  if (m < 16.5) { float sz = 1.+mid*mid*70.*u_k; vec2 p = (floor(v*u_res/sz)+.5)*sz/u_res; o = mix(SA(p), SB(p), smoothstep(.42, .58, t)); return; }
  if (m < 17.5) { float r = mid*.025; vec4 ca = vec4(0.), cb = vec4(0.); for (int i = 0; i < 16; i++){ float an = float(i)*2.39996, rr = r*sqrt((float(i)+.5)/16.); vec2 off = vec2(cos(an), sin(an))*rr/asp(); ca += SA(v+off); cb += SB(v+off); } o = mix(ca, cb, ez(t))/16.; return; }
  if (m < 18.5) { vec2 q = (v-.5)*asp(); float dist = length(q); vec2 off = (dist > 0. ? q/dist : vec2(0.))*sin(dist*45.-t*28.)*mid*.03/asp(); o = mix(SA(v+off), SB(v+off), smoothstep(.3, .7, t)); return; }
  if (m < 19.5) { vec4 x = mix(a, b, smoothstep(.35, .65, t)); float burn = smoothstep(.45, 1., fbm(v*2.6+vec2(t*1.7, -t))*pow(mid, 1.5)*1.7); vec3 col = mix(vec3(1.,.42,.1), vec3(1.,.85,.6), burn); o = vec4(min(vec3(max(x.a, burn)), x.rgb*(1.-burn*.35)+col*burn*.85), max(x.a, burn)); return; }
  if (m < 20.5) { vec2 g = v*vec2(14., 14./asp().x), c = floor(g), f = fract(g)-.5; float dl = h21(c)*.55, k = ez((t-dl)/.45)*.5; o = mix(a, b, step(abs(f.x), k)*step(abs(f.y), k)*step(.001, k)); if (t > .999) o = b; return; }
  if (m < 21.5) { vec2 off = (vec2(fbm(v*3.+t*1.3), fbm(v*3.+7.1-t*1.3))-.5)*mid*.22; o = mix(SA(v+off), SB(v-off), smoothstep(.3, .7, t)); return; }
  if (m < 22.5) { float sx = cos(t*PI), w = abs(sx); if (w < .002) { o = vec4(0.); return; } float u = (v.x-.5)/w+.5, side = t < .5 ? 1. : -1., h = 1.+(1.-w)*.18*(u-.5)*side*2.; vec2 p = vec2(u, (v.y-.5)/h+.5); o = (t < .5 ? SA(p) : SB(p))*(1.-(1.-w)*.35); return; }
  if (m < 23.5) { float p = ez2(t); vec4 ca = SA(alongScale(v, d, p*.9, 1.+p*5.)), cb = SB(alongScale(v, d, (p-1.)*.9, 1.+(1.-p)*5.)); o = over(cb, ca); return; }
  if (m < 24.5) { float an = ez(t)*PI*.5, x0 = 1.-ez(t); if (v.x < x0) { float u = v.x/max(x0, 1e-4), h = 1.-(1.-u)*sin(an)*.32; o = SA(vec2(u, (v.y-.5)/h+.5))*(1.-sin(an)*.45); } else { float u = (v.x-x0)/max(1.-x0, 1e-4), h = 1.-u*cos(an)*.32; o = SB(vec2(u, (v.y-.5)/h+.5))*(1.-cos(an)*.45); } return; }
  if (m < 25.5) { vec4 x = mix(a, b, smoothstep(.3, .7, t)); float g = exp(-pow((v.x+v.y*.4-(t*2.1-.5))*2.6, 2.))*mid; vec3 col = vec3(1.,.62,.32)*g*1.4+vec3(1.,.3,.5)*fbm(v*2.+t)*g*.5; o = vec4(min(vec3(max(x.a, g)), x.rgb+col), max(x.a, min(1., g))); return; }
  if (m < 26.5) { float p = ez2(t)*.5; vec4 ca = v.x < .5-p ? SA(v+vec2(p, 0.)) : v.x > .5+p ? SA(v-vec2(p, 0.)) : vec4(0.); vec4 cb = SB(zoomAt(v, .72+.28*ez(t)))*(.55+.45*ez(t)); o = over(ca, cb); return; }
  if (m < 27.5) { vec2 q = (v-.5)*asp(); float r = length(q), ang = mid*mid*7.*max(0., 1.-r/.9); float c = cos(ang), s2 = sin(ang); q = vec2(c*q.x-s2*q.y, s2*q.x+c*q.y); vec2 p = q/asp()+.5; o = mix(SA(p), SB(p), smoothstep(.4, .6, t)); return; }
  if (m < 28.5) { float f = fract(v.y*10.); o = mix(a, b, 1.-smoothstep(ez(t)-.03, ez(t)+.03, f)); if (t > .999) o = b; return; }
  if (m < 29.5) { float r = length((v-.5)*asp())+(fbm(v*5.)-.5)*.38, R = ez(t)*1.35-.1; o = mix(a, b, 1.-smoothstep(R-.015, R+.015, r)); return; }
  if (m < 30.5) { float h = t < .5 ? ez(t*2.)*.5 : (1.-ez(t*2.-1.))*.5; vec4 c = t < .5 ? a : b; o = (v.y < h || v.y > 1.-h) ? vec4(0.,0.,0.,1.) : c; return; }
  if (m < 31.5) { vec2 off = vec2(mid*.045, 0.); float k = smoothstep(.4, .6, t); vec4 r = mix(SA(v+off), SB(v+off), k), gg = mix(a, b, k), bb = mix(SA(v-off), SB(v-off), k); o = vec4(r.r, gg.g, bb.b, max(gg.a, max(r.a, bb.a))); return; }
  if (m < 32.5) { vec4 x = mix(a, b, smoothstep(.35, .65, t)); vec2 c = vec2(t*1.4-.2, .62); vec2 q = (v-c)*asp(); float st = exp(-abs(q.y)*60.)*exp(-abs(q.x)*1.5), gl = exp(-length(q)*9.); vec3 col = (vec3(.6,.8,1.)*st*1.6+vec3(1.,.9,.75)*gl*1.4)*mid; o = vec4(min(vec3(max(x.a, gl*mid)), x.rgb+col), max(x.a, min(1., gl*mid))); return; }
  if (m < 33.5) { float x = t < .5 ? ez(t*2.) : 1.-ez(t*2.-1.), s = 1.+x*x*2.2, sp = x*.06; vec4 r = t < .5 ? SA(zoomAt(v, s*(1.+sp))) : SB(zoomAt(v, s*(1.+sp))), gg = t < .5 ? SA(zoomAt(v, s)) : SB(zoomAt(v, s)), bb = t < .5 ? SA(zoomAt(v, s*(1.-sp))) : SB(zoomAt(v, s*(1.-sp))); o = vec4(r.r, gg.g, bb.b, gg.a); return; }
  { float e = exp(-abs(t-.5)*9.), fr = floor(u_time*40.); vec2 off = (h22(vec2(fr, 1.7))-.5)*.07*e; float s = 1.+.16*exp(-abs(t-.5)*11.); vec2 p = zoomAt(v+off, s); o = t < .5 ? SA(p) : SB(p); }
}`;
const SHADOW_FS = HEAD + `uniform vec2 u_off; uniform float u_soft, u_amt; uniform vec3 u_col; uniform float u_long;
void main(){ vec4 s = T(v); float a = 0.;
  if (u_long > .5) { for (int i = 1; i <= 48; i++){ a = max(a, T(v - u_off*px()*float(i)/48.).a); } }
  else { float w = 0.; for (int i = 0; i < 24; i++){ float an = float(i)*2.39996; float r = sqrt(float(i)/23.)*u_soft; vec2 q = vec2(cos(an), sin(an))*r; a += T(v - (u_off+q)*px()).a; w += 1.; } a /= w; }
  vec4 sh = vec4(u_col, 1.)*a*u_amt; o = s + sh*(1.-s.a); }`;
const ECHO_FS = HEAD + `uniform float u_dec, u_mode; void main(){ vec4 c = T(v), p = T2(v); o = u_mode < .5 ? mix(c, p, u_dec*.9) : max(c, p*u_dec); }`;
const NEDGE_FS = HEAD + `void main(){ vec2 e = px(); float gx = lum(unp(T(v+vec2(e.x,0))))-lum(unp(T(v-vec2(e.x,0)))), gy = lum(unp(T(v+vec2(0,e.y))))-lum(unp(T(v-vec2(0,e.y)))); float g = clamp(length(vec2(gx,gy))*3., 0., 1.); o = vec4(vec3(g), g); }`;
const OVER_FS = HEAD + `void main(){ vec4 b = T(v), s = T2(v); o = s + b*(1.-s.a); }`;

/* Single-pass effect shaders. p_<key> and c_<key> come from the effect params. */
const FILMPOST = `#define p_amount u_p[0]
#define p_grain u_p[1]
#define p_vignette u_p[2]
#define p_weave u_p[3]
#define p_warm u_p[4]
#define p_curve u_p[5]
void main(){ float f = floor(u_time*24.); vec2 uv = v + (vec2(h11(f), h11(f+3.7))-.5)*p_weave*px()*vec2(4., 3.); vec4 s = T(uv); vec3 c = unp(s);
  vec3 r = c; float k = 1.+p_curve*1.6; r = 1./(1.+exp(-k*4.*(r-.5))); r = (r - 1./(1.+exp(k*2.)))/(1./(1.+exp(-k*2.)) - 1./(1.+exp(k*2.)));
  r = mix(vec3(lum(r)), r, .92); r *= vec3(1.+p_warm*.07, 1., 1.-p_warm*.09); r = r*.94+.03;
  r += (h21(v*u_res+f*7.3)-.5)*p_grain*.16*(1.-abs(lum(r)-.5));
  vec2 d = (v-.5)*asp()/asp().x; r *= clamp(1.-dot(d, d)*p_vignette*1.8, 0., 1.);
  o = pre(mix(unp(T(v)), clamp(r, 0., 1.), p_amount), s.a); }`;
const SH = {
gblur:null, filmlook:null, anamorphic:null, starglow:null, promist:null, glow:null, deepglow:null, neon:null, clarity:null, hdr:null, unsharp:null, halation:null, rays:null, glare:null, shadow:null, longshadow:null, tiltshift:null, focus:null, zoomblur:null, dirblur:null,
splitscreen:`void main(){ float n = p_n; vec2 g = n < 2.5 ? vec2(1.,2.) : n < 3.5 ? vec2(1.,3.) : n < 4.5 ? vec2(2.,2.) : n < 6.5 ? vec2(2.,3.) : vec2(3.,3.);
  vec2 q = v*g, id = floor(q), f = fract(q), gp = p_gap*px()*g; if (f.x < gp.x*.5 || f.x > 1.-gp.x*.5 || f.y < gp.y*.5 || f.y > 1.-gp.y*.5) { o = vec4(0.); return; }
  f = (f-.5)/max(p_zoom, .05)+.5; if (p_mirror > .5 && mod(id.x+id.y, 2.) > .5) f.x = 1.-f.x;
  float ca = (u_res.x/g.x)/(u_res.y/g.y), fa = u_res.x/u_res.y; vec2 uv = f; if (ca > fa) uv.y = (f.y-.5)*fa/ca+.5; else uv.x = (f.x-.5)*ca/fa+.5; o = T(uv); }`,
popart:`vec3 pal(float k, float l){ vec3 a, b; if (k < .5) { a = vec3(1.,.2,.55); b = vec3(1.,.9,.1); } else if (k < 1.5) { a = vec3(.1,.3,1.); b = vec3(1.,.5,.1); } else if (k < 2.5) { a = vec3(.1,.8,.4); b = vec3(1.,.3,.8); } else { a = vec3(.6,.2,1.); b = vec3(.2,1.,.9); } return mix(a, b, l); }
void main(){ vec2 g = p_n > 2. ? vec2(2.) : vec2(1.), id = floor(v*g), f = fract(v*g); vec4 s = T(p_n > 2. ? f : v); float l = floor(lum(unp(s))*p_levels+.5)/p_levels; vec3 r = pal(id.x + (1.-id.y)*2., l)*step(.01, l);
  vec4 s0 = T(v); o = pre(mix(unp(s0), r, p_amount), max(s0.a, s.a*p_amount)); }`,
watercolor:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 e = px()*p_bleed; vec3 acc = vec3(0.); float ws = 0.;
  for (int i = 0; i < 12; i++){ float a = float(i)*.5236; vec3 sc = unp(T(v + vec2(cos(a), sin(a))*e*(.6+.4*vn(v*40.+float(i))))); float w = 1./(1.+length(sc-c)*8.); acc += sc*w; ws += w; }
  vec3 r = acc/ws; r = floor(r*7.)/7.*.3 + r*.7; vec2 g2 = px()*2.; float ed = length(vec2(lum(unp(T(v+vec2(g2.x,0.))))-lum(unp(T(v-vec2(g2.x,0.)))), lum(unp(T(v+vec2(0.,g2.y))))-lum(unp(T(v-vec2(0.,g2.y))))));
  r = r*(.9+.1*fbm(v*asp()*60.)) - ed*.6; r = mix(r, vec3(1.), .08); o = pre(mix(c, clamp(r, 0., 1.), p_amount), s.a); }`,
griddler:`void main(){ vec2 q = v*asp()*p_size, id = floor(q), f = fract(q); float t = floor(u_time*p_speed*4.); vec2 off = (h22(id+t)-.5)*p_amount*.8; float rot = (h21(id+t*1.3)-.5)*p_amount*1.2;
  f -= .5; f = mat2(cos(rot), sin(rot), -sin(rot), cos(rot))*f; f += .5 + off; o = T((id+f)/p_size/asp()); }`,
linearwipe:`void main(){ vec4 s = T(v); float a = radians(p_angle); vec2 d = vec2(cos(a), sin(a)); float x = dot((v-.5)*asp(), d), L = .5*(abs(d.x)*asp().x + abs(d.y)); float pos = mix(-L-p_feather, L+p_feather, p_done); o = s*smoothstep(pos-p_feather, pos+p_feather+1e-4, x); }`,
radialwipe:`void main(){ vec4 s = T(v); vec2 d = (v-cen())*asp(); float a = fract((atan(d.x, d.y) - radians(p_angle))/6.28318); o = s*smoothstep(p_done-p_feather*.5, p_done+p_feather*.5+1e-4, a); }`,
venetian:`void main(){ vec4 s = T(v); float a = radians(p_angle); float f = fract(dot(v*asp(), vec2(cos(a), sin(a)))*p_count); o = s*smoothstep(p_done-p_feather, p_done+1e-4, f); }`,
thermal:`vec3 heat(float x){ return x < .25 ? mix(vec3(0.,0.,.2), vec3(.3,0.,.7), x/.25) : x < .5 ? mix(vec3(.3,0.,.7), vec3(.9,0.,.2), (x-.25)/.25) : x < .75 ? mix(vec3(.9,0.,.2), vec3(1.,.7,0.), (x-.5)/.25) : mix(vec3(1.,.7,0.), vec3(1.,1.,.85), (x-.75)/.25); }
void main(){ vec4 s = T(v); vec3 c = unp(s); o = pre(mix(c, heat(clamp((lum(c)-.5)*p_contrast+.5, 0., 1.)), p_amount), s.a); }`,
nightvision:`void main(){ vec4 s = T(v); vec3 c = unp(s); float l = pow(lum(c), .7)*1.4 + (h21(v*u_res+floor(u_time*24.)*7.)-.5)*p_grain*.35; vec2 d = (v-.5)*asp()/asp().x;
  vec3 r = vec3(.15,1.,.25)*l*(.92+.08*sin(v.y*u_res.y*1.5))*clamp(1.-dot(d, d)*2.2, 0., 1.); o = pre(mix(c, r, p_amount), s.a); }`,
xray:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 e = px(); float ed = length(vec2(lum(unp(T(v+vec2(e.x,0.))))-lum(unp(T(v-vec2(e.x,0.)))), lum(unp(T(v+vec2(0.,e.y))))-lum(unp(T(v-vec2(0.,e.y))))))*3.;
  o = pre(mix(c, vec3(.55,.8,1.)*pow(1.-lum(c), 1.4) + vec3(.7,.9,1.)*ed, p_amount), s.a); }`,
infrared:`void main(){ vec4 s = T(v); vec3 c = unp(s); float fol = clamp((c.g - max(c.r, c.b))*3., 0., 1.), l = lum(c); vec3 r = mix(vec3(l*1.05, l*.95, l*1.02), vec3(1.,.45,.65)*(.5+l), fol); r.b = mix(r.b, .2+c.b*.6, .5); o = pre(mix(c, r, p_amount), s.a); }`,
dehaze:`void main(){ vec4 s = T(v); vec3 c = unp(s); float dk = min(min(c.r, c.g), c.b)*p_amount*.6; vec3 r = (c - dk)/(1.-dk+1e-3); r = mix(vec3(lum(r)), r, 1.+p_amount*.25); o = pre(clamp((r-.5)*(1.+p_amount*.15)+.5, 0., 1.), s.a); }`,
rainbow:`void main(){ vec4 s = T(v); vec3 c = unp(s); float a = radians(p_angle); float x = dot((v-.5)*asp(), vec2(cos(a), sin(a))); vec3 rb = hsv2rgb(vec3(fract(x*p_width + u_time*p_speed*.2), .9, 1.)); o = pre(1.-(1.-c)*(1.-rb*p_amount*.6), s.a); }`,
disco:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 acc = vec3(0.);
  for (int i = 0; i < 10; i++){ if (float(i) >= p_count) break; float fi = float(i); vec2 p = vec2(.5+.45*sin(u_time*p_speed*(.6+.3*h11(fi))+fi*2.1), .5+.45*cos(u_time*p_speed*(.5+.4*h11(fi+3.))+fi*1.3)); acc += hsv2rgb(vec3(fract(fi*.17+u_time*.05), .8, 1.))*smoothstep(.22, 0., length((v-p)*asp())); }
  o = pre(c*(1.-p_amount*.55) + c*acc*p_amount*1.6 + acc*p_amount*.15, s.a); }`,
negflash:`void main(){ vec4 s = T(v); vec3 c = unp(s); float k = exp(-fract(u_time*p_freq)*9.)*p_amount; o = pre(mix(c, 1.-c, k), s.a); }`,
colorstrobe:`void main(){ vec4 s = T(v); vec3 c = unp(s); float f = floor(u_time*p_freq), k = exp(-fract(u_time*p_freq)*6.)*p_amount; o = pre(mix(c, c*.4 + hsv2rgb(vec3(h11(f*3.7), .9, 1.))*.8, k), s.a); }`,
lensdirt:`void main(){ vec4 s = T(v); vec3 c = unp(s); float b = 0.; for (int i = 0; i < 8; i++){ float a = float(i)*.785; b += max(lum(unp(T(v+vec2(cos(a), sin(a))*.12)))-p_thr, 0.); } b /= 8.;
  vec2 q = v*asp()*6.; float dirt = smoothstep(.55, .8, fbm(q)) + smoothstep(.82, .86, vn(q*7.))*.8 + smoothstep(.9, .95, vn(q*23.+3.))*.6; o = pre(c + vec3(1.,.95,.85)*dirt*b*p_amount*4., s.a); }`,
blink:`void main(){ vec4 s = T(v); float ph = fract(u_time*p_speed); float k = (ph < .2 ? sin(ph/.2*PI) : 0.)*p_amount; vec2 q = v-.5; float lid = .5 - k*.52 + .08*(1.-pow(q.x*2., 2.)); o = mix(s, vec4(0.,0.,0.,1.), smoothstep(lid-.01, lid+.01, abs(q.y))); }`,
hologram:`void main(){ float t = u_time*p_speed; vec2 uv = v; uv.x += (h11(floor(v.y*80.)+floor(t*12.))-.5)*.006*step(.93, h11(floor(t*6.))); vec4 s = T(uv); vec3 c = unp(s); float l = lum(c);
  vec3 hol = vec3(.2,.9,1.)*l*1.2 + vec3(1.,.2,.6)*unp(T(uv+vec2(.004,0.))).r*.25; float band = smoothstep(0., .02, abs(fract(v.y*1.5 - t*.4)-.5)-.45); hol *= (.75+.25*sin(v.y*u_res.y*.8 - t*8.))*(1.+.5*(1.-band));
  vec2 e = px(); hol += vec3(.5,1.,1.)*length(vec2(lum(unp(T(uv+vec2(e.x,0.))))-lum(unp(T(uv-vec2(e.x,0.)))), lum(unp(T(uv+vec2(0.,e.y))))-lum(unp(T(uv-vec2(0.,e.y))))))*4.;
  o = pre(mix(c, hol*(.9+.1*sin(t*40.)), p_amount), s.a*mix(1., .85, p_amount)); }`,
matrix:`float glyph(vec2 f, float seed){ vec2 g = floor(f*vec2(3.,5.)); return step(.5, h21(g+seed))*step(.08, f.x)*step(f.x, .92)*step(.05, f.y)*step(f.y, .95); }
void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 cell = vec2(p_size*.65, p_size)/u_res, q = v/cell, id = floor(q), f = fract(q); float col = id.x, sp = (.5+h11(col))*p_speed;
  float dist = fract(fract(u_time*sp*.25 + h11(col*1.7)) - (1.-v.y)); float trail = smoothstep(.45, 0., dist)*step(.5, h11(col*3.1)+.25); float g = glyph(f, floor(u_time*8.*h11(id.y+col))+id.y*7.+col);
  float lit = g*trail*p_amount; o = pre(c*(1.-p_amount*.5) + c_color*lit + vec3(.8,1.,.85)*g*smoothstep(.03, 0., dist)*p_amount, max(s.a, clamp(lit, 0., 1.))); }`,
fog:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 q = v*asp()*p_scale; float t = u_time*p_speed*.1; float n = fbm(q+vec2(t,0.))*.6 + fbm(q*2.1-vec2(t*1.6, t*.3))*.4; float d = smoothstep(.3, .8, n)*(.4+.6*(1.-v.y))*p_amount; o = pre(mix(c, c_color, d), max(s.a, d)); }`,
fire:`void main(){ vec4 s = T(v); vec3 c = unp(s); float n = fbm(vec2(v.x*asp().x*4., v.y*3.) - vec2(0., u_time*p_speed*1.8)); float f = pow(clamp(n*1.3 - v.y/max(p_height, .02)*1.1 + .15, 0., 1.), 1.5);
  vec3 col = mix(mix(vec3(.8,.1,0.), vec3(1.,.75,.2), f), vec3(1.,1.,.8), smoothstep(.7, 1., f)); float a = smoothstep(.05, .4, f)*p_amount; o = pre(c*(1.-a) + col*a*1.2, max(s.a, a)); }`,
smoke:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 q = v*asp()*3.; float t = u_time*p_speed*.15; vec2 w = vec2(fbm(q+vec2(0.,-t)), fbm(q+vec2(5.2, 1.3-t))); float d = smoothstep(.45, .85, fbm(q*1.5 + w*1.5 - vec2(0., t*2.)))*p_amount*(.3+.7*(1.-v.y)); o = pre(mix(c, c_color, d), max(s.a, d)); }`,
hearts:`float heart(vec2 p){ p *= 1.35; p.y += .15; float a = dot(p, p)-1.; return a*a*a - p.x*p.x*p.y*p.y*p.y; }
void main(){ vec4 s = T(v); vec3 c = unp(s); float acc = 0.;
  for (int i = 0; i < 18; i++){ float fi = float(i); vec2 p = vec2(h11(fi*1.3) + sin(u_time*1.2+fi)*.03, fract(h11(fi*2.7) + u_time*p_speed*(.06+.05*h11(fi)))); float r = p_size/u_res.y*(.6+.8*h11(fi*4.1)); acc = max(acc, smoothstep(.02, -.05, heart((v-p)*asp()/r))*step(h11(fi*7.7), p_amount)); }
  o = pre(mix(c, c_color, acc*.95), max(s.a, acc)); }`,
confetti:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 acc = vec3(0.); float al = 0.;
  for (int i = 0; i < 40; i++){ float fi = float(i); vec2 p = vec2(fract(h11(fi*1.9)+sin(u_time*.7+fi)*.03), 1.-fract(h11(fi*3.3)+u_time*(.15+.2*h11(fi))*p_speed)); float ang = u_time*(2.+3.*h11(fi*5.))+fi;
    vec2 d = mat2(cos(ang), sin(ang), -sin(ang), cos(ang))*((v-p)*asp()*u_res.y/p_size); float m = step(abs(d.x), .5*abs(sin(u_time*4.+fi))+.05)*step(abs(d.y), 1.)*step(h11(fi*8.1), p_amount); acc = mix(acc, hsv2rgb(vec3(h11(fi*6.6), .8, 1.)), m); al = max(al, m); }
  o = pre(mix(c, acc, al), max(s.a, al)); }`,
prismblur:`void main(){ vec2 d = v-.5; vec3 acc = vec3(0.), ws = vec3(0.); float al = 0.; for (int i = 0; i < 12; i++){ float k = float(i)/11.; vec4 sm = T(v + d*(k-.5)*p_amount*px().y*2.); vec3 w = hsv2rgb(vec3(k*.8, 1., 1.)); acc += unp(sm)*w; ws += w; al += sm.a; } o = pre(acc/ws, al/12.); }`,
dollyzoom:`void main(){ vec2 d = (v-.5)*asp(); o = T(d*(1. - p_amount*(dot(d, d)*1.6 - .25))/asp()+.5); }`,
blurzoom:`void main(){ vec2 c = cen(); float z = 1. + p_zoom*p_amount; vec2 q = c + (v-c)/z; vec4 acc = vec4(0.); for (int i = 0; i < 16; i++){ float t = float(i)/15.; acc += T(c + (q-c)*(1. - t*.22*p_amount)); } o = acc/16.; }`,
motiontile:`void main(){ vec2 q = (v - .5)/max(p_scale, .05) + .5; vec2 m = p_mode < .5 ? 1. - abs(1. - mod(q, 2.)) : fract(q); o = T(m); }`,
speedlines:`void main(){ vec4 s = T(v); vec2 c = cen(); vec2 d = (v-c)*asp(); float a = atan(d.y, d.x)/(2.*PI) + .5, r = length(d); float id = floor(a*p_count); float rnd = h11(id*7.13 + floor(u_time*p_speed*3.)); float w = smoothstep(.5, .48, abs(fract(a*p_count) - .5) - (1. - rnd)*.45); float m = w*step(.55, rnd)*smoothstep(p_inner, p_inner + .25, r + rnd*.15)*p_amount; o = vec4(mix(s.rgb, u_c[0]*max(s.a, m), m), max(s.a, m)); }`,
manga:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 e = px(); float l = lum(c); float gx = lum(unp(T(v+vec2(e.x,0.)))) - lum(unp(T(v-vec2(e.x,0.)))), gy = lum(unp(T(v+vec2(0.,e.y)))) - lum(unp(T(v-vec2(0.,e.y)))); float ink = smoothstep(.06, .2, length(vec2(gx, gy))*p_ink*2.); vec2 g = v*u_res/p_dots; g = mat2(.707,.707,-.707,.707)*g; float dot = length(fract(g) - .5); float tone = l > .7 ? 1. : l > .35 ? step(.3, dot) : step(.18, dot)*.85; float bw = min(tone, 1. - ink); o = pre(mix(c, vec3(bw), p_amount), s.a); }`,
shockwave:`void main(){ vec2 c = cen(); vec2 d = (v-c)*asp(); float r = length(d), R = p_progress*1.4; float k = r - R; float m = exp(-pow(k/max(p_width,.005), 2.)*3.); vec2 dir = r > 1e-4 ? d/r : vec2(0.); vec2 off = dir*p_strength*m*sign(k + 1e-4)*-1.; o = T(v + off/asp()); o.rgb += o.a*m*p_strength*1.5; }`,
droste:`void main(){ vec2 d = v - .5; float sc = clamp(p_scale, .2, .9), ph = fract(u_time*p_speed); vec2 dd = d*pow(sc, ph); float r = max(abs(dd.x), abs(dd.y)); float t = log(max(r*2., 1e-4))/log(sc); vec2 q = .5 + dd*pow(sc, -max(0., floor(t))); o = mix(T(v), T(clamp(q, 0., 1.)), p_amount); }`,
blockglitch:`void main(){ float tt = floor(u_time*p_freq); vec2 b = floor(v*u_res/p_size); float r = h21(b*vec2(.13, 1.) + tt); float on = step(1. - p_amount*.6, r); float sh = (h11(b.y*3.7 + tt) - .5)*.25*on*p_amount; vec4 cr = T(v + vec2(sh + .01*on, 0.)), cg = T(v + vec2(sh, 0.)), cb = T(v + vec2(sh - .01*on, 0.)); o = vec4(cr.r, cg.g, cb.b, cg.a); }`,
noir:`void main(){ vec4 s = T(v); vec3 c = unp(s); float l = lum(c); l = clamp((l - .5)*p_contrast + .5, 0., 1.); l = smoothstep(.05, .95, l); l += (h21(v*u_res + fract(u_time)*100.) - .5)*p_grain*.25; o = pre(mix(c, vec3(l), p_amount), s.a); }`,
crossprocess:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 r = vec3(smoothstep(.05, .95, c.r), c.g*1.08 - .02, c.b*.72 + .14); r = mix(r, r*vec3(1.05, 1.06, .9), smoothstep(.5, 1., lum(r))); r = mix(r, r*vec3(.85, 1., 1.1), 1. - smoothstep(0., .5, lum(r))); o = pre(mix(c, clamp(r, 0., 1.), p_amount), s.a); }`,
cyberpunk:`void main(){ vec4 s = T(v); vec3 c = unp(s); float l = lum(c); vec3 sh = vec3(.05, .25, .45), hi = vec3(1., .3, .85); vec3 r = mix(sh, hi, smoothstep(.15, .85, l))*(.55 + l*.9); r += pow(max(l - .65, 0.)*2.8, 2.)*vec3(.6, .9, 1.)*p_glow; r = mix(r, c*vec3(.9, .8, 1.2), .25); o = pre(mix(c, clamp(r, 0., 1.), p_amount), s.a); }`,
daytonight:`void main(){ vec4 s = T(v); vec3 c = unp(s); float l = lum(c); vec3 r = vec3(l)*vec3(.55, .7, 1.1)*(1. - p_dark*.6); r = mix(r, vec3(.75, .85, 1.)*pow(l, 3.)*1.6, smoothstep(.7, 1., l)*.5); o = pre(mix(c, clamp(r, 0., 1.), p_amount), s.a); }`,
circlemask:`void main(){ vec2 c = cen(); vec2 d = (v-c)*asp(); float sz = p_size*.5, dist; if (p_shape < .5) dist = length(d) - sz; else if (p_shape < 1.5) { vec2 q = abs(d) - vec2(sz*.8, sz) + p_round*sz; dist = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - p_round*sz; } else { vec2 h = d/max(sz, 1e-3); h.y += .1; float a = h.x*h.x + h.y*h.y - .3; dist = (pow(a, 3.) - h.x*h.x*h.y*h.y*h.y)*sz*2.; } float m = 1. - smoothstep(-p_soft - .002, p_soft + .002, dist); o = T(v)*m; }`,
edgefade:`void main(){ vec2 e = min(v, 1. - v); float a = smoothstep(0., max(p_amount, .001), min(e.x, e.y)); o = T(v)*a; }`,
rgbshake:`void main(){ vec2 e = px()*p_dist*p_amount; float t = floor(u_time*p_freq); vec2 dr = (h22(vec2(t, 1.)) - .5)*2.*e, dg = (h22(vec2(t, 2.)) - .5)*e, db = (h22(vec2(t, 3.)) - .5)*2.*e; vec4 a = T(v + dr), b = T(v + dg), cc = T(v + db); o = vec4(a.r, b.g, cc.b, max(max(a.a, b.a), cc.a)); }`,
pinch:`void main(){ vec2 c = cen(); vec2 d = (v-c)*asp(); float r = length(d), R = max(p_radius, .001); float t = clamp(1. - r/R, 0., 1.); vec2 q = d*(1. + p_amount*t*t*1.5); o = T(c + q/asp()); }`,
scanpulse:`void main(){ vec4 s = T(v); float x = p_dir < .5 ? 1. - v.y : v.x; float pos = fract(u_time*p_speed)*1.3 - .15; float m = exp(-pow((x - pos)/max(p_width, .002), 2.)*2.)*p_amount; o = vec4(s.rgb + u_c[0]*m*max(s.a, .0), s.a); o.rgb += u_c[0]*m*.35*(1. - s.a); o.a = max(s.a, m*.35); }`,
diamond:`void main(){ vec4 s = T(v); vec3 c = unp(s); float cs = 18.*u_k; vec2 g = v*u_res/cs, id = floor(g), f = fract(g)-.5; float r = h21(id+u_seed*13.); vec2 cc = (id+.5)*cs/u_res; float l = lum(unp(T(cc)));
  float tw = .5+.5*sin(u_time*p_speed*6.+r*40.), on = step(1.-p_density, r)*smoothstep(p_thr, 1., l)*tw;
  float st = (exp(-abs(f.x)*40.)*exp(-abs(f.y)*5.)+exp(-abs(f.y)*40.)*exp(-abs(f.x)*5.)+exp(-length(f)*16.))*on*p_amount;
  o = pre(c+c_color*st*1.5, max(s.a, clamp(st, 0., 1.))); }`,
silk:`void main(){ vec4 s = T(v); vec3 c = unp(s); float a = radians(p_angle); float x = dot((v-.5)*asp(), vec2(cos(a), sin(a)));
  float b = pow(.5+.5*sin(x*p_freq*6.2832+u_time*p_speed*3.), 6.); o = pre(c+c_color*b*p_amount*(.25+lum(c)), s.a); }`,
pearl:`void main(){ vec4 s = T(v); vec3 c = unp(s); float l = lum(c); vec3 ir = hsv2rgb(vec3(fract(l*p_scale+v.x*.3+v.y*.15+u_time*p_speed), .32, 1.));
  o = pre(mix(c, c*ir*1.18, p_amount*smoothstep(.15, .9, l)), s.a); }`,
radialfocus:`void main(){ vec2 d = v-cen(); float k = smoothstep(p_radius, p_radius+p_soft, length(d*asp())); vec4 a = vec4(0.);
  for (int i = 0; i < 14; i++){ float t = float(i)/13.; a += T(cen()+d*(1.-t*p_amount*.16*k)); } o = a/14.; }`,
streaks:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 add = vec3(0.);
  for (int i = -10; i <= 10; i++){ vec2 q = v+vec2(float(i)*p_len*px().x*4.*u_k, 0.); vec3 b = unp(T(q)); add += max(b-p_thr, 0.)*(1.-abs(float(i))/11.); }
  vec3 x = c+add*c_color*p_amount*.3; float la = clamp(lum(add)*p_amount*.3, 0., 1.); o = pre(x, max(s.a, la)); }`,
bokehblur:`void main(){ vec4 a = vec4(0.); float ws = 0.;
  for (int i = 0; i < 32; i++){ float an = float(i)*2.39996, r = sqrt((float(i)+.5)/32.)*p_radius*u_k; vec4 q = T(v+vec2(cos(an), sin(an))*r*px()); float w = 1.+pow(lum(unp(q)), 4.)*p_bright*10.; a += q*w; ws += w; }
  o = mix(T(v), a/ws, p_amount); }`,
filmemu:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 x = c*c*(3.-2.*c); float l = lum(x);
  x = mix(x, x*vec3(1.06,1.,.9), smoothstep(.5, 1., l)); x = mix(x, x*vec3(.9,1.,1.07), 1.-smoothstep(0., .45, l)); x = mix(vec3(lum(x)), x, .88)+vec3(.025,.018,.012);
  o = pre(mix(c, x, p_amount), s.a); }`,
sunset:`void main(){ vec4 s = T(v); vec3 c = unp(s); float l = lum(c); vec3 x = c*vec3(1.13,.98,.8)+vec3(.07,.035,0.)*(1.-l); x = mix(x, x*vec3(1.08,.9,.72), smoothstep(.45, 1., l)*.4); x += vec3(.06,.03,0.)*smoothstep(.6, 1., l);
  o = pre(mix(c, x, p_amount), s.a); }`,
moonlight:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 x = vec3(lum(c))*vec3(.72,.86,1.16)*.88+c*.14; x = pow(clamp(x, 0., 1.), vec3(1.12));
  o = pre(mix(c, x, p_amount), s.a); }`,
vintage70:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 x = mix(vec3(.09,.07,.035), vec3(.98,.92,.79), c); x = mix(vec3(lum(x)), x, .74)*vec3(1.05,1.,.84);
  o = pre(mix(c, x, p_amount), s.a); }`,
selcolor:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 h = rgb2hsv(c); float d = abs(fract(h.x-p_hue/360.+.5)-.5), hw = p_range/720.;
  float m = (1.-smoothstep(hw, hw+.04, d))*smoothstep(.05, .2, h.y); h.x = fract(h.x+p_shift/360.*m+1.); h.y = clamp(h.y*mix(1., p_sat, m), 0., 1.);
  o = pre(mix(c, hsv2rgb(h), p_amount), s.a); }`,
comic:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 e1 = vec2(px().x*1.5*u_k, 0.), e2 = vec2(0., px().y*1.5*u_k);
  float e = length(vec2(lum(unp(T(v+e1)))-lum(unp(T(v-e1))), lum(unp(T(v+e2)))-lum(unp(T(v-e2)))))*3.; vec3 q = floor(c*4.+.5)/4.;
  vec2 g = v*u_res/(p_dots*u_k); float dt = step(length(fract(g)-.5), (1.-lum(c))*.62); q = mix(q, q*.55, dt*.6); q = mix(q, vec3(0.), smoothstep(.12, .32, e)*p_ink);
  o = pre(mix(c, q, p_amount), s.a); }`,
neonedges:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 e1 = vec2(px().x*u_k, 0.), e2 = vec2(0., px().y*u_k);
  float e = length(vec2(lum(unp(T(v+e1)))-lum(unp(T(v-e1))), lum(unp(T(v+e2)))-lum(unp(T(v-e2)))))*4.; vec3 col = hsv2rgb(vec3(fract(v.x*.6+v.y*.4+u_time*p_speed*.15), .9, 1.));
  vec3 x = c*p_dark+col*smoothstep(.06, .35, e)*1.8; o = pre(mix(c, x, p_amount), s.a); }`,
mosaic:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 g = v*asp()*p_cells, i = floor(g), f = fract(g); float md = 8., md2 = 8.; vec2 best = vec2(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 n = vec2(float(x), float(y)), pt = h22(i+n), r = n+pt-f; float d = dot(r, r); if (d < md){ md2 = md; md = d; best = i+n+pt; } else if (d < md2) md2 = d; }
  vec3 cc = unp(T(clamp(best/p_cells/asp(), 0., 1.))); float ed = smoothstep(0., max(p_lead, .001), sqrt(md2)-sqrt(md)); vec3 x = cc*mix(.08, 1.05, ed);
  o = pre(mix(c, x, p_amount), s.a); }`,
pointil:`void main(){ vec4 s = T(v); vec3 c = unp(s); float cs = p_size*u_k; vec2 g = v*u_res/cs, id = floor(g), f = fract(g); vec2 j = (h22(id)-.5)*.35;
  vec3 cc = unp(T((id+.5)*cs/u_res)); float d = length(f-.5-j); vec3 x = mix(cc*1.05, c_color, smoothstep(.36, .46, d)); o = pre(mix(c, x, p_amount), s.a); }`,
lowpoly:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 g = v*asp()*p_cells, i = floor(g), f = fract(g); float up = step(f.x, f.y);
  vec2 cp = (i+mix(vec2(.67,.33), vec2(.33,.67), up))/p_cells/asp(); vec3 cc = unp(T(clamp(cp, 0., 1.))); cc *= mix(.94, 1.04, up);
  o = pre(mix(c, cc, p_amount), s.a); }`,
gameboy:`void main(){ vec4 s = T(v); vec3 c = unp(s); float ps = p_size*u_k; vec2 pv = (floor(v*u_res/ps)+.5)*ps/u_res; float l = lum(unp(T(pv)));
  vec2 b = mod(floor(v*u_res/ps), 2.); float th = (b.x*2.+b.y)/4.-.375; l = clamp(floor(l*3.+.5+th*.4)/3., 0., 1.);
  vec3 x = l < .17 ? vec3(.06,.22,.06) : l < .5 ? vec3(.19,.38,.19) : l < .84 ? vec3(.55,.67,.06) : vec3(.61,.74,.06); o = pre(mix(c, x, p_amount), s.a); }`,
blueprint:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 e1 = vec2(px().x*u_k, 0.), e2 = vec2(0., px().y*u_k);
  float e = length(vec2(lum(unp(T(v+e1)))-lum(unp(T(v-e1))), lum(unp(T(v+e2)))-lum(unp(T(v-e2)))))*4.; vec2 gg = v*u_res/(40.*u_k);
  float grid = max(step(.95, fract(gg.x)), step(.95, fract(gg.y)))*.22*p_grid; vec3 x = vec3(.07,.24,.52)+vec3(grid)+vec3(smoothstep(.08, .32, e))*.95;
  o = pre(mix(c, x, p_amount), mix(s.a, 1., p_amount)); }`,
sunburst:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 d = (v-cen())*asp(); float a = atan(d.y, d.x), r = length(d);
  float ray = pow(.5+.5*sin(a*p_rays+u_time*p_speed*2.), 8.)*exp(-r*p_falloff)+exp(-r*p_falloff*3.)*.5; vec3 add = c_color*ray*p_amount;
  o = pre(c+add, max(s.a, clamp(lum(add), 0., 1.))); }`,
caustics:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 q = v*asp()*p_scale; float t = u_time*p_speed;
  float k = abs(sin(q.x*3.+fbm(q+t*.5)*6.)*sin(q.y*3.+fbm(q-t*.4+3.1)*6.)); float cs = pow(1.-k, 16.)*.9;
  o = pre(c+c_color*cs*p_amount*(.35+lum(c)), s.a); }`,
aurora:`void main(){ vec4 s = T(v); vec3 c = unp(s); float b = 0.;
  for (int i = 0; i < 3; i++){ float fi = float(i); float w = fbm(vec2(v.x*2.2+fi*3.7, u_time*p_speed*.12+fi)); b += exp(-pow((v.y-p_height-w*.28+fi*.07)*5.5, 2.))*(1.-fi*.25)*(.55+.45*sin(v.x*18.+w*9.+u_time*p_speed)); }
  vec3 col = mix(c_color, c_color2, smoothstep(.1, .9, v.x+.2*sin(u_time*p_speed*.3)))*b*p_amount*.55; o = pre(c+col, max(s.a, clamp(lum(col)*1.2, 0., 1.))); }`,
liquify:`void main(){ vec2 off = (vec2(fbm(v*p_scale+u_time*p_speed*.25), fbm(v*p_scale+5.2-u_time*p_speed*.25))-.5)*p_amount*.12; o = T(clamp(v+off, 0., 1.)); }`,
vortex:`void main(){ vec2 d = (v-cen())*asp(); float r = length(d), fall = 1.-smoothstep(0., p_radius, r); float a = p_amount*7.*fall*fall+u_time*p_speed*fall;
  float ca = cos(a), sa = sin(a); d = vec2(ca*d.x-sa*d.y, sa*d.x+ca*d.y); o = T(clamp(cen()+d/asp(), 0., 1.)); }`,
stretchy:`void main(){ float row = floor(v.y*p_rows), tk = floor(u_time*p_speed); float r = h11(row*1.7+tk); float on = step(1.-p_amount, r);
  vec2 q = v; q.x = mix(v.x, mix(h11(row*3.1+tk), v.x, .05), on); o = T(q); }`,
scantear:`void main(){ float y0 = 1.-fract(u_time*p_speed*.4); float d = abs(v.y-y0); float band = 1.-smoothstep(0., p_width*.5, d);
  float n = (h11(floor(v.y*u_res.y/(3.*u_k))+floor(u_time*30.))-.5); vec2 q = v+vec2(n*.08+.03, 0.)*band*p_amount; vec4 a = T(q);
  vec4 r = T(q+vec2(.006*band*p_amount, 0.)); o = vec4(r.r, a.g, a.b, a.a); }`,
pixelmelt:`void main(){ float ps = p_size*u_k, col = floor(v.x*u_res.x/ps); float drip = h11(col+u_seed*31.)*p_amount*.35*(.55+.45*sin(u_time*p_speed+col*.7));
  o = T(vec2(v.x, min(1., v.y+drip*smoothstep(0., 1., 1.-v.y+.2)))); }`,
signal:`void main(){ float tk = floor(u_time*24.); vec2 q = v+vec2((h11(floor(v.y*90.)+tk)-.5)*p_amount*.035, 0.); vec3 x = unp(T(q));
  float n = h21(floor(v*u_res/(2.*u_k))+tk); float bar = smoothstep(0., .07, abs(fract(v.y-u_time*p_speed*.25)-.5)); x = mix(x, vec3(n), p_amount*.4); x *= mix(.65, 1., bar);
  o = pre(x, T(q).a); }`,
filmgate:`void main(){ vec2 w = vec2(sin(u_time*7.3)*.0016, sin(u_time*5.1)*.0024)*p_weave*p_amount; vec4 s = T(v+w); vec3 x = unp(s);
  float fl = 1.+(h11(floor(u_time*24.))-.5)*.14*p_flicker*p_amount; float sc = step(.996, h11(floor(v.x*u_res.x/(3.*u_k))+floor(u_time*12.)*7.))*p_scratch*p_amount;
  float vg = smoothstep(.95, .35, length((v-.5)*vec2(1.2, 1.)))*.35*p_amount+1.-.35*p_amount; x = x*fl*vg+vec3(sc*.45); o = pre(x, s.a); }`,
polaroid:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 x = mix(vec3(.1,.08,.12), vec3(.97,.95,.88), c); x = mix(vec3(lum(x)), x, .85)*vec3(1.04,1.,.9);
  vec2 b = vec2(p_border/asp().x, p_border); float inside = step(b.x, v.x)*step(v.x, 1.-b.x)*step(b.y*3.2, v.y)*step(v.y, 1.-b.y);
  vec3 y = mix(c_color, mix(c, x, p_amount), inside); o = pre(y, mix(s.a, 1., (1.-inside)*step(.001, p_border))); }`,
petals:`void main(){ vec4 s = T(v); vec3 c = unp(s); float al = 0.;
  for (int L = 0; L < 3; L++){ float fl = float(L), sc = 5.+fl*4.; vec2 q = v*asp()*sc; q.y += u_time*p_speed*(.7+fl*.35); q.x += sin(q.y*.6+fl*2.)*.5+u_time*.15;
    vec2 id = floor(q), f = fract(q)-.5; float r = h21(id+fl*7.3); if (r < p_density){ vec2 pp = f-(h22(id+3.)-.5)*.45; float a = u_time*(1.+r*2.)+r*6.28; pp = vec2(cos(a)*pp.x-sin(a)*pp.y, sin(a)*pp.x+cos(a)*pp.y);
      float d = length(pp*vec2(1., 1.9)); al = max(al, smoothstep(.13, .09, d)*(1.-fl*.15)); } }
  al *= p_amount; o = pre(mix(c, c_color, al), max(s.a, al)); }`,
bubbles:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 add = vec3(0.); float al = 0.;
  for (int L = 0; L < 2; L++){ float fl = float(L), sc = 4.+fl*3.; vec2 q = v*asp()*sc; q.y -= u_time*p_speed*(.5+fl*.3); vec2 id = floor(q), f = fract(q)-.5; float r = h21(id+fl*5.);
    if (r < p_density){ vec2 cc = (h22(id)-.5)*.3; float rad = .12+.18*h11(r*9.), d = length(f-cc); float rim = smoothstep(rad, rad-.025, d)*smoothstep(rad-.07, rad-.02, d); float hl = smoothstep(.06, 0., length(f-cc-vec2(-rad*.4, rad*.4)));
      vec3 ir = hsv2rgb(vec3(fract(d*4.+u_time*.2+r), .4, 1.)); add += ir*rim*.8+vec3(hl); al = max(al, max(rim*.6, hl)); } }
  o = pre(c+add*p_amount, max(s.a, al*p_amount)); }`,
embers:`void main(){ vec4 s = T(v); vec3 c = unp(s); float g = 0.;
  for (int L = 0; L < 3; L++){ float fl = float(L), sc = 7.+fl*5.; vec2 q = v*asp()*sc; q.y -= u_time*p_speed*(.6+fl*.4); q.x += sin(q.y*1.3+fl)*.3; vec2 id = floor(q), f = fract(q)-.5; float r = h21(id+fl*3.1);
    if (r < p_density){ float d = length(f-(h22(id)-.5)*.6); float fk = .6+.4*sin(u_time*8.+r*30.); g += exp(-d*d*260.)*fk*(1.-fl*.2); } }
  vec3 add = c_color*g*p_amount*1.6; o = pre(c+add, max(s.a, clamp(g*p_amount, 0., 1.))); }`,
hyperspace:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 d = (v-cen())*asp(); float a = atan(d.y, d.x), r = length(d); float sec = floor(a*48./PI), fa = fract(a*48./PI);
  float h = h11(sec+u_seed*17.), on = step(1.-p_density, h21(vec2(sec, 3.))); float pos = fract(h*7.+u_time*p_speed*(.4+h*.8)); float head = pos*pos*1.3, len = .05+pos*.35;
  float st = smoothstep(head-len, head, r)*smoothstep(head+.01, head, r)*smoothstep(.5, .2, abs(fa-.5)*(1.+r*6.))*on; vec3 add = c_color*st*p_amount*1.4;
  o = pre(c+add, max(s.a, clamp(st*p_amount, 0., 1.))); }`,
clouds:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 q = v*asp()*p_scale+vec2(u_time*p_speed*.06, 0.); float n = fbm(q)*.65+fbm(q*2.3-vec2(u_time*p_speed*.04, 0.))*.35;
  float m = smoothstep(.42, .82, n)*p_amount; o = pre(mix(c, c_color, m), max(s.a, m)); }`,
lasers:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 add = vec3(0.); vec2 o0 = vec2(.5, -.05);
  for (int i = 0; i < 12; i++){ if (float(i) >= p_beams) break; float fi = float(i); float ang = PI*.5+sin(u_time*p_speed*(.6+.15*fi)+fi*1.7)*.75; vec2 dir = vec2(cos(ang), sin(ang));
    vec2 q = (v-o0)*asp(); float along = dot(q, dir), dist = abs(q.x*dir.y-q.y*dir.x); float b = exp(-dist*dist*9000.)*step(0., along)+exp(-dist*120.)*.25*step(0., along);
    add += mix(c_color, c_color2, mod(fi, 2.))*b; }
  add *= p_amount; o = pre(c+add, max(s.a, clamp(lum(add), 0., 1.))); }`,
hud:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 d = (v-cen())*asp(); float r = length(d), a = atan(d.y, d.x), R = p_size*.5, t = u_time*p_speed;
  float ring = smoothstep(.004, .0, abs(r-R))+smoothstep(.003, .0, abs(r-R*.78))*.7+smoothstep(.003, .0, abs(r-R*1.15))*.5;
  float tick = step(.5, fract((a+t)*12./PI))*smoothstep(.012, .0, abs(r-R*.9))*1.2; float arc = smoothstep(.006, .0, abs(r-R*1.05))*step(.65, fract((a-t*1.6)/(2.*PI)));
  float crs = (smoothstep(.0015, .0, abs(d.x))+smoothstep(.0015, .0, abs(d.y)))*step(r, R*.2); float g = (ring+tick+arc+crs)*p_amount;
  o = pre(c+c_color*g, max(s.a, clamp(g, 0., 1.))); }`,
recui:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 m = vec2(p_margin/asp().x, p_margin); vec2 q = v; float L = .06;
  vec2 lo = m, hi = 1.-m; float br = 0.;
  for (int i = 0; i < 4; i++){ vec2 cn = vec2(i == 0 || i == 2 ? lo.x : hi.x, i < 2 ? lo.y : hi.y), sg = vec2(i == 0 || i == 2 ? 1. : -1., i < 2 ? 1. : -1.); vec2 dd = (q-cn)*sg;
    br = max(br, step(0., dd.x)*step(dd.x, L/asp().x)*step(0., dd.y)*step(dd.y, .004)); br = max(br, step(0., dd.y)*step(dd.y, L)*step(0., dd.x)*step(dd.x, .004/asp().x)); }
  vec2 dc = (q-vec2(lo.x+.03/asp().x, hi.y-.035))*asp(); float rd = smoothstep(.014, .011, length(dc))*step(.5, fract(u_time*1.));
  vec3 x = mix(c, vec3(1.), br*p_amount); x = mix(x, vec3(1.,.12,.1), rd*p_amount); o = pre(x, max(s.a, max(br, rd)*p_amount)); }`,
glitter:`void main(){ vec4 s = T(v); vec3 c = unp(s); float cs = 6.*u_k; vec2 g = v*u_res/cs, id = floor(g), f = fract(g)-.5; float r = h21(id+u_seed*9.);
  float tw = pow(.5+.5*sin(u_time*p_speed*5.+r*60.), 6.), on = step(1.-p_density*.5, r)*tw; float st = exp(-dot(f, f)*30.)*on*p_amount;
  o = pre(c+c_color*st*2., max(s.a, clamp(st, 0., 1.))); }`,
colormatch:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 r = c*vec3(p_rg, p_gg, p_bg) + vec3(p_ro, p_go, p_bo); o = pre(mix(c, clamp(r, 0., 1.), p_amount), s.a); }`,
relight:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 e = px()*2.;
  float gx = lum(unp(T(v+vec2(e.x,0.))))-lum(unp(T(v-vec2(e.x,0.)))), gy = lum(unp(T(v+vec2(0.,e.y))))-lum(unp(T(v-vec2(0.,e.y))));
  vec3 n = normalize(vec3(-gx*6.*p_shape, -gy*6.*p_shape, 1.)); vec2 d = (cen()-v)*asp(); float fall = exp(-pow(length(d)/max(p_radius, .01), 2.)); float diff = max(dot(n, normalize(vec3(d, .35))), 0.);
  o = pre(c*(1.-p_ambient*(1.-fall*.5)) + c*c_color*fall*(.4+diff)*p_amount, s.a); }`,
colorama:`vec3 ramp3(vec3 a, vec3 b, vec3 c, float t){ return t < .5 ? mix(a, b, t*2.) : mix(b, c, t*2.-1.); }
vec3 palc(float t, float k){ if (k < .5) return hsv2rgb(vec3(fract(t), .85, 1.)); float x = 1.-abs(fract(t)*2.-1.);
  if (k < 1.5) return ramp3(vec3(.10,.05,.0), vec3(.82,.56,.16), vec3(1.,.96,.78), x);
  if (k < 2.5) return ramp3(vec3(.06,.0,.0), vec3(.92,.22,.03), vec3(1.,.86,.32), x);
  if (k < 3.5) return ramp3(vec3(.02,.05,.15), vec3(.2,.55,.92), vec3(.92,.98,1.), x);
  return ramp3(vec3(.12,0.,.32), vec3(1.,.1,.62), vec3(.2,.92,1.), x); }
void main(){ vec4 s = T(v); vec3 c = unp(s); float t = lum(c)*p_cycles + p_phase + u_time*p_speed*.25; o = pre(mix(c, palc(t, p_pal), p_amount), s.a); }`,
changecolor:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 h = rgb2hsv(c), f = rgb2hsv(c_from), t = rgb2hsv(c_to); float dh = abs(h.x-f.x); dh = min(dh, 1.-dh);
  float m = (1.-smoothstep(p_tol*.5, p_tol*.5+p_soft*.5+1e-3, dh))*smoothstep(.06,.18,h.y); vec3 r = hsv2rgb(vec3(t.x, clamp(h.y*(t.y/max(f.y,.05)), 0., 1.), h.z)); o = pre(mix(c, r, m*p_amount), s.a); }`,
tealorange:`void main(){ vec4 s = T(v); vec3 c = unp(s); float l = lum(c); vec3 t = mix(vec3(0.,.42,.5), vec3(1.,.56,.22), smoothstep(.12,.85,l));
  vec3 r = mix(c-(1.-2.*t)*c*(1.-c), c+(2.*t-1.)*(sqrt(c)-c), step(.5,t)); r = mix(vec3(lum(r)), r, 1.+p_sat*.35); r = (r-.5)*1.08+.5; o = pre(mix(c, r, p_amount), s.a); }`,
bleach:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 b = vec3(lum(c)); vec3 ov = mix(2.*c*b, 1.-2.*(1.-c)*(1.-b), step(.5,b)); vec3 r = mix(vec3(lum(ov)), ov, .5); r = (r-.5)*1.1+.5; o = pre(mix(c, r, p_amount), s.a); }`,
roughen:`void main(){ vec2 q = v*asp()*p_scale; float t = u_time*p_speed; vec2 d = (vec2(fbm(q+3.1+t), fbm(q+7.7-t))-.5)*p_amount*px()*30.; vec4 s = T(v+d); float n = fbm(q*2.3+t*.7);
  float a = smoothstep(.45, .55, s.a - (n-.5)*p_amount*1.3); o = s.a > 1e-4 ? s*(a/s.a) : vec4(0.); }`,
displace:`void main(){ vec2 e = px()*max(p_soft, 1.); float l = (lum(unp(T(v+vec2(e.x,0.))))+lum(unp(T(v-vec2(e.x,0.))))+lum(unp(T(v+vec2(0.,e.y))))+lum(unp(T(v-vec2(0.,e.y)))))*.25;
  vec2 d = vec2(cos(radians(p_angle)), sin(radians(p_angle)))*(l-.5)*p_amount*px()*2.; o = T(v+d); }`,
pixelstretch:`void main(){ vec2 sv = vec2(v.x, 1.-v.y); float d = p_dir; vec2 q = sv; bool on;
  if (d < .5) { on = sv.y > p_pos; q.y = p_pos; } else if (d < 1.5) { on = sv.y < p_pos; q.y = p_pos; } else if (d < 2.5) { on = sv.x > p_pos; q.x = p_pos; } else { on = sv.x < p_pos; q.x = p_pos; }
  vec4 a = T(v); if (!on) { o = a; return; }
  float j = (h11(floor((d < 1.5 ? sv.x : sv.y)*u_res.x*.35))-.5)*p_noise*.01; if (d < 1.5) q.y += j; else q.x += j;
  o = mix(a, T(vec2(q.x, 1.-q.y)), p_amount); }`,
compress:`void main(){ vec2 bp = floor(v*u_res/p_block); float t = floor(u_time*p_speed); vec2 cv = (bp+.5)*p_block/u_res; vec4 s = T(v); vec3 c = unp(s), cb = unp(T(cv));
  vec3 r = vec3(lum(c)) + (cb - lum(cb)); float lv = mix(48., 6., p_amount); r = floor(r*lv+.5)/lv;
  if (h21(bp+t*1.7) > 1.-p_amount*.3) { vec2 off = (h22(bp*1.3+t)-.5)*p_block*3.*px(); r = unp(T(v+off)); r = mix(r, cb, .6); }
  if (h21(vec2(bp.y, t)) > 1.-p_amount*.08) r = unp(T(vec2(v.x + (h11(bp.y+t)-.5)*.2, v.y)));
  o = pre(mix(c, r, clamp(p_amount*1.2, 0., 1.)), s.a); }`,
wavyrgb:`void main(){ float w = v.y*p_freq*6.283, t = u_time*p_speed; vec4 r = T(v+vec2(sin(w+t)*p_amount, 0.)*px()), g = T(v+vec2(sin(w+t+2.1)*p_amount*.5, 0.)*px()), b = T(v-vec2(sin(w+t+4.2)*p_amount, 0.)*px()); o = vec4(r.r, g.g, b.b, max(max(r.a, g.a), b.a)); }`,
dust:`void main(){ vec4 s = T(v); vec3 c = unp(s); float f = floor(u_time*p_fps); vec2 q = v*asp(); float d = 0.;
  for (int i = 0; i < 8; i++){ float fi = float(i); vec2 p = h22(vec2(f, fi*7.3))*asp(); float r = .0015+.005*h11(f+fi); d = max(d, smoothstep(r, r*.3, length(q-p))*step(h11(f*3.1+fi), p_amount)); }
  float sx = h11(floor(f/3.)+.5); float sc = smoothstep(.0016, 0., abs(v.x - sx - sin(v.y*3.+f)*.004))*step(.5, h11(floor(f/2.)+9.))*p_scratch;
  c = mix(c, vec3(.06), d*.85); c = mix(c, vec3(.96), sc*.65); o = pre(c, s.a); }`,
super8:`void main(){ float f = floor(u_time*18.); vec2 uv = v + (vec2(h11(f), h11(f+3.7))-.5)*p_weave*px()*vec2(7., 4.); vec2 e = px()*1.3;
  vec3 c = (unp(T(uv))*2.+unp(T(uv+vec2(e.x,0.)))+unp(T(uv-vec2(e.x,0.)))+unp(T(uv+vec2(0.,e.y)))+unp(T(uv-vec2(0.,e.y))))/6.;
  vec3 g = mix(vec3(lum(c)), c, .8)*vec3(1.08,.97,.8)+vec3(.05,.03,0.); g = (g-.5)*.88+.53; g += (h21(v*u_res+f*13.)-.5)*p_grain*.22;
  vec2 d = (v-.5)*asp()/asp().x; g *= clamp(1.-dot(d,d)*1.5, 0., 1.); g *= 1.+(h11(f*1.7)-.5)*.09;
  vec4 s = T(v); o = pre(mix(unp(s), g, p_amount), s.a); }`,
spill:`void main(){ vec4 s = T(v); vec3 c = unp(s); if (p_key < .5) { float sp = max(c.g-(c.r+c.b)*.5, 0.); c.g -= sp*p_amount; c.rb += sp*p_amount*.15; } else { float sp = max(c.b-(c.r+c.g)*.5, 0.); c.b -= sp*p_amount; c.rg += sp*p_amount*.1; } o = pre(c, s.a); }`,
meshgrad:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 q = v*asp(); float t = u_time*p_speed*.3;
  vec2 p1 = vec2(.3+.2*sin(t), .7+.2*cos(t*1.3))*asp(), p2 = vec2(.75+.2*cos(t*.9), .6+.25*sin(t*1.1))*asp(), p3 = vec2(.5+.3*sin(t*.7+2.), .2+.15*cos(t*1.7))*asp();
  float w1 = 1./(.02+pow(length(q-p1), 2.)), w2 = 1./(.02+pow(length(q-p2), 2.)), w3 = 1./(.02+pow(length(q-p3), 2.)); vec3 g = (c_c1*w1+c_c2*w2+c_c3*w3)/(w1+w2+w3);
  o = pre(mix(c, blendMode(c, g, p_blend), p_amount), max(s.a, p_amount*step(p_blend, .5))); }`,
stars:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 q = (v-.5)*asp(); float acc = 0.;
  for (int L = 0; L < 3; L++){ float fl = float(L); float z = fract(u_time*p_speed*.25 + fl/3.); float sc = mix(18., 2.5, z); vec2 g = q*sc + fl*13.1; vec2 id = floor(g); vec2 f = fract(g)-.5; vec2 r = (h22(id+fl)-.5)*.7;
    float on = step(1.-p_amount*.6, h21(id+fl*7.)); float sz = p_size*sc/u_res.y*(.6+z); float tw = .7+.3*sin(u_time*4.+h21(id)*30.); acc += on*tw*smoothstep(sz, 0., length(f-r))*smoothstep(0., .25, z)*smoothstep(1., .8, z)*(1.+z); }
  c += c_color*acc; o = pre(c, max(s.a, clamp(acc, 0., 1.))); }`,
radiowaves:`void main(){ vec4 s = T(v); vec3 c = unp(s); float r = length((v-cen())*asp()); float a = 0.; float w = p_width/u_res.y;
  for (int i = 0; i < 8; i++){ if (float(i) >= p_count) break; float ph = fract(u_time*p_speed*.5 + float(i)/p_count); a += smoothstep(w, 0., abs(r-ph*1.2))*(1.-ph); }
  a = clamp(a, 0., 1.)*p_amount; o = pre(mix(c, c_color, a), max(s.a, a)); }`,
beam:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 a = vec2(p_x1, 1.-p_y1)*asp(), b = mix(a, vec2(p_x2, 1.-p_y2)*asp(), clamp(p_grow, 0., 1.)); vec2 p = v*asp(), ab = b-a;
  float t = clamp(dot(p-a, ab)/max(dot(ab, ab), 1e-6), 0., 1.); float d = length(p-a-ab*t)*u_res.y; float core = smoothstep(p_width*.5, 0., d), glow = exp(-d/(p_width*3.))*.7;
  vec3 L = (c_color*glow + vec3(core*.9))*p_amount; o = pre(c + L, max(s.a, clamp((core+glow)*p_amount, 0., 1.))); }`,
lightning:`float bolt(vec2 p, vec2 a, vec2 b, float seed, float tq){ vec2 ab = b-a; float L = max(length(ab), 1e-4); vec2 dir = ab/L, nr = vec2(-dir.y, dir.x); vec2 ap = p-a; float t = clamp(dot(ap, dir)/L, 0., 1.);
  float off = (fbm(vec2(t*6., seed+tq))-.5)*2.*p_chaos*.35*L*sin(t*PI) + (vn(vec2(t*40., seed*3.+tq))-.5)*.03*p_chaos*L;
  return abs(dot(ap, nr) - off) + max(0., -dot(ap, dir)) + max(0., dot(ap, dir)-L); }
void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 a = vec2(p_x1, 1.-p_y1)*asp(), b = vec2(p_x2, 1.-p_y2)*asp(), p = v*asp(); float tq = floor(u_time*p_speed);
  float d = bolt(p, a, b, 1.3, tq); vec2 m = mix(a, b, .4+.15*h11(tq)); vec2 e = m + (vec2(h11(tq+1.), h11(tq+2.))-.5)*.5; float d2 = bolt(p, m, e, 7.7, tq);
  float core = exp(-d*u_res.y*.9)+exp(-d2*u_res.y*1.3)*.6, glow = exp(-d*40.)*.5+exp(-d2*60.)*.25, fl = .55+.45*h11(tq*1.9);
  vec3 L = (c_color*glow*1.5 + vec3(core))*p_amount*fl; o = pre(c + L, max(s.a, clamp((core+glow)*p_amount*fl, 0., 1.))); }`,
gold:`vec3 goldRamp(float x, float w){ vec3 a = vec3(.10,.06,.01), b = vec3(.56,.36,.08), c2 = mix(vec3(.95,.79,.4), vec3(1.,.7,.28), w), d = vec3(1.,.97,.86); return x < .5 ? mix(a, b, x*2.) : x < .8 ? mix(b, c2, (x-.5)/.3) : mix(c2, d, (x-.8)/.2); }
void main(){ vec4 s = T(v); vec3 c = unp(s); float l = clamp((lum(c)-.5)*(1.+p_contrast*1.5)+.5, 0., 1.); vec2 e = px()*2.;
  float gx = lum(unp(T(v+vec2(e.x,0.))))-lum(unp(T(v-vec2(e.x,0.)))), gy = lum(unp(T(v+vec2(0.,e.y))))-lum(unp(T(v-vec2(0.,e.y))));
  float spec = clamp(dot(normalize(vec3(-gx*6., -gy*6., 1.)), normalize(vec3(.4,.6,.7))), 0., 1.); vec3 g = goldRamp(clamp(l*.85+spec*.25-.1, 0., 1.), p_warm);
  float x = dot(v-.5, vec2(.8,.6)); float pos = fract(u_time*p_speed*.4)*2.2-1.1; g += exp(-pow((x-pos)/.07, 2.))*p_shine*vec3(1.,.95,.8)*(.4+l);
  o = pre(mix(c, g, p_amount), s.a); }`,
chrome:`float LB(vec2 p){ vec2 e = px()*3.; return (lum(unp(T(p)))*2.+lum(unp(T(p+e)))+lum(unp(T(p-e)))+lum(unp(T(p+vec2(e.x,-e.y))))+lum(unp(T(p+vec2(-e.x,e.y)))))/6.; }
void main(){ vec4 s = T(v); vec3 c = unp(s); float l = LB(v); vec2 e = px()*5.;
  float gx = LB(v+vec2(e.x,0.))-LB(v-vec2(e.x,0.)), gy = LB(v+vec2(0.,e.y))-LB(v-vec2(0.,e.y)); vec3 n = normalize(vec3(-gx*4., -gy*4., 1.));
  float k = l*p_bands + n.x*.3 + n.y*.45 + u_time*p_speed*.3; float m = pow(.5+.5*cos(k*6.283), 1.6); vec3 r = mix(vec3(.07,.08,.1), c_tint, m) + pow(max(n.y, 0.), 6.)*.6 + smoothstep(.85, 1., m)*.5;
  o = pre(mix(c, r, p_amount), s.a); }`,
glint:`void main(){ vec4 s = T(v); vec3 c = unp(s); float cs = p_size*1.8; vec2 g = v*u_res/cs; vec3 acc = vec3(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 id = floor(g)+vec2(x, y); vec2 cp = (id+h22(id))*cs/u_res; float on = smoothstep(p_thr, p_thr+.1, lum(unp(T(cp))))*step(h21(id+4.2), p_amount); if (on <= 0.) continue;
    vec2 d = (v-cp)*u_res; float tw = pow(.5+.5*sin(u_time*p_speed*4.+h21(id)*40.), 3.); float R = p_size*(.5+.5*h21(id+1.7))*tw + .01; vec2 dd = mat2(.955,.296,-.296,.955)*d, dg = mat2(.7071,.7071,-.7071,.7071)*dd;
    float st = exp(-abs(dd.x)/(R*.05+.4))*exp(-abs(dd.y)/(R*.9+.4)) + exp(-abs(dd.y)/(R*.05+.4))*exp(-abs(dd.x)/(R*.9+.4));
    st += .45*(exp(-abs(dg.x)/(R*.04+.4))*exp(-abs(dg.y)/(R*.45+.4)) + exp(-abs(dg.y)/(R*.04+.4))*exp(-abs(dg.x)/(R*.45+.4))) + exp(-length(d)/(R*.15+.4))*.8; acc += c_color*st*on; }
  acc *= 1.2; o = pre(c + acc, max(s.a, clamp(lum(acc), 0., 1.))); }`,
goldust:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 acc = vec3(0.);
  for (int L = 0; L < 3; L++){ float fl = float(L); float sc = 14.+fl*9.; vec2 q = v*asp()*sc; q.y -= u_time*p_speed*(.6+fl*.4); q.x += sin(u_time*p_speed*.7+fl)*.6; vec2 id = floor(q); vec2 f = fract(q)-.5;
    vec2 r = (h22(id+fl*5.)-.5)*.7 + .15*vec2(sin(u_time*1.3+h21(id)*9.), cos(u_time*1.1+h21(id)*7.)); float on = step(1.-p_amount*.55, h21(id+fl*3.)); float d = length(f-r)*u_res.y/sc;
    float sz = p_size*(.6+.8*h21(id+2.))*(1.-fl*.25); float tw = .6+.4*sin(u_time*3.+h21(id)*20.); acc += c_color*on*tw*(smoothstep(sz, sz*.2, d)*.8 + .22*exp(-d/(sz*2.2))); }
  o = pre(c + acc, max(s.a, clamp(lum(acc), 0., 1.))); }`,
velvet:`void main(){ vec4 s = T(v); vec3 c = unp(s); float l = lum(c); vec3 r = mix(vec3(l), c, 1.15); r = r*r*(3.-2.*r)*.6 + r*.4;
  r = mix(r, r*vec3(1.06,.98,.9)+vec3(.02,0.,0.), p_warm*smoothstep(.4, 1., l)); r = mix(r, r*vec3(.92,.97,1.08), (1.-p_warm*.5)*smoothstep(.5, 0., l)); r = vec3(p_matte*.08) + r*(1.-p_matte*.1);
  o = pre(mix(c, r, p_amount), s.a); }`,
champagne:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 acc = vec3(0.); float sz = p_size/u_res.y;
  for (int i = 0; i < 28; i++){ float fi = float(i); vec2 p = vec2(h11(fi*1.7+.3) + sin(u_time*.6+fi)*.02, fract(h11(fi*2.9)+u_time*p_speed*(.08+.06*h11(fi)))); float r = sz*(.4+.9*h11(fi*5.1)); float k = length((v-p)*asp());
    float disk = smoothstep(r, r*.86, k)*(.35+.3*smoothstep(r*.55, r, k)); acc += c_color*disk*step(h11(fi*9.3), p_amount)*(.35+.3*h11(fi*3.3)); }
  acc = clamp(acc, 0., 1.); o = pre(1.-(1.-c)*(1.-acc), max(s.a, lum(acc))); }`,
shinesweep:`void main(){ vec4 s = T(v); vec3 c = unp(s); float a = radians(p_angle); float x = dot((v-.5)*asp(), vec2(cos(a), sin(a))); float pos = fract(u_time*p_speed*.4)*2.4-1.2;
  float b = exp(-pow((x-pos)/max(p_width, .005), 2.)) + .5*exp(-pow((x-pos-p_width*1.8)/(p_width*.3+.001), 2.)); c += c_color*b*p_amount*(.35+.65*smoothstep(.2, .9, lum(c))); o = pre(c, s.a); }`,
reflect:`void main(){ vec4 s = T(v); float sy = 1.-v.y; float ry = 2.*p_pos - sy; if (sy <= p_pos || ry < 0.) { o = s; return; }
  float k = clamp(1.-(sy-p_pos)/max(p_fade, .01), 0., 1.); vec4 r = vec4(0.); for (int i = 0; i < 5; i++){ r += T(vec2(v.x + (float(i)-2.)*p_blur*(sy-p_pos)*.02, 1.-ry)); } r *= .2*k*p_amount; o = r + s*(1.-r.a); }`,
bevel:`float Hh(vec2 p){ vec4 q = T(p); return q.a*(.7+.3*lum(unp(q))); }
void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 e = px()*p_size; float hx = Hh(v+vec2(e.x,0.))-Hh(v-vec2(e.x,0.)), hy = Hh(v+vec2(0.,e.y))-Hh(v-vec2(0.,e.y));
  vec3 n = normalize(vec3(-hx*p_amount*2., -hy*p_amount*2., 1.)); float a = radians(p_angle); vec3 L = normalize(vec3(cos(a), sin(a), .9));
  float sp = pow(max(dot(reflect(-L, n), vec3(0.,0.,1.)), 0.), 24.)*p_shine; o = pre(c*(.55+.6*dot(n, L)) + sp, s.a); }`,
spinblur:`void main(){ vec2 c = cen(); vec2 d = (v-c)*asp(); float a0 = radians(p_angle); vec4 s = vec4(0.); for (int i = 0; i < 32; i++){ float a = a0*(float(i)/31.-.5); vec2 r = mat2(cos(a), sin(a), -sin(a), cos(a))*d; s += T(c + r/asp()); } o = s/32.; }`,
lensblur:`void main(){ vec4 s = vec4(0.); float w = 0.; for (int i = 0; i < 64; i++){ float an = float(i)*2.39996; float r = sqrt(float(i)/63.)*p_radius; vec4 q = T(v + vec2(cos(an), sin(an))*r*px()); float g = 1.+pow(lum(unp(q)), 4.)*p_bright*4.; s += q*g; w += g; } o = s/w; }`,
frosted:`void main(){ vec2 j = (h22(v*u_res + fract(u_time*3.)*91.)-.5)*p_amount*px()*2.; o = T(v+j); }`,
sharpen:`void main(){ vec2 e = px(); vec4 c = T(v); vec4 n = T(v+vec2(e.x,0))+T(v-vec2(e.x,0))+T(v+vec2(0,e.y))+T(v-vec2(0,e.y)); o = clamp(c + (c*4.-n)*p_amount*.5, 0., 1.); o.rgb = min(o.rgb, vec3(o.a)); }`,
smooth:`void main(){ vec4 c0 = T(v); vec3 c = unp(c0); vec3 s = vec3(0.); float w = 0.; for (int y = -4; y <= 4; y++) for (int x = -4; x <= 4; x++){ vec2 d = vec2(x,y)*p_radius/4.; vec3 q = unp(T(v+d*px())); float g = exp(-dot(d,d)/(2.*p_radius*p_radius))*exp(-dot(q-c,q-c)*60.); s += q*g; w += g; } o = pre(mix(c, s/w, p_amount), c0.a); }`,
brightcon:`void main(){ vec4 s = T(v); vec3 c = unp(s); c += p_bright*.5; c = (c-.5)*(1.+p_contrast)+.5; o = pre(c, s.a); }`,
exposure:`void main(){ vec4 s = T(v); vec3 c = unp(s); c = c*exp2(p_stops)+p_offset; c = pow(max(c,0.), vec3(1./p_gamma)); o = pre(c, s.a); }`,
levels:`void main(){ vec4 s = T(v); vec3 c = unp(s); c = clamp((c-p_ib)/max(p_iw-p_ib,1e-3), 0., 1.); c = pow(c, vec3(1./p_gamma)); c = mix(vec3(p_ob), vec3(p_ow), c); o = pre(c, s.a); }`,
curves:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 w1 = (1.-c)*(1.-c)*c*3., w2 = (1.-c)*c*c*3.; c = c + w1*p_sh*.6 + (c*(1.-c))*p_mid*.9 + w2*p_hi*.6; o = pre(c, s.a); }`,
huesat:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 h = rgb2hsv(c); h.x = fract(h.x + p_hue/360.); h.y = clamp(h.y*(1.+p_sat), 0., 1.); c = hsv2rgb(h); c = p_light > 0. ? mix(c, vec3(1.), p_light) : c*(1.+p_light); o = pre(c, s.a); }`,
vibrance:`void main(){ vec4 s = T(v); vec3 c = unp(s); float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)); float sat = mx-mn; float l = lum(c); c = mix(vec3(l), c, 1.+p_vib*(1.-sat)*1.5); c = mix(vec3(lum(c)), c, 1.+p_sat); o = pre(c, s.a); }`,
wb:`void main(){ vec4 s = T(v); vec3 c = unp(s); c *= vec3(1.+p_temp*.25, 1.+p_tint*.18, 1.-p_temp*.25); o = pre(c, s.a); }`,
lgg:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 L = mix(vec3(1.), c_liftc*2., p_tint)*p_lift, G = mix(vec3(1.), c_gamc*2., p_tint)*p_gam, N = mix(vec3(1.), c_gainc*2., p_tint)*p_gain;
  c = c*(1.+N) + L*(1.-c); c = pow(max(c,0.), 1./max(1.+G*2., vec3(.05))); o = pre(c, s.a); }`,
splittone:`void main(){ vec4 s = T(v); vec3 c = unp(s); float l = lum(c); float w = smoothstep(0., 1., l + p_balance*.5); vec3 t = mix(c_shc, c_hic, w); vec3 r = mix(c-(1.-2.*t)*c*(1.-c), c+(2.*t-1.)*(sqrt(c)-c), step(.5,t)); o = pre(mix(c, r, p_amount), s.a); }`,
chmix:`void main(){ vec4 s = T(v); vec3 c = unp(s); c = vec3(dot(c, vec3(p_rr,p_rg,p_rb)), dot(c, vec3(p_gr,p_gg,p_gb)), dot(c, vec3(p_br,p_bg,p_bb))); o = pre(c, s.a); }`,
bw:`void main(){ vec4 s = T(v); vec3 c = unp(s); float w = p_r+p_g+p_b+1e-3; float l = dot(c, vec3(p_r,p_g,p_b))/w; l = (l-.5)*(1.+p_contrast)+.5; o = pre(vec3(l), s.a); }`,
tint:`void main(){ vec4 s = T(v); vec3 c = unp(s); o = pre(mix(c, mix(c_dark, c_light, lum(c)), p_amount), s.a); }`,
tritone:`void main(){ vec4 s = T(v); vec3 c = unp(s); float l = lum(c); vec3 t = l < .5 ? mix(c_sh, c_mid, l*2.) : mix(c_mid, c_hi, l*2.-1.); o = pre(mix(c, t, p_amount), s.a); }`,
duotone:`void main(){ vec4 s = T(v); vec3 c = unp(s); o = pre(mix(c, mix(c_dark, c_light, smoothstep(0.,1.,lum(c))), p_amount), s.a); }`,
photofilter:`void main(){ vec4 s = T(v); vec3 c = unp(s); float l = lum(c); vec3 f = c*mix(vec3(1.), c_color*1.4, p_density); f *= l/max(lum(f),1e-3); o = pre(mix(c, f, .85), s.a); }`,
leavecolor:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 h = rgb2hsv(c), k = rgb2hsv(c_color); float d = abs(h.x-k.x); d = min(d, 1.-d); float keep = 1.-smoothstep(p_range*.5, p_range*.5+.05, d); keep *= smoothstep(.08, .2, h.y); o = pre(mix(c, mix(vec3(lum(c)), c, keep), p_amount), s.a); }`,
posterize:`void main(){ vec4 s = T(v); vec3 c = unp(s); c = floor(c*p_levels)/(p_levels-1.); o = pre(c, s.a); }`,
threshold:`void main(){ vec4 s = T(v); float l = lum(unp(s)); o = pre(vec3(smoothstep(p_level-p_soft, p_level+p_soft+1e-3, l)), s.a); }`,
invert:`void main(){ vec4 s = T(v); vec3 c = unp(s); o = pre(mix(c, 1.-c, p_amount), s.a); }`,
solarize:`void main(){ vec4 s = T(v); vec3 c = unp(s); c = mix(c, 1.-c, step(p_level, c)); o = pre(c, s.a); }`,
fade:`void main(){ vec4 s = T(v); vec3 c = unp(s); c = mix(c, c*.78+.13, p_amount); o = pre(c, s.a); }`,
huecycle:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 h = rgb2hsv(c); h.x = fract(h.x + u_time*p_speed); o = pre(hsv2rgb(h), s.a); }`,
neonEdge:null,
edges:`void main(){ vec2 e = px(); float tl = lum(unp(T(v+vec2(-e.x,e.y)))), t = lum(unp(T(v+vec2(0,e.y)))), tr = lum(unp(T(v+e)));
  float l = lum(unp(T(v-vec2(e.x,0)))), r = lum(unp(T(v+vec2(e.x,0)))), bl = lum(unp(T(v-e))), b = lum(unp(T(v-vec2(0,e.y)))), br = lum(unp(T(v+vec2(e.x,-e.y))));
  float gx = -tl-2.*l-bl+tr+2.*r+br, gy = -tl-2.*t-tr+bl+2.*b+br; float g = clamp(length(vec2(gx,gy))*1.5, 0., 1.);
  vec4 s = T(v); vec3 c = p_inv > .5 ? vec3(1.-g) : vec3(g)*unp(s)*1.6; o = pre(mix(unp(s), c, p_amount), s.a); }`,
emboss:`void main(){ vec2 d = vec2(cos(radians(p_angle)), sin(radians(p_angle)))*px()*1.5; vec4 s = T(v); float e = lum(unp(T(v-d))) - lum(unp(T(v+d))); vec3 c = mix(unp(s), vec3(.5+e*2.), clamp(p_amount,0.,1.)); c += e*max(p_amount-1., 0.); o = pre(c, s.a); }`,
toon:`void main(){ vec2 e = px(); vec4 s = T(v); vec3 c = unp(s); vec3 h = rgb2hsv(c); h.z = floor(h.z*p_levels+.5)/p_levels; h.y = min(h.y*1.2, 1.); c = hsv2rgb(h);
  float gx = lum(unp(T(v+vec2(e.x,0))))-lum(unp(T(v-vec2(e.x,0)))), gy = lum(unp(T(v+vec2(0,e.y))))-lum(unp(T(v-vec2(0,e.y)))); float g = smoothstep(.08, .25, length(vec2(gx,gy))*p_edge); o = pre(c*(1.-g), s.a); }`,
halftone:`void main(){ float a = radians(p_angle); mat2 R = mat2(cos(a), sin(a), -sin(a), cos(a)); vec2 p = R*(v*u_res); vec2 cell = floor(p/p_size)*p_size + p_size*.5; vec2 sp = inverse(R)*cell/u_res;
  vec4 s = T(sp); vec3 c = unp(s); float d = length(p-cell)/(p_size*.5);
  if (p_color > .5) { vec3 r = vec3(0.); for (int i = 0; i < 3; i++){ float l = c[i]; r[i] = 1.-smoothstep(sqrt(l)-.08, sqrt(l)+.08, d); } o = pre(r, T(v).a); }
  else { float l = lum(c); float m = 1.-smoothstep(sqrt(1.-l)-.08, sqrt(1.-l)+.08, d); o = pre(vec3(1.-m), T(v).a); } }`,
pixelate:`void main(){ vec2 b = max(p_size, 1.)*px(); vec2 q = (floor(v/b)+.5)*b; o = T(q); }`,
hexpix:`void main(){ float s = max(p_size, 2.); vec2 p = v*u_res/s; vec2 r = vec2(1., 1.7320508); vec2 h = r*.5; vec2 a = mod(p, r)-h, b = mod(p-h, r)-h; vec2 g = dot(a,a) < dot(b,b) ? p-a : p-b; o = T(g*s/u_res); }`,
oil:`void main(){ vec3 m[4]; vec3 sq[4]; for (int k = 0; k < 4; k++){ m[k] = vec3(0.); sq[k] = vec3(0.); } int R = int(clamp(p_radius, 1., 12.)); float n = float((R+1)*(R+1));
  for (int j = 0; j <= 12; j++){ if (j > R) break; for (int i = 0; i <= 12; i++){ if (i > R) break;
    vec3 c0 = unp(T(v+vec2(-i,-j)*px())); m[0] += c0; sq[0] += c0*c0; vec3 c1 = unp(T(v+vec2(i,-j)*px())); m[1] += c1; sq[1] += c1*c1;
    vec3 c2 = unp(T(v+vec2(i,j)*px())); m[2] += c2; sq[2] += c2*c2; vec3 c3 = unp(T(v+vec2(-i,j)*px())); m[3] += c3; sq[3] += c3*c3; } }
  float best = 1e9; vec3 res = vec3(0.); for (int k = 0; k < 4; k++){ vec3 mu = m[k]/n; vec3 va = abs(sq[k]/n-mu*mu); float s2 = va.r+va.g+va.b; if (s2 < best){ best = s2; res = mu; } } o = pre(res, T(v).a); }`,
sketch:`void main(){ vec2 e = px(); vec4 s = T(v); float l = lum(unp(s)); float b = 0.; for (int i = 0; i < 12; i++){ float a = float(i)*.5236; b += lum(unp(T(v+vec2(cos(a),sin(a))*e*3.))); } b /= 12.;
  float d = clamp(1.-(b-l)*8.*p_lines, 0., 1.); float paper = .93+.07*vn(v*u_res*.35); vec3 c = vec3(d*paper); o = pre(mix(unp(s), c, p_amount), s.a); }`,
hatch:`void main(){ vec4 s = T(v); float l = lum(unp(s)); vec2 p = v*u_res; float d = p_density; float h = 1.;
  if (l < .8) h *= step(.18, fract((p.x+p.y)/d)); if (l < .6) h *= step(.18, fract((p.x-p.y)/d)); if (l < .4) h *= step(.18, fract((p.x+p.y)/d+.5)); if (l < .2) h *= step(.18, fract((p.x-p.y)/d+.5));
  o = pre(mix(unp(s), vec3(h), p_amount), s.a); }`,
ascii:`float ch(int n, vec2 p){ p = floor(p*vec2(4.,5.)); if (p.x < 0. || p.y < 0. || p.x > 3. || p.y > 4.) return 0.; int b = int(p.x + p.y*4.); return float((n >> b) & 1); }
void main(){ float s = max(p_size, 4.); vec2 cell = floor(v*u_res/s)*s; vec2 lp = fract(v*u_res/s); vec4 c = T((cell+s*.5)/u_res); float l = lum(unp(c));
  int n = l < .12 ? 0 : l < .25 ? 2 : l < .38 ? 8224 : l < .5 ? 3840 : l < .62 ? 61680 : l < .75 ? 143138 : l < .88 ? 390645 : 1048479; float g = ch(n, lp);
  o = pre((p_color > .5 ? unp(c)*1.3 : vec3(1.))*g, T(v).a); }`,
dither:`float bayer(vec2 p){ p = mod(floor(p), 4.); int i = int(p.x + p.y*4.); int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return float(m[i])/16.; }
void main(){ vec4 s = T(v); vec3 c = unp(s); float t = bayer(v*u_res/max(p_scale,1.)) - .5; float L = p_levels-1.; c = floor(c*L + .5 + t)/L; o = pre(c, s.a); }`,
scanlines:`void main(){ vec4 s = T(v); vec3 c = unp(s); float y = v.y*u_res.y + u_time*p_speed*u_k; float l = .5+.5*sin(y/max(p_size,1.)*PI); c *= 1.-p_amount*l; o = pre(c, s.a); }`,
crt:`void main(){ vec2 q = v*2.-1.; q *= 1.+p_curve*.25*dot(q.yx,q.yx); vec2 uv = q*.5+.5; if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) { o = vec4(0.,0.,0.,1.); return; }
  vec4 s = T(uv); vec3 c = unp(s); float sl = .5+.5*sin(uv.y*u_res.y*PI/2.); c *= 1.-p_lines*.5*sl; int m = int(mod(gl_FragCoord.x, 3.)); vec3 mk = m == 0 ? vec3(1.,.6,.6) : m == 1 ? vec3(.6,1.,.6) : vec3(.6,.6,1.); c *= mix(vec3(1.), mk*1.2, p_mask);
  float vg = 1.-dot(q*.6,q*.6); c *= clamp(vg, 0., 1.); o = pre(c, max(s.a, 1.)); }`,
vhs:`void main(){ float t = u_time; vec2 uv = v; float tr = p_track*(.003*sin(uv.y*40.+t*3.)+.02*step(.985, fract(uv.y*.7+t*.3))*h11(floor(t*20.))); uv.x += tr;
  float sp = p_amount*6.*px().x; vec3 c = vec3(unp(T(uv+vec2(sp,0))).r, unp(T(uv)).g, unp(T(uv-vec2(sp,0))).b);
  vec3 bl = vec3(0.); for (int i = -3; i <= 3; i++) bl += unp(T(uv+vec2(float(i)*2.,0)*px())); bl /= 7.; c = mix(c, bl, p_amount*.5);
  c = mix(c, c*vec3(1.05,.95,1.1), p_amount); float n = h21(uv*u_res+t*60.); c += (n-.5)*p_noise*.25; c *= .95+.05*sin(uv.y*u_res.y*1.5);
  o = pre(c, T(v).a); }`,
lcd:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 p = mod(gl_FragCoord.xy, p_size)/p_size; float g = smoothstep(.0, .15, p.y)*smoothstep(1., .85, p.y); vec3 sub = p.x < .333 ? vec3(1.,.2,.2) : p.x < .666 ? vec3(.2,1.,.2) : vec3(.2,.2,1.); o = pre(mix(c, c*sub*g*2.2, p_amount), s.a); }`,
outline:`void main(){ vec4 s = T(v); float a = 0.; for (int i = 0; i < 32; i++){ float an = float(i)*PI/16.; a = max(a, T(v + vec2(cos(an), sin(an))*p_width*px()).a); a = max(a, T(v + vec2(cos(an), sin(an))*p_width*.5*px()).a); }
  vec4 ol = vec4(c_color, 1.)*a*p_amount; o = s + ol*(1.-s.a); }`,
vignette:`void main(){ vec4 s = T(v); vec3 c = unp(s); float d = length((v-.5)*vec2(u_res.x/u_res.y*.75+.25, 1.))*1.4; float m = smoothstep(p_size, p_size+p_soft, d); o = pre(mix(c, c_color, m*p_amount), s.a); }`,
letterbox:`void main(){ vec4 s = T(v); float b = step(v.y, p_amount) + step(1.-p_amount, v.y); o = mix(s, vec4(c_color, 1.), clamp(b, 0., 1.)); }`,
flash:`void main(){ vec4 s = T(v); o = vec4(mix(s.rgb, c_color*s.a, p_amount), s.a); }`,
strobe:`void main(){ vec4 s = T(v); float on = step(.5, fract(u_time*p_freq)); o = vec4(mix(s.rgb, c_color*s.a, on*p_amount), s.a); }`,
flicker:`void main(){ vec4 s = T(v); float f = vn(vec2(u_time*p_speed, u_seed)); o = vec4(s.rgb*(1.-p_amount*.8+f*p_amount*.8*1.2), s.a); o.rgb = min(o.rgb, vec3(o.a)); }`,
expulse:`void main(){ vec4 s = T(v); vec3 c = unp(s)*exp2(p_amount); o = pre(c, s.a); }`,
lightleak:`void main(){ vec4 s = T(v); vec3 c = unp(s); float t = u_time*p_speed; vec2 q = v*asp();
  float a = fbm(q*1.2 + vec2(t*.6, t*.2)); float b = smoothstep(.35, .9, a) * smoothstep(1.4, .2, length(v-vec2(.15+.2*sin(t*.7), .8)));
  float b2 = smoothstep(.45, .95, fbm(q*.9 - vec2(t*.3, -t*.5)+5.)) * smoothstep(1.3, .1, length(v-vec2(.9, .2+.2*cos(t*.5))));
  vec3 L = c_color*b + c_color2*b2; c = 1.-(1.-c)*(1.-L*p_amount*1.4); o = pre(c, s.a); }`,
flare:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 a = asp(); vec2 L = cen(); vec2 d = (v-L)*a; float r = length(d);
  vec3 f = c_color*(pow(max(0., 1.-r*1.6), 6.)*1.4 + .02/(r+.02)*.25);
  f += c_color*vec3(.7,.8,1.)*max(0., 1.-abs(d.y)*60.)*max(0., 1.-abs(d.x)*1.2)*.6;
  vec2 g = (vec2(.5)-L); for (int i = 1; i <= 5; i++){ vec2 gp = L + g*float(i)*.45; float gr = length((v-gp)*a); float sz = .02+.015*float(i); f += mix(c_color, vec3(.5,.8,1.), float(i)/5.)*smoothstep(sz, sz*.6, gr)*.18; }
  c = 1.-(1.-c)*(1.-f*p_amount); o = pre(c, max(s.a, clamp(lum(f*p_amount), 0., 1.))); }`,
sweep:`void main(){ vec4 s = T(v); vec3 c = unp(s); float a = radians(p_angle); float x = dot(v-.5, vec2(cos(a), sin(a)))+.5; float pos = fract(u_time*p_speed*.5)*2.-.5; float b = exp(-pow((x-pos)/max(p_width,.001), 2.)*2.); c += b*p_amount*.8; o = pre(c, s.a); }`,
prism:`void main(){ vec2 d = vec2(cos(radians(p_angle)), sin(radians(p_angle)))*p_amount*px(); vec4 s = T(v); vec3 c = vec3(0.); vec3 w = vec3(0.);
  for (int i = 0; i < 7; i++){ float t = float(i)/6.; vec3 hue = clamp(abs(fract(t+vec3(0.,.333,.667))*6.-3.)-1., 0., 1.); c += unp(T(v+d*(t-.5)*2.))*hue; w += hue; } o = pre(c/w, s.a); }`,
spotlight:`void main(){ vec4 s = T(v); vec3 c = unp(s); float d = length((v-cen())*asp()); float m = smoothstep(p_size, p_size+p_soft*.6+.01, d); o = pre(c*(1.-m*p_amount), s.a); }`,
wave:`void main(){ vec2 uv = v; float ph = u_time*p_speed; if (p_dir < .5) uv.x += sin(uv.y*p_freq*2.*PI+ph)*p_amp*px().x; else uv.y += sin(uv.x*p_freq*2.*PI+ph)*p_amp*px().y; o = T(uv); }`,
ripple:`void main(){ vec2 c = cen(); vec2 d = (v-c)*asp(); float r = length(d); float w = sin(r*p_freq*6.2832 - u_time*p_speed)*p_amp; vec2 n = r > 0. ? d/r : vec2(0.); o = T(v + n/asp()*w*px().y); }`,
twirl:`void main(){ vec2 c = cen(); vec2 d = (v-c)*asp(); float r = length(d); float R = max(p_radius, .001); float t = max(0., 1.-r/R); float a = radians(p_angle)*t*t; vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a))*d; o = T(c + q/asp()); }`,
bulge:`void main(){ vec2 c = cen(); vec2 d = (v-c)*asp(); float r = length(d); float R = max(p_radius, .001); vec2 q = d; if (r < R){ float t = r/R; float k = p_amount > 0. ? pow(t, 1.+p_amount*1.5)/max(t,1e-4) : pow(t, 1./(1.-p_amount*1.5))/max(t,1e-4); q = d*mix(1., k, 1.); } o = T(c + q/asp()); }`,
fisheye:`void main(){ vec2 d = (v-.5)*2.; float r2 = dot(d,d); vec2 q = d*(1.+p_amount*.5*r2)/(1.+p_amount*.5); vec2 uv = q*.5+.5; o = (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) ? vec4(0.,0.,0.,1.) : T(uv); }`,
spherize:`void main(){ vec2 d = (v-.5)*asp(); float r = length(d); float R = max(p_radius,.001); vec2 q = d; if (r < R){ float z = sqrt(R*R-r*r); float k = mix(1., asin(r/R)/(r/R+1e-5)*.63662, p_amount); q = d*k; } o = T(.5 + q/asp()); }`,
polar:`void main(){ vec2 d = (v-.5)*asp(); float a = atan(d.y, d.x)/(2.*PI)+.5; float r = length(d)*1.4; vec2 p = vec2(a, r); o = T(mix(v, p, p_amount)); }`,
kaleido:`void main(){ vec2 d = (v-.5)*asp(); float r = length(d); float a = atan(d.y, d.x) + radians(p_angle + u_time*p_speed); float seg = 2.*PI/max(p_segments,2.); a = mod(a, seg); a = abs(a - seg*.5); vec2 q = vec2(cos(a), sin(a))*r; o = T(.5 + q/asp()); }`,
mirror:`void main(){ vec2 uv = v; float m = p_mode; if (m < .5) uv.x = uv.x > .5 ? 1.-uv.x : uv.x; else if (m < 1.5) uv.x = uv.x < .5 ? 1.-uv.x : uv.x; else if (m < 2.5) uv.y = uv.y < .5 ? 1.-uv.y : uv.y; else if (m < 3.5) uv.y = uv.y > .5 ? 1.-uv.y : uv.y; else { uv = abs(uv-.5); uv = .5-uv; } o = T(uv); }`,
tile:`void main(){ vec2 p = v*p_tiles; vec2 f = fract(p); if (p_mirror > .5){ vec2 i = mod(floor(p), 2.); f = mix(f, 1.-f, i); } o = T(f); }`,
offset:`void main(){ vec2 uv = fract(v + vec2(p_ox, -p_oy) + vec2(p_sx, -p_sy)*u_time); o = T(uv); }`,
split:`void main(){ float n = max(floor(p_count), 1.); o = T(fract(v*n)); }`,
turbulent:`void main(){ vec2 q = v*asp()*p_size; float t = u_time*p_speed; vec2 d = vec2(fbm(q+vec2(t, 0.)), fbm(q+vec2(5.2, 1.3-t)))-.5; o = T(v + d*p_amount*px()*2.); }`,
heat:`void main(){ float t = u_time*p_speed; vec2 d = vec2(vn(v*vec2(8.,30.)+vec2(0.,t*3.)), vn(v*vec2(10.,26.)-vec2(t*2.,0.)))-.5; o = T(v + d*p_amount*px()*2.); }`,
glass:`void main(){ vec2 p = v*u_res; vec2 cell = fract(p/p_size)-.5; vec2 n = sin(cell*PI); o = T(v + n*p_amount*px()); }`,
flag:`void main(){ float t = u_time*p_speed; float w = sin(v.x*p_freq*2.*PI - t)*v.x; vec2 uv = v + vec2(0., w*p_amount*px().y); vec4 s = T(uv); float sh = .85+.15*cos(v.x*p_freq*2.*PI - t); o = vec4(s.rgb*sh, s.a); }`,
rgb:`void main(){ vec2 d = vec2(cos(radians(p_angle)), sin(radians(p_angle)))*p_amount*px(); vec4 r = T(v+d), g = T(v), b = T(v-d); o = vec4(r.r, g.g, b.b, max(max(r.a, g.a), b.a)); }`,
chromatic:`void main(){ vec2 d = (v-.5); float k = p_amount*.03*dot(d,d)*4.; vec4 r = T(v + d*k), g = T(v), b = T(v - d*k); o = vec4(r.r, g.g, b.b, max(max(r.a,g.a),b.a)); }`,
glitch:`void main(){ float t = floor(u_time*p_speed); vec2 uv = v; float bs = p_block*px().y; float row = floor(uv.y/bs); float r = h21(vec2(row, t));
  if (r < p_amount*.5) uv.x += (h21(vec2(row, t+1.))-.5)*p_amount*.25;
  vec2 blk = floor(v*u_res/(p_block*2.)); float rb = h21(blk + t); if (rb > 1.-p_amount*.15) uv = fract(uv + (h22(blk+t)-.5)*.2);
  float sp = p_amount*10.*px().x*step(.5, h11(t*1.7)); vec4 c = T(uv); vec3 col = vec3(T(uv+vec2(sp,0)).r, c.g, T(uv-vec2(sp,0)).b);
  if (h21(vec2(row*3.1, t)) > 1.-p_amount*.08) col = 1.-col; o = vec4(col, c.a); }`,
pixelsort:`void main(){ vec2 dir = p_dir < .5 ? vec2(0.,1.) : p_dir < 1.5 ? vec2(0.,-1.) : p_dir < 2.5 ? vec2(1.,0.) : vec2(-1.,0.); vec4 best = T(v); float bl = lum(unp(best));
  for (int i = 1; i <= 40; i++){ vec2 q = v + dir*px()*p_len*float(i)/40.; vec4 c = T(q); float l = lum(unp(c)); if (l > p_thr && l > bl) { best = c; bl = l; } } o = best; }`,
badtv:`void main(){ float t = u_time*p_speed; vec2 uv = v; uv.x += (vn(vec2(uv.y*30., t*4.))-.5)*p_amount*.08 + (h11(floor(t*8.)+floor(uv.y*20.))-.5)*p_amount*.02*step(.8, h11(floor(t*3.)));
  uv.y = fract(uv.y + step(.92, h11(floor(t*2.)))*p_amount*.2*fract(t)); vec4 s = T(uv); vec3 c = unp(s); c += (h21(uv*u_res+t)-.5)*p_amount*.4; c *= .9+.1*sin(uv.y*u_res.y*2.+t*10.); o = pre(c, s.a); }`,
shiftch:`void main(){ vec4 r = T(v + vec2(p_rx, -p_ry)*px()), g = T(v), b = T(v + vec2(p_bx, -p_by)*px()); o = vec4(r.r, g.g, b.b, max(max(r.a, g.a), b.a)); }`,
static:`void main(){ vec4 s = T(v); vec2 p = floor(v*u_res/max(p_size,1.)); float n = h21(p + floor(u_time*30.)*17.); o = vec4(mix(s.rgb, vec3(n)*s.a, p_amount), s.a); }`,
interlace:`void main(){ float l = mod(floor(gl_FragCoord.y/max(p_size,1.)), 2.); vec2 uv = v + vec2(l*p_amount*.02*sin(u_time*7.), 0.); vec4 s = T(uv); o = vec4(s.rgb*(1.-l*p_amount*.35), s.a); }`,
datamosh:`void main(){ float t = floor(u_time*p_speed); vec2 blk = floor(v*u_res/p_block); float r = h21(blk + t*.37); vec2 uv = v; if (r < .35){ vec2 d = (h22(blk*1.3+t)-.5)*2.; uv -= d*p_amount*px()*vn(blk*.3+t); }
  vec4 s = T(uv); vec3 c = unp(s); if (r < .1) c = mix(c, unp(T((blk+.5)*p_block/u_res)), .8); o = pre(c, s.a); }`,
grain:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 p = floor(v*u_res/max(p_size,.5)); float f = floor(u_time*24.); vec3 n = p_color > .5 ? vec3(h21(p+f), h21(p+f+3.1), h21(p+f+7.7)) : vec3(h21(p+f)); float l = lum(c); c += (n-.5)*p_amount*(.35+.65*(1.-abs(l-.5)*2.))*.6; o = pre(c, s.a); }`,
oldfilm:`void main(){ float t = u_time; vec4 s = T(v); vec3 c = unp(s); c = mix(c, vec3(dot(c,vec3(.393,.769,.189)), dot(c,vec3(.349,.686,.168)), dot(c,vec3(.272,.534,.131))), p_amount*.8);
  c *= 1.-p_amount*.15*h11(floor(t*18.)); float sx = h11(floor(t*12.)); float sc = step(.997, 1.-abs(v.x-sx)*40.)*step(.4, h11(floor(t*12.)+2.)); c -= sc*p_amount*.6;
  float d = h21(floor(v*u_res/3.)+floor(t*15.)*13.); c -= step(.9993, d)*p_amount; c += step(.9996, h21(floor(v*u_res/2.)+floor(t*15.)*7.))*p_amount; c *= mix(1., 1.-length(v-.5)*.8, p_amount); o = pre(c, s.a); }`,
filmburn:`void main(){ vec4 s = T(v); vec3 c = unp(s); float t = u_time*p_speed; float n = fbm(v*asp()*2.5 + vec2(t*.8, -t*.4)); float m = smoothstep(.45, .85, n + (v.x-.5)*.3*sin(t)); vec3 burn = mix(vec3(1.,.35,.05), vec3(1.,.9,.6), smoothstep(.6, 1., m)); c = 1.-(1.-c)*(1.-burn*m*p_amount*1.3); c += vec3(1.,.6,.3)*pow(m, 3.)*p_amount; o = pre(c, max(s.a, m*p_amount)); }`,
chroma:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 k = c_color; float kc = max(k.r, max(k.g,k.b)); vec2 cc = vec2(c.r - c.g, c.b - c.g), kk = vec2(k.r - k.g, k.b - k.g); float d = length(rgb2hsv(c).xy*vec2(1.,.5) - rgb2hsv(k).xy*vec2(1.,.5));
  float h = abs(rgb2hsv(c).x - rgb2hsv(k).x); h = min(h, 1.-h); float sat = rgb2hsv(c).y; float dist = h*2. + (1.-sat)*.6; float a = smoothstep(p_tol*.6, p_tol*.6 + p_soft*.5 + .01, dist);
  float spill = max(0., c.g - max(c.r, c.b)); if (k.g >= k.r && k.g >= k.b) c.g -= spill*p_spill; else if (k.b >= k.r) { float sb = max(0., c.b - max(c.r, c.g)); c.b -= sb*p_spill; }
  o = pre(c, s.a*a); }`,
lumakey:`void main(){ vec4 s = T(v); float l = lum(unp(s)); float a = smoothstep(p_thr, p_thr + p_soft + .001, l); if (p_inv > .5) a = 1.-smoothstep(1.-p_thr-p_soft-.001, 1.-p_thr, l); o = s*a; }`,
gradient:`void main(){ vec4 s = T(v); vec3 c = unp(s); float a = radians(p_angle); float x = dot(v-.5, vec2(sin(a), -cos(a)))+.5; vec3 g = mix(c_color, c_color2, clamp(x,0.,1.)); vec3 r = blendMode(c, g, p_blend); o = pre(mix(c, r, p_amount), max(s.a, p_amount*step(p_blend,.5))); }`,
noisefill:`void main(){ vec4 s = T(v); vec3 c = unp(s); float t = u_time*p_speed; float n = fbm(v*asp()*p_scale + vec2(t, t*.6)); n = clamp((n-.5)*p_contrast*2.+.5, 0., 1.); vec3 r = blendMode(c, vec3(n), p_blend); o = pre(mix(c, r, p_amount), s.a); }`,
grid:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 p = mod(v*u_res, p_size); float l = 1.-step(p_width, min(p.x, p.y)); o = pre(mix(c, c_color, l*p_amount), max(s.a, l*p_amount)); }`,
snow:`void main(){ vec4 s = T(v); vec3 c = unp(s); float acc = 0.; for (int i = 0; i < 3; i++){ float L = float(i)+1.; vec2 uv = v*asp()*(6.*L); uv.y += u_time*p_speed*(1.+L*.5); uv.x += u_time*p_wind*L*.3 + sin(u_time*.7+uv.y*.3)*.3; vec2 cell = floor(uv); vec2 f = fract(uv)-.5; vec2 r = h22(cell+L*13.)-.5; float on = step(1.-p_amount*.9, h21(cell*1.7+L)); float d = length(f-r*.6); float rr = p_size*6.*L/u_res.y*.5; acc += on*smoothstep(rr, rr*.2, d); }
  acc = clamp(acc, 0., 1.); o = pre(mix(c, vec3(1.), acc), max(s.a, acc)); }`,
rain:`void main(){ vec4 s = T(v); vec3 c = unp(s); float a = radians(p_angle); vec2 uv = mat2(cos(a), sin(a), -sin(a), cos(a))*(v*asp()); float acc = 0.; for (int i = 0; i < 3; i++){ float L = float(i)+1.; vec2 q = uv*vec2(60.*L, 3.*L); q.y += u_time*p_speed*L*2.; vec2 cell = floor(q); vec2 f = fract(q); float on = step(1.-p_amount*.5, h21(cell+L*7.)); acc += on*smoothstep(.06, 0., abs(f.x-.5)*.5)*smoothstep(0., .3, f.y)*smoothstep(1., .5, f.y)*.6/L; }
  o = pre(mix(c, vec3(.85,.9,1.), clamp(acc,0.,1.)), max(s.a, clamp(acc,0.,1.))); }`,
sparkle:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 uv = v*u_res/max(p_size*3., 4.); vec2 cell = floor(uv); vec2 f = fract(uv)-.5; vec2 r = (h22(cell)-.5)*.6; float on = step(1.-p_amount*.35, h21(cell+3.3)); float tw = .5+.5*sin(u_time*p_speed*3. + h21(cell)*30.); vec2 d = abs(f-r);
  float st = (max(0., 1.-d.x*14.)*max(0., 1.-d.y*1.6) + max(0., 1.-d.y*14.)*max(0., 1.-d.x*1.6))*tw*on; st += smoothstep(.12, 0., length(f-r))*tw*on; st = clamp(st,0.,1.); o = pre(c + c_color*st*1.2, max(s.a, st)); }`,
bokeh:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 acc = vec3(0.); float sz = p_size/u_res.y; for (int i = 0; i < 24; i++){ float fi = float(i); vec2 p = vec2(h11(fi*1.3), h11(fi*2.7)); p += vec2(sin(u_time*p_speed+fi), cos(u_time*p_speed*.8+fi*1.7))*.08; p = fract(p);
  float r = sz*(.4+h11(fi*5.1)*.8); float d = length((v-p)*asp()); float b = smoothstep(r, r*.85, d)*(.55+.45*smoothstep(r*.6, r, d)); acc += mix(c_color, c_color2, h11(fi*9.1))*b*(.3+.4*h11(fi*3.3)); }
  acc *= p_amount; c = 1.-(1.-c)*(1.-acc); o = pre(c, max(s.a, clamp(lum(acc),0.,1.))); }`,
fill:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 r = blendMode(c, c_color, p_blend); o = pre(mix(c, r, p_amount), max(s.a, p_amount*step(p_blend, .5))); }`,
stainedglass:`void main(){ vec2 a = asp(); vec2 g = v*a*p_size; vec2 i = floor(g), f = fract(g); float d1 = 9., d2 = 9.; vec2 best = vec2(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 nb = vec2(float(x), float(y)); vec2 pt = i+nb+h22(i+nb); vec2 r = pt-g; float d = dot(r, r); if (d < d1){ d2 = d1; d1 = d; best = pt; } else if (d < d2) d2 = d; }
  vec4 s = T(v); vec3 c = unp(s); vec3 cc = unp(T(clamp(best/(a*p_size), 0., 1.))); cc = mix(cc, clamp(cc*1.3+.04, 0., 1.), .6);
  float edge = smoothstep(0., .02+p_line*.1, sqrt(d2)-sqrt(d1)); vec3 r = mix(vec3(.04), cc*(.85+.3*h21(best)), edge);
  o = pre(mix(c, r, p_amount), s.a); }`,
crystal:`void main(){ vec2 a = asp(); vec2 g = v*a*p_size; vec2 i = floor(g), f = fract(g); float d1 = 9.; vec2 best = vec2(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 nb = vec2(float(x), float(y)); vec2 pt = i+nb+h22(i+nb); vec2 r = pt-g; float d = dot(r, r); if (d < d1){ d1 = d; best = pt; } }
  vec2 off = (best-g)/(a*p_size); vec4 s = T(clamp(v+off*p_amount*.8, 0., 1.)); vec3 c = unp(s)*(1.+.18*p_amount*(h21(best)-.5)); o = pre(c, s.a); }`,
cmyk:`float dotp(vec2 uv, float ang, int ch){ float sn = sin(ang), k = cos(ang); mat2 R = mat2(k, -sn, sn, k); vec2 p = R*uv; vec2 cell = floor(p)+.5; vec2 cuv = (transpose(R)*cell)*p_size/u_res;
  vec3 cc = 1.-unp(T(clamp(cuv, 0., 1.))); float K = min(cc.r, min(cc.g, cc.b)); float val = ch == 3 ? K : (cc[ch]-K)/max(1.-K, 1e-3); float rr = sqrt(clamp(val, 0., 1.))*.56; return 1.-smoothstep(rr-.06, rr+.06, length(fract(p)-.5)); }
void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 uv = v*u_res/p_size; float C1 = dotp(uv, .26, 0), M = dotp(uv, 1.31, 1), Y = dotp(uv, 0., 2), K = dotp(uv, .79, 3);
  vec3 r = vec3(.97, .96, .92)*(1.-vec3(C1, M, Y)*vec3(.95, .9, .85))*(1.-K*.88); o = pre(mix(c, r, p_amount), s.a); }`,
risograph:`void main(){ vec4 s = T(v); vec2 sh = vec2(p_shift)*px()*6.; float l1 = lum(unp(T(v+sh))), l2 = lum(unp(T(v-sh))); float g = h21(floor(v*u_res/1.5))*.22;
  float a1 = smoothstep(.62, .48, l1+g-.08), a2 = smoothstep(.36, .22, l2+g*.8); vec3 r = vec3(.96, .94, .88); r = mix(r, r*c_ink1, a1*.92); r = mix(r, r*c_ink2, a2*.92);
  o = pre(mix(unp(s), r, p_amount), s.a); }`,
paper:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 q = v*u_res/2.; float n = fbm(q*.06)*.6+h21(floor(q))*.4; float fib = smoothstep(.93, 1., vn(vec2(q.x*.03, q.y*.5)));
  vec3 pap = vec3(.98, .95, .89)*(.9+n*.14)-fib*.06; vec3 r = c*pap*1.06; o = pre(mix(c, r, p_amount), s.a); }`,
inkwash:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 e = px()*1.5; float gx = lum(unp(T(v+vec2(e.x, 0.))))-lum(unp(T(v-vec2(e.x, 0.)))), gy = lum(unp(T(v+vec2(0., e.y))))-lum(unp(T(v-vec2(0., e.y))));
  float ed = clamp(length(vec2(gx, gy))*p_edges*6., 0., 1.); float w = floor(lum(c)*4.+fbm(v*u_res/110.)*.7)/4.; vec3 paper = vec3(.97, .95, .9); vec3 r = paper*(.3+.7*w)*(1.-ed*.88);
  r = mix(r, r*c_tint*1.2, .35); o = pre(mix(c, r, p_amount), s.a); }`,
contour:`void main(){ vec4 s = T(v); vec3 c = unp(s); float k = lum(c)*p_lines+u_time*p_speed; float f = fract(k); float w = fwidth(k)*1.2;
  float line = 1.-smoothstep(0., w+.015, min(f, 1.-f)); vec3 r = mix(c*(1.-p_dark), c_color, line); o = pre(mix(c, r, p_amount), s.a); }`,
raindrops:`void main(){ vec2 a = asp(); vec2 uv = v*a*p_size; vec2 off = vec2(0.); float tot = 0.;
  for (int L = 0; L < 3; L++){ float fl = float(L); vec2 g = uv*(1.+fl*.6)+vec2(fl*3.1, u_time*p_speed*(.15+fl*.08)); vec2 i = floor(g), f = fract(g)-.5; vec2 r = h22(i+fl*13.)-.5; vec2 d = f-r*.55;
    float rad = .08+.16*h21(i+3.1); float m = smoothstep(rad, rad*.55, length(d))*step(.35, h21(i+7.7)); off += d*m*.3/(1.+fl); tot += m*(1.-fl*.3); }
  vec4 s = T(clamp(v-off/(a*p_size)*p_amount*.9, 0., 1.)); vec3 c = unp(s)*(1.+tot*.1*p_amount)+pow(clamp(tot,0.,1.),3.)*.08*p_amount; o = pre(c, s.a); }`,
underwater:`void main(){ vec2 q = v; q.x += sin(v.y*18.+u_time*1.7)*.006*p_amount; q.y += cos(v.x*14.+u_time*1.3)*.006*p_amount; vec4 s = T(q); vec3 c = unp(s);
  float ca = pow(abs(sin(fbm(v*asp()*5.+u_time*.25)*6.2832)), 10.)*.35; vec3 r = c*vec3(.5, .82, 1.)+vec3(0., .05, .1)+ca*vec3(.6, .95, 1.); o = pre(mix(c, r, p_amount), s.a); }`,
dreamglow:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec3 b = vec3(0.); for (int i = 0; i < 16; i++){ float an = float(i)*2.399; vec2 d = vec2(cos(an), sin(an))*sqrt(float(i+1)/16.)*p_radius*px()*40.; b += unp(T(v+d)); } b /= 16.;
  vec3 r = 1.-(1.-c)*(1.-b*.65); r = mix(r, r*c_tint*1.15+.03, .3); o = pre(mix(c, r, p_amount), s.a); }`,
pixelrain:`void main(){ float col = floor(v.x*u_res.x/p_size); float n = h11(col*1.7+floor(u_time*p_speed*.5)); float drip = pow(n, 4.)*p_amount*.4*fract(u_time*p_speed*.25+n);
  vec4 s = T(clamp(vec2(v.x, v.y+drip), 0., 1.)); o = s; }`,
jpeg:`void main(){ vec2 bs = p_size*px(); vec2 id = floor(v/bs); vec4 s = T(v); vec3 c = unp(s); vec3 avg = unp(T((id+.5)*bs)); float n = h21(id+floor(u_time*p_speed));
  vec3 q = floor(mix(c, avg, .55+.45*n)*p_levels+.5)/p_levels; vec3 r = mix(c, q, step(1.-p_amount, n*.85+.15)); o = pre(r, s.a); }`,
aura:`void main(){ vec4 s = T(v); float a = 0.; for (int i = 0; i < 24; i++){ float an = float(i)*.2618; for (int j = 1; j <= 3; j++){ vec2 d = vec2(cos(an), sin(an))*p_size*px()*float(j)/3.; a = max(a, T(v+d).a*(1.-float(j-1)*.28)); } }
  float pulse = 1.+.3*sin(u_time*p_speed*6.2832); float ga = clamp(a*p_amount*pulse, 0., 1.)*(1.-s.a); o = s+vec4(c_color*ga, ga); }`,
sticker:`void main(){ vec4 s = T(v); float a = 0., sa = 0.; vec2 sh = vec2(.5, -.8)*p_shadow*px(); for (int i = 0; i < 32; i++){ float an = float(i)*.19635; vec2 d = vec2(cos(an), sin(an))*p_size*px(); a = max(a, max(T(v+d).a, T(v+d*.5).a)); sa = max(sa, T(v-sh+d).a); }
  vec4 border = vec4(c_color, 1.)*a*p_amount; vec4 r = s+border*(1.-s.a); float sd = sa*.45*p_amount*(1.-r.a); o = r+vec4(0., 0., 0., sd); }`,
plasma:`void main(){ vec4 s = T(v); vec3 c = unp(s); vec2 p = v*asp()*p_scale; float t = u_time*p_speed; float k = sin(p.x+t)+sin(p.y*1.3+t*1.1)+sin((p.x+p.y)*.7+t*.7)+sin(length(p-vec2(2., 1.5))*1.5-t*1.3);
  vec3 r = .5+.5*cos(k*1.6+vec3(0., 2., 4.)+radians(p_hue)); vec3 b = blendMode(c, r, p_blend); o = pre(mix(c, b, p_amount), max(s.a, p_amount*step(p_blend, .5))); }`
};

/* ---------- engine ---------- */
function hex3(h) { if (!h) return [1,1,1]; if (h.startsWith('rgba') || h.startsWith('rgb')) { const m = h.match(/[\d.]+/g) || [255,255,255]; return [m[0]/255, m[1]/255, m[2]/255]; } const n = parseInt(h.slice(1, 7), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }

DT.makeGL = function (canvas) {
  canvas = canvas || document.createElement('canvas');
  const gl = canvas.getContext('webgl2', {alpha:true, premultipliedAlpha:true, antialias:false, preserveDrawingBuffer:true, powerPreference:'high-performance'});
  if (!gl) return null;
  const D = DT.data;
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  const full = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, full); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  const lbuf = gl.createBuffer();
  const progs = {}, errs = {};
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const e = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new Error(e); } return s; }
  function program(key, fs, vs) {
    if (progs[key]) return progs[key]; if (errs[key]) return null;
    try {
      const p = gl.createProgram(); gl.attachShader(p, compile(gl.VERTEX_SHADER, vs || VS_FULL)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i), nm = info.name.replace(/\[0\]$/, ''); u[nm] = gl.getUniformLocation(p, info.name); }
      let tu = 0; gl.useProgram(p); ['u_tex','u_tex2'].forEach(t => { if (u[t]) gl.uniform1i(u[t], tu++); });
      return progs[key] = {p, u, a:gl.getAttribLocation(p, 'a'), ap:gl.getAttribLocation(p, 'a_pos'), aq:gl.getAttribLocation(p, 'a_q')};
    } catch (e) { errs[key] = String(e.message || e); console.warn('DeTrim shader ' + key + ': ' + errs[key]); return null; }
  }
  function fxProgram(id) {
    const def = D.FX.find(f => f.id === id); const body = SH[id]; if (!def || !body) return null;
    let n = 0, c = 0, mac = '';
    def.p.forEach(q => { if (q.k === 'drive' || q.k === 'rate') return; if (q.t === 'color') mac += `#define c_${q.k} u_c[${c++}]\n`; else mac += `#define p_${q.k} u_p[${n++}]\n`; });
    return program('fx:' + id, HEAD + mac + body);
  }
  let W = 1, H = 1; const pool = {};
  function size(w, h) { w = Math.max(2, w | 0); h = Math.max(2, h | 0); if (w !== W || h !== H) { W = w; H = h; canvas.width = w; canvas.height = h; } }
  function fb(w, h) {
    w = w || W; h = h || H; const k = w + 'x' + h, list = pool[k] || (pool[k] = []);
    if (list.length) return list.pop();
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return {f, tex, w, h, key:k};
  }
  function free(b) { if (b && b.key) pool[b.key].push(b); }
  function purge() { for (const k in pool) { pool[k].forEach(b => { gl.deleteFramebuffer(b.f); gl.deleteTexture(b.tex); }); pool[k] = []; } }
  const texs = new Map();
  let hq = false; const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  function tex(key, src, update) {
    let t = texs.get(key);
    if (!t) { t = {t:gl.createTexture(), w:0, h:0}; texs.set(key, t); gl.bindTexture(gl.TEXTURE_2D, t.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); update = true; }
    if (update && src) { gl.bindTexture(gl.TEXTURE_2D, t.t); try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); t.ok = true;
      if (hq || (typeof HTMLImageElement !== 'undefined' && src instanceof HTMLImageElement) || (typeof ImageBitmap !== 'undefined' && src instanceof ImageBitmap)) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); t.mip = true; }
      else if (t.mip) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); t.mip = false; } } catch (e) { t.ok = false; } }
    return t;
  }
  function dropTex(key) { const t = texs.get(key); if (t) { gl.deleteTexture(t.t); texs.delete(key); } }
  function target(b) { gl.bindFramebuffer(gl.FRAMEBUFFER, b ? b.f : null); gl.viewport(0, 0, b ? b.w : W, b ? b.h : H); }
  function bindT(unit, t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }
  function drawFull(pr) { gl.bindBuffer(gl.ARRAY_BUFFER, full); gl.enableVertexAttribArray(pr.a); gl.vertexAttribPointer(pr.a, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  function common(pr, b, time, seed) { const w = b ? b.w : W, h = b ? b.h : H; if (pr.u.u_res) gl.uniform2f(pr.u.u_res, w, h); if (pr.u.u_time) gl.uniform1f(pr.u.u_time, time || 0); if (pr.u.u_seed) gl.uniform1f(pr.u.u_seed, seed || 0); if (pr.u.u_k) gl.uniform1f(pr.u.u_k, kScale); }
  let kScale = 1;
  function pass(key, fs, inB, outB, set, in2) {
    const pr = typeof key === 'object' ? key : program(key, fs); if (!pr) { if (inB && outB) copy(inB, outB); return; }
    gl.useProgram(pr.p); target(outB); bindT(0, inB ? inB.tex || inB.t : null); if (in2) bindT(1, in2.tex || in2.t); common(pr, outB, curTime, curSeed);
    if (set) set(pr.u); drawFull(pr);
  }
  let curTime = 0, curSeed = 0;
  function copy(a, b) { pass('copy', COPY_FS, a, b); }
  function clear(b, rgba) { const pr = program('clear', CLEAR_FS); gl.useProgram(pr.p); target(b); gl.uniform4fv(pr.u.u_col, rgba); drawFull(pr); }
  function setGrade(u, G) {
    if (!u.u_cc) return;
    gl.uniform1fv(u.u_cc, G.cc); gl.uniform1fv(u.u_lk, G.lk); gl.uniform1f(u.u_lkm, G.lkm); gl.uniform1f(u.u_lka, G.lka); gl.uniform3fv(u.u_lkc, G.lkc);
  }
  function setMask(u, M) {
    if (!u.u_mk) return; const m = M || {type:0};
    const ty = m.type === 13 ? 0 : (m.type || 0); gl.uniform4f(u.u_mk, ty, m.feather ?? .02, m.inv ? 1 : 0, m.round ?? .3); gl.uniform4f(u.u_mr, m.cx ?? .5, m.cy ?? .5, m.w ?? .5, m.h ?? .5); gl.uniform1f(u.u_mrot, m.rot || 0);
  }
  const GRADE0 = {cc:new Float32Array([1,1,1,0,0,0,0,0,0,0]), lk:new Float32Array([1,1,1,0,0,0,0]), lkm:0, lka:0, lkc:new Float32Array([1,1,1])};
  /* L: {quad: 4 corners [x,y,w] clip space, crop:[l,r,t,b], size:[w,h] px, radius, bw, bc, op, grade, ov:[r,g,b,a], tm:[type,p,param], mask} */
  function layer(t, outB, L) {
    const pr = program('layer', LAYER_FS, VS_LAYER); if (!pr) return;
    gl.useProgram(pr.p); target(outB); bindT(0, t);
    const q = L.quad, d = new Float32Array(24);
    const uvq = [[0,0],[1,0],[0,1],[1,1]];
    for (let i = 0; i < 4; i++) { const [x, y, w] = q[i]; d.set([x * w, y * w, 0, w, uvq[i][0], uvq[i][1]], i * 6); }
    gl.bindBuffer(gl.ARRAY_BUFFER, lbuf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(pr.ap); gl.vertexAttribPointer(pr.ap, 4, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(pr.aq); gl.vertexAttribPointer(pr.aq, 2, gl.FLOAT, false, 24, 16);
    const u = pr.u; common(pr, outB, curTime, curSeed);
    gl.uniform4f(u.u_crop, L.crop[0], L.crop[1], L.crop[2], L.crop[3]);
    gl.uniform2f(u.u_size, L.size[0], L.size[1]); gl.uniform1f(u.u_rad, L.radius || 0); gl.uniform1f(u.u_bw, L.bw || 0);
    gl.uniform3fv(u.u_bc, L.bc || [1,1,1]); gl.uniform1f(u.u_op, L.op ?? 1); gl.uniform4fv(u.u_ov, L.ov || [0,0,0,0]);
    gl.uniform4f(u.u_tm, L.tm ? L.tm[0] : 0, L.tm ? L.tm[1] : 0, L.tm ? L.tm[2] || 0 : 0, 0); gl.uniform1f(u.u_grade, L.grade ? 1 : 0); setGrade(u, L.grade || GRADE0); setMask(u, L.mask);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function blend(base, lay, out, mode, op) { pass('blend', BLEND_FS, base, out, u => { gl.uniform1f(u.u_mode, mode || 0); gl.uniform1f(u.u_op, op ?? 1); }, lay); }
  function mixB(a, b, out, t, mask) { pass('mix', MIX_FS, a, out, u => { gl.uniform1f(u.u_t, t); setMask(u, mask); }, b); }
  function grade(a, out, G) { pass('grade', GRADE_FS, a, out, u => setGrade(u, G)); }
  function xform(a, out, m, cx, cy, dx, dy, edge) { pass('xform', XFORM_FS, a, out, u => { gl.uniformMatrix2fv(u.u_m, false, m); gl.uniform2f(u.u_cxy, cx, cy); gl.uniform2f(u.u_d, dx, dy); gl.uniform1f(u.u_edge, edge ? 1 : 0); }); }
  function blurB(inB, rad, dir) {
    // returns a new buffer (possibly smaller) containing the blur
    let f = 1; while (rad / f > 30 && f < 8) f *= 2;
    const w = Math.max(2, Math.round(inB.w / f)), h = Math.max(2, Math.round(inB.h / f));
    const a = fb(w, h), b = fb(w, h); copy(inB, a); const r = rad / f;
    if (dir !== 2) { pass('blur1', BLUR1_FS, a, b, u => { gl.uniform2f(u.u_dir, 1, 0); gl.uniform1f(u.u_rad, r); }); } else copy(a, b);
    if (dir !== 1) { pass('blur1', BLUR1_FS, b, a, u => { gl.uniform2f(u.u_dir, 0, 1); gl.uniform1f(u.u_rad, r); }); } else copy(b, a);
    free(b); return a;
  }
  function bright(inB, thr, tint) { const o = fb(inB.w, inB.h); pass('bright', BRIGHT_FS, inB, o, u => { gl.uniform1f(u.u_thr, thr); gl.uniform3fv(u.u_tint, tint || [1,1,1]); }); return o; }
  function addB(base, g, out, amt, screen) { pass(screen ? 'screen' : 'add', screen ? SCREEN_FS : ADD_FS, base, out, u => gl.uniform1f(u.u_amt, amt), g); }
  function radial(inB, out, cx, cy, amt) { pass('radial', RADIAL_FS, inB, out, u => { gl.uniform2f(u.u_cen, cx, cy); gl.uniform1f(u.u_amt, amt); }); }
  function dirB(inB, out, dx, dy) { pass('dirb', DIRB_FS, inB, out, u => gl.uniform2f(u.u_dv, dx, dy)); }
  /* Multipass effects. P has param values by key (px already scaled), returns nothing: writes into out */
  const MP = {
    filmlook(i, o, P) { const A = P.amount ?? .8; const br = bright(i, .55, [1, .28, .12]); const hal = blurB(br, 10 + 34 * (P.halation ?? .5)); free(br); const t1 = fb(i.w, i.h); addB(i, hal, t1, (P.halation ?? .5) * 1.5 * A); free(hal);
      const b2 = blurB(i, 36); const t2 = fb(i.w, i.h); addB(t1, b2, t2, (P.bloom ?? .3) * .55 * A, true); free(b2); free(t1);
      pass('filmpost', HEAD + FILMPOST, t2, o, u => setP(u, [A, P.grain ?? .35, P.vignette ?? .35, P.weave ?? .2, P.warm ?? .2, P.curve ?? .5], [])); free(t2); },
    anamorphic(i, o, P) { const br = bright(i, P.thr, hex3(P.color)); const t = fb(i.w, i.h); dirB(br, t, P.len, 0); const t2 = fb(i.w, i.h); dirB(t, t2, P.len * .33, 0); free(t); const t3 = fb(i.w, i.h); dirB(t2, t3, P.len * .1, 0); free(t2); const g = blurB(br, 10); free(br); const m = fb(i.w, i.h); addB(i, t3, m, P.amount * 2.2); free(t3); addB(m, g, o, P.amount * .5); free(m); free(g); },
    starglow(i, o, P) { const br = bright(i, P.thr, hex3(P.color)); const n = [2, 3, 4][+P.rays || 0]; let acc = fb(i.w, i.h); copy(i, acc);
      for (let k = 0; k < n; k++) { const a = (P.angle + k * 180 / n) * Math.PI / 180, cx = Math.cos(a), cy = Math.sin(a); const t = fb(i.w, i.h); dirB(br, t, cx * P.len, cy * P.len); const t2 = fb(i.w, i.h); dirB(t, t2, cx * P.len * .3, cy * P.len * .3); free(t); const nx = fb(i.w, i.h); addB(acc, t2, nx, P.amount * 1.6); free(t2); free(acc); acc = nx; }
      free(br); copy(acc, o); free(acc); },
    promist(i, o, P) { const br = bright(i, .42, hex3(P.color)); const b = blurB(br, P.radius); free(br); const b2 = blurB(i, P.radius * .25); const t = fb(i.w, i.h); addB(b2, b, t, P.amount * 1.1, true); free(b); free(b2);
      const t2 = fb(i.w, i.h); mixB(i, t, t2, Math.min(1, .35 + P.amount * .5), null); free(t); effect('levels', t2, o, {ib:0, iw:1, gamma:1, ob:P.lift, ow:1}); free(t2); },
    gblur(i, o, P) { const b = blurB(i, P.radius, +P.dir || 0); copy(b, o); free(b); },
    glow(i, o, P) { const br = bright(i, P.thr, hex3(P.color)); const b = blurB(br, P.radius); free(br); addB(i, b, o, P.amount); free(b); },
    deepglow(i, o, P) {
      const br = bright(i, P.thr, hex3(P.color)); let acc = fb(i.w, i.h); copy(i, acc);
      [.15, .35, .7, 1].forEach((s, n) => { const b = blurB(br, P.radius * s); const t = fb(i.w, i.h); addB(acc, b, t, P.amount * [.5, .45, .4, .35][n], true); free(b); free(acc); acc = t; });
      free(br); copy(acc, o); free(acc);
    },
    neon(i, o, P) { const e = fb(i.w, i.h); pass('nedge', NEDGE_FS, i, e); const tinted = bright(e, .05, hex3(P.color)); free(e); const b = blurB(tinted, Math.max(1, P.glow)); const t = fb(i.w, i.h); addB(i, tinted, t, P.amount * .8); addB(t, b, o, P.amount * 1.2); free(t); free(b); free(tinted); },
    clarity(i, o, P) { const b = blurB(i, P.radius); pass('diff', DIFF_FS, i, o, u => { gl.uniform1f(u.u_amt, P.amount); gl.uniform1f(u.u_mode, 0); }, b); free(b); },
    hdr(i, o, P) { const b = blurB(i, P.radius); pass('diff', DIFF_FS, i, o, u => { gl.uniform1f(u.u_amt, P.amount); gl.uniform1f(u.u_mode, 1); }, b); free(b); },
    unsharp(i, o, P) { const b = blurB(i, P.radius); pass('diff', DIFF_FS, i, o, u => { gl.uniform1f(u.u_amt, P.amount); gl.uniform1f(u.u_mode, 0); }, b); free(b); },
    halation(i, o, P) { const br = bright(i, .6, [1, .25, .08]); const b = blurB(br, P.radius); free(br); addB(i, b, o, P.amount); free(b); },
    rays(i, o, P) { const br = bright(i, P.thr, [1, .95, .85]); const t = fb(i.w, i.h); radial(br, t, P.cx, 1 - P.cy, P.len); free(br); const t2 = fb(i.w, i.h); radial(t, t2, P.cx, 1 - P.cy, P.len * .6); free(t); addB(i, t2, o, P.amount, true); free(t2); },
    glare(i, o, P) { const br = bright(i, P.thr, hex3(P.color)); const t = fb(i.w, i.h); dirB(br, t, P.len, 0); const t2 = fb(i.w, i.h); dirB(t, t2, P.len * .5, 0); free(t); free(br); addB(i, t2, o, P.amount * 1.5); free(t2); },
    shadow(i, o, P) { const a = P.angle * Math.PI / 180; pass('shadow', SHADOW_FS, i, o, u => { gl.uniform2f(u.u_off, Math.cos(a) * P.dist, -Math.sin(a) * P.dist); gl.uniform1f(u.u_soft, P.soft); gl.uniform1f(u.u_amt, P.amount); gl.uniform3fv(u.u_col, hex3(P.color)); gl.uniform1f(u.u_long, 0); }); },
    longshadow(i, o, P) { const a = P.angle * Math.PI / 180; pass('shadow', SHADOW_FS, i, o, u => { gl.uniform2f(u.u_off, Math.cos(a) * P.len, -Math.sin(a) * P.len); gl.uniform1f(u.u_soft, 0); gl.uniform1f(u.u_amt, P.amount); gl.uniform3fv(u.u_col, hex3(P.color)); gl.uniform1f(u.u_long, 1); }); },
    tiltshift(i, o, P) { const b = blurB(i, P.radius); pass('mixmask', MIXMASK_FS, i, o, u => gl.uniform4f(u.u_m, 0, P.focus, P.width, 0), b); free(b); },
    focus(i, o, P) { const b = blurB(i, P.radius); pass('mixmask', MIXMASK_FS, i, o, u => gl.uniform4f(u.u_m, 1, P.cx, P.cy, P.size), b); free(b); },
    zoomblur(i, o, P) { radial(i, o, P.cx, 1 - P.cy, Math.min(.95, P.amount)); },
    dirblur(i, o, P) { const a = P.angle * Math.PI / 180; dirB(i, o, Math.cos(a) * P.len, Math.sin(a) * P.len); }
  };
  function setP(u, nums, cols) { const a = new Float32Array(12); nums.forEach((x, i) => a[i] = +x || 0); gl.uniform1fv(u.u_p, a); const c = new Float32Array(9); cols.forEach((h, i) => c.set(hex3(h), i * 3)); if (u.u_c) gl.uniform3fv(u.u_c, c); }
  /* Run one effect. P: {key: value} with px params already scaled. */
  function effect(id, inB, outB, P, time, seed) {
    curTime = time || 0; curSeed = seed || 0;
    if (MP[id]) { MP[id](inB, outB, P); return true; }
    const def = D.FX.find(f => f.id === id), pr = fxProgram(id); if (!def || !pr) { copy(inB, outB); return false; }
    const nums = [], cols = [];
    def.p.forEach(q => { if (q.k === 'drive' || q.k === 'rate') return; if (q.t === 'color') cols.push(P[q.k] ?? q.d); else nums.push(P[q.k] ?? q.d); });
    if (def.p.find(q => q.k === 'cx')) { nums[10] = P.cx ?? .5; nums[11] = P.cy ?? .5; }
    pass(pr, null, inB, outB, u => setP(u, nums, cols));
    return true;
  }
  function echo(cur, prev, out, decay, mode) { pass('echo', ECHO_FS, cur, out, u => { gl.uniform1f(u.u_dec, decay); gl.uniform1f(u.u_mode, mode); }, prev); }
  function matte(a, m, out, mode) { pass('matte', MATTE_FS, a, out, u => gl.uniform1f(u.u_mode, mode), m); }
  function xt(a, b, out, mode, t, dir) { pass('xt', XT_FS, a, out, u => { gl.uniform1f(u.u_t, t); gl.uniform1f(u.u_mode, mode); gl.uniform2f(u.u_dir, dir ? dir[0] : 1, dir ? dir[1] : 0); }, b); }
  function over(base, top, out) { pass('over', OVER_FS, base, out, null, top); }
  function present(b) { pass('copy', COPY_FS, b, null); }
  function compileAll() { const bad = {}; D.FX.forEach(f => { if (SH[f.id]) { if (!fxProgram(f.id)) bad[f.id] = errs['fx:' + f.id]; } else if (!MP[f.id] && f.kind === 'gl') bad[f.id] = 'missing shader'; }); program('layer', LAYER_FS, VS_LAYER); [['blur1',BLUR1_FS],['bright',BRIGHT_FS],['add',ADD_FS],['screen',SCREEN_FS],['radial',RADIAL_FS],['dirb',DIRB_FS],['diff',DIFF_FS],['mixmask',MIXMASK_FS],['shadow',SHADOW_FS],['echo',ECHO_FS],['over',OVER_FS],['nedge',NEDGE_FS],['copy',COPY_FS],['clear',CLEAR_FS]].forEach(([k, f]) => program(k, f)); program('blend', BLEND_FS); program('mix', MIX_FS); program('xt', XT_FS); program('matte', MATTE_FS); program('grade', GRADE_FS); program('xform', XFORM_FS); return Object.assign(bad, Object.fromEntries(Object.entries(errs).filter(([k]) => !k.startsWith('fx:')))); }
  return {gl, canvas, setHQ:v => { hq = !!v; }, maxSize:() => Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)), size, fb, free, purge, tex, dropTex, clear, layer, blend, mix:mixB, xt, matte, getHQ:() => hq, grade, xform, effect, blur:blurB, copy, echo, over, present, compileAll, hex3, setScale: k => { kScale = k; }, setTime: (t, s) => { curTime = t; curSeed = s; }, get W() { return W; }, get H() { return H; }, GRADE0};
};
DT.hex3 = hex3;
})();
