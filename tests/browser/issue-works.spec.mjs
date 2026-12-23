import { test, expect } from '@playwright/test';

test('the homepage and current issue agree on featured and companion works', async ({ page }) => {
  const links = (section) =>
    page
      .locator(section + ' .work-card-link')
      .evaluateAll((cards) => cards.map((card) => card.getAttribute('href')));

  await page.goto('');
  await expect(page.locator('.issue-works h2')).toHaveText('Companion works');
  const featured = await links('.featured-works');
  const companions = await links('.issue-works');
  expect(featured).toHaveLength(3);
  expect(companions.length).toBeGreaterThan(0);

  await page.goto('issues/2026/');
  expect(await links('.featured-works')).toEqual(featured);
  expect(await links('.issue-works')).toEqual(companions);
});

test('work excerpts fill and clamp to three lines', async ({ page }) => {
  await page.setViewportSize({ width: 481, height: 900 });
  await page.goto('issues/2026/');
  const excerpt = page.locator('.issue-works a[href$="/between-shifts/"] .work-excerpt');
  const metrics = await excerpt.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      characters: element.textContent.length,
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
      lineHeight: Number.parseFloat(style.lineHeight),
      clamp: style.webkitLineClamp,
    };
  });

  expect(metrics.characters).toBeGreaterThan(120);
  expect(metrics.clamp).toBe('3');
  expect(metrics.clientHeight).toBeCloseTo(metrics.lineHeight * 3, 0);
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
});

test('companion works balance by rendered height across responsive columns', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('issues/2026/');
  await expect
    .poll(() =>
      page.locator('.issue-works .work-grid').evaluate((grid) => ({
        display: getComputedStyle(grid).display,
        columnCount: getComputedStyle(grid).columnCount,
      })),
    )
    .toEqual({ display: 'block', columnCount: '4' });

  await page.setViewportSize({ width: 800, height: 900 });

  const layout = await page.locator('.issue-works .work-grid').evaluate((grid) => ({
    columnCount: getComputedStyle(grid).columnCount,
  }));
  expect(layout).toEqual({ columnCount: '2' });

  const gaps = await page.locator('.issue-works .work-card-column').evaluateAll((cards) => {
    const columns = new Map();
    for (const card of cards) {
      const rect = card.getBoundingClientRect();
      const left = Math.round(rect.left);
      const column = columns.get(left) || [];
      column.push(rect);
      columns.set(left, column);
    }
    return [...columns.values()].flatMap((column) => {
      column.sort((a, b) => a.top - b.top);
      return column.slice(1).map((card, index) => card.top - column[index].bottom);
    });
  });
  expect(Math.max(...gaps)).toBeLessThan(40);
});

test('medium one-column thumbnails match compact cards without changing desktop crops', async ({
  page,
}) => {
  const image = '.issue-works a[href$="/the-light-we-leave/"] .work-thumb';

  await page.setViewportSize({ width: 561, height: 900 });
  await page.goto('issues/2026/');
  const medium = await page.locator(image).evaluate((element) => {
    const { width, height } = element.getBoundingClientRect();
    return { width, height };
  });
  expect(medium.width / medium.height).toBeCloseTo(1, 2);

  await page.goto('authors/riley-chen/');
  const compact = await page
    .locator('a[href$="/the-light-we-leave/"] .work-thumb')
    .evaluate((element) => {
      const { width, height } = element.getBoundingClientRect();
      return { width, height };
    });
  expect(medium.width).toBeCloseTo(compact.width, 1);
  expect(medium.height).toBeCloseTo(compact.height, 1);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('issues/2026/');
  const wideRatio = await page.locator(image).evaluate((element) => {
    const { width, height } = element.getBoundingClientRect();
    return width / height;
  });
  expect(wideRatio).toBeCloseTo(1.6, 2);
});
