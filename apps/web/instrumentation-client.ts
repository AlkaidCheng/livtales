import { subscribeInstall } from "./lib/app-install";

// Keep the browser's one-shot offer across hydration, sign-in and workspace changes.
subscribeInstall(() => {});
