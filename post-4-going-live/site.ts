/**
 * The WordPress origin.
 *
 * The server fetches the public REST API. The view does not: it only asks
 * the host to open a post link, and only when that link is on this site.
 * The view loads nothing from another origin, so there is no CSP allowlist.
 */
export const SITE_ORIGIN = "https://advancedfrontends.com";
export const POSTS_URL = `${SITE_ORIGIN}/wp-json/wp/v2/posts`;

export const SITE_HOSTS = ["advancedfrontends.com", "www.advancedfrontends.com"] as const;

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
