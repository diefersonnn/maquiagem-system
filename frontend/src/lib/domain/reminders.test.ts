import { describe, expect, it } from 'vitest'
import { nextToRemind, tomorrowToRemind } from './reminders'

const now = new Date(2026, 11, 23, 20)
const apt = (id: string, date: Date, status = 'SCHEDULED') => ({ id, date, status })

describe('lembrar as clientes de amanhã', () => {
  it('pega só os Agendados de amanhã, por horário', () => {
    const list = [
      apt('tarde', new Date(2026, 11, 24, 15)),
      apt('cedo', new Date(2026, 11, 24, 9)),
      apt('confirmada', new Date(2026, 11, 24, 10), 'CONFIRMED'),
      apt('hoje', new Date(2026, 11, 23, 21)),
      apt('depois', new Date(2026, 11, 25, 9)),
      apt('cancelada', new Date(2026, 11, 24, 11), 'CANCELLED'),
    ]
    expect(tomorrowToRemind(list, now).map(a => a.id)).toEqual(['cedo', 'tarde'])
  })

  it('amanhã vira o dia seguinte mesmo perto da meia-noite', () => {
    const late = new Date(2026, 11, 23, 23, 59)
    expect(tomorrowToRemind([apt('a', new Date(2026, 11, 24, 0, 30))], late)).toHaveLength(1)
  })

  it('a próxima é a primeira que não foi pulada', () => {
    const queue = [apt('a', now), apt('b', now), apt('c', now)]
    expect(nextToRemind(queue, [])?.id).toBe('a')
    expect(nextToRemind(queue, ['a'])?.id).toBe('b')
    expect(nextToRemind(queue, ['a', 'b', 'c'])).toBeNull()
  })
})
