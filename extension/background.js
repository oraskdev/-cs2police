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

// Only extension pages and the worker can read the credential from storage.
const secureStorage = chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || sender.url?.split(/[?#]/)[0] !== "https://cs2police.com/chrome-extension/connect") return;
  if (typeof message.connectRewards !== "string" || !/^[\w-]{1,128}\.[0-9a-f]{64}$/.test(message.connectRewards)) return;
  secureStorage.then(() => chrome.storage.local.set({ rewardConnection: message.connectRewards }))
    .then(() => respond({ ok: true }), () => respond({ ok: false }));
  return true;
});

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") void chrome.tabs.create({ url: "https://cs2police.com/chrome-extension/connect" });
});
