import { expect, test } from "@playwright/test";

// Asserts that key canonical routes return 200 and render a meaningful title.
// Add new routes here when new sections ship.

const routes: Array<{ path: string; titleContains: string }> = [
  { path: "/en/", titleContains: "AOE2" },
  { path: "/tr/", titleContains: "AOE2" },
  { path: "/en/civs/", titleContains: "Civ Tier List" },
  { path: "/tr/civs/", titleContains: "Uygarlık" },
  { path: "/en/civs/britons/", titleContains: "Britons" },
  { path: "/en/units/", titleContains: "Units" },
  { path: "/en/units/longbowman/", titleContains: "Longbowman" },
  { path: "/en/techs/", titleContains: "Technologies" },
  { path: "/tr/techs/", titleContains: "Teknolojileri" },
  { path: "/en/builds/", titleContains: "Build Orders" },
  { path: "/en/maps/", titleContains: "Best Civs" },
  { path: "/en/matchups/", titleContains: "Compar" },
  { path: "/en/units/compare/", titleContains: "unit" },
  { path: "/en/analyzer/", titleContains: "Analyzer" },
  { path: "/tr/analyzer/", titleContains: "Analiz" },
  { path: "/en/learn/", titleContains: "Learn" },
  { path: "/en/glossary/", titleContains: "Glossary" },
  { path: "/en/search/", titleContains: "Search" },
];

for (const { path, titleContains } of routes) {
  test(`route ${path} returns 200 and title contains "${titleContains}"`, async ({
    page,
    request,
  }) => {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    await page.goto(path);
    await expect(page).toHaveTitle(new RegExp(titleContains, "i"));
  });
}

test("removed locale /es/ returns 404", async ({ request }) => {
  const response = await request.get("/es/");
  expect(response.status()).toBe(404);
});

test("removed locale /de/ returns 404", async ({ request }) => {
  const response = await request.get("/de/");
  expect(response.status()).toBe(404);
});

// Civ TR text has been fully sourced from aoe2techtree since 2026-06 — the
// "not translated yet" fallback banner only exists on MD content (learn/blog),
// and no MD entry is currently missing its TR file. Assert the TR page serves
// real Turkish content instead.
test("TR civ page serves localized content at the TR URL", async ({ page, request }) => {
  const response = await request.get("/tr/civs/armenians/");
  expect(response.status()).toBe(200);

  await page.goto("/tr/civs/armenians/");
  await expect(page).toHaveTitle(/Armenians/i);
  await expect(page.getByRole("heading", { name: "Uygarlık Bonusları" })).toBeVisible();
});

for (const address of ["/en/matchups/#mongols-vs-mayans", "/en/matchups/?a=mongols&b=mayans"]) {
  test(`civ comparison opens the pair of ${address}`, async ({ page }) => {
    await page.goto(address);
    await expect(page.locator("#civ-a")).toHaveValue("mongols");
    await expect(page.locator("#civ-b")).toHaveValue("mayans");
    await expect(page.getByRole("table").or(page.locator(".facts-head")).first()).toContainText(
      "Mongols",
    );
  });
}

test("unit comparison opens the pair of the address", async ({ page }) => {
  await page.goto("/en/units/compare/#pikeman-vs-knight");
  await expect(page.getByRole("columnheader", { name: "Pikeman" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Knight" })).toBeVisible();
});

test("a common question on the unit comparison loads its duel", async ({ page }) => {
  await page.goto("/en/units/compare/");
  await page.getByRole("link", { name: /Archer – Skirmisher/ }).click();
  await expect(page.locator("#unit-a")).toHaveValue("archer");
  await expect(page.locator("#unit-b")).toHaveValue("skirmisher");
  await expect(page.locator("[data-lead]")).toContainText("Skirmisher wins");
});

test("dark theme stays on after a click to another page", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/en/");
  await page.getByRole("link", { name: "Glossary" }).first().click();
  await expect(page).toHaveURL(/glossary/);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("the step trainer works by keyboard and goes on after a tick", async ({ page }) => {
  await page.goto("/en/builds/18pop-scouts/");
  const steps = page.getByRole("checkbox");
  await steps.first().press("Enter");
  await expect(steps.first()).toBeChecked();
  await expect(steps.nth(1)).toBeFocused();
  await page.getByRole("button", { name: "Start", exact: true }).press("Enter");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect(steps.nth(1)).not.toBeChecked();
});

test("focus mode shows one step and the buttons change it", async ({ page }) => {
  await page.goto("/en/builds/18pop-scouts/");
  const steps = page.getByRole("checkbox");
  await page.getByRole("button", { name: "One step at a time" }).click();
  await expect(steps).toHaveCount(1);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(steps).toContainText("wood on the first woodline");
});
