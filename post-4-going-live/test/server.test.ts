import assert from "node:assert/strict";
import { type AddressInfo } from "node:net";
import { mock, test } from "node:test";
import { Client } from "@modelcontextprotocol/client";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { clearPostsCache } from "../posts";
import { createApp } from "../server";

const story = {
  date: "2026-11-03T12:00:00",
  link: "https://advancedfrontends.com/storybook-web-components/",
  title: { rendered: "Storybook" },
  excerpt: { rendered: "<p>Components.</p>" },
};

test("health, CORS, the tool, and the resource meta", async () => {
  clearPostsCache();
  const previous = process.env.PUBLIC_URL;
  process.env.PUBLIC_URL = "https://example.com/mcp";
  const realFetch = globalThis.fetch;
  mock.method(globalThis, "fetch", async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.includes("advancedfrontends.com/wp-json")) {
      return new Response(JSON.stringify([story]), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return realFetch(input, init);
  });

  const app = createApp();
  const http = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => http.once("listening", () => resolve()));
  const port = (http.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${port}`;
  try {
    const health = await realFetch(`${base}/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { ok: true });

    const preflight = await realFetch(`${base}/mcp`, {
      method: "OPTIONS",
      headers: {
        origin: "http://localhost:8080",
        "access-control-request-method": "POST",
        "access-control-request-headers": "content-type,mcp-protocol-version",
      },
    });
    assert.equal(preflight.headers.get("access-control-allow-origin"), "http://localhost:8080");
    assert.match(preflight.headers.get("access-control-allow-headers") ?? "", /mcp-protocol-version/i);

    const client = new Client({ name: "posts-test", version: "0.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)));
    const { tools } = await client.listTools();
    assert.equal(tools.some((tool) => tool.name === "recent_posts"), true);

    const read = await client.readResource({ uri: "ui://posts/view.html" });
    const content = read.contents[0] as {
      mimeType?: string;
      text?: string;
      _meta?: { ui?: { domain?: string; csp?: { connectDomains?: string[]; resourceDomains?: string[] } } };
    };
    assert.equal(content.mimeType, RESOURCE_MIME_TYPE);
    assert.equal(content.mimeType, "text/html;profile=mcp-app");
    assert.match(content.text ?? "", /<recent-posts/);
    assert.equal(content._meta?.ui?.domain, "c3d80a4ed901ee05b21755a88273b4a4.claudemcpcontent.com");
    assert.ok(content._meta?.ui?.csp?.connectDomains?.includes("https://advancedfrontends.com"));
    assert.deepEqual(content._meta?.ui?.csp?.resourceDomains, ["https://advancedfrontends.com"]);

    const listed = tools.find((tool) => tool.name === "recent_posts");
    assert.match(listed?.description ?? "", /title, excerpt, date, and link/);
    assert.match(listed?.description ?? "", /Advanced Frontends logo/);

    const result = await client.callTool({ name: "recent_posts", arguments: { limit: 1 } });
    const data = result.structuredContent as { posts: Array<{ title: string; excerpt: string }> };
    assert.equal(data.posts[0]?.title, "Storybook");
    assert.equal(data.posts[0]?.excerpt, "Components.");
    assert.equal(data.posts[0] && "featuredImage" in data.posts[0], false);
    const text = (result.content as Array<{ type?: string; text?: string }> | undefined)?.find((item) => item.type === "text")?.text ?? "";
    assert.doesNotMatch(text, /featured|wp\.com|\.png/);
    await client.close();
  } finally {
    if (previous === undefined) delete process.env.PUBLIC_URL;
    else process.env.PUBLIC_URL = previous;
    mock.restoreAll();
    clearPostsCache();
    await new Promise<void>((resolve, reject) => http.close((err) => err ? reject(err) : resolve()));
  }
});
