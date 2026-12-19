import type { DeviceType } from '../types/trainer';

/**
 * Front-view control positions, normalised to the controller's own bounding box:
 * u = 0 left edge → 1 right edge, v = 0 lower edge → 1 upper (trigger) edge.
 *
 * These were measured off the rendered DualSense in the app (not guessed 3D points):
 * they only say *which* control is where, and the anchor itself is then raycast onto
 * the real surface, so the highlight lands on the actual button.
 */
export type ControlLayout = Record<string, [number, number]>;

const PS5_LAYOUT: ControlLayout = {
  BTN_L2: [0.2, 0.99],
  BTN_R2: [0.8, 0.99],
  BTN_L1: [0.24, 0.94],
  BTN_R1: [0.76, 0.94],
  BTN_CREATE: [0.4, 0.845],
  BTN_SHARE: [0.4, 0.845],
  BTN_OPTIONS: [0.6, 0.845],
  BTN_TOUCHPAD: [0.5, 0.8],
  BTN_TRIANGLE: [0.82, 0.78],
  BTN_CIRCLE: [0.885, 0.7],
  BTN_CROSS: [0.82, 0.62],
  BTN_SQUARE: [0.755, 0.7],
  BTN_PS: [0.52, 0.685],
  BTN_DPAD_UP: [0.24, 0.735],
  BTN_DPAD_DOWN: [0.24, 0.6],
  BTN_DPAD_LEFT: [0.185, 0.668],
  BTN_DPAD_RIGHT: [0.295, 0.668],
  BTN_L3: [0.38, 0.55],
  BTN_R3: [0.66, 0.55],
};

const XBOX_LAYOUT: ControlLayout = {
  BTN_LT: [0.185, 0.99],
  BTN_RT: [0.815, 0.99],
  BTN_LB: [0.235, 0.94],
  BTN_RB: [0.765, 0.94],
  BTN_XBOX: [0.5, 0.79],
  BTN_VIEW: [0.445, 0.745],
  BTN_MENU: [0.555, 0.745],
  BTN_SHARE: [0.5, 0.69],
  BTN_Y: [0.755, 0.72],
  BTN_B: [0.83, 0.655],
  BTN_X: [0.68, 0.655],
  BTN_A: [0.755, 0.59],
  BTN_LS: [0.335, 0.615],
  BTN_RS: [0.66, 0.53],
  BTN_DPAD_UP: [0.29, 0.5],
  BTN_DPAD_DOWN: [0.29, 0.39],
  BTN_DPAD_LEFT: [0.245, 0.445],
  BTN_DPAD_RIGHT: [0.335, 0.445],
};

export const CONTROL_LAYOUTS: Partial<Record<DeviceType, ControlLayout>> = {
  ps5: PS5_LAYOUT,
  xbox: XBOX_LAYOUT,
};
