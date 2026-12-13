// File type verification by magic bytes. The client-declared MIME type must match the content.

export const ALLOWED_TYPES = Object.freeze({
  'video/mp4': { extension: 'mp4' },
  'video/quicktime': { extension: 'mov' },
  'video/webm': { extension: 'webm' },
});

const ISO_BMFF_MP4_BRANDS = new Set(['isom', 'iso2', 'iso4', 'iso5', 'iso6', 'mp41', 'mp42', 'avc1', 'dash', 'M4V ', 'MSNV', 'mmp4']);

/** Detect the real container type from the first bytes. Returns a MIME type or null. */
export function sniffVideoType(buf) {
  if (!buf || buf.length < 12) return null;
  // ISO Base Media (MP4 / MOV): bytes 4-7 are "ftyp", 8-11 the major brand.
  if (buf.toString('latin1', 4, 8) === 'ftyp') {
    const brand = buf.toString('latin1', 8, 12);
    if (brand === 'qt  ') return 'video/quicktime';
    if (ISO_BMFF_MP4_BRANDS.has(brand)) return 'video/mp4';
    return null;
  }
  // EBML header (WebM / Matroska).
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return buf.includes(Buffer.from('webm', 'latin1')) ? 'video/webm' : null;
  }
  return null;
}

/** Sanitize a user-supplied file name for display and Content-Disposition. */
export function sanitizeFileName(name, extension) {
  const base = String(name ?? '')
    .normalize('NFKC')
    .replace(/[\\/]/g, '_')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f"<>:|?*]/g, '')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 120)
    .replace(/\.[A-Za-z0-9]{1,5}$/, '');
  return `${base || 'video'}.${extension}`;
}

/** RFC 6266 / 5987 Content-Disposition with an ASCII fallback. */
export function contentDisposition(fileName) {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
