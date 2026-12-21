import { PixelCrop, PercentCrop, Crop, Ords, Point } from './types'

export const defaultCrop: PixelCrop = {
  x: 0,
  y: 0,
  width: 0,
  height: 0,
  unit: 'px',
}

export const clamp = (num: number, min: number, max: number) => Math.min(Math.max(num, min), max)

export const cls = (...args: unknown[]) => args.filter(v => v && typeof v === 'string').join(' ')

export const areCropsEqual = (cropA: Partial<Crop>, cropB: Partial<Crop>) =>
  cropA === cropB ||
  (cropA.width === cropB.width &&
    cropA.height === cropB.height &&
    cropA.x === cropB.x &&
    cropA.y === cropB.y &&
    cropA.unit === cropB.unit)

export function makeAspectCrop(
  crop: Pick<PercentCrop, 'unit'> & Partial<Omit<PercentCrop, 'unit'>>,
  aspect: number,
  containerWidth: number,
  containerHeight: number
): PercentCrop
export function makeAspectCrop(
  crop: Pick<PixelCrop, 'unit'> & Partial<Omit<PixelCrop, 'unit'>>,
  aspect: number,
  containerWidth: number,
  containerHeight: number
): PixelCrop
export function makeAspectCrop(crop: Partial<Crop>, aspect: number, containerWidth: number, containerHeight: number) {
  const pixelCrop = convertToPixelCrop(crop, containerWidth, containerHeight)

  if (crop.width) {
    pixelCrop.height = pixelCrop.width / aspect
  }

  if (crop.height) {
    pixelCrop.width = pixelCrop.height * aspect
  }

  if (pixelCrop.y + pixelCrop.height > containerHeight) {
    pixelCrop.height = containerHeight - pixelCrop.y
    pixelCrop.width = pixelCrop.height * aspect
  }

  if (pixelCrop.x + pixelCrop.width > containerWidth) {
    pixelCrop.width = containerWidth - pixelCrop.x
    pixelCrop.height = pixelCrop.width / aspect
  }

  if (crop.unit === '%') {
    return convertToPercentCrop(pixelCrop, containerWidth, containerHeight)
  }

  return pixelCrop
}

export function centerCrop(
  crop: Pick<PercentCrop, 'unit'> & Partial<Omit<PercentCrop, 'unit'>>,
  containerWidth: number,
  containerHeight: number
): PercentCrop
export function centerCrop(
  crop: Pick<PixelCrop, 'unit'> & Partial<Omit<PixelCrop, 'unit'>>,
  containerWidth: number,
  containerHeight: number
): PixelCrop
export function centerCrop(crop: Partial<Crop>, containerWidth: number, containerHeight: number) {
  const pixelCrop = convertToPixelCrop(crop, containerWidth, containerHeight)

  pixelCrop.x = (containerWidth - pixelCrop.width) / 2
  pixelCrop.y = (containerHeight - pixelCrop.height) / 2

  if (crop.unit === '%') {
    return convertToPercentCrop(pixelCrop, containerWidth, containerHeight)
  }

  return pixelCrop
}

export function convertToPercentCrop(
  crop: Partial<Crop>,
  containerWidth: number,
  containerHeight: number
): PercentCrop {
  if (crop.unit === '%') {
    return { ...defaultCrop, ...crop, unit: '%' }
  }

  return {
    unit: '%',
    x: crop.x ? (crop.x / containerWidth) * 100 : 0,
    y: crop.y ? (crop.y / containerHeight) * 100 : 0,
    width: crop.width ? (crop.width / containerWidth) * 100 : 0,
    height: crop.height ? (crop.height / containerHeight) * 100 : 0,
  }
}

export function convertToPixelCrop(crop: Partial<Crop>, containerWidth: number, containerHeight: number): PixelCrop {
  if (!crop.unit) {
    return { ...defaultCrop, ...crop, unit: 'px' }
  }

  if (crop.unit === 'px') {
    return { ...defaultCrop, ...crop, unit: 'px' }
  }

  return {
    unit: 'px',
    x: crop.x ? (crop.x * containerWidth) / 100 : 0,
    y: crop.y ? (crop.y * containerHeight) / 100 : 0,
    width: crop.width ? (crop.width * containerWidth) / 100 : 0,
    height: crop.height ? (crop.height * containerHeight) / 100 : 0,
  }
}

/** The crop corner that stays fixed while dragging the `ord` handle (for edges, the opposite edge). */
export function getCropAnchor(crop: PixelCrop, ord: Ords): Point {
  return {
    x: ord.includes('w') ? crop.x + crop.width : crop.x,
    y: ord.includes('n') ? crop.y + crop.height : crop.y,
  }
}

