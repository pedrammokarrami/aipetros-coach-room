/**
 * TrainingRoomScene — the fixed-camera three.js room controller.
 *
 * Camera rules enforced here:
 *  - no OrbitControls, no pointer-drag orbiting, no pinch/wheel zoom;
 *  - the camera sits on a designed cinematic framing and only ever moves when
 *    the application itself runs a station focus transition;
 *  - every preset is clamped inside the room shell so nothing clips a wall.
 */
import * as THREE from 'three';
import {
  ROOM,
  buildArchitecture,
  buildConsoleStation,
  buildProjectorStation,
  buildWhiteboardStation,
  collectInteractives,
  slab,
  type ConsoleStation,
  type ProjectorStation,
  type WhiteboardStation,
} from './roomBuilders';
import { buildMaterials, type RoomMaterialSet } from './roomTextures';
import { GENRE_THEMES, posterTexture, type RoomGenre } from './roomGenres';
import { BoardSurface, ScreenSurface } from './surfacePainters';
import type {
  InstructorView,
  LessonView,
  PlatformId,
  ProjectorState,
  StationId,
} from './types';

export interface TrainingRoomCallbacks {
  onHoverChange: (station: StationId | null, platform: PlatformId | null) => void;
  onActivate: (station: StationId, platform: PlatformId | null) => void;
}

interface CameraPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

const CAMERA_POSES: Record<'overview' | StationId, CameraPose> = {
  overview: {
    position: new THREE.Vector3(0, 1.72, 6.15),
    target: new THREE.Vector3(0.1, 1.36, -2.1),
  },
  projector: {
    position: new THREE.Vector3(-1.15, 1.66, 1.25),
    target: new THREE.Vector3(-1.75, 1.74, -4.4),
  },
  whiteboard: {
    position: new THREE.Vector3(0.75, 1.66, 0.15),
    target: new THREE.Vector3(1.95, 1.72, -4.4),
  },
  console: {
    position: new THREE.Vector3(0.55, 1.58, 3.55),
    target: new THREE.Vector3(1.55, 1.0, 0.35),
  },
};

const FOCUS_TRANSITION_MS = 1150;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function clampToRoom(point: THREE.Vector3): THREE.Vector3 {
  const inset = 0.45;
  return point.set(
    THREE.MathUtils.clamp(point.x, -ROOM.width / 2 + inset, ROOM.width / 2 - inset),
    THREE.MathUtils.clamp(point.y, 1.05, ROOM.height - 0.35),
    THREE.MathUtils.clamp(point.z, ROOM.frontZ + inset, ROOM.backZ - inset),
  );
}

/** Procedural studio environment for believable specular reflections. */
function buildEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, '#0a1622');
    gradient.addColorStop(0.45, '#152232');
    gradient.addColorStop(0.7, '#0a1018');
    gradient.addColorStop(1, '#04070b');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Softbox strips that create the long metallic highlights.
    const strip = (x: number, y: number, w: number, h: number, alpha: number) => {
      const grd = ctx.createLinearGradient(x, y, x + w, y + h);
      grd.addColorStop(0, `rgba(210,235,255,${alpha})`);
      grd.addColorStop(1, 'rgba(120,170,220,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(x, y, w, h);
    };
    strip(40, 30, 150, 26, 0.9);
    strip(300, 44, 180, 20, 0.7);
    strip(60, 190, 120, 12, 0.35);

    const texture = new THREE.CanvasTexture(canvas);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.colorSpace = THREE.SRGBColorSpace;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = pmrem.fromEquirectangular(texture);
    texture.dispose();
    pmrem.dispose();
    return target.texture;
  } catch {
    return null;
  }
}

export class TrainingRoomScene {
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: TrainingRoomCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly clock = new THREE.Clock();

  private readonly materials: RoomMaterialSet;
  private readonly projector: ProjectorStation;
  private readonly whiteboard: WhiteboardStation;
  private readonly consoleStation: ConsoleStation;
  private readonly interactives: THREE.Object3D[];
  private readonly screenSurface = new ScreenSurface();
  private readonly boardSurface = new BoardSurface();
  private readonly hoverRing: THREE.Mesh;
  private readonly screenGlow: THREE.PointLight;
  private readonly keyLight: THREE.SpotLight;
  private readonly ambient: THREE.AmbientLight;
  private readonly hemisphere: THREE.HemisphereLight;
  private readonly boardFill: THREE.PointLight;
  private disposables: Array<{ dispose: () => void }> = [];

