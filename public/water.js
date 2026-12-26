// The water is one shader over the whole picture. It gets a painting of everything
// below the surface, bends it with the ripples and puts light on top.

const RIPPLES = 8;

const CORNERS = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`;

const WATER = `#version 300 es
precision highp float;
uniform sampler2D below;
uniform vec2 size;
uniform vec3 view;
uniform float time;
uniform vec3 ripples[${RIPPLES}];
uniform float strengths[${RIPPLES}];
out vec4 result;

// Two random numbers for every whole place. Integers, so all graphics cards agree.
vec2 speck(vec2 cell) {
  uvec2 q = uvec2(ivec2(cell)) * uvec2(1597334673u, 3812015801u);
  uint n = q.x ^ q.y;
  return vec2(uvec2(n * 1597334673u, n * 3812015801u) >> 8u) / 16777215.0;
}

float noise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = p - cell;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(speck(cell).x, speck(cell + vec2(1, 0)).x, f.x), mix(speck(cell + vec2(0, 1)).x, speck(cell + vec2(1, 1)).x, f.x), f.y);
}

// Sunlight that falls through waves draws a net. Every knot wanders around in its
// own cell, and the lines run where two knots are equally far away.
float net(vec2 p) {
  p += 0.75 * vec2(noise(p * 0.8 + time * 0.10), noise(p * 0.8 + 40.0 - time * 0.08));
  p += 0.16 * vec2(noise(p * 3.1 - time * 0.14), noise(p * 3.1 + 70.0 + time * 0.12));
  vec2 cell = floor(p);
  float near = 9.0;
  float next = 9.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 other = cell + vec2(x, y);
      vec2 knot = other + 0.5 + 0.38 * sin(time * 0.32 + 6.28 * speck(other));
      float far = distance(p, knot);
      if (far < near) { next = near; near = far; } else next = min(next, far);
    }
  }
  float wide = 0.05 + 0.26 * noise(p * 1.1 + 9.0);
  float line = 1.0 - smoothstep(0.0, wide, next - near);
  // It comes and goes in patches.
  return line * line * smoothstep(0.28, 0.85, noise(p * 0.42 + vec2(5.0 - time * 0.04, time * 0.03)));
}

void main() {
  vec2 screen = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec2 world = (screen - size * 0.5) / view.z + view.xy;

  vec2 push = 1.3 * vec2(sin(world.y * 0.021 + time * 0.8), cos(world.x * 0.018 + time * 0.7));
  float crest = 0.0;
  for (int i = 0; i < ${RIPPLES}; i++) {
    if (strengths[i] == 0.0) continue;
    vec2 away = world - ripples[i].xy;
    float far = length(away) + 0.001;
    float age = ripples[i].z;
    float ring = far - age * 120.0;
    float wide = 16.0 + age * 20.0;
    float wave = strengths[i] * exp(-ring * ring / (wide * wide)) * exp(-age * 1.5) * smoothstep(0.0, 0.12, age);
    push += away / far * sin(ring * 0.2) * wave * 13.0;
    crest += cos(ring * 0.2 + 0.6) * wave * dot(away / far, vec2(-0.6, -0.8));
  }

  // Printed by hand: dark at the top, lighter toward you, with the grain of the wood.
  float down = screen.y / size.y + 0.05 * (noise(world * 0.004) - 0.5);
  vec3 color = mix(vec3(0.050, 0.150, 0.245), vec3(0.075, 0.275, 0.375), smoothstep(0.0, 0.55, down));
  color = mix(color, vec3(0.135, 0.400, 0.450), smoothstep(0.45, 1.1, down));
  float grain = noise(vec2(screen.x / size.y * 5.0, screen.y / size.y * 330.0));
  color *= 0.955 + 0.09 * grain;
  color *= 0.90 + 0.18 * noise(world * 0.011 + 3.0);

  vec4 things = texture(below, (screen + push * view.z) / size);
  float light = net((world + push * 2.0) * 0.0078);
  color += light * vec3(0.10, 0.19, 0.18) * (1.0 - 0.6 * things.a);
  color = color * (1.0 - things.a) + things.rgb;
  color += light * vec3(0.12, 0.12, 0.08) * things.a;
  color += max(crest, 0.0) * vec3(0.36, 0.42, 0.40) - max(-crest, 0.0) * vec3(0.10, 0.10, 0.08);

  vec2 edge = screen / size - 0.5;
  color *= 1.0 - 0.55 * dot(edge, edge);
  result = vec4(color, 1.0);
}`;

export function createWater(canvas, onReturn) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!gl) return null;

  const ripples = [];
  let places = setUp(gl);
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    places = null;
    canvas.hidden = true;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    places = setUp(gl);
    canvas.hidden = !places;
    onReturn();
  });

  return {
    get works() {
      return Boolean(places);
    },

    // A ring that spreads from a place in the pond.
    ripple(x, y, strength = 1) {
      ripples.push({ x, y, strength, age: 0 });
      if (ripples.length > RIPPLES) ripples.shift();
    },

    draw(below, view, time, dt) {
      if (!places) return;
      const spots = new Float32Array(RIPPLES * 3);
      const strengths = new Float32Array(RIPPLES);
      ripples.forEach((ripple, i) => {
        ripple.age += dt;
        spots.set([ripple.x, ripple.y, ripple.age], i * 3);
        strengths[i] = ripple.strength;
      });
      while (ripples[0]?.age > 5) ripples.shift();

      if (canvas.width !== view.width || canvas.height !== view.height) {
        canvas.width = view.width;
        canvas.height = view.height;
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, below);
      gl.uniform2f(places.size, view.width, view.height);
      gl.uniform3f(places.view, view.x, view.y, view.zoom);
      gl.uniform1f(places.time, time);
      gl.uniform3fv(places.ripples, spots);
      gl.uniform1fv(places.strengths, strengths);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

function setUp(gl) {
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, CORNERS],
    [gl.FRAGMENT_SHADER, WATER],
  ]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.warn('No water:', gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  // One triangle that is bigger than the screen.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  for (const [name, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ]) {
    gl.texParameteri(gl.TEXTURE_2D, name, value);
  }

  const find = (name) => gl.getUniformLocation(program, name);
  return { size: find('size'), view: find('view'), time: find('time'), ripples: find('ripples'), strengths: find('strengths') };
}
