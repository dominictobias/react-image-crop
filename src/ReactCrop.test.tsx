import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { ReactCrop, ReactCropProps } from './ReactCrop'
import { PixelCrop } from './types'

// The media is 200x100 and offset in the page so client coords differ from crop coords.
const BOX = { x: 50, y: 30, width: 200, height: 100 }

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    ...BOX,
    top: BOX.y,
    left: BOX.x,
    right: BOX.x + BOX.width,
    bottom: BOX.y + BOX.height,
    toJSON: () => ({}),
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function setup(props: Partial<ReactCropProps> = {}) {
  const onChange = vi.fn()
  const onComplete = vi.fn()
  const utils = render(
    <ReactCrop crop={rect(40, 20, 60, 40)} onChange={onChange} onComplete={onComplete} {...props}>
      <div />
    </ReactCrop>
  )
  const handle = (ord: string) => utils.container.querySelector(`.ReactCrop__drag-handle.ord-${ord}`) as HTMLElement
  const lastCrop = (): PixelCrop => onChange.mock.lastCall![0]

  return { ...utils, onChange, onComplete, handle, lastCrop }
}

function rect(x: number, y: number, width: number, height: number): PixelCrop {
  return { unit: 'px', x, y, width, height }
}

// Converts crop coords to client coords.
const at = (x: number, y: number) => ({ clientX: BOX.x + x, clientY: BOX.y + y })

describe.each([0.5, 2])('ReactCrop with zoom %s', zoom => {
  beforeEach(() => {
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue({
      x: BOX.x * zoom,
      y: BOX.y * zoom,
      width: BOX.width * zoom,
      height: BOX.height * zoom,
      left: BOX.x * zoom,
      top: BOX.y * zoom,
      right: (BOX.x + BOX.width) * zoom,
      bottom: (BOX.y + BOX.height) * zoom,
      toJSON: () => ({}),
    })
  })

  const scaledAt = (x: number, y: number) => ({ clientX: (BOX.x + x) * zoom, clientY: (BOX.y + y) * zoom })

  it('draws a crop in layout pixels', () => {
    const { container, lastCrop } = setup({ zoom, crop: undefined })
    fireEvent.pointerDown(container.querySelector('.ReactCrop__child-wrapper')!, scaledAt(100, 50))
    expect(lastCrop()).toEqual(rect(100, 50, 0, 0))
  })

  it('resizes with the pointer offset in layout pixels', () => {
    const { handle, lastCrop } = setup({ zoom })
    fireEvent.pointerDown(handle('se'), scaledAt(103, 62))
    fireEvent.pointerMove(document, scaledAt(153, 82))
    expect(lastCrop()).toEqual(rect(40, 20, 110, 60))
  })

  it('moves and clamps the crop in layout pixels', () => {
    const { container, lastCrop } = setup({ zoom })
    const selection = container.querySelector('.ReactCrop__crop-selection')!
    fireEvent.pointerDown(selection, scaledAt(50, 30))
    fireEvent.pointerMove(document, scaledAt(-5000, 5000))
    expect(lastCrop()).toEqual(rect(0, 60, 60, 40))
  })
})

describe('ReactCrop pointer resizing', () => {
  it('resizes from the opposite corner', () => {
    const { handle, lastCrop } = setup()
    fireEvent.pointerDown(handle('se'), at(100, 60))
    fireEvent.pointerMove(document, at(150, 80))
    expect(lastCrop()).toEqual(rect(40, 20, 110, 60))
  })

  it('keeps the grab offset from the handle', () => {
    const { handle, lastCrop } = setup()
    fireEvent.pointerDown(handle('se'), at(103, 62))
    fireEvent.pointerMove(document, at(153, 82))
    expect(lastCrop()).toEqual(rect(40, 20, 110, 60))
  })

  it('contains the crop when the pointer jumps far outside in a single event', () => {
    const { handle, lastCrop } = setup()
    fireEvent.pointerDown(handle('se'), at(100, 60))
    fireEvent.pointerMove(document, at(5000, 5000))
    expect(lastCrop()).toEqual(rect(40, 20, 160, 80))
  })

  it('inverts when dragged past the opposite corner in a single event', () => {
    const { handle, lastCrop } = setup()
    fireEvent.pointerDown(handle('ne'), at(100, 20))
    fireEvent.pointerMove(document, at(-500, 500))
    expect(lastCrop()).toEqual(rect(0, 60, 40, 40))
  })

  it('only resizes one axis from an edge handle', () => {
    const { handle, lastCrop } = setup()
    fireEvent.pointerDown(handle('w'), at(40, 40))
    fireEvent.pointerMove(document, at(10, 90))
    expect(lastCrop()).toEqual(rect(10, 20, 90, 40))
  })

  it('does not flip past the anchor with a min size', () => {
    const { handle, lastCrop } = setup({ minWidth: 30 })
    fireEvent.pointerDown(handle('w'), at(40, 40))
    fireEvent.pointerMove(document, at(190, 40))
    expect(lastCrop()).toEqual(rect(70, 20, 30, 40))
  })

  it('keeps the aspect while containing', () => {
    const { handle, lastCrop } = setup({ aspect: 2, crop: rect(40, 20, 60, 30) })
    fireEvent.pointerDown(handle('se'), at(100, 50))
    fireEvent.pointerMove(document, at(5000, 5000))
    expect(lastCrop()).toEqual(rect(40, 20, 160, 80))
  })

  it('draws a new crop in any direction', () => {
    const { container, lastCrop } = setup({ crop: undefined })
    fireEvent.pointerDown(container.querySelector('.ReactCrop__child-wrapper')!, at(100, 50))
    expect(lastCrop()).toEqual(rect(100, 50, 0, 0))
  })

  it('calls onComplete on pointer up', () => {
    const { handle, onComplete } = setup()
    fireEvent.pointerDown(handle('se'), at(100, 60))
    fireEvent.pointerMove(document, at(150, 80))
    fireEvent.pointerUp(document, at(150, 80))
    expect(onComplete).toHaveBeenCalledOnce()
  })
})

