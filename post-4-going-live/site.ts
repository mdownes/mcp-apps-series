/**
 * Origins the view is allowed to use.
 *
 * The REST API and the embedded featured-image `source_url` are on the site.
 * Jetpack Photon also publishes the same files on `i0.wp.com` (and i1, i2).
 * The CSP wildcard is the spec's `https://*.example.com` form.
 * Checked against live responses on 30 Nov 2026.
 */
export const SITE_ORIGIN = "https://advancedfrontends.com";
export const POSTS_URL = `${SITE_ORIGIN}/wp-json/wp/v2/posts`;

export const SITE_HOSTS = ["advancedfrontends.com", "www.advancedfrontends.com"] as const;

/** fetch / XHR / WebSocket. Maps to CSP connect-src. */
export const CONNECT_DOMAINS = [
  "https://advancedfrontends.com",
  "https://www.advancedfrontends.com",
] as const;

/** Images, scripts, styles, fonts, media. Maps to CSP img-src and the rest of the resource directives. */
export const RESOURCE_DOMAINS = [
  ...CONNECT_DOMAINS,
  "https://*.wp.com",
] as const;

function httpsUrl(value: string): URL | undefined {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return undefined;
    return url;
  } catch {
    return undefined;
  }
}

export function isSiteHttpsUrl(value: string): boolean {
  const url = httpsUrl(value);
  if (!url) return false;
  return (SITE_HOSTS as readonly string[]).includes(url.hostname);
}

export function isAllowedImageUrl(value: string): boolean {
  const url = httpsUrl(value);
  if (!url) return false;
  if ((SITE_HOSTS as readonly string[]).includes(url.hostname)) return true;
  // Photon: i0.wp.com, i1.wp.com, i2.wp.com. Not the bare wp.com host.
  return url.hostname.endsWith(".wp.com");
}
