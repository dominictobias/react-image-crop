import React, { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { Ords, Crop, PixelCrop, PercentCrop, Point } from './types'
import {
  defaultCrop,
  clamp,
  cls,
  areCropsEqual,
  convertToPercentCrop,
  convertToPixelCrop,
  nudgeCropHandle,
  getCropAnchor,
  getCropHandle,
  resizeCropFromAnchor,
} from './utils'

import './ReactCrop.scss'

interface EVData {
  /** The crop point that stays fixed during a resize. */
  anchorX: number
  anchorY: number
  /** Pointer offset from the point being dragged (handle when resizing, crop origin when moving). */
  offsetX: number
  offsetY: number
  isResize: boolean
  ord?: Ords
}

interface Gesture {
  mouseDownOnCrop: boolean
  dragStarted: boolean
  evData: EVData
}

interface DocHandlers {
  onMove: (e: PointerEvent) => void
  onDone: (e: PointerEvent) => void
}

interface Rectangle {
  x: number
  y: number
  width: number
  height: number
}

const DOC_MOVE_OPTS = { capture: true, passive: false }
let instanceCount = 0

// useLayoutEffect warns when server rendering in React < 19.
const useIsomorphicLayoutEffect = typeof document === 'undefined' ? useEffect : useLayoutEffect

export interface ReactCropProps {
  /** An object of labels to override the built-in English ones */
  ariaLabels?: {
    cropArea: string
    nwDragHandle: string
    nDragHandle: string
    neDragHandle: string
    eDragHandle: string
    seDragHandle: string
    sDragHandle: string
    swDragHandle: string
    wDragHandle: string
  }
  /** Formats the live status after a crop adjustment. Return an empty string to silence it. */
  getCropStatusText?: (crop: Crop) => string
  /** The aspect ratio of the crop, e.g. `1` for a square or `16 / 9` for landscape. */
  aspect?: number
  /** Classes to pass to the `ReactCrop` element. */
  className?: string
  /** The elements that you want to perform a crop on. For example
   * an image or video. */
  children?: React.ReactNode
  /** Show the crop area as a circle. If your aspect is not 1 (a square) then the circle will be warped into an oval shape. Defaults to false. */
  circularCrop?: boolean
  /** Since v10 all crop params are required except for aspect. Omit the entire crop object if you don't want a crop. See README on how to create an aspect crop with a % crop. */
  crop?: Crop
  /** If true then the user cannot resize or draw a new crop. A class of `ReactCrop--disabled` is also added to the container for user styling. */
  disabled?: boolean
  /** If true then the user cannot create or resize a crop, but can still drag the existing crop around. A class of `ReactCrop--locked` is also added to the container for user styling. */
  locked?: boolean
  /** If true is passed then selection can't be disabled if the user clicks outside the selection area. */
  keepSelection?: boolean
  /** A minimum crop width, in pixels. */
  minWidth?: number
  /** A minimum crop height, in pixels. */
  minHeight?: number
  /** A maximum crop width, in pixels. */
  maxWidth?: number
  /** A maximum crop height, in pixels. */
  maxHeight?: number
  /** A callback which happens for every change of the crop. You should set the crop to state and pass it back into the library via the `crop` prop. */
  onChange: (crop: PixelCrop, percentageCrop: PercentCrop) => void
  /** A callback which happens after a resize, drag, or nudge. Passes the current crop state object in pixels and percent. */
  onComplete?: (crop: PixelCrop, percentageCrop: PercentCrop) => void
  /** A callback which happens when a user starts dragging or resizing. It is convenient to manipulate elements outside this component. */
  onDragStart?: (e: PointerEvent) => void
  /** A callback which happens when a user releases the cursor or touch after dragging or resizing. */
  onDragEnd?: (e: PointerEvent) => void
  /** Render a custom element in crop selection. */
  renderSelectionAddon?: (state: ReactCropState) => React.ReactNode
  /** Show rule of thirds lines in the cropped area. Defaults to false. */
  ruleOfThirds?: boolean
  /** Inline styles object to be passed to the `ReactCrop` element. */
  style?: React.CSSProperties
}

export interface ReactCropState {
  cropIsActive: boolean
  newCropIsBeingDrawn: boolean
}

const DEFAULT_ARIA_LABELS: NonNullable<ReactCropProps['ariaLabels']> = {
  cropArea: 'Use the arrow keys to move the crop selection area',
  nwDragHandle: 'Use the arrow keys to move the north west drag handle to change the crop selection area',
  nDragHandle: 'Use the up and down arrow keys to move the north drag handle to change the crop selection area',
  neDragHandle: 'Use the arrow keys to move the north east drag handle to change the crop selection area',
  eDragHandle: 'Use the up and down arrow keys to move the east drag handle to change the crop selection area',
  seDragHandle: 'Use the arrow keys to move the south east drag handle to change the crop selection area',
  sDragHandle: 'Use the up and down arrow keys to move the south drag handle to change the crop selection area',
  swDragHandle: 'Use the arrow keys to move the south west drag handle to change the crop selection area',
  wDragHandle: 'Use the up and down arrow keys to move the west drag handle to change the crop selection area',
}

function defaultCropStatusText({ width, height, x, y, unit }: Crop) {
  const value = (n: number) => {
    const rounded = Math.round(n * 100) / 100
    return unit === '%' ? `${rounded} percent` : `${rounded} pixel${rounded === 1 ? '' : 's'}`
  }
  return `Crop: ${value(width)} wide, ${value(height)} high, ${value(x)} from the left, ${value(y)} from the top.`
}

function getNudgeStep(e: React.KeyboardEvent) {
  const ctrlCmdPressed = navigator.platform.match('Mac') ? e.metaKey : e.ctrlKey
  return ctrlCmdPressed
    ? ReactCrop.nudgeStepLarge
    : e.shiftKey
    ? ReactCrop.nudgeStepMedium
    : ReactCrop.nudgeStep
}

function dragCrop(box: Rectangle, point: Point, crop: PixelCrop): PixelCrop {
  return {
    ...crop,
    x: clamp(point.x, 0, box.width - crop.width),
    y: clamp(point.y, 0, box.height - crop.height),
  }
}

function ReactCropComponent({
  ariaLabels = DEFAULT_ARIA_LABELS,
  getCropStatusText = defaultCropStatusText,
  aspect,
  children,
  circularCrop,
  className,
  crop,
  disabled,
  locked,
  keepSelection,
  minWidth,
  minHeight,
  maxWidth,
  maxHeight,
  onChange,
  onComplete,
  onDragStart,
  onDragEnd,
  renderSelectionAddon,
  ruleOfThirds,
  style,
}: ReactCropProps) {
  const [state, setState] = useState<ReactCropState>({ cropIsActive: false, newCropIsBeingDrawn: false })
  // Match the controlled value, not an adjustment the consumer may have declined.
  const [announcedCrop, setAnnouncedCrop] = useState<{ px: PixelCrop; '%': PercentCrop }>()
  const [isDragging, setIsDragging] = useState(false)
  const [instanceId] = useState(() => `rc-${instanceCount++}`)

  const componentRef = useRef<HTMLDivElement>(null)
  const mediaRef = useRef<HTMLDivElement>(null)
  const unbindDocMove = useRef<(() => void) | null>(null)
  const prevCrop = useRef(crop)
  // Kept in a ref as several pointer events can fire before a re-render.
  const gesture = useRef<Gesture>({
    mouseDownOnCrop: false,
    dragStarted: false,
    evData: { anchorX: 0, anchorY: 0, offsetX: 0, offsetY: 0, isResize: true },
  })

  // We unfortunately get the bounding box every time as x+y changes
  // due to scrolling.
  const getBox = (): Rectangle => {
    const el = mediaRef.current
    if (!el) {
      return { x: 0, y: 0, width: 0, height: 0 }
    }
    const { x, y, width, height } = el.getBoundingClientRect()
    return { x, y, width, height }
  }

  const bindDocMove = () => {
    if (unbindDocMove.current) {
      return
    }

    // Moving the pointer can change the selection many times. Announce only on release.
    setAnnouncedCrop(undefined)

    // The crop may be rendered into another document, e.g. an iframe or popup.
    const doc = (componentRef.current as HTMLDivElement).ownerDocument
    const onMove = (e: PointerEvent) => docHandlers.current?.onMove(e)
    const onDone = (e: PointerEvent) => docHandlers.current?.onDone(e)

    doc.addEventListener('pointermove', onMove, DOC_MOVE_OPTS)
    doc.addEventListener('pointerup', onDone, DOC_MOVE_OPTS)
    doc.addEventListener('pointercancel', onDone, DOC_MOVE_OPTS)

    unbindDocMove.current = () => {
      doc.removeEventListener('pointermove', onMove, DOC_MOVE_OPTS)
      doc.removeEventListener('pointerup', onDone, DOC_MOVE_OPTS)
      doc.removeEventListener('pointercancel', onDone, DOC_MOVE_OPTS)
      unbindDocMove.current = null
    }
  }

  const onCropPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = getBox()

    if (!crop) {
      return
    }

    const pixelCrop = convertToPixelCrop(crop, box.width, box.height)

    if (disabled) {
      return
    }

    if (e.cancelable) e.preventDefault() // Stop drag selection.

    // Bind to doc to follow movements outside of element.
    bindDocMove()

    // Focus for detecting keypress.
    ;(componentRef.current as HTMLDivElement).focus({ preventScroll: true })

    const ord = (e.target as HTMLElement).dataset.ord as Ords | undefined
    const anchor = ord ? getCropAnchor(pixelCrop, ord) : { x: 0, y: 0 }
    const dragPoint = ord ? getCropHandle(pixelCrop, ord) : pixelCrop

    gesture.current.evData = {
      anchorX: anchor.x,
      anchorY: anchor.y,
      offsetX: e.clientX - box.x - dragPoint.x,
      offsetY: e.clientY - box.y - dragPoint.y,
      isResize: Boolean(ord),
      ord,
    }

    gesture.current.mouseDownOnCrop = true
    setState(prev => ({ ...prev, cropIsActive: true }))
  }

  const onComponentPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = getBox()

    if (disabled || locked || (keepSelection && crop)) {
      return
    }

    if (e.cancelable) e.preventDefault() // Stop drag selection.

    // Bind to doc to follow movements outside of element.
    bindDocMove()

    // Focus for detecting keypress.
    ;(componentRef.current as HTMLDivElement).focus({ preventScroll: true })

    const cropX = e.clientX - box.x
    const cropY = e.clientY - box.y
    const nextCrop: PixelCrop = {
      unit: 'px',
      x: cropX,
      y: cropY,
      width: 0,
      height: 0,
    }

    gesture.current.evData = {
      anchorX: cropX,
      anchorY: cropY,
      offsetX: 0,
      offsetY: 0,
      isResize: true,
    }

    gesture.current.mouseDownOnCrop = true

    onChange(convertToPixelCrop(nextCrop, box.width, box.height), convertToPercentCrop(nextCrop, box.width, box.height))

    setState({ cropIsActive: true, newCropIsBeingDrawn: true })
  }

  const onDocPointerMove = (e: PointerEvent) => {
    const box = getBox()

    if (disabled || !crop || !gesture.current.mouseDownOnCrop) {
      return
    }

    // Stop drag selection.
    if (e.cancelable) e.preventDefault()

    if (!gesture.current.dragStarted) {
      gesture.current.dragStarted = true
      setIsDragging(true)
      if (onDragStart) {
        onDragStart(e)
      }
    }

    const { evData } = gesture.current
    const point = {
      x: e.clientX - box.x - evData.offsetX,
      y: e.clientY - box.y - evData.offsetY,
    }
    const currentCrop = convertToPixelCrop({ ...defaultCrop, ...crop }, box.width, box.height)
    const nextCrop = evData.isResize
      ? resizeCropFromAnchor(
          { x: evData.anchorX, y: evData.anchorY },
          point,
          evData.ord,
          currentCrop,
          box.width,
          box.height,
          { aspect, minWidth, minHeight, maxWidth, maxHeight }
        )
      : dragCrop(box, point, currentCrop)

    if (!areCropsEqual(currentCrop, nextCrop)) {
      onChange(
        convertToPixelCrop(nextCrop, box.width, box.height),
        convertToPercentCrop(nextCrop, box.width, box.height)
      )
    }
  }

  const onDocPointerDone = (e: PointerEvent) => {
    const box = getBox()

    unbindDocMove.current?.()

    if (disabled || !crop) {
      return
    }

    if (gesture.current.mouseDownOnCrop) {
      const pixelCrop = convertToPixelCrop(crop, box.width, box.height)
      const percentCrop = convertToPercentCrop(crop, box.width, box.height)
      if (e.type === 'pointerup' && gesture.current.dragStarted) {
        setAnnouncedCrop({ px: pixelCrop, '%': percentCrop })
      }
      gesture.current.mouseDownOnCrop = false
      gesture.current.dragStarted = false

      onDragEnd?.(e)
      onComplete?.(pixelCrop, percentCrop)

      setIsDragging(false)
      setState({ cropIsActive: false, newCropIsBeingDrawn: false })
    }
  }

  const onComponentKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // Ignore keys from inside the selection, e.g. an input in the selection addon.
    if (disabled || e.target !== e.currentTarget) {
      return
    }

    const keyCode = e.key
    let nudged = false

    if (!crop) {
      return
    }

    const box = getBox()
    const previous = convertToPixelCrop(crop, box.width, box.height)
    const nextCrop = { ...previous }
    const nudgeStep = getNudgeStep(e)

    if (keyCode === 'ArrowLeft') {
      nextCrop.x -= nudgeStep
      nudged = true
    } else if (keyCode === 'ArrowRight') {
      nextCrop.x += nudgeStep
      nudged = true
    } else if (keyCode === 'ArrowUp') {
      nextCrop.y -= nudgeStep
      nudged = true
    } else if (keyCode === 'ArrowDown') {
      nextCrop.y += nudgeStep
      nudged = true
    }

    if (nudged) {
      if (e.cancelable) e.preventDefault() // Stop drag selection.

      nextCrop.x = clamp(nextCrop.x, 0, box.width - nextCrop.width)
      nextCrop.y = clamp(nextCrop.y, 0, box.height - nextCrop.height)

      const percentCrop = convertToPercentCrop(nextCrop, box.width, box.height)
      if (!areCropsEqual(previous, nextCrop)) setAnnouncedCrop({ px: nextCrop, '%': percentCrop })
      onChange(nextCrop, percentCrop)
      if (onComplete) {
        onComplete(nextCrop, percentCrop)
      }
    }
  }

  const onHandlerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, ord: Ords) => {
    const box = getBox()

    if (disabled || !crop) {
      return
    }

    // Keep the event from bubbling up to the container
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.stopPropagation()
      e.preventDefault()
    } else {
      return
    }

    const offset = getNudgeStep(e)

    const pixelCrop = convertToPixelCrop(crop, box.width, box.height)
    const nextCrop = resizeCropFromAnchor(
      getCropAnchor(pixelCrop, ord),
      nudgeCropHandle(pixelCrop, e.key, offset, ord, aspect),
      ord,
      pixelCrop,
      box.width,
      box.height,
      { aspect, minWidth, minHeight, maxWidth, maxHeight, allowFlip: false }
    )

    if (!areCropsEqual(pixelCrop, nextCrop)) {
      const percentCrop = convertToPercentCrop(nextCrop, box.width, box.height)
      setAnnouncedCrop({ px: nextCrop, '%': percentCrop })
      onChange(nextCrop, percentCrop)

      if (onComplete) {
        onComplete(nextCrop, percentCrop)
      }
    }
  }

  const onDragFocus = (/*e: React.FocusEvent<HTMLDivElement, Element>*/) => {
    // Fixes #491
    componentRef.current?.scrollTo(0, 0)
  }

  // The document listeners outlive the render they were bound in, so they call the latest handlers
  // through a ref. useEffectEvent would do this but requires React 19.2. It must be a layout effect,
  // otherwise a pointerup could run before the ref is updated and complete with an outdated crop.
  const docHandlers = useRef<DocHandlers | null>(null)
  useIsomorphicLayoutEffect(() => {
    docHandlers.current = { onMove: onDocPointerMove, onDone: onDocPointerDone }
  })

  useIsomorphicLayoutEffect(() => () => unbindDocMove.current?.(), [])

  // Useful for when programatically setting a new
  // crop and wanting to show a preview.
  useIsomorphicLayoutEffect(() => {
    const cropWasAdded = !prevCrop.current && crop
    prevCrop.current = crop

    if (onComplete && cropWasAdded) {
      const { width, height } = getBox()
      if (width && height) {
        onComplete(convertToPixelCrop(crop, width, height), convertToPercentCrop(crop, width, height))
      }
    }
  })

  const componentClasses = cls(
    'ReactCrop',
    className,
    state.cropIsActive && 'ReactCrop--active',
    disabled && 'ReactCrop--disabled',
    locked && 'ReactCrop--locked',
    state.newCropIsBeingDrawn && 'ReactCrop--new-crop',
    crop && aspect && 'ReactCrop--fixed-aspect',
    crop && circularCrop && 'ReactCrop--circular-crop',
    crop && ruleOfThirds && 'ReactCrop--rule-of-thirds',
    !isDragging && crop && !crop.width && !crop.height && 'ReactCrop--invisible-crop',
    circularCrop && 'ReactCrop--no-animate'
  )

  return (
    <div ref={componentRef} className={componentClasses} style={style}>
      <span className="ReactCrop__status" role="status" aria-atomic="true">
        {crop && announcedCrop && areCropsEqual(crop, announcedCrop[crop.unit]) ? getCropStatusText(crop) : ''}
      </span>
      <div ref={mediaRef} className="ReactCrop__child-wrapper" onPointerDown={onComponentPointerDown}>
        {children}
      </div>
      {crop ? (
        <svg className="ReactCrop__crop-mask" width="100%" height="100%">
          <defs>
            <mask id={`hole-${instanceId}`}>
              <rect width="100%" height="100%" fill="white" />
              {circularCrop ? (
                <ellipse
                  cx={`${crop.x + crop.width / 2}${crop.unit}`}
                  cy={`${crop.y + crop.height / 2}${crop.unit}`}
                  rx={`${crop.width / 2}${crop.unit}`}
                  ry={`${crop.height / 2}${crop.unit}`}
                  fill="black"
                />
              ) : (
                <rect
                  x={`${crop.x}${crop.unit}`}
                  y={`${crop.y}${crop.unit}`}
                  width={`${crop.width}${crop.unit}`}
                  height={`${crop.height}${crop.unit}`}
                  fill="black"
                />
              )}
            </mask>
          </defs>
          <rect fill="black" fillOpacity={0.5} width="100%" height="100%" mask={`url(#hole-${instanceId})`} />
        </svg>
      ) : undefined}
      {crop && (
        <div
          style={{
            top: `${crop.y}${crop.unit}`,
            left: `${crop.x}${crop.unit}`,
            width: `${crop.width}${crop.unit}`,
            height: `${crop.height}${crop.unit}`,
          }}
          className="ReactCrop__crop-selection"
          onPointerDown={onCropPointerDown}
          aria-label={ariaLabels.cropArea}
          tabIndex={0}
          onKeyDown={onComponentKeyDown}
          role="group"
        >
          {!disabled && !locked && (
            <div className="ReactCrop__drag-elements" onFocus={onDragFocus}>
              <div className="ReactCrop__drag-bar ord-n" data-ord="n" />
              <div className="ReactCrop__drag-bar ord-e" data-ord="e" />
              <div className="ReactCrop__drag-bar ord-s" data-ord="s" />
              <div className="ReactCrop__drag-bar ord-w" data-ord="w" />

              <div
                className="ReactCrop__drag-handle ord-nw"
                data-ord="nw"
                tabIndex={0}
                aria-label={ariaLabels.nwDragHandle}
                onKeyDown={e => onHandlerKeyDown(e, 'nw')}
                role="button"
              />
              <div
                className="ReactCrop__drag-handle ord-n"
                data-ord="n"
                tabIndex={0}
                aria-label={ariaLabels.nDragHandle}
                onKeyDown={e => onHandlerKeyDown(e, 'n')}
                role="button"
              />
              <div
                className="ReactCrop__drag-handle ord-ne"
                data-ord="ne"
                tabIndex={0}
                aria-label={ariaLabels.neDragHandle}
                onKeyDown={e => onHandlerKeyDown(e, 'ne')}
                role="button"
              />
              <div
                className="ReactCrop__drag-handle ord-e"
                data-ord="e"
                tabIndex={0}
                aria-label={ariaLabels.eDragHandle}
                onKeyDown={e => onHandlerKeyDown(e, 'e')}
                role="button"
              />
              <div
                className="ReactCrop__drag-handle ord-se"
                data-ord="se"
                tabIndex={0}
                aria-label={ariaLabels.seDragHandle}
                onKeyDown={e => onHandlerKeyDown(e, 'se')}
                role="button"
              />
              <div
                className="ReactCrop__drag-handle ord-s"
                data-ord="s"
                tabIndex={0}
                aria-label={ariaLabels.sDragHandle}
                onKeyDown={e => onHandlerKeyDown(e, 's')}
                role="button"
              />
              <div
                className="ReactCrop__drag-handle ord-sw"
                data-ord="sw"
                tabIndex={0}
                aria-label={ariaLabels.swDragHandle}
                onKeyDown={e => onHandlerKeyDown(e, 'sw')}
                role="button"
              />
              <div
                className="ReactCrop__drag-handle ord-w"
                data-ord="w"
                tabIndex={0}
                aria-label={ariaLabels.wDragHandle}
                onKeyDown={e => onHandlerKeyDown(e, 'w')}
                role="button"
              />
            </div>
          )}
          {renderSelectionAddon && (
            <div className="ReactCrop__selection-addon" onPointerDown={e => e.stopPropagation()}>
              {renderSelectionAddon(state)}
            </div>
          )}
          {ruleOfThirds && (
            <>
              <div className="ReactCrop__rule-of-thirds-hz" />
              <div className="ReactCrop__rule-of-thirds-vt" />
            </>
          )}
        </div>
      )}
    </div>
  )
}

ReactCropComponent.displayName = 'ReactCrop'

export const ReactCrop = Object.assign(memo(ReactCropComponent), {
  nudgeStep: 1,
  nudgeStepMedium: 10,
  nudgeStepLarge: 100,
})
