import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { ReactCrop, ReactCropProps } from './ReactCrop'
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

describe('ReactCrop interrupted drag', () => {
  it.each(['disabled', 'removed'] as const)('cleans up when the crop is %s before pointer release', interruption => {
    const onChange = vi.fn()
    const onComplete = vi.fn()
    const onDragStart = vi.fn()
    const onDragEnd = vi.fn()
    const renderCrop = (props: Partial<ReactCropProps> = {}) => (
      <ReactCrop crop={initialCrop} onChange={onChange} onComplete={onComplete}
        onDragStart={onDragStart} onDragEnd={onDragEnd} {...props}>
        <div />
      </ReactCrop>
    )
    const { container, rerender } = render(renderCrop())
    const root = container.querySelector('.ReactCrop')!
    const handle = () => container.querySelector('.ReactCrop__drag-handle.ord-se')!

    fireEvent.pointerDown(handle(), { clientX: 150, clientY: 90 })
    fireEvent.pointerMove(document, { clientX: 170, clientY: 100 })
    expect(onDragStart).toHaveBeenCalledOnce()
    expect(root.classList).toContain('ReactCrop--active')

    rerender(renderCrop(interruption === 'disabled' ? { disabled: true } : { crop: undefined }))
    fireEvent.pointerUp(document, { clientX: 170, clientY: 100 })

    expect(root.classList).not.toContain('ReactCrop--active')
    expect(onDragEnd).toHaveBeenCalledOnce()
    expect(onComplete).not.toHaveBeenCalled()

    rerender(renderCrop())
    onComplete.mockClear() // Re-adding a programmatic crop may notify onComplete.
    fireEvent.pointerDown(handle(), { clientX: 150, clientY: 90 })
    fireEvent.pointerMove(document, { clientX: 170, clientY: 100 })
    fireEvent.pointerUp(document, { clientX: 170, clientY: 100 })

    expect(onDragStart).toHaveBeenCalledTimes(2)
    expect(onDragEnd).toHaveBeenCalledTimes(2)
    expect(onComplete).toHaveBeenCalledOnce()
    expect(root.classList).not.toContain('ReactCrop--active')
  })

  it('clears the new-crop state when the crop is removed before pointercancel', () => {
    const onChange = vi.fn()
    const { container, rerender } = render(<ReactCrop crop={initialCrop} onChange={onChange}><div /></ReactCrop>)
    const root = container.querySelector('.ReactCrop')!
    fireEvent.pointerDown(container.querySelector('.ReactCrop__child-wrapper')!, { clientX: 150, clientY: 80 })
    expect(root.classList).toContain('ReactCrop--new-crop')

    rerender(<ReactCrop onChange={onChange}><div /></ReactCrop>)
    fireEvent.pointerCancel(document)

    expect(root.classList).not.toContain('ReactCrop--active')
    expect(root.classList).not.toContain('ReactCrop--new-crop')
  })
})
