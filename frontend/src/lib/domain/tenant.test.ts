import { describe, expect, it } from 'vitest'
import { cleanTenantName, resolveTenantAccess, tenantPath, tenantStorageKey, toTenantInfo } from './tenant'

describe('resolveTenantAccess', () => {
  it('abre o espaço da conta, mesmo só com a cópia do aparelho (sem internet)', () => {
    const profile = { role: 'admin', tenantId: 'esp1', nome: 'Ana' }
    expect(resolveTenantAccess(profile, false)).toEqual({ kind: 'tenant', tenantId: 'esp1' })
    expect(resolveTenantAccess(profile, true)).toEqual({ kind: 'tenant', tenantId: 'esp1' })
  })

  it('só diz que a conta não tem espaço quando o servidor confirma', () => {
    expect(resolveTenantAccess(null, true)).toEqual({ kind: 'unknown' })
    expect(resolveTenantAccess(null, false)).toEqual({ kind: 'none' })
  })

  it('a conta de suporte escolhe o espaço, mesmo se tiver um tenantId', () => {
    expect(resolveTenantAccess({ role: 'suporte', nome: 'Suporte' }, true)).toEqual({ kind: 'support', name: 'Suporte' })
    expect(resolveTenantAccess({ role: 'suporte', tenantId: 'esp1' }, false)).toEqual({ kind: 'support', name: '' })
  })

  it('recusa papel desconhecido e tenantId inválido', () => {
    expect(resolveTenantAccess({ role: 'outro', tenantId: 'esp1' }, false)).toEqual({ kind: 'none' })
    expect(resolveTenantAccess({ tenantId: 'esp1' }, false)).toEqual({ kind: 'none' })
    for (const tenantId of [undefined, null, '', '  ', 10, 'esp1/clients/x']) {
      expect(resolveTenantAccess({ role: 'admin', tenantId }, false)).toEqual({ kind: 'none' })
    }
  })
})

describe('nome e tipo do espaço', () => {
  it('lê o documento e trata tipo desconhecido como maquiagem', () => {
    expect(toTenantInfo({ name: ' Studio ', type: 'estetica' })).toEqual({ name: 'Studio', type: 'estetica' })
    expect(toTenantInfo({ name: 'Studio', type: 'outro' })).toEqual({ name: 'Studio', type: 'maquiagem' })
    expect(toTenantInfo(null)).toEqual({ name: '', type: 'maquiagem' })
  })

  it('limpa o nome digitado e recusa vazio ou longo demais', () => {
    expect(cleanTenantName('  Studio   da Bia ')).toBe('Studio da Bia')
    expect(() => cleanTenantName('   ')).toThrow('Informe')
    expect(cleanTenantName('a'.repeat(60))).toHaveLength(60)
    expect(() => cleanTenantName('a'.repeat(61))).toThrow('60')
  })
})

describe('caminhos do espaço', () => {
  it('monta coleção e documento dentro do espaço', () => {
    expect(tenantPath('esp1', 'clients')).toBe('tenants/esp1/clients')
    expect(tenantPath('esp1', 'clients', 'abc')).toBe('tenants/esp1/clients/abc')
  })

  it('nunca monta um caminho sem espaço', () => {
    expect(() => tenantPath('', 'clients')).toThrow()
    expect(() => tenantPath('a/b', 'clients')).toThrow()
  })

  it('separa o que fica no aparelho por espaço', () => {
    expect(tenantStorageKey('esp1', 'lastBackup')).not.toBe(tenantStorageKey('esp2', 'lastBackup'))
  })
})
