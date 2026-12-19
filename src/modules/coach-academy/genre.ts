/**
 * The coach's reading of the request: which of the generator's layout
 * templates fits, and the standard input layout of that style.
 *
 * The template keys are the ones `LayoutComposer` in the vendored engine
 * knows (`Aipetros-ui-generetor`). Input labels are kept in their original
 * form on purpose — they are the names on a keyboard or a controller.
 */

export type TemplateKey =
  | 'cinematic-story'
  | 'sports-broadcast'
  | 'fps-shooter'
  | 'tactical-strategy'
  | 'racing-telemetry'
  | 'rpg-codex'
  | 'survival-manual'
  | 'simulation-dashboard';

export const TEMPLATE_KEYS: TemplateKey[] = [
  'cinematic-story',
  'sports-broadcast',
  'fps-shooter',
  'tactical-strategy',
  'racing-telemetry',
  'rpg-codex',
  'survival-manual',
  'simulation-dashboard',
];

function templateFromWords(value: string): TemplateKey | null {
  const text = value.toLowerCase();
  if (/racing|race\b|drift|gran turismo|forza|f1\b|مسابق|رانند|دریفت|ماشین/.test(text)) return 'racing-telemetry';
  if (/survival|crafting|craft\b|gather|minecraft|rust|valheim|بقا|ساخت‌وساز|کرافت/.test(text)) return 'survival-manual';
  if (/\brpg\b|role[- ]?play|elden|souls|cyberpunk|witcher|diablo|نقش\s?آفر/.test(text)) return 'rpg-codex';
  if (/simulat|city ?build|farming|tycoon|manager|flight sim|train sim|شبیه\s?ساز|شهرساز|مدیریتی/.test(text)) return 'simulation-dashboard';
  if (/strateg|moba|tactic|dota|league of legends|chess|age of empires|civilization|استراتژ|تاکتیک|شطرنج/.test(text)) return 'tactical-strategy';
  if (/sport|football|soccer|fifa|fc ?2[0-9]|basket|nba|tennis|volleyball|hockey|ورزش|فوتبال|بسکتبال|والیبال|تنیس/.test(text)) return 'sports-broadcast';
  if (/shooter|shoot|fps\b|\baim|valorant|counter[- ]?strike|cs2|warzone|call of duty|fortnite|apex|overwatch|شوتر|تیرانداز|نشانه|اسلحه|کالاف|کانتر|وارزون|فورتنایت/.test(text)) return 'fps-shooter';
  if (/story|adventure|puzzle|narrat|uncharted|tomb raider|داستان|ماجراجو|معما|پازل/.test(text)) return 'cinematic-story';
  return null;
}

/** The layout template for this request: the provider's genre first, then the words. */
export function templateKeyFor(genreText: string, request: string, intentType: string): TemplateKey {
  return (
    templateFromWords(String(genreText || '')) ||
    templateFromWords(String(request || '')) ||
    (intentType === 'boss-guide'
      ? 'rpg-codex'
      : intentType === 'resource'
        ? 'survival-manual'
        : 'tactical-strategy')
  );
}

/** A Persian/English reading of the goal, used when the engine only saw a "tutorial". */
export function intentFromText(request: string): string | null {
  const text = String(request || '').toLowerCase();
  if (/boss|باس/.test(text)) return 'boss-guide';
  if (/walkthrough|mission|campaign|quest|مرحله|مأموریت|کمپین/.test(text)) return 'mission';
  if (/control|button|binding|keybind|sensitivity|aim|کنترل|دکمه|کلید|حساسیت|نشانه/.test(text)) return 'control-training';
  if (/resource|farm|craft|gather|فارم|منابع|منبع|جمع‌آوری/.test(text)) return 'resource';
  if (/build|loadout|equipment|بیلد|لوت|لوت‌اوت|تجهیزات/.test(text)) return 'build';
  if (/strateg|tactic|formation|استراتژ|تاکتیک|آرایش/.test(text)) return 'strategy';
  if (/rank|competitive|pvp|versus|رنک|رقابتی|مسابقه‌ای/.test(text)) return 'competitive';
  return null;
}

