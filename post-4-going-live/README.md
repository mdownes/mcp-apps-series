# Post 4 — Going live

This server lists recent posts from [advancedfrontends.com](https://advancedfrontends.com) and renders them in an MCP App. `openLink` opens a post. The same server is what you deploy.

Each card shows a title, a date, and a short excerpt. The featured image is still fetched and rendered, then hidden with `display: none`. The view does not follow the host theme.

## Run it locally

```bash
git clone https://github.com/mdownes/mcp-apps-series.git
cd mcp-apps-series/post-4-going-live
npm install
npm start
```

Open **http://localhost:8080**. `npm start` builds this view and the shared host in [`../host`](../host), then starts the MCP server (http://localhost:3001/mcp) and the host. The host calls `recent_posts` on load.

Render does not run `npm start`. It builds the view, then runs the HTTP server only:

```bash
npm run start:server
```

`GET http://localhost:3001/health` returns `{"ok":true}`. The MCP endpoint is `http://localhost:3001/mcp`. The process listens on `process.env.PORT`, or 3001 when that is unset, on `0.0.0.0`. `dist/view.html` has to exist first. `npm start` builds it. `npm run start:server` does not.

`npm test` builds the view and runs the tests. One of them calls the live WordPress API.

## Things to try

1. **Read the posts.** Each card shows a title, a date, and a short excerpt. The featured image is in the card and hidden. Delete the `img { display: none; }` rule in `view.ts` and the pictures come back. The CSP already allows those hosts. The date is the calendar day from WordPress, written in English. It does not follow the host's locale control.
2. **Open a post.** Press a title. The host opens that URL in a new tab. Reload with `?openLinks=0` and the titles go inert. The check is `getHostCapabilities()` after `connect()`, same as post 2.

The WordPress request is cached in memory for 60 seconds. Call the tool twice inside that window and the second result has `cached: true`. A failed refresh serves that saved list and sets `error`. With no saved list, the tool result is an error and the view shows the message instead of cards.

The host's theme, locale, and container controls are still on the page. This view does not read them. **Full** lets the iframe grow with the posts. **Narrow** and **short** keep a fixed height.

## What each file does

| File | Role |
|---|---|
| `server.ts` | The **MCP server**. One tool, `recent_posts`, and one `ui://` resource. Streamable HTTP on `/mcp`, `GET /health`, CORS for browser clients. |
| `posts.ts` | Fetches `/wp-json/wp/v2/posts`, maps title, excerpt, date, link, and featured image, and keeps a one-minute cache. |
| `site.ts` | The WordPress origins and the image hosts. The view and the CSP list both use it. |
| `ui-meta.ts` | `_meta.ui.csp` for the image hosts, and Claude's `_meta.ui.domain` when a public URL is set. |
| `view.ts` | The **view**. Renders the posts, hides the card image, and calls `openLink`. |
| `view.html` | The page shell. Vite inlines it into `dist/view.html`. |
| `render.yaml` | Not in this folder. The Blueprint at the repo root points `rootDir` here. |

The host that draws the view lives in [`../host`](../host).

## CSP

The card image is hidden, but the `<img>` is still in the document, so the sandbox will not load it unless the resource allows that origin. The fields live on the **content item** returned by `resources/read`, next to the HTML. They are not arguments to `registerAppResource`.

```ts
_meta: {
  ui: {
    csp: {
      connectDomains: ["https://advancedfrontends.com", "https://www.advancedfrontends.com"],
      resourceDomains: ["https://advancedfrontends.com", "https://www.advancedfrontends.com", "https://*.wp.com"],
    },
  },
}
```

From the [MCP Apps spec (2026-01-26)](https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx) and the [ext-apps CSP doc](https://github.com/modelcontextprotocol/ext-apps/blob/main/docs/csp-cors.md):

- `connectDomains` maps to CSP `connect-src` (fetch, XHR, WebSocket).
- `resourceDomains` maps to `img-src`, `script-src`, `style-src`, `font-src`, and `media-src`.
- A wildcard subdomain is allowed on `resourceDomains`, written `https://*.wp.com`.

The server fetches WordPress. That request is not subject to the view's CSP. The view's `<img>` is. Embedded `source_url` values are on `https://advancedfrontends.com`. Jetpack's `jetpack_featured_media_url` is on `i0.wp.com`, so the image list includes `https://*.wp.com`. `connectDomains` lists the WordPress origin because that is the API a view would call, and because the public REST API reflects `Origin` (a request with `Origin: https://example.claudemcpcontent.com` came back with that same `Access-Control-Allow-Origin`).

`_fields` drops `_embedded` unless `_links` is in the field list as well. The embed is how the featured image is attached. See `posts.ts`.

`img { display: none; }` in `view.ts` hides the picture. Removing that rule shows it. The allowlist is already in place.

## `ui.domain`

Claude's field is `Resource._meta.ui.domain`, on the same content item. Each host defines its own format. For Claude, getting started and the troubleshooting page both say: the first 32 hex characters of SHA-256 over the **exact** connector URL, then `.claudemcpcontent.com`.

```bash
node -e 'const yourServerUrl = "https://example.com/mcp"; console.log(require("crypto").createHash("sha256").update(yourServerUrl).digest("hex").slice(0,32) + ".claudemcpcontent.com")'
```

That command prints `c3d80a4ed901ee05b21755a88273b4a4.claudemcpcontent.com`. `ui-meta.ts` uses the same hash. `https://example.com/mcp` and `https://example.com/mcp/` hash differently. A wrong value makes Claude show an error instead of the app. A local stdio connector has no URL to hash, so this server omits `domain` unless a public URL is configured. Leave `PUBLIC_URL` unset for `npm start` and for `npm run start:stdio`.

Set `PUBLIC_URL` to the URL you will paste into Claude, including the path, and with the same trailing slash you will type there:

```bash
PUBLIC_URL=https://mcp-apps-posts.onrender.com/mcp npm run start:server
```

On Render, if `PUBLIC_URL` is unset, the server uses `RENDER_EXTERNAL_URL` (the origin Render injects) plus `/mcp`. The startup log prints the domain and the URL it hashed. If you later add a custom domain, or you paste a trailing slash into Claude, set `PUBLIC_URL` to that exact string and redeploy. The hash will not match until you do.

The troubleshooting page says you need this stable origin when the app runs its own OAuth flow. This app does not. The getting-started page still tells you to set the field for Claude. This server sets it for a deployed URL, and omits it locally so the test host is unaffected. The test host does not read `ui.domain`.

## Deploy to Render

This repo is not deployed from here. The Blueprint is ready for you to apply.

Render's free web service is HTTPS on port 443. The process itself listens on `PORT`. Claude will not connect to a URL that names another port.

1. Push this repo to GitHub.
2. In the [Render Dashboard](https://dashboard.render.com), choose **New**, then **Blueprint**.
3. Connect the GitHub account if you have not, and select this repository. Render looks for `render.yaml` at the repo root.
4. Apply the Blueprint. It creates one web service:
   - name `mcp-apps-posts` (rename it in the file first if that name is already used in your workspace)
   - `runtime: node`, `plan: free`
   - `rootDir: post-4-going-live`
   - build: `npm install --include=dev && npm run build`
   - start: `npm run start:server`
   - health check: `/health`
   - `NODE_VERSION` 22
5. Wait until the deploy is live. Open `https://<your-service>.onrender.com/health`. You want `{"ok":true}`.
6. The connector URL is `https://<your-service>.onrender.com/mcp`.

The build compiles the view (`vite` is a dev dependency, and Render often installs with `NODE_ENV=production`, which is why the command passes `--include=dev`). It does not build or run the test host. The start command is the HTTP server only. `tsx` is a normal dependency, so that command can run the TypeScript server after dev dependencies are gone. The postinstall script skips the test host when `RENDER=true`.

The service has no sign-in. Anyone who can reach the URL can call `recent_posts`. The tool only reads the public WordPress API.

### Free-tier cold start

Render's [free plan docs](https://render.com/docs/free) say a free web service spins down after 15 minutes without an inbound HTTP request or WebSocket message, and the next request takes **about one minute** to spin it back up. The [FAQ](https://render.com/docs/faq) says the same. A spun-down service also forgets the in-memory post cache, which is fine: the cache only lasts a minute anyway. This repository was not deployed, so that delay was not timed. Render's current docs do not say 30 seconds.

Free workspaces also get 750 instance hours per calendar month. Hours count while the service is running, not while it is spun down.

## Add it to Claude

Custom connectors that use a remote MCP server are available on Free, Pro, Max, Ultra, Team, and Enterprise. The [help center](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) says Free is limited to one custom connector. The click-by-click steps on that page are written under **Pro and Max** (and separately for Team and Enterprise). There is no separate Free section. The individual steps below are those Pro and Max steps. They were not clicked through on a Free account.

Claude connects to the server from Anthropic's network, over HTTPS on port 443, not from your browser. A localhost URL will not work. A URL with an explicit port will not work.

1. Open **Customize > Connectors**.
2. Choose **+ Add**, then **Add custom connector**.
3. Name it. Advanced Frontends is fine.
4. Paste the remote MCP URL exactly, including the path: `https://<your-service>.onrender.com/mcp`.
5. Continue. When Claude asks how to authenticate, choose **No sign in**. This server has no OAuth client and no API key. The OAuth client settings stay hidden in that case.
6. Add the connector.
7. In a chat, open **+**, then **Connectors**, and turn it on.
8. Ask Claude for recent posts on Advanced Frontends. Allow the tool if Claude asks. The app should render in the conversation.

If the tool runs and the app does not appear, the usual causes are in [Troubleshoot MCP Apps](https://claude.com/docs/connectors/building/mcp-apps/troubleshooting): a missing `connect()`, a zero-height iframe, or a `ui.domain` that does not match the connector URL. The startup log prints the domain this server is sending. Recompute it from the URL you actually saved in Claude:

```bash
node -e 'const yourServerUrl = "https://<your-service>.onrender.com/mcp"; console.log(require("crypto").createHash("sha256").update(yourServerUrl).digest("hex").slice(0,32) + ".claudemcpcontent.com")'
```

If the two strings differ, set `PUBLIC_URL` on the Render service to the saved URL and redeploy. Do not add a trailing slash in one place and not the other.

The first request after a spin-down can sit on Render's loading page for about a minute. Claude may time out on that attempt. Open the `/health` URL once, wait until it answers, then ask again.

## Other hosts

**This test host.** `npm start`, then http://localhost:8080. Leave `PUBLIC_URL` unset so `ui.domain` is omitted. Posts 1–3 are the same: `npm install` and `npm start` in their own folders.

**VS Code.** The AI settings reference lists `chat.mcp.apps.enabled`. The page marks it experimental ("MCP Apps is experimental and might change or be removed") and, when this README was written, lists the default as `true`. A remote server is an HTTP entry in `.vscode/mcp.json`:

```json
{
  "servers": {
    "advanced-frontends": {
      "type": "http",
      "url": "https://<your-service>.onrender.com/mcp"
    }
  }
}
```

This was not run in VS Code. It is also unverified whether VS Code ignores a Claude-formatted `ui.domain` or refuses the app because of it. The spec says the format is host-specific. If the app does not render, try the local server with `PUBLIC_URL` unset (`npm run start:server` in this folder, URL `http://localhost:3001/mcp`) so the field is absent.

**Goose.** [Extensions](https://goose-docs.ai/docs/getting-started/using-extensions/) can be a remote Streamable HTTP server: sidebar, **Extensions**, **Add custom extension**, type **Remote Extension (Streamable HTTP)**, URL `https://<your-service>.onrender.com/mcp`. The config form is `type: streamable_http` and `uri` set to that URL. [Building MCP Apps](https://goose-docs.ai/docs/tutorials/building-mcp-apps) says Goose's MCP Apps support is experimental, and the tutorial itself adds a stdio extension, not a remote one. The same `ui.domain` caveat as VS Code applies. This was not run in Goose.

## Suggested reading order

1. `view.ts` — the posts and `openLink`
2. `posts.ts` — the REST query, the cache, and the error path
3. `ui-meta.ts` — CSP for the image hosts, and `ui.domain`
4. `server.ts` — `/mcp`, `/health`, and CORS
5. `../render.yaml` — the Blueprint. Render runs `npm run start:server`

## Worth knowing

- The tool result's `content` text is for the model (titles, dates, links). `structuredContent` is for the view. Excerpts are plain text. The view does not insert WordPress HTML.
- Titles and image URLs are checked again in the view. `openLink` only runs for `https://advancedfrontends.com` or `https://www.advancedfrontends.com`. An image has to be on those hosts or on `*.wp.com`.
- `createMcpExpressApp({ host: "0.0.0.0" })` does not choose the bind address. It disables the SDK's localhost-only Host check, so Render's public `Host` header is accepted. The process then listens on `0.0.0.0` and `PORT`.
- The transport is stateless (`sessionIdGenerator: undefined`), same as the earlier posts. No session affinity.
- CORS reflects the request `Origin` and the requested headers, and exposes `Mcp-Session-Id`. Claude's connector does not need it. The test host does: the page is `http://localhost:8080` and the server is `http://localhost:3001`.
