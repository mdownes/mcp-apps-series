/**
 * Posts MCP server. One tool, one ui:// resource.
 *   npm start            -> this server plus the shared test host
 *   npm run start:server -> HTTP only (what Render runs)
 *   npm run start:stdio  -> stdio only (leave PUBLIC_URL unset)
 *
 * Streamable HTTP is stateless: a new server and transport per request,
 * no session id. A free-tier host does not have to pin a client to one instance.
 */
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/server";
import { createMcpExpressApp } from "@modelcontextprotocol/express";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import cors from "cors";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z } from "zod";
import { clampLimit, getRecentPosts, type Post, type PostsPayload } from "./posts";
import { resourceUiMeta } from "./ui-meta";

const PORT = Number(process.env.PORT ?? 3001);
const RESOURCE_URI = "ui://posts/view.html";
const VIEW_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), "dist", "view.html");

const imageSchema = z.object({
  url: z.string(),
  alt: z.string(),
});

const postSchema = z.object({
  title: z.string(),
  excerpt: z.string(),
  date: z.string(),
  link: z.string(),
  featuredImage: imageSchema.nullable(),
});

function summary(payload: PostsPayload): string {
  if (payload.error && payload.posts.length === 0) {
    return `Could not load posts from Advanced Frontends. ${payload.error}`;
  }
  const lines = payload.posts.map((post, index) => {
    const when = post.date.slice(0, 10);
    return `${index + 1}. ${post.title} (${when}) ${post.link}`;
  });
  const head = lines.length
    ? `Recent posts from advancedfrontends.com:\n${lines.join("\n")}`
    : "No posts returned.";
  return payload.error ? `${head}\nThe list may be stale. ${payload.error}` : head;
}

function toolResult(payload: PostsPayload) {
  const structuredContent: PostsPayload = {
    posts: payload.posts,
    cached: payload.cached,
    ...(payload.error ? { error: payload.error } : {}),
  };
  return {
    isError: Boolean(payload.error) && payload.posts.length === 0,
    content: [{ type: "text" as const, text: summary(payload) }],
    structuredContent,
  };
}

export function createServer() {
  const server = new McpServer({ name: "going-live", version: "0.1.0" });

  registerAppTool(
    server,
    "recent_posts",
    {
      title: "Recent posts",
      description: "Lists recent posts from advancedfrontends.com: title, excerpt, date, link, and featured image. The view shows the text and hides the image.",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(10).optional()
          .describe("How many recent posts to return, from 1 to 10. Defaults to 5."),
      }),
      outputSchema: z.object({
        posts: z.array(postSchema),
        cached: z.boolean(),
        error: z.string().optional(),
      }),
      _meta: { ui: { resourceUri: RESOURCE_URI } },
    },
    async ({ limit }) => toolResult(await getRecentPosts(clampLimit(limit))),
  );

  registerAppResource(
    server,
    "Recent posts",
    RESOURCE_URI,
    { mimeType: RESOURCE_MIME_TYPE },
    async () => {
      const html = await fs.readFile(VIEW_PATH, "utf-8");
      // csp and domain belong on the content item, not in the config above.
      const { ui } = resourceUiMeta();
      return {
        contents: [{
          uri: RESOURCE_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: html,
          _meta: { ui },
        }],
      };
    },
  );

  return server;
}

export function createApp() {
  // `host: "0.0.0.0"` turns off the localhost-only Host check inside the SDK.
  // It is not the bind address. Render's Host header is the public hostname.
  const app = createMcpExpressApp({ host: "0.0.0.0" });
  // Reflect the request's Origin and requested headers. MCP browser clients
  // (the test host, Inspector) call this from another origin. Claude's
  // connector does not: it connects from Anthropic's network, not the browser.
  app.use(cors({
    origin: true,
    exposedHeaders: ["Mcp-Session-Id", "MCP-Protocol-Version"],
  }));
  app.get("/health", (_req, res) => {
    res.status(200).json({ ok: true });
  });
  app.all("/mcp", async (req, res) => {
    const server = createServer();
    const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => {
      transport.close();
      server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });
  return app;
}

export function describeUiDomain(): string {
  const { ui, publicUrl, source } = resourceUiMeta();
  if (!ui.domain || !publicUrl || !source) {
    return "ui.domain omitted. Set PUBLIC_URL to the exact connector URL to send one.";
  }
  const via = source === "PUBLIC_URL"
    ? "PUBLIC_URL"
    : "RENDER_EXTERNAL_URL + /mcp";
  return `ui.domain ${ui.domain} (SHA-256 of ${publicUrl}, from ${via})`;
}

async function main() {
  if (process.argv.includes("--stdio")) {
    await createServer().connect(new StdioServerTransport());
    return;
  }
  try {
    await fs.access(VIEW_PATH);
  } catch {
    console.error("dist/view.html is missing. Run npm run build first.");
    process.exit(1);
  }
  if (!Number.isInteger(PORT) || PORT <= 0) {
    console.error("PORT must be a positive integer.");
    process.exit(1);
  }
  const app = createApp();
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Listening on 0.0.0.0:${PORT}`);
    console.log(`Health: http://localhost:${PORT}/health`);
    console.log(`MCP server: http://localhost:${PORT}/mcp`);
    console.log(describeUiDomain());
  });
}

const entry = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (entry === import.meta.url) {
  await main();
}

export type { Post };
