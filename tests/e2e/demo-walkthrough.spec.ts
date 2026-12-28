import { expect, test } from "@playwright/test";

test("the public demo walkthrough needs no upload or sign-in", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/cs2-cheat-checker");
  const video = page.locator("main video");
  await expect(video).toHaveAttribute("preload", "none");
  await expect(page.getByRole("link", { name: "Upload a demo for free" })).toHaveAttribute("href", "/match-review/demos");
  await page.getByText("Read the example review").click();
  await expect(page.getByText(/6 of 10 firearm kills/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const source = await video.getAttribute("src");
  const media = await request.get(source!, { headers: { Range: "bytes=0-31" } });
  expect(media.status()).toBe(206);
  expect(media.headers()["content-type"]).toContain("video/mp4");
  expect((await media.body()).subarray(4, 8).toString()).toBe("ftyp");
  // Some headless Chromium distributions omit the H.264 decoder.
  if (await video.evaluate((v: HTMLVideoElement) => v.canPlayType('video/mp4; codecs="avc1.64001F"'))) {
    await page.getByRole("link", { name: /Play the 25-second/ }).click();
    await expect(video).toHaveJSProperty("controls", true);
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
    await expect(video).toHaveJSProperty("duration", 25);
  }
});
