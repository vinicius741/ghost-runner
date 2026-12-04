import { describe, it, expect, vi } from 'vitest'

describe('Example test suite', () => {
  it('placeholder test - replace with your actual tests', () => {
    expect(true).toBe(true)
  })

  it('demonstrates async testing', async () => {
    const promise = Promise.resolve('result')
    await expect(promise).resolves.toBe('result')
  })

  it('demonstrates mocking', () => {
    const mockFn = vi.fn()
    mockFn('hello')
    expect(mockFn).toHaveBeenCalledWith('hello')
    expect(mockFn).toHaveBeenCalledTimes(1)
  })
})
