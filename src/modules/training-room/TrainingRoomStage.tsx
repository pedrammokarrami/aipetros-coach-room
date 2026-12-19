/**
 * TrainingRoomStage — the mounted 3D room plus its liquid-glass station panels.
 *
 * Physical interaction only: the three stations are raycast in the room. The
 * overlay panels exist solely to host the real repository players (projector
 * player, Petros-gamepad trainer) that need DOM surfaces for video/WebGL.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Film,
  Gamepad2,
  Lightbulb,
  Pause,
  Play,
  Power,
  SquarePen,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { TrainingRoomScene } from './TrainingRoomScene';
import { GENRE_THEMES, ROOM_GENRES, type RoomGenre } from './roomGenres';
// The gamepad app's own glass styling ships with the trainer and is needed by
// its HUD (vision-glass surfaces, studio scrollbars).
import '../gamepad/index.css';
import {
  getTrainingState,
  setTrainingState,
  useTrainingState,
} from './lessonStore';
import {
  fallbackLesson,
  instructorForLesson,
  loadLesson,
  loadLessonCatalog,
  type LessonCatalog,
} from './lessonLoader';
import { GameRecordPanel, gameRecordView } from './GameRecordPanel';
import { fetchGameDetail } from '../../services/aigameriaApi';
import type { GameDefinition } from '../../types/api';
import {
  STATION_LABELS,
  PROJECTOR_LABELS,
  type PlatformId,
  type StationId,
} from './types';
import { ControllerTrainerStage } from '../gamepad/sdk/ControllerTrainerStage';
import type {
  DemoPreset,
  DeviceModelUrls,
  DeviceType,
  TrainingSequence,
} from '../gamepad/types/trainer';
import { DEVICE_PLATFORMS } from '../gamepad/data/devices';
import { ProjectionScreen } from '../projector/components/ProjectionScreen';
import { LoadVideoModal } from '../projector/components/LoadVideoModal';
import {
  computeAmbientGlow,
  type AmbientColorRGB,
  type VideoSource,
} from '../projector/utils/media';
import { TutorialCanvasPlayer } from '../projector/components/TutorialCanvasPlayer';
import { BUILT_IN_TUTORIALS } from '../projector/utils/tutorials';

interface TrainingRoomStageProps {
  onExit: () => void;
  language?: string;
}

const LANGUAGE = 'en';

/**
 * The gamepad app always expects a sequence per platform. A lesson without
 * controller drills has none, so it gets an empty timeline instead of undefined.
 */
const EMPTY_SEQUENCE: TrainingSequence = { title: '', duration_ms: 0, events: [] };
const EMPTY_SEQUENCES: Record<DeviceType, TrainingSequence> = {
  ps5: EMPTY_SEQUENCE,
  xbox: EMPTY_SEQUENCE,
  pc: EMPTY_SEQUENCE,
  ipad: EMPTY_SEQUENCE,
};

const DEFAULT_MODELS: Partial<Record<DeviceType, DeviceModelUrls>> = {
  ps5: { deviceGlbUrl: '/models/ps5-dualsense-rigged.glb' },
  xbox: { deviceGlbUrl: '/models/xbox-controller-rigged.glb' },
};

function useNarration() {
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const stop = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    utteranceRef.current = null;
    setTrainingState({
      instructorState: { ...getTrainingState().instructorState, isSpeaking: false },
    });
  }, []);

  const speak = useCallback(
    (text: string, voiceName: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const trimmed = text.trim();
      if (!trimmed) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(trimmed.slice(0, 420));
      utterance.rate = 0.98;
      utterance.pitch = 0.98;
      const voices = window.speechSynthesis.getVoices();
      const match = voices.find((voice) =>
        voiceName ? voice.name.toLowerCase().includes(voiceName.toLowerCase()) : false,
      );
      if (match) utterance.voice = match;
      utterance.onstart = () => {
        setTrainingState({
          instructorState: { ...getTrainingState().instructorState, isSpeaking: true },
        });
      };
      utterance.onend = () => {
        setTrainingState({
          instructorState: { ...getTrainingState().instructorState, isSpeaking: false },
        });
      };
      utterance.onerror = () => {
        setTrainingState({
          instructorState: { ...getTrainingState().instructorState, isSpeaking: false },
        });
      };
      utteranceRef.current = utterance;
      window.speechSynthesis.speak(utterance);
    },
    [],
  );

  useEffect(() => () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  return { speak, stop };
}

