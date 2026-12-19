import { Vector2, type Texture } from 'three';

/**
 * Final colour-grade pass for the AAA studio look:
 * soft lens vignette, subtle radial chromatic aberration and a whisper of film grain.
 * Runs in linear HDR just before the ACES tone-mapping OutputPass.
 */
export const CinematicGradeShader = {
  name: 'CinematicGradeShader',
  uniforms: {
    tDiffuse: { value: null as Texture | null },
    uTime: { value: 0 },
    uVignette: { value: 0.72 },
    uGrain: { value: 0.014 },
    uAberration: { value: 0.7 },
    uResolution: { value: new Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uAberration;
    uniform vec2 uResolution;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float radial = dot(centered, centered);

      // Radial chromatic aberration, strongest at the frame edges only
      vec2 shift = centered * (0.0016 * uAberration) * (0.25 + radial * 2.6);
      vec3 color;
      color.r = texture2D(tDiffuse, vUv + shift).r;
      color.g = texture2D(tDiffuse, vUv).g;
      color.b = texture2D(tDiffuse, vUv - shift).b;

      // Cinematic vignette (smoothstep kept in ascending order for spec safety)
      float vig = 1.0 - smoothstep(0.18, 0.94, length(centered) * 1.22);
      color *= mix(1.0, vig, uVignette);

      // Gentle S-curve on the display range only, so HDR highlights stay untouched
      vec3 display = clamp(color, 0.0, 1.0);
      color = mix(color, display * display * (3.0 - 2.0 * display), 0.1);

      // Fine grain, scaled to keep highlights clean
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      vec2 grainUv = vUv * uResolution + vec2(uTime * 37.0, uTime * 19.0);
      float noise = fract(sin(dot(grainUv, vec2(12.9898, 78.233))) * 43758.5453);
      color += (noise - 0.5) * uGrain * mix(0.35, 1.0, 1.0 - clamp(luma, 0.0, 1.0));

      gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
    }
  `,
};
