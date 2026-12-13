import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { nextSignInLink, signInEmailCount } from "./support/mail";

/** Width and height from a PNG's IHDR chunk. */
function pngSize(file: string): { width: number; height: number } {
  const png = readFileSync(file);
  expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

/** Spec §3 journey 2: a guest's design moves to their new account when they sign in with a magic link, and can be downloaded there. */
test("a guest saves to an account by signing in, and the design moves there", async ({ page }) => {
  await page.goto("/templates");
  // The gallery shows 20 at a time, newest first, so narrow it to stories and search for the template.
  await page.getByRole("combobox", { name: "Size" }).click();
  await page.getByRole("option", { name: "Instagram story" }).click();
  await expect(page).toHaveURL(/format=ig-story/);
  await page.getByRole("textbox", { name: "Search templates" }).fill("Weekend Photo Dump");
  await page.getByText("Weekend Photo Dump", { exact: true }).click();
  await page.getByRole("button", { name: "Use this template" }).click();
  await expect(page).toHaveURL(/\/edit\/[0-9a-f-]{36}/);
  await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Save to account" }).click();
  await expect(page).toHaveURL(/\/signin/);

  // A fresh address each run, so the account is new.
  const email = `guest-${Date.now()}@example.test`;
  const seen = signInEmailCount();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await page.goto(await nextSignInLink(seen));
  await expect(page).toHaveURL(/\/home/);

  // Home moves designs kept in this browser into the account before anything lists them.
  await page.goto("/designs");
  const card = page.getByRole("button", { name: "Open Weekend Photo Dump" });
  await expect(card).toHaveCount(1);
  await expect(page.getByText("You’re not signed in", { exact: false })).toHaveCount(0);

  // It opens from the account now, not from this browser.
  await card.click();
  await expect(page).toHaveURL(/\/edit\/[0-9a-f-]{36}/);
  await expect(page.getByText("Saved in this browser", { exact: true })).toHaveCount(0);

  // Signed in, the design downloads: a 2× PNG of a 1080 × 1920 story.
  await page.getByRole("button", { name: "Export" }).click();
  const dialog = page.getByRole("dialog", { name: "Export" });
  await dialog.getByRole("radio", { name: /2×/ }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Download" }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.png$/);
  expect(pngSize(await download.path())).toEqual({ width: 2160, height: 3840 });
});
