/* DeTrim 0.4: generated launcher backgrounds (GPU, drawn once per theme or size change) */
(() => {
const DT = window.DT;
const FS = `#version 300 es
precision highp float;
out vec4 o; uniform vec2 u_res; uniform vec3 u_bg, u_p, u_s; uniform float u_style, u_light, u_seed;
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+1.), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 6; i++){ s += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 3.1; a *= .5; } return s; }
void main(){
  vec2 uv = gl_FragCoord.xy/u_res; vec2 q = (gl_FragCoord.xy - .5*u_res)/u_res.y; q += u_seed;
  vec3 bg = u_bg, c = bg; float st = u_style;
  float vig = smoothstep(1.25, .2, length((uv-.5)*vec2(1.2, 1.)));
  if (st < .5) { // silk
    vec2 w = vec2(fbm(q*1.3), fbm(q*1.3+5.2)); float r = fbm(q*1.1 + 3.*w);
    float folds = .5+.5*sin(r*9. + q.x*2.);
    float sheen = pow(folds, 6.);
    c = mix(bg, mix(u_p, u_s, w.x), .22*smoothstep(.3, .9, r)) + sheen*mix(u_p, vec3(1.), .35)*.16;
    c = mix(bg, c, .55 + .45*uv.y);
  } else if (st < 1.5) { // aurora
    float x = q.x*1.4; float band = 0.;
    for (int i = 0; i < 3; i++){ float fi = float(i); float y0 = .25 + .12*fi + .12*sin(x*1.3 + fi*2.1) + .1*fbm(vec2(x*2.+fi, fi)); float d = q.y - y0 + .2; band += exp(-d*d*28.)*(.6+.4*fbm(vec2(x*6., q.y*2.+fi))); }
    vec3 col = mix(u_s, u_p, smoothstep(-.2, .5, q.y));
    c = bg + col*band*.32; c += u_p*.05*smoothstep(.4, -.6, q.y);
  } else if (st < 2.5) { // nebula
    vec2 w = vec2(fbm(q*2.), fbm(q*2.+7.3)); float n = fbm(q*1.6 + w*1.8);
    c = bg + mix(u_p, u_s, w.y)*pow(n, 2.6)*.55;
    float stars = step(.9975, h21(floor(gl_FragCoord.xy*.5)))*(.4+.6*h21(floor(gl_FragCoord.xy*.5)+3.));
    c += vec3(stars)*.6*(1.-u_light);
  } else if (st < 3.5) { // mesh
    vec2 a = vec2(-.6, .45), b = vec2(.7, .35), d = vec2(.4, -.5), e = vec2(-.5, -.45);
    float ga = exp(-dot(q-a,q-a)*2.2), gb = exp(-dot(q-b,q-b)*2.), gd = exp(-dot(q-d,q-d)*2.6), ge = exp(-dot(q-e,q-e)*3.);
    c = bg + u_p*ga*.22 + u_s*gb*.2 + mix(u_p, u_s, .5)*gd*.14 + u_p*ge*.08;
  } else if (st < 4.5) { // contour lines
    float hgt = fbm(q*1.4); float l = abs(fract(hgt*14.)-.5); float fw = fwidth(hgt*14.); float line = 1.-smoothstep(0., fw*1.4, l);
    c = bg + mix(u_p, u_s, hgt)*line*.16 + u_p*.04*hgt;
  } else if (st < 5.5) { // carbon weave
    vec2 g = gl_FragCoord.xy/6.; vec2 cell = floor(g); vec2 f = fract(g); float t = mod(cell.x+cell.y, 2.); float sh = t < .5 ? f.x : f.y; sh = .5+.5*sin(sh*3.14159);
    c = bg*(1.+ (sh-.5)*.18) + u_p*.03; c += u_s*.05*exp(-dot(q-vec2(.5,.4), q-vec2(.5,.4))*3.);
  } else if (st < 6.5) { // perspective grid
    float hz = .05; vec3 col = bg; if (q.y < hz) { float z = 1./(hz - q.y + .02); vec2 p = vec2(q.x*z, z + 0.); vec2 gl = abs(fract(p*vec2(1.2, .6))-.5); vec2 fw = fwidth(p*vec2(1.2,.6)); float ln = 1.-min(smoothstep(0., fw.x*1.5, gl.x), smoothstep(0., fw.y*1.5, gl.y)); col += u_p*ln*.25*smoothstep(-.6, hz, q.y); }
    col += u_s*.12*exp(-pow((q.y-hz)*7., 2.)); c = col;
  } else { c = bg + u_p*.03*(1.-uv.y); }
  c = mix(bg, c, .85*vig + .15);
  if (u_light > .5) c = mix(bg, c, .55);
  c += (h21(gl_FragCoord.xy + u_seed) - .5)*.012;
  o = vec4(clamp(c, 0., 1.), 1.);
}`;
const VS = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;
const cv = document.getElementById('bgcv');
let gl = null, pr = null, U = {};
function init() {
  if (gl) return !!pr;
  gl = cv.getContext('webgl2', {antialias:false, preserveDrawingBuffer:true}); if (!gl) return false;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(x)); return null; } return x; };
  const v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS); if (!v || !f) return false;
  pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr); gl.useProgram(pr);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  ['u_res','u_bg','u_p','u_s','u_style','u_light','u_seed'].forEach(n => U[n] = gl.getUniformLocation(pr, n));
  return true;
}
const STY = {silk:0, aurora:1, nebula:2, mesh:3, topo:4, carbon:5, grid:6, none:7};
function draw(w, h, t, style) {
  if (!init()) return false;
  cv.width = w; cv.height = h; gl.viewport(0, 0, w, h);
  const hx = DT.hex3 || (x => { const n = parseInt(x.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; });
  const bg = hx(t.bg), light = (bg[0] * .2126 + bg[1] * .7152 + bg[2] * .0722) > .45;
  gl.uniform2f(U.u_res, w, h); gl.uniform3fv(U.u_bg, bg); gl.uniform3fv(U.u_p, hx(t.p)); gl.uniform3fv(U.u_s, hx(t.s));
  gl.uniform1f(U.u_style, STY[style] ?? 0); gl.uniform1f(U.u_light, light ? 1 : 0); gl.uniform1f(U.u_seed, .37);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); return true;
}
let tm = 0;
function update() {
  clearTimeout(tm); tm = setTimeout(() => {
    const t = DT.st.theme, s = Math.min(1, devicePixelRatio || 1) * .75;
    if (t.bgs === 'none') { cv.style.opacity = '0'; } else cv.style.opacity = '1';
    draw(Math.max(2, Math.round(innerWidth * s)), Math.max(2, Math.round(innerHeight * s)), t, t.bgs);
    tiles();
  }, 30);
}
function preview(canvas, style, t) {
  const W = canvas.width, H = canvas.height, keep = [cv.width, cv.height];
  if (!draw(W, H, t || DT.st.theme, style)) return;
  canvas.getContext('2d').drawImage(cv, 0, 0, W, H);
  return keep;
}
function tiles() {
  const list = [...document.querySelectorAll('[data-bgs] canvas')]; if (!list.length) return;
  list.forEach(c => preview(c, c.parentElement.dataset.bgs));
  const t = DT.st.theme, s = Math.min(1, devicePixelRatio || 1) * .75; draw(Math.max(2, Math.round(innerWidth * s)), Math.max(2, Math.round(innerHeight * s)), t, t.bgs);
}
addEventListener('resize', update);
DT.bg = {update, preview, tiles};
update();
})();
