/**
 * Resource `_meta.ui` for the posts view.
 *
 * CSP field names are from the MCP Apps spec (2026-01-26) and the ext-apps SDK:
 *   csp.connectDomains  -> connect-src
 *   csp.resourceDomains -> img-src, script-src, style-src, font-src, media-src
 * They are set on the content item `resources/read` returns, not on registerAppResource's config.
 *
 * Claude's `ui.domain` is also on that content item. The value is the first 32
 * hex characters of SHA-256 over the exact connector URL, then `.claudemcpcontent.com`.
 * The hash covers scheme, path, and any trailing slash, so these differ:
 *   https://example.com/mcp
 *   https://example.com/mcp/
 * Claude publishes the first of those as c3d80a4ed901ee05b21755a88273b4a4.claudemcpcontent.com.
 * A local stdio connector has no URL, so the field is omitted unless PUBLIC_URL is set.
 */
import { createHash } from "node:crypto";
import { CONNECT_DOMAINS, RESOURCE_DOMAINS } from "./site";

const CLAUDE_DOMAIN_SUFFIX = ".claudemcpcontent.com";

export function claudeUiDomain(serverUrl: string): string {
  const hash = createHash("sha256").update(serverUrl).digest("hex").slice(0, 32);
  return `${hash}${CLAUDE_DOMAIN_SUFFIX}`;
}

export type PublicUrlSource = "PUBLIC_URL" | "RENDER_EXTERNAL_URL";

/**
 * The string Claude will hash: the connector URL, exactly.
 * PUBLIC_URL wins and is used verbatim (do not add or strip `/mcp`).
 * On Render, RENDER_EXTERNAL_URL is the origin only, so `/mcp` is appended.
 */
export function resolvePublicUrl(env: NodeJS.ProcessEnv = process.env): { url: string; source: PublicUrlSource } | undefined {
  const explicit = env.PUBLIC_URL?.trim();
  if (explicit) return { url: explicit, source: "PUBLIC_URL" };
  const external = env.RENDER_EXTERNAL_URL?.trim();
  if (external) return { url: `${external.replace(/\/+$/, "")}/mcp`, source: "RENDER_EXTERNAL_URL" };
  return undefined;
}

export type ResourceUiMeta = {
  csp: {
    connectDomains: string[];
    resourceDomains: string[];
  };
  domain?: string;
};

export function resourceUiMeta(env: NodeJS.ProcessEnv = process.env): { ui: ResourceUiMeta; publicUrl?: string; source?: PublicUrlSource } {
  const resolved = resolvePublicUrl(env);
  const ui: ResourceUiMeta = {
    csp: {
      connectDomains: [...CONNECT_DOMAINS],
      resourceDomains: [...RESOURCE_DOMAINS],
    },
  };
  if (!resolved) return { ui };
  ui.domain = claudeUiDomain(resolved.url);
  return { ui, publicUrl: resolved.url, source: resolved.source };
}
