// DevKit: a small, dependency-free developer toolbox.
// Every tool runs locally in the browser; nothing is sent to a server.

type Tool = {
  id: string;
  name: string;
  hint: string;
  render: (root: HTMLElement) => void;
};

const $ = <T extends HTMLElement>(root: ParentNode, sel: string) => root.querySelector(sel) as T;

function h(html: string): HTMLElement {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function toast(msg: string) {
  const el = h(`<div class="toast">${escapeHtml(msg)}</div>`);
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1600);
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Copied to clipboard");
  } catch {
    toast("Copy failed: clipboard not available");
  }
}

function wireCopy(root: HTMLElement) {
  root.querySelectorAll<HTMLButtonElement>("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = $<HTMLTextAreaElement | HTMLInputElement>(root, btn.dataset.copy!);
      copy("value" in target ? target.value : (target as HTMLElement).textContent ?? "");
    });
  });
}

// ---------- Unicode-safe Base64 helpers ----------
function b64encode(text: string, urlSafe = false): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  const out = btoa(bin);
  return urlSafe ? out.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : out;
}

function b64decode(input: string): string {
  let s = input.trim().replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, "");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

// ---------- Tools ----------
const jsonTool: Tool = {
  id: "json",
  name: "JSON",
  hint: "Format, minify and validate",
  render(root) {
    root.append(
      h(`<section>
        <h2>JSON formatter &amp; validator</h2>
        <p class="sub">Paste JSON to pretty-print, minify or sort keys. Errors show the line and column.</p>
        <textarea id="in" spellcheck="false" placeholder='{"name":"DevKit","tools":["json","jwt"]}'></textarea>
        <div class="row">
          <button id="fmt" class="primary">Format</button>
          <button id="min">Minify</button>
          <button id="sort">Sort keys</button>
          <select id="indent" aria-label="Indent"><option value="2">2 spaces</option><option value="4">4 spaces</option><option value="tab">Tabs</option></select>
          <span id="status" class="status"></span>
        </div>
        <div class="out-head"><span>Output</span><button data-copy="#out" class="ghost">Copy</button></div>
        <textarea id="out" spellcheck="false" readonly></textarea>
      </section>`)
    );
    const inp = $<HTMLTextAreaElement>(root, "#in");
    const out = $<HTMLTextAreaElement>(root, "#out");
    const status = $(root, "#status");
    const indent = () => {
      const v = $<HTMLSelectElement>(root, "#indent").value;
      return v === "tab" ? "\t" : Number(v);
    };
    const sortKeys = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(sortKeys)
        : v && typeof v === "object"
          ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]))
          : v;
    const run = (mode: "fmt" | "min" | "sort") => {
      const src = inp.value;
      if (!src.trim()) { status.textContent = ""; out.value = ""; return; }
      try {
        let data = JSON.parse(src);
        if (mode === "sort") data = sortKeys(data);
        out.value = mode === "min" ? JSON.stringify(data) : JSON.stringify(data, null, indent());
        status.className = "status ok";
        status.textContent = `Valid JSON · ${new Blob([out.value]).size.toLocaleString()} bytes`;
      } catch (e) {
        const msg = (e as Error).message;
        const m = /position (\d+)/.exec(msg);
        let where = "";
        if (m) {
          const pos = Number(m[1]);
          const before = src.slice(0, pos).split("\n");
          where = ` (line ${before.length}, column ${before[before.length - 1].length + 1})`;
        }
        status.className = "status err";
        status.textContent = `Invalid JSON${where}: ${msg}`;
        out.value = "";
      }
    };
    $(root, "#fmt").onclick = () => run("fmt");
    $(root, "#min").onclick = () => run("min");
    $(root, "#sort").onclick = () => run("sort");
    inp.addEventListener("input", () => run("fmt"));
    wireCopy(root);
  },
};

