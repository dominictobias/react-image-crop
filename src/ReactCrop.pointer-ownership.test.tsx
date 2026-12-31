import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { ReactCrop } from './ReactCrop'
import { PixelCrop } from './types'

const initialCrop: PixelCrop = { unit: 'px', x: 40, y: 20, width: 60, height: 40 }
const box = {
  x: 50,
  y: 30,
  width: 200,
  height: 100,
  top: 30,
  left: 50,
  right: 250,
  bottom: 130,
  toJSON: () => ({}),
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(box)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const at = (pointerId: number, x: number, y: number) => ({
  pointerId,
  pointerType: 'touch',
  isPrimary: pointerId === 1,
  clientX: x + box.x,
  clientY: y + box.y,
})

describe('ReactCrop pointer ownership', () => {
  it.each(['pointerUp', 'pointerCancel'] as const)('ignores another finger\'s moves and %s during resize', end => {
    const onChange = vi.fn()
    const onDragStart = vi.fn()
    const onDragEnd = vi.fn()
    const onComplete = vi.fn()
    const { container } = render(
      <ReactCrop crop={initialCrop} onChange={onChange} onComplete={onComplete}
        onDragStart={onDragStart} onDragEnd={onDragEnd}>
        <div />
      </ReactCrop>
    )
    const root = container.querySelector('.ReactCrop')!
    const handle = container.querySelector('.ReactCrop__drag-handle.ord-se')!

    fireEvent.pointerDown(handle, at(1, 100, 60))
    fireEvent.pointerMove(document, at(2, 150, 80))
    expect(onDragStart).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()

    fireEvent.pointerMove(document, at(1, 110, 70))
    expect(onDragStart).toHaveBeenCalledOnce()
    expect(onChange.mock.lastCall![0]).toEqual({ ...initialCrop, width: 70, height: 50 })
    onChange.mockClear()

    fireEvent.pointerDown(container.querySelector('.ReactCrop__child-wrapper')!, at(2, 130, 50))
    fireEvent.pointerDown(handle, at(2, 130, 50))
    fireEvent.pointerMove(document, at(2, 160, 90))
    fireEvent[end](document, at(2, 160, 90))
    expect(onChange).not.toHaveBeenCalled()
    expect(onDragEnd).not.toHaveBeenCalled()
    expect(onComplete).not.toHaveBeenCalled()
    expect(root.classList).toContain('ReactCrop--active')

    fireEvent.pointerMove(document, at(1, 150, 80))
    expect(onChange.mock.lastCall![0]).toEqual({ ...initialCrop, width: 110, height: 60 })
    fireEvent[end](document, at(1, 150, 80))
    expect(onDragEnd).toHaveBeenCalledOnce()
    expect(onComplete).toHaveBeenCalledOnce()
    expect(root.classList).not.toContain('ReactCrop--active')

    // A new contact may be used after the owning pointer is released.
    fireEvent.pointerDown(handle, at(2, 100, 60))
    fireEvent.pointerMove(document, at(2, 120, 70))
    fireEvent.pointerUp(document, at(2, 120, 70))
    expect(onDragStart).toHaveBeenCalledTimes(2)
    expect(onDragEnd).toHaveBeenCalledTimes(2)
  })

  it('ignores another pointer while drawing a new crop', () => {
    const onChange = vi.fn()
    const onDragEnd = vi.fn()
    const { container } = render(<ReactCrop crop={initialCrop} onChange={onChange} onDragEnd={onDragEnd}><div /></ReactCrop>)
    const wrapper = container.querySelector('.ReactCrop__child-wrapper')!
    fireEvent.pointerDown(wrapper, at(1, 100, 50))
    expect(onChange).toHaveBeenCalledOnce()
    onChange.mockClear()
    fireEvent.pointerDown(wrapper, at(2, 10, 10))
    fireEvent.pointerMove(document, at(2, 150, 80))
    fireEvent.pointerUp(document, at(2, 150, 80))
    expect(onChange).not.toHaveBeenCalled()
    expect(onDragEnd).not.toHaveBeenCalled()
    fireEvent.pointerMove(document, at(1, 120, 70))
    expect(onChange.mock.lastCall![0]).toEqual({ unit: 'px', x: 100, y: 50, width: 20, height: 20 })
    fireEvent.pointerUp(document, at(1, 120, 70))
    expect(onDragEnd).toHaveBeenCalledOnce()
  })
})
