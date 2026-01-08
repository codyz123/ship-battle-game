uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform vec3 uFoamColor;
uniform float uTime;
uniform vec3 uLightDirection;
uniform vec2 uPlayerPosition;

varying vec3 vNormal;
varying vec3 vPosition;
varying vec2 vUv;
varying vec3 vWorldPosition;
varying float vWaveHeight;

// Simplex noise
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
  m = m*m;
  m = m*m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

vec3 quantize(vec3 color, float levels) {
  return floor(color * levels) / levels;
}

void main() {
  vec3 normal = normalize(vNormal);
  vec3 lightDir = normalize(uLightDirection);
  vec3 viewDir = normalize(cameraPosition - vWorldPosition);
  
  // Moderate fresnel effect
  float fresnel = pow(1.0 - max(0.0, dot(viewDir, normal)), 2.5) * 0.5;
  
  // Use stable world position for noise (local + player offset)
  vec2 worldPos = vPosition.xz + uPlayerPosition;
  
  // Moderate color variation
  float depthFactor = 0.4 + fresnel * 0.3 + vWaveHeight * 0.15;
  vec3 waterColor = mix(uDeepColor, uShallowColor, clamp(depthFactor, 0.2, 0.8));
  
  // Murky underwater tint
  vec3 underwaterTint = vec3(0.08, 0.18, 0.25);
  
  // Ambient contribution
  waterColor += vec3(0.06, 0.09, 0.12);
  
  // Moderate specular - visible but not overwhelming
  vec3 halfVector = normalize(lightDir + viewDir);
  float specular = pow(max(0.0, dot(normal, halfVector)), 180.0);
  specular = smoothstep(0.7, 0.95, specular) * 0.25;
  
  // Moderate foam on wave peaks
  float foamTime = uTime * 0.1;
  float foamNoise = snoise(worldPos * 0.1 + foamTime);
  float foam = smoothstep(0.4, 0.85, vWaveHeight * 0.6 + foamNoise * 0.25);
  foam *= snoise(worldPos * 0.3 + foamTime * 0.7) * 0.3 + 0.5;
  
  // Subtle surface variation
  float brushNoise = snoise(worldPos * 0.05) * 0.03 + 0.98;
  waterColor *= brushNoise;
  
  // Combine effects
  vec3 surfaceColor = waterColor;
  surfaceColor += specular * vec3(1.0, 0.98, 0.92) * 0.3;
  surfaceColor = mix(surfaceColor, uFoamColor, foam * 0.3);
  
  // Light quantization for subtle painted look
  surfaceColor = floor(surfaceColor * 24.0) / 24.0;
  
  // High opacity - murky water
  float opacity = 0.93;
  
  // Mix with underwater tint
  vec3 finalColor = mix(underwaterTint, surfaceColor, opacity);
  
  gl_FragColor = vec4(finalColor, opacity);
}

