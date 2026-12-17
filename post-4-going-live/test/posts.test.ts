import assert from "node:assert/strict";
import { describe, mock, test } from "node:test";
import {
  CACHE_TTL_MS,
  clearPostsCache,
  decodeEntities,
  getRecentPosts,
  mapPosts,
  plainText,
} from "../posts";

describe("posts", { concurrency: false }, () => {
test("plain text drops tags and decodes the entities WordPress uses", () => {
  assert.equal(decodeEntities("A &#8211; B &#8220;q&#8221; &amp; &#x2019;"), "A – B “q” & ’");
  assert.equal(
    plainText("<p>Hello&nbsp;<strong>there</strong> [&hellip;]</p>\n"),
    "Hello there […]",
  );
});

const story = {
  date: "2026-11-03T12:00:00",
  link: "https://advancedfrontends.com/storybook-web-components/",
  title: { rendered: "Building Web Components Story-First with Storybook" },
  excerpt: { rendered: "<p>A short excerpt.</p>\n" },
};

test("mapPosts keeps title, excerpt, date, and link, and ignores featured media", () => {
  const [post] = mapPosts([
    {
      ...story,
      jetpack_featured_media_url: "https://i0.wp.com/advancedfrontends.com/wp-content/uploads/a.png",
      _embedded: {
        "wp:featuredmedia": [{
          source_url: "https://advancedfrontends.com/wp-content/uploads/2026/11/og-1200x630-1.png",
          alt_text: "Open graph",
        }],
      },
    },
    {
      date: "2026-11-24T09:30:03",
      link: "https://advancedfrontends.com/mcp-apps-inside-the-host/",
      title: { rendered: "Inside the Host" },
      excerpt: { rendered: "<p>No image.</p>" },
    },
  ]);
  assert.equal(post?.title, "Building Web Components Story-First with Storybook");
  assert.equal(post?.excerpt, "A short excerpt.");
  assert.equal(post?.date, "2026-11-03T12:00:00");
  assert.equal(post?.link, "https://advancedfrontends.com/storybook-web-components/");
  assert.deepEqual(Object.keys(post ?? {}).sort(), ["date", "excerpt", "link", "title"]);
  const posts = mapPosts([story, {
    date: "2026-11-24T09:30:03",
    link: "https://advancedfrontends.com/mcp-apps-inside-the-host/",
    title: { rendered: "Inside the Host" },
    excerpt: { rendered: "<p>Second.</p>" },
  }]);
  assert.equal(posts[1]?.title, "Inside the Host");
  assert.equal(posts[1]?.excerpt, "Second.");
});

test("mapPosts drops unsafe links", () => {
  const posts = mapPosts([
    { ...story, link: "https://evil.example/phish" },
    { ...story, link: "javascript:alert(1)" },
  ]);
  assert.equal(posts.length, 0);
});

test("mapPosts rejects a non-list", () => {
  assert.throws(() => mapPosts({ code: "rest_error" }), /list of posts/);
});

test("getRecentPosts caches, and serves the stale list when a refresh fails", async () => {
  clearPostsCache();
  let calls = 0;
  let fail = false;
  const fetcher: typeof fetch = async () => {
    calls += 1;
    if (fail) return new Response("nope", { status: 503 });
    return new Response(JSON.stringify([story]), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  let now = 1_000;
  const first = await getRecentPosts(2, { fetch: fetcher, now: () => now });
  const second = await getRecentPosts(2, { fetch: fetcher, now: () => now });
  assert.equal(calls, 1);
  assert.equal(first.cached, false);
  assert.equal(second.cached, true);
  assert.equal(second.posts[0]?.title, story.title.rendered);

  now += CACHE_TTL_MS;
  fail = true;
  const stale = await getRecentPosts(2, { fetch: fetcher, now: () => now });
  assert.equal(stale.cached, true);
  assert.equal(stale.posts.length, 1);
  assert.match(stale.error ?? "", /503/);

  clearPostsCache();
  const empty = await getRecentPosts(2, { fetch: fetcher, now: () => now });
  assert.deepEqual(empty.posts, []);
  assert.equal(empty.cached, false);
  assert.match(empty.error ?? "", /503/);
});

test("the WordPress request does not ask for featured media", async () => {
  clearPostsCache();
  let requested = "";
  const fetcher: typeof fetch = async (input) => {
    requested = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    return new Response(JSON.stringify([story]), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  await getRecentPosts(2, { fetch: fetcher, now: () => 1 });
  const url = new URL(requested);
  assert.equal(url.searchParams.get("_embed"), null);
  assert.equal(url.searchParams.get("_fields"), "date,link,title,excerpt");
  assert.equal(url.searchParams.get("per_page"), "2");
});

test("getRecentPosts reads the live WordPress API", async () => {
  clearPostsCache();
  const { posts, error } = await getRecentPosts(5);
  assert.equal(error, undefined);
  assert.ok(posts.length >= 1);
  for (const post of posts) {
    assert.ok(post.title);
    assert.ok(post.link.startsWith("https://advancedfrontends.com/"));
    assert.equal(typeof post.excerpt, "string");
    assert.equal(typeof post.date, "string");
    assert.deepEqual(Object.keys(post).sort(), ["date", "excerpt", "link", "title"]);
  }
});

test("a network failure is reported and not cached as success", async () => {
  clearPostsCache();
  const fetcher = mock.fn<typeof fetch>(async () => {
    throw new Error("offline");
  });
  const result = await getRecentPosts(3, { fetch: fetcher });
  assert.match(result.error ?? "", /offline/);
  assert.equal(result.posts.length, 0);
  const again = await getRecentPosts(3, { fetch: fetcher });
  assert.equal(fetcher.mock.callCount(), 2);
  assert.match(again.error ?? "", /offline/);
});
});
