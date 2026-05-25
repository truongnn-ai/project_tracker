import { test, expect } from "@playwright/test";

test.describe("Authentication", () => {
  test("user can sign up and be redirected to workspace", async ({ page }) => {
    const email = `test-${Date.now()}@example.com`;

    await page.goto("/signup");
    await page.fill('input[type="text"]', "Test User");
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', "password123");
    await page.click('button[type="submit"]');

    // Should redirect to workspace creation / projects
    await page.waitForURL(/\/w\/.*\/projects|workspaces/);
    await expect(page).toHaveURL(/\/w\/.*\/projects|workspaces/);
  });

  test("user can log in with existing account", async ({ page }) => {
    const email = `login-${Date.now()}@example.com`;

    // Sign up first
    await page.goto("/signup");
    await page.fill('input[type="text"]', "Login User");
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', "password123");
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/w\/.*\/projects|workspaces/);

    // Log out
    await page.click('button:has-text("Logout")');
    await page.waitForURL("/login");

    // Log in
    await page.goto("/login");
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', "password123");
    await page.click('button[type="submit"]');

    await page.waitForURL(/\/w\/.*\/projects|workspaces/);
    await expect(page).toHaveURL(/\/w\/.*\/projects|workspaces/);
  });

  test("invalid credentials show error", async ({ page }) => {
    await page.goto("/login");
    await page.fill('input[type="email"]', "nonexistent@test.com");
    await page.fill('input[type="password"]', "wrongpassword");
    await page.click('button[type="submit"]');

    await expect(page.locator("text=Invalid credentials")).toBeVisible();
  });

  test("password reset flow shows confirmation", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.fill('input[type="email"]', "any@test.com");
    await page.click('button[type="submit"]');

    await expect(page.locator("text=If an account exists")).toBeVisible();
  });
});
