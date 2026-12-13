// Unit tests for the controlled TikTok short-link resolver, using a fake fetch (no network).
import { describe, expect, it, vi } from 'vitest';
import { resolveTikTokShortLink, ShortLinkError } from '../src/services/tiktokShortLink.service.js';

const TT = '7234567890123456789';
const start = new URL('https://vm.tiktok.com/ZMabc123/');

function redirect(location, status = 301) {
  return { status, headers: new Headers({ location }) };
}

describe('resolveTikTokShortLink', () => {
  it('resolves a short link to a video ID without following redirects automatically', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(redirect(`https://www.tiktok.com/@creator/video/${TT}?_r=1`));
    await expect(resolveTikTokShortLink(start, { fetchImpl })).resolves.toEqual({ videoId: TT, username: 'creator' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][1]).toMatchObject({ method: 'HEAD', redirect: 'manual' });
  });

  it('follows multiple TikTok hops', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(redirect('https://www.tiktok.com/t/ZTRabcd12/'))
      .mockResolvedValueOnce(redirect(`https://www.tiktok.com/@creator/video/${TT}`));
    await expect(resolveTikTokShortLink(start, { fetchImpl })).resolves.toMatchObject({ videoId: TT });
  });

  it.each([
    ['http://169.254.169.254/latest/meta-data/'],
    ['http://127.0.0.1:4000/api/health'],
    ['https://evil.com/@creator/video/7234567890123456789'],
    ['https://www.tiktok.com.evil.com/@a/video/7234567890123456789'],
    ['file:///etc/passwd'],
  ])('refuses to follow a redirect to %s (SSRF)', async (location) => {
    const fetchImpl = vi.fn().mockResolvedValue(redirect(location));
    await expect(resolveTikTokShortLink(start, { fetchImpl })).rejects.toBeInstanceOf(ShortLinkError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('refuses http downgrades', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(redirect(`http://www.tiktok.com/@a/video/${TT}`));
    await expect(resolveTikTokShortLink(start, { fetchImpl })).rejects.toBeInstanceOf(ShortLinkError);
  });

  it('stops after too many redirects', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(redirect('https://vm.tiktok.com/ZMloop123/'));
    await expect(resolveTikTokShortLink(start, { fetchImpl })).rejects.toThrow(/too many redirects/);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('fails when the link does not redirect', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ status: 200, headers: new Headers() });
    await expect(resolveTikTokShortLink(start, { fetchImpl })).rejects.toBeInstanceOf(ShortLinkError);
  });

  it('refuses to start from a non-TikTok URL', async () => {
    const fetchImpl = vi.fn();
    await expect(resolveTikTokShortLink(new URL('https://evil.com/x'), { fetchImpl })).rejects.toBeInstanceOf(
      ShortLinkError,
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
