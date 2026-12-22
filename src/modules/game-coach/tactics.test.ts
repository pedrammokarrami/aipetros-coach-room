import test from 'node:test';
import assert from 'node:assert/strict';
import { readGameState } from './state';
import { planTactics } from './tactics';
import { fallbackRecords } from './game-catalog';
import { FALLBACK_PALETTE } from './screenshot';
import type { GameMatch, GameRecord, ScreenshotRead } from './types';

const at = Date.UTC(2026, 11, 22, 15, 50, 0);
const records = fallbackRecords();

function matchFor(gameId: string): GameMatch {
  const game = records.find((entry) => entry.id === gameId) as GameRecord;
  return {
    game,
    confidence: 0.9,
    reason: `Matched from OCR text: "${game.name}" → ${game.name}.`,
    candidates: [game],
    needsConfirmation: false,
    matchedBy: 'ocr',
  };
}

function stateFor(gameId: string, lines: string[], objectiveText: string) {
  const read: ScreenshotRead = {
    id: 'shot',
    name: 'shot.png',
    kind: 'image',
    width: 1280,
    height: 720,
    aspect: 1.777,
    orientation: 'landscape',
    readable: true,
    brightness: 0.2,
    saturation: 0.4,
    contrast: 0.4,
    colors: ['#112233'],
    palette: FALLBACK_PALETTE,
    hints: [],
    ocr: {
      status: 'tesseract',
      engine: 'Tesseract.js',
      lines: lines.map((text, index) => ({
        id: `l${index}`,
        text,
        confidence: 0.88,
        box: { x: 0.1, y: 0.1, w: 0.2, h: 0.05 },
      })),
    },
    detections: [],
    hudCandidates: [],
    objectiveText,
    keywords: [],
    facts: [],
    previewUrl: 'blob:local',
    createdAt: at,
  };
  const match = matchFor(gameId);
  return { state: readGameState(read, match), match, game: match.game };
}

const EN = 'en';

test('FPS: the planted objective decision uses the visible HUD values', () => {
  const { state, match, game } = stateFor(
    'valorant',
    ['VALORANT 1:45', 'SPIKE PLANTED', 'HEALTH 100 AMMO 30 / 90'],
    'SPIKE PLANTED',
  );
  const plan = planTactics({ state, game, gameMatch: match, language: EN });
  assert.ok(plan.ruleIds.includes('fps-planted'));
  assert.ok(plan.decision.from === 'tactical');
  assert.ok(plan.bestAction.includes('SPIKE PLANTED'));
  assert.ok(plan.bestAction.includes('HEALTH 100'));
  assert.ok(plan.bestAction.includes('AMMO 30 / 90'));
  assert.ok(plan.bestAction.includes('1:45'));
  assert.ok(plan.risks.some((risk) => risk.includes('SPIKE PLANTED') && risk.includes('1:45')));
  assert.ok(plan.steps[0].includes('SPIKE PLANTED'));
  assert.ok(plan.evidence.some((line) => line.startsWith('objective "SPIKE PLANTED"')));
  assert.equal(plan.confidence, 'high');
  assert.equal(
    plan.unknowns.some((line) => /enemy count or position is claimed/i.test(line)),
    true,
    'no enemy position is claimed when none was detected',
  );
});

test('FPS: a changed health and ammo value changes the priority and the decision', () => {
  const full = stateFor(
    'valorant',
    ['VALORANT 1:45', 'SPIKE PLANTED', 'HEALTH 100 AMMO 30 / 90'],
    'SPIKE PLANTED',
  );
  const low = stateFor(
    'valorant',
    ['VALORANT 1:45', 'SPIKE PLANTED', 'HEALTH 18 AMMO 4 / 12'],
    'SPIKE PLANTED',
  );
  const fullPlan = planTactics({ state: full.state, game: full.game, gameMatch: full.match, language: EN });
  const lowPlan = planTactics({ state: low.state, game: low.game, gameMatch: low.match, language: EN });
  assert.notEqual(fullPlan.bestAction, lowPlan.bestAction);
  assert.equal(lowPlan.ruleIds[0], 'critical-health');
  assert.ok(lowPlan.ruleIds.includes('low-ammo'));
  assert.ok(lowPlan.bestAction.includes('18'));
  assert.ok(lowPlan.bestAction.includes('AMMO 4 / 12'));
  assert.ok(lowPlan.risks.some((risk) => risk.includes('critical')));
  assert.ok(lowPlan.risks.some((risk) => risk.includes('Low ammo') || risk.includes('ammo 4 / 12')));
  assert.ok(lowPlan.priorities[0].includes('18'));
  assert.ok(!fullPlan.ruleIds.includes('critical-health'));
});

