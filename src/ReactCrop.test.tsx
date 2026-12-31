import React, { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { ReactCrop, ReactCropProps } from './ReactCrop'
import { PixelCrop } from './types'

// The media is 200x100 and offset in the page so client coords differ from crop coords.
const BOX = { x: 50, y: 30, width: 200, height: 100 }
const DOM_RECT: DOMRect = {
  ...BOX,
  top: BOX.y,
  left: BOX.x,
  right: BOX.x + BOX.width,
  bottom: BOX.y + BOX.height,
  toJSON: () => ({}),
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(DOM_RECT)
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

  it('leaves arrow keys in a selection addon alone', () => {
    const { getByRole, onChange, onComplete } = setup({ renderSelectionAddon: () => <input type="text" /> })
    // fireEvent returns false if the default action was prevented.
    expect(fireEvent.keyDown(getByRole('textbox'), { key: 'ArrowLeft' })).toBe(true)
    expect(onChange).not.toHaveBeenCalled()
    expect(onComplete).not.toHaveBeenCalled()
  })
})

describe('ReactCrop re-rendering', () => {
  function Controlled({ onChange, ...props }: Partial<ReactCropProps>) {
    const [crop, setCrop] = useState<PixelCrop>(rect(40, 20, 60, 40))
    return (
      <ReactCrop
        {...props}
        crop={crop}
        onChange={(c, p) => {
          setCrop(c)
          onChange?.(c, p)
        }}
      >
        <div />
      </ReactCrop>
    )
  }

  it('exposes the accepted crop position and size without moving keyboard focus', () => {
    const { getByRole, container } = render(<Controlled />)
    const status = getByRole('status')
    const selection = getByRole('group')
    expect(status.textContent).toBe('')

    selection.focus()
    fireEvent.keyDown(selection, { key: 'ArrowRight' })
    expect(status.textContent).toBe(
      'Crop: 60 pixels wide, 40 pixels high, 41 pixels from the left, 20 pixels from the top.'
    )
    expect(document.activeElement).toBe(selection)

    // Focusing a handle scrolls the wrapper back into view; jsdom has no scrollTo.
    container.querySelector<HTMLElement>('.ReactCrop')!.scrollTo = vi.fn()
    const handle = container.querySelector<HTMLElement>('.ReactCrop__drag-handle.ord-e')!
    handle.focus()
    fireEvent.keyDown(handle, { key: 'ArrowRight', shiftKey: true })
    expect(status.textContent).toBe(
      'Crop: 70 pixels wide, 40 pixels high, 41 pixels from the left, 20 pixels from the top.'
    )
    expect(document.activeElement).toBe(handle)
  })

  it('does not announce a controlled change the consumer rejected', () => {
    const { getByRole, onChange } = setup()
    fireEvent.keyDown(getByRole('group'), { key: 'ArrowRight' })
    expect(onChange).toHaveBeenCalledOnce()
    expect(getByRole('status').textContent).toBe('')
  })

  it('uses the controlled percentage crop for a percentage-based consumer', () => {
    function PercentConsumer() {
      const [crop, setCrop] = useState<ReactCropProps['crop']>({ unit: '%', x: 20, y: 20, width: 30, height: 40 })
      return <ReactCrop crop={crop} onChange={(_, percentCrop) => setCrop(percentCrop)} />
    }
    const { getByRole } = render(<PercentConsumer />)
    fireEvent.keyDown(getByRole('group'), { key: 'ArrowRight' })
    expect(getByRole('status').textContent).toBe(
      'Crop: 30 percent wide, 40 percent high, 20.5 percent from the left, 20 percent from the top.'
    )
  })

  it('waits until a pointer gesture finishes and does not announce a cancelled gesture', () => {
    const { getByRole, container } = render(<Controlled />)
    const status = getByRole('status')
    const handle = container.querySelector('.ReactCrop__drag-handle.ord-se')!
    fireEvent.pointerDown(handle, at(100, 60))
    fireEvent.pointerMove(document, at(120, 70))
    fireEvent.pointerMove(document, at(145, 80))
    expect(status.textContent).toBe('')
    fireEvent.pointerUp(document, at(145, 80))
    expect(status.textContent).toBe(
      'Crop: 105 pixels wide, 60 pixels high, 40 pixels from the left, 20 pixels from the top.'
    )

    fireEvent.pointerDown(handle, at(145, 80))
    fireEvent.pointerMove(document, at(160, 85))
    fireEvent.pointerCancel(document, at(160, 85))
    expect(status.textContent).toBe('')
  })

  it('accepts a localized status formatter and stays silent for addon keys', () => {
    const { getByRole } = render(
      <Controlled getCropStatusText={crop => `Largeur : ${crop.width}`} renderSelectionAddon={() => <input />} />
    )
    fireEvent.keyDown(getByRole('textbox'), { key: 'ArrowRight' })
    expect(getByRole('status').textContent).toBe('')
    fireEvent.keyDown(getByRole('group'), { key: 'ArrowRight' })
    expect(getByRole('status').textContent).toBe('Largeur : 60')
  })

  it('uses the latest crop and callbacks during a drag', () => {
    const staleComplete = vi.fn()
    const onComplete = vi.fn()
    const onDragStart = vi.fn()
    const onDragEnd = vi.fn()
    const { container, rerender } = render(<Controlled onComplete={staleComplete} onDragStart={onDragStart} />)

    fireEvent.pointerDown(container.querySelector('.ord-se.ReactCrop__drag-handle')!, at(100, 60))
    fireEvent.pointerMove(document, at(120, 70))
    rerender(<Controlled onComplete={onComplete} onDragStart={onDragStart} onDragEnd={onDragEnd} />)
    fireEvent.pointerMove(document, at(150, 80))
    fireEvent.pointerUp(document, at(150, 80))

    expect(staleComplete).not.toHaveBeenCalled()
    expect(onComplete).toHaveBeenCalledOnce()
    expect(onComplete.mock.lastCall![0]).toEqual(rect(40, 20, 110, 60))
    expect(onDragStart).toHaveBeenCalledOnce()
    expect(onDragEnd).toHaveBeenCalledOnce()
  })

  it('stops listening to the document after pointer up and unmount', () => {
    const onChange = vi.fn()
    const { container, unmount } = render(<Controlled onChange={onChange} />)
    const handle = container.querySelector('.ord-se.ReactCrop__drag-handle')!

    fireEvent.pointerDown(handle, at(100, 60))
    fireEvent.pointerUp(document, at(100, 60))
    fireEvent.pointerMove(document, at(150, 80))
    expect(onChange).not.toHaveBeenCalled()

    fireEvent.pointerDown(handle, at(100, 60))
    unmount()
    fireEvent.pointerMove(document, at(150, 80))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('toggles the active state around a drag', () => {
    const renderSelectionAddon = vi.fn(() => null)
    const { container } = render(<Controlled renderSelectionAddon={renderSelectionAddon} />)
    const root = container.querySelector('.ReactCrop')!

    fireEvent.pointerDown(container.querySelector('.ReactCrop__child-wrapper')!, at(100, 50))
    expect(root.classList).toContain('ReactCrop--new-crop')
    expect(root.classList).toContain('ReactCrop--invisible-crop')
    expect(renderSelectionAddon).toHaveBeenLastCalledWith({ cropIsActive: true, newCropIsBeingDrawn: true })

    fireEvent.pointerMove(document, at(120, 70))
    expect(root.classList).not.toContain('ReactCrop--invisible-crop')

    fireEvent.pointerUp(document, at(120, 70))
    expect(root.classList).not.toContain('ReactCrop--active')
    expect(renderSelectionAddon).toHaveBeenLastCalledWith({ cropIsActive: false, newCropIsBeingDrawn: false })
  })

  it('calls onComplete when a crop is set programmatically but not on mount', () => {
    const onComplete = vi.fn()
    const onChange = vi.fn()
    const props = { onChange, onComplete }
    const { rerender } = render(<ReactCrop {...props} crop={rect(0, 0, 10, 10)} />)
    rerender(<ReactCrop {...props} />)
    expect(onComplete).not.toHaveBeenCalled()

    rerender(<ReactCrop {...props} crop={rect(40, 20, 60, 40)} />)
    rerender(<ReactCrop {...props} crop={rect(40, 20, 70, 40)} />)
    expect(onComplete).toHaveBeenCalledOnce()
    expect(onComplete.mock.lastCall![0]).toEqual(rect(40, 20, 60, 40))
  })
})

describe('ReactCrop document', () => {
  function drag(element: React.ReactElement, target: Document, options?: Parameters<typeof render>[1]) {
    const { container } = render(element, options)
    fireEvent.pointerDown(container.querySelector('.ord-se.ReactCrop__drag-handle')!, at(100, 60))
    fireEvent.pointerMove(target, at(120, 70))
  }

  it('listens on the document it is rendered into', () => {
    const iframe = document.body.appendChild(document.createElement('iframe'))
    const doc = iframe.contentDocument!
    // The iframe has its own HTMLElement, so mock its box too.
    const { HTMLElement: FrameHTMLElement } = doc.defaultView as unknown as typeof globalThis
    vi.spyOn(FrameHTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(DOM_RECT)
    const onChange = vi.fn()

    drag(<ReactCrop crop={rect(40, 20, 60, 40)} onChange={onChange} />, doc, {
      container: doc.body.appendChild(doc.createElement('div')),
      baseElement: doc.body,
    })

    expect(onChange.mock.lastCall![0]).toEqual(rect(40, 20, 80, 50))
    cleanup()
    iframe.remove()
  })
})