describe('ReactCrop pointer moving', () => {
  it('moves the crop with the pointer', () => {
    const { container, lastCrop } = setup()
    const selection = container.querySelector('.ReactCrop__crop-selection')!
    fireEvent.pointerDown(selection, at(50, 30))
    fireEvent.pointerMove(document, at(60, 50))
    expect(lastCrop()).toEqual(rect(50, 40, 60, 40))
  })

  it('contains the crop when the pointer jumps far outside', () => {
    const { container, lastCrop } = setup()
    const selection = container.querySelector('.ReactCrop__crop-selection')!
    fireEvent.pointerDown(selection, at(50, 30))
    fireEvent.pointerMove(document, at(-5000, 5000))
    expect(lastCrop()).toEqual(rect(0, 60, 60, 40))
  })
})

describe('ReactCrop keyboard', () => {
  it('nudges a handle', () => {
    const { handle, lastCrop } = setup()
    fireEvent.keyDown(handle('e'), { key: 'ArrowRight' })
    expect(lastCrop()).toEqual(rect(40, 20, 61, 40))
  })

  it('nudges a corner handle on the arrow axis', () => {
    const left = setup()
    fireEvent.keyDown(left.handle('nw'), { key: 'ArrowLeft' })
    expect(left.lastCrop()).toEqual(rect(39, 20, 61, 40))

    const up = setup()
    fireEvent.keyDown(up.handle('nw'), { key: 'ArrowUp' })
    expect(up.lastCrop()).toEqual(rect(40, 19, 60, 41))
  })

  it('keeps the aspect when nudging a corner', () => {
    const left = setup({ aspect: 1.5, crop: rect(40, 20, 60, 40) })
    fireEvent.keyDown(left.handle('nw'), { key: 'ArrowLeft' })
    expect(left.lastCrop().width / left.lastCrop().height).toBeCloseTo(1.5)
    expect(left.lastCrop()).toMatchObject({ x: 39, width: 61 })

    const up = setup({ aspect: 1.5, crop: rect(40, 20, 60, 40) })
    fireEvent.keyDown(up.handle('nw'), { key: 'ArrowUp' })
    expect(up.lastCrop().width / up.lastCrop().height).toBeCloseTo(1.5)
    expect(up.lastCrop()).toMatchObject({ x: 39, width: 61 })
  })

  it('contains a nudged handle within the container', () => {
    const { handle, lastCrop } = setup({ crop: rect(150, 20, 45, 40) })
    fireEvent.keyDown(handle('e'), { key: 'ArrowRight', shiftKey: true })
    expect(lastCrop()).toEqual(rect(150, 20, 50, 40))
  })

  it('does not invert a handle nudged past the opposite edge', () => {
    const { handle, lastCrop } = setup({ crop: rect(40, 20, 5, 40) })
    fireEvent.keyDown(handle('e'), { key: 'ArrowLeft', shiftKey: true })
    expect(lastCrop()).toEqual(rect(40, 20, 0, 40))
  })

  it('moves the whole crop within the container', () => {
    const { container, lastCrop } = setup()
    const selection = container.querySelector('.ReactCrop__crop-selection')!
    fireEvent.keyDown(selection, { key: 'ArrowUp', ctrlKey: true })
    expect(lastCrop()).toEqual(rect(40, 0, 60, 40))
  })
})
