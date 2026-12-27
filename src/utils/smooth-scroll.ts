import Lenis from 'lenis'

/**
 * Smooth scrolling with the mouse wheel, trackpad and keyboard.
 * Touch screens keep their own scrolling, and reduced motion turns the smoothing off.
 */
export function startSmoothScroll() {
  const lenis = new Lenis({
    autoRaf: true,
    lerp: 0.1, // lower glides for longer
    smoothKeyboard: true,
    // menus and lists with their own scrollbar scroll as normal
    allowNestedScroll: true,
    // leave it to the browser while the opening screen or a panel covers the page
    virtualScroll: ({ event }) =>
      !event.defaultPrevented &&
      document.body.style.overflow !== 'hidden' &&
      !document.documentElement.classList.contains('intro'),
  })

  // stop gliding when something else is about to move the page
  const settle = () => lenis.reset()
  document.addEventListener(
    'click',
    ({ target }) => {
      if (target instanceof Element && target.closest('a, button')) settle()
    },
    { capture: true }
  )
  document.addEventListener('astro:before-preparation', settle)
  document.addEventListener('astro:before-swap', settle)
  document.addEventListener('astro:after-swap', settle)
}
