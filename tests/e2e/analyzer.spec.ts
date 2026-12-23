import { expect, test } from "@playwright/test";

const REPLAY = "pipeline/crates/replay/tests/fixtures/build-188329-1v1.aoe2record";

// Player 1 clicks Feudal Age at 6:14 and Castle Age at 19:16. The research takes 130 s and 160 s.
test("both tables of the report show when an age finished", async ({ page }) => {
  await page.goto("/en/analyzer/");
  await page.setInputFiles("#az-file", REPLAY);

  const comparison = page.locator("#az-matrix");
  await expect(comparison.getByRole("row", { name: /^Feudal Age/ })).toContainText("8:24");
  await expect(comparison.getByRole("row", { name: /^Castle Age/ })).toContainText("21:56");

  const player = page.locator('#az-report tr[data-pn="1"]');
  await expect(player.getByRole("cell", { name: "8:24", exact: true })).toBeVisible();
  await expect(player.getByRole("cell", { name: "21:56", exact: true })).toBeVisible();
});
