import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Calculator } from './Calculator'

afterEach(() => vi.useRealTimers())

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const result = () => screen.getByLabelText('Result').textContent
const sum = () => screen.getByLabelText('Sum').textContent

describe('Calculator', () => {
  it('shows the sum as typed, and the answer only after =', () => {
    render(<Calculator onClose={vi.fn()} />)
    for (const k of ['4', '5', 'Plus', '5', '2']) click(k)
    expect(result()).toBe('45 + 52')
    expect(sum()).toBe('')
    click('Equals')
    expect(sum()).toBe('45 + 52')
    expect(result()).toBe('97')
    click('8') // starts again
    expect(sum()).toBe('')
    expect(result()).toBe('8')
  })

  it('shrinks the text of a long sum, so it fits', () => {
    render(<Calculator onClose={vi.fn()} />)
    for (const k of ['4', '5', 'Plus', '5', '2']) click(k)
    expect(screen.getByLabelText('Result')).toHaveClass('text-5xl')
    for (const k of ['Plus', '1', '2', '0']) click(k)
    expect(result()).toBe('45 + 52 + 120')
    expect(screen.getByLabelText('Result')).toHaveClass('text-3xl')
  })

  it('adds up with the on-screen keys, and closes', () => {
    const onClose = vi.fn()
    render(<Calculator onClose={onClose} />)
    expect(result()).toBe('0')
    for (const k of ['3', '5', 'Plus', '1', '2', 'Point', '5']) click(k)
    click('Equals')
    expect(sum()).toBe('35 + 12.5')
    expect(result()).toBe('47.50')
    expect(screen.queryByRole('button', { name: /^Use/ })).toBeNull() // nowhere to put it
    click('Close calculator')
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('takes a physical keyboard, without the screen behind also typing it', () => {
    const onClose = vi.fn()
    render(<Calculator onClose={onClose} />)
    const dialog = screen.getByRole('dialog', { name: 'Calculator' })
    expect(dialog).toHaveFocus()
    // fireEvent returns false when the key was handled (default prevented).
    const key = (k: string, mod = {}) => fireEvent.keyDown(dialog, { key: k, ...mod })
    for (const k of ['9', '-', '4', 'x', 'Enter']) expect(key(k)).toBe(false)
    expect(result()).toBe('5')
    for (const k of ['Tab', ' ']) expect(key(k)).toBe(true)
    for (const mod of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }])
      expect(key('1', mod)).toBe(true)
    expect(result()).toBe('5')
    key('Escape')
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('says Error when there is no result, and will not use it', () => {
    render(
      <Calculator target={{ label: 'price', maxCents: 99999, onUse: vi.fn() }} onClose={vi.fn()} />,
    )
    for (const k of ['5', 'Divide', '0', 'Equals']) click(k)
    expect(result()).toBe('Error')
    expect(screen.getByRole('button', { name: 'Use as the price' })).toBeDisabled()
  })

  it('gives the result to the screen, if it is not too much', () => {
    const onUse = vi.fn()
    const onClose = vi.fn()
    render(<Calculator target={{ label: 'price', maxCents: 5000, onUse }} onClose={onClose} />)
    for (const k of ['5', '1']) click(k)
    expect(screen.getByRole('button', { name: 'Use $51.00 as the price' })).toBeDisabled()
    for (const k of ['Minus', '5', 'Point', '5']) click(k)
    // Not before "=": there is no answer yet.
    expect(screen.getByRole('button', { name: 'Use as the price' })).toBeDisabled()
    click('Equals')
    click('Use $45.50 as the price')
    expect(onUse).toHaveBeenCalledWith(4550)
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('closes after two minutes untouched', () => {
    vi.useFakeTimers()
    const onClose = vi.fn()
    render(<Calculator onClose={onClose} />)
    act(() => vi.advanceTimersByTime(100_000))
    click('5')
    act(() => vi.advanceTimersByTime(100_000))
    expect(onClose).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(20_000))
    expect(onClose).toHaveBeenCalledOnce()
  })
})
