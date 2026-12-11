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

// Read only public inventory data, on an explicit click in the top-level CS2Police tools.
let nextInventoryRead = 0;
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 ||
      !/^https:\/\/cs2police\.com\/(?:cs2-inventory-value|cs2-inventory-lookup)(?:[?#]|$)/.test(sender.url || "") ||
      !/^7656119\d{10}$/.test(message?.readInventory || "")) return;
  if (Date.now() < nextInventoryRead) { respond({ error: "Please wait before reading another inventory from Steam." }); return; }
  nextInventoryRead = Date.now() + 15000;
  (async () => {
    const pages = [];
    let cursor = "";
    let bytes = 0;
    for (let i = 0; i < 5; i++) {
      const url = new URL("https://steamcommunity.com/inventory/" + message.readInventory + "/730/2");
      url.search = new URLSearchParams({ l: "english", count: "2000", ...(cursor ? { start_assetid: cursor } : {}) }).toString();
      const response = await fetch(url, { credentials: "omit", redirect: "error", signal: AbortSignal.timeout(15000) });
      if (response.status === 429) {
        nextInventoryRead = Date.now() + Math.max(60, Number(response.headers.get("retry-after")) || 60) * 1000;
        throw new Error("Steam is limiting inventory reads on this connection. Please try later.");
      }
      if (!response.ok) throw new Error("Steam could not supply this public inventory.");
      const text = await response.text();
      bytes += new Blob([text]).size;
      if (bytes > 12 * 1024 * 1024) throw new Error("This inventory exceeds the import size limit.");
      const page = JSON.parse(text);
      if (!Array.isArray(page.assets) || !page.assets.length || !Array.isArray(page.descriptions)) throw new Error("Steam returned no readable items.");
      pages.push(page);
      if (!page.more_items || !/^\d+$/.test(page.last_assetid) || cursor === page.last_assetid) break;
      cursor = page.last_assetid;
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    respond({ raw: JSON.stringify(pages) });
  })().catch(e => respond({ error: e.message || "Steam could not return this inventory." }));
  return true;
});
