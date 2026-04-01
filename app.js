const tagListEl = document.getElementById("tag-list");
const postsEl = document.getElementById("post-list");
const contentEl = document.getElementById("post-content");
const searchEl = document.getElementById("search");
const mobileQuery = window.matchMedia("(max-width: 768px)");

let POSTS = [];
let activeTag = "All";
let activePost = null;
let readState = JSON.parse(localStorage.getItem("readState") || "{}");

function mdToHtml(md) {
  let html = md
    // code blocks (fenced)
    .replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) =>
      `<pre><code class="${lang}">${code.replace(/</g, "&lt;")}</code></pre>`)
    // inline code
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    // headings
    .replace(/^### (.*)$/gm, "<h3>$1</h3>")
    .replace(/^## (.*)$/gm, "<h2>$1</h2>")
    .replace(/^# (.*)$/gm, "<h1>$1</h1>")
    // horizontal rule
    .replace(/^---$/gm, "<hr>")
    // bold & italic
    .replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    // images
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img alt="$1" src="$2">')
    // links
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
    // blockquotes
    .replace(/^> (.*)$/gm, "<blockquote>$1</blockquote>")
    // unordered lists
    .replace(/^[*-] (.*)$/gm, "<li>$1</li>")
    // ordered lists
    .replace(/^\d+\. (.*)$/gm, "<li>$1</li>");

  // wrap consecutive <li> in <ul>
  html = html.replace(/((?:<li>.*<\/li>\n?)+)/g, "<ul>$1</ul>");
  // merge consecutive blockquotes
  html = html.replace(/<\/blockquote>\n<blockquote>/g, "<br>");

  // paragraphs: split on double newline, wrap non-block content
  const blocks = html.split(/\n\n+/);
  html = blocks.map(b => {
    const trimmed = b.trim();
    if (!trimmed) return "";
    if (/^<(h[1-6]|pre|ul|ol|blockquote|hr|li)/.test(trimmed)) return trimmed;
    return `<p>${trimmed.replace(/\n/g, "<br>")}</p>`;
  }).join("\n");

  return html;
}

async function loadPosts() {
  const loads = POST_FILES.map(async f => {
    try {
      const res = await fetch(`posts/${f}`);
      if (!res.ok) return null;
      const raw = await res.text();
      return parsePost(raw, f);
    } catch {
      return null;
    }
  });
  const results = await Promise.all(loads);
  POSTS = results.filter(Boolean);
  POSTS.sort((a, b) => b.date - a.date);
}

function parsePost(raw, file) {
  const m = raw.match(/---([\s\S]*?)---([\s\S]*)/);
  if (!m) return null;
  const meta = {};
  m[1].trim().split("\n").forEach(l => {
    const [k, ...v] = l.split(":");
    meta[k.trim()] = v.join(":").trim();
  });
  const body = m[2].trim();
  return {
    id: file.replace(".md", ""),
    title: meta.title || file,
    date: new Date(meta.date || Date.now()),
    tags: (meta.tags || "").split(",").map(t => t.trim()).filter(Boolean),
    body: mdToHtml(body),
    preview: body.replace(/[#>*_`\[\]()!-]/g, "").replace(/\n+/g, " ").slice(0, 100)
  };
}

function group(date) {
  const d = new Date(date);
  const now = new Date();
  const diff = (now - d) / (1000 * 60 * 60 * 24);
  if (diff < 1) return "Today";
  if (diff < 2) return "Yesterday";
  if (diff < 7) return "Last 7 Days";
  if (diff < 30) return "Last 30 Days";
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function renderTags() {
  const tags = ["All", ...new Set(POSTS.flatMap(p => p.tags))];
  tagListEl.innerHTML = "";
  tags.forEach(t => {
    const d = document.createElement("div");
    d.className = "tag" + (t === activeTag ? " active" : "");
    d.textContent = t;
    d.onclick = () => { activeTag = t; renderTags(); renderPosts(); };
    tagListEl.appendChild(d);
  });
}

function renderPosts() {
  postsEl.innerHTML = "";
  let list = activeTag === "All" ? POSTS : POSTS.filter(p => p.tags.includes(activeTag));
  const q = searchEl.value.toLowerCase();
  if (q) list = list.filter(p =>
    p.title.toLowerCase().includes(q) ||
    p.preview.toLowerCase().includes(q)
  );
  const groups = {};
  list.forEach(p => {
    const g = group(p.date);
    groups[g] = groups[g] || [];
    groups[g].push(p);
  });
  const order = ["Today", "Yesterday", "Last 7 Days", "Last 30 Days"];
  const allGroups = [...new Set([...order, ...Object.keys(groups)])];
  allGroups.forEach(g => {
    if (!groups[g]) return;
    const h = document.createElement("div");
    h.className = "group";
    h.textContent = g;
    postsEl.appendChild(h);
    groups[g].forEach(p => {
      const d = document.createElement("div");
      d.className = "post" + (activePost && p.id === activePost.id ? " active" : "");
      if (!readState[p.id]) {
        const dot = document.createElement("div");
        dot.className = "unread-dot";
        d.appendChild(dot);
      }
      const t = document.createElement("div");
      t.innerHTML = `<strong>${p.title}</strong><div class="post-preview">${p.preview}...</div>`;
      d.appendChild(t);
      d.onclick = () => openPost(p);
      postsEl.appendChild(d);
    });
  });
}

function openPost(p) {
  activePost = p;
  readState[p.id] = true;
  localStorage.setItem("readState", JSON.stringify(readState));
  contentEl.innerHTML = p.body;
  if (mobileQuery.matches) {
    document.getElementById("posts").style.display = "none";
    document.getElementById("content").style.display = "flex";
  }
  renderPosts();
}

searchEl.oninput = renderPosts;

document.getElementById("mobile-back").onclick = () => {
  document.getElementById("posts").style.display = "";
  document.getElementById("content").style.display = "";
};

document.getElementById("toggle-tags").onclick = () =>
  document.getElementById("tags").classList.toggle("collapsed");

document.getElementById("back").onclick = () => history.back();
document.getElementById("fullscreen").onclick = () =>
  document.documentElement.requestFullscreen?.();
document.getElementById("about").onclick = showAbout;
document.getElementById("footer-about").onclick = e => { e.preventDefault(); showAbout(); };
document.getElementById("share").onclick = async () => {
  if (!activePost) return;
  if (navigator.share) {
    navigator.share({ title: activePost.title, url: location.href });
  } else {
    await navigator.clipboard.writeText(location.href);
  }
};

function showAbout() {
  activePost = null;
  renderPosts();
  contentEl.innerHTML = "<h2>About MobileNotes</h2><p>A Notes-inspired blog. Add posts by committing Markdown files to the <code>posts/</code> directory.</p>";
}

mobileQuery.addEventListener("change", () => {
  document.getElementById("posts").style.display = "";
  document.getElementById("content").style.display = "";
});

(async () => {
  await loadPosts();
  renderTags();
  renderPosts();
  if (POSTS.length) openPost(POSTS[0]);
})();
