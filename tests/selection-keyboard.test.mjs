import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ReactCrop } from '../dist/index.js'

function setup() {
  const crop = { unit: 'px', x: 50, y: 50, width: 200, height: 120 }
  const changes = []
  const completions = []
  const component = new ReactCrop({
    crop,
    onChange: (...args) => changes.push(args),
    onComplete: (...args) => completions.push(args),
  })
  component.getBox = () => ({ x: 0, y: 0, width: 400, height: 300 })

  let prevented = false
  const selection = {}
  const event = {
    key: 'ArrowLeft',
    currentTarget: selection,
    target: selection,
    cancelable: true,
    preventDefault: () => {
      prevented = true
    },
  }

  return { component, crop, changes, completions, event, wasPrevented: () => prevented }
}

test('leaves arrow keys from selection descendants alone', () => {
  const { component, changes, completions, event, wasPrevented } = setup()
  component.onComponentKeyDown({ ...event, target: {} })

  assert.equal(wasPrevented(), false)
  assert.deepEqual(changes, [])
  assert.deepEqual(completions, [])
})

test('still nudges the crop when the selection has focus', () => {
  const { component, crop, changes, completions, event, wasPrevented } = setup()
  component.onComponentKeyDown(event)

  assert.equal(wasPrevented(), true)
  assert.equal(changes.length, 1)
  assert.deepEqual(changes[0][0], { ...crop, x: 49 })
  assert.deepEqual(completions, changes)
})
