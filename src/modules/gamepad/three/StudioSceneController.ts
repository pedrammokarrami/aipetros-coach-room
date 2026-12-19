import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type {
  DeviceAnchorMap,
  DeviceMeshMapping,
  DeviceModelUrls,
  DeviceType,
  GlbTransform,
  SequenceEvent,
  SurfaceAnchor,
  TrainingSequence,
} from '../types/trainer';
import { DEVICE_BUTTONS, DEVICE_PLATFORMS } from '../data/devices';
import {
  createSpring3DState,
  evaluateTimelineFrame,
  type Spring3DState,
  type SpringState,
  stepSpring1D,
  stepSpring3D,
} from '../core/sequenceEngine';
import { resolveTargetMeshName } from '../core/meshMapping';
import {
  computeAutoGlbTransform,
  createDefaultGlbTransform,
  type GlbMeshHint,
} from '../core/glbPlacement';
import { buildPcKeyboardMouse, buildProceduralDevice } from './deviceBuilders';
import { detectFacingYaw, prepareGlbHardware } from './glbHardware';
import { CONTROL_LAYOUTS } from './controlLayout';
import { solveButtonAnchors } from './buttonAnchorSolver';
import { createInspectSystem, type InspectSystem } from './inspectSystem';
import { createStudioStage, type StudioStageSystem } from './stageBuilder';
import { buildDarkStudioEnvironment, createStudioBackdropTexture } from './studioEnvironment';
import { upgradeGlbMaterials } from './materialPolish';
import { CinematicGradeShader } from './cinematicGrade';

interface AnimatedMeshState {
  mesh: THREE.Mesh;
  basePosition: THREE.Vector3;
  baseRotation: THREE.Euler;
  pressAxis: THREE.Vector3;
  pressDistance: number;
  /** Optional local-space Euler delta applied by the press (triggers / sticks) */
  pressRotation: THREE.Vector3 | null;
  /** Sticks tilt with the demonstrated direction instead of only depressing */
  stickTilt: boolean;
  materials: THREE.MeshStandardMaterial[];
  baseEmissive: THREE.Color[];
  baseEmissiveIntensity: number[];
  currentPress: number;
  /** Second-order spring driving the physical press depth (snappy, slight overshoot) */
  pressSpring: SpringState;
  /** Decaying emissive flash fired on the rising edge of a press */
  flash: number;
}

interface TouchRippleSlot {
  group: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  coreDot: THREE.Mesh;
  outerMat: THREE.MeshBasicMaterial;
  innerMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  duration: number;
}

interface AnchorPinVisual {
  group: THREE.Group;
  backingDisc: THREE.Mesh;
  outerRing: THREE.Mesh;
  coreDot: THREE.Mesh;
  pulseRing: THREE.Mesh;
  backingMat: THREE.MeshBasicMaterial;
  outerMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  pulseMat: THREE.MeshBasicMaterial;
  pulsePhase: number;
}

export interface SceneControllerCallbacks {
  onTimeUpdate: (timeMs: number, activeEvents: SequenceEvent[]) => void;
  onPlayStateChange: (isPlaying: boolean) => void;
  onLoopRestart?: () => void;
}

