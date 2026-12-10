export function chromeStoreUrl(): string | null {
  const id = process.env.CHROME_WEB_STORE_ID;
  return id && /^[a-p]{32}$/.test(id) ? "https://chromewebstore.google.com/detail/" + id : null;
}
