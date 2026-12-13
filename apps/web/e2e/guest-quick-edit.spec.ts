import { expect, test, type Page } from "@playwright/test";

/** Spec §3 journey 1: gallery → template → guest editor → edit → filter, kept in this browser. Downloading needs an account. */

async function openEditorFromGallery(page: Page) {
  await page.goto("/templates");
  await page.getByRole("combobox", { name: "Size" }).click();
  await page.getByRole("option", { name: "Instagram post" }).click();
  await expect(page).toHaveURL(/format=ig-post/);
  // The gallery shows 20 at a time, newest first, so search for the template.
  await page.getByRole("textbox", { name: "Search templates" }).fill("Editorial Bloom");
  await page.getByText("Editorial Bloom", { exact: true }).click();
  await expect(page).toHaveURL(/\/templates\/[0-9a-f-]{36}/);
  await page.getByRole("button", { name: "Use this template" }).click();
  await expect(page).toHaveURL(/\/edit\/[0-9a-f-]{36}/);
  await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
}

async function selectLayer(page: Page, name: string) {
  await page.getByRole("radio", { name: "Layers" }).click();
  await page.getByText(name, { exact: true }).first().click();
}

test("a guest edits a template, is asked to sign in to download, and the design survives a reload", async ({ page }) => {
  await openEditorFromGallery(page);

  // Edit the headline in place.
  await selectLayer(page, "Headline");
  await page.keyboard.press("Enter");
  const box = page.getByRole("textbox", { name: "Edit text: Headline" });
  await expect(box).toBeFocused();
  await box.fill("Spring sale this weekend");
  await page.keyboard.press("Control+Enter");
  await expect(box).toBeHidden();

  // Apply the Warm filter to the photo.
  await selectLayer(page, "Arch photo");
  await page.getByRole("radio", { name: "Properties" }).click();
  const warm = page.getByRole("group", { name: "Filter presets" }).getByRole("button", { name: "Warm" });
  await warm.click();
  await expect(warm).toHaveAttribute("aria-pressed", "true");

  // Downloading needs an account, so a guest gets the sign-in prompt instead of the export settings.
  await page.getByRole("button", { name: "Export" }).click();
  const dialog = page.getByRole("dialog", { name: "Export" });
  await expect(dialog.getByRole("heading", { name: "Sign in to download" })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/signin");
  await expect(dialog.getByRole("button", { name: "Download" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Autosave keeps the edit in this browser.
  await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
  await page.reload();
  await selectLayer(page, "Headline");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Edit text: Headline" })).toHaveValue("Spring sale this weekend");
  await page.keyboard.press("Escape");
});
