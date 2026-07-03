import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("OAuth code+PKCE flow end-to-end and creates a note", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /OAuth Scopes Demo/i })).toBeVisible();

  await page.getByRole("button", { name: /sign in/i }).click();

  // We're now on the auth-server login page.
  await page.getByLabel(/username/i).fill("alice");
  await page.getByLabel(/password/i).fill("correct-horse-battery-staple");
  await page.getByRole("button", { name: /sign in/i }).click();

  // Back on the client, on /notes.
  await expect(page.getByRole("heading", { name: /your notes/i })).toBeVisible();

  await page.getByLabel(/title/i).fill("from playwright");
  await page.getByLabel(/body/i).fill("hello from the test");
  await page.getByRole("button", { name: /create note/i }).click();

  await expect(page.getByRole("heading", { name: "from playwright" })).toBeVisible();
});

test("home page has no WCAG AA violations", async ({ page }) => {
  await page.goto("/");
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations).toEqual([]);
});

test("RTL: switching to Arabic flips document direction", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel(/language/i).selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});
