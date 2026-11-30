import assert from "node:assert/strict";
import { test } from "node:test";
import { claudeUiDomain, resolvePublicUrl, resourceUiMeta } from "../ui-meta";

test("Claude's published example URL hashes to the published domain", () => {
  // https://claude.com/docs/connectors/building/mcp-apps/getting-started
  assert.equal(
    claudeUiDomain("https://example.com/mcp"),
    "c3d80a4ed901ee05b21755a88273b4a4.claudemcpcontent.com",
  );
});

test("a trailing slash is a different connector URL", () => {
  assert.notEqual(claudeUiDomain("https://example.com/mcp"), claudeUiDomain("https://example.com/mcp/"));
});

test("PUBLIC_URL is hashed verbatim, and Render's origin gains /mcp", () => {
  assert.deepEqual(resolvePublicUrl({ PUBLIC_URL: " https://example.com/mcp/ " }), {
    url: "https://example.com/mcp/",
    source: "PUBLIC_URL",
  });
  assert.deepEqual(resolvePublicUrl({ RENDER_EXTERNAL_URL: "https://mcp-apps-posts.onrender.com/" }), {
    url: "https://mcp-apps-posts.onrender.com/mcp",
    source: "RENDER_EXTERNAL_URL",
  });
  assert.equal(resolvePublicUrl({}), undefined);
});

test("the resource meta sets CSP domains and omits ui.domain until a public URL exists", () => {
  const local = resourceUiMeta({});
  assert.equal(local.ui.domain, undefined);
  assert.ok(local.ui.csp.connectDomains.includes("https://advancedfrontends.com"));
  assert.ok(local.ui.csp.connectDomains.includes("https://www.advancedfrontends.com"));
  assert.ok(local.ui.csp.resourceDomains.includes("https://advancedfrontends.com"));
  assert.ok(local.ui.csp.resourceDomains.includes("https://*.wp.com"));

  const deployed = resourceUiMeta({ PUBLIC_URL: "https://example.com/mcp" });
  assert.equal(deployed.ui.domain, "c3d80a4ed901ee05b21755a88273b4a4.claudemcpcontent.com");
  assert.equal(deployed.publicUrl, "https://example.com/mcp");
});