test('FPS: the objective word changes the rule and the action', () => {
  const planted = stateFor('valorant', ['SPIKE PLANTED', 'HEALTH 100'], 'SPIKE PLANTED');
  const defuse = stateFor('valorant', ['DEFUSE THE SPIKE', 'HEALTH 100'], 'DEFUSE THE SPIKE');
  const plantedPlan = planTactics({ state: planted.state, game: planted.game, gameMatch: planted.match, language: EN });
  const defusePlan = planTactics({ state: defuse.state, game: defuse.game, gameMatch: defuse.match, language: EN });
  assert.ok(plantedPlan.ruleIds.includes('fps-planted'));
  assert.ok(defusePlan.ruleIds.includes('fps-defuse'));
  assert.notEqual(plantedPlan.bestAction, defusePlan.bestAction);
  assert.ok(defusePlan.bestAction.includes('DEFUSE THE SPIKE'));
});

test('Racing: the lap, position, fuel and speed values shape the decision', () => {
  const { state, match, game } = stateFor(
    'gran-turismo-7',
    ['Gran Turismo 7 1:45', 'LAP 3 / 5 POSITION 2', 'KM/H 182 FUEL 62% GEAR 4'],
    'LAP 3 / 5 POSITION 2',
  );
  const plan = planTactics({ state, game, gameMatch: match, language: EN });
  assert.ok(plan.ruleIds.includes('racing-pace'));
  assert.ok(plan.bestAction.includes('LAP 3 / 5 POSITION 2'));
  assert.ok(plan.bestAction.includes('FUEL 62%'));
  assert.ok(plan.bestAction.includes('KM/H 182'));
  assert.ok(plan.bestAction.includes('GEAR 4'));

  const dry = stateFor(
    'gran-turismo-7',
    ['Gran Turismo 7 1:45', 'LAP 4 / 5 POSITION 2', 'KM/H 182 FUEL 18% GEAR 4'],
    'LAP 4 / 5 POSITION 2',
  );
  const dryPlan = planTactics({ state: dry.state, game: dry.game, gameMatch: dry.match, language: EN });
  assert.ok(dryPlan.ruleIds.includes('racing-fuel'));
  assert.ok(dryPlan.bestAction.includes('18%'));
  assert.ok(dryPlan.risks.some((risk) => risk.includes('Fuel is 18%')));
  assert.notEqual(dryPlan.bestAction, plan.bestAction);
});

test('RPG: the boss objective uses HP, FLASK and FP from the HUD', () => {
  const { state, match, game } = stateFor(
    'elden-ring',
    ['Elden Ring 1:45', 'DEFEAT THE BOSS', 'HP 340 FP 120 FLASK 3'],
    'DEFEAT THE BOSS',
  );
  const plan = planTactics({ state, game, gameMatch: match, language: EN });
  assert.ok(plan.ruleIds.includes('rpg-boss-heal'));
  assert.ok(plan.bestAction.includes('DEFEAT THE BOSS'));
  assert.ok(plan.bestAction.includes('FLASK 3'));
  assert.ok(plan.bestAction.includes('HP 340'));
  assert.ok(plan.bestAction.includes('FP 120'));
  assert.ok(plan.steps[0].includes('FLASK 3'));

  const noFlask = stateFor(
    'elden-ring',
    ['Elden Ring 1:45', 'DEFEAT THE BOSS', 'HP 340 FLASK 0'],
    'DEFEAT THE BOSS',
  );
  const noFlaskPlan = planTactics({ state: noFlask.state, game: noFlask.game, gameMatch: noFlask.match, language: EN });
  assert.ok(noFlaskPlan.ruleIds.includes('rpg-no-flask'));
  assert.ok(noFlaskPlan.risks.some((risk) => risk.includes('FLASK 0')));
  assert.ok(noFlaskPlan.bestAction.includes('FLASK 0'));
  assert.notEqual(noFlaskPlan.bestAction, plan.bestAction);
});

