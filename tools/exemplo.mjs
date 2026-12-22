/** Backup fictício, com datas em volta de hoje, para testar a migração e encher o banco de testes. */
import { TEST_PROJECT } from './migracao.mjs'

const SERVICES = {
  maquiagem: ['Maquiagem social (exemplo)', 'Noiva (exemplo)'],
  estetica: ['Limpeza de pele (exemplo)', 'Massagem modeladora (exemplo)'],
}
const PURCHASE = {
  maquiagem: { name: 'Base (exemplo)', category: 'Base' },
  estetica: { name: 'Creme para massagem (exemplo)', category: 'Cremes e séruns' },
}

export function exampleBackup(now = new Date(), type = 'maquiagem') {
  const at = (days, hour, minute = 0) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, minute)
    return { __type: 'timestamp', seconds: Math.floor(d.getTime() / 1000), nanoseconds: 0, iso: d.toISOString() }
  }
  const created = at(-60, 9)
  // O DDD 00 não existe: nenhum número aqui é de alguém
  const client = (firstName, lastName, contact) => ({
    firstName, lastName, contactType: 'whatsapp', phone: '', instagram: '', facebook: '',
    birthday: '', skinType: '', allergies: '', preferences: '', notes: '', createdAt: created, updatedAt: created, ...contact,
  })
  const clients = {
    'ex-cliente-1': client('Cliente', 'Exemplo Um', { phone: '(00) 90000-0001', birthday: '03-15', allergies: 'Látex' }),
    'ex-cliente-2': client('Cliente', 'Exemplo Dois', { contactType: 'instagram', instagram: '@exemplo.dois' }),
    'ex-cliente-3': client('Cliente', 'Exemplo Três', { contactType: 'facebook', facebook: 'Exemplo Três' }),
    // Cadastro antigo: só o telefone, sem contactType
    'ex-cliente-4': { firstName: 'Cliente', lastName: 'Antiga', phone: '(00) 90000-0004', createdAt: created, updatedAt: created },
  }
  const services = {
    'ex-servico-1': { name: SERVICES[type][0], price: 180, active: true, createdAt: created },
    'ex-servico-2': { name: SERVICES[type][1], price: 650.5, active: true, createdAt: created },
    'ex-servico-3': { name: 'Serviço desativado (exemplo)', price: 90, active: false, createdAt: created },
  }
  const paymentMethods = {
    'ex-pagamento-1': { name: 'Pix', active: true, createdAt: created },
    'ex-pagamento-2': { name: 'Dinheiro', active: true, createdAt: created },
  }
  const settings = {
    appointment_interval_minutes: { value: '60', label: 'Intervalo mínimo entre atendimentos (minutos)' },
  }

  const appointments = {}
  const financials = {}
  const book = (id, days, hour, clientId, serviceId, status, extra = {}) => {
    const value = services[serviceId].price
    const clientName = `${clients[clientId].firstName} ${clients[clientId].lastName}`
    const serviceName = services[serviceId].name
    appointments[id] = {
      clientId, clientName, serviceId, serviceName, paymentMethodId: status === 'COMPLETED' ? 'ex-pagamento-1' : null,
      date: at(days, hour), value, deposit: 0, notes: null, status, createdAt: at(days - 5, 10), updatedAt: at(days - 5, 10), ...extra,
    }
    if (status === 'COMPLETED') {
      financials[`${id}-receita`] = {
        type: 'INCOME', kind: 'balance', clientId, appointmentId: id, paymentMethodId: 'ex-pagamento-1',
        description: `${serviceName} - ${clientName}`, value, date: at(days, hour), category: 'Atendimento', createdAt: at(days, hour + 1),
      }
    }
  }
  book('ex-atendimento-1', -40, 14, 'ex-cliente-1', 'ex-servico-1', 'COMPLETED')
  book('ex-atendimento-2', -12, 10, 'ex-cliente-2', 'ex-servico-2', 'COMPLETED')
  book('ex-atendimento-3', -6, 16, 'ex-cliente-3', 'ex-servico-1', 'NO_SHOW')
  book('ex-atendimento-4', -2, 9, 'ex-cliente-4', 'ex-servico-1', 'COMPLETED')
  book('ex-atendimento-5', -1, 15, 'ex-cliente-1', 'ex-servico-1', 'SCHEDULED')
  book('ex-atendimento-6', 0, 19, 'ex-cliente-2', 'ex-servico-1', 'CONFIRMED')
  book('ex-atendimento-7', 4, 11, 'ex-cliente-3', 'ex-servico-2', 'SCHEDULED', { notes: 'Chega 30 min antes' })

  financials['ex-compra-1-saida'] = {
    type: 'EXPENSE', description: `Compra: ${PURCHASE[type].name}`, value: 129.9, date: at(-10, 12), category: PURCHASE[type].category,
    paymentMethodId: null, inventoryId: 'ex-compra-1', createdAt: at(-10, 12),
  }
  const inventory = {
    'ex-compra-1': {
      ...PURCHASE[type], value: 129.9, purchaseDate: at(-10, 12), notes: null,
      financialId: 'ex-compra-1-saida', createdAt: at(-10, 12),
    },
  }

  const collections = { clients, appointments, financials, inventory, services, paymentMethods, settings, blocks: {} }
  return {
    format: 'blush-firestore-backup',
    version: 1,
    projectId: TEST_PROJECT,
    exportedAt: now.toISOString(),
    counts: Object.fromEntries(Object.entries(collections).map(([name, docs]) => [name, Object.keys(docs).length])),
    collections,
  }
}
