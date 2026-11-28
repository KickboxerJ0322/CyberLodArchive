import { setTimeout as delay } from 'node:timers/promises';
export class HttpError extends Error {
  constructor(status, retryAfter) { super(`HTTP ${status}`); this.status = status; this.retryAfter = retryAfter; }
}
export function retryTime(value, now = Date.now(), fallback = 3600000) {
  const seconds = Number(value);
  const parsed = value && !Number.isNaN(seconds) ? now + Math.max(0,seconds)*1000 : Date.parse(value);
  return new Date(Number.isFinite(parsed) ? parsed : now + fallback).toISOString();
}
export async function fetchText(url, { headers = {}, fetchImpl = fetch, maxBytes = 5_000_000, attempts = 3, wait = delay } = {}) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetchImpl(url, { headers: { 'User-Agent': 'CyberLodArchive/0.2 (+https://github.com/KickboxerJ0322/CyberLodArchive)', ...headers }, signal: AbortSignal.timeout(25000), redirect: 'error' });
      if (response.status === 304) return { notModified: true };
      if (!response.ok) {
        const reset = response.headers.get('x-ratelimit-reset');
        throw new HttpError(response.status, response.headers.get('retry-after') || (reset ? new Date(Number(reset)*1000).toUTCString() : null));
      }
      let length = 0; const chunks = [];
      for await (const chunk of response.body) {
        length += chunk.length;
        if (length > maxBytes) { const e = new Error('Response exceeds size limit'); e.noRetry = true; throw e; }
        chunks.push(chunk);
      }
      return { text: Buffer.concat(chunks).toString('utf8'), etag: response.headers.get('etag'), lastModified: response.headers.get('last-modified'), link: response.headers.get('link') };
    } catch (error) {
      if (attempt + 1 >= attempts || error.noRetry || (error.status && ![500,502,503,504].includes(error.status))) throw error;
      await wait(500 * 2 ** attempt);
    }
  }
}
