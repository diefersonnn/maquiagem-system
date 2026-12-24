import { describe, expect, it } from 'vitest'
import { cleanPage, cleanPhoto, PAGE_LIMITS, PHOTO_MAX_BYTES, RESERVED_SLUGS, slugProblem, toSlug, type PublicPage } from './publicPage'

const page: PublicPage = {
  slug: 'ana-exemplo', name: 'Ana Exemplo', city: 'São Paulo', about: 'Maquiagem para festas.', phone: '00900000000', instagram: 'ana.exemplo',
  services: [{ id: 's1', name: 'Maquiagem social', price: 150 }, { id: 's2', name: 'Noiva', price: null }], showTimes: false, hideFromSearch: false, booking: false,
}

describe('endereço da página', () => {
  it('aceita letras sem acento, números e hífen', () => {
    for (const slug of ['ana', 'ana-clara', 'studio10', 'a1b']) expect(slugProblem(slug)).toBeNull()
    for (const slug of ['', 'an', 'a'.repeat(31), 'Ana', 'ana clara', 'ana.clara', 'ána', '-ana', 'ana-', 'ana--clara', 'xn--ana', 'ana/..', 'ana\n']) {
      expect(slugProblem(slug), slug).not.toBeNull()
    }
  })

  it('não deixa usar os endereços do sistema', () => {
    for (const slug of ['app', 'www', 'api', 'pagina', 'suporte', 'fontes', 'cobranca']) expect(slugProblem(slug), slug).toMatch(/reservado/)
    expect(RESERVED_SLUGS.every(slug => toSlug(slug) === slug)).toBe(true)
  })

  it('sugere um endereço a partir do nome', () => {
    expect(toSlug('Ateliê da Ana')).toBe('atelie-da-ana')
    expect(toSlug('  Studio Ção & Cia. ')).toBe('studio-cao-cia')
    expect(slugProblem(toSlug(`${'a'.repeat(29)} b`))).toBeNull()
    expect(toSlug('💄')).toBe('')
  })
})

describe('conteúdo da página', () => {
  it('guarda só os campos conhecidos, limpos', () => {
    expect(cleanPage(page)).toEqual(page)
    expect(cleanPage({ ...page, name: '  Ana \n Exemplo ', phone: '(00) 90000-0000', instagram: '@Ana.Exemplo', clientes: ['x'], services: [{ ...page.services[0], segredo: 1 }] }))
      .toEqual({ ...page, services: [page.services[0]] })
    // Páginas publicadas antes da opção continuam aparecendo no Google
    const { hideFromSearch: _hide, ...old } = page
    expect(cleanPage(old).hideFromSearch).toBe(false)
    expect(cleanPage({ ...page, hideFromSearch: 'sim' }).hideFromSearch).toBe(false)
  })

  it('preço zero, negativo ou inválido não aparece', () => {
    for (const price of [0, -1, NaN, Infinity, '150', undefined]) {
      expect(cleanPage({ ...page, services: [{ id: 's', name: 'Teste', price }] }).services[0].price).toBeNull()
    }
  })

  it('explica o que falta', () => {
    const error = (change: object) => () => cleanPage({ ...page, ...change })
    expect(error({ slug: 'app' })).toThrow(/reservado/)
    expect(error({ name: ' ' })).toThrow(/nome/)
    expect(error({ phone: '123' })).toThrow(/WhatsApp/)
    expect(error({ instagram: 'ana exemplo' })).toThrow(/Instagram/)
    expect(error({ phone: '', instagram: '' })).toThrow(/WhatsApp ou o Instagram/)
    expect(error({ about: 'a'.repeat(PAGE_LIMITS.about + 1) })).toThrow(/300/)
    expect(error({ services: Array(61).fill(page.services[0]) })).toThrow(/60/)
    expect(error({ services: [{ id: 's', name: '' }] })).toThrow(/sem nome/)
    for (const raw of [null, undefined, 'x', 5, []]) expect(() => cleanPage(raw)).toThrow()
  })

  it('a foto é sempre um JPEG pequeno', () => {
    expect(cleanPhoto('/9j/AAAA')).toBe('/9j/AAAA')
    for (const photo of ['', 'AAAA', '/9j/<svg>', '/9j/AAA', 'data:image/jpeg;base64,/9j/AAAA']) expect(() => cleanPhoto(photo), photo).toThrow(/Escolha outra/)
    expect(() => cleanPhoto(`/9j/${'A'.repeat(PHOTO_MAX_BYTES / 3 * 4)}`)).toThrow(/grande/)
  })
})