export function TrainingRoomStage({ onExit }: TrainingRoomStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<TrainingRoomScene | null>(null);
  /** Keeps the scene's click handler pointed at the latest station logic. */
  const activateRef = useRef<(station: StationId, platform: PlatformId | null) => void>(() => {});

  const lesson = useTrainingState((state) => state.activeLesson);
  const stepIndex = useTrainingState((state) => state.currentLessonStep);
  const projectorState = useTrainingState((state) => state.projectorState);
  const selectedStation = useTrainingState((state) => state.selectedStation);
  const roomLightMode = useTrainingState((state) => state.roomLightMode);
  const roomGenre = useTrainingState((state) => state.roomGenre) ?? 'strategy';
  const lessonStatus = useTrainingState((state) => state.lessonStatus);
  const lessonError = useTrainingState((state) => state.lessonError);
  const platform = useTrainingState((state) => state.selectedPlatform);
  const controllerState = useTrainingState((state) => state.controllerState);
  const instructorState = useTrainingState((state) => state.instructorState);
  const trainingProgress = useTrainingState((state) => state.trainingProgress);

  const [hovered, setHovered] = useState<{ station: StationId | null; platform: PlatformId | null }>({
    station: null,
    platform: null,
  });
  const [catalog, setCatalog] = useState<LessonCatalog>({ games: [] });
  const [isLoadModalOpen, setIsLoadModalOpen] = useState(false);
  const [isVideoConsoleOpen, setIsVideoConsoleOpen] = useState(true);
  const [ambientRgb, setAmbientRgb] = useState<AmbientColorRGB>({ r: 132, g: 176, b: 224 });
  const [videoPlaying, setVideoPlaying] = useState(true);
  const [videoTime, setVideoTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [customSource, setCustomSource] = useState<VideoSource | null>(null);
  const [isMuted, setIsMuted] = useState(true);

  const narration = useNarration();

  /* -------------------------------------------------------- the card game */

  // The hub opens this room from one game card, and the card carries its own
  // game id in the URL, so the room can read the game record from the API.
  const roomGame = useMemo(() => {
    if (typeof window === 'undefined') return { gameId: '', name: '' };
    const params = new URLSearchParams(window.location.search);
    return {
      gameId: (params.get('game') ?? '').trim(),
      name: (params.get('name') ?? '').trim(),
    };
  }, []);

  const [gameRecord, setGameRecord] = useState<GameDefinition | null>(null);

  useEffect(() => {
    if (!roomGame.gameId) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const detail = await fetchGameDetail(
          roomGame.gameId,
          LANGUAGE,
          undefined,
          controller.signal,
        );
        if (!controller.signal.aborted) setGameRecord(detail?.game ?? null);
      } catch {
        // The room keeps its lesson: the record is only the card detail.
      }
    })();
    return () => controller.abort();
  }, [roomGame.gameId]);

  const record = useMemo(
    () => gameRecordView(gameRecord, LANGUAGE, roomGame.name),
    [gameRecord, roomGame.name],
  );

  /* ------------------------------------------------------------- bootstrap */

  useEffect(() => {
    setTrainingState({ lessonStatus: 'loading', lessonError: null });
    const controller = new AbortController();

    void (async () => {
      try {
        const nextCatalog = await loadLessonCatalog(LANGUAGE, controller.signal);
        if (!controller.signal.aborted) setCatalog(nextCatalog);
      } catch {
        // Catalog is optional; the projector tutorial lesson keeps the room alive.
      }

      const seed = fallbackLesson();
      if (controller.signal.aborted) return;
      // Nothing is written into the room here: it waits for the API payload.
      setTrainingState({
        activeLesson: seed,
        currentLessonStep: 0,
        lessonStatus: 'ready',
        lessonError: null,
        trainingProgress: { completedSteps: 0, totalSteps: 0, lastJudgement: null },
      });
    })();

    return () => controller.abort();
  }, []);

  /* ------------------------------------------------------------- 3D mount */

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const scene = new TrainingRoomScene(canvas, {
      onHoverChange: (station, platformId) => setHovered({ station, platform: platformId }),
      onActivate: (station, platformId) => {
        activateRef.current(station, platformId);
      },
    });
    sceneRef.current = scene;

    const initial = getTrainingState();
    scene.setLesson(initial.activeLesson, initial.instructorState);
    scene.setStep(initial.currentLessonStep);
    scene.setProjectorState(initial.projectorState);
    scene.setRoomLightMode(initial.roomLightMode);
    scene.setGenre(initial.roomGenre);
    scene.setPlatform(initial.selectedPlatform);
    scene.start();

    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------------------------------------------- push state into the room */

  useEffect(() => {
    sceneRef.current?.setLesson(lesson, instructorState);
  }, [lesson]);

  useEffect(() => {
    sceneRef.current?.setStep(stepIndex);
  }, [stepIndex]);

  useEffect(() => {
    sceneRef.current?.setGenre(roomGenre);
  }, [roomGenre]);

  useEffect(() => {
    sceneRef.current?.setProjectorState(projectorState);
  }, [projectorState]);

  useEffect(() => {
    sceneRef.current?.setRoomLightMode(roomLightMode);
  }, [roomLightMode]);

  useEffect(() => {
    sceneRef.current?.setPlatform(platform);
  }, [platform]);

  useEffect(() => {
    sceneRef.current?.setSpeaking(instructorState.isSpeaking);
  }, [instructorState.isSpeaking]);

  useEffect(() => {
    sceneRef.current?.setActiveButtons(controllerState.activeButtonIds);
  }, [controllerState.activeButtonIds]);

  useEffect(() => {
    sceneRef.current?.focus(selectedStation);
  }, [selectedStation]);

  // Pause the room renderer while a full-screen trainer panel owns the GPU.
  useEffect(() => {
    sceneRef.current?.setPaused(controllerState.isTrainerOpen);
  }, [controllerState.isTrainerOpen]);

  // Narration follows the projector state and the active lesson step.
  useEffect(() => {
    if (projectorState !== 'PLAYING_LESSON') {
      narration.stop();
      return;
    }
    const active = lesson?.steps[stepIndex];
    const script = active
      ? `${active.title}. ${active.detail}`
      : lesson?.voiceExplanation ?? '';
    narration.speak(script, instructorState.voiceName);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectorState, stepIndex, lesson]);

  /* --------------------------------------------------------- interactions */

  const powerNonceRef = useRef(0);

  const powerOnProjector = useCallback(() => {
    const { projectorState: current } = getTrainingState();
    if (current === 'POWERING_ON') return;
    narration.stop();
    powerNonceRef.current += 1;
    const nonce = powerNonceRef.current;
    setTrainingState({ projectorState: 'POWERING_ON', selectedStation: 'projector' });
    window.setTimeout(() => {
      if (powerNonceRef.current !== nonce) return;
      setTrainingState({ projectorState: 'READY' });
    }, 850);
    window.setTimeout(() => {
      if (powerNonceRef.current !== nonce) return;
      setTrainingState({ projectorState: 'PLAYING_LESSON' });
    }, 1350);
  }, [narration]);

  const powerOffProjector = useCallback(() => {
    narration.stop();
    powerNonceRef.current += 1;
    setTrainingState({ projectorState: 'POWERING_OFF', projectionTimeSec: 0 });
    const nonce = powerNonceRef.current;
    window.setTimeout(() => {
      if (powerNonceRef.current !== nonce) return;
      setTrainingState({ projectorState: 'OFF' });
    }, 900);
  }, [narration]);

  const togglePause = useCallback(() => {
    const { projectorState: current } = getTrainingState();
    if (current === 'PLAYING_LESSON') {
      setTrainingState({ projectorState: 'PAUSED' });
      narration.stop();
    } else if (current === 'PAUSED') {
      setTrainingState({ projectorState: 'PLAYING_LESSON' });
    }
  }, [narration]);

  const handleStationActivate = useCallback(
    (station: StationId, platformId: PlatformId | null) => {
      const state = getTrainingState();
      if (station === 'projector') {
        if (state.projectorState === 'OFF' || state.projectorState === 'POWERING_OFF') {
          powerOnProjector();
        } else {
          setTrainingState({ selectedStation: 'projector' });
          if (state.projectorState === 'PLAYING_LESSON' || state.projectorState === 'PAUSED') {
            togglePause();
          }
        }
        return;
      }

      if (station === 'whiteboard') {
        setTrainingState({
          selectedStation: state.selectedStation === 'whiteboard' ? null : 'whiteboard',
        });
        return;
      }

      if (platformId) {
        setTrainingState({
          selectedStation: 'console',
          selectedPlatform: platformId,
          controllerState: {
            ...state.controllerState,
            device: platformId,
            isTrainerOpen: true,
          },
        });
        return;
      }

      setTrainingState({
        selectedStation: 'console',
        controllerState: { ...state.controllerState, isTrainerOpen: true },
      });
    },
    [powerOnProjector, togglePause],
  );

  useEffect(() => {
    activateRef.current = handleStationActivate;
  }, [handleStationActivate]);

  const goToStep = useCallback(
    (next: number) => {
      const current = getTrainingState();
      const total = current.activeLesson?.steps.length ?? 0;
      if (total === 0) return;
      const clamped = (next + total) % total;
      setTrainingState({
        currentLessonStep: clamped,
        trainingProgress: {
          ...current.trainingProgress,
          completedSteps: Math.max(current.trainingProgress.completedSteps, clamped),
          totalSteps: total,
        },
      });
    },
    [],
  );

  const handleSelectLesson = useCallback(
    async (event: ChangeEvent<HTMLSelectElement>) => {
      const [gameId, topicId] = event.target.value.split('::');
      if (!gameId || !topicId) return;
      const state = getTrainingState();
      narration.stop();
      setTrainingState({
        lessonStatus: 'loading',
        lessonError: null,
        projectorState: state.projectorState === 'OFF' ? 'OFF' : 'READY',
        currentLessonStep: 0,
      });
      try {
        const next = await loadLesson(gameId, topicId, LANGUAGE);
        setTrainingState({
          activeLesson: next,
          currentLessonStep: 0,
          lessonStatus: 'ready',
          instructorState: instructorForLesson(next),
          controllerState: {
            ...getTrainingState().controllerState,
            sequenceTitle: next.chapters[0]?.title ?? next.title,
            activeButtonIds: [],
            accuracyPct: 0,
          },
          trainingProgress: {
            completedSteps: 0,
            totalSteps: next.steps.length,
            lastJudgement: null,
          },
        });
      } catch (error) {
        setTrainingState({
          lessonStatus: 'error',
          lessonError: error instanceof Error ? error.message : 'Unable to load lesson',
        });
      }
    },
    [narration],
  );

  const handleSelectSource = useCallback((source: VideoSource) => {
    setCustomSource(source);
    setVideoPlaying(true);
    setVideoTime(0);
    setIsLoadModalOpen(false);
    setTrainingState({ selectedStation: 'projector' });
  }, []);

  /* ------------------------------------------------------------- derived UI */

  const lessonOptions = useMemo(() => {
    const options: Array<{ value: string; label: string }> = [];
    catalog.games.forEach((game) => {
      game.skills.forEach((skill) => {
        options.push({
          value: `${game.gameId}::${skill.id}`,
          label: `${game.gameName} · ${skill.code} ${typeof skill.title === 'string' ? skill.title : ''}`.trim(),
        });
      });
    });
    return options;
  }, [catalog]);

  const activeVideo = useMemo<VideoSource | null>(() => {
    if (customSource) return customSource;
    if (lesson?.video) return lesson.video;
    if (lesson?.source === 'projector-tutorial') {
      const id = lesson.topicId in BUILT_IN_TUTORIALS
        ? (lesson.topicId as keyof typeof BUILT_IN_TUTORIALS)
        : 'wave-optics';
      const tutorial = BUILT_IN_TUTORIALS[id];
      return {
        id: `tutorial-${id}`,
        kind: 'demo',
        demoId: id,
        title: tutorial.title,
        subtitle: `${tutorial.courseCode} · ${tutorial.instructor}`,
      };
    }
    return null;
  }, [customSource, lesson]);

  const ambientGlow = useMemo(
    () => computeAmbientGlow(ambientRgb, roomLightMode, projectorState === 'PLAYING_LESSON'),
    [ambientRgb, roomLightMode, projectorState],
  );

  const sequences = useMemo<Partial<Record<DeviceType, TrainingSequence>> | undefined>(() => {
    if (!lesson?.controllerSequences) return undefined;
    return lesson.controllerSequences as unknown as Partial<Record<DeviceType, TrainingSequence>>;
  }, [lesson]);

  const presets = useMemo<Partial<Record<DeviceType, DemoPreset[]>> | undefined>(() => {
    if (!lesson || !sequences) return undefined;
    const next: Partial<Record<DeviceType, DemoPreset[]>> = {};
    (['ps5', 'xbox', 'pc', 'ipad'] as DeviceType[]).forEach((device) => {
      const sequence = sequences[device];
      if (!sequence) return;
      next[device] = [
        {
          id: `${lesson.topicId}-${device}`,
          shortLabel: `${lesson.code} · ${sequence.title || lesson.title}`,
          sequence,
        },
      ];
    });
    return Object.keys(next).length > 0 ? next : undefined;
  }, [lesson, sequences]);

  const models = useMemo<Partial<Record<DeviceType, DeviceModelUrls>> | undefined>(() => {
    if (!lesson?.controllerModels) return DEFAULT_MODELS;
    return {
      ...DEFAULT_MODELS,
      ...(lesson.controllerModels as Partial<Record<DeviceType, DeviceModelUrls>>),
    };
  }, [lesson]);

  const projectorOn =
    projectorState === 'READY' ||
    projectorState === 'PLAYING_LESSON' ||
    projectorState === 'PAUSED' ||
    projectorState === 'POWERING_ON';

  const hoverLabel = hovered.station
    ? `${STATION_LABELS[hovered.station]}${
        hovered.platform
          ? ` · ${
              DEVICE_PLATFORMS.find((entry) => entry.id === hovered.platform)?.brandName ?? ''
            }`
          : ''
      }`
    : null;

  const steps = lesson?.steps ?? [];
  const activeStep = steps[stepIndex] ?? null;

  return (
    <div
      data-testid="training-room"
      className="relative h-[100dvh] w-screen overflow-hidden bg-[#04070b] text-slate-100 select-none"
    >
      <canvas
        ref={canvasRef}
        data-testid="training-room-canvas"
        className="absolute inset-0 h-full w-full"
      />

      {/* Cinematic vignette + scanline grade */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0)_38%,rgba(2,5,9,0.72)_100%)]"
      />

      {/* Top bar */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:pt-5">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <div className="flex flex-col">
            <span className="text-[10px] font-bold tracking-[0.28em] text-cyan-300/90">
              AIGAMERIA
            </span>
            <span className="text-sm font-semibold tracking-tight text-white">
              Game Coaching Room
            </span>
          </div>
        </div>

        <div className="pointer-events-auto flex max-w-[60%] flex-col items-end gap-1.5">
          <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-[#070c14]/80 px-2.5 py-1.5 backdrop-blur-xl">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                projectorOn ? 'bg-cyan-400' : 'bg-slate-500'
              }`}
            />
            <span className="font-mono text-[10px] font-semibold tracking-[0.14em] text-slate-200">
              {PROJECTOR_LABELS[projectorState].toUpperCase()}
            </span>
          </div>
          {lessonOptions.length > 0 && (
            <select
              data-testid="training-lesson-select"
              aria-label="Lesson"
              onChange={handleSelectLesson}
              defaultValue=""
              className="max-w-full truncate rounded-xl border border-white/12 bg-[#070c14]/85 px-2.5 py-1.5 text-[11px] text-slate-200 backdrop-blur-xl"
            >
              <option value="" disabled>
                Select a live lesson…
              </option>
              {lessonOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        </div>
      </header>

      {/* The card's own record: the game this room is coaching, read from the API */}
      {record && (
        <GameRecordPanel
          record={record}
          accentHex={gameRecord?.accentHex || lesson?.accentHex || ''}
        />
      )}

      {/* Hover affordance — only while a station is under the pointer */}
      {hoverLabel && (
        <div className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top)+4.4rem)] z-10 flex justify-center px-4">
          <div
            className="rounded-full border border-cyan-400/50 bg-cyan-500/15 px-3.5 py-1.5 text-[11px] font-semibold tracking-wide text-cyan-100 backdrop-blur-xl"
            data-testid="training-hover-hint"
          >
            {hoverLabel}
          </div>
        </div>
      )}

      {/* Room genres — top right, under the status pill */}
      <div className="pointer-events-none absolute right-2 top-[calc(env(safe-area-inset-top)+4.1rem)] z-20 flex max-w-[62%] justify-end px-1">
        <div
          data-testid="room-genre-bar"
          className="pointer-events-auto flex flex-wrap justify-end gap-1 rounded-2xl border border-white/10 bg-[#060b12]/72 p-1 backdrop-blur-2xl"
        >
          {ROOM_GENRES.map((genre: RoomGenre) => {
            const theme = GENRE_THEMES[genre] ?? GENRE_THEMES.strategy;
            const active = roomGenre === genre;
            return (
              <button
                key={genre}
                type="button"
                data-testid={`room-genre-${genre}`}
                aria-pressed={active}
                onClick={() => setTrainingState({ roomGenre: genre })}
                className={`flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[10.5px] font-semibold transition-colors ${
                  active ? 'text-white' : 'text-slate-300/85 hover:text-white'
                }`}
                style={
                  active
                    ? {
                        backgroundColor: `#${theme.accent.toString(16).padStart(6, '0')}2e`,
                        boxShadow: `inset 0 0 0 1px #${theme.accent.toString(16).padStart(6, '0')}80`,
                      }
                    : undefined
                }
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: `#${theme.accent.toString(16).padStart(6, '0')}` }}
                />
                {theme.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom dock removed — the three stations are physical objects in the room. */}
      <div className="hidden">
        {lessonError && (
          <div className="pointer-events-auto rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-100">
            {lessonError}
          </div>
        )}

        <div className="pointer-events-auto flex flex-col gap-2 rounded-2xl border border-white/10 bg-[#060b12]/80 p-2.5 backdrop-blur-2xl sm:p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-[10px] font-bold tracking-[0.16em] text-cyan-300/90">
                {lesson ? lesson.code.toUpperCase() : ''}
              </p>
              <p className="truncate text-[13px] font-semibold text-white sm:text-sm">
                {activeStep ? `${activeStep.index}. ${activeStep.title}` : lesson?.title ?? 'Waiting for lesson data…'}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-label="Previous lesson step"
                data-testid="training-step-prev"
                onClick={() => goToStep(stepIndex - 1)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-slate-200 hover:bg-white/12"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="w-12 text-center font-mono text-[11px] text-slate-300">
                {steps.length > 0 ? `${stepIndex + 1}/${steps.length}` : '0/0'}
              </span>
              <button
                type="button"
                aria-label="Next lesson step"
                data-testid="training-step-next"
                onClick={() => goToStep(stepIndex + 1)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-slate-200 hover:bg-white/12"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {activeStep?.detail && (
            <p className="line-clamp-2 text-[11.5px] leading-snug text-slate-300/90">
              {activeStep.detail}
            </p>
          )}

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              data-testid="station-chip-projector"
              onClick={() => handleStationActivate('projector', null)}
              className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                selectedStation === 'projector'
                  ? 'border-cyan-400/60 bg-cyan-500/20 text-white'
                  : 'border-white/10 bg-white/5 text-slate-300'
              }`}
            >
              <Power className="h-3.5 w-3.5 text-cyan-300" />
              Projector
            </button>
            <button
              type="button"
              data-testid="station-chip-whiteboard"
              onClick={() => handleStationActivate('whiteboard', null)}
              className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                selectedStation === 'whiteboard'
                  ? 'border-cyan-400/60 bg-cyan-500/20 text-white'
                  : 'border-white/10 bg-white/5 text-slate-300'
              }`}
            >
              <SquarePen className="h-3.5 w-3.5 text-cyan-300" />
              Whiteboard
            </button>
            <button
              type="button"
              data-testid="station-chip-console"
              onClick={() => handleStationActivate('console', null)}
              className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                selectedStation === 'console'
                  ? 'border-cyan-400/60 bg-cyan-500/20 text-white'
                  : 'border-white/10 bg-white/5 text-slate-300'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5 text-cyan-300" />
              Console
            </button>
            <span className="ml-auto hidden shrink-0 font-mono text-[10px] text-slate-400 sm:inline">
              {trainingProgress.completedSteps}/{trainingProgress.totalSteps || steps.length} steps
            </span>
          </div>
        </div>
      </div>

      {/* Teaching board deck — the board's own lesson content */}
      {selectedStation === 'whiteboard' && (
        <aside
          data-testid="whiteboard-panel"
          className="absolute z-30 flex flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#060b12]/96 shadow-[0_24px_60px_rgba(0,0,0,0.55)] backdrop-blur-2xl
                     inset-x-2 bottom-[max(0.75rem,env(safe-area-inset-bottom))] max-h-[52dvh]
                     sm:inset-x-auto sm:right-6 sm:top-24 sm:bottom-auto sm:max-h-none sm:h-[min(70dvh,560px)] sm:w-[400px]"
        >
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <div className="flex items-center gap-2">
              <SquarePen className="h-3.5 w-3.5 text-cyan-300" />
              <span className="text-[11px] font-bold tracking-[0.16em] text-slate-200">
                TEACHING BOARD
              </span>
            </div>
            <button
              type="button"
              aria-label="Close teaching board"
              data-testid="whiteboard-close"
              onClick={() => setTrainingState({ selectedStation: null })}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
            <article className="rounded-xl bg-[#eef4fa] p-3 text-[#0a1220] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]">
              <p className="text-[9px] font-bold tracking-[0.18em] text-slate-500 uppercase">
                {(lesson?.code ?? '').toUpperCase()}{lesson?.title ? ` · ${lesson.title}` : ''}
              </p>
              <p
                className="mt-1.5 text-[13.5px] leading-snug font-bold"
                data-testid="whiteboard-heading"
              >
                {activeStep ? activeStep.title : lesson?.title ?? ''}
              </p>
              {activeStep?.detail && (
                <p className="mt-1 text-[11.5px] leading-snug text-slate-600">{activeStep.detail}</p>
              )}
              {activeStep?.keyFormula && (
                <p className="mt-2 rounded-lg bg-[#0a1220] px-2 py-1.5 font-mono text-[11px] text-cyan-200">
                  {activeStep.keyFormula}
                </p>
              )}
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="rounded-md bg-[#0a1220]/8 px-1.5 py-0.5 text-[9px] font-bold tracking-[0.12em] text-slate-600 uppercase">
                  {activeStep?.diagram === 'controller'
                    ? 'Controller diagram'
                    : activeStep?.diagram === 'formula'
                      ? 'Formula'
                      : 'Board notes'}
                </span>
                <span className="font-mono text-[10px] text-slate-500">
                  {steps.length > 0 ? `${stepIndex + 1}/${steps.length}` : '—'}
                </span>
              </div>
              {activeStep?.inputHint && (
                <p className="mt-1.5 text-[10px] font-semibold text-slate-500">
                  Input · {activeStep.inputHint}
                </p>
              )}
            </article>

            <div className="mt-3 flex flex-col gap-1">
              {steps.map((step, index) => (
                <button
                  key={step.id}
                  type="button"
                  data-testid={`whiteboard-step-${step.id}`}
                  onClick={() => goToStep(index)}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                    step === activeStep || step.id === activeStep?.id
                      ? 'border-cyan-400/50 bg-cyan-500/15'
                      : 'border-white/8 bg-white/[0.03] hover:bg-white/[0.07]'
                  }`}
                >
                  <span className="font-mono text-[10px] text-cyan-300/80">
                    {String(step.index).padStart(2, '0')}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[11.5px] text-slate-200">
                    {step.title}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </aside>
      )}

      {/* Projector control deck (real projector-repo player inside) */}
      {selectedStation === 'projector' && (
        <aside
          data-testid="projector-panel"
          className="absolute z-30 flex flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#05070b]/97 shadow-[0_24px_60px_rgba(0,0,0,0.6)] backdrop-blur-2xl
                     inset-x-2 top-[calc(env(safe-area-inset-top)+4.4rem)] bottom-[max(0.75rem,env(safe-area-inset-bottom))]
                     sm:inset-x-auto sm:right-5 sm:top-20 sm:bottom-auto sm:h-[min(82dvh,700px)] sm:w-[min(94vw,560px)]"
        >
          <button
            type="button"
            aria-label="Close projection console"
            data-testid="projector-close"
            onClick={() => setTrainingState({ selectedStation: null })}
            className="absolute right-2 top-2 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/55 text-slate-100 backdrop-blur-md"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="min-h-0 flex-1 overflow-hidden">
            {isVideoConsoleOpen ? (
              <div className="relative h-full min-h-[300px] w-full">
                {activeVideo ? (
                  <ProjectionScreen
                    source={activeVideo}
                    ambientGlow={ambientGlow}
                    isPlaying={videoPlaying}
                    currentTime={videoTime}
                    duration={videoDuration || 120}
                    volume={0.8}
                    isMuted={isMuted}
                    playbackRate={1}
                    isFullscreen={false}
                    embedded
                    customDemoRenderer={
                      activeVideo.kind === 'demo' && activeVideo.demoId ? (
                        <TutorialCanvasPlayer
                          demoId={activeVideo.demoId}
                          isPlaying={videoPlaying}
                          currentTime={videoTime}
                          playbackRate={1}
                          onTimeUpdate={setVideoTime}
                          onDurationReady={setVideoDuration}
                          onEnded={() => setVideoPlaying(false)}
                          onAmbientColorChange={setAmbientRgb}
                        />
                      ) : undefined
                    }
                    onTogglePlay={() => setVideoPlaying((value) => !value)}
                    onSetPlaying={setVideoPlaying}
                    onTimeUpdate={setVideoTime}
                    onDurationReady={setVideoDuration}
                    onSeek={setVideoTime}
                    onVolumeChange={() => {}}
                    onToggleMute={() => setIsMuted((value) => !value)}
                    onPlaybackRateChange={() => {}}
                    onToggleFullscreen={() => {}}
                    onAmbientColorChange={setAmbientRgb}
                    onOpenLoadModal={() => setIsLoadModalOpen(true)}
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center">
                    <p className="text-[11px] text-slate-400">
                      No live video stream for this topic. The room screen is showing the lesson
                      presentation from the coach payload.
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsLoadModalOpen(true)}
                      className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-100"
                    >
                      Load a video URL
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-full flex-col gap-2 overflow-y-auto px-3 pb-3">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                  <p className="text-[10px] font-bold tracking-[0.14em] text-slate-400">
                    INSTRUCTOR
                  </p>
                  <p className="mt-1 text-[13px] font-semibold text-white">
                    {instructorState.name || 'Instructor'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {instructorState.title || 'AIPETROS faculty'}
                  </p>
                  <div className="mt-2 flex items-center gap-1.5">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        instructorState.isSpeaking ? 'bg-emerald-400' : 'bg-slate-500'
                      }`}
                    />
                    <span className="text-[10px] font-semibold tracking-[0.12em] text-slate-300">
                      {instructorState.isSpeaking ? 'SPEAKING' : 'STANDBY'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        instructorState.isSpeaking
                          ? narration.stop()
                          : narration.speak(
                              activeStep
                                ? `${activeStep.title}. ${activeStep.detail}`
                                : lesson?.voiceExplanation ?? '',
                              instructorState.voiceName,
                            )
                      }
                      className="ml-auto flex h-6 w-6 items-center justify-center rounded-md border border-white/10 bg-white/5 text-slate-300"
                      aria-label="Toggle narration"
                    >
                      {instructorState.isSpeaking ? (
                        <VolumeX className="h-3 w-3" />
                      ) : (
                        <Volume2 className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                  <p className="text-[10px] font-bold tracking-[0.14em] text-slate-400">
                    LESSON OUTLINE
                  </p>
                  <ol className="mt-1.5 space-y-1">
                    {steps.map((step, idx) => (
                      <li key={step.id}>
                        <button
                          type="button"
                          onClick={() => goToStep(idx)}
                          className={`flex w-full items-start gap-2 rounded-lg px-1.5 py-1 text-left text-[11px] ${
                            idx === stepIndex
                              ? 'bg-cyan-500/15 text-white'
                              : 'text-slate-400 hover:bg-white/5'
                          }`}
                        >
                          <span className="font-mono text-[10px] text-cyan-300/80">
                            {String(step.index).padStart(2, '0')}
                          </span>
                          <span className="min-w-0 flex-1 truncate">{step.title}</span>
                        </button>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Console training: the Petros-gamepad app's own UI/UX, unmodified */}
      {controllerState.isTrainerOpen && (
        <div
          data-testid="console-trainer-panel"
          className="absolute inset-0 z-40 bg-[#04060b]"
        >
          <button
            type="button"
            aria-label="Close console trainer"
            data-testid="console-trainer-close"
            onClick={() =>
              setTrainingState({
                selectedStation: null,
                controllerState: { ...getTrainingState().controllerState, isTrainerOpen: false },
              })
            }
            className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-50 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/55 text-slate-100 backdrop-blur-md"
          >
            <X className="h-4 w-4" />
          </button>

          <ControllerTrainerStage
            initialDevice={platform}
            initialMode={controllerState.mode}
            sequences={sequences ?? EMPTY_SEQUENCES}
            presets={presets}
            models={models}
            autoPlay
            className="h-full w-full"
            onDeviceChange={(device) => {
              setTrainingState({
                selectedPlatform: device,
                controllerState: { ...getTrainingState().controllerState, device },
              });
            }}
            onActiveEventsChange={(events) => {
              const activeButtonIds = events
                .map((event) => (event as { target_mesh?: string }).target_mesh ?? '')
                .filter(Boolean);
              const state = getTrainingState();
              if (
                activeButtonIds.length === state.controllerState.activeButtonIds.length &&
                activeButtonIds.every(
                  (id, idx) => id === state.controllerState.activeButtonIds[idx],
                )
              ) {
                return;
              }
              setTrainingState({
                controllerState: { ...state.controllerState, activeButtonIds },
              });
            }}
            onPracticeFeedback={(feedback, stats) => {
              setTrainingState({
                trainingProgress: {
                  ...getTrainingState().trainingProgress,
                  lastJudgement: feedback.judgement,
                },
                controllerState: {
                  ...getTrainingState().controllerState,
                  accuracyPct: Math.round(stats.accuracyPct),
                },
              });
            }}
            onApiError={() => {
              // The trainer falls back to its own built-in hardware models.
            }}
          />
        </div>
      )}

      {/* Video source modal from the projector repository */}
      <LoadVideoModal
        isOpen={isLoadModalOpen}
        activeSourceId={activeVideo?.id ?? ''}
        onClose={() => setIsLoadModalOpen(false)}
        onSelectSource={handleSelectSource}
      />
    </div>
  );
}

export default TrainingRoomStage;