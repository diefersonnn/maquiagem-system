import { describe, expect, it } from 'vitest'
import { installGuide } from './install'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
const INSTAGRAM = `${IPHONE} Instagram 360.0.0.0`
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

describe('installGuide', () => {
  it('instalado vale para qualquer aparelho', () => {
    expect(installGuide(IPHONE, true, false)).toBe('installed')
    expect(installGuide(ANDROID, true, true)).toBe('installed')
  })
  it('com a oferta do navegador, um botão', () => {
    expect(installGuide(ANDROID, false, true)).toBe('prompt')
    expect(installGuide(WINDOWS, false, true)).toBe('prompt')
  })
  it('iPhone: passo a passo do Safari', () => {
    expect(installGuide(IPHONE, false, false)).toBe('ios')
  })
  it('dentro do Instagram não instala: pede para abrir no navegador', () => {
    expect(installGuide(INSTAGRAM, false, false)).toBe('inapp')
    expect(installGuide(`${ANDROID} [FB_IAB/FB4A;FBAV/400.0]`, false, true)).toBe('inapp')
  })
  it('Android e computador sem a oferta: pelo menu', () => {
    expect(installGuide(ANDROID, false, false)).toBe('android')
    expect(installGuide(WINDOWS, false, false)).toBe('desktop')
  })
})
