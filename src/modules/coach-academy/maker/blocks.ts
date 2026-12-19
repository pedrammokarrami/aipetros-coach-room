/**
 * The generation plan as UIX Maker blocks.
 *
 * Every scene is first written as blocks from the original `CATALOG`
 * (`uix-maker/engine/schema.js`) and validated with its `validateBlock`, then
 * rendered. This keeps the scenes inside the original architecture instead
 * of bypassing it with a second engine.
 */
import { validateBlock } from '../generator/vendor/uix-maker/engine/schema.js';
import type { CreationPlan } from './classify';

export interface Block {
  id: string;
  component: string;
  props: Record<string, unknown>;
}

const FOOTBALL_SLOTS = [
  [50, 92], [14, 74], [36, 79], [64, 79], [86, 74],
  [28, 56], [50, 62], [72, 56], [16, 30], [50, 21], [84, 30],
];
const FOOTBALL_POS = ['GK', 'LB', 'CB', 'CB', 'RB', 'CM', 'DM', 'CM', 'LW', 'ST', 'RW'];
const CALLOUTS = [
  [80, 19], [20, 17], [50, 8], [50, 92], [50, 45], [88, 29], [15, 48],
  [65, 42], [66, 28], [84, 67], [27, 38], [54, 24], [67, 73], [38, 43],
];

export function buildBlocks(plan: CreationPlan): Block[] {
  const title = plan.title.slice(0, 100);
  const blocks: Block[] = [
    {
      id: 'hero',
      component: 'Hero',
      props: {
        kicker: (plan.isFa ? 'آکادمی آپتروس' : 'AIPETROS UIX MAKER').slice(0, 80),
        title,
        subtitle: plan.request.slice(0, 400),
        meta: [
          { label: plan.isFa ? 'قالب' : 'Template', value: plan.templateKey.slice(0, 60) },
          { label: plan.isFa ? 'نیت' : 'Intent', value: plan.intent.slice(0, 60) },
        ],
      },
    },
  ];

  if (plan.scenario === 'football-tactics') {
    blocks.push({
      id: 'pitch',
      component: 'Diagram',
      props: {
        surface: 'pitch',
        title: plan.isFa ? 'تختهٔ آرایش ۴-۳-۳' : '4-3-3 tactics board',
        caption: plan.isFa ? 'یازده موقعیت روی زمین، ساخته‌شده در حالت نمایشی' : 'Eleven positions on the pitch, composed in demo mode',
        provenance: 'illustrative',
        nodes: FOOTBALL_SLOTS.map(([x, y], i) => ({
          id: `p${i + 1}`,
          label: FOOTBALL_POS[i],
          x,
          y,
          kind: 'player',
        })),
      },
    });
  } else if (plan.scenario === 'tactical-map') {
    blocks.push({
      id: 'map',
      component: 'Diagram',
      props: {
        surface: 'site',
        title: plan.isFa ? 'نقشهٔ تاکتیکی' : 'Tactical map',
        caption: plan.isFa ? 'کال‌اوت‌ها و سایت‌های بمب' : 'Callouts and bomb sites',
        provenance: 'illustrative',
        nodes: CALLOUTS.map(([x, y], i) => ({
          id: `c${i + 1}`,
          label: ['A Site', 'B Site', 'CT Spawn', 'T Spawn', 'Mid', 'Palace', 'Apartments', 'Ramp', 'Connector', 'Jungle', 'Stairs', 'Window', 'Short', 'Catwalk'][i],
          x,
          y,
          kind: 'callout',
        })),
      },
    });
  } else if (plan.scenario === 'racing-garage' || plan.scenario === 'racing-game') {
    blocks.push({
      id: 'track',
      component: 'Diagram',
      props: {
        surface: 'track',
        title: plan.isFa ? 'مدار و خودرو' : 'Track and car',
        caption: plan.isFa ? 'خط مسابقه و نقاط ترمز' : 'Racing line and braking points',
        provenance: 'illustrative',
        nodes: [
          { id: 'start', label: plan.isFa ? 'خط شروع' : 'Start', x: 10, y: 80, kind: 'gate' },
          { id: 'apex', label: plan.isFa ? 'نقطهٔ پیچ' : 'Apex', x: 50, y: 30, kind: 'turn' },
          { id: 'brake', label: plan.isFa ? 'نقطهٔ ترمز' : 'Brake', x: 85, y: 70, kind: 'brake' },
        ],
      },
    });
  } else {
    blocks.push({
      id: 'stats',
      component: 'StatBars',
      props: {
        title: plan.isFa ? 'در یک نگاه' : 'At a glance',
        caption: plan.isFa ? 'نمایش ساخت محلی — داده‌ها نمایشی هستند' : 'Locally composed demo — illustrative values',
        items: [
          { label: plan.isFa ? 'بخش‌ها' : 'Sections', value: 4, max: 6 },
          { label: plan.isFa ? 'عامل واکنش‌گرا' : 'Responsive factors', value: 4, max: 4 },
          { label: plan.isFa ? 'منابع بیرونی' : 'External assets', value: 0, max: 4 },
        ],
      },
    });
  }

  return blocks;
}

export function validatePlan(plan: CreationPlan): string[] {
  const errors: string[] = [];
  for (const block of buildBlocks(plan)) {
    for (const error of validateBlock(block) as string[]) errors.push(`${block.id}: ${error}`);
  }
  return errors;
}
