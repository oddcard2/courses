/* Shared lab component (lab.js) · v1
 * Hands-on steps: where to run each step, a command block with a Copy button, and what you should see.
 * Works inside shared-engine lessons (course.js calls Lab.init on every lesson it opens) and on any
 * standalone page that loads lab.css + lab.js (it initialises itself when the page loads).
 * Usage and examples: shared/COMPONENTS.md → "Lab".
 *
 * Markup
 * ------
 *   <ol class="lab-steps" id="wal-lab">                       id is needed only for done ticks
 *     <li class="lab-step">
 *       <h3 class="lab-t">Start PostgreSQL</h3>
 *       <p class="lab-where">Your laptop</p>                   optional: terminal, VM, tool
 *       <pre class="lab-cmd"><code>docker run …</code></pre>  one or more; each gets a Copy button
 *       <p class="lab-look">You should see …</p>               optional: expected output
 *     </li>
 *   </ol>
 *   In HTML write "<" as &lt; and "&" as &amp; inside <code>.
 *
 * Options
 * -------
 *   data-ticks on .lab-steps     adds a "done" checkbox to every step, saved per lab (needs an id and a store)
 *   {{NAME}} in a command or     a placeholder filled from the course's values (see Lab.setValues). Only
 *   .lab-look text               UPPERCASE names count, so Docker/Go templates like {{.Id}} stay as written.
 *
 * API (window.Lab)
 * ----------------
 *   Lab.init(root, { store })    set up every .lab-steps inside root; store = { get(k, d), set(k, v) },
 *                                e.g. the engine's lesson store. Safe to call twice.
 *   Lab.setValues(get)           get(NAME) returns a string (fill it in), "" or null (known but not set yet:
 *                                shown as a highlighted <NAME>), or undefined (not a value: left as written).
 *   Lab.refresh()                re-fill placeholders after values change.
 */
(function () {
"use strict";
if (window.Lab) return;

const TOKEN = /\{\{([A-Z][A-Z0-9_]*)\}\}/g;
let getValue = () => undefined;
const labs = []; // { el, render } for refresh()

const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// Plain text with placeholders filled; unset ones become <NAME> so a pasted command fails loudly.
function fillText(src) {
  return src.replace(TOKEN, (m, k) => { const v = getValue(k); return v === undefined ? m : (v ? String(v) : `<${k}>`); });
}
// HTML-escaped text with placeholders filled; unset ones are marked.
function fillHTML(src) {
  let out = "", last = 0;
  src.replace(TOKEN, (m, k, at) => {
    const v = getValue(k);
    out += esc(src.slice(last, at)); last = at + m.length;
    out += v === undefined ? esc(m) : v ? esc(v) : `<mark class="lab-ph" title="Not set yet">&lt;${k}&gt;</mark>`;
    return m;
  });
  return out + esc(src.slice(last));
}
// .lab-look may contain markup (<b>, <code>): fill placeholders in its text nodes only.
function fillNodes(node, originals) {
  originals.forEach(([t, src]) => {
    if (!TOKEN.test(src)) return; TOKEN.lastIndex = 0;
    const span = document.createElement("span"); span.innerHTML = fillHTML(src);
    t.replaceWith(...span.childNodes);
  });
}

function copyText(text, btn, codeEl, status) {
  const say = (label, msg) => {
    btn.textContent = label; status.textContent = msg;
    clearTimeout(btn._t); btn._t = setTimeout(() => { btn.textContent = "Copy"; status.textContent = ""; }, 1800);
  };
  const fallback = () => {
    const r = document.createRange(); r.selectNodeContents(codeEl);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    let ok = false; try { ok = document.execCommand("copy"); } catch (e) { /* not allowed */ }
    if (ok) say("Copied", "Command copied.");
    else say("Selected", "Command selected: press Ctrl+C (⌘C on a Mac) to copy.");
  };
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(() => say("Copied", "Command copied."), fallback);
  } else fallback();
}

function setup(list, store) {
  if (list.dataset.labReady) return;
  list.dataset.labReady = "1";
  const steps = Array.from(list.querySelectorAll(":scope > .lab-step"));
  const ticks = list.hasAttribute("data-ticks") && list.id && store;
  const saved = ticks ? (store.get("lab", {})[list.id] || []) : [];
  const status = document.createElement("p");
  status.className = "lab-status"; status.setAttribute("aria-live", "polite");
  list.after(status);
  const renders = [];

  steps.forEach((step, i) => {
    // commands: remember the source once, then render with placeholders filled
    step.querySelectorAll("pre.lab-cmd").forEach(pre => {
      const code = pre.querySelector("code") || pre;
      const src = code.textContent.replace(/\n$/, "");
      const wrap = document.createElement("div"); wrap.className = "lab-cmdwrap";
      pre.replaceWith(wrap); wrap.appendChild(pre);
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "lab-copy"; btn.textContent = "Copy";
      const title = step.querySelector(".lab-t");
      btn.setAttribute("aria-label", "Copy command" + (title ? ": " + title.textContent.trim() : ""));
      btn.addEventListener("click", () => copyText(fillText(src), btn, code, status));
      wrap.appendChild(btn);
      const render = () => { code.innerHTML = fillHTML(src); };
      render(); renders.push(render);
    });
    // expected output: fill placeholders in text nodes
    step.querySelectorAll(".lab-look").forEach(look => {
      const tpl = look.innerHTML;
      const render = () => {
        look.innerHTML = tpl;
        const w = document.createTreeWalker(look, NodeFilter.SHOW_TEXT);
        const nodes = []; while (w.nextNode()) nodes.push([w.currentNode, w.currentNode.nodeValue]);
        fillNodes(look, nodes);
      };
      render(); renders.push(render);
    });
    if (ticks) {
      const cb = document.createElement("input");
      cb.type = "checkbox"; cb.className = "lab-done";
      cb.id = `${list.id}-done-${i + 1}`;
      const title = step.querySelector(".lab-t");
      cb.setAttribute("aria-label", "Done: step " + (i + 1) + (title ? ", " + title.textContent.trim() : ""));
      cb.checked = saved.includes(i);
      step.classList.toggle("is-done", cb.checked);
      cb.addEventListener("change", () => {
        const all = store.get("lab", {});
        const set = new Set(all[list.id] || []);
        cb.checked ? set.add(i) : set.delete(i);
        all[list.id] = Array.from(set).sort((a, b) => a - b);
        store.set("lab", all);
        step.classList.toggle("is-done", cb.checked);
      });
      step.prepend(cb);
      list.classList.add("has-ticks");
    }
  });
  labs.push({ el: list, render: () => renders.forEach(f => f()) });
}

function init(root, opts) {
  const store = opts && opts.store;
  (root || document).querySelectorAll(".lab-steps").forEach(list => setup(list, store));
}
function refresh() {
  for (let i = labs.length - 1; i >= 0; i--) {
    if (!labs[i].el.isConnected) labs.splice(i, 1); // the lesson was closed
    else labs[i].render();
  }
}
function setValues(get) { getValue = typeof get === "function" ? get : () => undefined; refresh(); }

window.Lab = { init, refresh, setValues, version: "1" };

// Standalone pages: set up labs that are already in the page. (In engine lessons course.js calls init.)
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => init(document));
else init(document);
})();
