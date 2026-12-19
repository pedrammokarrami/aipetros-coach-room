/**
 * Tiny external store for the training room.
 * Kept dependency-free (useSyncExternalStore) so the room, HUD and station
 * overlays can all observe the same lesson context.
 */
import { useSyncExternalStore } from 'react';
import {
  INITIAL_TRAINING_STATE,
  type TrainingState,
} from './types';

type Listener = () => void;

let state: TrainingState = INITIAL_TRAINING_STATE;
const listeners = new Set<Listener>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function getTrainingState(): TrainingState {
  return state;
}

export function subscribeTrainingState(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setTrainingState(patch: Partial<TrainingState>): void {
  state = { ...state, ...patch };
  emit();
}

export function resetTrainingState(): void {
  state = INITIAL_TRAINING_STATE;
  emit();
}

/** Subscribe to a slice of the training state. */
export function useTrainingState<T>(selector: (s: TrainingState) => T): T {
  return useSyncExternalStore(
    subscribeTrainingState,
    () => selector(state),
    () => selector(INITIAL_TRAINING_STATE),
  );
}