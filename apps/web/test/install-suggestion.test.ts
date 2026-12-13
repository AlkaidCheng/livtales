// @vitest-environment jsdom

import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { suggestInstall } from "../lib/install-suggestion";

const safari = "Mozilla/5.0 (iPhone) Version/18.0 Mobile/15E148 Safari/604.1";
const android = "Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile";
const panel = () => screen.queryByRole("complementary");
const day = 86_400_000;
let stop: (() => void) | undefined;

function browser(userAgent: string, standalone = false) {
  vi.stubGlobal("navigator", { userAgent, standalone });
}

async function open(locale = "en") {
  stop = suggestInstall(locale);
  await vi.advanceTimersByTimeAsync(3000);
}

describe("mobile installation invitation", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("localStorage", window.sessionStorage);
    browser(safari);
  });
  afterEach(() => {
    stop?.();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.replaceChildren();
    window.sessionStorage.clear();
  });

  it("keeps focus on the page, expands the Safari steps and remembers a dismissal for 30 days", async () => {
    const pageButton = document.createElement("button");
    document.body.append(pageButton);
    pageButton.focus();
    stop = suggestInstall("en");
    expect(panel()).toBeNull();
    await vi.advanceTimersByTimeAsync(3000);
    expect(pageButton).toHaveFocus();
    fireEvent.click(screen.getByText("Show steps"));
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("Done")).toHaveFocus();
    fireEvent.click(screen.getByText("Done"));
    expect(panel()).toBeNull();
    vi.advanceTimersByTime(29 * day);
    await open("zh-Hans");
    expect(panel()).toBeNull();
    vi.advanceTimersByTime(day);
    await open("zh-Hant");
    expect(screen.getByText("查看步驟")).toBeVisible();
  });

  it("leaves the page alone in a standalone window or an unsupported browser", async () => {
    for (const [agent, standalone] of [
      [safari, true],
      [safari + " MicroMessenger", false],
      ["Macintosh Safari/17.6", false],
      [android, false],
    ] as const) {
      browser(agent, standalone);
      await open();
      expect(panel()).toBeNull();
      stop?.();
    }
  });

  it("avoids interrupting text entry or a dialog", async () => {
    const field = document.createElement("input");
    const dialog = document.createElement("dialog");
    document.body.append(field, dialog);
    field.focus();
    await open();
    expect(panel()).toBeNull();
    stop?.();
    field.blur();
    dialog.showModal();
    await open();
    expect(panel()).toBeNull();
  });

  it("waits for a gesture and accepts just one request from a deferred event", async () => {
    browser(android);
    await open();
    const prompt = vi.fn();
    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(event, {
      prompt,
      userChoice: Promise.resolve({ outcome: "dismissed" }),
    });
    window.dispatchEvent(event);
    await vi.advanceTimersByTimeAsync(3000);
    expect(prompt).not.toHaveBeenCalled();
    const install = screen.getByRole("button", { name: "Install app" });
    install.click();
    install.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(panel()).toBeNull();
    window.dispatchEvent(event);
    await vi.advanceTimersByTimeAsync(3000);
    expect(panel()).toBeNull();
  });

  it("uses the current manifest for a browser-managed open or install action", async () => {
    const install = vi.fn(async () => {});
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("navigator", { userAgent: android, install });
    await open("zh-Hans");
    expect(install).not.toHaveBeenCalled();
    screen.getByText("打开或安装").click();
    expect(install).toHaveBeenCalledWith();
    await vi.advanceTimersByTimeAsync(0);
    expect(panel()).toBeNull();
  });

  it("shows the browser menu fallback if the device rejects the operation", async () => {
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("navigator", {
      userAgent: android,
      install: vi.fn().mockRejectedValue(new Error("unsupported")),
    });
    await open();
    screen.getByText("Open or install").click();
    await vi.advanceTimersByTimeAsync(0);
    expect(screen.getByText("Install from your browser's menu.")).toBeVisible();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(panel()).toBeNull();
  });

  it("removes a visible invitation when another tab dismisses it or the app installs", async () => {
    await open();
    expect(panel()).toBeVisible();
    window.dispatchEvent(new Event("appinstalled"));
    expect(panel()).toBeNull();
    await open();
    const key = "livtales.install.dismissedAt";
    localStorage.setItem(key, String(Date.now()));
    window.dispatchEvent(new StorageEvent("storage", { key }));
    expect(panel()).toBeNull();
  });

  it("remembers Not now for the document when storage is unavailable", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    await open();
    within(screen.getByRole("complementary")).getByText("Not now").click();
    await open();
    expect(panel()).toBeNull();
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    await open();
    expect(panel()).toBeNull();
  });
});
