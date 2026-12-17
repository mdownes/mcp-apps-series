/**
 * <recent-posts> — recent Advanced Frontends posts.
 *
 * The host pushes the tool result in. ontoolresult stores it and the
 * element re-renders. The brand header and each title are buttons.
 * openLink asks the host to open that URL, and it only runs when the host
 * granted openLinks.
 *
 * The view does not follow the host theme or locale. Dates are the
 * calendar day from WordPress, written in English.
 */
import { App } from "@modelcontextprotocol/ext-apps";
import { isSiteHttpsUrl } from "./site";

const HOME_URL = "https://advancedfrontends.com/";
const LOGO_URL = "https://advancedfrontends.com/wp-content/themes/advancedfrontends/assets/img/brand/favicon.svg";

type Post = {
  title: string;
  excerpt: string;
  date: string;
  link: string;
};
type Data = { posts: Post[]; cached: boolean; error?: string };

class RecentPosts extends HTMLElement {
  private data?: Data;
  private notice = "Waiting for the host…";
  private canOpen = false;
  private app = new App({ name: "recent-posts", version: "0.1.0" });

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
    void this.app.connect().then(() => {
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
          padding: 0.75rem 0.9rem 1rem;
          font: 14px/1.45 system-ui, sans-serif;
          background: #fff;
          color: #18181b;
        }
        .logo {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          margin: 0;
          padding: 0;
          border: 0;
          background: none;
          font: 700 22px "Space Grotesk", Inter, system-ui, sans-serif;
          color: #0f172a;
          text-decoration: none;
          text-align: left;
          cursor: pointer;
        }
        .logo span { color: #0B57D0; }
        .logo .wm { color: inherit; }
        .logo img { width: 28px; height: 28px; border-radius: 6px; }
        .logo:disabled { cursor: default; }
        ul { list-style: none; margin: 0.7rem 0 0; padding: 0; display: grid; gap: 0.55rem; }
        li {
          background: #f4f4f5;
          border: 1px solid #e4e4e7;
          border-radius: 12px;
          padding: 0.55rem 0.7rem 0.65rem;
        }
        h2 { margin: 0; font-size: 15px; line-height: 1.3; }
        h2 button {
          padding: 0;
          border: 0;
          background: none;
          color: inherit;
          font: inherit;
          font-weight: 650;
          text-align: left;
          cursor: pointer;
        }
        h2 button:disabled { cursor: default; }
        time, .excerpt { display: block; margin: 0.25rem 0 0; color: #52525b; }
        .excerpt { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
        .note { margin: 0.7rem 0 0; min-height: 1.2em; color: #52525b; }
      </style>
      <header></header>
      <ul id="list"></ul>
      <p class="note" id="notice"></p>
    `;
    text(root, "#notice", this.notice);
    root.querySelector("header")!.append(renderLogo(this.canOpen));
    const list = root.querySelector<HTMLUListElement>("#list")!;
    const posts = this.data?.posts ?? [];
    if (!this.data) {
      const item = document.createElement("li");
      item.textContent = "Waiting for the tool result…";
      list.append(item);
      return;
    }
    for (const post of posts) list.append(renderPost(post, this.canOpen));
    if (this.data.error && posts.length > 0) {
      text(root, "#notice", this.notice ? this.notice : `Showing a saved list. ${this.data.error}`);
    }
  }
}

function renderLogo(canOpen: boolean): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "logo";
  button.dataset.url = HOME_URL;
  button.disabled = !canOpen;
  const img = document.createElement("img");
  img.src = LOGO_URL;
  img.alt = "";
  img.width = 28;
  img.height = 28;
  const word = document.createElement("span");
  word.className = "wm";
  word.append("advanced");
  const mark = document.createElement("span");
  mark.textContent = "frontends";
  word.append(mark);
  button.append(img, word);
  return button;
}

function renderPost(post: Post, canOpen: boolean): HTMLLIElement {
  const item = document.createElement("li");
  const heading = document.createElement("h2");
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.url = post.link;
  button.textContent = post.title;
  button.disabled = !canOpen;
  heading.append(button);
  item.append(heading);
  const time = document.createElement("time");
  if (post.date) time.dateTime = post.date;
  time.textContent = formatDate(post.date);
  item.append(time);
  if (post.excerpt) {
    const excerpt = document.createElement("p");
    excerpt.className = "excerpt";
    excerpt.textContent = post.excerpt;
    item.append(excerpt);
  }
  return item;
}

/** WordPress `date` has no offset. Show the calendar day, not a host locale. */
function formatDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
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
