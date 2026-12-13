import en from "../messages/en/install.json";
import hans from "../messages/zh-Hans/install.json";
import hant from "../messages/zh-Hant/install.json";
import {
  installState,
  mobileBrowser,
  requestInstall,
  subscribeInstall,
} from "./app-install";

const dismissedKey = "livtales.install.dismissedAt";
const reminderInterval = 30 * 24 * 60 * 60 * 1000;
let unsavedDismissal = 0;

function recentlyDismissed() {
  let at = unsavedDismissal;
  try {
    at = Math.max(at, Number(localStorage.getItem(dismissedKey)) || 0);
  } catch {
    // Storage may be unavailable even for reads.
  }
  const age = Date.now() - at;
  return at > 0 && age >= 0 && age < reminderInterval;
}

function rememberDismissal() {
  const now = Date.now();
  try {
    localStorage.setItem(dismissedKey, String(now));
  } catch {
    // A full or disabled store leaves the choice in effect for this document.
    unsavedDismissal = now;
  }
}

function step(text: string, path: string) {
  const item = document.createElement("li");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("viewBox", "0 0 24 24");
  const glyph = document.createElementNS(svg.namespaceURI, "path");
  glyph.setAttribute("d", path);
  svg.append(glyph);
  item.append(svg, text);
  return item;
}

/** The hosted venue guide and the workspace share one browser preference. */
export function suggestInstall(locale: string) {
  if (!mobileBrowser() || window.top !== window || recentlyDismissed()) return;
  const copy = locale === "zh-Hant" ? hant : locale === "zh-Hans" ? hans : en;
  const panel = document.createElement("aside");
  panel.className = "install-suggestion";
  panel.setAttribute("aria-labelledby", "install-suggestion-heading");
  const icon = document.createElement("img");
  icon.loading = "lazy";
  icon.src = "/icons/icon-192.png";
  icon.alt = "";
  const title = document.createElement("strong");
  title.id = "install-suggestion-heading";
  const intro = document.createElement("p");
  intro.textContent = copy.intro;
  const body = document.createElement("div");
  body.append(title, intro);
  const actions = document.createElement("div");
  const later = document.createElement("button");
  later.type = "button";
  later.textContent = copy.later;
  const primary = document.createElement("button");
  primary.type = "button";
  actions.append(later, primary);
  panel.append(icon, body, actions);

  let timer: number | undefined;
  let expanded = false;
  const events = new AbortController();
  const { signal } = events;
  const unsubscribe = subscribeInstall(schedule);

  function close() {
    if (signal.aborted) return;
    window.clearTimeout(timer);
    events.abort();
    unsubscribe();
    panel.remove();
  }
  function dismiss() {
    rememberDismissal();
    close();
  }
  function schedule() {
    const mode = installState();
    if (mode === "installed") return close();
    if (expanded) return;
    if (recentlyDismissed()) return close();
    window.clearTimeout(timer);
    if (mode === "none") {
      panel.remove();
      return;
    }
    title.textContent = mode === "web" ? copy.useApp : copy.dialogTitle;
    primary.textContent =
      mode === "ios"
        ? copy.showSteps
        : mode === "web"
          ? copy.openOrInstall
          : copy.title;
    if (panel.isConnected || document.hidden) return;
    timer = window.setTimeout(() => {
      if (
        document.hidden ||
        recentlyDismissed() ||
        document.querySelector(
          'dialog[open], [aria-modal="true"], input:focus, textarea:focus, select:focus, [contenteditable]:focus',
        )
      )
        return;
      document.body.append(panel);
    }, 2400);
  }

  later.onclick = dismiss;
  primary.onclick = async () => {
    if (expanded) return dismiss();
    const mode = installState();
    expanded = true;
    if (mode === "ios") {
      const steps = document.createElement("ol");
      steps.append(
        step(copy.iosStep1, "M12 15V2m-4 4 4-4 4 4M7 10H4v12h16V10h-3"),
        step(
          copy.iosStep2,
          "M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M12 7v10M7 12h10",
        ),
        step(copy.iosStep3, "m4 12 5 5L20 6"),
      );
      intro.remove();
      steps.id = "install-instructions";
      actions.before(steps);
      primary.setAttribute("aria-describedby", steps.id);
    } else {
      rememberDismissal();
      primary.disabled = true;
      const result = await requestInstall();
      if (result !== "unavailable" || signal.aborted) return close();
      primary.disabled = false;
      intro.textContent = copy.browserMenu;
    }
    later.remove();
    primary.textContent = copy.done;
    primary.focus({ preventScroll: true });
  };
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && panel.isConnected) dismiss();
    },
    { signal },
  );
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (panel.isConnected && !panel.contains(event.target as Node)) dismiss();
    },
    { signal, capture: true },
  );
  window.addEventListener(
    "storage",
    (event) => {
      if (event.key === dismissedKey && recentlyDismissed()) close();
    },
    { signal },
  );
  document.addEventListener(
    "focusin",
    (event) => {
      if (
        panel.isConnected &&
        !panel.contains(event.target as Node) &&
        (event.target as Element).matches(
          "input, textarea, select, [contenteditable]",
        )
      )
        close();
    },
    { signal },
  );
  document.addEventListener("visibilitychange", schedule, { signal });
  schedule();
  return close;
}
