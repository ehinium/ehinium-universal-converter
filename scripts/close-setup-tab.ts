import type { BrowserContext, Page } from "playwright";

/**
 * A fresh test profile counts as a new install, which saves the first settings and then opens the setup tab.
 * Wait for that tab before storing test settings, and close it so that the tested page is in front.
 */
export async function closeSetupTab(context: BrowserContext): Promise<void> {
  const isSetup = (page: Page): boolean => page.url().includes("settings.html?setup");
  const setup = context.pages().find(isSetup) ??
    // Builds from before the setup tab never open one.
    await context.waitForEvent("page", { predicate: isSetup, timeout: 5000 }).catch(() => null);
  await setup?.close();
}
