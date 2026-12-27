/**
 * Shows a click or tap for a moment, as a phone has no hover: whatever was tapped has
 * the class `tapped` briefly. The styles are in `src/styles/touches.css`.
 */
const LASTS = 450 // ms
const RESPONDS = '.nav-link, .project-row'

export function showTaps() {
  document.addEventListener('click', ({ target }) => {
    const tapped = target instanceof Element && target.closest(RESPONDS)
    if (!tapped) return
    tapped.classList.add('tapped')
    setTimeout(() => tapped.classList.remove('tapped'), LASTS)
  })
  // Safari on iPhone only shows `:active` styles if something listens for touches
  document.addEventListener('touchstart', () => undefined, {
    passive: true,
  })
}
