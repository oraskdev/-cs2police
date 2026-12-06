// Presses ONE element that the helper marked on the user's Steam tab, from inside the page itself. Needed because
// Chrome blocks an extension's click on Steam's `href="javascript:…"` links. It only ever clicks the element
// carrying data-cs2p-press, and the helper never marks Steam's Submit button.
chrome.runtime.onMessage.addListener(function (m, sender) {
  if (!m || m.cs2pPress !== true || !sender.tab || !/^https:\/\/steamcommunity\.com\//.test(sender.url || "")) return;
  chrome.scripting.executeScript({
    target: { tabId: sender.tab.id, frameIds: [sender.frameId || 0] },
    world: "MAIN",
    func: function () {
      var e = document.querySelector("[data-cs2p-press]");
      if (!e) return;
      e.removeAttribute("data-cs2p-press");
      if (e.id === "btn_submit_report" || /submit/i.test(e.textContent || "")) return;
      e.click();
    }
  });
});
