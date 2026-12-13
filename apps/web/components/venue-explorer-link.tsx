"use client";

import { useTranslations } from "next-intl";

/** A document link for the hosted guide, separate from the editable collections. */
export function VenueExplorerLink({
  workspaceId,
}: {
  readonly workspaceId: string;
}) {
  const t = useTranslations("nav");
  // The single-file design sandbox has no authenticated guide endpoint.
  if (globalThis.document?.getElementById("sandbox-root")) return null;

  return (
    <>
      <span className="rail-heading">{t("tools")}</span>
      <a href={`/venues?space=${encodeURIComponent(workspaceId)}`}>
        <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
          <circle cx="8.5" cy="14" r="6.5" />
          <circle cx="15.5" cy="14" r="6.5" />
          <path d="m9 4 1.5-2h3L15 4l-3 3-3-3Z" />
        </svg>
        {t("weddingVenues")}
      </a>
    </>
  );
}
