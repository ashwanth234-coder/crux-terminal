/**
 * The metal X of the home page, drawn live: a few hundred triangles and one small shader, no 3D library. Four arms (the
 * mark's own outline, bevelled) lit by the same studio panels as the still pictures. `apart` pulls the arms out along
 * their diagonals: 0 is the whole mark. The stills x-hero-3 / x-hero-apart are this same drawing, so the swap can't be seen.
 */
export type MetalX = { size: (w: number, h: number) => void; draw: (pitch: number, yaw: number, apart: number) => void };

/** The pose of the stills. */
export const REST = { pitch: -0.5, yaw: 0.55, roll: 0.12 };
/** How far the arms wait from the centre before they join. */
export const APART = 2;

type V2 = [number, number];
// The top-left arm, centred on the mark's middle (Logo's CRUX_MARK_PATH). The two cut edges meet the next arms: no bevel.
const ARM: V2[] = [[-10, -10], [-6, -10], [0, -4], [0, -2.2], [-2.2, 0], [-4, 0], [-10, -6]];
const CUT = [false, false, true, false, true, false, false];
const HALF = 2.12;
const BEVEL = 0.42;
const INSET = 0.34;
const STEPS = 10;

/** Corners after moving each edge inwards by d (cut edges stay), so bevels meet in clean mitres. */
function inset(d: number): V2[] {
  const n = ARM.length;
  const line = (i: number) => {
    const [a, b] = [ARM[i], ARM[(i + 1) % n]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = (b[1] - a[1]) / len;
    const ny = -(b[0] - a[0]) / len;
    return [nx, ny, nx * a[0] + ny * a[1] - (CUT[i] ? 0 : d)];
  };
  return ARM.map((_, i) => {
    const [a, b, c] = line((i + n - 1) % n);
    const [e, f, g] = line(i);
    const det = a * f - b * e;
    return [(c * f - b * g) / det, (a * g - c * e) / det];
  });
}

/** Triangles as x y z, normal, arm direction. */
export function buildMetalX(): Float32Array {
  const out: number[] = [];
  const n = ARM.length;
  // From the front face, round the bevel, down the wall and round the back.
  const rings: { d: number; z: number; tilt: number }[] = [];
  for (let k = 0; k <= STEPS; k++) {
    const t = ((k / STEPS) * Math.PI) / 2;
    rings.push({ d: INSET * (1 - Math.sin(t)), z: HALF - BEVEL * (1 - Math.cos(t)), tilt: t });
  }
  for (let k = STEPS; k >= 0; k--) rings.push({ d: rings[k].d, z: -rings[k].z, tilt: Math.PI - rings[k].tilt });
  const loops = rings.map((r) => inset(r.d));
  for (let q = 0; q < 4; q++) {
    const c = [1, 0, -1, 0][q];
    const s = [0, 1, 0, -1][q];
    const dir: V2 = [-c + s, -s - c];
    const put = (p: V2, z: number, nx: number, ny: number, nz: number) => out.push(p[0] * c - p[1] * s, p[0] * s + p[1] * c, z, nx * c - ny * s, nx * s + ny * c, nz, dir[0], dir[1]);
    const front = loops[0];
    for (let i = 1; i < n - 1; i++) {
      for (const p of [front[0], front[i], front[i + 1]]) put(p, HALF, 0, 0, 1);
      for (const p of [front[0], front[i + 1], front[i]]) put(p, -HALF, 0, 0, -1);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const len = Math.hypot(ARM[j][0] - ARM[i][0], ARM[j][1] - ARM[i][1]);
      const nx = (ARM[j][1] - ARM[i][1]) / len;
      const ny = -(ARM[j][0] - ARM[i][0]) / len;
      for (let k = 0; k < rings.length - 1; k++) {
        const at = (r: number, v: number) => {
          const tilt = CUT[i] ? Math.PI / 2 : rings[r].tilt;
          put(loops[r][v], rings[r].z, nx * Math.sin(tilt), ny * Math.sin(tilt), Math.cos(tilt));
        };
        at(k, i); at(k + 1, i); at(k + 1, j);
        at(k, i); at(k + 1, j); at(k, j);
      }
    }
  }
  return new Float32Array(out);
}

const VERT = `attribute vec3 p;attribute vec3 n;attribute vec2 a;uniform mat3 r;uniform float d,s;varying vec3 P,N;
void main(){P=r*vec3(p.xy+a*d,p.z);N=r*n;float f=1./tan(radians(12.5));gl_Position=vec4(P.x*f/s,P.y*f,((66.-P.z)*140.-8000.)/60.,66.-P.z);}`;

// Reflections of five softboxes, each blurred by the brushed metal, worked out per pixel (no reflection map, so no blocks).
const FRAG = `precision highp float;varying vec3 P,N;
float box(vec3 r,vec3 c,vec2 h){vec3 w=normalize(c),u=normalize(cross(abs(w.y)>.99?vec3(0,0,1):vec3(0,1,0),w)),v=cross(w,u);
float k=dot(r,w);if(k<=.02)return 0.;vec3 q=r*(dot(c-P/3.2,w)/k)-c;float b=length(c)*.42/k;vec2 e=vec2(abs(dot(q,u)),abs(dot(q,v)));
vec2 g=smoothstep(h+b,h-b,e)*min(vec2(1),h*1.6/b);return g.x*g.y;}
void main(){vec3 n=normalize(N),v=normalize(vec3(0,0,66)-P),r=reflect(-v,n);float nv=max(dot(n,v),0.);
vec3 L=vec3(.09);
L+=3.2*box(r,vec3(-3,9,9),vec2(7,4));L+=5.*box(r,vec3(-11,1,5),vec2(1.5,7));L+=7.*vec3(1,.79,.66)*box(r,vec3(10,0,3),vec2(.6,6));
L+=1.6*vec3(1,.43,.21)*box(r,vec3(0,-9,4),vec2(7,1));L+=.9*box(r,vec3(7,-2,12),vec2(4.5));
vec3 l=normalize(vec3(-6,12,14)),h=normalize(l+v);float nh=max(dot(n,h),0.),A=.0168,D=A/(3.1416*pow(nh*nh*(A-1.)+1.,2.));
L+=1.6*D*.25*max(dot(n,l),0.);
vec3 F=vec3(1.,.133,.007);F+=(1.-F)*pow(1.-nv,5.)*.15;vec3 c=L*F*1.75;
float x=min(c.r,min(c.g,c.b)),o=x<.08?x-6.25*x*x:.04;c-=o;float m=max(c.r,max(c.g,c.b));
if(m>.76){float e=1.-.0576/(m+.24-.76);c*=e/m;c=mix(vec3(e),c,1./(.15*(m-e)+1.));}
c=mix(c*12.92,1.055*pow(max(c,vec3(.0031)),vec3(.41667))-.055,step(.0031,c));
c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;gl_FragColor=vec4(c,1);}`;

/** null when the browser can't draw it: the still stays. */
export function createMetalX(canvas: HTMLCanvasElement): MetalX | null {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, powerPreference: "low-power" });
  if (!gl) return null;
  const program = gl.createProgram()!;
  for (const [kind, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const sh = gl.createShader(kind)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(program, sh);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const mesh = buildMetalX();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
  for (const [name, size, offset] of [["p", 3, 0], ["n", 3, 12], ["a", 2, 24]] as const) {
    const at = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 32, offset);
  }
  gl.enable(gl.DEPTH_TEST);
  const [uR, uD, uS] = ["r", "d", "s"].map((u) => gl.getUniformLocation(program, u));
  return {
    size(w, h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform1f(uS, w / h);
    },
    draw(pitch, yaw, apart) {
      const [a, b, c, d, e, f] = [Math.cos(pitch), Math.sin(pitch), Math.cos(yaw), Math.sin(yaw), Math.cos(REST.roll), Math.sin(REST.roll)];
      // Rx · Ry · Rz, by columns.
      gl.uniformMatrix3fv(uR, false, [c * e, a * f + b * d * e, b * f - a * d * e, -c * f, a * e - b * d * f, b * e + a * d * f, d, -b * c, a * c]);
      gl.uniform1f(uD, apart);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 8);
    },
  };
}
