import { describe, expect, it } from 'vitest'
import { fillTemplate } from './messages'
import { TENANT_TYPES } from './tenant'
import { TENANT_TEXTS } from './tenantType'

describe.each(TENANT_TYPES)('textos do tipo %s', type => {
  const texts = TENANT_TEXTS[type]

  it('as mensagens usam só campos que existem', () => {
    const fields = { nome: 'Bia', servico: 'Serviço', quando: 'hoje', hora: '10:00' }
    expect(fillTemplate(texts.templates.reminder, fields)).not.toMatch(/[{}]/)
    expect(fillTemplate(texts.templates.winBack, { nome: 'Bia' })).not.toMatch(/[{}]/)
    expect(fillTemplate(texts.templates.birthday, { nome: 'Bia' })).not.toMatch(/[{}]/)
  })

  it('as categorias não se repetem e terminam em Outros', () => {
    expect(new Set(texts.purchaseCategories).size).toBe(texts.purchaseCategories.length)
    expect(texts.purchaseCategories.at(-1)).toBe('Outros')
  })

  it('não usa travessão', () => {
    expect(JSON.stringify(texts)).not.toMatch(/[–—]/)
  })
})

it('a estética não fala de maquiagem', () => {
  expect(JSON.stringify(TENANT_TEXTS.estetica)).not.toMatch(/\bmake\b|maquia|batom/i)
})
