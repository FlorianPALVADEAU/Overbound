import { describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { GET } from './route'

const call = (token: string) =>
  GET(new NextRequest(`http://localhost/api/qr/${token}`), { params: Promise.resolve({ token }) })

describe('GET /api/qr/[token]', () => {
  it('renders a PNG for a normal token', async () => {
    const response = await call('a1b2c3d4-e5f6-7890-abcd-ef1234567890')
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/png')
  })

  it('refuses an oversized token instead of encoding it', async () => {
    const response = await call('x'.repeat(201))
    expect(response.status).toBe(400)
  })
})
