/**
 * What the background is doing on this page. One background is kept while moving
 * between pages: it runs on the homepage, stands still and dimmed on the others, and
 * is hidden on Photos. LilyScene.astro switches it over, and its parts follow along.
 */
export type SceneMode = 'live' | 'still' | 'hidden'

/** Sent on `document` once the page has changed. */
export const SCENE_CHANGE = 'scene:change'
/** Sent on `document` while the plants shrink to fit beside wide pages, or grow back. */
export const SCENE_SHRINK = 'scene:shrink'

const TEXT_GAP = 6 // px between the flowers and the text on other pages

export const scene = {
  mode: (document.getElementById('lily-scene')?.dataset.mode ??
    'live') as SceneMode,
  /** Where this page's text starts and ends across the window, in px. */
  textLeft: 0,
  textRight: 0,
  /** Where fixed text in the right margin ends, in px from the top of the window. */
  asideBottom: 0,
  /** How big the plants are just now, 1 being as on the homepage. */
  shrink: 1,
}

/** How tall the window is with a phone's address bar hidden, whether or not it is now.
 *  So the scene keeps its size as the bar comes and goes. */
export const screenHeight = () =>
  document.getElementById('lily-scene')?.offsetHeight || window.innerHeight

/** Where the scene's bottom edge is, in px from the top of the window. */
export const screenBottom = () =>
  document.getElementById('lily-scene')?.getBoundingClientRect().bottom ??
  window.innerHeight

/** How far the scene carries on below the window, in px. */
export const belowScreen = () =>
  parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue(
      '--below-screen'
    )
  ) || 0

/** The homepage's text column, which the lilies are planted around on every page. */
export function homeColumn() {
  const width = document.documentElement.clientWidth
  const article = document.querySelector('#main article.home')
  if (article) {
    const { left, right } = article.getBoundingClientRect()
    return { left, right }
  }
  const { fontSize } = getComputedStyle(document.documentElement)
  const column = parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue('--column')
  )
  const padding = 1.75 * parseFloat(fontSize)
  const text = Math.min(column, width - padding * 2)
  return { left: (width - text) / 2, right: (width + text) / 2 }
}

/** Finds the edges of the text on this page. */
export function measureText() {
  const width = document.documentElement.clientWidth
  let { left, right } = homeColumn()
  if (scene.mode !== 'live') {
    for (const element of document.querySelectorAll(
      '#main :is(header, article, .grid, .toc-heading > span)'
    )) {
      const box = element.getBoundingClientRect()
      if (!box.width) continue
      left = Math.min(left, box.left)
      right = Math.max(right, box.right)
    }
  }
  scene.textLeft = Math.max(0, left)
  scene.textRight = Math.min(width, right)
  const aside = document.querySelector('#toc-sidebar')
  scene.asideBottom = aside?.getBoundingClientRect().bottom ?? 0
}

/** How much to shrink a scene whose flowers reach this far in and up, in px. */
export function shrinkToFit(reach: number, tall: number, phone: boolean) {
  if (scene.mode === 'live') return 1
  measureText()
  const width = document.documentElement.clientWidth
  const room = Math.min(scene.textLeft, width - scene.textRight) - TEXT_GAP
  const below = screenBottom() - scene.asideBottom - TEXT_GAP
  const most = phone ? 0.8 : 1
  return Math.max(0.3, Math.min(most, room / reach, below / tall))
}

/**
 * Draws a scene that stands along the bottom of the window. When it's smaller, each
 * half keeps to its own bottom corner. `below` is how far it carries on underneath.
 */
export function drawShrunk(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  shrink: number,
  draw: () => void,
  below = 0
) {
  if (shrink === 1) {
    draw()
    return
  }
  for (const corner of [0, width]) {
    ctx.save()
    ctx.translate(corner, height)
    ctx.scale(shrink, shrink)
    ctx.translate(-corner, -height)
    ctx.beginPath()
    ctx.rect(corner / 2, 0, width / 2, height + below / shrink)
    ctx.clip()
    draw()
    ctx.restore()
  }
}
