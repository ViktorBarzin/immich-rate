import { CLOSED_SLIDER, keyAction } from '@/lib/keys'
import type { KeySlider } from '@/lib/keys'

const press = (key: string, slider: KeySlider = CLOSED_SLIDER, mods: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey', boolean>> = {}) =>
  keyAction({ key, ctrlKey: false, metaKey: false, altKey: false, ...mods }, slider)

const open = (value: KeySlider['value']): KeySlider => ({ open: true, value })

describe('keyAction', () => {
  it('rates directly with 1-5 and rejects with R or Backspace', () => {
    expect(press('3')).toEqual({ kind: 'rate', rating: 3 })
    expect(press('r')).toEqual({ kind: 'rate', rating: -1 })
    expect(press('R')).toEqual({ kind: 'rate', rating: -1 })
    expect(press('Backspace')).toEqual({ kind: 'rate', rating: -1 })
  })

  it('skips with ArrowDown, opens the burst with B, undoes with U or Ctrl+Z', () => {
    expect(press('ArrowDown')).toEqual({ kind: 'skip' })
    expect(press('b')).toEqual({ kind: 'burst' })
    expect(press('u')).toEqual({ kind: 'undo' })
    expect(press('z', CLOSED_SLIDER, { ctrlKey: true })).toEqual({ kind: 'undo' })
    expect(press('z', CLOSED_SLIDER, { metaKey: true })).toEqual({ kind: 'undo' })
  })

  it('ignores other shortcuts with modifiers, so the browser keeps them', () => {
    expect(press('3', CLOSED_SLIDER, { metaKey: true })).toEqual({ kind: 'none' })
    expect(press('ArrowRight', CLOSED_SLIDER, { altKey: true })).toEqual({ kind: 'none' })
  })

  it('moves the slider one star per right arrow, up to 5', () => {
    expect(press('ArrowRight')).toEqual({ kind: 'slide', slider: open(1) })
    expect(press('ArrowRight', open(1))).toEqual({ kind: 'slide', slider: open(2) })
    expect(press('ArrowRight', open(null))).toEqual({ kind: 'slide', slider: open(1) })
    expect(press('ArrowRight', open(5))).toEqual({ kind: 'slide', slider: open(5) })
  })

  it('rejects at once with the left arrow when no stars are showing', () => {
    expect(press('ArrowLeft')).toEqual({ kind: 'rate', rating: -1 })
    expect(press('ArrowLeft', open(null))).toEqual({ kind: 'rate', rating: -1 })
  })

  it('takes one star back with the left arrow while stars are showing', () => {
    expect(press('ArrowLeft', open(3))).toEqual({ kind: 'slide', slider: open(2) })
    expect(press('ArrowLeft', open(1))).toEqual({ kind: 'slide', slider: open(null) })
  })

  it('saves the slider value with Enter or Space', () => {
    expect(press('Enter', open(4))).toEqual({ kind: 'rate', rating: 4 })
    expect(press(' ', open(-1))).toEqual({ kind: 'rate', rating: -1 })
  })

  it('closes the slider without saving on Escape, or on Enter in the centre', () => {
    expect(press('Escape', open(3))).toEqual({ kind: 'cancel' })
    expect(press('Enter', open(null))).toEqual({ kind: 'cancel' })
  })

  it('leaves Enter, Space and Escape to the page while the slider is closed', () => {
    expect(press('Enter')).toEqual({ kind: 'none' })
    expect(press(' ')).toEqual({ kind: 'none' })
    expect(press('Escape')).toEqual({ kind: 'none' })
  })
})
