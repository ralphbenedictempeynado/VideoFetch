import { describe, expect, it } from 'vitest';
import { contentDisposition, sanitizeFileName, sniffVideoType } from '../src/utils/fileType.js';
import { createLocalDriver } from '../src/services/storage/local.driver.js';

const { resolveKey } = createLocalDriver({ dir: '/tmp/videofetch-test-storage' });

const head = (s) => Buffer.concat([Buffer.from([0, 0, 0, 32]), Buffer.from(s, 'latin1'), Buffer.alloc(40)]);

describe('sniffVideoType', () => {
  it('detects MP4 and MOV by ftyp brand', () => {
    expect(sniffVideoType(head('ftypisom'))).toBe('video/mp4');
    expect(sniffVideoType(head('ftypmp42'))).toBe('video/mp4');
    expect(sniffVideoType(head('ftypqt  '))).toBe('video/quicktime');
  });
  it('rejects non-video and unknown brands', () => {
    expect(sniffVideoType(head('ftypheic'))).toBeNull();
    expect(sniffVideoType(Buffer.from('%PDF-1.7 ......'))).toBeNull();
    expect(sniffVideoType(Buffer.from('MZ\x90\x00 executable'))).toBeNull();
    expect(sniffVideoType(Buffer.alloc(4))).toBeNull();
  });
});

describe('sanitizeFileName', () => {
  it.each([
    ['../../secret', 'mp4', '_.._secret.mp4'],
    ['clip.exe', 'mp4', 'clip.mp4'],
    ['a\u0000b\r\nc', 'webm', 'abc.webm'],
    ['', 'mov', 'video.mov'],
    ['...', 'mp4', 'video.mp4'],
  ])('%j -> %s', (input, ext, out) => expect(sanitizeFileName(input, ext)).toBe(out));
});

describe('contentDisposition', () => {
  it('quotes safely and encodes UTF-8', () => {
    expect(contentDisposition('a"b.mp4')).toBe(`attachment; filename="a_b.mp4"; filename*=UTF-8''a%22b.mp4`);
  });
});

describe('storage keys (path traversal)', () => {
  it.each([['../x.mp4'], ['/etc/passwd'], ['a.mp4'], ['00000000-0000-0000-0000-000000000000.sh'], ['..']])('rejects %s', (k) => {
    expect(() => resolveKey(k)).toThrow();
  });
  it('accepts server-generated keys', () => {
    expect(resolveKey('0123abcd-0000-4000-8000-000000000000.mp4')).toMatch(/videofetch-test-storage\/0123abcd/);
  });
});
