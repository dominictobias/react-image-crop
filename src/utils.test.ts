import { describe, expect, it } from 'vitest'
import { PixelCrop, Ords } from './types'
import { getCropAnchor, getCropHandle, nudgeCropHandle, resizeCropFromAnchor, ResizeOptions } from './utils'

const W = 100
const H = 100
const emptyCrop: PixelCrop = { unit: 'px', x: 0, y: 0, width: 0, height: 0 }

function resize(
  anchor: [number, number],
  handle: [number, number],
  ord?: Ords,
  opts?: ResizeOptions,
  crop = emptyCrop,
  width = W,
  height = H
) {
  return resizeCropFromAnchor({ x: anchor[0], y: anchor[1] }, { x: handle[0], y: handle[1] }, ord, crop, width, height, opts)
}

function rect(x: number, y: number, width: number, height: number): PixelCrop {
  return { unit: 'px', x, y, width, height }
}

describe('getCropAnchor / getCropHandle', () => {
  const crop = rect(10, 20, 30, 40)

  it.each<[Ords, [number, number], [number, number]]>([
    ['nw', [40, 60], [10, 20]],
    ['ne', [10, 60], [40, 20]],
    ['se', [10, 20], [40, 60]],
    ['sw', [40, 20], [10, 60]],
    ['n', [10, 60], [40, 20]],
    ['e', [10, 20], [40, 60]],
    ['s', [10, 20], [40, 60]],
    ['w', [40, 20], [10, 60]],
  ])('%s', (ord, anchor, handle) => {
    expect(getCropAnchor(crop, ord)).toEqual({ x: anchor[0], y: anchor[1] })
    expect(getCropHandle(crop, ord)).toEqual({ x: handle[0], y: handle[1] })
  })
})

describe('nudgeCropHandle', () => {
  const crop = rect(10, 20, 30, 40)

  it('moves an edge handle on its own axis', () => {
    expect(nudgeCropHandle(crop, 'ArrowRight', 1, 'e')).toEqual({ x: 41, y: 60 })
    expect(nudgeCropHandle(crop, 'ArrowUp', 1, 'n')).toEqual({ x: 40, y: 19 })
    expect(nudgeCropHandle(crop, 'ArrowUp', 1, 'e')).toEqual({ x: 40, y: 60 })
    expect(nudgeCropHandle(crop, 'ArrowLeft', 1, 'n')).toEqual({ x: 40, y: 20 })
  })

  it('moves a corner handle on the arrow axis', () => {
    expect(nudgeCropHandle(crop, 'ArrowLeft', 1, 'nw')).toEqual({ x: 9, y: 20 })
    expect(nudgeCropHandle(crop, 'ArrowUp', 1, 'nw')).toEqual({ x: 10, y: 19 })
    expect(nudgeCropHandle(crop, 'ArrowRight', 1, 'se')).toEqual({ x: 41, y: 60 })
    expect(nudgeCropHandle(crop, 'ArrowDown', 1, 'se')).toEqual({ x: 40, y: 61 })
  })

  it('maps a vertical aspect corner nudge onto x', () => {
    expect(nudgeCropHandle(crop, 'ArrowUp', 1, 'nw', 1)).toEqual({ x: 9, y: 19 })
    expect(nudgeCropHandle(crop, 'ArrowDown', 1, 'se', 1)).toEqual({ x: 41, y: 61 })
    expect(nudgeCropHandle(crop, 'ArrowLeft', 1, 'nw', 1)).toEqual({ x: 9, y: 20 })
  })

  it.each<[Ords, string, number]>([
    ['nw', 'ArrowUp', -10],
    ['ne', 'ArrowUp', 10],
    ['se', 'ArrowDown', 10],
    ['sw', 'ArrowDown', -10],
    ['nw', 'ArrowDown', 10],
    ['se', 'ArrowUp', -10],
  ])('moves an aspect corner by the step size: %s %s', (ord, key, dx) => {
    expect(nudgeCropHandle(crop, key, 10, ord, 1).x - getCropHandle(crop, ord).x).toBe(dx)
  })
})

