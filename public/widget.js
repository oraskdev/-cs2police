/*! CS2Police widget loader. Free to use with the attribution left in place: https://cs2police.com/widgets */
(function () {
  "use strict";
  var SITE = "https://cs2police.com";
  var SOURCE = "cs2police-widget";
  // Local development only: when this file is served from localhost, frames point at the same local server.
  try {
    var self = document.currentScript;
    var from = self && self.src ? new URL(self.src).origin : "";
    if (/^http:\/\/localhost(:\d{1,5})?$/.test(from)) SITE = from;
  } catch (e) {}

  var frames = [];

  function hello(frame) {
    try { frame.contentWindow.postMessage({ source: SOURCE, type: "hello" }, SITE); } catch (e) {}
  }

  function mount(el) {
    if (el.getAttribute("data-cs2police-mounted")) return;
    var tool = (el.getAttribute("data-tool") || "").trim();
    var id = (el.getAttribute("data-cs2police-widget") || "").trim();
    if (tool.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(tool)) return;
    if (!/^W-[A-Z0-9]{10}$/.test(id)) id = "";
    var height = parseInt(el.getAttribute("data-height") || "", 10);
    var frame = document.createElement("iframe");
    frame.src = SITE + "/embed/" + tool + (id ? "?w=" + id : "");
    frame.title = el.getAttribute("data-title") || "CS2 tool by CS2Police";
    frame.loading = "lazy";
    frame.setAttribute("allow", "clipboard-write");
    frame.style.cssText = "display:block;width:100%;max-width:100%;border:0;height:" + (height >= 120 && height <= 6000 ? height : 600) + "px";
    frame.addEventListener("load", function () { hello(frame); });
    el.setAttribute("data-cs2police-mounted", "1");
    el.appendChild(frame);
    frames.push(frame);
  }

  window.addEventListener("message", function (e) {
    // Only our own origin, only one of the frames this script created, only the two message types we know.
    if (e.origin !== SITE) return;
    var d = e.data;
    if (!d || typeof d !== "object" || d.source !== SOURCE) return;
    for (var i = 0; i < frames.length; i++) {
      if (frames[i].contentWindow !== e.source) continue;
      if (d.type === "ready") hello(frames[i]);
      else if (d.type === "resize" && typeof d.height === "number" && isFinite(d.height)) {
        frames[i].style.height = Math.max(120, Math.min(6000, Math.round(d.height))) + "px";
      }
      return;
    }
  });

  function scan() {
    var els = document.querySelectorAll("[data-cs2police-widget]");
    for (var i = 0; i < els.length; i++) mount(els[i]);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", scan);
  else scan();
  // For pages that add widgets after load (single-page apps): call CS2PoliceWidgets.scan().
  window.CS2PoliceWidgets = { scan: scan };
})();
