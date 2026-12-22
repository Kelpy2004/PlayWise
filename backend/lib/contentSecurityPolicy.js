// keep in sync with the Content-Security-Policy header in vercel.json, which serves the same frontend
const CONTENT_SECURITY_POLICY = {
  'default-src': ["'self'"],
  'script-src': ["'self'"],
  // components build svg and overlay markup with style attributes, scripts stay strict
  'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  'font-src': ["'self'", 'https://fonts.gstatic.com'],
  // cover art and deal images come from many store CDNs
  'img-src': ["'self'", 'data:', 'blob:', 'https:'],
  'connect-src': ["'self'", 'https://playwise-cda1.onrender.com', 'https://*.sentry.io'],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
  'frame-ancestors': ["'none'"],
  'upgrade-insecure-requests': []
}

module.exports = { CONTENT_SECURITY_POLICY }