const jwtTool: Tool = {
  id: "jwt",
  name: "JWT",
  hint: "Decode header and claims",
  render(root) {
    root.append(
      h(`<section>
        <h2>JWT decoder</h2>
        <p class="sub">Decodes the header and payload and explains the time claims. It does not verify the signature.</p>
        <textarea id="in" class="short" spellcheck="false" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."></textarea>
        <div id="status" class="status"></div>
        <div class="grid2">
          <div><div class="out-head"><span>Header</span><button data-copy="#hdr" class="ghost">Copy</button></div><pre id="hdr" class="code"></pre></div>
          <div><div class="out-head"><span>Payload</span><button data-copy="#pl" class="ghost">Copy</button></div><pre id="pl" class="code"></pre></div>
        </div>
        <div id="claims" class="claims"></div>
      </section>`)
    );
    const inp = $<HTMLTextAreaElement>(root, "#in");
    const status = $(root, "#status");
    const claims = $(root, "#claims");
    const run = () => {
      const token = inp.value.trim().replace(/^Bearer\s+/i, "");
      $(root, "#hdr").textContent = "";
      $(root, "#pl").textContent = "";
      claims.innerHTML = "";
      if (!token) { status.textContent = ""; return; }
      const parts = token.split(".");
      if (parts.length < 2) { status.className = "status err"; status.textContent = "A JWT has three parts separated by dots."; return; }
      try {
        const header = JSON.parse(b64decode(parts[0]));
        const payload = JSON.parse(b64decode(parts[1]));
        $(root, "#hdr").textContent = JSON.stringify(header, null, 2);
        $(root, "#pl").textContent = JSON.stringify(payload, null, 2);
        const now = Date.now() / 1000;
        const rows: string[] = [];
        for (const [k, label] of [["iat", "Issued at"], ["nbf", "Not before"], ["exp", "Expires"]] as const) {
          if (typeof payload[k] === "number") {
            const d = new Date(payload[k] * 1000);
            rows.push(`<div><b>${label}</b> <code>${k}</code> ${escapeHtml(d.toLocaleString())} <span class="muted">(${relative(payload[k] - now)})</span></div>`);
          }
        }
        claims.innerHTML = rows.join("");
        if (typeof payload.exp === "number" && payload.exp < now) {
          status.className = "status err";
          status.textContent = `Decoded · alg ${header.alg ?? "?"} · this token has expired`;
        } else {
          status.className = "status ok";
          status.textContent = `Decoded · alg ${header.alg ?? "?"}${parts[2] ? " · signature present (not verified)" : " · no signature"}`;
        }
      } catch {
        status.className = "status err";
        status.textContent = "Could not decode: the header or payload is not valid Base64URL JSON.";
      }
    };
    inp.addEventListener("input", run);
    wireCopy(root);
  },
};

function relative(seconds: number): string {
  const abs = Math.abs(seconds);
  const units: [number, string][] = [[86400, "day"], [3600, "hour"], [60, "minute"], [1, "second"]];
  for (const [size, name] of units) {
    if (abs >= size || size === 1) {
      const n = Math.round(abs / size);
      const s = `${n} ${name}${n === 1 ? "" : "s"}`;
      return seconds >= 0 ? `in ${s}` : `${s} ago`;
    }
  }
  return "now";
}

const encodeTool: Tool = {
  id: "encode",
  name: "Encode",
  hint: "Base64 and URL encoding",
  render(root) {
    root.append(
      h(`<section>
        <h2>Base64 &amp; URL encoding</h2>
        <p class="sub">Unicode-safe. Supports standard and URL-safe Base64.</p>
        <textarea id="in" spellcheck="false" placeholder="Type or paste text..."></textarea>
        <div class="row">
          <button data-op="b64e" class="primary">Base64 encode</button>
          <button data-op="b64u">Base64URL encode</button>
          <button data-op="b64d">Base64 decode</button>
          <button data-op="urle">URL encode</button>
          <button data-op="urld">URL decode</button>
          <span id="status" class="status"></span>
        </div>
        <div class="out-head"><span>Output</span><button data-copy="#out" class="ghost">Copy</button></div>
        <textarea id="out" spellcheck="false" readonly></textarea>
      </section>`)
    );
    const inp = $<HTMLTextAreaElement>(root, "#in");
    const out = $<HTMLTextAreaElement>(root, "#out");
    const status = $(root, "#status");
    const ops: Record<string, (s: string) => string> = {
      b64e: (s) => b64encode(s),
      b64u: (s) => b64encode(s, true),
      b64d: b64decode,
      urle: encodeURIComponent,
      urld: (s) => decodeURIComponent(s.replace(/\+/g, " ")),
    };
    root.querySelectorAll<HTMLButtonElement>("[data-op]").forEach((b) =>
      b.addEventListener("click", () => {
        try {
          out.value = ops[b.dataset.op!](inp.value);
          status.className = "status ok";
          status.textContent = `${b.textContent} · ${out.value.length} chars`;
        } catch {
          out.value = "";
          status.className = "status err";
          status.textContent = "Input is not valid for this operation.";
        }
      })
    );
    wireCopy(root);
  },
};

