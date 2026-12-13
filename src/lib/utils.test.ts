import { describe, expect, it } from 'vitest'
import { daysLeft, greeting, initials, inviteLink, namesFromMetadata, safeNext } from './utils'

describe('utils', () => {
  it('nomi da Google', () => {
    expect(namesFromMetadata({ given_name: 'Anna', family_name: 'Rossi' })).toEqual({ first: 'Anna', last: 'Rossi' })
    expect(namesFromMetadata({ full_name: 'Anna Maria Rossi' })).toEqual({ first: 'Anna', last: 'Maria Rossi' })
    expect(namesFromMetadata({})).toEqual({ first: '', last: '' })
  })
  it('iniziali', () => {
    expect(initials('Anna', 'Rossi')).toBe('AR')
    expect(initials('', '', 'marco@x.it')).toBe('MA')
  })
  it('saluto', () => {
    expect(greeting(new Date(2026, 0, 1, 8))).toBe('Buongiorno')
    expect(greeting(new Date(2026, 0, 1, 15))).toBe('Buon pomeriggio')
    expect(greeting(new Date(2026, 0, 1, 22))).toBe('Buonasera')
  })
  it('link invito e redirect sicuri', () => {
    expect(inviteLink('https://a.it/', 'abc')).toBe('https://a.it/invito/abc')
    expect(safeNext('//evil.com')).toBe('/')
    expect(safeNext('/invito/x')).toBe('/invito/x')
    expect(safeNext(null)).toBe('/')
  })
  it('giorni rimasti', () => {
    expect(daysLeft(new Date(Date.UTC(2026, 0, 3)).toISOString(), Date.UTC(2026, 0, 1))).toBe(2)
  })
})
