const key = "hkWeddingVenueIds";
const address = new URL(location.href);
const match = /^\/venues\/([a-f0-9-]+)\/?$/i.exec(address.pathname);
export const eventId = match?.[1];
// Only the authenticated workspace route attaches these data attributes.
// A copied HTML file and legacy event URLs retain their original scope.
const scope = globalThis.document?.body?.dataset;
export const workspace = scope?.venueSpace;
export const memberRole = scope?.venueRole;
const space = workspace ?? address.searchParams.get("space");
const headers = space ? { "x-workspace-id": space } : {};

export function readPreference(name, fallback) {
  try {
    return (
      JSON.parse(localStorage.getItem(`seats.${name}`) ?? "null") ?? fallback
    );
  } catch {
    return fallback;
  }
}
export function writePreference(name, value) {
  try {
    localStorage.setItem(`seats.${name}`, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

async function readEvent() {
  const response = await fetch(`/api/events/${eventId}`, {
    headers,
    cache: "no-store",
  });
  if (!response.ok) throw new Error("read");
  const event = await response.json();
  if (
    event.id !== eventId ||
    !event.customProperties ||
    !Number.isSafeInteger(event.version)
  )
    throw new Error("event");
  const ids = event.customProperties[key] ?? [];
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string"))
    throw new Error("shortlist");
  return { event, ids: new Set(ids) };
}
async function workspaceBookmarks(method = "GET", id) {
  const path = "/api/workspaces/current/venue-bookmarks";
  const response = await fetch(
    id ? `${path}/${encodeURIComponent(id)}` : path,
    {
      method,
      headers,
      cache: "no-store",
    },
  );
  if (!response.ok)
    throw new Error(
      [403, 404].includes(response.status) ? "forbidden" : "shortlist",
    );
  const { ids } = await response.json();
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string"))
    throw new Error("shortlist");
  return new Set(ids);
}
export async function loadSaved() {
  if (workspace)
    return memberRole === "guest" ? new Set() : workspaceBookmarks();
  if (eventId) return (await readEvent()).ids;
  const ids = readPreference("bookmarks", []);
  return new Set(Array.isArray(ids) ? ids : []);
}
export async function saveVenue(id, save) {
  if (workspace) {
    if (memberRole !== "owner" && memberRole !== "editor")
      throw new Error("forbidden");
    return workspaceBookmarks(save ? "PUT" : "DELETE", id);
  }
  if (!eventId) {
    const ids = await loadSaved();
    if (save) ids.add(id);
    else ids.delete(id);
    if (!writePreference("bookmarks", [...ids])) throw new Error("storage");
    return ids;
  }
  // Reapply just the requested change after a concurrent legacy event edit.
  for (let attempt = 0; attempt < 3; attempt++) {
    const { event, ids } = await readEvent();
    if (ids.has(id) === save) return ids;
    if (save) ids.add(id);
    else ids.delete(id);
    const response = await fetch(`/api/events/${eventId}`, {
      method: "PATCH",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({
        expectedVersion: event.version,
        customProperties: { ...event.customProperties, [key]: [...ids] },
      }),
    });
    if (response.ok) return ids;
    if (response.status !== 409)
      throw new Error(
        [403, 404].includes(response.status) ? "forbidden" : "write",
      );
  }
  throw new Error("conflict");
}
