import { expect, test, type Page } from '@playwright/test'

export async function checkFullscreen(page: Page) {
  const enter = page.getByRole('button', { name: 'Enter fullscreen' })
  const exit = page.getByRole('button', { name: 'Exit fullscreen' })
  await expect(
    page.locator('header button[aria-label="History"] + div button'),
  ).toHaveAccessibleName('Choose a hand display')
  await expect(
    page.locator('header button[aria-label="History"] + div + div button'),
  ).toHaveAccessibleName('Choose a theme')
  await expect(
    page.locator('header button[aria-label="History"] + div + div + button'),
  ).toHaveAccessibleName('Enter fullscreen')
  await enter.click()
  await expect(exit).toBeVisible()
  await page.evaluate(() => document.exitFullscreen())
  await expect(enter).toBeVisible()
  await enter.click()
  await exit.click()
  await expect(enter).toBeVisible()
  await page.evaluate(() => {
    document.documentElement.requestFullscreen = () => Promise.reject(new Error('Denied'))
  })
  await enter.click()
  await expect(page.getByRole('alert')).toContainText('fullscreen')
  await page.addInitScript(() =>
    Object.defineProperty(document, 'fullscreenEnabled', { value: false }),
  )
  await page.reload()
  await expect(page.getByRole('button', { name: 'Fullscreen unavailable' })).toBeDisabled()
}

export async function checkSeats(page: Page, ids: string[], name: string) {
  const seats = page.locator('header li')
  await expect(seats).toHaveCount(ids.length)
  expect(await seats.evaluateAll((nodes) => nodes.map((node) => node.dataset.playerId))).toEqual(
    ids,
  )
  await expect(page.locator('header li[aria-current] bdi')).toHaveText(name)
}

export async function checkHudSizes(page: Page, name: string) {
  const seats = page.locator('header li')
  const active = page.locator('header bdi:visible').filter({ hasText: name })
  const cards = page.getByRole('region', { name: 'Your hand' }).locator('[data-card]')
  await expect(cards).toHaveCount(16)
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [740, 380],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(active).toBeInViewport({ ratio: 1 })
    await expect(active).toHaveText(name)
    await expect(seats.first()).toBeInViewport({ ratio: 1 })
    await expect(seats.last()).toBeInViewport({ ratio: 1 })
    expect(await active.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await expect(page.getByRole('group', { name: 'Sort hand' })).toBeInViewport({ ratio: 1 })
    if (width <= 390)
      await expect(page.locator('header li:not([aria-current]) bdi:visible')).toHaveCount(0)
    await expect(cards.first()).toBeInViewport({ ratio: 1 })
    if (width >= 390) await expect(cards.last()).toBeInViewport({ ratio: 1 })
    await page.screenshot({
      path: test.info().outputPath('hud-' + width + '.png'),
      animations: 'disabled',
    })
  }
  // At 320px the hand scrolls. Both ends need clearance for the 5px drawn ring.
  const insets = await cards.evaluateAll((els) => {
    const stage = els[0].parentElement!
    const first = els[0] as HTMLElement
    const last = els[els.length - 1] as HTMLElement
    return [first.offsetLeft, stage.scrollWidth - last.offsetLeft - last.offsetWidth]
  })
  expect(Math.min(...insets)).toBeGreaterThanOrEqual(5)
  await cards.last().scrollIntoViewIfNeeded()
  await expect(cards.last()).toBeInViewport({ ratio: 1 })
}
