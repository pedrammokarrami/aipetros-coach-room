// The coach page acceptance suite, run against the published preview in real
// browsers: desktop Chrome, an iPhone 15 Pro Max profile and a Pixel 7 profile.
//
// Each test creates a real creation from a gaming prompt and checks the
// generated interface inside the sandboxed iframe: the actual graphical
// elements, the real interactions and a clean console. Nothing here passes
// merely because some HTML was generated.

const { test, expect } = require('@playwright/test');

function watch(page) {
  const problems = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (/favicon/i.test(text)) return;
    problems.push(`console: ${text}`);
  });
  page.on('requestfailed', (request) => {
    if (/favicon/i.test(request.url())) return;
    const failure = request.failure();
    if (failure && failure.errorText !== 'net::ERR_ABORTED') {
      problems.push(`requestfailed: ${request.url()} ${failure.errorText}`);
    }
  });
  return problems;
}

function expectClean(problems) {
  expect(problems, problems.join('\n')).toEqual([]);
}

async function create(page, prompt) {
  await page.goto('/');
  await expect(page).toHaveTitle(/Petros/);
  const shell = page.locator('[data-testid="coach-page"]');
  await expect(shell).toHaveAttribute('data-phase', 'idle');
  await expect(page.locator('[data-testid="creation-core"]')).toBeVisible();
  await page.locator('[data-testid="creation-core"]').click();
  await expect(shell).toHaveAttribute('data-phase', 'workspace', { timeout: 8000 });

  const input = page.locator('[data-testid="creation-input"]');
  await expect(input).toBeVisible();
  await expect(page.locator('[data-testid="creation-submit"]')).toBeDisabled();
  await input.fill(prompt);
  await expect(page.locator('[data-testid="creation-submit"]')).toBeEnabled();
  await page.locator('[data-testid="creation-submit"]').click();

  await expect(page.locator('[data-testid="creation-progress"]')).toBeVisible();
  await expect(shell).toHaveAttribute('data-phase', 'preview', { timeout: 30_000 });
  const iframe = page.locator('[data-testid="creation-iframe"]');
  await expect(iframe).toBeVisible();
  await expect(iframe).toHaveAttribute('sandbox', 'allow-scripts');
  await expect(iframe).toHaveAttribute('scrolling', 'auto');
  const frame = page.frameLocator('[data-testid="creation-iframe"]');
  await expect(frame.locator('h1')).toContainText(prompt, { timeout: 20_000 });
  return { shell, iframe, frame };
}

async function expectLargePreview(page, shell, iframe) {
  const viewport = page.viewportSize();
  await expect
    .poll(
      async () => {
        const box = await page.locator('.workspace-sheet').boundingBox();
        return box ? Math.round(box.height) : 0;
      },
      { timeout: 6000 },
    )
    .toBeGreaterThanOrEqual(viewport.height - 2);
  const sheet = await page.locator('.workspace-sheet').boundingBox();
  const box = await iframe.boundingBox();
  expect(sheet, 'the sheet fills the viewport').not.toBeNull();
  expect(box, 'the preview frame is drawn').not.toBeNull();
  expect(sheet.height, 'the workspace fills the viewport height').toBeGreaterThanOrEqual(viewport.height - 2);
  expect(box.width, 'the preview spans the workspace width').toBeGreaterThanOrEqual(viewport.width * 0.9);
  expect(box.height, 'the preview is the primary surface').toBeGreaterThan(viewport.height * 0.6);
  expect(await shell.getAttribute('class')).toContain('coach-page');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, 'the app page never overflows sideways').toBeLessThanOrEqual(1);
}

