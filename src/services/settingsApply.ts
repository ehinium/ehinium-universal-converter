import type { ExtensionMessage } from "../shared/messages";

export async function notifyActiveTabSettingsChanged(): Promise<boolean> {
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });

    if (tab?.id === undefined) {
      return false;
    }

    await chrome.tabs.sendMessage(tab.id, {
      type: "settings:changed",
    } satisfies ExtensionMessage);
    return true;
  } catch {
    return false;
  }
}