// Reusable scratch math objects (zero allocations inside render loop)
const _vec3 = new THREE.Vector3();
const _vec2 = new THREE.Vector2();
const _zAxis = new THREE.Vector3(0, 0, 1);
const _color = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class StudioSceneController {
  private container: HTMLElement;
  private callbacks: SceneControllerCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private bokehPass: BokehPass | null = null;
  private gradePass: ShaderPass | null = null;
  private dofEnabled = true;
  private backdropTexture: THREE.CanvasTexture | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private stage: StudioStageSystem;
  private devicePivot: THREE.Group;
  private currentDeviceRoot: THREE.Group | null = null;
  private currentDisposables: Array<{ dispose: () => void }> = [];

  // 3D Platform Background Monument Stage (PlayStation 5, Xbox Series X, PC Rig, iOS iPhone Pro)
  private backgroundPivot: THREE.Group;
  private currentBgRoot: THREE.Group | null = null;
  private currentBgAccent: THREE.Object3D | null = null;
  private currentBgDisposables: Array<{ dispose: () => void }> = [];
  private bgTransitionProgress = 1;
  private bgBaseY = -1.18;
  private bgTargetScale = 1;

  // Cached drop-in GLB models (loaded cleanly from URLs configured via props or /models/manifest.json)
  private modelUrls: Partial<Record<DeviceType, DeviceModelUrls>> = {};
  private customDeviceCache: Partial<
    Record<
      DeviceType,
      { scene: THREE.Group; autoTransform: GlbTransform; bindings: DeviceMeshMapping }
    >
  > = {};
  private customPcSubCache: { keyboard?: THREE.Group; mouse?: THREE.Group } = {};
  private customBgCache: Partial<Record<DeviceType, THREE.Group>> = {};
  private loadedUrlSet = new Set<string>();

  private deviceType: DeviceType = 'ps5';
  private sequence: TrainingSequence;
  private meshMapping: DeviceMeshMapping = {};
  private surfaceAnchors: DeviceAnchorMap = {};
  private glbTransform: GlbTransform = createDefaultGlbTransform();
  /** Button id -> real GLB node name, derived from the loaded asset itself */
  private glbBindings: DeviceMeshMapping = {};
  /** Extra key light that keeps dark carbon hardware legible on a dark set */
  private darkHardwareKey: THREE.DirectionalLight | null = null;
  /** Devices whose GLB could not be fetched/parsed — fall back to procedural hardware */
  private glbUnavailable = new Set<DeviceType>();

  // Guided press: exact surface anchors for the inspect controls
  private buttonAnchors = new Map<string, { point: THREE.Vector3; normal: THREE.Vector3 }>();
  private hardwareSpan = 3.2;
  /** Exploded view + X-ray inspection of the real sub-meshes */
  private inspectSystem: InspectSystem = createInspectSystem();

  private meshMap = new Map<string, AnimatedMeshState>();
  private pickableMeshes: THREE.Mesh[] = [];

  // Exact 3D surface anchor pin overlay attached inside currentDeviceRoot
  private anchorOverlayGroup: THREE.Group | null = null;
  private anchorVisuals = new Map<string, AnchorPinVisual>();

  // iOS / iPad 3D Touch Ripples
  private ipadRippleContainer: THREE.Group | null = null;
  private ipadScreenW = 3.76;
  private ipadScreenH = 2.52;
  private ipadRipplesOnXYPlane = false;
  private touchRipples: TouchRippleSlot[] = [];
  private nextRippleIdx = 0;

  // Playback & Physics state
  private isPlaying = false;
  private loopEnabled = true;
  private playbackRate = 0.5;
  private currentTimeMs = 0;
  private prevEvaluatedMs: number | null = null;
  private hardwareInputs: Record<string, { value: number; color: string }> = {};
  private springTilt: Spring3DState = createSpring3DState();
  private showcaseSpring: Spring3DState = createSpring3DState();
  private liftSpring: SpringState = { value: 0, velocity: 0 };
  private basePivotY = 0.24;
  private floatClock = 0;
  private lastHudPushMs = 0;
  private lastPushedTimeMs = -1;
  private lastActiveKey = '';

  // Camera smooth framing target
  private cameraTargetPos: THREE.Vector3 | null = null;
  private cameraTargetLook: THREE.Vector3 | null = null;

  // Cinematic motion systems: pointer parallax, press shockwave, idle cadence
  private pointerTarget = new THREE.Vector2();
  private pointerSmooth = new THREE.Vector2();
  private shakeEnergy = 0;
  private lastRenderStamp = 0;

  // Render loop lifecycle
  private rafId = 0;
  private timerId = 0;
  private destroyed = false;
  private renderBusy = false;
  private renderDirty = false;
  private continuousActive = false;
  private lastFrameTimestamp = 0;
  private resizeObserver: ResizeObserver | null = null;

  // Shared ripple & pin geometries
  private rippleOuterGeo = new THREE.RingGeometry(0.18, 0.24, 36);
  private rippleInnerGeo = new THREE.RingGeometry(0.08, 0.13, 32);
  private rippleDotGeo = new THREE.CircleGeometry(0.065, 24);
  private pinBackingGeo = new THREE.CircleGeometry(0.175, 32);
  private pinOuterGeo = new THREE.RingGeometry(0.112, 0.165, 32);
  private pinCoreGeo = new THREE.CircleGeometry(0.062, 24);
  private pinPulseGeo = new THREE.RingGeometry(0.168, 0.232, 32);

  constructor(
    container: HTMLElement,
    initialDevice: DeviceType,
    initialSequence: TrainingSequence,
    callbacks: SceneControllerCallbacks,
  ) {
    this.container = container;
    this.deviceType = initialDevice;
    this.sequence = initialSequence;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    // 1. Renderer setup with ACESFilmicToneMapping & SRGBColorSpace
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.82;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.75),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 2. Dark cinematic studio void + bespoke softbox IBL
    this.scene = new THREE.Scene();
    this.backdropTexture = createStudioBackdropTexture();
    this.scene.background = this.backdropTexture;
    this.scene.fog = new THREE.FogExp2('#05070c', 0.02);
    this.scene.environmentIntensity = 0.42;
    this.loadStudioEnvironment();

    // 3. Telephoto Studio Camera (FOV 34)
    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    this.applyResponsiveCameraPreset(this.deviceType, true);

    // 4. Smooth OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 18.5;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.target.set(0, -0.05, 0);
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.cameraTargetPos = null;
      this.cameraTargetLook = null;
    });
    this.controls.addEventListener('change', () => {
      this.requestRender();
    });

    // 5. Studio 3-Point Lighting
    this.setupStudioLighting();

    // 6. AAA post-processing pipeline is built once the device rig exists (see buildComposer)

    // 7. Studio Stage Pedestal & Shockwave Ring System
    this.stage = createStudioStage(this.renderer.capabilities.getMaxAnisotropy());
    this.scene.add(this.stage.group);

    // 8. Mid-Background 3D Platform Monument Stage (PlayStation 5 / Xbox Series X / PC / iOS)
    this.backgroundPivot = new THREE.Group();
    this.backgroundPivot.name = 'PlatformBackgroundMonumentPivot';
    this.backgroundPivot.position.set(0, this.bgBaseY, -5.8);
    this.scene.add(this.backgroundPivot);

    // 9. Device Spring-Tilt & Showcase Gimbal Pivot centered above pedestal
    this.devicePivot = new THREE.Group();
    this.devicePivot.name = 'DeviceSpringPivot';
    this.devicePivot.rotation.order = 'YXZ';
    this.devicePivot.position.set(0, 0.24, 0);
    this.scene.add(this.devicePivot);

    // Mount initial platform device + matching 3D background monument
    this.mountDeviceModel(this.deviceType);
    this.mountBackgroundMonument(this.deviceType, true);
    this.buildComposer();

    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // Non-fatal pre-warm failure
      }
    }

    window.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.handleResize();
      });
      this.resizeObserver.observe(this.container);
    }
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('pointerleave', this.handlePointerLeave);
    this.renderer.domElement.addEventListener('pointercancel', this.handlePointerLeave);

    this.requestRender();
    // The showcase idles with a slow breathing float + parallax, so it never sleeps fully
    this.ensureLoopRunning();
  }

  /**
   * Captures the bespoke dark studio IBL (coloured softboxes around a black
   * cyclorama) so chrome trims, glass screens and triggers get long cinematic
   * highlight streaks instead of a flat neutral room.
   */
  private loadStudioEnvironment() {
    if (this.destroyed) return;
    try {
      const env = buildDarkStudioEnvironment(this.renderer);
      this.envRT?.dispose();
      this.envRT = env.renderTarget;
      this.scene.environment = env.renderTarget.texture;
      this.scene.environmentIntensity = 0.42;
      return;
    } catch {
      // Fall through to the neutral room fallback below
    }

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      const fallbackRT = pmrem.fromScene(roomEnv, 0.04);
      roomEnv.dispose();
      pmrem.dispose();
      this.envRT?.dispose();
      this.envRT = fallbackRT;
      this.scene.environment = fallbackRT.texture;
      this.scene.environmentIntensity = 0.36;
    } catch {
      // Environment capture unavailable — direct lighting still carries the scene
    }
  }

  /**
   * Dramatic UE5-style studio lighting: warm key spot with soft contact shadows,
   * cool cyan back-left rim, warm magenta back-right rim and a low amber kicker —
   * the two opposing rims carve the hardware contour out of the dark void.
   */
  private setupStudioLighting() {
    const hemi = new THREE.HemisphereLight(0x9dc3ff, 0x04060a, 0.1);
    this.scene.add(hemi);

    // Warm key light with soft PCF shadows
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.15);
    keyLight.position.set(4.5, 7.8, 5.4);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.left = -4.6;
      keyLight.shadow.camera.right = 4.6;
      keyLight.shadow.camera.top = 4.6;
      keyLight.shadow.camera.bottom = -4.6;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 24;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.024;
      keyLight.shadow.radius = 6;
    }
    this.scene.add(keyLight);

    // Cool slate-blue rim from behind-left (edge separation only)
    const coolRim = new THREE.DirectionalLight(0x7cc7ff, 1.25);
    coolRim.position.set(-6.2, 4.6, -6.4);
    this.scene.add(coolRim);

    // Subtle warm magenta rim from behind-right
    const warmRim = new THREE.DirectionalLight(0xe879f9, 0.75);
    warmRim.position.set(6.4, 3.4, -4.6);
    this.scene.add(warmRim);

    // Soft frontal fill so the faces never crush to black
    const fillLight = new THREE.DirectionalLight(0xdce9ff, 0.32);
    fillLight.position.set(-3.2, 2.6, 6.4);
    this.scene.add(fillLight);

    // Low amber kicker raking the underside bevels
    const amberKicker = new THREE.DirectionalLight(0xffa54f, 0.36);
    amberKicker.position.set(-4.4, 0.5, 4.6);
    this.scene.add(amberKicker);

    // Tiny local sparkles on the glossy triggers / sticks
    const cyanSpark = new THREE.PointLight(0x7dd3fc, 2.4, 9, 2);
    cyanSpark.position.set(-3.1, 1.7, 2.7);
    this.scene.add(cyanSpark);

    const magentaSpark = new THREE.PointLight(0xf0abfc, 1.8, 8, 2);
    magentaSpark.position.set(3.4, 1.35, 2.1);
    this.scene.add(magentaSpark);

    // Dedicated dark-hardware key: lifts black/charcoal shells off the dark backdrop
    // (Xbox Series pad) without raising overall exposure or blooming white shells.
    const hardwareKey = new THREE.DirectionalLight(0xe6f0ff, 0.5);
    hardwareKey.position.set(2.2, 6.4, 4.2);
    this.scene.add(hardwareKey);
    this.darkHardwareKey = hardwareKey;
  }

  /**
   * AAA post chain: MSAA half-float target → bloom → cinematic depth of field →
   * grade (vignette / chromatic aberration / grain) → ACES tone mapping + sRGB.
   * Any pass failure degrades gracefully instead of killing the render loop.
   */
  private buildComposer() {
    this.composer?.dispose();
    this.composer = null;
    this.bloomPass = null;
    this.bokehPass = null;
    this.gradePass = null;
    if (this.isSoftwareGl) return;

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    try {
      this.renderer.getDrawingBufferSize(_vec2);
      const target = new THREE.WebGLRenderTarget(
        Math.max(1, Math.floor(_vec2.x)),
        Math.max(1, Math.floor(_vec2.y)),
        {
          type: THREE.HalfFloatType,
          samples: 4,
          depthBuffer: true,
          stencilBuffer: false,
        },
      );

      const composer = new EffectComposer(this.renderer, target);
      composer.setPixelRatio(this.renderer.getPixelRatio());
      composer.setSize(width, height);
      composer.addPass(new RenderPass(this.scene, this.camera));

      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.18,
        0.42,
        1.05,
      );
      composer.addPass(this.bloomPass);

      // Depth of field is hero-quality but doubles the draw cost — large viewports only
      if (this.dofEnabled && width >= 900) {
        this.bokehPass = new BokehPass(this.scene, this.camera, {
          focus: this.camera.position.distanceTo(this.devicePivot.position),
          aperture: 0.0009,
          maxblur: 0.006,
        });
        composer.addPass(this.bokehPass);
      }

      this.gradePass = new ShaderPass(CinematicGradeShader);
      this.gradePass.uniforms.uResolution.value.set(width, height);
      composer.addPass(this.gradePass);

      composer.addPass(new OutputPass());
      this.composer = composer;
    } catch {
      this.composer = null;
      this.bloomPass = null;
      this.bokehPass = null;
      this.gradePass = null;
    }
  }

  private getCameraDistanceForDevice(device: DeviceType): { pos: THREE.Vector3; look: THREE.Vector3 } {
    const aspect = this.camera.aspect || 16 / 9;
    const isNarrowMobile = aspect < 0.7;
    const isPortrait = aspect < 1.05;
    const scaleBoost = isNarrowMobile ? 1.88 : isPortrait ? 1.52 : aspect < 1.35 ? 1.2 : 1.0;

    switch (device) {
      case 'pc':
        return {
          // The keyboard + mouse rig is landscape-wide, so it needs a longer lens pull
          pos: new THREE.Vector3(
            0,
            4.6 * (isNarrowMobile ? 2.15 : isPortrait ? 1.6 : 1.1),
            9.4 * (isNarrowMobile ? 2.35 : isPortrait ? 1.62 : 1.08),
          ),
          look: new THREE.Vector3(0, -0.4, 0),
        };
      case 'ipad':
        return {
          pos: new THREE.Vector3(0, 3.95 * scaleBoost, 8.15 * scaleBoost),
          look: new THREE.Vector3(0, 0.3, 0),
        };
      case 'ps5':
      case 'xbox':
      case 'default':
        // Locked, centred front three-quarter studio frame for the hardware
        return {
          pos: new THREE.Vector3(0, 3.85 * scaleBoost, 7.25 * scaleBoost),
          look: new THREE.Vector3(0, 0.12, 0),
        };
    }
  }

  private applyResponsiveCameraPreset(device: DeviceType, instant: boolean) {
    const preset = this.getCameraDistanceForDevice(device);
    if (instant || this.isSoftwareGl) {
      this.camera.position.copy(preset.pos);
      if (this.controls) {
        this.controls.target.copy(preset.look);
        this.controls.update();
      } else {
        this.camera.lookAt(preset.look);
      }
      this.cameraTargetPos = null;
      this.cameraTargetLook = null;
    } else {
      this.cameraTargetPos = preset.pos;
      this.cameraTargetLook = preset.look;
      this.ensureLoopRunning();
    }
  }

  public resetCamera() {
    this.applyResponsiveCameraPreset(this.deviceType, false);
    this.requestRender();
  }

  /**
   * Configures drop-in GLB URLs for foreground devices and 3D background monuments.
   * Immediately loads assets for the active platform if configured.
   */
  public setModelUrls(models: Partial<Record<DeviceType, DeviceModelUrls>>) {
    this.modelUrls = { ...models };
    void this.loadConfiguredAssetsForDevice(this.deviceType);
  }

  private async fetchBinaryGlb(url: string): Promise<ArrayBuffer | null> {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/html')) return null;
      return await res.arrayBuffer();
    } catch {
      return null;
    }
  }

  private async loadConfiguredAssetsForDevice(device: DeviceType): Promise<void> {
    const cfg = this.modelUrls[device];
    if (!cfg) return;

    // 1. Optional custom foreground device GLB
    if (cfg.deviceGlbUrl && !this.loadedUrlSet.has(`dev:${device}:${cfg.deviceGlbUrl}`)) {
      this.loadedUrlSet.add(`dev:${device}:${cfg.deviceGlbUrl}`);
      const buf = await this.fetchBinaryGlb(cfg.deviceGlbUrl);
      if (buf && !this.destroyed) {
        await this.parseForegroundGlb(device, buf, 'combined', cfg.transform);
      } else if (!buf) {
        this.markGlbUnavailable(device);
      }
    }

    // 2. Optional PC separate keyboard / mouse GLBs
    if (device === 'pc') {
      if (cfg.keyboardGlbUrl && !this.loadedUrlSet.has(`pc-kb:${cfg.keyboardGlbUrl}`)) {
        this.loadedUrlSet.add(`pc-kb:${cfg.keyboardGlbUrl}`);
        const buf = await this.fetchBinaryGlb(cfg.keyboardGlbUrl);
        if (buf && !this.destroyed) {
          await this.parseForegroundGlb('pc', buf, 'keyboard');
        }
      }
      if (cfg.mouseGlbUrl && !this.loadedUrlSet.has(`pc-ms:${cfg.mouseGlbUrl}`)) {
        this.loadedUrlSet.add(`pc-ms:${cfg.mouseGlbUrl}`);
        const buf = await this.fetchBinaryGlb(cfg.mouseGlbUrl);
        if (buf && !this.destroyed) {
          await this.parseForegroundGlb('pc', buf, 'mouse');
        }
      }
    }

    // 3. Optional custom 3D background monument GLB
    if (cfg.backgroundGlbUrl && !this.loadedUrlSet.has(`bg:${device}:${cfg.backgroundGlbUrl}`)) {
      this.loadedUrlSet.add(`bg:${device}:${cfg.backgroundGlbUrl}`);
      const buf = await this.fetchBinaryGlb(cfg.backgroundGlbUrl);
      if (buf && !this.destroyed) {
        await this.parseBackgroundGlb(device, buf);
      }
    }
  }

  private parseForegroundGlb(
    targetDevice: DeviceType,
    arrayBuffer: ArrayBuffer,
    slot: 'combined' | 'keyboard' | 'mouse',
    transformOverride?: Partial<GlbTransform>,
  ): Promise<void> {
    const loader = new GLTFLoader();
    return new Promise((resolve) => {
      loader.parse(
        arrayBuffer,
        '',
        (gltf) => {
          if (this.destroyed) {
            resolve();
            return;
          }
          const model = gltf.scene;
          const wrapper = new THREE.Group();
          const box = new THREE.Box3().setFromObject(model);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z, 0.001);

          const hints: GlbMeshHint[] = [];
          model.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              child.castShadow = true;
              child.receiveShadow = true;
              const childBox = new THREE.Box3().setFromObject(child);
              const childCenter = childBox.getCenter(new THREE.Vector3()).sub(center);
              const mat = Array.isArray(child.material) ? child.material[0] : child.material;
              hints.push({
                name: child.name || '',
                materialName: mat && 'name' in mat ? String(mat.name || '') : '',
                center: [childCenter.x, childCenter.y, childCenter.z],
              });
            }
          });

          const isPcSub = targetDevice === 'pc' && (slot === 'keyboard' || slot === 'mouse');
          // Bind the trainer's buttons onto the asset's own nodes, then lift its PBR surfaces.
          // Wrapped so a mapping issue can never stop the model from mounting.
          let hardware: {
            bindings: DeviceMeshMapping;
            meshCount: number;
            boundCount: number;
          } = { bindings: {}, meshCount: 0, boundCount: 0 };
          try {
            hardware = isPcSub
              ? hardware
              : prepareGlbHardware(model, targetDevice, maxDim);
            upgradeGlbMaterials(model, { envMapIntensity: 1.05, emissiveIntensity: 0.95 });
          } catch {
            hardware = { bindings: {}, meshCount: 0, boundCount: 0 };
          }
          const targetSize = isPcSub
            ? slot === 'mouse'
              ? 1.55
              : 3.55
            : targetDevice === 'pc'
              ? 4.55
              : 3.2;
          const scale = targetSize / maxDim;
          model.scale.setScalar(scale);

          if (isPcSub) {
            model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
            wrapper.add(model);
            delete this.customDeviceCache.pc;
            this.customPcSubCache[slot] = wrapper;
            if (this.deviceType === 'pc') {
              this.mountDeviceModel('pc');
            }
          } else {
            model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
            wrapper.add(model);
            const autoTransform = computeAutoGlbTransform(
              targetDevice,
              { x: size.x, y: size.y, z: size.z },
              hints,
            );
            // Assets authored facing away from the camera get a data-driven 180° yaw fix
            const facingYaw = transformOverride?.rotY === undefined
              ? detectFacingYaw(model)
              : 0;
            const finalTransform: GlbTransform = {
              ...autoTransform,
              rotY: autoTransform.rotY + facingYaw,
              ...(transformOverride ?? {}),
            };
            this.customDeviceCache[targetDevice] = {
              scene: wrapper,
              autoTransform: finalTransform,
              bindings: hardware.bindings,
            };
            if (this.deviceType === targetDevice) {
              this.glbTransform = { ...finalTransform };
              this.mountDeviceModel(targetDevice);
            }
          }
          resolve();
        },
        (err) => {
          this.markGlbUnavailable(targetDevice);
          resolve();
        },
      );
    });
  }

  /**
   * True while a real GLB is configured but has not arrived yet. The stage then shows
   * the empty pedestal instead of flashing the procedural stand-in first.
   */
  /**
   * Resolves every standard control to an exact point on the loaded hardware's surface.
   * The GLB assets expose no per-button nodes (the PlayStation asset is three merged
   * meshes), so each control is located by firing a ray from the front at its canonical
   * position and taking the first surface hit. Anchors live in the device root's local
   * space, so they ride along with the idle float and parallax.
   */
  private computeButtonAnchors(
    root: THREE.Object3D,
    box: THREE.Box3,
    device: DeviceType,
  ): Map<string, { point: THREE.Vector3; normal: THREE.Vector3 }> {
    const anchors = new Map<string, { point: THREE.Vector3; normal: THREE.Vector3 }>();
    const layout = CONTROL_LAYOUTS[device];
    if (!layout) return anchors;

    // Exact centres straight from the asset's own vertex islands
    const solved = solveButtonAnchors(root, device);
    if (solved.size >= 6) {
      const solvedQuat = root.getWorldQuaternion(new THREE.Quaternion()).invert();
      for (const [buttonId, anchor] of solved) {
        anchors.set(buttonId, {
          point: root.worldToLocal(anchor.point.clone()),
          normal: anchor.normal.clone().applyQuaternion(solvedQuat).normalize(),
        });
      }
      return anchors;
    }

    const meshes: THREE.Mesh[] = [];
    root.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) meshes.push(child as THREE.Mesh);
    });
    if (meshes.length === 0) return anchors;

    // The yawed DualSense export mirrors the pad's left/right, so the canonical
    // layout has to be mirrored with it or the controls land on the wrong side.
    const flipped = Math.abs(Math.sin(this.glbTransform.rotY)) > 0.5;
    const placed = Object.entries(layout).map(([buttonId, [u, v]]) => [
      buttonId,
      [flipped ? 1 - u : u, v] as [number, number],
    ] as const);

    const size = box.getSize(new THREE.Vector3());
    const raycaster = new THREE.Raycaster();
    const origin = new THREE.Vector3();
    const direction = new THREE.Vector3(0, 0, -1);
    const invQuat = root.getWorldQuaternion(new THREE.Quaternion()).invert();

    for (const [buttonId, [u, v]] of placed) {
      // Built-in hardware exposes one real mesh per control: anchor straight onto it
      const procedural = this.meshMap.get(buttonId);
      if (procedural) {
        const meshBox = new THREE.Box3().setFromObject(procedural.mesh);
        anchors.set(buttonId, {
          point: root.worldToLocal(meshBox.getCenter(new THREE.Vector3())),
          normal: procedural.pressAxis
            .clone()
            .negate()
            .applyQuaternion(invQuat)
            .normalize(),
        });
        continue;
      }

      const x = box.min.x + u * size.x;
      const y = box.min.y + v * size.y;
      origin.set(x, y, box.max.z + size.z * 2 + 1);
      raycaster.set(origin, direction);
      const hit = raycaster.intersectObjects(meshes, false).find((entry) => entry.face);

      let worldPoint: THREE.Vector3;
      let worldNormal: THREE.Vector3;
      if (hit && hit.face) {
        worldPoint = hit.point.clone();
        worldNormal = hit.face.normal
          .clone()
          .transformDirection(hit.object.matrixWorld)
          .normalize();
        if (worldNormal.z < 0) worldNormal.negate();
      } else {
        worldPoint = new THREE.Vector3(x, y, box.max.z);
        worldNormal = new THREE.Vector3(0, 0, 1);
      }

      anchors.set(buttonId, {
        point: root.worldToLocal(worldPoint.clone()),
        normal: worldNormal.applyQuaternion(invQuat).normalize(),
      });
    }
    return anchors;
  }

  /** Places the two-hand grip and resolves every control to a surface point. */
  private setupInteractionGuide() {
    this.gripHands?.dispose();
    this.gripHands = null;
    this.buttonAnchors.clear();

    const root = this.currentDeviceRoot;
    if (!root || this.isSoftwareGl) return;
    if (!CONTROL_LAYOUTS[this.deviceType]) return;

    this.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const rootScale = root.getWorldScale(new THREE.Vector3()).x || 1;
    // Local-space span so anchors, hand and marker all share the model's own units
    this.hardwareSpan = Math.max(size.x, size.y, size.z, 0.5) / rootScale;
    this.buttonAnchors = this.computeButtonAnchors(root, box, this.deviceType);
    this.logModelHierarchy(this.deviceType, root);
  }

  /**
   * Prints the loaded asset's real hierarchy (node names and world-space centres) so
   * every control binding can be traced to an actual mesh instead of a guess.
   * Also exposed as `window.__modelHierarchy` for inspection.
   */
  private logModelHierarchy(device: DeviceType, root: THREE.Object3D) {
    const nodes: Array<{
      name: string;
      mesh: boolean;
      center: [number, number, number];
      size: [number, number, number];
    }> = [];
    root.traverse((child) => {
      const mesh = child as THREE.Mesh;
      const box = new THREE.Box3().setFromObject(child);
      if (box.isEmpty()) return;
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      nodes.push({
        name: child.name || '(unnamed)',
        mesh: Boolean(mesh.isMesh),
        center: [center.x, center.y, center.z].map((value) => Number(value.toFixed(4))) as [
          number,
          number,
          number,
        ],
        size: [size.x, size.y, size.z].map((value) => Number(value.toFixed(4))) as [
          number,
          number,
          number,
        ],
      });
    });

    const anchors = Array.from(this.buttonAnchors.entries()).map(([buttonId, anchor]) => ({
      buttonId,
      center: [anchor.point.x, anchor.point.y, anchor.point.z].map((value) =>
        Number(value.toFixed(4)),
      ),
      normal: [anchor.normal.x, anchor.normal.y, anchor.normal.z].map((value) =>
        Number(value.toFixed(4)),
      ),
    }));

    const report = { device, nodes, anchors };
    console.info('[model hierarchy]', device, report);
    if (typeof window !== 'undefined') {
      (window as unknown as { __modelHierarchy?: unknown }).__modelHierarchy = report;
    }
  }

  private isAwaitingGlb(device: DeviceType): boolean {
    if (device !== 'ps5' && device !== 'xbox') return false;
    const url = this.modelUrls[device]?.deviceGlbUrl;
    return Boolean(url) && !this.glbUnavailable.has(device) && !this.customDeviceCache[device];
  }

  private markGlbUnavailable(device: DeviceType) {
    this.glbUnavailable.add(device);
    if (this.deviceType === device) this.mountDeviceModel(device);
  }

  private parseBackgroundGlb(targetDevice: DeviceType, arrayBuffer: ArrayBuffer): Promise<void> {
    const loader = new GLTFLoader();
    return new Promise((resolve) => {
      loader.parse(
        arrayBuffer,
        '',
        (gltf) => {
          if (this.destroyed) {
            resolve();
            return;
          }
          const model = gltf.scene;
          const wrapper = new THREE.Group();
          const box = new THREE.Box3().setFromObject(model);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z, 0.001);
          const targetHeight = 4.5;
          const scale = targetHeight / maxDim;

          // Background monuments get the same PBR cleanup at a softer gain
          upgradeGlbMaterials(model, { envMapIntensity: 0.75, emissiveIntensity: 1.1 });

          model.scale.setScalar(scale);
          // Ground cleanly on the studio floor plane at y = 0 inside backgroundPivot
          model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
          wrapper.add(model);
          this.customBgCache[targetDevice] = wrapper;

          if (this.deviceType === targetDevice) {
            this.mountBackgroundMonument(targetDevice, false);
          }
          resolve();
        },
        () => resolve(),
      );
    });
  }

  private clearBackgroundMonument() {
    if (this.currentBgRoot) {
      this.backgroundPivot.remove(this.currentBgRoot);
      this.currentBgRoot = null;
    }
    this.currentBgAccent = null;
    for (const d of this.currentBgDisposables) {
      d.dispose();
    }
    this.currentBgDisposables = [];
  }

  private getBackgroundFraming(device: DeviceType): { y: number; z: number; scale: number } {
    const aspect = this.camera.aspect || 16 / 9;
    const isPortrait = aspect < 1.05;
    if (isPortrait) {
      return {
        y: -1.18,
        z: device === 'pc' ? -5.6 : -4.4,
        scale: 0.62,
      };
    }
    return {
      y: -1.18,
      z: device === 'pc' ? -4.8 : -3.85,
      scale: 1.0,
    };
  }

  private mountBackgroundMonument(device: DeviceType, instant: boolean) {
    this.clearBackgroundMonument();

    // The built-in stage stays deliberately clean: no console dioramas or side props
    // competing with the hardware. Only an explicit custom background GLB is mounted.
    const cachedBg = this.customBgCache[device];
    if (cachedBg) {
      const cloned = cachedBg.clone(true);
      this.currentBgRoot = cloned;
      this.backgroundPivot.add(cloned);
    }
    this.backgroundPivot.visible = Boolean(cachedBg);

    const framing = this.getBackgroundFraming(device);
    this.bgBaseY = framing.y;
    this.bgTargetScale = framing.scale;
    this.backgroundPivot.position.z = framing.z;

    if (instant || this.isSoftwareGl) {
      this.bgTransitionProgress = 1;
      this.backgroundPivot.position.y = this.bgBaseY;
      this.backgroundPivot.scale.setScalar(this.bgTargetScale);
    } else {
      this.bgTransitionProgress = 0;
      this.backgroundPivot.position.y = this.bgBaseY - 0.55;
      this.backgroundPivot.scale.setScalar(this.bgTargetScale * 0.92);
      this.ensureLoopRunning();
    }

    this.scene.updateMatrixWorld(true);
    this.requestRender();
  }

  private clearAnchorVisuals() {
    for (const v of this.anchorVisuals.values()) {
      v.backingMat.dispose();
      v.outerMat.dispose();
      v.coreMat.dispose();
      v.pulseMat.dispose();
    }
    this.anchorVisuals.clear();
    if (this.anchorOverlayGroup && this.anchorOverlayGroup.parent) {
      this.anchorOverlayGroup.parent.remove(this.anchorOverlayGroup);
    }
    this.anchorOverlayGroup = null;
  }

  private clearCurrentDevice() {
    this.clearAnchorVisuals();
    this.buttonAnchors.clear();
    if (this.currentDeviceRoot) {
      this.devicePivot.remove(this.currentDeviceRoot);
      this.currentDeviceRoot = null;
    }
    this.meshMap.clear();
    this.pickableMeshes = [];
    if (this.ipadRippleContainer && this.ipadRippleContainer.parent) {
      this.ipadRippleContainer.parent.remove(this.ipadRippleContainer);
    }
    this.ipadRippleContainer = null;
    this.ipadRipplesOnXYPlane = false;
    this.touchRipples.forEach((r) => {
      r.outerMat.dispose();
      r.innerMat.dispose();
      r.coreMat.dispose();
    });
    this.touchRipples = [];

    for (const d of this.currentDisposables) {
      d.dispose();
    }
    this.currentDisposables = [];
  }

  private createAnchorPinVisual(anchor: SurfaceAnchor, initialHex: string): AnchorPinVisual {
    const group = new THREE.Group();
    const normal = new THREE.Vector3(anchor.normal[0], anchor.normal[1], anchor.normal[2]);
    if (normal.lengthSq() < 1e-6) normal.set(0, 0, 1);
    normal.normalize();

    group.position.set(
      anchor.point[0] + normal.x * 0.026,
      anchor.point[1] + normal.y * 0.026,
      anchor.point[2] + normal.z * 0.026,
    );
    group.quaternion.setFromUnitVectors(_zAxis, normal);
    if (this.customDeviceCache[this.deviceType]) {
      const invScale = 1 / Math.max(0.35, this.glbTransform.scale);
      group.scale.setScalar(invScale);
    }

    const backingMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const outerMat = new THREE.MeshBasicMaterial({
      color: initialHex,
      transparent: true,
      opacity: 0.98,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    const pulseMat = new THREE.MeshBasicMaterial({
      color: initialHex,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });

    const backingDisc = new THREE.Mesh(this.pinBackingGeo, backingMat);
    backingDisc.renderOrder = 24;
    const outerRing = new THREE.Mesh(this.pinOuterGeo, outerMat);
    outerRing.position.z = 0.004;
    outerRing.renderOrder = 25;
    const coreDot = new THREE.Mesh(this.pinCoreGeo, coreMat);
    coreDot.position.z = 0.008;
    coreDot.renderOrder = 26;
    const pulseRing = new THREE.Mesh(this.pinPulseGeo, pulseMat);
    pulseRing.position.z = 0.005;
    pulseRing.renderOrder = 25;

    group.add(backingDisc, outerRing, coreDot, pulseRing);
    group.visible = false;

    return {
      group,
      backingDisc,
      outerRing,
      coreDot,
      pulseRing,
      backingMat,
      outerMat,
      coreMat,
      pulseMat,
      pulsePhase: 0,
    };
  }

  private rebuildAnchorOverlay() {
    this.clearAnchorVisuals();
    if (!this.currentDeviceRoot) return;
    if (Object.keys(this.surfaceAnchors).length === 0) return;

    const overlay = new THREE.Group();
    overlay.name = 'SurfaceAnchorOverlay';
    this.currentDeviceRoot.add(overlay);
    this.anchorOverlayGroup = overlay;

    for (const [btnId, anchor] of Object.entries(this.surfaceAnchors)) {
      const evtMatch = this.sequence.events.find((e) => e.target_mesh === btnId);
      const pin = this.createAnchorPinVisual(anchor, evtMatch?.color ?? '#10b981');
      overlay.add(pin.group);
      this.anchorVisuals.set(btnId, pin);
    }
  }

  private indexDeviceMeshes(root: THREE.Object3D) {
    let autoCounter = 1;
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (!obj.name || obj.name.trim() === '') {
        obj.name = `Mesh_${String(autoCounter++).padStart(3, '0')}`;
      }

      const rawMats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const clonedMats = rawMats.map((m) => (m ? m.clone() : m));
      obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];

      const stdMats: THREE.MeshStandardMaterial[] = [];
      const baseEmissive: THREE.Color[] = [];
      const baseEmissiveIntensity: number[] = [];

      for (const mat of clonedMats) {
        if (mat instanceof THREE.MeshStandardMaterial) {
          // Keep the built-in hardware consistent with the upgraded GLB pipeline
          mat.envMapIntensity = THREE.MathUtils.clamp(mat.envMapIntensity, 0.5, 1.1);
          mat.shadowSide = THREE.FrontSide;
          stdMats.push(mat);
          baseEmissive.push(mat.emissive.clone());
          baseEmissiveIntensity.push(mat.emissiveIntensity);
        }
      }

      const pressAxis =
        obj.userData.pressAxis instanceof THREE.Vector3
          ? obj.userData.pressAxis.clone().normalize()
          : new THREE.Vector3(0, -1, 0);
      const pressDistance =
        typeof obj.userData.pressDistance === 'number' ? obj.userData.pressDistance : 0.05;

      const rawPressRotation = obj.userData.pressRotation;
      const pressRotation =
        rawPressRotation instanceof THREE.Vector3
          ? rawPressRotation.clone()
          : Array.isArray(rawPressRotation) && rawPressRotation.length === 3
            ? new THREE.Vector3(
                Number(rawPressRotation[0]) || 0,
                Number(rawPressRotation[1]) || 0,
                Number(rawPressRotation[2]) || 0,
              )
            : null;

      this.meshMap.set(obj.name, {
        mesh: obj,
        basePosition: obj.position.clone(),
        baseRotation: obj.rotation.clone(),
        pressAxis,
        pressDistance,
        pressRotation,
        stickTilt: obj.userData.stickTilt === true,
        materials: stdMats,
        baseEmissive,
        baseEmissiveIntensity,
        currentPress: 0,
        pressSpring: { value: 0, velocity: 0 },
        flash: 0,
      });
      this.pickableMeshes.push(obj);
    });
  }

  private setupIpadRipples(container: THREE.Group, width: number, height: number, onXYPlane = false) {
    this.touchRipples.forEach((r) => {
      r.outerMat.dispose();
      r.innerMat.dispose();
      r.coreMat.dispose();
    });
    if (this.ipadRippleContainer && this.ipadRippleContainer !== container && this.ipadRippleContainer.parent) {
      this.ipadRippleContainer.parent.remove(this.ipadRippleContainer);
    }

    this.ipadRippleContainer = container;
    this.ipadScreenW = width;
    this.ipadScreenH = height;
    this.ipadRipplesOnXYPlane = onXYPlane;
    this.touchRipples = [];

    for (let i = 0; i < 8; i++) {
      const slotGroup = new THREE.Group();
      slotGroup.visible = false;

      const outerMat = new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        depthWrite: false,
      });
      const innerMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        depthWrite: false,
      });
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        depthWrite: false,
      });

      const outerRing = new THREE.Mesh(this.rippleOuterGeo, outerMat);
      const innerRing = new THREE.Mesh(this.rippleInnerGeo, innerMat);
      const coreDot = new THREE.Mesh(this.rippleDotGeo, coreMat);

      if (!onXYPlane) {
        outerRing.rotation.x = -Math.PI / 2;
        innerRing.rotation.x = -Math.PI / 2;
        innerRing.position.y = 0.004;
        coreDot.rotation.x = -Math.PI / 2;
        coreDot.position.y = 0.008;
      } else {
        innerRing.position.z = 0.004;
        coreDot.position.z = 0.008;
      }

      slotGroup.add(outerRing, innerRing, coreDot);
      container.add(slotGroup);

      this.touchRipples.push({
        group: slotGroup,
        outerRing,
        innerRing,
        coreDot,
        outerMat,
        innerMat,
        coreMat,
        active: false,
        age: 0,
        duration: 0.9,
      });
    }
  }

  private spawnIpadTouchRipple(normX: number, normY: number, hexColor: string) {
    if (!this.ipadRippleContainer || this.touchRipples.length === 0) return;

    const slot = this.touchRipples[this.nextRippleIdx];
    this.nextRippleIdx = (this.nextRippleIdx + 1) % this.touchRipples.length;

    const localX = (normX - 0.5) * this.ipadScreenW;
    if (this.ipadRipplesOnXYPlane) {
      const localY = (0.5 - normY) * this.ipadScreenH;
      slot.group.position.set(localX, localY, 0.012 + this.nextRippleIdx * 0.001);
    } else {
      const localZ = (normY - 0.5) * this.ipadScreenH;
      slot.group.position.set(localX, 0.012 + this.nextRippleIdx * 0.001, localZ);
    }

    slot.outerMat.color.set(hexColor);
    slot.innerMat.color.set(hexColor);
    slot.coreMat.color.set('#ffffff');
    slot.outerRing.scale.setScalar(0.5);
    slot.innerRing.scale.setScalar(0.35);
    slot.coreDot.scale.setScalar(1.0);
    slot.active = true;
    slot.age = 0;
    slot.duration = 0.85;
    slot.group.visible = true;
  }

  private applyGlbTransformToCurrentRoot() {
    if (!this.currentDeviceRoot || !this.customDeviceCache[this.deviceType]) return;

    const root = this.currentDeviceRoot;
    const t = this.glbTransform;

    root.position.set(0, 0, 0);
    root.rotation.set(t.rotX, t.rotY, t.rotZ);
    root.scale.setScalar(t.scale);

    const savedPivotRot = this.devicePivot.rotation.clone();
    this.devicePivot.rotation.set(0, 0, 0);
    this.devicePivot.updateMatrixWorld(true);

    const box = new THREE.Box3();
    for (const mesh of this.pickableMeshes) {
      box.expandByObject(mesh);
    }

    if (!box.isEmpty()) {
      const desiredMinWorldY = this.stage.pedestalTopY + 0.12 + t.offsetY;
      const deltaY = desiredMinWorldY - box.min.y;
      root.position.y += deltaY;
      this.devicePivot.updateMatrixWorld(true);

      const invScale = 1 / Math.max(0.35, t.scale);
      for (const pin of this.anchorVisuals.values()) {
        pin.group.scale.setScalar(invScale);
      }

      if (this.deviceType === 'ipad') {
        const finalBox = new THREE.Box3();
        for (const mesh of this.pickableMeshes) {
          finalBox.expandByObject(mesh);
        }
        const fSize = finalBox.getSize(new THREE.Vector3());
        const fCenter = finalBox.getCenter(new THREE.Vector3());

        const host = new THREE.Group();
        host.name = 'CustomIpadFrontScreenHost';
        const frontWorldPos = new THREE.Vector3(fCenter.x, fCenter.y, finalBox.max.z + 0.02);
        host.position.copy(this.devicePivot.worldToLocal(frontWorldPos));
        this.devicePivot.add(host);
        this.setupIpadRipples(host, Math.max(1.2, fSize.x * 0.84), Math.max(0.9, fSize.y * 0.84), true);
      }
    }

    this.devicePivot.rotation.copy(savedPivotRot);
    this.scene.updateMatrixWorld(true);
  }

  private mountDeviceModel(device: DeviceType) {
    this.clearCurrentDevice();
    this.deviceType = device;
    this.glbBindings = {};
    // Dark carbon hardware gets a stronger key + rim so it never reads black-on-black
    if (this.darkHardwareKey) {
      this.darkHardwareKey.intensity = device === 'xbox' ? 1.55 : 0.5;
    }
    this.springTilt = createSpring3DState();
    this.showcaseSpring = createSpring3DState();
    this.liftSpring = { value: 0, velocity: 0 };
    this.devicePivot.rotation.set(0, 0, 0);
    this.basePivotY = device === 'ipad' ? 0.56 : device === 'pc' ? -0.62 : 0.24;
    this.devicePivot.position.y = this.basePivotY;

    const platformMeta = DEVICE_PLATFORMS.find((p) => p.id === device);
    if (platformMeta) {
      this.stage.setNeonColor(platformMeta.pedestalGlowHex);
    }

    const cachedCustom = this.customDeviceCache[device];
    if (cachedCustom) {
      const cloned = cachedCustom.scene.clone(true);
      this.currentDeviceRoot = cloned;
      this.glbTransform = { ...cachedCustom.autoTransform };
      this.glbBindings = { ...(cachedCustom.bindings ?? {}) };
      this.devicePivot.add(cloned);
      this.indexDeviceMeshes(cloned);
      this.applyGlbTransformToCurrentRoot();
    } else if (this.isAwaitingGlb(device)) {
      // Real hardware is on its way: hold the empty pedestal rather than draw a proxy
      this.currentDeviceRoot = null;
    } else if (device === 'pc' && (this.customPcSubCache.keyboard || this.customPcSubCache.mouse)) {
      const built = buildPcKeyboardMouse(
        this.renderer.capabilities.getMaxAnisotropy(),
        this.customPcSubCache.keyboard?.clone(true),
        this.customPcSubCache.mouse?.clone(true),
      );
      this.currentDeviceRoot = built.root;
      this.currentDisposables = built.disposables;
      this.devicePivot.add(built.root);
      this.indexDeviceMeshes(built.root);
    } else {
      const built = buildProceduralDevice(device, this.renderer.capabilities.getMaxAnisotropy());
      this.currentDeviceRoot = built.root;
      this.currentDisposables = built.disposables;
      this.devicePivot.add(built.root);
      this.indexDeviceMeshes(built.root);

      if (built.ipadScreenInfo) {
        this.setupIpadRipples(
          built.ipadScreenInfo.container,
          built.ipadScreenInfo.width,
          built.ipadScreenInfo.height,
          false,
        );
      }
    }

    this.rebuildAnchorOverlay();
    if (this.currentDeviceRoot) this.inspectSystem.rebuild(this.currentDeviceRoot);
    this.setupInteractionGuide();
    this.applyResponsiveCameraPreset(device, false);
    this.prevEvaluatedMs = null;
    this.evaluateAndApplyFrame(0.016, false);
    this.scene.updateMatrixWorld(true);
    this.requestRender();
  }

  public setDevice(
    device: DeviceType,
    sequence: TrainingSequence,
    mapping: DeviceMeshMapping = {},
    anchors: DeviceAnchorMap = {},
  ) {
    this.sequence = sequence;
    this.meshMapping = mapping;
    this.surfaceAnchors = anchors;
    this.currentTimeMs = 0;
    this.prevEvaluatedMs = null;
    this.mountDeviceModel(device);
    this.mountBackgroundMonument(device, false);
    void this.loadConfiguredAssetsForDevice(device);
    this.pushHudState(true);
  }

  public setSequence(sequence: TrainingSequence, resetTime = true) {
    this.sequence = sequence;
    if (resetTime) {
      this.currentTimeMs = 0;
      this.prevEvaluatedMs = null;
    }
    this.rebuildAnchorOverlay();
    this.evaluateAndApplyFrame(0.016, false);
    this.pushHudState(true);
    this.requestRender();
  }

  public setMeshMapping(mapping: DeviceMeshMapping) {
    this.meshMapping = mapping;
    this.evaluateAndApplyFrame(0.016, false);
    this.requestRender();
  }

  public setSurfaceAnchors(anchors: DeviceAnchorMap) {
    this.surfaceAnchors = anchors;
    this.rebuildAnchorOverlay();
    this.evaluateAndApplyFrame(0.016, false);
    this.requestRender();
  }

  public setLoopEnabled(loop: boolean) {
    this.loopEnabled = loop;
  }

  /**
   * Educational playback pacing. 0.5x by default so beginners can read every
   * button, its order and its hold duration before the next prompt arrives.
   */
  public setExploded(on: boolean) {
    this.inspectSystem.setExploded(on);
    this.ensureLoopRunning();
  }

  /** Applies a translucent rim-lit X-ray material to the outer shell only. */
  public setXRay(on: boolean) {
    this.inspectSystem.setXRay(on);
    this.ensureLoopRunning();
  }

  /** Nudge the loaded asset's presentation yaw (for aligning authored GLBs). */
  public nudgeGlbYaw(deltaRadians: number) {
    const next = this.glbTransform.rotY + deltaRadians;
    this.setGlbTransform({ rotY: next });
  }

  /** Nudge the loaded asset's presentation pitch. */
  public nudgeGlbPitch(deltaRadians: number) {
    const next = this.glbTransform.rotX + deltaRadians;
    this.setGlbTransform({ rotX: next });
  }

  public setGlbTransform(partial: Partial<GlbTransform>) {
    this.glbTransform = { ...this.glbTransform, ...partial };
    const cached = this.customDeviceCache[this.deviceType];
    if (cached) cached.autoTransform = { ...this.glbTransform };
    this.applyGlbTransformToCurrentRoot();
    this.requestRender();
  }

  public getGlbTransform(): GlbTransform {
    return { ...this.glbTransform };
  }

  public setPlaybackRate(rate: number) {
    this.playbackRate = THREE.MathUtils.clamp(rate, 0.25, 2);
  }

  /**
   * Resolves a standard button id to the mesh to drive: an explicit user binding wins,
   * then the binding derived from the loaded GLB's own node names, then the raw id.
   */
  private resolveMeshNameForButton(buttonId: string): string {
    const mapped = resolveTargetMeshName(this.meshMapping, buttonId);
    if (mapped !== buttonId) return mapped;
    return this.glbBindings[buttonId] || buttonId;
  }

  public setPlaying(playing: boolean) {
    if (this.isPlaying === playing) return;
    this.isPlaying = playing;
    if (playing && this.currentTimeMs >= this.sequence.duration_ms) {
      this.currentTimeMs = 0;
      this.prevEvaluatedMs = null;
    }
    this.callbacks.onPlayStateChange(playing);
    if (playing) {
      this.lastFrameTimestamp = performance.now();
      this.ensureLoopRunning();
    }
  }

  public seek(ms: number) {
    const clamped = Math.max(0, Math.min(this.sequence.duration_ms, ms));
    this.currentTimeMs = clamped;
    this.prevEvaluatedMs = null;
    this.evaluateAndApplyFrame(0.032, true, !this.isPlaying);
    this.pushHudState(true);
    this.ensureLoopRunning();
  }

  /**
   * Mirrors real physical Bluetooth controller / keyboard / mouse button presses directly onto the 3D hardware.
   */
  public setHardwareInputs(inputs: Record<string, { value: number; color: string }>) {
    this.hardwareInputs = { ...inputs };
    this.evaluateAndApplyFrame(0.016, false);
    this.ensureLoopRunning();
  }

  /**
   * Fires a studio pedestal shockwave ring in the feedback color (emerald on hit, crimson on mistake).
   */
  public triggerFeedbackPulse(hexColor: string) {
    this.stage.spawnShockwave(hexColor);
    this.ensureLoopRunning();
  }

  private resolveTouchCoordinate(event: SequenceEvent): { x: number; y: number } {
    if (event.touch) return event.touch;
    const spec = DEVICE_BUTTONS.ipad.find((b) => b.id === event.target_mesh);
    if (spec?.defaultTouch) return spec.defaultTouch;
    return { x: 0.5, y: 0.5 };
  }

  private evaluateAndApplyFrame(dt: number, triggerEffects: boolean, snapShowcase = false): boolean {
    let needsMoreFrames = false;

    const frame = evaluateTimelineFrame(
      this.sequence,
      this.currentTimeMs,
      this.prevEvaluatedMs,
    );
    this.prevEvaluatedMs = this.currentTimeMs;

    // Trigger shockwaves & iOS touch ripples on newly entered button presses
    if (triggerEffects && frame.newlyTriggered.length > 0) {
      this.shakeEnergy = Math.min(0.9, this.shakeEnergy + 0.5);
      for (const evt of frame.newlyTriggered) {
        this.stage.spawnShockwave(evt.color);
        if (this.deviceType === 'ipad' && !this.surfaceAnchors[evt.target_mesh]) {
          const coord = this.resolveTouchCoordinate(evt);
          this.spawnIpadTouchRipple(coord.x, coord.y, evt.color);
        }
      }
    }

    // Build lookup of active mesh intensities & active button IDs
    const activeMeshLookup = new Map<
      string,
      { intensity: number; color: string; tiltX: number; tiltY: number }
    >();
    const activeButtonLookup = new Map<string, { intensity: number; color: string }>();
    for (const item of frame.activeEvents) {
      const btnId = item.event.target_mesh;
      const existingBtn = activeButtonLookup.get(btnId);
      if (!existingBtn || item.intensity > existingBtn.intensity) {
        activeButtonLookup.set(btnId, {
          intensity: item.intensity,
          color: item.event.color,
        });
      }

      const concreteMesh = this.resolveMeshNameForButton(btnId);
      const skipWholeMeshGlow =
        this.deviceType === 'ipad' ||
        (Boolean(this.surfaceAnchors[btnId]) && this.pickableMeshes.length <= 2);

      if (!skipWholeMeshGlow) {
        const existing = activeMeshLookup.get(concreteMesh);
        if (!existing || item.intensity > existing.intensity) {
          activeMeshLookup.set(concreteMesh, {
            intensity: item.intensity,
            color: item.event.color,
            tiltX: item.event.tilt?.x ?? 0,
            tiltY: item.event.tilt?.y ?? 0,
          });
        }
      }
    }

    // Overlay real-time physical Bluetooth/Hardware button presses (takes priority for live hit/error glow!)
    for (const [btnId, hw] of Object.entries(this.hardwareInputs)) {
      if (hw.value <= 0.01) continue;
      activeButtonLookup.set(btnId, {
        intensity: Math.max(0.45, Math.min(1, hw.value)),
        color: hw.color,
      });
      const concreteMesh = this.resolveMeshNameForButton(btnId);
      const skipWholeMeshGlow =
        this.deviceType === 'ipad' ||
        (Boolean(this.surfaceAnchors[btnId]) && this.pickableMeshes.length <= 2);
      if (!skipWholeMeshGlow) {
        activeMeshLookup.set(concreteMesh, {
          intensity: Math.max(0.55, Math.min(1, hw.value)),
          color: hw.color,
          tiltX: 0,
          tiltY: 0,
        });
      }
    }

    // Animate exact 3D Surface Anchor Pins (when provided via props/backend API)
    for (const [btnId, pin] of this.anchorVisuals.entries()) {
      const active = activeButtonLookup.get(btnId);
      if (active && active.intensity > 0.01) {
        pin.group.visible = true;
        pin.outerMat.color.set(active.color);
        pin.pulseMat.color.set(active.color);
        pin.backingMat.opacity = 0.78 * active.intensity;
        pin.outerMat.opacity = 0.96 * active.intensity;
        pin.coreMat.opacity = 1.0 * active.intensity;
        const ringScale = 0.92 + active.intensity * 0.28;
        pin.outerRing.scale.setScalar(ringScale);
        pin.backingDisc.scale.setScalar(ringScale);
        pin.coreDot.scale.setScalar(0.85 + active.intensity * 0.35);

        pin.pulsePhase = (pin.pulsePhase + dt * 1.65) % 1;
        const easeOut = 1 - Math.pow(1 - pin.pulsePhase, 3);
        pin.pulseRing.scale.setScalar(0.9 + easeOut * 1.9);
        pin.pulseMat.opacity = Math.pow(1 - pin.pulsePhase, 1.5) * 0.85 * active.intensity;
        needsMoreFrames = true;
      } else {
        pin.group.visible = false;
        pin.pulseMat.opacity = 0;
        pin.pulsePhase = 0;
      }
    }

    // Physical depression & emissive glow on mapped hardware meshes
    for (const [meshName, state] of this.meshMap.entries()) {
      const active = activeMeshLookup.get(meshName);
      const targetPress = active && this.deviceType !== 'ipad' ? Math.min(1, active.intensity) : 0;
      const previousPress = state.pressSpring.value;

      // Snappy second-order spring: fast attack, tiny mechanical overshoot on release
      state.pressSpring = stepSpring1D(state.pressSpring, targetPress, dt, 460, 26);
      state.currentPress = THREE.MathUtils.clamp(state.pressSpring.value, -0.18, 1.2);

      if (targetPress > 0.04 && previousPress < 0.04) {
        state.flash = 1;
      }

      if (state.flash > 0.001) {
        state.flash *= Math.exp(-9 * dt);
        needsMoreFrames = true;
      }

      if (
        Math.abs(state.pressSpring.velocity) > 0.002 ||
        Math.abs(state.pressSpring.value - targetPress) > 0.002
      ) {
        needsMoreFrames = true;
      }

      _vec3
        .copy(state.pressAxis)
        .multiplyScalar(state.pressDistance * Math.max(0, state.currentPress));

      if (state.pressRotation) {
        // Triggers & shoulder buttons pivot on their hinge, like real hardware
        const amount = Math.max(0, state.currentPress);
        state.mesh.rotation.set(
          state.baseRotation.x + state.pressRotation.x * amount,
          state.baseRotation.y + state.pressRotation.y * amount,
          state.baseRotation.z + state.pressRotation.z * amount,
        );
        state.mesh.position.copy(state.basePosition).addScaledVector(_vec3, 0.25);
      } else if (state.stickTilt && active) {
        // Analog sticks tilt toward the demonstrated direction instead of only sinking
        const amount = Math.max(0, state.currentPress);
        state.mesh.rotation.set(
          state.baseRotation.x + active.tiltY * 0.55 * amount,
          state.baseRotation.y,
          state.baseRotation.z - active.tiltX * 0.55 * amount,
        );
        state.mesh.position.copy(state.basePosition).addScaledVector(_vec3, 0.45);
      } else {
        state.mesh.rotation.copy(state.baseRotation);
        state.mesh.position.copy(state.basePosition).add(_vec3);
      }

      for (let i = 0; i < state.materials.length; i++) {
        const mat = state.materials[i];
        if (active && active.intensity > 0.01) {
          _color.set(active.color);
          mat.emissive.copy(_color);
          mat.emissiveIntensity = 0.22 + active.intensity * 1.05 + state.flash * 0.8;
        } else {
          mat.emissive.copy(state.baseEmissive[i]);
          mat.emissiveIntensity = state.baseEmissiveIntensity[i] + state.flash * 0.55;
        }
      }
    }

    // ------------------------------------------------------------------
    // Real two-hand grip: the finger that owns the control performs the press
    // ------------------------------------------------------------------
    const guideEvent = frame.activeEvents[0] ?? null;
    const guideAnchor = guideEvent
      ? this.buttonAnchors.get(guideEvent.event.target_mesh)
      : undefined;
    const pressAmount = guideEvent ? THREE.MathUtils.clamp(guideEvent.intensity, 0, 1) : 0;

    // Exploded-view / X-ray spring step
    if (this.inspectSystem.update(dt)) needsMoreFrames = true;

    // Calm, readable framing: the hardware must never swing around while a button is taught.    // Only a whisper of parallax is kept so nothing feels frozen.
    const tiltTarget = frame.targetTilt;
    const poseIn = frame.targetShowcasePose;
    const showcaseTarget = {
      x: THREE.MathUtils.clamp(poseIn.x * 0.12, -0.06, 0.06),
      y: THREE.MathUtils.clamp(poseIn.y * 0.16, -0.07, 0.07),
      z: THREE.MathUtils.clamp(poseIn.z * 0.12, -0.05, 0.05),
    };
    const liftTarget = THREE.MathUtils.clamp(frame.targetLiftY * 0.25, 0, 0.06);

    if (snapShowcase) {
      this.showcaseSpring = {
        x: { value: showcaseTarget.x, velocity: 0 },
        y: { value: showcaseTarget.y, velocity: 0 },
        z: { value: showcaseTarget.z, velocity: 0 },
      };
      this.liftSpring = { value: liftTarget, velocity: 0 };
    } else {
      this.showcaseSpring = stepSpring3D(this.showcaseSpring, showcaseTarget, dt, 62, 15);
      this.liftSpring = stepSpring1D(this.liftSpring, liftTarget, dt, 62, 15);
    }

    this.springTilt = stepSpring3D(this.springTilt, tiltTarget, dt, 185, 16);

    // Continuous cinematic idle: breathing float, pointer parallax and press shockwave
    this.floatClock += dt;
    const floatAmp = this.isPlaying ? 1 : 0.7;
    const floatOffsetY = Math.sin(this.floatClock * 1.35) * 0.03 * floatAmp;
    const floatSwayY = Math.sin(this.floatClock * 0.58) * 0.014 * floatAmp;

    // Responsive mouse-parallax tilt, damped so it feels like a heavy hero prop
    this.pointerSmooth.lerp(this.pointerTarget, 1 - Math.exp(-5.5 * dt));
    needsMoreFrames = true;

    // Haptic-style micro-shake impulse on every fresh button press
    this.shakeEnergy *= Math.exp(-7.5 * dt);
    let shakeX = 0;
    let shakeY = 0;
    let shakeZ = 0;
    if (this.shakeEnergy > 0.001) {
      const shakeClock = this.floatClock * 64;
      const amp = this.shakeEnergy * 0.02;
      shakeX = Math.sin(shakeClock * 1.7) * amp;
      shakeZ = Math.cos(shakeClock * 1.31) * amp * 0.7;
      shakeY = Math.sin(shakeClock * 2.1) * amp * 0.3;
      needsMoreFrames = true;
    }

    this.devicePivot.rotation.set(
      this.showcaseSpring.x.value + this.springTilt.x.value - this.pointerSmooth.y * 0.03,
      this.showcaseSpring.y.value + this.springTilt.y.value + this.pointerSmooth.x * 0.04 + floatSwayY * 0.5,
      this.showcaseSpring.z.value + this.springTilt.z.value + this.pointerSmooth.x * 0.01,
    );
    this.devicePivot.position.set(
      shakeX,
      this.basePivotY + this.liftSpring.value + floatOffsetY + shakeY,
      shakeZ,
    );

    // Post-processing animation: grain drift + depth-of-field locked on the hardware
    if (this.gradePass) {
      this.gradePass.uniforms.uTime.value += dt;
    }
    if (this.bokehPass) {
      this.bokehPass.uniforms.focus.value = this.camera.position.distanceTo(
        this.devicePivot.position,
      );
      this.bokehPass.uniforms.aspect.value = this.camera.aspect;
    }

    // Smooth background 3D monument rise transition & subtle ambient studio sway
    if (this.bgTransitionProgress < 1) {
      this.bgTransitionProgress = Math.min(1, this.bgTransitionProgress + dt * 2.8);
      const easeOut = 1 - Math.pow(1 - this.bgTransitionProgress, 3);
      this.backgroundPivot.position.y = this.bgBaseY - 0.55 * (1 - easeOut);
      this.backgroundPivot.scale.setScalar(this.bgTargetScale * (0.92 + 0.08 * easeOut));
      needsMoreFrames = true;
    }
    if (this.isPlaying && this.currentBgRoot) {
      this.backgroundPivot.rotation.y = Math.sin(this.floatClock * 0.55) * 0.055;
      if (this.currentBgAccent) {
        this.currentBgAccent.rotation.z = Math.sin(this.floatClock * 0.8) * 0.04;
      }
    }

    const springMoving =
      Math.abs(this.springTilt.x.velocity) > 0.001 ||
      Math.abs(this.springTilt.y.velocity) > 0.001 ||
      Math.abs(this.springTilt.z.velocity) > 0.001 ||
      Math.abs(this.springTilt.x.value - tiltTarget.x) > 0.001 ||
      Math.abs(this.springTilt.y.value - tiltTarget.y) > 0.001 ||
      Math.abs(this.springTilt.z.value - tiltTarget.z) > 0.001 ||
      Math.abs(this.showcaseSpring.x.velocity) > 0.001 ||
      Math.abs(this.showcaseSpring.y.velocity) > 0.001 ||
      Math.abs(this.showcaseSpring.z.velocity) > 0.001 ||
      Math.abs(this.showcaseSpring.x.value - showcaseTarget.x) > 0.001 ||
      Math.abs(this.showcaseSpring.y.value - showcaseTarget.y) > 0.001 ||
      Math.abs(this.showcaseSpring.z.value - showcaseTarget.z) > 0.001 ||
      Math.abs(this.liftSpring.velocity) > 0.001 ||
      Math.abs(this.liftSpring.value - liftTarget) > 0.001;

    if (springMoving) needsMoreFrames = true;

    // Update iOS 3D Touch Ripples
    for (const slot of this.touchRipples) {
      if (!slot.active) continue;
      slot.age += dt;
      const t = slot.age / slot.duration;
      if (t >= 1) {
        slot.active = false;
        slot.group.visible = false;
        continue;
      }
      const easeOut = 1 - Math.pow(1 - t, 3);
      slot.outerRing.scale.setScalar(0.55 + easeOut * 2.15);
      slot.innerRing.scale.setScalar(0.4 + easeOut * 1.35);
      slot.coreDot.scale.setScalar(1.05 - easeOut * 0.45);
      slot.outerMat.opacity = Math.pow(1 - t, 1.5) * 0.92;
      slot.innerMat.opacity = Math.pow(1 - t, 1.2) * 0.85;
      slot.coreMat.opacity = Math.pow(1 - t, 1.8) * 0.95;
      needsMoreFrames = true;
    }

    // Update stage shockwaves & pedestal glow
    if (this.stage.update(dt)) {
      needsMoreFrames = true;
    }

    // Smooth cinematic camera preset glide (damped dolly between platforms)
    if (this.cameraTargetPos && this.cameraTargetLook) {
      const camAlpha = 1 - Math.exp(-4.8 * dt);
      this.camera.position.lerp(this.cameraTargetPos, camAlpha);
      this.controls.target.lerp(this.cameraTargetLook, camAlpha);
      if (
        this.camera.position.distanceTo(this.cameraTargetPos) < 0.015 &&
        this.controls.target.distanceTo(this.cameraTargetLook) < 0.015
      ) {
        this.camera.position.copy(this.cameraTargetPos);
        this.controls.target.copy(this.cameraTargetLook);
        this.cameraTargetPos = null;
        this.cameraTargetLook = null;
      } else {
        needsMoreFrames = true;
      }
    }

    return needsMoreFrames;
  }

  private pushHudState(force: boolean) {
    const now = performance.now();
    const frame = evaluateTimelineFrame(this.sequence, this.currentTimeMs, this.currentTimeMs);
    const activeEvts = frame.activeEvents.map((a) => a.event);
    const activeKey = activeEvts.map((e) => e.id).join(',');
    const timeChanged = Math.abs(this.currentTimeMs - this.lastPushedTimeMs) > 0.5;

    // Idle showcase keeps rendering smoothly but stops pushing React state every frame
    if (
      force ||
      activeKey !== this.lastActiveKey ||
      (timeChanged && now - this.lastHudPushMs >= 64)
    ) {
      this.lastHudPushMs = now;
      this.lastPushedTimeMs = this.currentTimeMs;
      this.lastActiveKey = activeKey;
      this.callbacks.onTimeUpdate(this.currentTimeMs, activeEvts);
    }
  }

  private renderScene() {
    this.controls.update();
    if (this.isSoftwareGl || !this.composer) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    try {
      this.composer.render();
    } catch {
      // Degrade in stages: drop the expensive DoF first, then fall back to a plain render
      if (this.dofEnabled && this.bokehPass) {
        this.dofEnabled = false;
        this.buildComposer();
        try {
          this.composer?.render();
          return;
        } catch {
          this.composer = null;
        }
      } else {
        this.composer = null;
      }
      this.renderer.render(this.scene, this.camera);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const startMs = performance.now();
    const poll = () => {
      if (this.destroyed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED && performance.now() - startMs < 180) {
        this.timerId = window.setTimeout(poll, 8);
      } else {
        if (sync) gl.deleteSync(sync);
        this.timerId = window.setTimeout(cb, 40);
      }
    };
    this.timerId = window.setTimeout(poll, 8);
  }

  private requestRender() {
    if (this.destroyed || this.continuousActive) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.rafId = requestAnimationFrame(() => {
      if (this.destroyed) return;
      this.renderDirty = false;
      this.renderScene();
      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty && !this.continuousActive) {
          this.requestRender();
        }
      };
      if (this.isSoftwareGl) this.afterDraw(done);
      else done();
    });
  }

  private ensureLoopRunning() {
    if (this.destroyed || this.continuousActive) return;
    this.continuousActive = true;
    this.lastFrameTimestamp = performance.now();
    this.tick();
  }

  private tick = () => {
    if (this.destroyed) return;

    const now = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (now - this.lastFrameTimestamp) / 1000));
    this.lastFrameTimestamp = now;

    // Idle showcase breathes at a cooler cadence; playback and interaction run full speed
    const idleCadence =
      !this.isPlaying && this.pointerSmooth.lengthSq() < 0.0004 && this.shakeEnergy < 0.02;
    const minFrameMs = this.isSoftwareGl ? 1000 / 30 : idleCadence ? 1000 / 36 : 0;
    if (minFrameMs > 0 && now - this.lastRenderStamp < minFrameMs) {
      this.rafId = requestAnimationFrame(this.tick);
      return;
    }
    this.lastRenderStamp = now;

    if (this.isPlaying) {
      this.currentTimeMs += dt * 1000 * this.playbackRate;
      if (this.currentTimeMs >= this.sequence.duration_ms) {
        if (this.loopEnabled) {
          this.currentTimeMs = this.currentTimeMs % Math.max(1, this.sequence.duration_ms);
          this.prevEvaluatedMs = null;
          this.callbacks.onLoopRestart?.();
        } else {
          this.currentTimeMs = this.sequence.duration_ms;
          this.isPlaying = false;
          this.callbacks.onPlayStateChange(false);
        }
      }
    }

    const stillAnimating = this.evaluateAndApplyFrame(dt, true);
    this.pushHudState(false);
    this.renderScene();

    if (this.isPlaying || stillAnimating) {
      if (this.isSoftwareGl) {
        this.afterDraw(this.tick);
      } else {
        this.rafId = requestAnimationFrame(this.tick);
      }
    } else {
      this.continuousActive = false;
      this.renderBusy = false;
    }
  };

  private handleResize = () => {
    if (this.destroyed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(width, height);
    }
    if (this.gradePass) {
      this.gradePass.uniforms.uResolution.value.set(width, height);
    }
    if (this.dofEnabled && !this.isSoftwareGl && Boolean(this.bokehPass) !== (width >= 900)) {
      this.buildComposer();
    }
    this.applyResponsiveCameraPreset(this.deviceType, true);
    const framing = this.getBackgroundFraming(this.deviceType);
    this.bgBaseY = framing.y;
    this.bgTargetScale = framing.scale;
    this.backgroundPivot.position.set(0, framing.y, framing.z);
    this.backgroundPivot.scale.setScalar(framing.scale);
    this.requestRender();
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handlePointerMove = (event: PointerEvent) => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    this.pointerTarget.set(
      THREE.MathUtils.clamp(x, -1, 1),
      THREE.MathUtils.clamp(y, -1, 1),
    );
  };

  private handlePointerLeave = () => {
    this.pointerTarget.set(0, 0);
  };

  public dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.timerId);

    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('pointerleave', this.handlePointerLeave);
    this.renderer.domElement.removeEventListener('pointercancel', this.handlePointerLeave);

    this.clearCurrentDevice();
    this.clearBackgroundMonument();
    this.inspectSystem.dispose();
    this.stage.dispose();
    this.controls.dispose();
    this.rippleOuterGeo.dispose();
    this.rippleInnerGeo.dispose();
    this.rippleDotGeo.dispose();
    this.pinBackingGeo.dispose();
    this.pinOuterGeo.dispose();
    this.pinCoreGeo.dispose();
    this.pinPulseGeo.dispose();
    this.envRT?.dispose();
    this.backdropTexture?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