/** The crop corner that moves while dragging the `ord` handle (for edges, only one axis is meaningful). */
export function getCropHandle(crop: PixelCrop, ord: Ords): Point {
  return {
    x: ord.includes('w') ? crop.x : crop.x + crop.width,
    y: ord.includes('n') ? crop.y : crop.y + crop.height,
  }
}

export interface ResizeOptions {
  aspect?: number
  minWidth?: number
  minHeight?: number
  maxWidth?: number
  maxHeight?: number
  /** Whether the crop can invert when `handle` crosses over `anchor`. Never happens on an axis with a min size. */
  allowFlip?: boolean
}

/**
 * Resizes a crop so that it spans from a fixed `anchor` point towards `handle`, contained
 * within the container and respecting the size limits.
 *
 * The result only depends on where the anchor and handle are, not on previous moves, so it
 * doesn't matter how far the pointer moved between events, or if it's outside the container.
 *
 * `ord` is the handle being dragged, or undefined when drawing a new crop. Edge handles only
 * resize one axis (unless there is an aspect), taking the other from `crop`.
 */
export function resizeCropFromAnchor(
  anchor: Point,
  handle: Point,
  ord: Ords | undefined,
  crop: PixelCrop,
  containerWidth: number,
  containerHeight: number,
  { aspect = 0, minWidth = 0, minHeight = 0, maxWidth = Infinity, maxHeight = Infinity, allowFlip = true }: ResizeOptions = {}
): PixelCrop {
  const resizesX = Boolean(aspect) || (ord !== 'n' && ord !== 's')
  const resizesY = Boolean(aspect) || (ord !== 'e' && ord !== 'w')

  let minW = Math.min(minWidth, containerWidth)
  let minH = Math.min(minHeight, containerHeight)
  let maxW = Math.min(maxWidth, containerWidth)
  let maxH = Math.min(maxHeight, containerHeight)

  if (aspect) {
    // Width and height are tied, so every limit becomes a width limit.
    maxW = Math.min(maxW, maxH * aspect)
    minW = Math.min(Math.max(minW, minH * aspect), maxW)
    maxH = maxW / aspect
    minH = minW / aspect
  }

  // Which side of the anchor the crop extends to. With a min size flipping would make the
  // crop jump across the anchor, so it stays on the side of the original handle.
  const dx = handle.x - anchor.x
  const dy = handle.y - anchor.y
  const dirX = allowFlip && !(ord && minW) && dx ? Math.sign(dx) : ord?.includes('w') ? -1 : 1
  const dirY = allowFlip && !(ord && minH) && dy ? Math.sign(dy) : ord?.includes('n') ? -1 : 1

  // Room between the anchor and the container edge the crop extends towards.
  const spaceX = dirX > 0 ? containerWidth - anchor.x : anchor.x
  const spaceY = dirY > 0 ? containerHeight - anchor.y : anchor.y

  // Min wins over everything else, the crop is shifted to fit below if it doesn't.
  const fit = (size: number, min: number, max: number, space: number) =>
    clamp(size, min, Math.max(min, Math.min(max, space)))

  let width = crop.width
  let height = crop.height

  if (aspect) {
    const size = ord === 'n' || ord === 's' ? dy * dirY * aspect : dx * dirX
    width = fit(size, minW, maxW, Math.min(spaceX, spaceY * aspect))
    height = width / aspect
  } else {
    if (resizesX) width = fit(dx * dirX, minW, maxW, spaceX)
    if (resizesY) height = fit(dy * dirY, minH, maxH, spaceY)
  }

  return {
    unit: 'px',
    x: resizesX ? clamp(dirX > 0 ? anchor.x : anchor.x - width, 0, containerWidth - width) : crop.x,
    y: resizesY ? clamp(dirY > 0 ? anchor.y : anchor.y - height, 0, containerHeight - height) : crop.y,
    width,
    height,
  }
}

/**
 * Moves the `ord` handle by an arrow-key nudge. Edge handles ignore the perpendicular axis.
 * With an aspect, a vertical corner nudge is mapped onto x because `resizeCropFromAnchor`
 * takes corner size from `dx`.
 */
export function nudgeCropHandle(crop: PixelCrop, key: string, offset: number, ord: Ords, aspect = 0): Point {
  const handle = getCropHandle(crop, ord)
  const dx = key === 'ArrowLeft' ? -offset : key === 'ArrowRight' ? offset : 0
  const dy = key === 'ArrowUp' ? -offset : key === 'ArrowDown' ? offset : 0
  const movesX = ord !== 'n' && ord !== 's'
  const movesY = ord !== 'e' && ord !== 'w'

  let x = handle.x + (movesX ? dx : 0)
  const y = handle.y + (movesY ? dy : 0)

  if (aspect && movesX && movesY && dy && !dx) {
    const grow = dy * (ord.includes('n') ? -1 : 1)
    x = handle.x + grow * (ord.includes('w') ? -offset : offset)
  }

  return { x, y }
}
