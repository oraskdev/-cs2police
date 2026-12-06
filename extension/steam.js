// CS2Police report helper for Steam Community profile pages.
//
// It fills Steam's OWN report form (reason + text) so the user only has to press Steam's Submit button.
// It NEVER presses Submit, makes no network requests, reads no cookies and stores nothing. Two triggers:
//   1. The page was opened from cs2police.com's "Report on Steam" button, which carries the reason and text
//      in a "#cs2p=" URL fragment (fragments are never sent to any server).
//   2. The extension popup sends a reason for the profile already open in the tab.
(function () {
  "use strict";
  // The popup may inject this file into a tab that already has it; run it once per page.
  if (window.__cs2pHelperLoaded) return;
  window.__cs2pHelperLoaded = true;
  var VERSION = (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.getManifest) ? chrome.runtime.getManifest().version : "dev";

  // Reason -> the label used in the report text, and the words used to find Steam's matching reason option.
  // "steps": phrases to look for in each step of Steam's report wizard, best match first. Steam's profile report
  // has no griefing choice, so griefing goes under harassment (in-match griefing is best reported in the game).
  var CHEAT_STEPS = ["cheating in a game", "counter-strike 2", "counter-strike", "cs2", "cheat", "hack"];
  var REASONS = {
    aim_hacking: { report: "aim hacking", steps: CHEAT_STEPS.concat(["aim"]) },
    wall_hacking: { report: "wall hacking", steps: CHEAT_STEPS.concat(["wall", "esp"]) },
    other_hacking: { report: "other cheat software", steps: CHEAT_STEPS },
    griefing: { report: "griefing", steps: ["spamming, annoying or harassing", "harass", "grief", "counter-strike 2", "counter-strike", "annoying"] },
    abusive_comms: { report: "abusive communications or profile", steps: ["spamming, annoying or harassing", "harass", "offensive", "abusive", "counter-strike 2", "counter-strike"] }
  };

  function clean(s) { return String(s == null ? "" : s).replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim(); }

  // The SteamID64 and persona name of the profile this page shows, read from the page only.
  function pageProfile() {
    var id = (/\/profiles\/(7656119\d{10})/.exec(location.pathname) || [])[1];
    if (!id) { var m = /"steamid"\s*:\s*"(7656119\d{10})"/.exec(document.documentElement.innerHTML); if (m) id = m[1]; }
    var nameEl = document.querySelector(".actual_persona_name");
    var name = nameEl ? clean(nameEl.textContent) : clean((/Steam Community :: (.+)$/.exec(document.title) || [])[1]);
    return { id: id || null, name: name.slice(0, 64) };
  }

  // The same report text the website builds, so both entry points read identically.
  function composeText(reasonKey) {
    var p = pageProfile();
    if (!p.id) return null;
    var lines = ["Counter-Strike 2 report: suspected " + REASONS[reasonKey].report + "."];
    lines.push("Player: " + (p.name ? p.name + " " : "") + "(SteamID64 " + p.id + ")");
    return lines.join("\n");
  }

  // Click a Steam element. Steam links written as href="javascript:…" are blocked when an extension clicks them,
  // so those are pressed from inside the page by background.js (never the Submit button).
  function press(e) {
    var a = e.closest ? e.closest('a[href^="javascript:"]') : null;
    if (a && typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
      a.setAttribute("data-cs2p-press", "1");
      try { chrome.runtime.sendMessage({ cs2pPress: true }); return; } catch (x) { a.removeAttribute("data-cs2p-press"); }
    }
    e.click();
  }
  function el(tag, txt, cls) { var e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; }
  function txt(e) { return (e.textContent || "").replace(/\s+/g, " ").trim().toLowerCase(); }
  function visible(e) { var r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
  function dialogs() { return document.querySelectorAll(".newmodal, .modal_frame, [role=dialog], .ModalPosition, .FullModalOverlay, [class*='Modal']"); }

  var activeHost = null;

  function run(reasonKey, providedText) {
    var reason = REASONS[reasonKey];
    if (!reason) return;
    var text = clean(providedText) || composeText(reasonKey);
    if (!text) return;
    text = text.slice(0, 2500);

    if (activeHost) { try { activeHost.remove(); } catch (e) {} activeHost = null; }

    // ——— Floating helper panel (shadow DOM, so Steam's styles can't touch it) ———
    var host = document.createElement("div");
    activeHost = host;
    host.id = "cs2police-report-helper";
    host.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;width:340px;max-width:calc(100vw - 32px);";
    var root = host.attachShadow({ mode: "open" });
    // Steam closes its report box on any press outside it, and to Steam this panel is "outside". Swallow presses
    // that start in the panel before Steam's own listeners see them (window capture runs first), so pressing
    // Copy or selecting text here never closes Steam's form. Clicks still reach the panel's buttons, then stop at
    // the host so Steam's click handlers never see them either.
    // Clicks are swallowed too, so the panel's two buttons are run from here rather than from their own listeners.
    ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend", "focusin", "click", "dblclick", "keydown", "keyup"].forEach(function (type) {
      window.addEventListener(type, function (ev) {
        if (activeHost !== host || !ev.composedPath) return;
        var path = ev.composedPath();
        if (path.indexOf(host) === -1) return;
        ev.stopImmediatePropagation();
        if (type === "click") { if (path.indexOf(copyBtn) !== -1) doCopy(); else if (path.indexOf(closeBtn) !== -1) doClose(); else if (path.indexOf(diagBtn) !== -1) doDiag(); }
      }, true);
    });
    var css = el("style");
    css.textContent =
      ".box{font:14px/1.45 system-ui,-apple-system,'Segoe UI',sans-serif;background:#0B111B;color:#E6EDF7;border:1px solid #33507D;border-radius:12px;padding:14px;box-shadow:0 12px 40px rgba(0,0,0,.6)}" +
      "h2{margin:0 0 6px;font-size:15px}h2 b{color:#428DFF}p{margin:0 0 8px;color:#A3B3CC}" +
      ".cta{margin:4px 0 8px;padding:9px 10px;border-radius:8px;background:rgba(66,141,255,.14);border:1px solid #33507D;color:#E6EDF7;font-weight:700;display:none}" +
      "ol{margin:0 0 10px;padding-left:18px;color:#A3B3CC}li.ok{color:#7ee2a8}li.miss{color:#fbbf24}" +
      "textarea{width:100%;box-sizing:border-box;height:88px;background:#142238;color:#E6EDF7;border:1px solid #33507D;border-radius:8px;padding:8px;font:12px/1.4 ui-monospace,monospace;resize:vertical}" +
      ".row{display:flex;gap:8px;margin-top:8px}button{flex:1;min-height:36px;border:0;border-radius:8px;background:#428DFF;color:#06101F;font-weight:700;cursor:pointer}" +
      "button.ghost{background:#142238;color:#E6EDF7;border:1px solid #33507D}small{display:block;margin-top:8px;color:#8496B3}h2 small.ver{display:inline;margin:0;font-weight:400;font-size:11px}" +
      "button.link{flex:none;min-height:0;margin-top:8px;padding:0;background:none;border:0;color:#8496B3;font-weight:400;font-size:12px;text-decoration:underline;cursor:pointer}";
    var box = el("div", null, "box");
    var h = el("h2"); h.appendChild(document.createTextNode("CS2")); h.appendChild(el("b", "POLICE")); h.appendChild(document.createTextNode(" report helper ")); h.appendChild(el("small", "v" + VERSION, "ver"));
    var lead = el("p", "Filling in Steam's report form for suspected " + reason.report + ". Check it, then press Steam's own Submit button.");
    var cta = el("div", "", "cta");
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
    var diagBtn = el("button", "Not working? Copy details for CS2Police support", "link");
    var note = el("small", "Nothing is sent by CS2Police. The report is yours and is submitted only when you press Submit in Steam.");
    box.appendChild(h); box.appendChild(lead); box.appendChild(cta); box.appendChild(steps); box.appendChild(ta); box.appendChild(row); box.appendChild(note); box.appendChild(diagBtn);
    root.appendChild(css); root.appendChild(box);
    function doCopy() {
      navigator.clipboard.writeText(text).then(function () { copyBtn.textContent = "Copied"; setTimeout(function () { copyBtn.textContent = "Copy text"; }, 1800); }, function () { ta.focus(); ta.select(); });
    }
    // What the helper saw: its own step log and the visible report dialog's markup (scripts, styles and
    // images removed). Copied only when the user presses the button, so they can paste it to support.
    var log = [];
    function note2(m) { log.push(Math.round((Date.now() - started) / 100) / 10 + "s " + m); if (log.length > 60) log.shift(); }
    var started = Date.now();
    function doDiag() {
      var dlg = null, all = document.querySelectorAll(".report_profile_ctn, .newmodal");
      for (var i = 0; i < all.length && !dlg; i++) if (visible(all[i])) dlg = all[i];
      var html = "(no visible report dialog)";
      if (dlg) {
        var c = dlg.cloneNode(true);
        [].forEach.call(c.querySelectorAll("script, style, img, svg"), function (n) { n.remove(); });
        html = c.outerHTML.replace(/\s+/g, " ").slice(0, 20000);
      }
      var out = ["CS2Police helper v" + VERSION, "url: " + location.origin + location.pathname, "reason: " + reasonKey, "state: " + JSON.stringify(done), "log:", log.join("\n"), "dialog:", html].join("\n");
      navigator.clipboard.writeText(out).then(function () { diagBtn.textContent = "Copied. Paste it to CS2Police support."; }, function () { ta.value = out; ta.focus(); ta.select(); diagBtn.textContent = "Select-all and copy the box above."; });
    }
    function doClose() { stop(); host.remove(); if (activeHost === host) activeHost = null; }
    function mark(li, ok, m) { li.className = ok ? "ok" : "miss"; li.textContent = (ok ? "✓ " : "• ") + m; }

    var done = { open: false, reason: false, text: false, game: false, pointed: false };
    // Steam's wizard waits for the user if a step has no matching choice, so allow time for that.
    var observer = null, timer = null, deadline = Date.now() + 180000;
    var stepsClicked = {}, reportOpened = false, waitingOnUser = false;
    function stop() { if (observer) observer.disconnect(); if (timer) clearInterval(timer); }
    function inHelper(e) { return host.contains(e); }
    function say(m) { cta.textContent = m; cta.style.display = m ? "block" : "none"; }

    function openForm() {
      if (done.open) return;
      var already = [].slice.call(document.querySelectorAll(".report_profile_ctn")).filter(visible)[0];
      if (already) { done.open = true; mark(sOpen, true, "Steam's report form is open"); return; }
      var items = document.querySelectorAll("a, button, [role=button], [role=menuitem], .popup_menu_item");
      for (var i = 0; i < items.length; i++) {
        var e = items[i], t = txt(e);
        if (inHelper(e) || !t || t.length > 40) continue;
        if (/^report (this )?(player|profile|user)$/.test(t) || t === "report violation") {
          done.open = true; note2("clicked menu item: " + t); press(e); mark(sOpen, true, "Opened Steam's report form"); return;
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
    function outline(b) { try { b.style.outline = "3px solid #428DFF"; b.style.outlineOffset = "2px"; b.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {} }

    // One step of Steam's wizard: the choices are div.action_btn_ctn, and each one loads the next step.
    function walkSteps(ctn) {
      var header = ctn.querySelector("#step_header");
      var choices = [].slice.call(ctn.querySelectorAll("#step_content .action_btn_ctn")).filter(visible);
      if (!choices.length) return;
      var key = (header ? txt(header) : "") + "|" + choices.map(txt).join("|");
      if (stepsClicked[key]) return; // already answered; Steam is loading the next step
      for (var w = 0; w < reason.steps.length; w++) {
        for (var c = 0; c < choices.length; c++) {
          if (txt(choices[c]).indexOf(reason.steps[w]) !== -1) {
            stepsClicked[key] = true; waitingOnUser = false; say("");
            mark(sReason, true, "Chose “" + (choices[c].textContent || "").replace(/\s+/g, " ").trim().slice(0, 70) + "”");
            note2("step choice: " + txt(choices[c]).slice(0, 60)); press(choices[c]);
            return;
          }
        }
      }
      if (!waitingOnUser) { note2("no match in step: " + key.slice(0, 200)); waitingOnUser = true; mark(sReason, false, "Pick the closest choice in Steam's form; the helper carries on from there."); say("→ Choose the matching option in Steam's form."); }
    }

    // Final step: the Report button reveals the text box and the game list; Steam's Submit is left to the user.
    function finalStep(ctn) {
      var btn = ctn.querySelector("#report_button");
      var box = ctn.querySelector(".report_txt_ctn");
      var field = ctn.querySelector("#report_txt_input");
      if (!btn && !field) return false;
      done.reason = true; waitingOnUser = false;
      if (btn && box && !visible(box)) {
        if (!reportOpened && !/btn_disabled/.test(btn.className)) { reportOpened = true; note2("pressed Report button"); press(btn); } // ShowReportProfile() toggles: press once only
        return true;
      }
      if (!done.text && field && visible(field)) { setValue(field, text); done.text = true; mark(sText, true, "Filled in the report text"); }
      if (!done.game) {
        var games = ctn.querySelectorAll(".game_playtime_suggestion");
        if (!games.length) done.game = true;
        for (var g = 0; g < games.length; g++) {
          if (String(games[g].getAttribute("data-appid")) === "730" || /counter-strike/.test(txt(games[g]))) {
            if (!/\bselected\b/.test(games[g].className)) press(games[g]);
            done.game = true; break;
          }
        }
      }
      if (done.text && !done.pointed) {
        var submit = ctn.querySelector("#btn_submit_report");
        if (submit && visible(submit)) {
          outline(submit); done.pointed = true;
          var gameMissing = ctn.querySelectorAll(".game_playtime_suggestion").length && !ctn.querySelector(".game_playtime_suggestion.selected");
          say(gameMissing ? "→ Select Counter-Strike 2 in the game list, then press Steam's Submit (outlined in blue)." : "→ Last step: press Steam's Submit button (outlined in blue).");
        }
      }
      return true;
    }

    // Other report dialogs (if Steam changes its page): the old best-effort matching.
    function genericFill(dlg) {
      if (!done.reason) {
        var opts = dlg.querySelectorAll("label, [role=radio], [role=option], button, option");
        for (var o = 0; o < opts.length && !done.reason; o++) {
          var t = txt(opts[o]);
          if (!t || t.length > 80 || /submit|cancel|close|back|^ok$|send/.test(t)) continue;
          for (var w = 0; w < reason.steps.length; w++) {
            if (t.indexOf(reason.steps[w]) !== -1) {
              if (opts[o].tagName === "OPTION") { opts[o].selected = true; opts[o].parentElement.dispatchEvent(new Event("change", { bubbles: true })); }
              else opts[o].click();
              done.reason = true; mark(sReason, true, "Selected a matching reason — please check it"); break;
            }
          }
        }
      }
      if (!done.text) {
        var field = dlg.querySelector("textarea");
        if (field && visible(field)) { setValue(field, text); done.text = true; mark(sText, true, "Filled in the report text"); }
      }
      if (done.text && !done.pointed) {
        var btns = dlg.querySelectorAll("button, [role=button], .btn_green_steamui, input[type=submit]");
        for (var i = 0; i < btns.length; i++) {
          var b = btns[i], bt = txt(b);
          if (!inHelper(b) && visible(b) && /^submit/.test(bt)) { outline(b); done.pointed = true; say("→ Last step: press Steam's Submit button (outlined in blue)."); break; }
        }
      }
    }

    function fill() {
      var ctns = document.querySelectorAll(".report_profile_ctn"), ctn = null;
      for (var k = ctns.length - 1; k >= 0 && !ctn; k--) if (visible(ctns[k])) ctn = ctns[k];
      if (ctn) { if (!finalStep(ctn)) walkSteps(ctn); return; }
      var ds = dialogs();
      for (var d = 0; d < ds.length; d++) if (!inHelper(ds[d]) && visible(ds[d])) genericFill(ds[d]);
    }
    function tick() {
      openForm();
      if (done.open) fill();
      if ((done.open && done.text && done.reason && done.pointed) || Date.now() > deadline) {
        stop();
        if (!done.open) mark(sOpen, false, "Could not find Steam's Report button. Make sure you are signed in to Steam, then use the profile's “…” menu → Report Player.");
        if (!done.reason) mark(sReason, false, "Choose the reason in Steam's form: " + reason.report + ".");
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
  }

  // Entry 1: opened from cs2police.com with the reason and text in the fragment.
  function fromFragment() {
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
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    if (payload && typeof payload.t === "string" && REASONS.hasOwnProperty(payload.r)) run(payload.r, payload.t);
  }

  // Entry 2: the popup asks to report the profile open in this tab, with a reason it chose.
  if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener(function (m, sender, sendResponse) {
      if (m && m.cs2p && REASONS.hasOwnProperty(m.cs2p.r)) { run(m.cs2p.r, m.cs2p.t); if (sendResponse) sendResponse({ ok: true }); }
      return false;
    });
  }

  fromFragment();
})();
