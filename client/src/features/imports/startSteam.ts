// The steam behind Add recipe: one WebGL fragment shader, no library. Noise bent by noise, so it
// curls and never visibly loops. Drawn small and stretched (steam is blurry anyway), 30 times a
// second, stopped while the tab is hidden. It slows down and settles into a still frame, as what
// moves for over 5 seconds needs a way to stop it (WCAG 2.2.2). With reduced motion, one still frame.
const VERTEX = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
const FRAGMENT = `precision highp float;
uniform sampler2D n;   // 64x64 random greys, made once
uniform vec2 px,size;  // the canvas in its own pixels, and in CSS pixels
uniform float t,a;     // time, strongest alpha
// N: smooth noise. F: three sizes of it, added up.
float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture2D(n,(i+f+.5)/64.).r;}
float F(vec2 p){return N(p)*.55+N(p*2.03+7.3)*.29+N(p*4.1+3.1)*.16;}
void main(){
  vec2 p=gl_FragCoord.xy/px*size;
  vec2 q=p/vec2(210.,430.);  // taller than wide, so it reads as rising
  q.y-=t*.16;
  vec2 w=vec2(F(q*1.1+vec2(0.,-t*.05)),F(q*1.1+vec2(5.2,1.3)))-.5;
  q+=w*vec2(1.7,.8);         // the curl
  float body=smoothstep(.42,.95,F(q*1.15+vec2(t*.02,-t*.05)));
  float wisp=pow(1.-abs(2.*F(q*1.9+11.)-1.),3.);
  float d=body*.75+wisp*body*1.3+wisp*.07;
  float m=1.-smoothstep(.15,.95,p.y/size.y+w.x*.25);  // thins out towards the top
  float o=(1.-exp(-1.5*d*m))*a;
  o+=(texture2D(n,gl_FragCoord.xy/64.).r-.5)/255.*step(.002,o);  // hides banding
  gl_FragColor=vec4(vec3(o),o);  // white, premultiplied
}`;

// Of its size on the page.
const SCALE = 0.35;
// 30 a second, less 4 ms: a frame that comes slightly early isn't skipped.
const FRAME_MS = 1000 / 30 - 4;
// How long it moves, its fade in included: just under the 5 seconds.
const SETTLE_MS = 4800;
// "Soft": the strongest the steam gets, per theme. Dark, any stronger and the paste box's red error
// over the thickest of it would fail AA (4.57:1 here).
const ALPHA = { light: 0.92, dark: 0.125 };

// Puts a canvas in the host and runs until the returned function is called. The canvas is made
// here, not by React, so an effect that runs twice (StrictMode) gets a fresh context each time.
// Without WebGL it does nothing: the page is just plain.
export function startSteam(host: HTMLElement, dark: boolean): () => void {
  const canvas = document.createElement("canvas");
  // Fades in, so it doesn't jump onto the page.
  canvas.className =
    "block size-full motion-safe:transition-opacity motion-safe:duration-2000 motion-safe:starting:opacity-0";
  const gl = canvas.getContext("webgl", {
    antialias: false,
    depth: false,
    powerPreference: "low-power",
  });
  const program = gl?.createProgram();
  if (!gl || !program) return () => undefined;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return () => undefined;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return () => undefined;
  gl.useProgram(program);
  host.append(canvas);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  const greys = Uint8Array.from({ length: 64 * 64 }, () => Math.random() * 256);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 64, 64, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, greys);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  const px = gl.getUniformLocation(program, "px");
  const size = gl.getUniformLocation(program, "size");
  const t = gl.getUniformLocation(program, "t");
  gl.uniform1f(gl.getUniformLocation(program, "a"), dark ? ALPHA.dark : ALPHA.light);

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let time = 40;
  let moved = 0; // how long it has moved so far, in ms
  let last = 0;
  let frame = 0;

  const draw = () => {
    const { clientWidth, clientHeight } = canvas;
    const width = Math.max(1, Math.round(clientWidth * SCALE));
    const height = Math.max(1, Math.round(clientHeight * SCALE));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
    gl.uniform2f(px, width, height);
    gl.uniform2f(size, clientWidth, clientHeight);
    gl.uniform1f(t, time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  function loop(now: number) {
    if (moved < SETTLE_MS) frame = requestAnimationFrame(loop);
    if (now - last < FRAME_MS) return;
    moved = Math.min(moved + now - last, SETTLE_MS);
    time += ((now - last) / 1000) * (1 - moved / SETTLE_MS);
    last = now;
    draw();
  }
  function update() {
    cancelAnimationFrame(frame);
    draw();
    // The time it wasn't moving (the tab hidden) doesn't count.
    last = performance.now();
    if (!still.matches && !document.hidden) frame = requestAnimationFrame(loop);
  }

  // Draws the first frame too, and the still one again when the window changes size.
  const resized = new ResizeObserver(update);
  resized.observe(canvas);
  document.addEventListener("visibilitychange", update);
  still.addEventListener("change", update);
  return () => {
    cancelAnimationFrame(frame);
    resized.disconnect();
    document.removeEventListener("visibilitychange", update);
    still.removeEventListener("change", update);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    canvas.remove();
  };
}
