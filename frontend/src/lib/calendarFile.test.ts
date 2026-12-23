import { describe, expect, it } from 'vitest'
import { isApple } from './calendarFile'

describe('isApple', () => {
  it('iPhone e iPad, também o iPad que se apresenta como Mac', () => {
    expect(isApple({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', maxTouchPoints: 5 })).toBe(true)
    expect(isApple({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', maxTouchPoints: 5 })).toBe(true)
  })
  it('Android e Mac de mesa baixam o arquivo', () => {
    expect(isApple({ userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36', maxTouchPoints: 5 })).toBe(false)
    expect(isApple({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', maxTouchPoints: 0 })).toBe(false)
  })
})
