import { describe, expect, it } from 'vitest'
import { wrapHtmlWithLayout } from './wrapWithLayout'

const unsubscribeUrl = 'https://x.test/u/1'

describe('wrapHtmlWithLayout', () => {
  it('sends a full document as is, with the unsubscribe link filled in', () => {
    const html = wrapHtmlWithLayout({
      htmlContent: '<!DOCTYPE html><html><body><a href="{{UNSUBSCRIBE_URL}}">Se désinscrire</a></body></html>',
      unsubscribeUrl,
    })
    expect(html).toBe(`<!DOCTYPE html><html><body><a href="${unsubscribeUrl}">Se désinscrire</a></body></html>`)
  })

  it('wraps a document without the placeholder, so the unsubscribe link is never lost', () => {
    const html = wrapHtmlWithLayout({ htmlContent: '<!DOCTYPE html><p>Salut</p>', unsubscribeUrl })
    expect(html).toContain(`href="${unsubscribeUrl}"`)
  })
})
