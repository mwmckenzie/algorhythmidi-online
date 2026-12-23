import { expect, test, type Page } from '@playwright/test'

async function openStudio(page: Page): Promise<void> {
  await page.goto('./?#/')
  await expect(page.getByTestId('hud-title')).not.toBeEmpty()
}

async function generate(page: Page): Promise<void> {
  await page.getByTestId('generate').click()
  await expect(page.getByTestId('generate-stats')).toBeVisible()
}

test.describe('on a desktop', { tag: '@desktop' }, () => {
  test('writes a song, and the same seed writes it again after a reload', async ({ page }) => {
    const problems: string[] = []
    page.on('pageerror', (e) => problems.push(e.message))
    await openStudio(page)
    await page.getByTestId('seed').fill('4242')
    await page.getByTestId('seed').press('Enter')
    await generate(page)
    await expect(page.getByTestId('hud-title')).toContainText('seed 4242')
    const stats = await page.getByTestId('generate-stats').innerText()

    await page.reload()
    await expect(page.getByTestId('hud-title')).toContainText('seed 4242')
    await expect(page.getByTestId('seed')).toHaveValue('4242')
    await expect(page.getByTestId('generate-stats')).toBeVisible()
    await generate(page)
    await expect.poll(() => page.getByTestId('generate-stats').innerText()).toBe(stats)
    expect(problems).toEqual([])
  })

  test('keeps a song in the library, and leads back to its settings', async ({ page }) => {
    await openStudio(page)
    await page.getByTestId('preset-wild').click()
    await generate(page)
    await page.getByTestId('keep').click()
    await expect(page.getByTestId('keep')).toBeDisabled()
    await page.getByTestId('preset-classic').click()
    await page.getByTestId('choose-song').click()
    await page
      .getByTestId('search')
      .locator('input')
      .or(page.getByTestId('search'))
      .first()
      .fill('·')
    await expect(page.getByTestId('song-row')).toHaveCount(1)
    await page.getByTestId('song-row').click()
    await expect(page.getByTestId('details-generation')).toContainText('seed')
    await page.getByTestId('reuse-settings').click()
    await expect(page.getByTestId('preset-wild')).toHaveAttribute('aria-pressed', 'true')
  })

  test('stores nothing under the names PianoMeister uses on the same site', async ({ page }) => {
    await openStudio(page)
    await generate(page)
    const names = await page.evaluate(async () => ({
      keys: Object.keys(localStorage),
      databases: (await indexedDB.databases()).map((d) => d.name ?? ''),
      caches: await caches.keys(),
    }))
    expect(names.databases).toEqual(['algorhythmidi'])
    expect(names.keys.filter((key) => !key.startsWith('algorhythmidi.'))).toEqual([])
    expect(names.caches.filter((key) => !key.startsWith('algo-'))).toEqual([])
  })
})

test(
  'on a phone the panel makes way for the song, and Generate stays in reach',
  { tag: '@phone' },
  async ({ page }) => {
    await openStudio(page)
    await page.getByTestId('generate').click()
    await expect(page.getByTestId('generate-panel')).toBeHidden()
    await expect(page.getByTestId('hud-title')).toContainText('seed')
    const before = await page.getByTestId('hud-title').innerText()
    await page.getByTestId('quick-generate').click()
    await expect(page.getByTestId('hud-title')).not.toHaveText(before)
  },
)
