// The Zero: thousands of small solids that make up today. A closed ring is a sealed day; three rings are an open one.
// Untouched pieces are dots. Learning turns them into pluses. Raw WebGL2, one instanced draw call, everything moves in the vertex shader.
const SPEC = [{ r: 2.16, z: -0.55, rx: 0.16, ry: 0.2 }, { r: 1.6, z: 0.1, rx: -0.2, ry: 0.12 }, { r: 1.08, z: 0.75, rx: 0.12, ry: -0.2 }]; const TUBE = 0.15, OUT = 2.42, CAM = 9, FOV = Math.tan((34 * Math.PI) / 360);
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 a; layout(location=3) in vec2 b; // a: angle, tube angle, depth, seed. b: tier, spare random
uniform float t, spin, open, burst, charge, zoom, aspect, night, gold, wave, still; uniform vec2 shift, ptr, tilt; uniform float force, scale; uniform vec3 prog, hov, col[3], ground; uniform vec3 pr[3]; uniform vec4 pose[3];
out vec3 vc;
mat3 rx(float q){float c=cos(q),s=sin(q);return mat3(1,0,0,0,c,s,0,-s,c);} mat3 ry(float q){float c=cos(q),s=sin(q);return mat3(c,0,-s,0,1,0,s,0,c);} mat3 rz(float q){float c=cos(q),s=sin(q);return mat3(c,s,0,-s,c,0,0,0,1);}
void main(){
  int k=int(b.x); float seed=a.w, r2=b.y; float o=0.; o=smoothstep(seed*.35,.65+seed*.35,open); vec3 w; float lit=0., near=0., size=mix(.55,1.25,r2), depth=1.; vec3 tint;
  if(k<3){
    float dir=k==1?-1.:1.; float ang=a.x+(spin*(.35+.75*(1.-a.z))+t*.012*seed)*mix(1.,dir,o); float turn=fract(ang/6.2831853);
    float breathe=sin(ang*3.+t*.6)*.03+sin(ang*5.-t*.43)*.02; float ta=a.y+t*.16*(seed-.3)+sin(ang*2.+t*.3)*.5;
    float band=(1.-float(k))*.23; vec3 c0=vec3(2.05+band+cos(ta)*a.z*.17+breathe*(1.-charge),0.,sin(ta)*a.z*.36);
    vec4 P=pose[k]; float tube=${TUBE}*(1.+hov[k]*.22); vec3 c1=vec3(P.x+cos(ta)*a.z*tube,0.,sin(ta)*a.z*tube);
    vec3 A=vec3(sin(ang)*c0.x,cos(ang)*c0.x,c0.z), B=vec3(sin(ang)*c1.x,cos(ang)*c1.x,c1.z); B=ry(P.w+sin(t*.4+float(k)*2.)*.06*still)*rx(P.z+cos(t*.33+float(k))*.06*still)*B; B.z+=P.y;
    w=mix(A,B,o); vec3 away=normalize(vec3(A.xy,(r2-.5)*3.)); w+=away*burst*(.2+2.6*seed*seed)+cross(away,vec3(0,0,1))*burst*(r2-.5)*1.3; w*=1.-charge*.09*(1.-o);
    float pg=step(turn,prog[k])*step(.0001,prog[k]); float head=exp(-pow((turn-prog[k])*46.,2.))*step(.001,prog[k])*step(prog[k],.999);
    float shimmer=smoothstep(.72,1.,sin(ang*2.+t*.55+seed*1.3)*.5+.5)*.8*(1.-o); lit=max(max(pg,head),max(shimmer*.75,charge*(1.-o)*(.45+.55*seed))); lit=max(lit,exp(-pow((turn-wave)*9.,2.))*step(0.,wave));
    tint=mix(col[k],vec3(1.,.72+.18*seed,.3+.35*seed),gold); depth=.42+.58*smoothstep(.25,1.,a.z); w=ry(tilt.x)*rx(tilt.y)*w; size*=1.+head*.7+hov[k]*.12;
  } else { w=vec3((a.x/3.1415926-1.)*6.5,(a.y/3.1415926-1.)*4.2,-4.+a.z*5.+mod(t*.05*seed,1.)); w.y+=sin(t*.2+seed*20.)*.2; w+=normalize(vec3(w.xy,.01))*burst*.8; tint=col[int(r2*2.99)]; size*=.62; depth=.5; }
  float D=${CAM.toFixed(1)}; vec3 c=w; bool ring=k<3; if(ring) c*=scale; float vz=D-c.z-zoom*(k<3?0.:3.); vec2 ndc=vec2(c.x/aspect,c.y)/(vz*${FOV.toFixed(6)}); if(ring) ndc+=shift;
  vec2 d=(ndc-ptr)*vec2(aspect,1.); float g=exp(-dot(d,d)/.030)*force; ndc+=normalize(d+1e-4)*vec2(1./aspect,1.)*g*.10; near=g; lit=max(lit,g);
  float arm=mix(.36,1.,lit); vec3 q=vec3(abs(p.x)>.2?sign(p.x)*mix(.17,.5,(arm-.36)/.64):p.x*.85,abs(p.y)>.2?sign(p.y)*mix(.17,.5,(arm-.36)/.64):p.y*.85,p.z*.85);
  float sz=(ring?mix(.108,.092,o):.1)*size*mix(.8,1.12,lit)*(ring?scale:1.); mat3 M=rz((seed-.5)*1.5+t*.2*(r2-.5)+near*1.6)*ry(sin(seed*40.+t*.35)*.75+burst*5.)*rx(cos(r2*40.+t*.3)*.7); vec3 v=M*q*sz, N=normalize(M*n);
  ndc+=vec2(v.x/aspect,v.y)/(vz*${FOV.toFixed(6)}); float zz=vz-v.z; gl_Position=vec4(ndc,(zz-1.)/14.*2.-1.,1.); if(zz<.35) gl_Position=vec4(9.,9.,9.,1.);
  float key=max(0.,dot(N,normalize(vec3(-.45,.8,.65)))), fill=max(0.,dot(N,normalize(vec3(.8,-.3,.45)))), spec=pow(max(0.,dot(N,normalize(vec3(-.2,.45,.95)))),14.);
  vec3 base=night>.5?mix(vec3(.19,.235,.35),vec3(.38,.44,.58),r2):mix(vec3(.70,.745,.83),vec3(.86,.89,.94),r2); base=mix(base,tint,mix(night>.5?.16:.14,night>.5?.42:.42,o)); if(gold>.5) base=mix(base,vec3(.80,.55,.22),.8);
  vec3 L=mix(tint,vec3(1.,.42,.27),near*.9); vec3 dull=night>.5?base*(.42+.95*key+.22*fill)+spec*.2:base*(.70+.36*key+.05*fill), glow=L*(night>.5?(.74+.55*key+.2*fill):(.80+.28*key))+spec*(night>.5?.4:.1);
  vc=mix(dull*depth,glow*mix(depth,1.,.65),lit); float fog=ring?smoothstep(D-1.2,D+2.6,vz)*.55:.55+.25*seed; vc=mix(vc,ground,clamp(fog,0.,.9));
}`;
const FS = `#version 300 es
precision mediump float; in vec3 vc; out vec4 o; void main(){ o=vec4(vc,1.); }`;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
class Spring { constructor(v = 0, k = 60, c = 13) { this.v = this.t = v; this.s = 0; this.k = k; this.c = c; } step(dt) { this.s += (this.k * (this.t - this.v) - this.c * this.s) * dt; return (this.v += this.s * dt); } snap(v) { this.v = this.t = v; this.s = 0; } }

function plusMesh() { // two crossed bars; 12 faces that matter
  const out = []; const box = (x, y, z) => { const F = [[0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1]]; const s = [x, y, z]; for (const [u, v, w, d] of F) { const q = (a, b) => { const p = [0, 0, 0]; p[u] = a * s[u]; p[v] = b * s[v]; p[w] = d * s[w]; const n = [0, 0, 0]; n[w] = d; out.push(...p, ...n); }; for (const [a, b] of d > 0 ? [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] : [[-1, -1], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]]) q(a, b); } };
  box(0.5, 0.17, 0.17); box(0.17, 0.5, 0.168); return new Float32Array(out);
}

export async function createScene(canvas, opt) {
  const { tiers, reduced } = opt; const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('no webgl2');
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P)); gl.useProgram(P);
  const U = new Proxy({}, { get: (c, k) => (k in c ? c[k] : (c[k] = gl.getUniformLocation(P, k))) });
  const small = innerWidth < 700 || (navigator.hardwareConcurrency || 8) <= 4; const N = small ? 5200 : 10500, DUST = small ? 160 : 420, TOT = N + DUST; const inst = new Float32Array(TOT * 6); let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const share = [0.42, 0.33, 0.25]; for (let i = 0; i < TOT; i++) { const u = i / N; const k = i >= N ? 3 : u < share[0] ? 0 : u < share[0] + share[1] ? 1 : 2; inst.set([rnd() * 6.2832, rnd() * 6.2832, k === 3 ? rnd() : Math.sqrt(rnd()), rnd(), k, rnd()], i * 6); }
  const mesh = plusMesh(); const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, inst, gl.STATIC_DRAW); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribDivisor(2, 1); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 24, 16); gl.vertexAttribDivisor(3, 1); gl.enable(gl.DEPTH_TEST);

  let gold = !!opt.gold, night = opt.night, ground = opt.ground, W = 1, H = 1, alive = true, vis = true, hov = -1, dive = null, chargeT = 0, wave = -1, spin = 0, speed = 0, last = performance.now(), clockT = 40, dirty = true;
  const open = new Spring(opt.open ? 1 : 0, 26, 9), burst = new Spring(0, 34, 8.5), charge = new Spring(0, 30, 11), cx = new Spring(0, 40, 12.5), cy = new Spring(0, 40, 12.5), rad = new Spring(100, 40, 12.5), H3 = [0, 1, 2].map(() => new Spring(0, 150, 20)), PR = tiers.map((t) => new Spring(t.progress, 22, 9)), tx = new Spring(0, 26, 9), ty = new Spring(0, 26, 9), force = new Spring(0, 60, 14); const ptr = { x: 9, y: 9, sx: 9, sy: 9, on: false };
  function layout(snap) { // where the zero sits: around the words when sealed, in its own slot when open
    const c = canvas.getBoundingClientRect(); const slot = document.getElementById('slot')?.getBoundingClientRect(); let x = W / 2, y = H / 2, r = Math.min(H * 0.5, W * 0.66); if (open.t && slot?.width > 40) { x = slot.left - c.left + slot.width / 2; y = slot.top - c.top + slot.height / 2; r = Math.min(slot.width * 0.5, slot.height * 0.5) * 1.02; }
    for (const [s, v] of [[cx, x], [cy, y], [rad, r]]) snap ? s.snap(v) : (s.t = v); dirty = true;
  }
  function resize() { const r = canvas.getBoundingClientRect(); const first = W === 1; W = Math.max(1, r.width); H = Math.max(1, r.height); const d = Math.min(devicePixelRatio || 1, small ? 1.75 : 2); canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); gl.viewport(0, 0, canvas.width, canvas.height); layout(first || reduced); draw(0); }
  const px = () => (H / 2) / (CAM * FOV); // pixels per world unit at the origin
  function draw(dt) {
    const am = reduced ? 0 : 1; clockT += dt * am; for (const s of [open, burst, cx, cy, rad, tx, ty, force, ...H3, ...PR]) { let q = dt; while (q > 0) { s.step(Math.min(q, 0.016)); q -= 0.016; } }
    if (chargeT) charge.t = 1; charge.step(Math.min(dt, 0.03)); speed += ((0.075 + charge.v * 2.6) - speed) * Math.min(1, dt * 5); spin += speed * dt * am; if (wave >= 0) { wave += dt * 0.85; if (wave > 1.3) wave = -1; }
    ptr.sx += (ptr.x - ptr.sx) * Math.min(1, dt * 11); ptr.sy += (ptr.y - ptr.sy) * Math.min(1, dt * 11); let z = 1, dx = cx.v, dy = cy.v, k = 0; if (dive) { dive.t = Math.min(1, dive.t + dt / 0.75); k = dive.t ** 2.4; z = 1 + k * 7; const w = Math.min(1, dive.t * 1.4); dx += (W / 2 - dx) * w; dy += (H / 2 - dy) * w; if (dive.t >= 1) { dive.done(); dive.done = () => {}; } }
    const g = rgb(ground); gl.clearColor(...g, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); const f1 = (n, v) => gl.uniform1f(U[n], v);
    f1('t', clockT); f1('spin', spin); f1('open', Math.max(0, open.v)); f1('burst', burst.v); f1('charge', Math.max(0, charge.v)); f1('zoom', k); f1('aspect', W / H); f1('night', night ? 1 : 0); f1('gold', gold ? 1 : 0); f1('wave', wave); f1('still', am); f1('force', force.v); f1('scale', (rad.v / (OUT * px())) * z);
    gl.uniform2f(U.shift, (dx / W) * 2 - 1, 1 - (dy / H) * 2); gl.uniform2f(U.ptr, ptr.sx, ptr.sy); gl.uniform2f(U.tilt, tx.v + Math.sin(clockT * 0.31) * 0.1 * am, ty.v - 0.12 + Math.cos(clockT * 0.27) * 0.08 * am); gl.uniform3f(U.prog, ...PR.map((p) => Math.min(1, Math.max(0, p.v)))); gl.uniform3f(U.hov, ...H3.map((h) => h.v)); gl.uniform3f(U.ground, ...g);
    gl.uniform3fv(U['col'], tiers.flatMap((t) => rgb(t.color).map((v) => (night ? v : v * 0.93)))); gl.uniform4fv(U['pose'], SPEC.flatMap((s) => [s.r, s.z, s.rx, s.ry])); gl.drawArraysInstanced(gl.TRIANGLES, 0, mesh.length / 6, TOT);
  }
  function loop(n) { if (!alive) return; requestAnimationFrame(loop); if (!vis || document.hidden) { last = n; return; } const dt = Math.min(0.05, (n - last) / 1000); last = n; if (reduced && !dirty) return; dirty = false; draw(reduced ? 0.5 : dt); if (reduced && Math.abs(open.v - open.t) > 0.01) dirty = true; }
  const move = (e) => { if (reduced) return; const r = canvas.getBoundingClientRect(); const x = ((e.clientX - r.left) / r.width) * 2 - 1, y = 1 - ((e.clientY - r.top) / r.height) * 2; const inside = Math.abs(x) < 1 && Math.abs(y) < 1; if (!ptr.on) { ptr.sx = x; ptr.sy = y; } ptr.on = true; ptr.x = x; ptr.y = y; force.t = inside ? 1 : 0; tx.t = x * 0.22; ty.t = -y * 0.16; }; const leave = () => { force.t = 0; ptr.on = false; };
  addEventListener('pointermove', move, { passive: true }); document.addEventListener('pointerleave', leave); const lift = (e) => e.pointerType === 'touch' && setTimeout(leave, 250); addEventListener('pointerup', lift); addEventListener('pointercancel', lift); const ro = new ResizeObserver(resize); ro.observe(canvas); resize(); requestAnimationFrame(loop);
  return {
    get isOpen() { return open.t === 1; },
    charge() { chargeT = 1; }, // wind up
    open() { chargeT = 0; charge.t = 0; open.t = 1; burst.s = gold ? 17 : 12; }, layout: () => layout(reduced), gild() { gold = true; dirty = true; },
    progress(i, p) { PR[i].t = p; dirty = true; }, hover(i) { if (hov === i) return; hov = i; H3.forEach((h, j) => { h.t = j === i ? 1 : 0; }); dirty = true; }, theme(g, n) { ground = g; night = n; dirty = true; },
    hit(x, y) { const c = canvas.getBoundingClientRect(); const d = Math.hypot(x - c.left - cx.v, y - c.top - cy.v) / rad.v; if (!open.t) return d < 1.02 ? 'plus' : null; return d < 0.53 ? 2 : d < 0.76 ? 1 : d < 1.04 ? 0 : null; },
    points: () => tiers.map(() => ({ cx: cx.v, cy: cy.v })), nudge() { if (reduced) return; burst.s = 3.2; wave = 0; }, wave() { if (!reduced) wave = 0; }, dive(i) { hov = i; return reduced ? Promise.resolve() : new Promise((done) => { dive = { i, t: 0, done }; }); }, visible(v) { vis = v; },
    destroy() { alive = false; removeEventListener('pointermove', move); removeEventListener('pointerup', lift); removeEventListener('pointercancel', lift); document.removeEventListener('pointerleave', leave); ro.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
