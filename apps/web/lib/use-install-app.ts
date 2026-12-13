"use client";

import { useSyncExternalStore } from "react";
import {
  type InstallMode,
  installState,
  requestInstall,
  subscribeInstall,
} from "./app-install";

export type { InstallMode };

export function useInstallApp() {
  const state = useSyncExternalStore(
    subscribeInstall,
    installState,
    () => "none" as const,
  );
  return {
    installed: state === "installed",
    mode: state === "installed" ? ("none" as const) : state,
    prompt: async () => (await requestInstall()) === "accepted",
  };
}
