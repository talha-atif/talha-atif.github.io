import type { ThreeEvent } from '@react-three/fiber'

/** Which section the camera is at. Kept up to date by CameraRig. */
export const view = {
  stop: 0,
  /** The ending, from 0 to 1: the last cable is in, the room goes dark and the stars come out. */
  stars: 0,
}
const OVERVIEWS = [0, 4] // sections that show the whole bench
export const isOverview = () => OVERVIEWS.includes(Math.round(view.stop))

/** The scene listens to the whole page, so ignore events that land on text in front of the bench. */
export const onSheet = (e: ThreeEvent<MouseEvent | PointerEvent>) =>
  !!(e.nativeEvent.target as Element).closest?.('.copy, header, .hero > *')

/** Several nested things can be under the pointer at once: the most specific cursor wins. */
const under = new Map<object, string>()
function showCursor() {
  const all = [...under.values()]
  document.body.style.cursor =
    ['grabbing', 'grab', 'pointer'].find((c) => all.includes(c)) ?? ''
}
export function setCursor(key: object, cursor: string | null) {
  if (cursor) under.set(key, cursor)
  else under.delete(key)
  showCursor()
}
export function hover(cursor = 'pointer') {
  const key = {}
  return {
    onPointerOver: () => setCursor(key, cursor),
    onPointerOut: () => setCursor(key, null),
  }
}

/** Handlers for the body of an instrument: a click travels to the section about it. */
export function goTo(stop: number) {
  return {
    ...hover(),
    onClick: (e: ThreeEvent<MouseEvent>) => {
      if (onSheet(e) || e.delta > 5) return // text, or the end of a drag
      e.stopPropagation()
      if (Math.round(view.stop) === stop) return
      document.querySelector(`[data-stop="${stop}"]`)?.scrollIntoView({ block: 'start' })
    },
  }
}
