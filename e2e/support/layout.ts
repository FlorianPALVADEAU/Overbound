import { expect, type Page } from '@playwright/test'

// FDR-0015 §10 layout assertions, shared by every spec that checks a page
// against the responsive contract.

export const MIN_TAP_TARGET_PX = 44

export const assertNoHorizontalScroll = async (page: Page) => {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement
    return doc.scrollWidth - doc.clientWidth
  })
  // A 1px slack absorbs sub-pixel rounding from scrollbars/zoom, not a
  // real layout defect.
  expect(overflow, 'document.scrollWidth must not exceed clientWidth (horizontal scroll)').toBeLessThanOrEqual(1)
}

export const assertNoElementOverflowsParent = async (page: Page) => {
  const offenders = await page.evaluate(() => {
    const results: string[] = []
    const elements = document.querySelectorAll<HTMLElement>('body *')

    elements.forEach((el) => {
      // A `display: contents` parent (a fieldset used only to disable its
      // children) has no box: compare against the first ancestor that has one.
      let parent = el.parentElement
      while (parent && window.getComputedStyle(parent).display === 'contents') parent = parent.parentElement
      if (!parent) return
      const style = window.getComputedStyle(el)
      // Elements taken out of normal flow are expected to be sized/placed
      // independently of their DOM parent (sticky CTAs, fixed popups,
      // absolutely-positioned decorations) -- checking their box against
      // the parent's box would produce false positives by design.
      if (style.position === 'fixed' || style.position === 'absolute' || style.position === 'sticky') return
      if (style.display === 'none' || style.visibility === 'hidden') return
      // Stripe's own Payment Element (iframe and wrappers): third-party markup, sized by Stripe.
      if (el.closest('.__PrivateStripeElement') || el.matches('iframe[name^="__privateStripe"]')) return

      // A parent that manages its own overflow -- clipping it (an infinite
      // marquee track wider than its visible window, like
      // AnimatedBanner.tsx) or scrolling it (a wide comparison table in an
      // overflow-x-auto wrapper) -- is deliberately wider than what's
      // shown. The parent's own overflow handling, not the child's size
      // against that parent, is the real layout contract there.
      // A carousel (embla) has one more level: the clipping viewport wraps a
      // flex track, and the slides overflow the track by design.
      const CONTAINED_OVERFLOW = new Set(['hidden', 'auto', 'scroll'])
      const clips = (node: HTMLElement | null) => {
        if (!node) return false
        const nodeStyle = window.getComputedStyle(node)
        return CONTAINED_OVERFLOW.has(nodeStyle.overflow) || CONTAINED_OVERFLOW.has(nodeStyle.overflowX)
      }
      if (clips(parent)) return
      const grandparent = parent.parentElement
      if (grandparent?.dataset.slot === 'carousel-content' && clips(grandparent)) return

      const elRect = el.getBoundingClientRect()
      const parentRect = parent.getBoundingClientRect()
      if (elRect.width === 0 || elRect.height === 0) return

      // 1px tolerance for sub-pixel rounding.
      const overflowsRight = elRect.right > parentRect.right + 1
      const overflowsLeft = elRect.left < parentRect.left - 1

      if (overflowsRight || overflowsLeft) {
        const identity = el.id
          ? `#${el.id}`
          : el.className && typeof el.className === 'string'
            ? `${el.tagName.toLowerCase()}.${el.className.split(' ').slice(0, 2).join('.')}`
            : el.tagName.toLowerCase()
        results.push(identity)
      }
    })

    return Array.from(new Set(results)).slice(0, 10)
  })

  expect(offenders, `elements overflowing their parent's box: ${offenders.join(', ')}`).toEqual([])
}

export const assertTapTargetsAreLargeEnough = async (page: Page) => {
  const tooSmall = await page.evaluate((minPx) => {
    const results: string[] = []
    const interactive = document.querySelectorAll<HTMLElement>(
      'a[href], button, [role="button"], input, select, textarea',
    )

    interactive.forEach((el) => {
      const style = window.getComputedStyle(el)
      if (style.display === 'none' || style.visibility === 'hidden') return
      if ((el as HTMLInputElement).disabled) return
      // Hidden from people and assistive technology (honeypot): nobody taps it.
      if (el.closest('[aria-hidden="true"]')) return

      // A checkbox or radio is tapped through its label: the label is the target.
      const label = el.closest('label') ?? (el.id ? document.querySelector<HTMLElement>(`label[for="${el.id}"]`) : null)
      const isLabelledControl = el.matches('input[type="checkbox"], input[type="radio"], [role="checkbox"], [role="radio"]')
      const rect = (isLabelledControl && label ? label : el).getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return

      const smallestDimension = Math.min(rect.width, rect.height)
      // 1px tolerance for sub-pixel rounding.
      if (smallestDimension < minPx - 1) {
        const identity = el.id
          ? `#${el.id}`
          : el.textContent?.trim().slice(0, 30) || el.tagName.toLowerCase()
        results.push(`${identity} (${Math.round(smallestDimension)}px)`)
      }
    })

    return Array.from(new Set(results)).slice(0, 10)
  }, MIN_TAP_TARGET_PX)

  expect(tooSmall, `interactive elements below the ${MIN_TAP_TARGET_PX}px tap target minimum: ${tooSmall.join(', ')}`).toEqual([])
}
