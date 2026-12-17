/**
 * Recent posts from the public WordPress REST API.
 *
 * The view renders title, excerpt, date, and link. It does not render
 * images, so this request does not ask for featured media.
 */
import { isSiteHttpsUrl, POSTS_URL } from "./site";

export const DEFAULT_LIMIT = 5;
export const MAX_LIMIT = 10;
export const CACHE_TTL_MS = 60_000;

const USER_AGENT = "mcp-apps-series/post-4 (https://advancedfrontends.com)";

export type Post = {
  title: string;
  excerpt: string;
  date: string;
  link: string;
};

export type PostsPayload = {
  posts: Post[];
  cached: boolean;
  /** Set when the list is empty, or when a failed refresh served a stale list. */
  error?: string;
};

type CacheEntry = { at: number; posts: Post[] };

const cache = new Map<string, CacheEntry>();

export function clearPostsCache(): void {
  cache.clear();
}

export function clampLimit(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, value));
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: "\"",
  apos: "'",
  nbsp: " ",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
};

export function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (whole, body: string) => {
    if (body.startsWith("#")) {
      const code = body[1] === "x" || body[1] === "X"
        ? Number.parseInt(body.slice(2), 16)
        : Number.parseInt(body.slice(1), 10);
      if (!Number.isInteger(code) || code < 0 || code > 0x10ffff) return whole;
      try {
        return String.fromCodePoint(code);
      } catch {
        return whole;
      }
    }
    return NAMED_ENTITIES[body] ?? whole;
  });
}

/** WordPress sends titles and excerpts as HTML. The view uses text, not HTML. */
export function plainText(value: string): string {
  return decodeEntities(value.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

type WpPost = {
  title?: { rendered?: unknown };
  excerpt?: { rendered?: unknown };
  date?: unknown;
  link?: unknown;
};

export function mapPosts(body: unknown): Post[] {
  if (!Array.isArray(body)) {
    throw new Error("WordPress did not return a list of posts.");
  }
  const posts: Post[] = [];
  for (const item of body) {
    if (!item || typeof item !== "object") continue;
    const post = item as WpPost;
    const link = typeof post.link === "string" ? post.link : "";
    const title = plainText(typeof post.title?.rendered === "string" ? post.title.rendered : "");
    if (!title || !isSiteHttpsUrl(link)) continue;
    const date = typeof post.date === "string" ? post.date : "";
    const excerpt = plainText(typeof post.excerpt?.rendered === "string" ? post.excerpt.rendered : "");
    posts.push({ title, excerpt, date, link });
  }
  return posts;
}

function postsRequestUrl(limit: number): string {
  const url = new URL(POSTS_URL);
  url.searchParams.set("per_page", String(limit));
  url.searchParams.set("_fields", "date,link,title,excerpt");
  return url.href;
}

async function fetchPosts(limit: number, fetcher: typeof fetch): Promise<Post[]> {
  let response: Response;
  try {
    response = await fetcher(postsRequestUrl(limit), {
      headers: { accept: "application/json", "user-agent": USER_AGENT },
      signal: AbortSignal.timeout(8_000),
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`Could not reach WordPress. ${detail}`);
  }
  if (!response.ok) {
    throw new Error(`WordPress responded ${response.status}.`);
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error("WordPress returned invalid JSON.");
  }
  return mapPosts(body);
}

export async function getRecentPosts(
  limit: number,
  options?: { fetch?: typeof fetch; now?: () => number },
): Promise<PostsPayload> {
  const fetcher = options?.fetch ?? fetch;
  const now = options?.now ?? Date.now;
  const key = String(limit);
  const hit = cache.get(key);
  if (hit && now() - hit.at < CACHE_TTL_MS) {
    return { posts: hit.posts, cached: true };
  }
  try {
    const posts = await fetchPosts(limit, fetcher);
    cache.set(key, { at: now(), posts });
    return { posts, cached: false };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (hit) return { posts: hit.posts, cached: true, error: message };
    return { posts: [], cached: false, error: message };
  }
}
