/**
 * Origins the view is allowed to use.
 *
 * The REST API is on the site. The view loads one image, the brand icon, from
 * https://advancedfrontends.com. That origin is the only resourceDomains entry.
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
  "https://advancedfrontends.com",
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
