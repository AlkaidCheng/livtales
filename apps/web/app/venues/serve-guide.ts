import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  apiRequestTimeoutMs,
  objectIdParamsSchema,
  sessionResponseSchema,
} from "@livtales/schemas";
import { readSessionToken } from "../../lib/session-cookie";

const guideSession = sessionResponseSchema.pick({
  workspace: true,
  availableWorkspaces: true,
});
const privateHeaders = {
  "cache-control": "private, no-store",
  "x-robots-tag": "noindex",
};

function failure(status: number) {
  return new Response(null, { status, headers: privateHeaders });
}

/** Old event links keep their narrower scope. The sidebar only needs a session. */
export async function serveGuide(request: Request, eventId?: string) {
  const url = new URL(request.url);
  const space = url.searchParams.get("space");
  const photo = url.searchParams.get("photo");
  if (photo !== null && !/^[a-f0-9]{64}\.webp$/u.test(photo))
    return failure(404);
  const valid = (id: string) => objectIdParamsSchema.safeParse({ id }).success;
  if (
    (eventId !== undefined && !valid(eventId)) ||
    (space !== null && !valid(space))
  )
    return failure(404);
  const session = readSessionToken(null, request.headers.get("cookie"));
  if (!session)
    return new Response(null, {
      status: 303,
      headers: { ...privateHeaders, location: "/sign-in" },
    });
  const nonce = request.headers.get("x-nonce");
  if (!nonce || !/^[a-zA-Z0-9+/]+=*$/.test(nonce)) return failure(503);
  const api = process.env.API_INTERNAL_URL ?? "http://localhost:4000";
  let response: Response;
  let workspace = "";
  try {
    const path = eventId ? `/api/events/${eventId}` : "/api/auth/session";
    response = await fetch(new URL(path, api), {
      headers: {
        authorization: `Bearer ${session}`,
        ...(space && { "x-workspace-id": space }),
      },
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.any([
        request.signal,
        AbortSignal.timeout(apiRequestTimeoutMs),
      ]),
    });
    if (!eventId && !photo && response.status === 200) {
      // Use only the verified workspace ID and role in the HTML. A user may
      // enter a space through one shared record without being a member.
      const { workspace: selected, availableWorkspaces } = guideSession.parse(
        await response.json(),
      );
      if (space !== null && space !== selected.id) return failure(404);
      const entry = availableWorkspaces.find((item) => item.id === selected.id);
      workspace = ` data-venue-space="${selected.id}" data-venue-role="${entry?.role ?? "guest"}"`;
    } else {
      await response.body?.cancel();
    }
  } catch {
    return failure(503);
  }
  if (response.status === 401)
    return new Response(null, {
      status: 303,
      headers: { ...privateHeaders, location: "/sign-in" },
    });
  if (response.status !== 200)
    return failure([403, 404].includes(response.status) ? 404 : 503);
  // The filename is a digest from the catalogue. This route never fetches a
  // publisher URL or accepts an arbitrary path from the browser.
  if (photo) {
    let bytes: Buffer;
    try {
      bytes = await readFile(join(process.cwd(), "venues/dist/photos", photo));
    } catch (error) {
      return failure(
        (error as NodeJS.ErrnoException).code === "ENOENT" ? 404 : 503,
      );
    }
    return new Response(new Uint8Array(bytes), {
      headers: {
        ...privateHeaders,
        "content-type": "image/webp",
        "cache-control": "private, max-age=86400",
        "x-content-type-options": "nosniff",
      },
    });
  }
  const page = await readFile(
    join(process.cwd(), "venues/dist/index.html"),
    "utf8",
  );
  return new Response(
    page
      .replace("<body>", `<body${workspace}>`)
      .replace("<script>", `<script nonce="${nonce}">`),
    {
      headers: {
        ...privateHeaders,
        "Content-Type": "text/html; charset=utf-8",
      },
    },
  );
}