export function refineIntent(engineType: string, request: string): string {
  const local = intentFromText(request);
  if (local) return local;
  return engineType && engineType !== 'tutorial' ? engineType : 'tutorial';
}

export interface ControlRowDef {
  actionKey: string;
  keyboard: string;
  gamepad: string;
  touch: string;
}

const ROWS: Record<TemplateKey, ControlRowDef[]> = {
  'fps-shooter': [
    { actionKey: 'action.move', keyboard: 'WASD', gamepad: 'Left Stick', touch: 'Joystick' },
    { actionKey: 'action.look', keyboard: 'Mouse', gamepad: 'Right Stick', touch: 'Drag' },
    { actionKey: 'action.fire', keyboard: 'LMB', gamepad: 'R2', touch: 'Fire button' },
    { actionKey: 'action.aim', keyboard: 'RMB', gamepad: 'L2', touch: 'ADS button' },
    { actionKey: 'action.reload', keyboard: 'R', gamepad: 'Square', touch: 'Reload button' },
    { actionKey: 'action.jump', keyboard: 'Space', gamepad: 'Cross', touch: 'Jump button' },
    { actionKey: 'action.crouch', keyboard: 'Ctrl', gamepad: 'Circle', touch: 'Crouch button' },
    { actionKey: 'action.map', keyboard: 'Tab', gamepad: 'Touchpad', touch: 'Map button' },
    { actionKey: 'action.menu', keyboard: 'Esc', gamepad: 'Options', touch: 'Pause button' },
  ],
  'sports-broadcast': [
    { actionKey: 'action.move', keyboard: 'WASD', gamepad: 'Left Stick', touch: 'Joystick' },
    { actionKey: 'action.pass', keyboard: 'Space', gamepad: 'Cross', touch: 'Pass button' },
    { actionKey: 'action.shoot', keyboard: 'LMB', gamepad: 'Square', touch: 'Shoot button' },
    { actionKey: 'action.sprint', keyboard: 'Shift', gamepad: 'R2', touch: 'Sprint button' },
    { actionKey: 'action.tackle', keyboard: 'F', gamepad: 'L2', touch: 'Slide button' },
    { actionKey: 'action.tactics', keyboard: 'Tab', gamepad: 'D-pad', touch: 'Tactics button' },
    { actionKey: 'action.switch', keyboard: 'Q', gamepad: 'L1', touch: 'Switch button' },
    { actionKey: 'action.menu', keyboard: 'Esc', gamepad: 'Options', touch: 'Pause button' },
  ],
  'tactical-strategy': [
    { actionKey: 'action.camera', keyboard: 'WASD', gamepad: 'Left Stick', touch: 'Drag' },
    { actionKey: 'action.select', keyboard: 'LMB', gamepad: 'Cross', touch: 'Tap' },
    { actionKey: 'action.command', keyboard: 'RMB', gamepad: 'Square', touch: 'Command button' },
    { actionKey: 'action.attackMove', keyboard: 'A', gamepad: 'R2', touch: 'Attack button' },
    { actionKey: 'action.abilities', keyboard: 'Q / W / E', gamepad: 'Triangle / Circle / Square', touch: 'Ability buttons' },
    { actionKey: 'action.build', keyboard: 'B', gamepad: 'D-pad Up', touch: 'Build button' },
    { actionKey: 'action.journal', keyboard: 'Tab', gamepad: 'Touchpad', touch: 'Map button' },
    { actionKey: 'action.menu', keyboard: 'Esc', gamepad: 'Options', touch: 'Pause button' },
  ],
  'racing-telemetry': [
    { actionKey: 'action.accelerate', keyboard: 'W', gamepad: 'R2', touch: 'Gas button' },
    { actionKey: 'action.brake', keyboard: 'S', gamepad: 'L2', touch: 'Brake button' },
    { actionKey: 'action.steer', keyboard: 'A / D', gamepad: 'Left Stick', touch: 'Tilt' },
    { actionKey: 'action.camera', keyboard: 'C', gamepad: 'R3', touch: 'Camera button' },
    { actionKey: 'action.map', keyboard: 'Tab', gamepad: 'Touchpad', touch: 'Map button' },
    { actionKey: 'action.undo', keyboard: 'R', gamepad: 'Square', touch: 'Reset button' },
    { actionKey: 'action.menu', keyboard: 'Esc', gamepad: 'Options', touch: 'Pause button' },
  ],
  'cinematic-story': [
    { actionKey: 'action.move', keyboard: 'WASD', gamepad: 'Left Stick', touch: 'Joystick' },
    { actionKey: 'action.look', keyboard: 'Mouse', gamepad: 'Right Stick', touch: 'Drag' },
    { actionKey: 'action.interact', keyboard: 'E', gamepad: 'Square', touch: 'Interact button' },
    { actionKey: 'action.aim', keyboard: 'RMB', gamepad: 'L2', touch: 'Aim button' },
    { actionKey: 'action.fire', keyboard: 'LMB', gamepad: 'R2', touch: 'Fire button' },
    { actionKey: 'action.journal', keyboard: 'Tab', gamepad: 'Touchpad', touch: 'Map button' },
    { actionKey: 'action.menu', keyboard: 'Esc', gamepad: 'Options', touch: 'Pause button' },
  ],
  'rpg-codex': [
    { actionKey: 'action.move', keyboard: 'WASD', gamepad: 'Left Stick', touch: 'Joystick' },
    { actionKey: 'action.primary', keyboard: 'LMB', gamepad: 'R2', touch: 'Attack button' },
    { actionKey: 'action.dodge', keyboard: 'Space', gamepad: 'Circle', touch: 'Dodge button' },
    { actionKey: 'action.abilities', keyboard: '1 / 2 / 3 / 4', gamepad: 'R1 + Face buttons', touch: 'Skill buttons' },
    { actionKey: 'action.interact', keyboard: 'E', gamepad: 'Square', touch: 'Interact button' },
    { actionKey: 'action.inventory', keyboard: 'I', gamepad: 'Touchpad', touch: 'Bag button' },
    { actionKey: 'action.map', keyboard: 'M', gamepad: 'Options', touch: 'Map button' },
  ],
  'survival-manual': [
    { actionKey: 'action.move', keyboard: 'WASD', gamepad: 'Left Stick', touch: 'Joystick' },
    { actionKey: 'action.interact', keyboard: 'E', gamepad: 'Square', touch: 'Interact button' },
    { actionKey: 'action.primary', keyboard: 'LMB', gamepad: 'R2', touch: 'Attack button' },
    { actionKey: 'action.build', keyboard: 'B', gamepad: 'D-pad Up', touch: 'Build button' },
    { actionKey: 'action.inventory', keyboard: 'Tab', gamepad: 'Touchpad', touch: 'Bag button' },
    { actionKey: 'action.hotbar', keyboard: '1 – 5', gamepad: 'D-pad', touch: 'Quick bar' },
    { actionKey: 'action.map', keyboard: 'M', gamepad: 'Options', touch: 'Map button' },
  ],
  'simulation-dashboard': [
    { actionKey: 'action.camera', keyboard: 'WASD', gamepad: 'Left Stick', touch: 'Drag' },
    { actionKey: 'action.select', keyboard: 'LMB', gamepad: 'Cross', touch: 'Tap' },
    { actionKey: 'action.secondary', keyboard: 'RMB', gamepad: 'Square', touch: 'Long press' },
    { actionKey: 'action.speed', keyboard: 'Space', gamepad: 'R2', touch: 'Speed button' },
    { actionKey: 'action.abilities', keyboard: '1 – 6', gamepad: 'D-pad', touch: 'Tool bar' },
    { actionKey: 'action.undo', keyboard: 'Ctrl + Z', gamepad: 'L1', touch: 'Undo button' },
    { actionKey: 'action.menu', keyboard: 'Esc', gamepad: 'Options', touch: 'Menu button' },
  ],
};

export function controlsFor(template: TemplateKey): ControlRowDef[] {
  return ROWS[template] || ROWS['tactical-strategy'];
}
