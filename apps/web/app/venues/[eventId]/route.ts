import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { apiRequestTimeoutMs, objectIdParamsSchema } from "@livtales/schemas";
import { readSessionToken } from "../../../lib/session-cookie";

export const dynamic = "force-dynamic";

const privateHeaders = {
  "cache-control": "private, no-store",
  "x-robots-tag": "noindex",
};

function failure(status: number) {
  return new Response(null, { status, headers: privateHeaders });
}

/** Serve the standalone guide only after the Event API authorises this request. */
export async function GET(
  request: Request,
  context: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await context.params;
  const url = new URL(request.url);
  const space = url.searchParams.get("space");
  const valid = (id: string) => objectIdParamsSchema.safeParse({ id }).success;
  if (!valid(eventId) || (space !== null && !valid(space))) return failure(404);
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
  try {
    response = await fetch(new URL(`/api/events/${eventId}`, api), {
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
    await response.body?.cancel();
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
  const page = await readFile(
    join(process.cwd(), "venues/dist/index.html"),
    "utf8",
  );
  return new Response(page.replace("<script>", `<script nonce="${nonce}">`), {
    headers: { ...privateHeaders, "Content-Type": "text/html; charset=utf-8" },
  });
}
