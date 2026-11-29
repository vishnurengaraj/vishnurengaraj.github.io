/**
 * /diners is unpublished: no public links, client routes land on home,
 * and the other site routes still render.
 */
import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "phone", width: 390, height: 844 },
];

async function ready(page) {
  await page.waitForFunction(() => document.documentElement.classList.contains("vue-ready"));
}

test.describe("unpublished /diners", () => {
  for (const viewport of VIEWPORTS) {
    test(`${viewport.name} has no /diners link on the home page`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto("/");
      await ready(page);
      const hrefs = await page.locator('a[href="/diners"], a[href="/diners/"], a[href="/diners.html"]').evaluateAll((els) =>
        els.filter((el) => {
          let node = el;
          while (node) {
            if (getComputedStyle(node).display === "none") return false;
            node = node.parentElement;
          }
          return true;
        }).map((el) => el.getAttribute("href")),
      );
      expect(hrefs).toEqual([]);
      await expect(page.getByRole("link", { name: /^Diners$/ })).toHaveCount(0);
    });
  }

  test("other routes still render", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const routes = [
      ["/", ".hero, #about"],
      ["/runs", ".runs"],
      ["/travel", ".travel"],
      ["/training", ".training"],
      ["/housing", ".housing"],
      ["/resume", "#resume-heading, #resume"],
      ["/about", "#about"],
    ];
    for (const [path, selector] of routes) {
      await page.goto(path);
      await ready(page);
      expect(new URL(page.url()).pathname).toBe(path);
      await expect(page.locator(selector).first()).toBeVisible();
    }
  });
});