test('Sports: the scoreboard, stamina and clock shape the decision', () => {
  const { state, match, game } = stateFor(
    'fc27',
    ['FC 27 72:14', 'GOAL 1 - 0', 'STAMINA 80 TIME 72:14'],
    'GOAL 1 - 0',
  );
  const plan = planTactics({ state, game, gameMatch: match, language: EN });
  assert.ok(plan.ruleIds.includes('sports-score'));
  assert.ok(plan.bestAction.includes('GOAL 1 - 0'));
  assert.ok(plan.bestAction.includes('STAMINA 80'));
  assert.ok(plan.bestAction.includes('72:14'));
  assert.ok(plan.bestAction.startsWith('Protect'));

  const trailing = stateFor(
    'fc27',
    ['FC 27 72:14', 'GOAL 0 - 1', 'STAMINA 20 TIME 72:14'],
    'GOAL 0 - 1',
  );
  const trailingPlan = planTactics({ state: trailing.state, game: trailing.game, gameMatch: trailing.match, language: EN });
  assert.ok(trailingPlan.ruleIds.includes('sports-stamina'));
  assert.ok(trailingPlan.risks.some((risk) => risk.includes('STAMINA 20')));
  assert.ok(trailingPlan.risks.some((risk) => risk.includes('GOAL 0 - 1')));
  assert.ok(trailingPlan.bestAction.includes('STAMINA 20'));
  assert.notEqual(trailingPlan.bestAction, plan.bestAction);
});

test('Strategy: gold, level and the objective shape the decision', () => {
  const { state, match, game } = stateFor(
    'dota2',
    ['Dota 2 3:20', 'DESTROY THE ANCIENT', 'GOLD 1240 LEVEL 12'],
    'DESTROY THE ANCIENT',
  );
  const plan = planTactics({ state, game, gameMatch: match, language: EN });
  assert.ok(plan.ruleIds.includes('strategy-objective'));
  assert.ok(plan.bestAction.includes('DESTROY THE ANCIENT'));
  assert.ok(plan.bestAction.includes('GOLD 1240'));
  assert.ok(plan.bestAction.includes('LEVEL 12'));
  assert.ok(plan.steps[0].includes('GOLD 1240'));
  assert.ok(plan.risks.some((risk) => risk.includes('DESTROY THE ANCIENT')));
});

test('Survival: hunger, health and the shelter objective shape the decision', () => {
  const { state, match, game } = stateFor(
    'minecraft',
    ['Minecraft 1:45', 'BUILD SHELTER', 'HUNGER 6 HEALTH 20'],
    'BUILD SHELTER',
  );
  const plan = planTactics({ state, game, gameMatch: match, language: EN });
  assert.ok(plan.ruleIds.includes('survival-hunger'));
  assert.ok(plan.ruleIds.includes('survival-shelter'));
  assert.ok(plan.bestAction.includes('BUILD SHELTER'));
  assert.ok(plan.bestAction.includes('HUNGER 6'));
  assert.ok(plan.bestAction.includes('HEALTH 20'));
  assert.ok(plan.risks.some((risk) => risk.includes('Hunger is 6')));
  assert.ok(plan.steps.some((step) => step.includes('BUILD SHELTER')));
});

test('without a screenshot no value and no state-based decision is invented', () => {
  const match = matchFor('valorant');
  const state = readGameState(null, { ...match, game: null, matchedBy: 'none', needsConfirmation: true, confidence: 0 });
  const plan = planTactics({ state, game: null, gameMatch: { ...match, game: null, matchedBy: 'none', needsConfirmation: true, confidence: 0 }, language: EN });
  assert.equal(plan.confidence, 'low');
  assert.equal(plan.ruleIds[0], 'generic-no-hud');
  assert.equal(plan.risks.length, 0);
  assert.ok(plan.bestAction.length > 0);
  assert.ok(!/\d/.test(plan.bestAction), 'the fallback action carries no invented number');
  assert.ok(plan.unknowns.some((line) => /No screenshot was attached/i.test(line)));
  assert.ok(plan.unknowns.some((line) => /Visible enemies were not detected/i.test(line)));
});

test('Persian plans speak Persian and still cite the measured values', () => {
  const { state, match, game } = stateFor(
    'valorant',
    ['VALORANT 1:45', 'SPIKE PLANTED', 'HEALTH 100 AMMO 30 / 90'],
    'SPIKE PLANTED',
  );
  const plan = planTactics({ state, game, gameMatch: match, language: 'fa' });
  assert.ok(plan.bestAction.includes('SPIKE PLANTED'));
  assert.ok(plan.bestAction.includes('HEALTH 100'));
  assert.ok(plan.bestAction.includes('هدف') || plan.bestAction.includes('زاویه'));
  assert.ok(plan.unknowns.some((line) => /دشمن قابل‌مشاهده/.test(line)));
});
