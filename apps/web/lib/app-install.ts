/** A browser grants one invocation per beforeinstallprompt event. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type InstallMode = "prompt" | "ios" | "web" | "none";
type InstallState = InstallMode | "installed";
type InstallWindow = Window & {
  takeLivTalesInstallOffer?: () => InstallPromptEvent | undefined;
};
type WebInstall = Navigator & { install?: () => Promise<unknown> };

const listeners = new Set<() => void>();
let display: MediaQueryList | undefined;
let deferred: InstallPromptEvent | undefined;
let state: InstallState = "none";

export function installState(): InstallState {
  return state;
}

export function mobileBrowser(): boolean {
  return (
    /Android|iPhone|iPad|iPod/u.test(navigator.userAgent) ||
    (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1)
  );
}

function browserMode(): InstallState {
  if (
    display?.matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone
  )
    return "installed";
  if (deferred) return "prompt";
  if (!mobileBrowser()) return "none";
  if (
    window.isSecureContext &&
    typeof (navigator as WebInstall).install === "function"
  )
    return "web";
  const agent = navigator.userAgent;
  return /iPhone|iPad|iPod|Macintosh/u.test(agent) &&
    /Safari\//u.test(agent) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|MicroMessenger/u.test(agent)
    ? "ios"
    : "none";
}

function publish(next: InstallState) {
  if (state === next) return;
  state = next;
  for (const notify of listeners) notify();
}

function onPrompt(event: Event) {
  event.preventDefault();
  deferred = event as InstallPromptEvent;
  publish(browserMode());
}

function onInstalled() {
  deferred = undefined;
  publish("installed");
}

function onDisplayChange() {
  publish(browserMode());
}

// More, Settings and the mobile invitation share the same browser event.
export function subscribeInstall(notify: () => void) {
  if (!listeners.size) {
    deferred = (window as InstallWindow).takeLivTalesInstallOffer?.();
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    display = window.matchMedia?.("(display-mode: standalone)");
    display?.addEventListener?.("change", onDisplayChange);
    state = browserMode();
  }
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
    if (listeners.size) return;
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
    display?.removeEventListener?.("change", onDisplayChange);
    display = undefined;
    deferred = undefined;
    state = "none";
  };
}

export async function requestInstall(): Promise<
  "accepted" | "dismissed" | "unavailable"
> {
  const event = deferred;
  const mode = state;
  if (mode !== "prompt" && mode !== "web") return "unavailable";
  deferred = undefined;
  publish("none");
  try {
    if (mode === "prompt" && event) {
      await event.prompt();
      return (await event.userChoice).outcome;
    }
    // The browser can offer to open an installed copy of the linked app.
    const browser = navigator as WebInstall;
    if (!browser.install) return "unavailable";
    await browser.install();
    return "accepted";
  } catch (error) {
    return error instanceof DOMException && error.name === "AbortError"
      ? "dismissed"
      : "unavailable";
  } finally {
    if (mode === "web" && state === "none") publish(browserMode());
  }
}