const hashTool: Tool = {
  id: "hash",
  name: "Hash",
  hint: "SHA-1, SHA-256, SHA-512",
  render(root) {
    root.append(
      h(`<section>
        <h2>Hash generator</h2>
        <p class="sub">Computed with the Web Crypto API as you type.</p>
        <textarea id="in" class="short" spellcheck="false" placeholder="Text to hash..."></textarea>
        <div id="list" class="hashes"></div>
      </section>`)
    );
    const algs = ["SHA-1", "SHA-256", "SHA-384", "SHA-512"];
    const list = $(root, "#list");
    list.innerHTML = algs
      .map((a, i) => `<div class="hash"><span class="label">${a}</span><code id="h${i}">-</code><button class="ghost" data-i="${i}">Copy</button></div>`)
      .join("");
    const inp = $<HTMLTextAreaElement>(root, "#in");
    const run = async () => {
      const data = new TextEncoder().encode(inp.value);
      for (let i = 0; i < algs.length; i++) {
        const buf = await crypto.subtle.digest(algs[i], data);
        $(root, `#h${i}`).textContent = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
      }
    };
    inp.addEventListener("input", run);
    list.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest("button");
      if (b) copy($(root, `#h${b.dataset.i}`).textContent ?? "");
    });
    run();
  },
};

const uuidTool: Tool = {
  id: "uuid",
  name: "UUID",
  hint: "Generate v4 UUIDs",
  render(root) {
    root.append(
      h(`<section>
        <h2>UUID generator</h2>
        <p class="sub">Random version 4 UUIDs from <code>crypto.randomUUID()</code>.</p>
        <div class="row">
          <label>How many <input id="n" type="number" min="1" max="500" value="5" /></label>
          <label class="check"><input id="upper" type="checkbox" /> Uppercase</label>
          <label class="check"><input id="nodash" type="checkbox" /> No dashes</label>
          <button id="gen" class="primary">Generate</button>
        </div>
        <div class="out-head"><span>Output</span><button data-copy="#out" class="ghost">Copy all</button></div>
        <textarea id="out" spellcheck="false" readonly></textarea>
      </section>`)
    );
    const gen = () => {
      const n = Math.min(500, Math.max(1, Number($<HTMLInputElement>(root, "#n").value) || 1));
      const upper = $<HTMLInputElement>(root, "#upper").checked;
      const nodash = $<HTMLInputElement>(root, "#nodash").checked;
      $<HTMLTextAreaElement>(root, "#out").value = Array.from({ length: n }, () => {
        let id: string = crypto.randomUUID();
        if (nodash) id = id.replace(/-/g, "");
        return upper ? id.toUpperCase() : id;
      }).join("\n");
    };
    $(root, "#gen").onclick = gen;
    root.querySelectorAll("input").forEach((i) => i.addEventListener("change", gen));
    gen();
    wireCopy(root);
  },
};

const timeTool: Tool = {
  id: "time",
  name: "Timestamp",
  hint: "Unix time converter",
  render(root) {
    root.append(
      h(`<section>
        <h2>Unix timestamp converter</h2>
        <p class="sub">Now: <code id="now"></code></p>
        <div class="row">
          <input id="ts" type="text" placeholder="1700000000 or 1700000000000" />
          <button id="toDate" class="primary">To date</button>
          <button id="useNow">Use now</button>
        </div>
        <div id="res" class="claims"></div>
        <div class="row" style="margin-top:1.25rem">
          <input id="dt" type="datetime-local" step="1" />
          <button id="toTs">To timestamp</button>
        </div>
        <div id="res2" class="claims"></div>
      </section>`)
    );
    const nowEl = $(root, "#now");
    const tick = () => (nowEl.textContent = String(Math.floor(Date.now() / 1000)));
    tick();
    const timer = setInterval(() => (document.body.contains(nowEl) ? tick() : clearInterval(timer)), 1000);
    const show = (d: Date, el: HTMLElement) => {
      if (isNaN(d.getTime())) { el.innerHTML = `<div class="err-text">Not a valid date.</div>`; return; }
      const rows = [
        ["Local", d.toLocaleString()],
        ["UTC", d.toUTCString()],
        ["ISO 8601", d.toISOString()],
        ["Seconds", String(Math.floor(d.getTime() / 1000))],
        ["Milliseconds", String(d.getTime())],
        ["Relative", relative((d.getTime() - Date.now()) / 1000)],
      ];
      el.innerHTML = rows.map(([k, v]) => `<div><b>${k}</b> <code>${escapeHtml(v)}</code></div>`).join("");
    };
    const toDate = () => {
      const raw = $<HTMLInputElement>(root, "#ts").value.trim();
      if (!raw) return;
      const n = Number(raw);
      show(new Date(raw.length >= 13 ? n : n * 1000), $(root, "#res"));
    };
    $(root, "#toDate").onclick = toDate;
    $(root, "#ts").addEventListener("keydown", (e) => (e as KeyboardEvent).key === "Enter" && toDate());
    $(root, "#useNow").onclick = () => { $<HTMLInputElement>(root, "#ts").value = String(Math.floor(Date.now() / 1000)); toDate(); };
    $(root, "#toTs").onclick = () => show(new Date($<HTMLInputElement>(root, "#dt").value), $(root, "#res2"));
  },
};

