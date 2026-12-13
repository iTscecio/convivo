import { describe, expect, it } from 'vitest'
import { cleanText } from './log'

describe('log', () => {
  it('toglie dati personali', () => {
    expect(cleanText('errore per anna@example.com')).toBe('errore per <email>')
    expect(cleanText('token 8f3a2b1c9d8e7f6a5b4c3d2e1f0a9b8c7d6e5f4a')).toBe('token <codice>')
    expect(cleanText('tel 333 123 4567')).toBe('tel <numero>')
  })
})
