var e=[[0,0,1],[.95,.35,.6],[-.85,.3,.55],[.5,-.75,.65],[-.6,-.6,.5],[.15,1,.42]],t=.02,n=.85,r=.01,i=.15;function a(){return e.map(([e,t,n],r)=>({hx:e,hy:t,r:n,phase:r*1.7,ox:0,oy:0,vx:0,vy:0}))}function o(e){return{cx:e*(e>1?.66:.5),cy:.52,size:.2*Math.min(1,e*.9)}}function s(e,t,n){return e.map(e=>({x:t.cx+t.size*(e.hx+.22*Math.sin(n*.35+e.phase))+e.ox,y:t.cy+t.size*(e.hy+.22*Math.cos(n*.28+e.phase*1.3))+e.oy,r:t.size*e.r}))}function c(e,t,n,a,o,c,l){let u=Math.hypot(c,l);s(e,t,n).forEach((t,n)=>{let s=t.x-a,d=t.y-o,f=Math.hypot(s,d),p=t.r+i;if(f>=p)return;let m=(1-f/p)**2,h=8e-4+u*.12,g=e[n];g.vx+=(f>1e-6?s/f:0)*h*m+c*.1*m,g.vy+=(f>1e-6?d/f:0)*h*m+l*.1*m;let _=Math.hypot(g.vx,g.vy);_>r&&(g.vx*=r/_,g.vy*=r/_)})}function l(e){let r=0;for(let i of e)i.vx=(i.vx-i.ox*t)*n,i.vy=(i.vy-i.oy*t)*n,i.ox+=i.vx,i.oy+=i.vy,r+=Math.abs(i.ox)+Math.abs(i.oy)+Math.abs(i.vx)+Math.abs(i.vy);return r}var u=1.3,d=.55;function f(e){let t=e*2.3/2;return{xMin:-t,xMax:t,zMax:2.3/d}}function p(e,t,n){let r=t/(2.3-u*t),i=1+u*r;return{x:(e-.5)*n*i,z:r*2.3/d}}function m(e,t,n){return{u:(t-e.xMin)/(e.xMax-e.xMin),v:n/e.zMax}}var h=u.toFixed(4),g=d.toFixed(4),_=`#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`,v=`#version 300 es
precision highp float;
uniform sampler2D uState;
uniform vec2 uCenter;
uniform vec2 uWorldSize;
uniform float uRadius;
uniform float uRadial;
uniform vec2 uMove;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec4 s = texture(uState, vUv);
  vec2 d = (vUv - uCenter) * uWorldSize;
  float dist = length(d);
  float f = max(0.0, 1.0 - dist / uRadius);
  f = f * f * (3.0 - 2.0 * f);
  vec2 away = dist > 1e-5 ? d / dist : vec2(0.0);
  s.ba += f * (away * uRadial + uMove);
  outColor = s;
}`,y=`#version 300 es
precision highp float;
uniform sampler2D uState;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 outColor;
const float STIFFNESS = 0.035;
const float COUPLING = 0.45;
const float DAMPING = 0.94;
void main() {
  vec4 s = texture(uState, vUv);
  vec2 avg = (
    texture(uState, vUv + vec2(uTexel.x, 0.0)).rg +
    texture(uState, vUv - vec2(uTexel.x, 0.0)).rg +
    texture(uState, vUv + vec2(0.0, uTexel.y)).rg +
    texture(uState, vUv - vec2(0.0, uTexel.y)).rg
  ) * 0.25;
  vec2 v = s.ba + (avg - s.rg) * COUPLING - s.rg * STIFFNESS;
  v *= DAMPING;
  outColor = vec4(s.rg + v, v);
}`,b=`#version 300 es
precision highp float;
uniform sampler2D uState;
uniform sampler2D uScene;
uniform vec2 uTexel;
uniform vec4 uPlane; // xMin, xMax, zMax, aspect
uniform float uShade;
uniform float uSpec;
uniform float uSheen;
uniform float uIntro;
uniform vec3 uSky;
uniform vec3 uBg;
uniform vec3 uTint;
uniform float uBlob;
uniform vec4 uLobes[6]; // x, y, radius in hero heights (y from the bottom)
in vec2 vUv;
out vec4 outColor;

const float P = ${h};
const float Q = ${g};

// Same mapping as src/lib/perspective.ts.
float depthOf(float sy) { return sy / (1.0 + P - P * sy); }
vec2 screenToWorld(vec2 s) {
  float z = depthOf(s.y);
  return vec2((s.x - 0.5) * uPlane.w * (1.0 + P * z), z * (1.0 + P) / Q);
}
vec2 worldToTex(vec2 w) {
  return vec2((w.x - uPlane.x) / (uPlane.y - uPlane.x), w.y / uPlane.z);
}

// Smooth union: lobes melt into each other instead of overlapping.
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
// Rises steeply at the edge and flattens smoothly towards the middle (no plateau edge).
float blobHeight(float f) { return 1.0 - exp(min(f, 0.0) / 0.07); }
float blobField(vec2 p) {
  float d = 1e5;
  for (int i = 0; i < 6; i++) d = smin(d, length(p - uLobes[i].xy) - uLobes[i].z, 0.12);
  return d;
}

void main() {
  vec2 s = vUv;
  vec2 w = screenToWorld(s);
  vec2 t = worldToTex(w);
  float depth = 1.0 + P * depthOf(s.y);

  vec2 disp = texture(uState, t).rg;
  // World displacement to screen offset; far away it moves less on screen.
  vec2 offset = -vec2(disp.x / (uPlane.w * depth), disp.y * Q / (depth * depth));
  vec3 n = normalize(vec3(disp * 5.0, 1.0));

  vec3 col = texture(uScene, s + offset).rgb;
  // 1 on plain background, 0 on the headline, so text keeps its full contrast.
  float water = 1.0 - smoothstep(0.02, 0.12, distance(col, uBg));

  // The blob sits behind the text and is bent by the same surface.
  vec2 bp = vec2((s.x + offset.x) * uPlane.w, s.y + offset.y);
  float f = blobField(bp);
  // Shade it as a dome whose height rises from the edge inwards. Using the
  // height (not the raw distance) keeps the normal smooth where lobes merge.
  float e = 0.01;
  float h = blobHeight(f);
  vec2 dh = vec2(blobHeight(blobField(bp + vec2(e, 0.0))) - h, blobHeight(blobField(bp + vec2(0.0, e))) - h) / e;
  vec3 nb = normalize(vec3(-dh * 0.06, 1.0));
  vec3 blobLight = normalize(vec3(-0.5, 0.7, 1.0));
  vec3 blob = mix(uBg, uTint, uBlob) * (0.94 + 0.12 * dot(nb, blobLight));
  blob += pow(max(0.0, dot(reflect(-blobLight, nb), vec3(0.0, 0.0, 1.0))), 16.0) * uSpec * 0.45;
  float blobMask = (1.0 - smoothstep(-0.008, 0.008, f)) * step(0.001, uBlob);
  col = mix(col, blob, blobMask * water * uIntro);

  vec3 light = normalize(vec3(-0.5, 0.7, 1.0));
  col *= 1.0 + (dot(n, light) - light.z) * uShade;
  col += pow(max(0.0, dot(reflect(-light, n), vec3(0.0, 0.0, 1.0))), 60.0) * uSpec;

  // Water reflects more of the sky the flatter we look at it.
  col = mix(col, uSky, uSheen * pow(s.y, 2.5) * water * uIntro);

  outColor = vec4(col, 1.0);
}`,x=4e3,S=900,C=1e3/30,w=1e3/60,T=3,E=640;function D(e,t){let n=e.createProgram();for(let[r,i]of[[e.VERTEX_SHADER,_],[e.FRAGMENT_SHADER,t]]){let t=e.createShader(r);if(e.shaderSource(t,i),e.compileShader(t),!e.getShaderParameter(t,e.COMPILE_STATUS))throw Error(`Surface shader failed to compile: ${e.getShaderInfoLog(t)}`);e.attachShader(n,t)}if(e.bindAttribLocation(n,0,`aPos`),e.linkProgram(n),!e.getProgramParameter(n,e.LINK_STATUS))throw Error(`Surface program failed to link: ${e.getProgramInfoLog(n)}`);return n}function O(e,t,n){let r={};for(let i of n)r[i]=e.getUniformLocation(t,i);return r}function k(e){let t=e.getContext(`webgl2`,{antialias:!1,alpha:!1,powerPreference:`low-power`});if(!t||!t.getExtension(`EXT_color_buffer_float`)&&!t.getExtension(`EXT_color_buffer_half_float`))return null;let n={push:D(t,v),update:D(t,y),render:D(t,b)},r={push:O(t,n.push,[`uState`,`uCenter`,`uWorldSize`,`uRadius`,`uRadial`,`uMove`]),update:O(t,n.update,[`uState`,`uTexel`]),render:O(t,n.render,[`uState`,`uScene`,`uTexel`,`uPlane`,`uShade`,`uSpec`,`uSheen`,`uIntro`,`uSky`,`uBg`,`uTint`,`uBlob`,`uLobes`])},i=t.createBuffer();t.bindBuffer(t.ARRAY_BUFFER,i),t.bufferData(t.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),t.STATIC_DRAW),t.enableVertexAttribArray(0),t.vertexAttribPointer(0,2,t.FLOAT,!1,0,0);function u(){let e=t.createTexture();return t.bindTexture(t.TEXTURE_2D,e),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),e}let d=u(),h=1,g=f(1),_=2,k=2,A=[],j={shade:.3,spec:.2,sheen:.5,skyColor:[1,1,1],bgColor:[1,1,1],blob:0,tintColor:[0,0,0]},M=[],N=0,P=!0,F=performance.now(),I=F,L=0,R=0,z=0,B=0,V=a(),H=new Float32Array(24),U=e=>e/1e3;function W(){for(let e of A)t.deleteTexture(e.tex),t.deleteFramebuffer(e.fbo);A=[0,1].map(()=>{let e=u();t.texImage2D(t.TEXTURE_2D,0,t.RGBA16F,_,k,0,t.RGBA,t.HALF_FLOAT,null);let n=t.createFramebuffer();if(t.bindFramebuffer(t.FRAMEBUFFER,n),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,e,0),t.checkFramebufferStatus(t.FRAMEBUFFER)!==t.FRAMEBUFFER_COMPLETE)throw Error(`Surface: float framebuffer not supported`);return t.clearColor(0,0,0,0),t.clear(t.COLOR_BUFFER_BIT),{tex:e,fbo:n}}),t.bindFramebuffer(t.FRAMEBUFFER,null)}function G(e,n,r){t.useProgram(e),t.bindFramebuffer(t.FRAMEBUFFER,A[1].fbo),t.viewport(0,0,_,k),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,A[0].tex),t.uniform1i(n,0),r(),t.drawArrays(t.TRIANGLE_STRIP,0,4),A=[A[1],A[0]]}function K(){let e=g.xMax-g.xMin;for(let i of M.splice(0))G(n.push,r.push.uState,()=>{t.uniform2f(r.push.uCenter,i.u,i.v),t.uniform2f(r.push.uWorldSize,e,g.zMax),t.uniform1f(r.push.uRadius,i.radius),t.uniform1f(r.push.uRadial,i.radial),t.uniform2f(r.push.uMove,i.mx,i.mz)});G(n.update,r.update.uState,()=>{t.uniform2f(r.update.uTexel,1/_,1/k)})}function q(i){let a=r.render;t.useProgram(n.render),t.bindFramebuffer(t.FRAMEBUFFER,null),t.viewport(0,0,e.width,e.height),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,A[0].tex),t.activeTexture(t.TEXTURE1),t.bindTexture(t.TEXTURE_2D,d),t.uniform1i(a.uState,0),t.uniform1i(a.uScene,1),t.uniform2f(a.uTexel,1/_,1/k),t.uniform4f(a.uPlane,g.xMin,g.xMax,g.zMax,h),t.uniform1f(a.uShade,j.shade),t.uniform1f(a.uSpec,j.spec),t.uniform1f(a.uSheen,j.sheen),t.uniform1f(a.uIntro,Math.min(1,(i-F)/S)),t.uniform3f(a.uSky,...j.skyColor),t.uniform3f(a.uBg,...j.bgColor),t.uniform3f(a.uTint,...j.tintColor),t.uniform1f(a.uBlob,j.blob),s(V,o(h),U(i)).forEach((e,t)=>{H.set([e.x,e.y,e.r,0],t*4)}),t.uniform4fv(a.uLobes,H),t.drawArrays(t.TRIANGLE_STRIP,0,4),L=i}function J(e){if(N=0,!P)return;z+=R?Math.min(e-R,100):w,R=e;for(let e=0;z>=w&&e<4;e++,z-=w)B=l(V);z=Math.min(z,w);let t=e-I<x||e-F<S,n=t||B>1e-4;t&&K(),(n||e-L>=C)&&q(e),(n||j.blob>0)&&(N=requestAnimationFrame(J))}function Y(){I=performance.now(),R=0,!N&&P&&(N=requestAnimationFrame(J))}function X(e,t){let n=p(e,1-t,h);return{w:n,t:m(g,n.x,n.z)}}return{resize(t,n,r){e.width=Math.max(1,Math.round(t*r)),e.height=Math.max(1,Math.round(n*r)),h=t/n,g=f(h);let i=n/T,a=Math.min(1,E/(Math.max(g.xMax-g.xMin,g.zMax)*i));_=Math.max(2,Math.round((g.xMax-g.xMin)*i*a)),k=Math.max(2,Math.round(g.zMax*i*a)),W(),F=performance.now(),Y()},setScene(e){t.bindTexture(t.TEXTURE_2D,d),t.pixelStorei(t.UNPACK_FLIP_Y_WEBGL,!0),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,t.RGBA,t.UNSIGNED_BYTE,e),t.pixelStorei(t.UNPACK_FLIP_Y_WEBGL,!1)},setSettings(e){j=e,Y()},setVisible(e){P=e,R=0,P&&!N&&(N=requestAnimationFrame(J))},move(e,t,n,r){let{w:i,t:a}=X(e,t),s=p(n,1-r,h),l=i.x-s.x,u=i.z-s.z,d=Math.hypot(l,u),f=U(performance.now());if(c(V,o(h),f,e*h,1-t,(e-n)*h,r-t),M.length>=8)return Y();M.push({u:a.u,v:a.v,radius:.24,radial:Math.min(d*.04,.0012),mx:l*.025,mz:u*.025}),Y()},press(e,t){let{t:n}=X(e,t);c(V,o(h),U(performance.now()),e*h,1-t,0,0),M.push({u:n.u,v:n.v,radius:.28,radial:.004,mx:0,mz:0}),Y()},renderOnce(){q(performance.now())},destroy(){N&&cancelAnimationFrame(N),N=0,t.getExtension(`WEBGL_lose_context`)?.loseContext()}}}function A(e,t,n,r){let i=t.getBoundingClientRect();e.width=Math.max(1,Math.round(i.width*r)),e.height=Math.max(1,Math.round(i.height*r));let a=e.getContext(`2d`);if(!a)throw Error(`Ripple scene: 2D canvas not available`);a.setTransform(r,0,0,r,0,0),a.fillStyle=getComputedStyle(t).backgroundColor,a.fillRect(0,0,i.width,i.height);let o=document.createRange(),s=document.createTreeWalker(n,NodeFilter.SHOW_TEXT);for(let e=s.nextNode();e;e=s.nextNode()){let t=getComputedStyle(e.parentElement);a.font=`${t.fontStyle} ${t.fontWeight} ${t.fontSize} ${t.fontFamily}`,a.letterSpacing=t.letterSpacing===`normal`?`0px`:t.letterSpacing,a.fillStyle=t.color;for(let t of e.data.matchAll(/\S+/g)){o.setStart(e,t.index),o.setEnd(e,t.index+t[0].length);let n=o.getBoundingClientRect(),r=a.measureText(t[0]).fontBoundingBoxAscent;a.fillText(t[0],n.left-i.left,n.top-i.top+r)}}}var j=document.querySelector(`[data-hero]`),M=j.querySelector(`[data-hero-title]`),N=j.querySelector(`.hero__canvas`),P=document.documentElement,F=matchMedia(`(prefers-reduced-motion: reduce)`);if(!F.matches){let e=null;try{e=k(N)}catch(e){console.warn(`Hero effect disabled:`,e)}e&&z(e)}var I=document.createElement(`canvas`).getContext(`2d`);function L(e){I.fillStyle=`#000`,I.fillStyle=e;let t=String(I.fillStyle);return t.startsWith(`#`)?[1,3,5].map(e=>parseInt(t.slice(e,e+2),16)/255):[0,0,0]}function R(){let e=getComputedStyle(P),t=t=>e.getPropertyValue(t).trim(),n=e=>parseFloat(t(e))||0;return{shade:n(`--surface-shade`),spec:n(`--surface-spec`),sheen:n(`--surface-sheen`),skyColor:L(t(`--color-surface`)),bgColor:L(t(`--color-bg`)),blob:n(`--surface-blob`),tintColor:L(t(`--color-highlight`))}}function z(e){let t=document.createElement(`canvas`),n=!1;function r(){n=!1;let r=j.getBoundingClientRect(),i=Math.min(window.devicePixelRatio||1,2);j.classList.remove(`is-live`),A(t,j,M,i),e.resize(r.width,r.height,i),e.setSettings(R()),e.setScene(t),e.renderOnce(),j.classList.add(`is-live`)}function i(){n||(n=!0,requestAnimationFrame(()=>document.fonts.ready.then(r)))}document.fonts.ready.then(()=>{r(),new ResizeObserver(i).observe(j),new MutationObserver(i).observe(P,{attributes:!0,attributeFilter:[`data-theme`]}),new IntersectionObserver(([t])=>e.setVisible(t.isIntersecting)).observe(j)}),F.addEventListener(`change`,()=>{F.matches&&(e.destroy(),j.classList.remove(`is-live`))});let a=null;function o(e){let t=j.getBoundingClientRect();return{x:(e.clientX-t.left)/t.width,y:(e.clientY-t.top)/t.height}}j.addEventListener(`pointermove`,t=>{if(!j.classList.contains(`is-live`))return;let n=o(t);e.move(n.x,n.y,a?.x??n.x,a?.y??n.y),a=n}),j.addEventListener(`pointerleave`,()=>a=null),j.addEventListener(`pointerdown`,t=>{if(!j.classList.contains(`is-live`))return;let n=o(t);e.press(n.x,n.y)})}