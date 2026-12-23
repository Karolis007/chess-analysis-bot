// Fades a modal out before closing it, so every modal leaves the way it came in.
export function closeDialog(dialog) {
  const animation = dialog.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 140,
  })
  animation.onfinish = () => dialog.close()
}