describe('resizeCropFromAnchor', () => {
  it('spans from the anchor to the handle', () => {
    expect(resize([10, 10], [40, 30], 'se')).toEqual(rect(10, 10, 30, 20))
  })

  it('inverts when the handle crosses the anchor on both axes', () => {
    expect(resize([50, 50], [20, 30], 'se')).toEqual(rect(20, 30, 30, 20))
  })

  it('inverts when the handle crosses the anchor on one axis', () => {
    expect(resize([50, 50], [80, 20], 'se')).toEqual(rect(50, 20, 30, 30))
  })

  it('contains a handle that jumped far outside the container in one move', () => {
    expect(resize([50, 50], [1000, 1000], 'se')).toEqual(rect(50, 50, 50, 50))
    expect(resize([50, 50], [-1000, -1000], 'se')).toEqual(rect(0, 0, 50, 50))
    expect(resize([50, 50], [-1000, 1000], 'nw')).toEqual(rect(0, 50, 50, 50))
  })

  it('only resizes the dragged axis for edge handles', () => {
    const crop = rect(10, 20, 30, 40)
    expect(resize([10, 20], [70, 999], 'e', {}, crop)).toEqual(rect(10, 20, 60, 40))
    expect(resize([10, 60], [999, -50], 'n', {}, crop)).toEqual(rect(10, 0, 30, 60))
  })

  it('respects max size', () => {
    expect(resize([10, 10], [90, 90], 'se', { maxWidth: 30, maxHeight: 20 })).toEqual(rect(10, 10, 30, 20))
    expect(resize([90, 90], [0, 0], 'nw', { maxWidth: 30, maxHeight: 20 })).toEqual(rect(60, 70, 30, 20))
  })

  it('respects min size and does not flip on an axis with a min size', () => {
    // x has a min so it stays on the east side, y has none so it can flip.
    expect(resize([50, 50], [0, 40], 'se', { minWidth: 20 })).toEqual(rect(50, 40, 20, 10))
  })

  it('flips with a min size when drawing a new crop', () => {
    expect(resize([50, 50], [45, 45], undefined, { minWidth: 20, minHeight: 20 })).toEqual(rect(30, 30, 20, 20))
  })

  it('shifts a new crop to fit when the min size does not fit next to the anchor', () => {
    expect(resize([95, 95], [99, 99], undefined, { minWidth: 20, minHeight: 20 })).toEqual(rect(80, 80, 20, 20))
  })

  it('caps the min size to the container', () => {
    expect(resize([0, 0], [10, 10], 'se', { minWidth: 500, minHeight: 500 })).toEqual(rect(0, 0, 100, 100))
  })

  describe('with an aspect', () => {
    it('derives height from width', () => {
      expect(resize([0, 0], [50, 0], 'se', { aspect: 2 })).toEqual(rect(0, 0, 50, 25))
    })

    it('inverts in the direction of the pointer', () => {
      expect(resize([50, 50], [20, 40], 'se', { aspect: 1 })).toEqual(rect(20, 20, 30, 30))
    })

    it('limits width by the space on the height axis', () => {
      expect(resize([0, 80], [90, 95], 'se', { aspect: 1 })).toEqual(rect(0, 80, 20, 20))
      expect(resize([0, 0], [90, 0], 'se', { aspect: 2 }, emptyCrop, 100, 20)).toEqual(rect(0, 0, 40, 20))
    })

    it('satisfies both min dimensions', () => {
      expect(resize([0, 0], [1, 1], 'se', { aspect: 2, minWidth: 10, minHeight: 20 })).toEqual(rect(0, 0, 40, 20))
      expect(resize([0, 0], [1, 1], 'se', { aspect: 0.5, minWidth: 20, minHeight: 10 })).toEqual(rect(0, 0, 20, 40))
    })

    it('satisfies both max dimensions', () => {
      expect(resize([0, 0], [99, 99], 'se', { aspect: 2, maxWidth: 80, maxHeight: 20 })).toEqual(rect(0, 0, 40, 20))
    })
  })

  describe('invariants for random input', () => {
    // Small deterministic PRNG so failures are reproducible.
    let seed = 1
    const random = () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }
    const between = (min: number, max: number) => min + random() * (max - min)
    const ords: (Ords | undefined)[] = [undefined, 'nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

    it('always stays within the container and size limits', () => {
      for (let i = 0; i < 5000; i++) {
        const width = between(50, 500)
        const height = between(50, 500)
        const ord = ords[Math.floor(random() * ords.length)]
        const opts: ResizeOptions = {
          aspect: random() < 0.5 ? between(0.25, 4) : 0,
          minWidth: random() < 0.5 ? between(0, 100) : 0,
          minHeight: random() < 0.5 ? between(0, 100) : 0,
          maxWidth: random() < 0.5 ? between(100, 600) : undefined,
          maxHeight: random() < 0.5 ? between(100, 600) : undefined,
          allowFlip: random() < 0.8,
        }
        const crop = rect(between(0, width / 2), between(0, height / 2), between(0, width / 2), between(0, height / 2))
        const anchor = ord ? getCropAnchor(crop, ord) : { x: between(0, width), y: between(0, height) }
        const handle = { x: between(-2 * width, 3 * width), y: between(-2 * height, 3 * height) }

        const result = resizeCropFromAnchor(anchor, handle, ord, crop, width, height, opts)
        const ctx = JSON.stringify({ width, height, ord, opts, crop, anchor, handle, result })
        const e = 1e-9

        expect(result.x, ctx).toBeGreaterThanOrEqual(-e)
        expect(result.y, ctx).toBeGreaterThanOrEqual(-e)
        expect(result.x + result.width, ctx).toBeLessThanOrEqual(width + e)
        expect(result.y + result.height, ctx).toBeLessThanOrEqual(height + e)

        if (opts.aspect) {
          if (result.width) expect(result.width / result.height, ctx).toBeCloseTo(opts.aspect, 6)
        } else {
          if (ord !== 'n' && ord !== 's') {
            expect(result.width, ctx).toBeGreaterThanOrEqual(Math.min(opts.minWidth!, width) - e)
            if (opts.maxWidth && opts.maxWidth >= opts.minWidth!) {
              expect(result.width, ctx).toBeLessThanOrEqual(opts.maxWidth + e)
            }
          }
          if (ord !== 'e' && ord !== 'w') {
            expect(result.height, ctx).toBeGreaterThanOrEqual(Math.min(opts.minHeight!, height) - e)
            if (opts.maxHeight && opts.maxHeight >= opts.minHeight!) {
              expect(result.height, ctx).toBeLessThanOrEqual(opts.maxHeight + e)
            }
          }
        }
      }
    })
  })
})