  private raf = 0;
  private paused = false;
  private disposed = false;
  private hovered: { station: StationId; platform: PlatformId | null } | null = null;

  // Camera transition state.
  private cameraFrom: CameraPose = {
    position: CAMERA_POSES.overview.position.clone(),
    target: CAMERA_POSES.overview.target.clone(),
  };
  private cameraTo: CameraPose = {
    position: CAMERA_POSES.overview.position.clone(),
    target: CAMERA_POSES.overview.target.clone(),
  };
  private cameraT = 1;
  private readonly posterMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly posterPhotos = new Map<string, THREE.Texture>();
  private genre: RoomGenre = 'strategy';
  private currentTarget: StationId | null = null;
  private lookAt = CAMERA_POSES.overview.target.clone();

  // Lesson/state mirror.
  private lesson: LessonView | null = null;
  private instructor: InstructorView | null = null;
  private stepIndex = 0;
  private projectorState: ProjectorState = 'OFF';
  private platform: PlatformId = 'ps5';
  private activeButtons: string[] = [];
  private isSpeaking = false;
  private lightMode: 'cinema' | 'classroom' = 'cinema';
  private bootProgress = 0;
  private elapsedSec = 0;
  private durationSec = 0;
  private lastScreenPaint = 0;
  private boardImage: HTMLImageElement | null = null;

  private pointerDownAt: { x: number; y: number; t: number } | null = null;
  private readonly onPointerDown: (event: PointerEvent) => void;
  private readonly onPointerMove: (event: PointerEvent) => void;
  private readonly onPointerUp: (event: PointerEvent) => void;
  private readonly onPointerLeave: () => void;
  private readonly onContextMenu: (event: Event) => void;
  private readonly onResize: () => void;

  constructor(canvas: HTMLCanvasElement, callbacks: TrainingRoomCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene.background = new THREE.Color(0x0a0f16);
    this.scene.fog = new THREE.Fog(0x0d131b, 24, 52);

    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 60);
    this.camera.position.copy(CAMERA_POSES.overview.position);
    this.lookAt.copy(CAMERA_POSES.overview.target);
    this.camera.lookAt(this.lookAt);

    const environment = buildEnvironment(this.renderer);
    if (environment) this.scene.environment = environment;

    this.materials = buildMaterials();
    const architecture = buildArchitecture(this.materials);
    this.scene.add(architecture.group);

    this.projector = buildProjectorStation(this.materials);
    this.scene.add(this.projector.group);

    this.whiteboard = buildWhiteboardStation(this.materials);
    this.scene.add(this.whiteboard.group);

    this.consoleStation = buildConsoleStation(this.materials);
    this.scene.add(this.consoleStation.group);

    this.interactives = collectInteractives(this.projector, this.whiteboard, this.consoleStation);

    this.projector.screenMaterial.map = this.screenSurface.texture;
    this.projector.screenMaterial.color.set(0xffffff);
    this.projector.screenMaterial.needsUpdate = true;

    this.whiteboard.boardMaterial.map = this.boardSurface.texture;
    this.whiteboard.boardMaterial.needsUpdate = true;

    // Lighting rig.
    this.ambient = new THREE.AmbientLight(0x8fa2b8, 1.15);
    this.scene.add(this.ambient);

    this.hemisphere = new THREE.HemisphereLight(0xa8bcd4, 0x2a2620, 1.0);
    this.scene.add(this.hemisphere);

    this.keyLight = new THREE.SpotLight(0xcfe2f5, 105, 18, 0.92, 0.72, 1.5);
    this.keyLight.position.set(0.2, 3.05, -0.6);
    this.keyLight.target.position.set(0.2, 0, -2.2);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.bias = -0.0016;
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 14;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const fillLight = new THREE.PointLight(0x6ba7e0, 6.5, 9, 2);
    fillLight.position.set(4.1, 2.35, 1.3);
    this.scene.add(fillLight);

    this.boardFill = new THREE.PointLight(0xbfe0ff, 8, 9, 2);
    this.boardFill.position.set(1.95, 2.5, -3.2);
    this.scene.add(this.boardFill);