test.describe('the cinematic coach page', () => {
  test('the creation workspace speaks the language of an AI gaming agent', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/');
    await expect(page).toHaveTitle(/Petros/);
    const shell = page.locator('[data-testid="coach-page"]');
    await page.locator('[data-testid="creation-core"]').click();
    await expect(shell).toHaveAttribute('data-phase', 'workspace', { timeout: 8000 });

    const input = page.locator('[data-testid="creation-input"]');
    await expect(input).toBeVisible();
    const placeholder = await input.getAttribute('placeholder');
    expect(placeholder).toContain('AI Gaming Agent');
    expect(placeholder).toContain('gaming');
    expect(placeholder).not.toMatch(/website|HTML\/CSS|visual concept/i);

    const chips = page.locator('[data-testid^="creation-chip-"]');
    await expect(chips).toHaveCount(5);
    const labels = await chips.allInnerTexts();
    const all = labels.join(' | ');
    expect(all).toContain('🎮 Discover new games');
    expect(all).toContain('🤖 Create an AI Gaming Agent');
    expect(all).toContain('🕹️ Design a gaming experience');
    expect(all).toContain('🧠 Build a game strategy with AI');
    expect(all).toContain('🏆 Create a gaming challenge');
    for (const generic of [
      'Generate a website',
      'Create an image',
      'Design a game interface',
      'Build an HTML/CSS experience',
      'Generate a visual concept',
    ]) {
      expect(all).not.toContain(generic);
    }

    for (let index = 0; index < labels.length; index += 1) {
      await chips.nth(index).click();
      await expect(input).toHaveValue(labels[index]);
    }
    await input.fill('');
    await expect(input).toHaveAttribute('placeholder', placeholder);

    const overflow = await page.evaluate(() => {
      const field = document.querySelector('[data-testid="creation-input"]');
      const sheet = field ? field.closest('.workspace-sheet') : null;
      return {
        pageX: document.documentElement.scrollWidth - window.innerWidth,
        sheetX: sheet ? sheet.scrollWidth - sheet.clientWidth : 0,
      };
    });
    expect(overflow.pageX).toBeLessThanOrEqual(1);
    expect(overflow.sheetX).toBeLessThanOrEqual(1);
    expectClean(problems);
  });

  test('the preview fills the viewport, scrolls itself and expands', async ({ page }) => {
    const problems = watch(page);
    const { shell, iframe, frame } = await create(page, 'Create a FIFA football tactics editor');
    await expectLargePreview(page, shell, iframe);

    // The generated page is the real HTML inside a restricted, sandboxed frame.
    const csp = await frame.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'unsafe-inline'");

    // Independent vertical and horizontal scrolling inside the preview.
    const scroll = await frame.locator('html').evaluate(() => ({
      scrollHeight: document.scrollingElement.scrollHeight,
      innerHeight: window.innerHeight,
      scrollWidth: document.scrollingElement.scrollWidth,
      innerWidth: window.innerWidth,
      overflowX: getComputedStyle(document.body).overflowX,
      overflowY: getComputedStyle(document.body).overflowY,
    }));
    expect(['auto', 'scroll']).toContain(scroll.overflowX);
    expect(['auto', 'scroll']).toContain(scroll.overflowY);
    if (scroll.scrollHeight > scroll.innerHeight + 4) {
      await frame.locator('html').evaluate(() => window.scrollTo(0, 260));
      expect(await frame.locator('html').evaluate(() => window.scrollY)).toBeGreaterThan(0);
      await frame.locator('html').evaluate(() => window.scrollTo(0, 0));
    }
    if (scroll.scrollWidth > scroll.innerWidth + 4) {
      await frame.locator('html').evaluate(() => window.scrollTo(200, 0));
      expect(await frame.locator('html').evaluate(() => window.scrollX)).toBeGreaterThan(0);
    }

    // The full-screen expand control, Escape to collapse, Escape to close.
    const before = (await iframe.boundingBox()).height;
    await page.locator('[data-testid="preview-expand"]').click();
    await expect(page.locator('[data-testid="creation-preview"]')).toHaveAttribute('data-expanded', 'true');
    await expect(page.locator('.preview-foot')).toBeHidden();
    const expanded = (await iframe.boundingBox()).height;
    expect(expanded).toBeGreaterThanOrEqual(before - 2);
    expect(expanded).toBeGreaterThan(page.viewportSize().height * 0.75);
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="creation-preview"]')).toHaveAttribute('data-expanded', 'false');
    await page.keyboard.press('Escape');
    await expect(shell).toHaveAttribute('data-phase', 'workspace', { timeout: 5000 });
    await expect(page.locator('[data-testid="creation-preview"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="creation-input"]')).toHaveValue('');
    expectClean(problems);
  });

  test('a FIFA football tactics editor draws the pitch, eleven players and live controls', async ({
    page,
  }) => {
    const problems = watch(page);
    const { frame } = await create(page, 'Create a FIFA football tactics editor');

    await expect(frame.locator('[data-testid="tactics-pitch"]')).toBeVisible();
    await expect(frame.locator('.pitch-lines')).toBeVisible();
    await expect(frame.locator('.player')).toHaveCount(11);
    await expect(frame.locator('.formation-chip')).toHaveCount(4);
    expect(await frame.locator('.attr .meter > span').count()).toBeGreaterThanOrEqual(6);
    expect(await frame.locator('.player .player-dot').count()).toBe(11);
    await expect(frame.locator('[data-formation-name]')).toHaveText('4-3-3');

    // Switching formation moves the eleven players and updates the board.
    await frame.locator('.formation-chip[data-formation="1"]').click();
    await expect(frame.locator('[data-formation-name]')).toHaveText('4-4-2');
    await expect(frame.locator('.player').nth(9)).toHaveAttribute('style', /left:\s*40%/);
    await expect(frame.locator('[data-formation-style]')).toContainText('Two banks of four');

    // Selecting a player updates the detail panel and the role select.
    await frame.locator('.player').nth(9).click();
    await expect(frame.locator('[data-player-name]')).toHaveText('N. Costa');
    await expect(frame.locator('[data-player-pos]')).toHaveText('ST');
    await expect(frame.locator('[data-player-role]')).toContainText('Striker');

    // Team instructions, style sliders and the save control really react.
    await frame.locator('.instruction-chip').nth(2).click();
    await expect(frame.locator('[data-active-count]')).toHaveText('3');
    await frame
      .locator('[data-slider="width"]')
      .evaluate((node) => {
        node.value = '10';
        node.dispatchEvent(new Event('input', { bubbles: true }));
      });
    await expect(frame.locator('[data-testid="style-summary"]')).toContainText('Narrow');
    await frame.locator('[data-action="save"]').click();
    await expect(frame.locator('[data-action="save"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(frame.locator('[data-action="save"]')).toContainText('Tactic saved');
    expectClean(problems);
  });

  test('a GTA-inspired pause menu opens its panes, toggles settings and resumes', async ({
    page,
  }) => {
    const problems = watch(page);
    const { frame } = await create(page, 'Create a GTA-inspired game pause menu');

    await expect(frame.locator('.skyline')).toBeVisible();
    await expect(frame.locator('.menu-item')).toHaveCount(8);
    await expect(frame.locator('[data-pane="map"]')).toBeVisible();
    await expect(frame.locator('.minimap')).toBeVisible();
    await expect(frame.locator('.minimap')).toContainText('Downtown meet');

    await frame.locator('.menu-item[data-item="missions"]').click();
    await expect(frame.locator('[data-pane="missions"]')).toBeVisible();
    await expect(frame.locator('.mission')).toHaveCount(3);
    await frame.locator('.mission').nth(1).click();
    await expect(frame.locator('.mission').nth(1)).toHaveClass(/is-selected/);

    await frame.locator('.menu-item[data-item="player"]').click();
    await expect(frame.locator('[data-pane="player"]')).toBeVisible();
    expect(await frame.locator('[data-pane="player"] .stat-row').count()).toBeGreaterThanOrEqual(5);

    await frame.locator('.menu-item[data-item="weapons"]').click();
    await expect(frame.locator('[data-pane="weapons"] .item-card')).toHaveCount(3);
    await frame.locator('.menu-item[data-item="settings"]').click();
    const toggle = frame.locator('.toggle-row[data-toggle="subtitles"]');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');

    await frame.locator('.menu-item[data-item="quit"]').click();
    await frame.locator('[data-resume]').click();
    await expect(frame.locator('.app')).toHaveAttribute('data-paused', 'false');
    await expect(frame.locator('[data-resume-flash]')).toBeVisible();
    await frame.locator('[data-reopen]').click();
    await expect(frame.locator('.app')).toHaveAttribute('data-paused', 'true');
    expectClean(problems);
  });

  test('a Need for Speed racing garage upgrades, repaints and test-drives the car', async ({
    page,
  }) => {
    const problems = watch(page);
    const { frame } = await create(page, 'Create a Need for Speed racing garage');

    await expect(frame.locator('.car')).toBeVisible();
    await expect(frame.locator('.swatch')).toHaveCount(8);
    await expect(frame.locator('.upgrade')).toHaveCount(5);
    await expect(frame.locator('[data-stat-bar="speed"]')).toBeVisible();

    const speedBefore = await frame.locator('[data-stat-value="speed"]').innerText();
    const cashBefore = await frame.locator('[data-cash]').innerText();
    await frame.locator('.upgrade[data-upgrade="engine"] [data-buy]').click();
    await expect(frame.locator('[data-stat-value="speed"]')).not.toHaveText(speedBefore);
    await expect(frame.locator('.upgrade[data-upgrade="engine"] [data-pips] i.on')).toHaveCount(2);
    await expect(frame.locator('[data-cash]')).not.toHaveText(cashBefore);

    await frame.locator('.tab-btn[data-tab="paint"]').click();
    await expect(frame.locator('[data-pane="paint"]')).toBeVisible();
    await frame.locator('.swatch').nth(2).click();
    expect(
      await frame.locator('html').evaluate((node) => getComputedStyle(node).getPropertyValue('--car-1').trim()),
    ).toBe('#f5f5f0');
    await expect(frame.locator('[data-paint-name]')).toHaveText('Apex White');

    await frame.locator('.tab-btn[data-tab="rims"]').click();
    await expect(frame.locator('[data-pane="rims"]')).toBeVisible();
    await frame.locator('.rim-chip').nth(1).click();
    expect(
      await frame.locator('html').evaluate((node) => getComputedStyle(node).getPropertyValue('--rim').trim()),
    ).toBe('#0f1115');

    await frame.locator('[data-test-drive]').click();
    await expect(frame.locator('[data-toast]')).toBeVisible();
    await expect(frame.locator('[data-toast]')).toContainText('Test drive');
    expectClean(problems);
  });

  test('a Counter-Strike tactical map selects callouts, plays a lineup and shows the coach', async ({
    page,
  }) => {
    const problems = watch(page);
    const { frame } = await create(page, 'Create a Counter-Strike tactical map interface');

    await expect(frame.locator('.map-wrap')).toBeVisible();
    await expect(frame.locator('.map-art')).toBeVisible();
    expect(await frame.locator('.pin').count()).toBeGreaterThanOrEqual(12);
    await expect(frame.locator('[data-callout="a-site"]')).toHaveAttribute('aria-pressed', 'true');
    await frame.locator('[data-callout="b-site"]').click();
    await expect(frame.locator('[data-callout="b-site"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(frame.locator('[data-target-label]')).toContainText('B Site');
    const path = await frame.locator('[data-throw-line]').getAttribute('d');
    expect(path).toContain('Q');

    await frame.locator('.utility[data-utility="molotov"]').click();
    await expect(frame.locator('.utility[data-utility="molotov"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(frame.locator('[data-lineup-steps]')).toContainText('Molotov');
    await frame.locator('[data-play-lineup]').click();
    expect(
      await frame.locator('[data-utility-dot]').evaluate((node) => node.style.left),
    ).toBe('20%');

    await expect(frame.locator('.aim-step')).toHaveCount(4);
    await expect(frame.locator('[data-crosshair]')).toContainText('cl_crosshair');
    await expect(frame.locator('.mini-grid')).toContainText('cm/360');
    await expect(frame.locator('.mini-grid')).toContainText('eDPI');
    expectClean(problems);
  });

  test('a Tomb Raider inventory filters categories, equips items and rests at camp', async ({
    page,
  }) => {
    const problems = watch(page);
    const { frame } = await create(page, 'Create a Tomb Raider inventory interface');

    await expect(frame.locator('.item-card')).toHaveCount(12);
    await expect(frame.locator('.detail-icon svg')).toBeVisible();
    await expect(frame.locator('.detail-art')).toBeVisible();
    await expect(frame.locator('[data-detail-name]')).toHaveText('Recurve Bow');

    await frame.locator('.cat[data-category="weapons"]').click();
    await expect(frame.locator('.item-card:not([hidden])')).toHaveCount(3);
    await frame.locator('.item-card[data-item="axe"]').click();
    await expect(frame.locator('[data-detail-name]')).toHaveText('Climbing Axe');
    await expect(frame.locator('[data-detail-desc]')).toContainText('timber and ice');
    await frame.locator('[data-use]').click();
    await expect(frame.locator('[data-use]')).toContainText('Equipped');
    await frame.locator('[data-camp]').click();
    await expect(frame.locator('[data-toast]')).toBeVisible();
    await expect(frame.locator('[data-toast]')).toContainText('camp');

    await frame.locator('.cat[data-category="relics"]').click();
    await expect(frame.locator('.item-card:not([hidden])')).toHaveCount(2);
    expectClean(problems);
  });

  test('a Max Payne-inspired game menu navigates, toggles bullet time and loads a chapter', async ({
    page,
  }) => {
    const problems = watch(page);
    const { frame } = await create(page, 'Create a Max Payne-inspired game menu');

    await expect(frame.locator('.city')).toBeVisible();
    await expect(frame.locator('.menu-item')).toHaveCount(6);
    await expect(frame.locator('[data-pane="new"]')).toBeVisible();

    await frame.locator('.menu-item[data-item="settings"]').click();
    await expect(frame.locator('[data-pane="settings"]')).toBeVisible();
    await frame.locator('[data-toggle="bullet-time"]').click();
    await expect(frame.locator('.app')).toHaveClass(/bullet-time/);

    await frame.locator('.menu-item[data-item="chapters"]').click();
    await expect(frame.locator('.chapter')).toHaveCount(3);

    await frame.locator('.menu-item[data-item="new"]').click();
    await frame.locator('[data-start="chapter-one"]').click();
    await expect(frame.locator('[data-loading]')).toBeVisible();
    await expect(frame.locator('[data-loading-title]')).toContainText('Cold Room');
    await frame.locator('[data-loading-back]').click();
    await expect(frame.locator('[data-loading]')).toBeHidden();
    expectClean(problems);
  });

  test('a modern responsive gaming website filters games and opens a play dialog', async ({
    page,
  }) => {
    const problems = watch(page);
    const { frame } = await create(page, 'Create a modern responsive gaming website');

    await expect(frame.locator('.hero-svg')).toBeVisible();
    await expect(frame.locator('.game-card')).toHaveCount(6);
    await expect(frame.locator('.cover')).toHaveCount(6);
    const navToggle = frame.locator('[data-nav-toggle]');
    if (await navToggle.isVisible()) {
      await navToggle.click();
      await expect(frame.locator('[data-nav]')).toBeVisible();
      await navToggle.click();
      await expect(frame.locator('[data-nav]')).not.toHaveClass(/is-open/);
    }

    await frame.locator('.filter-chip[data-filter="Racing"]').click();
    await expect(frame.locator('.game-card:not([hidden])')).toHaveCount(2);
    await frame.locator('.game-card:not([hidden]) [data-play]').first().click();
    await expect(frame.locator('[data-modal]')).toBeVisible();
    await expect(frame.locator('[data-modal-title]')).toHaveText('Neon Drift');
    await frame.locator('[data-modal-start]').click();
    await expect(frame.locator('[data-modal]')).toBeHidden();
    await expect(frame.locator('[data-toast]')).toBeVisible();
    expectClean(problems);
  });

  test('a game tactics interface draws a grid battlefield and moves a unit', async ({ page }) => {
    const problems = watch(page);
    const { frame } = await create(page, 'Create a game tactics interface');

    await expect(frame.locator('[data-testid="tactical-field"]')).toBeVisible();
    await expect(frame.locator('.cell')).toHaveCount(63);
    await expect(frame.locator('.unit--ally')).toHaveCount(3);
    await expect(frame.locator('.unit--enemy')).toHaveCount(3);
    await expect(frame.locator('[data-log] li').first()).toBeVisible();

    const before = await frame
      .locator('.unit[data-unit="vanguard"]')
      .evaluate((node) => node.closest('.cell').getAttribute('data-cell'));
    await frame.locator('.cell.in-range').first().click();
    const after = await frame
      .locator('.unit[data-unit="vanguard"]')
      .evaluate((node) => node.closest('.cell').getAttribute('data-cell'));
    expect(after).not.toBe(before);
    await expect(frame.locator('[data-log] li').first()).toContainText('moved to');
    expectClean(problems);
  });

  test('an image prompt becomes an illustrated poster that can be recoloured', async ({ page }) => {
    const problems = watch(page);
    const { frame } = await create(page, 'Create an image of a football tactics board');

    await expect(frame.locator('.poster')).toBeVisible();
    await expect(frame.locator('.poster-svg')).toBeVisible();
    await expect(frame.locator('.poster-svg circle')).not.toHaveCount(0);
    await expect(frame.locator('.style-chip')).toHaveCount(3);
    await frame.locator('.style-chip').nth(1).click();
    expect(
      await frame.locator('html').evaluate((node) => getComputedStyle(node).getPropertyValue('--c1').trim()),
    ).toBe('#ff3b30');
    await expect(frame.locator('.poster figcaption')).toContainText('Composed locally');
    expectClean(problems);
  });

  test('the Persian creation is right-to-left inside the same large preview', async ({ page }) => {
    const problems = watch(page);
    const { shell, iframe, frame } = await create(page, 'یک ویرایشگر تاکتیک فوتبال بساز');
    await expectLargePreview(page, shell, iframe);
    await expect(shell).toHaveAttribute('data-language', 'fa');
    await expect(shell).toHaveAttribute('dir', 'rtl');
    await expect(frame.locator('html')).toHaveAttribute('lang', 'fa');
    await expect(frame.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(frame.locator('[data-testid="tactics-pitch"]')).toBeVisible();
    await expect(frame.locator('[data-formation-name]')).toContainText('۴-۳-۳');
    await expect(frame.locator('body')).toContainText('آرایش');
    await expect(frame.locator('body')).toContainText('تاکتیک');
    expectClean(problems);
  });

  async function expectGamingIntelligence(frame, expectedText) {
    const text = await frame.locator('body').innerText();
    expect(text).toContain(expectedText);
    expect(text).not.toMatch(
      /Website Created|Your Website|Web Page Created|Your New Site|HTML\/CSS Website|وب‌سایت|وبسایت|سایت ساخته/i,
    );
    return text;
  }

  test('a shooter tactics request becomes a Tactical Analysis board with routes', async ({ page }) => {
    const problems = watch(page);
    const { shell, frame } = await create(page, 'تاکتیک یک بازی شوتر');
    await expect(shell).toHaveAttribute('data-language', 'fa');
    await expect(shell).toHaveAttribute('dir', 'rtl');
    await expect(frame.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(frame.locator('[data-testid="tactical-board"]')).toBeVisible();
    await expect(frame.locator('.route-card')).toHaveCount(3);
    await expect(frame.locator('.route-path')).toHaveCount(3);
    await expect(frame.locator('.point')).toHaveCount(9);
    await frame.locator('.route-card[data-route="b"]').click();
    await expect(frame.locator('[data-route-title]')).toContainText('B');
    await expect(frame.locator('.route-path[data-route="b"]')).toHaveClass(/is-active/);
    await frame.locator('.mode[data-mode="defense"]').click();
    await expect(frame.locator('[data-point-name]')).toHaveText('دفاع A');
    await expectGamingIntelligence(frame, 'تحلیل تاکتیکی');
    await expectGamingIntelligence(frame, 'مسیرهای حمله');
    expectClean(problems);
  });

  test('a map and attack-route request opens the Tactical Analysis routes', async ({ page }) => {
    const problems = watch(page);
    const { frame } = await create(page, 'نقشه و مسیر حمله');
    await expect(frame.locator('[data-testid="tactical-board"]')).toBeVisible();
    await expect(frame.locator('.route-card')).toHaveCount(3);
    await frame.locator('.route-card[data-route="c"]').click();
    await expect(frame.locator('[data-route-title]')).toContainText('C');
    await expect(frame.locator('[data-point-name]')).toHaveText('هدف A');
    await expectGamingIntelligence(frame, 'حمله');
    await expectGamingIntelligence(frame, 'دفاع');
    expectClean(problems);
  });

  test('a weapon analysis request becomes a Weapon Intelligence panel', async ({ page }) => {
    const problems = watch(page);
    const { frame } = await create(page, 'تحلیل اسلحه');
    await expect(frame.locator('[data-testid="weapon-stage"]')).toBeVisible();
    await expect(frame.locator('.weapon-tab')).toHaveCount(4);
    await expect(frame.locator('.stat-row')).toHaveCount(6);
    await expect(frame.locator('.range-fill')).toBeVisible();
    expect(await frame.locator('[data-pros] li').count()).toBeGreaterThanOrEqual(3);
    expect(await frame.locator('[data-cons] li').count()).toBeGreaterThanOrEqual(3);
    await expect(frame.locator('[data-loadout] .slot')).toHaveCount(3);
    await frame.locator('.weapon-tab[data-weapon="smg"]').click();
    await expect(frame.locator('[data-weapon-name]')).toHaveText('اسمی‌جی وکتور');
    await expect(frame.locator('[data-stats] .stat-row')).toHaveCount(6);
    await expectGamingIntelligence(frame, 'تحلیل تخصصی اسلحه');
    await expectGamingIntelligence(frame, 'نقاط قوت و ضعف');
    expectClean(problems);
  });

  test('a character guide request becomes a Character Profile with strengths and weaknesses', async ({
    page,
  }) => {
    const problems = watch(page);
    const { frame } = await create(page, 'راهنمای شخصیت');
    await expect(frame.locator('.hero-art-svg.is-active')).toBeVisible();
    await expect(frame.locator('.class-chip')).toHaveCount(3);
    await expect(frame.locator('[data-abilities] li')).toHaveCount(3);
    await expect(frame.locator('[data-pros] li')).toHaveCount(3);
    await expect(frame.locator('[data-cons] li')).toHaveCount(3);
    await frame.locator('.class-chip[data-class="rogue"]').click();
    await expect(frame.locator('[data-class-name]')).toHaveText('قدم‌شب');
    await expect(frame.locator('[data-pros]')).toContainText('ورود سریع');
    await expect(frame.locator('[data-cons]')).toContainText('شکننده');
    await expectGamingIntelligence(frame, 'راهنمای شخصیت');
    await expectGamingIntelligence(frame, 'نقاط قوت و ضعف');
    expectClean(problems);
  });

  test('a sports game strategy request becomes a Strategy Blueprint map', async ({ page }) => {
    const problems = watch(page);
    const { shell, frame } = await create(page, 'استراتژی یک بازی ورزشی');
    await expect(shell).toHaveAttribute('data-language', 'fa');
    await expect(frame.locator('[data-testid="strategy-map"]')).toBeVisible();
    await expect(frame.locator('.scenario-tab')).toHaveCount(3);
    await expect(frame.locator('[data-strategy-steps] li')).toHaveCount(3);
    await expect(frame.locator('[data-strengths] li')).toHaveCount(3);
    await expect(frame.locator('[data-weaknesses] li')).toHaveCount(3);
    await expect(frame.locator('[data-scenario-title]')).toHaveText('کنترل متعادل');
    await frame.locator('.scenario-tab[data-scenario="aggressive"]').click();
    await expect(frame.locator('[data-scenario-title]')).toHaveText('فشار تهاجمی');
    await expect(frame.locator('[data-scenario-brief]')).toContainText('فشار زودهنگام');
    await expect(frame.locator('[data-strategy-route]')).toHaveAttribute('d', /M90 320 C180 240/);
    await expectGamingIntelligence(frame, 'نقشهٔ استراتژی');
    await expectGamingIntelligence(frame, 'نقاط قوت و ضعف');
    expectClean(problems);
  });

  test('a mission guide request becomes a Mission Intelligence briefing', async ({ page }) => {
    const problems = watch(page);
    const { frame } = await create(page, 'راهنمای مأموریت');
    await expect(frame.locator('[data-testid="mission-map"]')).toBeVisible();
    await expect(frame.locator('.phase-tab')).toHaveCount(3);
    await expect(frame.locator('.marker')).toHaveCount(3);
    await expect(frame.locator('.objective')).toHaveCount(5);
    await expect(frame.locator('[data-testid="mission-objectives"]')).toBeVisible();
    await frame.locator('.phase-tab[data-phase="sabotage"]').click();
    await expect(frame.locator('[data-phase-brief]')).toContainText('رله');
    await expect(frame.locator('[data-steps] li')).toHaveCount(3);
    const firstObjective = frame.locator('.objective').first();
    await firstObjective.click();
    await expect(firstObjective).toHaveAttribute('aria-pressed', 'false');
    await expectGamingIntelligence(frame, 'شرح مأموریت');
    await expectGamingIntelligence(frame, 'اهداف');
    expectClean(problems);
  });

  test('a game comparison request becomes a Gaming Comparison with a live verdict', async ({
    page,
  }) => {
    const problems = watch(page);
    const { frame } = await create(page, 'مقایسه بازی‌ها');
    await expect(frame.locator('[data-testid="game-comparison"]')).toBeVisible();
    await expect(frame.locator('.game-card')).toHaveCount(2);
    await expect(frame.locator('.compare-cover')).toHaveCount(2);
    await expect(frame.locator('.metric-tab')).toHaveCount(4);
    await expect(frame.locator('.metric-row')).toHaveCount(4);
    await frame.locator('.metric-tab[data-category="visuals"]').click();
    await expect(frame.locator('.metric-row')).toHaveCount(4);
    await expect(frame.locator('[data-metric-rows]')).toContainText('جهت هنری');
    await frame.locator('.pick-btn[data-pick="b"]').click();
    await expect(frame.locator('.game-card[data-game="b"]')).toHaveClass(/is-winner/);
    await expect(frame.locator('[data-verdict-text]')).toContainText('افسانه‌های شب‌گرد');
    await expectGamingIntelligence(frame, 'مقایسهٔ تخصصی بازی‌ها');
    await expectGamingIntelligence(frame, 'نقاط قوت');
    expectClean(problems);
  });

  test('a tutorial request becomes an Interactive Tutorial with visual steps', async ({ page }) => {
    const problems = watch(page);
    const { frame } = await create(page, 'آموزش بازی');
    await expect(frame.locator('[data-testid="gaming-tutorial"]')).toBeVisible();
    await expect(frame.locator('.step-tab')).toHaveCount(4);
    await expect(frame.locator('[data-testid="tutorial-stage"]')).toBeVisible();
    await expect(frame.locator('[data-step-title]')).toHaveText('اصول را بخوان');
    await expect(frame.locator('[data-progress-label]')).toContainText('0 از ۴');
    await frame.locator('[data-next]').click();
    await expect(frame.locator('[data-step-title]')).toHaveText('کنترل‌ها را تنظیم کن');
    await frame.locator('[data-done]').click();
    await expect(frame.locator('[data-done]')).toHaveAttribute('aria-pressed', 'true');
    await expect(frame.locator('[data-progress-label]')).toContainText('1 از ۴');
    await frame.locator('.step-tab[data-step="drill"]').click();
    await expect(frame.locator('[data-step-title]')).toHaveText('حرکت اصلی را تمرین کن');
    await expect(frame.locator('[data-tip-text]')).toContainText('پانزده دقیقه');
    await expectGamingIntelligence(frame, 'آموزش تعاملی گیمینگ');
    await expectGamingIntelligence(frame, 'مراحل');
    expectClean(problems);
  });

  test('a recognised game tints the intelligence output with its own palette', async ({ page }) => {
    const problems = watch(page);
    const { frame } = await create(page, 'تحلیل اسلحه Valorant');
    await expect(frame.locator('[data-testid="weapon-stage"]')).toBeVisible();
    expect(
      await frame.locator('html').evaluate((node) => getComputedStyle(node).getPropertyValue('--accent').trim()),
    ).toBe('#ff4655');
    await expectGamingIntelligence(frame, 'تحلیل تخصصی اسلحه');
    expectClean(problems);
  });
});
