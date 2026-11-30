/**
 * <recent-posts> — recent Advanced Frontends posts, in the host's theme.
 *
 * The first host context arrives on ui/initialize. Read it with
 * getHostContext() after connect(). Later edits arrive as a partial
 * host-context-changed notification. Register that handler before connect(),
 * same as ontoolresult: a fast host must not deliver it first.
 *
 * Colors come in as CSS variables, usually written with light-dark().
 * applyDocumentTheme sets color-scheme, which is what makes light-dark()
 * pick a side. applyHostStyleVariables copies the variables onto <html>,
 * and they inherit into this shadow tree. A host may send none of them,
 * so every var() has a fallback.
 *
 * A post title is a button. openLink asks the host to open that URL.
 */
import { App, applyDocumentTheme, applyHostStyleVariables, type McpUiHostContext } from "@modelcontextprotocol/ext-apps";
import { isAllowedImageUrl, isSiteHttpsUrl } from "./site";

type Image = { url: string; alt: string };
type Post = {
  title: string;
  excerpt: string;
  date: string;
  link: string;
  featuredImage: Image | null;
};
type Data = { posts: Post[]; cached: boolean; error?: string };

class RecentPosts extends HTMLElement {
  private data?: Data;
  private context?: McpUiHostContext;
  private notice = "Waiting for the host…";
  private canOpen = false;
  private app = new App(
    { name: "recent-posts", version: "0.1.0" },
    { availableDisplayModes: ["inline", "fullscreen", "pip"] },
  );

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.addEventListener("click", (event) => {
      const button = (event.target as Element | null)?.closest("button[data-url]");
      if (!(button instanceof HTMLButtonElement)) return;
      void this.open(button.dataset.url ?? "");
    });
    this.render();
  }

  connectedCallback() {
    this.app.ontoolresult = (result) => {
      const data = result.structuredContent;
      if (isData(data)) {
        this.data = data;
        this.notice = data.error && data.posts.length === 0
          ? data.error
          : data.posts.length ? "" : "No posts returned.";
      } else if (result.isError) {
        this.data = undefined;
        this.notice = textOf(result);
      }
      this.render();
    };
    this.app.onhostcontextchanged = (partial) => {
      // Partial: a theme change may arrive without the CSS variables.
      applyLook(partial);
      this.context = this.app.getHostContext();
      this.render();
    };
    void this.app.connect().then(() => {
      this.context = this.app.getHostContext();
      if (this.context) applyLook(this.context);
      this.canOpen = Boolean(this.app.getHostCapabilities()?.openLinks);
      this.render();
    }).catch((err: unknown) => {
      this.notice = err instanceof Error ? err.message : String(err);
      this.render();
    });
  }

  private async open(url: string) {
    if (!this.canOpen) {
      this.notice = "This host has not granted openLinks.";
      this.render();
      return;
    }
    if (!isSiteHttpsUrl(url)) {
      this.notice = "That link is not an Advanced Frontends post.";
      this.render();
      return;
    }
    try {
      const result = await this.app.openLink({ url });
      this.notice = result.isError ? "The host refused to open the link." : "The host opened the post.";
    } catch (err) {
      this.notice = err instanceof Error ? err.message : String(err);
    }
    this.render();
  }

  private render() {
    const root = this.shadowRoot!;
    root.innerHTML = `
      <style>
        :host {
          display: block;
          box-sizing: border-box;
          min-height: 100%;
          padding: 0.75rem 0.9rem 1rem;
          font: 14px/1.4 var(--font-sans, system-ui, sans-serif);
          background: var(--color-background-primary, light-dark(#ffffff, #1a1a1a));
          color: var(--color-text-primary, light-dark(#18181b, #fafafa));
        }
        .kicker {
          margin: 0;
          font: 600 11px/1.2 var(--font-sans, system-ui, sans-serif);
          letter-spacing: 0.04em;
          text-transform: uppercase;
          color: var(--color-text-secondary, light-dark(#52525b, #a1a1aa));
        }
        header { display: flex; justify-content: space-between; gap: 0.75rem; align-items: baseline; }
        .theme { margin: 0; font: 12px/1.3 var(--font-mono, ui-monospace, monospace); color: var(--color-text-secondary, light-dark(#52525b, #a1a1aa)); }
        ul { list-style: none; margin: 0.7rem 0 0; padding: 0; display: grid; gap: 0.55rem; }
        li {
          background: var(--color-background-secondary, light-dark(#f4f4f5, #27272a));
          border: 1px solid var(--color-border-primary, light-dark(#e4e4e7, #3f3f46));
          border-radius: var(--border-radius-lg, 12px);
          overflow: hidden;
        }
        img { display: block; width: 100%; height: 92px; object-fit: cover; background: var(--color-background-primary, light-dark(#ffffff, #1a1a1a)); }
        .body { padding: 0.55rem 0.7rem 0.65rem; }
        h2 { margin: 0; font-size: 15px; line-height: 1.3; }
        button {
          padding: 0;
          border: 0;
          background: none;
          color: inherit;
          font: inherit;
          font-weight: 650;
          text-align: left;
          cursor: pointer;
        }
        button:disabled { cursor: default; }
        time, .excerpt { display: block; margin: 0.25rem 0 0; color: var(--color-text-secondary, light-dark(#52525b, #a1a1aa)); }
        .excerpt { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
        .note { margin: 0.7rem 0 0; min-height: 1.2em; color: var(--color-text-secondary, light-dark(#52525b, #a1a1aa)); }
      </style>
      <header>
        <p class="kicker">Advanced Frontends</p>
        <p class="theme" id="theme"></p>
      </header>
      <ul id="list"></ul>
      <p class="note" id="notice"></p>
    `;
    text(root, "#theme", themeLabel(this.context));
    text(root, "#notice", this.notice);
    const list = root.querySelector<HTMLUListElement>("#list")!;
    const posts = this.data?.posts ?? [];
    if (!this.data) {
      const item = document.createElement("li");
      const body = document.createElement("div");
      body.className = "body";
      body.textContent = "Waiting for the tool result…";
      item.append(body);
      list.append(item);
      return;
    }
    for (const post of posts) {
      list.append(renderPost(post, this.canOpen, this.context?.locale));
    }
    if (this.data.error && posts.length > 0) {
      text(root, "#notice", this.notice ? this.notice : `Showing a saved list. ${this.data.error}`);
    }
  }
}

