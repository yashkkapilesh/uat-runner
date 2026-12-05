// Screenshot helpers shared by the HTML evidence pack and the SVG card. Pure functions.

/**
 * Only data: image URIs of known raster types are allowed into the page.
 * @param {string|undefined} uri
 */
export function safeImage(uri) {
  return typeof uri === 'string' && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(uri) ? uri : '';
}

/**
 * Text on an empty photo.
 * @param {import('../report.js').ReportStep} st
 */
export function blankLabel(st) {
  if (st.status === 'skipped') return 'Skipped';
  if (st.manual || st.expect.some((e) => e.manual)) return 'Check by hand';
  return 'Not run';
}
