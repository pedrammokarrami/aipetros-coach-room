/**
 * Shared training-room state model.
 *
 * The projector, whiteboard and console controller stations all read from this
 * single lesson context so that one lesson drives every surface in the room.
 */

import type { DeviceType } from '../gamepad/types/trainer';
import type { RoomGenre } from './roomGenres';
import type { SkillControllerPayload } from '../../types/api';
import type { VideoSource } from '../projector/utils/media';

export type StationId = 'projector' | 'whiteboard' | 'console';

export type ProjectorState =
  | 'OFF'
  | 'POWERING_ON'
  | 'READY'
  | 'PLAYING_LESSON'
  | 'PAUSED'
  | 'POWERING_OFF';

export type PlatformId = DeviceType;

export interface LessonStepView {
  id: string;
  index: number;
  title: string;
  detail: string;
  inputHint: string;
  cueTime: string;
  /** Optional diagram key the whiteboard renders for this step. */
  diagram?: 'controller' | 'sequence' | 'text' | 'formula';
  keyFormula?: string;
}

export interface InstructorView {
  name: string;
  title: string;
  avatarGlbUrl: string | null;
  voiceName: string;
  personaTone: string;
  isSpeaking: boolean;
}

export interface LessonView {
  source: 'live-api' | 'projector-tutorial';
  gameId: string;
  gameName: string;
  topicId: string;
  code: string;
  title: string;
  summary: string;
  difficulty: string;
  accentHex: string;
  steps: LessonStepView[];
  video: VideoSource | null;
  chapters: Array<{ title: string; caption: string; keyFormula: string; timeSec: number }>;
  /** Optional live instructor identity resolved from GET /api/v1/ava/{gameId}. */
  instructor?: InstructorView;
  voiceExplanation: string;
  controllerSequences: Record<PlatformId, unknown> | null;
  controllerModels: Partial<Record<PlatformId, unknown>> | null;
}

export interface TrainingState {
  /** Room genre — re-dresses palette and posters, never the layout. */
  roomGenre: RoomGenre;
  /** Entry / navigation */
  selectedPlatform: PlatformId;
  selectedStation: StationId | null;
  /** Lesson context */
  activeLesson: LessonView | null;
  currentLessonStep: number;
  lessonStatus: 'idle' | 'loading' | 'ready' | 'error';
  lessonError: string | null;
  /** Instructor */
  instructorState: InstructorView;
  /** Projector zone */
  projectorState: ProjectorState;
  projectionTimeSec: number;
  projectionDurationSec: number;
  roomLightMode: 'cinema' | 'classroom';
  /** Whiteboard zone */
  whiteboardContent: {
    heading: string;
    lines: string[];
    imageAsset: string | null;
    highlight: string | null;
  } | null;
  /** Controller zone */
  controllerState: {
    device: PlatformId;
    mode: 'demo' | 'practice';
    activeButtonIds: string[];
    accuracyPct: number;
    sequenceTitle: string;
    isTrainerOpen: boolean;
  };
  /** Progress */
  trainingProgress: {
    completedSteps: number;
    totalSteps: number;
    lastJudgement: string | null;
  };
}

export const INITIAL_TRAINING_STATE: TrainingState = {
  roomGenre: 'strategy',
  selectedPlatform: 'ps5',
  selectedStation: null,
  activeLesson: null,
  currentLessonStep: 0,
  lessonStatus: 'idle',
  lessonError: null,
  instructorState: {
    name: '',
    title: '',
    avatarGlbUrl: null,
    voiceName: '',
    personaTone: '',
    isSpeaking: false,
  },
  projectorState: 'OFF',
  projectionTimeSec: 0,
  projectionDurationSec: 0,
  roomLightMode: 'cinema',
  whiteboardContent: null,
  controllerState: {
    device: 'ps5',
    mode: 'demo',
    activeButtonIds: [],
    accuracyPct: 0,
    sequenceTitle: '',
    isTrainerOpen: false,
  },
  trainingProgress: { completedSteps: 0, totalSteps: 0, lastJudgement: null },
};

export const PROJECTOR_LABELS: Record<ProjectorState, string> = {
  OFF: 'Off',
  POWERING_ON: 'Powering on…',
  READY: 'Ready',
  PLAYING_LESSON: 'Playing lesson',
  PAUSED: 'Paused',
  POWERING_OFF: 'Shutting down…',
};

export const STATION_LABELS: Record<StationId, string> = {
  projector: 'Projector',
  whiteboard: 'Whiteboard',
  console: 'Console',
};