function applyLook(ctx: McpUiHostContext) {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
}

function themeLabel(ctx: McpUiHostContext | undefined): string {
  if (!ctx?.theme) return "Host theme: not sent yet";
  return `Host theme: ${ctx.theme}`;
}

function renderPost(post: Post, canOpen: boolean, locale: string | undefined): HTMLLIElement {
  const item = document.createElement("li");
  const image = post.featuredImage;
  if (image && isAllowedImageUrl(image.url)) {
    const img = document.createElement("img");
    img.src = image.url;
    img.alt = image.alt || "";
    item.append(img);
  }
  const body = document.createElement("div");
  body.className = "body";
  const heading = document.createElement("h2");
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.url = post.link;
  button.textContent = post.title;
  button.disabled = !canOpen;
  heading.append(button);
  body.append(heading);
  const time = document.createElement("time");
  if (post.date) time.dateTime = post.date;
  time.textContent = formatDate(post.date, locale);
  body.append(time);
  if (post.excerpt) {
    const excerpt = document.createElement("p");
    excerpt.className = "excerpt";
    excerpt.textContent = post.excerpt;
    body.append(excerpt);
  }
  item.append(body);
  return item;
}

function formatDate(value: string, locale: string | undefined): string {
  if (!value) return "";
  // WordPress `date` has no offset. Leave it as a floating local date.
  const hasOffset = /(?:Z|[+-]\d{2}:\d{2})$/.test(value);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return new Intl.DateTimeFormat(locale, hasOffset
      ? { dateStyle: "medium", timeStyle: "short" }
      : { dateStyle: "medium" }).format(date);
  } catch {
    return value;
  }
}

function text(root: ShadowRoot, selector: string, value: string) {
  const node = root.querySelector(selector);
  if (node) node.textContent = value;
}

function isData(value: unknown): value is Data {
  if (!value || typeof value !== "object") return false;
  const posts = (value as { posts?: unknown }).posts;
  return Array.isArray(posts);
}

function textOf(result: { content?: Array<{ type?: string; text?: string }> }): string {
  const block = result.content?.find((item) => item.type === "text" && item.text);
  return block?.text ?? "The tool returned an error.";
}

customElements.define("recent-posts", RecentPosts);
