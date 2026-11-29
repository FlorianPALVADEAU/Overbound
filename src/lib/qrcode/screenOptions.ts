import type { QRCodeToDataURLOptions } from 'qrcode'

/**
 * The account QR is shown up to ~350 CSS px (700 px on a retina screen); the library default is
 * ~130 px, which the browser upscales into a blur. Render large and let the browser downscale.
 */
export const QR_SCREEN_OPTIONS: QRCodeToDataURLOptions = {
  width: 720,
  margin: 2,
  errorCorrectionLevel: 'M',
  color: { dark: '#000000', light: '#FFFFFF' },
}
