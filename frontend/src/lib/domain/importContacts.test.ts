import { describe, expect, it } from 'vitest'
import {
  importBirthday, importPhone, parseContactsFile, parseCsvContacts, parseCsvRows, parseVcf, planImport, splitName,
} from './importContacts'

describe('pedaços', () => {
  it('telefone com DDD no formato do app', () => {
    expect(importPhone('+55 11 98765-4321')).toBe('(11) 98765-4321')
    expect(importPhone('011 98765-4321')).toBe('(11) 98765-4321')
    expect(importPhone('(11) 3333-4444')).toBeNull() // fixo
    expect(importPhone('011 3333-4444')).toBeNull()
    expect(importPhone('(10) 98765-4321')).toBeNull() // DDD que não existe
    expect(importPhone('(20) 98765-4321')).toBeNull()
    expect(importPhone('0055 (21) 99999-0000')).toBe('(21) 99999-0000')
    expect(importPhone('98765-4321')).toBeNull()
    expect(importPhone('+1 415 555 0100 22')).toBeNull()
  })

  it('aniversário em vários formatos', () => {
    expect(importBirthday('1990-03-25')).toBe('03-25')
    expect(importBirthday('--0325')).toBe('03-25')
    expect(importBirthday('19900325')).toBe('03-25')
    expect(importBirthday('25/03/1990')).toBe('03-25')
    expect(importBirthday('31/02')).toBe('')
    expect(importBirthday('')).toBe('')
  })

  it('divide o nome', () => {
    expect(splitName('  Ana   Paula Souza ')).toEqual({ firstName: 'Ana', lastName: 'Paula Souza' })
  })
})

describe('vCard', () => {
  const vcf = [
    'BEGIN:VCARD', 'VERSION:3.0', 'N:Souza;Ana;Paula;;', 'FN:Ana Paula Souza',
    'TEL;TYPE=HOME:+55 11 3333-4444', 'TEL;TYPE=CELL:+55 11 98765-4321', 'BDAY:1990-03-25', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:2.1',
    'N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:;J=C3=BAlia;;;',
    'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:J=C3=BAlia',
    'TEL;CELL:21999990000', 'END:VCARD',
    'BEGIN:VCARD', 'FN:Sem Telefone', 'END:VCARD',
  ].join('\r\n')

  it('lê nome, celular (de preferência) e aniversário, com acentos', () => {
    expect(parseVcf(vcf)).toEqual([
      { firstName: 'Ana', lastName: 'Paula Souza', phone: '(11) 98765-4321', birthday: '03-25' },
      { firstName: 'Júlia', lastName: '', phone: '(21) 99999-0000', birthday: '' },
      { firstName: 'Sem', lastName: 'Telefone', phone: '', birthday: '' },
    ])
  })

  it('quoted-printable quebrado em duas linhas', () => {
    const text = 'BEGIN:VCARD\nN;ENCODING=QUOTED-PRINTABLE:;Jo=C3=A3o Ma=\nria;;;\nTEL:11988887777\nEND:VCARD'
    expect(parseVcf(text)[0].firstName).toBe('João Maria')
  })
})

describe('CSV', () => {
  it('lê aspas, vírgula dentro do campo e ponto e vírgula', () => {
    expect(parseCsvRows('a,"b, c","d ""e"""\n1,2,3\n')).toEqual([['a', 'b, c', 'd "e"'], ['1', '2', '3']])
    expect(parseCsvRows('\uFEFFNome;Telefone\r\nAna;11 98888-7777')).toEqual([['Nome', 'Telefone'], ['Ana', '11 98888-7777']])
  })

  it('Google Contatos', () => {
    const csv = 'First Name,Middle Name,Last Name,Birthday,Phone 1 - Label,Phone 1 - Value,Phone 2 - Value\n'
      + 'Bia,,Lima,1995-12-01,Mobile,+55 31 97777-6666 ::: +55 31 3222-1111,\n'
      + 'Carla,,,,,,(41) 98888-1234'
    expect(parseCsvContacts(csv)).toEqual([
      { firstName: 'Bia', lastName: 'Lima', phone: '(31) 97777-6666', birthday: '12-01' },
      { firstName: 'Carla', lastName: '', phone: '(41) 98888-1234', birthday: '' },
    ])
  })

  it('planilha própria em português', () => {
    const csv = 'Nome;Celular;Aniversário\nDani Rocha;(11) 91234-5678;10/05'
    expect(parseContactsFile(csv)).toEqual([{ firstName: 'Dani', lastName: 'Rocha', phone: '(11) 91234-5678', birthday: '05-10' }])
  })
})

describe('planImport', () => {
  it('tira quem já existe, os repetidos e os sem celular', () => {
    const rows = [
      { firstName: 'Ana', lastName: '', phone: '(11) 98765-4321', birthday: '' },
      { firstName: 'Ana', lastName: 'de novo', phone: '(11) 98765-4321', birthday: '' },
      { firstName: 'Bia', lastName: '', phone: '(11) 90000-0000', birthday: '' },
      { firstName: 'Sem', lastName: '', phone: '', birthday: '' },
      { firstName: '', lastName: '', phone: '(11) 91111-1111', birthday: '' },
    ]
    const plan = planImport(rows, [{ phone: '(11) 90000-0000' }])
    expect(plan.add.map(r => r.firstName)).toEqual(['Ana'])
    expect(plan).toMatchObject({ duplicates: 2, invalid: 2, overLimit: 0 })
  })

  it('para em 2000', () => {
    const rows = Array.from({ length: 2005 }, (_, i) => ({ firstName: 'X', lastName: '', phone: `(11) 9${String(i).padStart(4, '0')}-0000`, birthday: '' }))
    const plan = planImport(rows, [])
    expect(plan.add).toHaveLength(2000)
    expect(plan.overLimit).toBe(5)
  })
})
