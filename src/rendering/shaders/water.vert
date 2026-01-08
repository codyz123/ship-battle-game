uniform float uTime;
uniform float uWaveHeight;
uniform float uWaveFrequency;
uniform vec2 uPlayerPosition; // Player position for stable world-space waves

// Whirlpool uniforms
uniform vec3 uWhirlpoolCenter; // x, y, z position of whirlpool center
uniform float uWhirlpoolRadius; // radius of the whirlpool effect
uniform float uWhirlpoolDepth; // how deep the center goes
uniform float uWhirlpoolActive; // 0 or 1 to enable/disable

varying vec3 vNormal;
varying vec3 vPosition;
varying vec2 vUv;
varying vec3 vWorldPosition;
varying float vWaveHeight;

// Simplex noise functions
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

void main() {
  vUv = uv;
  vPosition = position;
  
  // Calculate stable world position for waves
  // Local position + player position gives us true world coordinates
  // This way waves stay fixed in world space and you can see movement
  vec2 wavePos = position.xz + uPlayerPosition;
  
  // Moderate wave animation speed
  float waveTime = uTime * 0.25;
  
  // Balanced wave layers
  float wave1 = snoise(wavePos * uWaveFrequency + waveTime) * uWaveHeight * 0.8;
  float wave2 = snoise(wavePos * uWaveFrequency * 1.8 + waveTime * 1.2) * uWaveHeight * 0.3;
  float wave3 = snoise(wavePos * uWaveFrequency * 3.0 + waveTime * 0.9) * uWaveHeight * 0.15;
  
  float totalWave = wave1 + wave2 + wave3;
  vWaveHeight = totalWave;
  
  // Apply wave displacement
  vec3 newPosition = position;
  newPosition.y += totalWave;
  
  // Apply whirlpool depression if active
  if (uWhirlpoolActive > 0.5) {
    // Calculate world position for whirlpool check
    vec2 worldPosXZ = position.xz + uPlayerPosition;
    vec2 toWhirlpool = worldPosXZ - uWhirlpoolCenter.xz;
    float distToCenter = length(toWhirlpool);
    
    if (distToCenter < uWhirlpoolRadius) {
      // Calculate depression factor (1 at center, 0 at edge)
      float normalizedDist = distToCenter / uWhirlpoolRadius;
      // Quadratic falloff for smooth funnel shape
      float depressionFactor = pow(1.0 - normalizedDist, 2.0);
      // Apply depression
      newPosition.y -= uWhirlpoolDepth * depressionFactor;
      
      // Reduce wave height near center of whirlpool for calmer water in the vortex
      float waveReduction = mix(1.0, 0.2, depressionFactor);
      newPosition.y = newPosition.y - totalWave + totalWave * waveReduction;
    }
  }
  
  // Moderate normal calculation
  float epsilon = 0.3;
  float heightL = snoise((wavePos + vec2(-epsilon, 0.0)) * uWaveFrequency + waveTime) * uWaveHeight * 0.8;
  float heightR = snoise((wavePos + vec2(epsilon, 0.0)) * uWaveFrequency + waveTime) * uWaveHeight * 0.8;
  float heightD = snoise((wavePos + vec2(0.0, -epsilon)) * uWaveFrequency + waveTime) * uWaveHeight * 0.8;
  float heightU = snoise((wavePos + vec2(0.0, epsilon)) * uWaveFrequency + waveTime) * uWaveHeight * 0.8;
  
  vec3 tangent = normalize(vec3(2.0 * epsilon, heightR - heightL, 0.0));
  vec3 bitangent = normalize(vec3(0.0, heightU - heightD, 2.0 * epsilon));
  vec3 waveNormal = normalize(cross(bitangent, tangent));
  // 60% wave normal influence - balanced
  vNormal = normalize(mix(vec3(0.0, 1.0, 0.0), waveNormal, 0.6));
  
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPos.xyz;
  vWorldPosition.y += totalWave;
  
  gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);
}