    // Soft ceiling light strips so the room reads as a lit studio.
    for (const strip of [
      { x: -2.4, y: 3.05, z: -1.6 },
      { x: 2.4, y: 3.05, z: 1.8 },
      { x: 0, y: 3.1, z: 4.6 },
    ]) {
      const light = new THREE.PointLight(0xf4efe2, 11, 11, 2);
      light.position.set(strip.x, strip.y, strip.z);
      this.scene.add(light);
    }

    this.screenGlow = new THREE.PointLight(0x9cc9ff, 0, 9, 2);
    this.screenGlow.position.copy(this.projector.screenCenter);
    this.screenGlow.position.z += 0.9;
    this.scene.add(this.screenGlow);

    const ringMaterial = new THREE.MeshBasicMaterial({
      color: 0x7fd3ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.hoverRing = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.235, 40), ringMaterial);
    this.hoverRing.rotation.x = -Math.PI / 2;
    this.hoverRing.position.set(0, -10, 0);
    this.scene.add(this.hoverRing);
    this.disposables.push(ringMaterial, this.hoverRing.geometry as unknown as { dispose: () => void });

    this.buildPosters();
    this.setGenre(this.genre);

    this.onPointerDown = (event: PointerEvent) => {
      this.pointerDownAt = { x: event.clientX, y: event.clientY, t: performance.now() };
    };
    this.onPointerMove = (event: PointerEvent) => {
      this.updatePointer(event.clientX, event.clientY);
      this.updateHover();
    };
    this.onPointerUp = (event: PointerEvent) => {
      const start = this.pointerDownAt;
      this.pointerDownAt = null;
      if (!start) return;
      const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
      const elapsed = performance.now() - start.t;
      if (moved > 10 || elapsed > 900) return;
      this.updatePointer(event.clientX, event.clientY);
      const hit = this.pick();
      if (hit) this.callbacks.onActivate(hit.station, hit.platform);
    };
    this.onPointerLeave = () => {
      this.pointerDownAt = null;
      this.setHover(null);
    };
    // Block the browser's own gestures so the fixed camera can never be moved.
    this.onContextMenu = (event: Event) => event.preventDefault();
    this.onResize = () => this.resize();

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerLeave);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.style.touchAction = 'manipulation';
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.resize();
    this.paintScreen(true);
    this.paintBoard(true);
  }

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    } else if (!this.disposed && !this.paused && this.raf === 0) {
      this.loop();
    }
  };

  private resize(): void {
    const parent = this.canvas.parentElement;
    const width = Math.max(1, parent?.clientWidth ?? this.canvas.clientWidth);
    const height = Math.max(1, parent?.clientHeight ?? this.canvas.clientHeight);
    const aspect = width / height;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);

    // The horizontal field of view is kept constant on every screen, so a phone,
    // a tablet and a desktop all show the same width of the studio; the vertical
    // field follows from the viewport's aspect ratio and fills it edge to edge.
    const horizontalFov = THREE.MathUtils.degToRad(60);
    this.camera.aspect = aspect;
    this.camera.fov = THREE.MathUtils.radToDeg(
      2 * Math.atan(Math.tan(horizontalFov / 2) / Math.max(0.2, aspect)),
    );
    this.camera.updateProjectionMatrix();
    this.applyPose(1);
  }

  /* ---------------------------------------------------------------- state */

  setLesson(lesson: LessonView | null, instructor: InstructorView | null): void {
    this.lesson = lesson;
    this.instructor = instructor;
    this.stepIndex = 0;
    this.durationSec = this.resolveDuration(lesson);
    this.loadBoardImage(lesson);
    this.paintScreen(true);
    this.paintBoard(true);
  }

  setStep(index: number): void {
    this.stepIndex = index;
    this.paintScreen(true);
    this.paintBoard(true);
  }

  setProjectorState(state: ProjectorState): void {
    this.projectorState = state;
    if (state === 'PLAYING_LESSON') {
      this.elapsedSec = Math.min(this.elapsedSec, this.durationSec);
    }
    this.paintScreen(true);
  }

  setProjectionTime(elapsed: number, duration: number): void {
    this.elapsedSec = elapsed;
    if (duration > 0) this.durationSec = duration;
  }

  setRoomLightMode(mode: 'cinema' | 'classroom'): void {
    this.lightMode = mode;
    this.paintScreen(true);
  }

  /**
   * Re-dress the same studio for a genre: palette, lighting and wall posters.
   * Geometry never moves, so the three stations stay where they are.
   */
  setGenre(genre: RoomGenre): void {
    // A persisted state from before genres existed has no genre yet.
    const theme = GENRE_THEMES[genre] ?? GENRE_THEMES.strategy;
    this.genre = theme.id;

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.set(theme.bg);
    }
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.set(theme.bg);
    }

    this.materials.wall.color.set(theme.wallTint);
    this.materials.floor.color.set(theme.floorTint);
    this.materials.trimLight.color.set(theme.accent);
    this.materials.accentLight.color.set(theme.accent);
    this.materials.accentLight.emissive.set(theme.accent);

    this.ambient.color.set(
      new THREE.Color(theme.accent).lerp(new THREE.Color(0xffffff), 0.72),
    );
    this.hemisphere.color.set(theme.accent);
    this.hemisphere.groundColor.set(theme.bg);
    this.keyLight.color.set(theme.keyLight);
    this.boardFill.color.set(theme.accent);
    this.screenGlow.color.set(theme.accent);

    this.posterMaterials.forEach((material, index) => {
      const photo = this.posterPhotos.get(`${theme.id}:${index % 3}`);
      material.map = photo ?? posterTexture(theme.id, index);
      material.emissive.set(theme.accent);
      material.needsUpdate = true;
      this.loadPosterPhoto(material, index);
    });

    this.paintScreen(true);
    this.paintBoard(true);
  }

  /**
   * Four game photos on the one wall band that nothing else uses: above the
   * projector screen and the board, so no station, screen or frame is covered.
   */
  private buildPosters(): void {
    const frontZ = ROOM.frontZ + 0.07;
    const frames: Array<{ x: number; y: number; w: number; h: number }> = [
      { x: -3.0, y: 3.0, w: 0.98, h: 0.56 },
      { x: -1.6, y: 3.0, w: 0.72, h: 0.5 },
      { x: 0.6, y: 3.0, w: 1.34, h: 0.56 },
      { x: 2.6, y: 3.0, w: 0.62, h: 0.46 },
    ];

    frames.forEach((frame, index) => {
      const group = new THREE.Group();
      group.position.set(frame.x, frame.y, frontZ);

      const border = new THREE.Mesh(
        slab(frame.w + 0.09, frame.h + 0.09, 0.05, 0.02, 0.006),
        this.materials.aluminium,
      );
      border.position.z = -0.02;
      group.add(border);

      const cachedPhoto = this.posterPhotos.get(`${this.genre}:${index % 3}`);
      const faceMaterial = new THREE.MeshStandardMaterial({
        map: cachedPhoto ?? null,
        color: cachedPhoto ? 0xffffff : 0x0d1219,
        roughness: 0.5,
        metalness: 0.0,
        emissive: new THREE.Color(GENRE_THEMES[this.genre].accent),
        emissiveIntensity: 0.12,
      });
      this.posterMaterials.push(faceMaterial);
      this.disposables.push(faceMaterial);
      this.loadPosterPhoto(faceMaterial, index);

      const face = new THREE.Mesh(new THREE.PlaneGeometry(frame.w, frame.h), faceMaterial);
      face.position.z = 0.014;
      group.add(face);

      this.scene.add(group);
    });
  }

  /** Swap a frame's procedural print for the genre's real game art. */
  private loadPosterPhoto(material: THREE.MeshStandardMaterial, index: number): void {
    const urls = GENRE_THEMES[this.genre].posterUrls;
    if (!urls.length) return;
    const genre = this.genre;
    const slot = index % urls.length;
    const key = `${genre}:${slot}`;
    const cached = this.posterPhotos.get(key);
    if (cached) {
      material.map = cached;
      material.color.set(0xffffff);
      material.needsUpdate = true;
      return;
    }
    new THREE.TextureLoader().load(urls[slot], (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      this.posterPhotos.set(key, texture);
      if (this.disposed || this.genre !== genre) return;
      material.color.set(0xffffff);
      material.map = texture;
      material.needsUpdate = true;
    });
  }

  setPlatform(platform: PlatformId): void {
    this.platform = platform;
    this.paintBoard(true);
  }

  setActiveButtons(ids: string[]): void {
    this.activeButtons = ids;
    this.paintBoard(true);
  }

  setSpeaking(isSpeaking: boolean): void {
    this.isSpeaking = isSpeaking;
    this.paintScreen(true);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    } else if (!this.disposed && this.raf === 0 && !document.hidden) {
      this.loop();
    }
  }

  focus(station: StationId | null): void {
    this.currentTarget = station;
    this.cameraFrom = {
      position: this.camera.position.clone(),
      target: this.lookAt.clone(),
    };
    this.cameraTo = {
      position: CAMERA_POSES[station ?? 'overview'].position.clone(),
      target: CAMERA_POSES[station ?? 'overview'].target.clone(),
    };
    this.cameraT = 0;
    if (this.paused) this.applyPose(1);
  }

  /* -------------------------------------------------------------- helpers */

  private resolveDuration(lesson: LessonView | null): number {
    if (!lesson) return 0;
    const chapters = lesson.chapters;
    if (chapters.length > 0) {
      const last = chapters[chapters.length - 1];
      return Math.max(last.timeSec + 60, lesson.steps.length * 45);
    }
    return Math.max(60, lesson.steps.length * 45);
  }

  private loadBoardImage(lesson: LessonView | null): void {
    this.boardImage = null;
    if (!lesson || typeof window === 'undefined') return;
    const candidate =
      lesson.source === 'projector-tutorial' ? null : null;
    if (!candidate) return;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      this.boardImage = image;
      this.paintBoard(true);
    };
    image.onerror = () => {
      this.boardImage = null;
    };
    image.src = candidate;
  }

  private paintScreen(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastScreenPaint < 200) return;
    this.lastScreenPaint = now;
    this.screenSurface.paint({
      lesson: this.lesson,
      stepIndex: this.stepIndex,
      projectorState: this.projectorState,
      instructorName: this.instructor?.name ?? '',
      instructorTitle: this.instructor?.title ?? '',
      isSpeaking: this.isSpeaking,
      elapsedSec: this.elapsedSec,
      durationSec: this.durationSec,
      bootProgress: this.bootProgress,
    });
  }

  private paintBoard(force = false): void {
    if (!force && this.boardSurface.texture.version > 0 && this.lesson === null) return;
    const lesson = this.lesson;
    const highlight =
      lesson && lesson.steps[this.stepIndex]
        ? lesson.steps[this.stepIndex].inputHint ||
          lesson.chapters[this.stepIndex]?.keyFormula ||
          null
        : null;
    this.boardSurface.paint({
      lesson,
      stepIndex: this.stepIndex,
      platform: this.platform,
      activeButtonIds: this.activeButtons,
      highlight,
      image: this.boardImage,
    });
  }

  private updatePointer(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pick(): { station: StationId; platform: PlatformId | null } | null {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactives, true);
    for (const hit of hits) {
      let node: THREE.Object3D | null = hit.object;
      while (node) {
        const station = node.userData?.station as StationId | undefined;
        if (station) {
          const platform = (node.userData?.platform as PlatformId | undefined) ?? null;
          return { station, platform };
        }
        node = node.parent;
      }
    }
    return null;
  }

  private setHover(next: { station: StationId; platform: PlatformId | null } | null): void {
    const same =
      (this.hovered?.station ?? null) === (next?.station ?? null) &&
      (this.hovered?.platform ?? null) === (next?.platform ?? null);
    if (same) return;
    this.hovered = next;
    this.canvas.style.cursor = next ? 'pointer' : 'grab';
    this.callbacks.onHoverChange(next?.station ?? null, next?.platform ?? null);

    const ringMaterial = this.hoverRing.material as THREE.MeshBasicMaterial;
    if (!next) {
      ringMaterial.opacity = 0;
      this.hoverRing.position.y = -10;
      return;
    }
    const anchor = new THREE.Vector3(0, 0, 0);
    if (next.station === 'console') {
      const found = this.consoleStation.platforms.find((entry) => entry.id === next.platform);
      anchor.copy(found ? found.pedestal.position : this.consoleStation.center);
      anchor.y = 0.785;
    } else if (next.station === 'whiteboard') {
      anchor.copy(this.whiteboard.boardMesh.position);
      anchor.y = 0.02;
      anchor.z += 0.45;
    } else {
      anchor.copy(this.projector.screenCenter);
      anchor.y = 0.02;
      anchor.z += 0.45;
    }
    this.hoverRing.position.copy(anchor);
    ringMaterial.opacity = 0.85;
  }

  private updateHover(): void {
    const hit = this.pick();
    this.setHover(hit);
  }

  private applyPose(progress: number): void {
    const t = easeInOutCubic(Math.min(1, Math.max(0, progress)));
    const position = this.cameraFrom.position.clone().lerp(this.cameraTo.position, t);
    const target = this.cameraFrom.target.clone().lerp(this.cameraTo.target, t);

    // The pose is identical on every screen; only the vertical field of view
    // follows the viewport, so nothing is re-composed per device.
    this.camera.position.copy(clampToRoom(position));
    this.lookAt.copy(target);
    this.camera.lookAt(target);
  }

  /* ------------------------------------------------------------- animation */

  private updateProjectorVisuals(dt: number): void {
    const state = this.projectorState;
    const targetBoot = state === 'POWERING_ON' ? 1 : state === 'OFF' || state === 'POWERING_OFF' ? 0 : 1;
    this.bootProgress = THREE.MathUtils.damp(
      this.bootProgress,
      state === 'POWERING_OFF' ? 0 : targetBoot,
      4.4,
      dt,
    );

    const isOn = state !== 'OFF' && state !== 'POWERING_OFF';
    const isPlaying = state === 'PLAYING_LESSON';
    const isPaused = state === 'PAUSED';

    const targetOpacity = isOn ? (state === 'POWERING_ON' ? this.bootProgress * 0.34 : isPlaying || isPaused ? 0.24 : 0.16) : 0;
    this.projector.beamMaterial.opacity = THREE.MathUtils.damp(
      this.projector.beamMaterial.opacity,
      targetOpacity,
      5.5,
      dt,
    );
    this.projector.lensGlow.opacity = THREE.MathUtils.damp(
      this.projector.lensGlow.opacity,
      isOn ? 0.85 + Math.sin(performance.now() / 480) * 0.08 : 0,
      6,
      dt,
    );
    this.projector.spot.intensity = THREE.MathUtils.damp(
      this.projector.spot.intensity,
      isOn ? (state === 'POWERING_ON' ? 26 * this.bootProgress : 46) : 0,
      5,
      dt,
    );
    this.screenGlow.intensity = THREE.MathUtils.damp(
      this.screenGlow.intensity,
      isOn ? (isPlaying ? 9.5 : 4.5) : 0,
      3.6,
      dt,
    );

    // Room lighting reacts to the projection state (cinema dimming).
    const cinemaTarget = this.lightMode === 'cinema' || isOn ? 0.95 : 1.5;
    this.ambient.intensity = THREE.MathUtils.damp(this.ambient.intensity, cinemaTarget, 2.4, dt);
    this.hemisphere.intensity = THREE.MathUtils.damp(
      this.hemisphere.intensity,
      isOn ? 0.95 : 1.25,
      2.4,
      dt,
    );
    this.keyLight.intensity = THREE.MathUtils.damp(
      this.keyLight.intensity,
      isOn ? 78 : 120,
      2.2,
      dt,
    );

    const ringMaterial = this.hoverRing.material as THREE.MeshBasicMaterial;
    if (this.hovered) {
      ringMaterial.opacity = 0.55 + Math.sin(performance.now() / 260) * 0.22;
    }

    // Slow holographic shimmer on the accent strips.
    this.materials.accentLight.emissiveIntensity =
      0.75 + Math.sin(performance.now() / 900) * 0.18;
  }

  private loop = (): void => {
    if (this.disposed || this.paused) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());

    if (this.cameraT < 1) {
      this.cameraT = Math.min(1, this.cameraT + dt * (1000 / FOCUS_TRANSITION_MS));
      this.applyPose(this.cameraT);
    }

    this.updateProjectorVisuals(dt);

    if (this.projectorState === 'PLAYING_LESSON' && this.durationSec > 0) {
      this.elapsedSec = (this.elapsedSec + dt) % this.durationSec;
    }
    if (
      this.projectorState === 'PLAYING_LESSON' ||
      this.projectorState === 'PAUSED' ||
      this.projectorState === 'POWERING_ON'
    ) {
      this.paintScreen(false);
    }

    this.renderer.render(this.scene, this.camera);
  };

  start(): void {
    if (this.disposed || this.raf !== 0) return;
    this.clock.getDelta();
    this.loop();
  }

  getCameraTarget(): StationId | null {
    return this.currentTarget;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;

    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerLeave);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    this.screenSurface.dispose();
    this.boardSurface.dispose();

    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const material = object.material;
        if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
        else material.dispose();
      }
    });
    this.disposables.forEach((entry) => entry.dispose());
    this.disposables = [];

    this.scene.environment?.dispose();
    this.scene.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}