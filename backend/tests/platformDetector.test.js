// Unit tests: URL parsing, platform detection and video ID extraction (no network).
import { describe, expect, it } from 'vitest';
import { DetectionError, detectPlatform } from '../src/utils/platformDetector.js';

const YT = 'dQw4w9WgXcQ';
const TT = '7234567890123456789';

describe('YouTube URLs', () => {
  it.each([
    [`https://www.youtube.com/watch?v=${YT}`],
    [`https://youtube.com/watch?v=${YT}&t=42s`],
    [`https://m.youtube.com/watch?v=${YT}`],
    [`https://music.youtube.com/watch?v=${YT}&list=PL123`],
    [`http://www.youtube.com/watch?v=${YT}`],
    [`www.youtube.com/watch?v=${YT}`],
    [`https://WWW.YOUTUBE.COM/watch?v=${YT}`],
    [`https://www.youtube.com./watch?v=${YT}`],
    [`https://www.youtube.com/shorts/${YT}`],
    [`https://www.youtube.com/embed/${YT}`],
    [`https://www.youtube.com/live/${YT}`],
    [`https://www.youtube-nocookie.com/embed/${YT}`],
    [`  https://www.youtube.com/watch?v=${YT}  `],
  ])('detects %s', (url) => {
    expect(detectPlatform(url)).toMatchObject({ ok: true, platform: 'youtube', videoId: YT, needsResolution: false });
  });

  it.each([[`https://youtu.be/${YT}`], [`https://youtu.be/${YT}?si=abc123`], [`youtu.be/${YT}`]])(
    'detects short URL %s',
    (url) => {
      expect(detectPlatform(url)).toMatchObject({ ok: true, platform: 'youtube', videoId: YT });
    },
  );

  it.each([
    ['https://www.youtube.com/'],
    ['https://www.youtube.com/watch'],
    ['https://www.youtube.com/watch?v=short'],
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQextra'],
    ['https://www.youtube.com/watch?v=dQw4w9WgX%3C'],
    ['https://www.youtube.com/@somechannel'],
    ['https://www.youtube.com/playlist?list=PL123'],
    ['https://youtu.be/'],
    [`https://youtu.be/${YT}/extra`],
  ])('rejects non-video YouTube URL %s', (url) => {
    expect(detectPlatform(url)).toMatchObject({ ok: false, error: DetectionError.INVALID_VIDEO_URL });
  });
});

describe('TikTok URLs', () => {
  it.each([
    [`https://www.tiktok.com/@username/video/${TT}`],
    [`https://www.tiktok.com/@user.name_1/video/${TT}?is_from_webapp=1&sender_device=pc`],
    [`https://tiktok.com/@username/video/${TT}`],
    [`https://m.tiktok.com/@username/video/${TT}`],
    [`https://www.tiktok.com/embed/v2/${TT}`],
  ])('detects %s', (url) => {
    expect(detectPlatform(url)).toMatchObject({ ok: true, platform: 'tiktok', videoId: TT, needsResolution: false });
  });

  it.each([['https://vm.tiktok.com/ZMabc123/'], ['https://vt.tiktok.com/ZSxyz789'], ['https://www.tiktok.com/t/ZTRabcd12/']])(
    'flags share short link %s for controlled resolution',
    (url) => {
      expect(detectPlatform(url)).toMatchObject({ ok: true, platform: 'tiktok', videoId: null, needsResolution: true });
    },
  );

  it.each([
    ['https://www.tiktok.com/@username'],
    ['https://www.tiktok.com/@username/video/abc'],
    ['https://www.tiktok.com/@username/video/123'],
    ['https://www.tiktok.com/@user/photo/7234567890123456789'],
    ['https://www.tiktok.com/foryou'],
    ['https://vm.tiktok.com/'],
    ['https://vm.tiktok.com/ZM/abc/def'],
  ])('rejects non-video TikTok URL %s', (url) => {
    expect(detectPlatform(url)).toMatchObject({ ok: false, error: DetectionError.INVALID_VIDEO_URL });
  });
});

describe('invalid and unsupported input', () => {
  it.each([[undefined], [null], [''], ['   ']])('treats %s as missing', (input) => {
    expect(detectPlatform(input)).toEqual({ ok: false, error: DetectionError.MISSING });
  });

  it.each([
    ['not a url'],
    ['https://'],
    ['http://exa mple.com'],
    [`https://www.youtube.com/watch?v=${YT}\n`.repeat(2)],
    [`https://user:pass@www.youtube.com/watch?v=${YT}`],
    [`https://www.youtube.com@evil.com/watch?v=${YT}`],
    [`https://${'a'.repeat(2100)}.com`],
  ])('rejects malformed %s', (input) => {
    const r = detectPlatform(input);
    expect(r.ok).toBe(false);
  });

  it.each([
    [`javascript:alert(1)//www.youtube.com/watch?v=${YT}`],
    [`ftp://www.youtube.com/watch?v=${YT}`],
    [`file:///etc/passwd`],
    [`data:text/html,<script>alert(1)</script>`],
  ])('rejects unsupported scheme %s', (input) => {
    expect(detectPlatform(input)).toEqual({ ok: false, error: DetectionError.UNSUPPORTED_SCHEME });
  });

  it.each([
    ['https://vimeo.com/123456'],
    ['https://example.com/watch?v=dQw4w9WgXcQ'],
    // Lookalike and suffix tricks
    [`https://youtube.com.evil.com/watch?v=${YT}`],
    [`https://evilyoutube.com/watch?v=${YT}`],
    [`https://www.youtube.co/watch?v=${YT}`],
    [`https://youtu.be.evil.com/${YT}`],
    [`https://www.tiktok.com.evil.com/@a/video/${TT}`],
    [`https://tiktok.co/@a/video/${TT}`],
    [`https://vm-tiktok.com/ZMabc123`],
    [`https://xn--yutube-wqf.com/watch?v=${YT}`],
    [`https://yоutube.com/watch?v=${YT}`], // Cyrillic "о"
    [`https://evil.com/?u=https://www.youtube.com/watch?v=${YT}`],
    [`https://www.youtube.com:8443/watch?v=${YT}`],
    // SSRF-style hosts
    ['http://127.0.0.1/watch?v=dQw4w9WgXcQ'],
    ['http://localhost:4000/api/health'],
    ['http://169.254.169.254/latest/meta-data/'],
    ['http://[::1]/'],
    ['http://10.0.0.5/'],
    ['http://0x7f000001/'],
  ])('rejects unsupported or lookalike host %s', (input) => {
    expect(detectPlatform(input)).toMatchObject({ ok: false });
    expect(detectPlatform(input).error).not.toBe(DetectionError.INVALID_VIDEO_URL);
  });
});
