import { expect, test } from "@playwright/test";

test("the home question takes a typed unit and answers it", async ({ page }) => {
  await page.goto("/en/");
  const question = page.locator('[data-ask="beats"]');
  const unit = question.getByRole("combobox");
  await unit.click();
  await page.keyboard.type("paladin");
  await page.keyboard.press("Enter");
  await expect(unit).toHaveValue("Paladin");
  await question.getByRole("link", { name: /Halberdier/ }).click();
  await expect(page).toHaveURL(/\/units\/halberdier\/$/);
  await page.goBack();
  await expect(unit).toHaveValue("Paladin");
});

test("the unit comparison finds a Turkish name without its accents", async ({ page }) => {
  await page.goto("/tr/units/compare/#archer-vs-skirmisher");
  await page.getByRole("combobox").first().click();
  await page.keyboard.type("sovalye");
  await page.getByRole("option", { name: "Knight", exact: true }).click();
  await expect(page).toHaveURL(/#knight-vs-skirmisher$/);
});

test("Escape keeps the civ that was there", async ({ page }) => {
  await page.goto("/en/matchups/?a=mayans&b=goths");
  const civ = page.getByRole("combobox").first();
  await civ.click();
  await page.keyboard.type("fra");
  await page.keyboard.press("Escape");
  await expect(civ).toHaveValue("Mayans");
  await expect(page).toHaveURL(/a=mayans/);
});

test("the build search finds the builds of a civ", async ({ page }) => {
  await page.goto("/en/builds/");
  const list = page.locator("[data-filter-root]");
  await page.getByRole("link", { name: "Search by name or civ" }).click();
  await expect(list.getByRole("searchbox")).toBeFocused();
  await page.keyboard.type("franks");
  await expect(list.getByRole("link", { name: /1-Stable Scouts/ })).toBeVisible();
  await expect(list.getByRole("link", { name: /Double Barracks Eagles/ })).toBeHidden();
  await list.getByRole("button", { name: "Reset" }).click();
  await expect(list.getByRole("link", { name: /Double Barracks Eagles/ })).toBeVisible();
});
