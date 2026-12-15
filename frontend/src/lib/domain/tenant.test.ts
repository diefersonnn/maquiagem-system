import { describe, expect, it } from 'vitest'
import { resolveTenantAccess, tenantPath, tenantStorageKey } from './tenant'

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

  it('recusa papel diferente de admin e tenantId inválido', () => {
    expect(resolveTenantAccess({ role: 'suporte', tenantId: 'esp1' }, false)).toEqual({ kind: 'none' })
    expect(resolveTenantAccess({ tenantId: 'esp1' }, false)).toEqual({ kind: 'none' })
    for (const tenantId of [undefined, null, '', '  ', 10, 'esp1/clients/x']) {
      expect(resolveTenantAccess({ role: 'admin', tenantId }, false)).toEqual({ kind: 'none' })
    }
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
