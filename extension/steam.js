// CS2Police report helper for Steam Community profile pages.
// It runs only when the page was opened from cs2police.com's "Report on Steam" button, which adds a "#cs2p=" fragment
// holding the reason and the report text. It opens Steam's own report form and fills it in. It NEVER presses Submit:
// the report is sent only when the user presses Steam's button. It makes no network requests and stores nothing.
(function () {
  "use strict";
  var m = /[#&]cs2p=([A-Za-z0-9_-]{8,6000})/.exec(location.hash);
  if (!m) return;
  var payload;
  try {
    var b64 = m[1].replace(/-/g, "+").replace(/_/g, "/");
    var bin = atob(b64 + "===".slice((b64.length + 3) % 4));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    payload = JSON.parse(new TextDecoder().decode(bytes));
  } catch (e) { return; }
  // Remove the fragment so a reload or a shared link does not repeat this.
  try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}

  var REASONS = {
    aim_hacking: { label: "Aim hacking", words: ["cheat", "hack"] },
    wall_hacking: { label: "Wall hacking", words: ["cheat", "hack"] },
    other_hacking: { label: "Other cheat software", words: ["cheat", "hack"] },
    griefing: { label: "Griefing", words: ["grief", "abusive", "harass", "behav"] },
    abusive_comms: { label: "Abusive communications or profile", words: ["abusive", "harass", "inappropriate", "offensive", "behav"] }
  };
  if (!payload || typeof payload.t !== "string" || !Object.prototype.hasOwnProperty.call(REASONS, payload.r)) return;
  var text = payload.t.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").slice(0, 2500);
  var reason = REASONS[payload.r];
  if (!text) return;

  // ——— Helper panel (always shown, so the user has the text even if Steam's page changes) ———
  var host = document.createElement("div");
  host.id = "cs2police-report-helper";
  host.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;width:340px;max-width:calc(100vw - 32px);";
  var root = host.attachShadow({ mode: "closed" });
  var css = document.createElement("style");
  css.textContent =
    ".box{font:14px/1.45 system-ui,-apple-system,'Segoe UI',sans-serif;background:#0B111B;color:#E6EDF7;border:1px solid #33507D;border-radius:12px;padding:14px;box-shadow:0 12px 40px rgba(0,0,0,.6)}" +
    "h2{margin:0 0 6px;font-size:15px}h2 b{color:#428DFF}p{margin:0 0 8px;color:#A3B3CC}" +
    "ol{margin:0 0 10px;padding-left:18px;color:#A3B3CC}li.ok{color:#7ee2a8}li.miss{color:#fbbf24}" +
    "textarea{width:100%;box-sizing:border-box;height:92px;background:#142238;color:#E6EDF7;border:1px solid #33507D;border-radius:8px;padding:8px;font:12px/1.4 ui-monospace,monospace;resize:vertical}" +
    ".row{display:flex;gap:8px;margin-top:8px}button{flex:1;min-height:36px;border:0;border-radius:8px;background:#428DFF;color:#06101F;font-weight:700;cursor:pointer}" +
    "button.ghost{background:#142238;color:#E6EDF7;border:1px solid #33507D}small{display:block;margin-top:8px;color:#8496B3}";
  var box = document.createElement("div");
  box.className = "box";
  function el(tag, txt, cls) { var e = document.createElement(tag); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; }
  var h = el("h2"); h.appendChild(document.createTextNode("CS2")); h.appendChild(el("b", "POLICE")); h.appendChild(document.createTextNode(" report helper"));
  var lead = el("p", "Reason: " + reason.label + ". Check the form, then press Steam's Submit button yourself.");
  var steps = el("ol");
  var sOpen = el("li", "Opening Steam's report form…");
  var sReason = el("li", "Selecting the reason…");
  var sText = el("li", "Filling in the report text…");
  steps.appendChild(sOpen); steps.appendChild(sReason); steps.appendChild(sText);
  var ta = el("textarea"); ta.readOnly = true; ta.value = text;
  var row = el("div", null, "row");
  var copyBtn = el("button", "Copy text");
  var closeBtn = el("button", "Close", "ghost");
  row.appendChild(copyBtn); row.appendChild(closeBtn);
  var note = el("small", "Nothing is sent by CS2Police. The report is yours and is submitted only when you press Submit in Steam.");
  box.appendChild(h); box.appendChild(lead); box.appendChild(steps); box.appendChild(ta); box.appendChild(row); box.appendChild(note);
  root.appendChild(css); root.appendChild(box);
  copyBtn.addEventListener("click", function () {
    navigator.clipboard.writeText(text).then(function () { copyBtn.textContent = "Copied"; setTimeout(function () { copyBtn.textContent = "Copy text"; }, 1800); }, function () { ta.focus(); ta.select(); });
  });
  closeBtn.addEventListener("click", function () { stop(); host.remove(); });
  function mark(li, ok, msg) { li.className = ok ? "ok" : "miss"; li.textContent = (ok ? "✓ " : "• ") + msg; }

  // ——— Best-effort form filling. Every step degrades to a manual instruction; nothing here submits. ———
  var done = { open: false, reason: false, text: false };
  var observer = null, timer = null, deadline = Date.now() + 20000;
  function stop() { if (observer) observer.disconnect(); if (timer) clearInterval(timer); }
  function visible(e) { var r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
  function txt(e) { return (e.textContent || "").replace(/\s+/g, " ").trim().toLowerCase(); }
  function inHelper(e) { return host.contains(e); }

  function openForm() {
    if (done.open) return;
    var items = document.querySelectorAll("a, button, [role=button], [role=menuitem], .popup_menu_item");
    for (var i = 0; i < items.length; i++) {
      var e = items[i], t = txt(e);
      if (inHelper(e) || t.length > 40) continue;
      if (/^report (this )?(player|profile|user)$/.test(t) || t === "report violation") {
        done.open = true;
        e.click();
        mark(sOpen, true, "Opened Steam's report form");
        return;
      }
    }
  }
  function setValue(field, value) {
    var proto = field.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    var setter = Object.getOwnPropertyDescriptor(proto, "value");
    if (setter && setter.set) setter.set.call(field, value); else field.value = value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function dialogs() {
    return document.querySelectorAll(".newmodal, .modal_frame, [role=dialog], .ModalPosition, .FullModalOverlay, [class*='Modal']");
  }
  function fill() {
    var ds = dialogs();
    for (var d = 0; d < ds.length; d++) {
      var dlg = ds[d];
      if (inHelper(dlg) || !visible(dlg)) continue;
      if (!done.reason) {
        var opts = dlg.querySelectorAll("label, [role=radio], [role=option], [role=button], button, option, a");
        for (var o = 0; o < opts.length && !done.reason; o++) {
          var t = txt(opts[o]);
          if (!t || t.length > 80 || /submit|cancel|close|^ok$|send/.test(t)) continue;
          for (var w = 0; w < reason.words.length; w++) {
            if (t.indexOf(reason.words[w]) !== -1) {
              if (opts[o].tagName === "OPTION") { opts[o].selected = true; opts[o].parentElement.dispatchEvent(new Event("change", { bubbles: true })); }
              else opts[o].click();
              done.reason = true;
              mark(sReason, true, "Selected a matching reason — please check it");
              break;
            }
          }
        }
      }
      if (!done.text) {
        var field = dlg.querySelector("textarea");
        if (field && visible(field)) {
          setValue(field, text);
          done.text = true;
          mark(sText, true, "Filled in the report text");
        }
      }
    }
  }
  function tick() {
    openForm();
    if (done.open) fill();
    if ((done.open && done.text && done.reason) || Date.now() > deadline) {
      stop();
      if (!done.open) mark(sOpen, false, "Could not find Steam's Report button. Sign in to Steam, then use the profile's “…” menu → Report Player.");
      if (!done.reason) mark(sReason, false, "Choose the reason in Steam's form: " + reason.label + ".");
      if (!done.text) mark(sText, false, "Paste the text below into Steam's form (Copy text).");
    }
  }
  function start() {
    document.documentElement.appendChild(host);
    observer = new MutationObserver(tick);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    timer = setInterval(tick, 500);
    tick();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
