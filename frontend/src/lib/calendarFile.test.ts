import { describe, expect, it } from 'vitest'
import { isApple, isInstalledApp, shareableCalendar } from './calendarFile'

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

describe('isInstalledApp', () => {
  const win = (standalone: boolean | undefined, media: boolean) =>
    ({ navigator: { standalone } as Navigator & { standalone?: boolean }, matchMedia: () => ({ matches: media }) as unknown as MediaQueryList })
  it('pelo ícone da tela inicial', () => {
    expect(isInstalledApp(win(true, false))).toBe(true)
    expect(isInstalledApp(win(undefined, true))).toBe(true)
  })
  it('no navegador', () => {
    expect(isInstalledApp(win(false, false))).toBe(false)
  })
})

describe('shareableCalendar', () => {
  const ics = 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n'
  it('devolve o arquivo .ics quando o aparelho aceita compartilhar', () => {
    const file = shareableCalendar('a.ics', ics, { canShare: () => true })
    expect(file?.name).toBe('a.ics')
    expect(file?.type).toBe('text/calendar')
  })
  it('null quando não aceita, não tem o recurso ou dá erro', () => {
    expect(shareableCalendar('a.ics', ics, { canShare: () => false })).toBeNull()
    expect(shareableCalendar('a.ics', ics, {} as Pick<Navigator, 'canShare'>)).toBeNull()
    expect(shareableCalendar('a.ics', ics, { canShare: () => { throw new Error('x') } })).toBeNull()
  })
})