const regexTool: Tool = {
  id: "regex",
  name: "Regex",
  hint: "Test patterns live",
  render(root) {
    root.append(
      h(`<section>
        <h2>Regex tester</h2>
        <p class="sub">JavaScript regular expressions with live highlighting and capture groups.</p>
        <div class="row">
          <span class="slash">/</span><input id="re" type="text" class="mono grow" placeholder="(\\w+)@(\\w+)\\.com" />
          <span class="slash">/</span><input id="flags" type="text" class="mono flags" value="g" aria-label="Flags" />
        </div>
        <textarea id="in" spellcheck="false" placeholder="Test string...">Contact: ali@example.com, sara@devkit.com</textarea>
        <div id="status" class="status"></div>
        <div class="out-head"><span>Matches</span></div>
        <pre id="hl" class="code hl"></pre>
        <div id="groups" class="claims"></div>
      </section>`)
    );
    const run = () => {
      const src = $<HTMLInputElement>(root, "#re").value;
      let flags = $<HTMLInputElement>(root, "#flags").value;
      const text = $<HTMLTextAreaElement>(root, "#in").value;
      const status = $(root, "#status");
      const hl = $(root, "#hl");
      const groups = $(root, "#groups");
      groups.innerHTML = "";
      if (!src) { hl.textContent = text; status.textContent = ""; return; }
      let re: RegExp;
      try {
        if (!flags.includes("g")) flags += "g";
        re = new RegExp(src, flags);
      } catch (e) {
        status.className = "status err";
        status.textContent = (e as Error).message;
        hl.textContent = text;
        return;
      }
      const matches = [...text.matchAll(re)].slice(0, 1000);
      let html = "";
      let last = 0;
      for (const m of matches) {
        const i = m.index ?? 0;
        html += escapeHtml(text.slice(last, i)) + `<mark>${escapeHtml(m[0]) || "&#8203;"}</mark>`;
        last = i + m[0].length;
      }
      hl.innerHTML = html + escapeHtml(text.slice(last));
      status.className = matches.length ? "status ok" : "status";
      status.textContent = `${matches.length} match${matches.length === 1 ? "" : "es"}`;
      groups.innerHTML = matches
        .slice(0, 50)
        .map((m, n) => {
          const g = m.slice(1).map((v, j) => `<code>$${j + 1}: ${escapeHtml(v ?? "undefined")}</code>`).join(" ");
          return `<div><b>#${n + 1}</b> <code>${escapeHtml(m[0])}</code> <span class="muted">at ${m.index}</span> ${g}</div>`;
        })
        .join("");
    };
    root.querySelectorAll("input, textarea").forEach((el) => el.addEventListener("input", run));
    run();
  },
};

const tools: Tool[] = [jsonTool, jwtTool, encodeTool, hashTool, uuidTool, timeTool, regexTool];

// ---------- Shell ----------
const nav = document.getElementById("nav")!;
const panel = document.getElementById("panel")!;

nav.innerHTML = tools
  .map((t) => `<a href="#${t.id}" data-id="${t.id}"><span class="n">${t.name}</span><span class="h">${t.hint}</span></a>`)
  .join("");

function open(id: string) {
  const tool = tools.find((t) => t.id === id) ?? tools[0];
  nav.querySelectorAll("a").forEach((a) => a.classList.toggle("active", a.dataset.id === tool.id));
  panel.innerHTML = "";
  tool.render(panel);
  document.title = `${tool.name} · DevKit`;
  panel.querySelector<HTMLElement>("textarea, input")?.focus();
}

window.addEventListener("hashchange", () => open(location.hash.slice(1)));
open(location.hash.slice(1));
