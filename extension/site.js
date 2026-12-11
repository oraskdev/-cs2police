// Let CS2Police know which helper is installed.
document.documentElement.dataset.cs2pExt = chrome.runtime.getManifest().version;

async function connectRewards() {
  const status = document.getElementById("cs2p-connect-status");
  if (!status) return;
  try {
    const response = await fetch("/api/name-rewards/connection", { method: "POST", credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error();
    const { connection } = await response.json();
    const result = await chrome.runtime.sendMessage({ connectRewards: connection });
    if (!result?.ok) throw new Error();
    status.textContent = "Your rewards are connected. Open CS2Police in your Chrome toolbar to see your balance.";
  } catch {
    status.textContent = "Your dashboard could not connect. Refresh this page to try again.";
  }
}

// Steam sign-in returns here in the same top-level tab. No third-party cookies or extra confirmation.
if (location.pathname === "/chrome-extension/connect" && window.top === window) {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", connectRewards, { once: true });
  else void connectRewards();
}

// Use a native click on the visible button. No page messages can trigger Steam reads.
if (window.top === window && /^\/(?:cs2-inventory-value|cs2-inventory-lookup)$/.test(location.pathname)) {
  document.documentElement.dataset.cs2pInventory = "1";
  document.addEventListener("click", async event => {
    const button = event.target instanceof Element && event.target.closest("button[data-read-steam-inventory]");
    if (!event.isTrusted || !button || button.disabled) return;
    const sid = button.dataset.readSteamInventory;
    if (!/^7656119\d{10}$/.test(sid)) return;
    const result = await chrome.runtime.sendMessage({ readInventory: sid }).catch(() => ({ error: "Reload the page to reconnect the helper." }));
    button.dispatchEvent(new CustomEvent("cs2p-inventory-result", { detail: JSON.stringify(result || {}), bubbles: true }));
  }, true);
}
