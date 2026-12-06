import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { steamReportUrl } from "../../src/tools/steam/reportText";

const SCRIPT = readFileSync("extension/steam.js", "utf8");
// A stand-in for a signed-in Steam profile page: a "Report Player" menu item that opens a dialog with reasons,
// a textarea and a Submit button that records whether anything pressed it.
const PAGE = `<!doctype html><html><body>
<a class="popup_menu_item" href="javascript:void(0)" onclick="document.getElementById('dlg').style.display='block'">Report Player</a>
<div id="dlg" class="newmodal" style="display:none">
  <label><input type="radio" name="r" value="1"> They are abusive or harassing</label>
  <label><input type="radio" name="r" value="2"> They are cheating in a game</label>
  <textarea id="desc"></textarea>
  <button id="submit" onclick="window.__submitted=true">Submit Report</button>
</div></body></html>`;

test.describe("browser extension report helper", () => {
  test("opens the form, picks the reason and fills the text, but never submits", async ({ page }) => {
    await page.route("https://steamcommunity.com/**", (r) => r.fulfill({ contentType: "text/html", body: PAGE }));
    const text = "Counter-Strike 2 report: suspected aim hacking.\nPlayer: Example ★ (SteamID64 76561198000100001)";
    await page.goto(steamReportUrl("76561198000100001", "aim_hacking", text));
    await page.addScriptTag({ content: SCRIPT });
    await expect(page.locator("#dlg")).toBeVisible();
    await expect(page.locator("#desc")).toHaveValue(text);
    await expect(page.locator('input[value="2"]')).toBeChecked();
    await expect(page.locator("#cs2police-report-helper")).toBeAttached();
    expect(page.url()).not.toContain("cs2p=");
    // Steam's own Submit button is highlighted for the user to press — but the extension never presses it.
    await expect(page.locator("#submit")).toHaveCSS("outline-style", "solid");
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => (window as unknown as { __submitted?: boolean }).__submitted)).toBeUndefined();
  });

  test("pressing the helper's Copy button does not close Steam's report form", async ({ page, context }) => {
    // Like Steam: any press outside the dialog closes it, in both capture and bubble phase.
    const closing = PAGE.replace("</body>", `<script>
      for (const t of ["mousedown", "pointerdown", "click"]) for (const cap of [true, false])
        document.addEventListener(t, (e) => { const d = document.getElementById('dlg'); if (d.style.display === 'block' && !d.contains(e.target) && !e.target.closest?.('.popup_menu_item')) d.style.display = 'none'; }, cap);
    </script></body>`);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.route("https://steamcommunity.com/**", (r) => r.fulfill({ contentType: "text/html", body: closing }));
    await page.goto(steamReportUrl("76561198000100001", "aim_hacking", "Counter-Strike 2 report: suspected aim hacking."));
    await page.addScriptTag({ content: SCRIPT });
    await expect(page.locator("#dlg")).toBeVisible();
    await page.locator("#cs2police-report-helper").getByRole("button", { name: "Copy text" }).click();
    await expect(page.locator("#cs2police-report-helper").getByRole("button", { name: "Copied" })).toBeVisible();
    await expect(page.locator("#dlg")).toBeVisible();
    // A real press outside both still closes it, so Steam's own behaviour is untouched.
    await page.mouse.click(5, 5);
    await expect(page.locator("#dlg")).toBeHidden();
  });

  test("does nothing on a profile opened without the hand-off fragment, and ignores a forged payload", async ({ page }) => {
    await page.route("https://steamcommunity.com/**", (r) => r.fulfill({ contentType: "text/html", body: PAGE }));
    await page.goto("https://steamcommunity.com/profiles/76561198000100001");
    await page.addScriptTag({ content: SCRIPT });
    await expect(page.locator("#cs2police-report-helper")).toHaveCount(0);
    await page.goto("https://steamcommunity.com/profiles/76561198000100001#cs2p=" + Buffer.from(JSON.stringify({ r: "<img src=x onerror=alert(1)>", t: "x" })).toString("base64url"));
    await page.addScriptTag({ content: SCRIPT });
    await expect(page.locator("#cs2police-report-helper")).toHaveCount(0);
    await expect(page.locator("#dlg")).toBeHidden();
  });
});
