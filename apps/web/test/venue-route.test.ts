import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../app/venues/[eventId]/route";
import { GET as getWorkspaceGuide } from "../app/venues/route";
import { sessionCookieName } from "../lib/session-cookie";

const readGuide = vi.hoisted(() => vi.fn<() => Promise<string | Buffer>>());
vi.mock("node:fs/promises", () => ({ readFile: readGuide }));

const api = vi.fn<typeof fetch>();
const eventId = "612afd89-379d-4914-9897-e4d4914bf407";
const space = "6ef07317-9043-4a95-8f24-35c42a2b55af";
const nonce = "yRRNvsA6FUt+fye8Ts5/cQ==";
const origin = "https://api.example.test";

function requestGuide({
  id = eventId,
  workspace = "",
  session = true,
  token = "session-token",
  signal = new AbortController().signal,
  scriptNonce = nonce,
  photo = "",
} = {}) {
  const url = new URL(`/venues/${id}`, "https://web.example.test");
  if (photo) url.searchParams.set("photo", photo);
  if (workspace) url.searchParams.set("space", workspace);
  const headers = new Headers();
  if (session)
    headers.set("cookie", `theme=dark; ${sessionCookieName}=${token}`);
  if (scriptNonce) headers.set("x-nonce", scriptNonce);
  return GET(new Request(url, { headers, signal }), {
    params: Promise.resolve({ eventId: id }),
  });
}

function expectPrivate(response: Response, status: number) {
  expect(response.status).toBe(status);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.get("x-robots-tag")).toBe("noindex");
}

beforeEach(() => {
  vi.stubGlobal("fetch", api);
  vi.stubEnv("API_INTERNAL_URL", origin);
  readGuide.mockResolvedValue("<main>Venues</main><script>start()</script>");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe("workspace venue guide", () => {
  const open = (query = "") =>
    getWorkspaceGuide(
      new Request(`https://web.example.test/venues${query}`, {
        headers: { cookie: `${sessionCookieName}=token`, "x-nonce": nonce },
      }),
    );
  function session(role: "editor" | "viewer" | null) {
    const workspace = { id: space, displayName: "Space" };
    return Response.json({
      workspace,
      availableWorkspaces: [
        { ...workspace, personal: false, ownerDisplayName: "Planner", role },
      ],
    });
  }
  it.each(["editor", "viewer", null] as const)(
    "serves only the workspace ID and role for %s",
    async (role) => {
      api.mockResolvedValue(session(role));
      readGuide.mockResolvedValue("<body><script>start()</script></body>");
      const res = await open("?space=" + space);
      expectPrivate(res, 200);
      expect(await res.text()).toBe(
        `<body data-venue-space="${space}" data-venue-role="${role ?? "guest"}"><script nonce="${nonce}">start()</script></body>`,
      );
      expect(api).toHaveBeenCalledExactlyOnceWith(
        new URL("/api/auth/session", origin),
        expect.objectContaining({
          headers: { authorization: "Bearer token", "x-workspace-id": space },
        }),
      );
    },
  );
  it("denies a different space and a signed-out photo request before reading files", async () => {
    api
      .mockResolvedValueOnce(session("editor"))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));
    expectPrivate(await open("?space=" + eventId), 404);
    expectPrivate(await open("?photo=" + "e".repeat(64) + ".webp"), 303);
    expect(readGuide).not.toHaveBeenCalled();
  });
  it("chooses the signed-in account's own space when opened directly", async () => {
    api.mockResolvedValue(session("editor"));
    readGuide.mockResolvedValue("<body></body>");
    const res = await open();
    expect(await res.text()).toContain(`data-venue-space="${space}"`);
  });
});

describe("event venue guide", () => {
  it.each([
    { input: { session: false }, status: 303 },
    { input: { id: "invalid" }, status: 404 },
    { input: { workspace: "invalid" }, status: 404 },
    { input: { scriptNonce: "" }, status: 503 },
    { input: { scriptNonce: "invalid nonce" }, status: 503 },
  ])(
    "rejects $input locally before reading the guide",
    async ({ input, status }) => {
      const response = await requestGuide(input);
      expectPrivate(response, status);
      if (status === 303)
        expect(response.headers.get("location")).toBe("/sign-in");
      expect(api).not.toHaveBeenCalled();
      expect(readGuide).not.toHaveBeenCalled();
    },
  );

  it.each([
    [401, 303],
    [403, 404],
    [404, 404],
    [302, 503],
    [500, 503],
  ])(
    "keeps the guide private when the Event API returns %i",
    async (upstream, status) => {
      api.mockResolvedValue(
        new Response("event details", { status: upstream }),
      );
      const response = await requestGuide();
      expectPrivate(response, status);
      expect(response.headers.get("location")).toBe(
        status === 303 ? "/sign-in" : null,
      );
      expect(await response.text()).toBe("");
      expect(readGuide).not.toHaveBeenCalled();
    },
  );

  it("serves only cached, digest-named photos after checking event access", async () => {
    const photo = "a".repeat(64) + ".webp";
    for (const name of [
      "../" + photo,
      "https://example.test/image.webp",
      photo + ".html",
      `${"a".repeat(64)}-321.webp`,
      `${"a".repeat(64)}-320-640.webp`,
    ]) {
      expectPrivate(await requestGuide({ photo: name }), 404);
    }
    expect(api).not.toHaveBeenCalled();
    api.mockResolvedValueOnce(new Response(null, { status: 404 }));
    expectPrivate(await requestGuide({ photo }), 404);
    expect(readGuide).not.toHaveBeenCalled();
    api.mockResolvedValue(Response.json({ id: eventId }));
    readGuide.mockRejectedValueOnce(
      Object.assign(new Error(), { code: "ENOENT" }),
    );
    expectPrivate(await requestGuide({ photo }), 404);
    readGuide.mockResolvedValueOnce(Buffer.from("sample"));
    const image = await requestGuide({ photo, workspace: space });
    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toBe("image/webp");
    expect(image.headers.get("cache-control")).toContain("private");
    expect(await image.text()).toBe("sample");
    expect(readGuide).toHaveBeenLastCalledWith(
      expect.stringContaining(`venues/dist/photos/${photo}`),
    );
  });

  it("shares a pending access check across sizes but checks again after revocation", async () => {
    const gate = Promise.withResolvers<Response>();
    api
      .mockReturnValueOnce(gate.promise)
      .mockResolvedValueOnce(new Response(null, { status: 403 }));
    const first = `${"a".repeat(64)}-320.webp`;
    const second = `${"b".repeat(64)}-640.webp`;
    const pair = Promise.all([
      requestGuide({ photo: first }),
      requestGuide({ photo: second }),
    ]);
    await vi.waitFor(() => expect(api).toHaveBeenCalledOnce());
    expect(readGuide).not.toHaveBeenCalled();
    gate.resolve(Response.json({ id: eventId }));
    const images = await pair;
    expect(images.map((r) => r.status)).toEqual([200, 200]);
    expect(api).toHaveBeenCalledOnce();
    for (const file of [first, second])
      expect(readGuide).toHaveBeenCalledWith(
        expect.stringContaining(`/photos/${file}`),
      );
    expectPrivate(await requestGuide({ photo: first }), 404);
    expect(api).toHaveBeenCalledTimes(2);
    expect(readGuide).toHaveBeenCalledTimes(2);
  });

  it("isolates overlapping permissions by session, space and event", async () => {
    const photo = `${"f".repeat(64)}.webp`;
    const gate = Promise.withResolvers<Response>();
    api
      .mockReturnValueOnce(gate.promise)
      .mockImplementation(async () => new Response(null, { status: 403 }));
    const allowed = requestGuide({ photo, workspace: space });
    await vi.waitFor(() => expect(api).toHaveBeenCalledOnce());
    const denied = await Promise.all([
      requestGuide({ photo, workspace: space, token: "other" }),
      requestGuide({ photo, workspace: eventId }),
      requestGuide({ photo, workspace: space, id: space }),
    ]);
    for (const response of denied) expectPrivate(response, 404);
    expect(readGuide).not.toHaveBeenCalled();
    gate.resolve(Response.json({ id: eventId }));
    expect((await allowed).status).toBe(200);
  });

  it("keeps a sibling image alive on cancellation and retries failed checks", async () => {
    const photo = `${"f".repeat(64)}.webp`;
    const gate = Promise.withResolvers<Response>();
    const controller = new AbortController();
    api
      .mockReturnValueOnce(gate.promise)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(Response.json({ id: eventId }));
    const cancelled = requestGuide({ photo, signal: controller.signal });
    const sibling = requestGuide({ photo });
    await vi.waitFor(() => expect(api).toHaveBeenCalledOnce());
    controller.abort();
    expect(api.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
    gate.resolve(Response.json({ id: eventId }));
    expectPrivate(await cancelled, 503);
    expect((await sibling).status).toBe(200);
    expectPrivate(await requestGuide({ photo }), 503);
    expect((await requestGuide({ photo })).status).toBe(200);
    expect(api).toHaveBeenCalledTimes(3);
  });

  it("withholds the guide when the access check fails", async () => {
    api.mockRejectedValue(new Error("connection failed"));
    expectPrivate(await requestGuide(), 503);
    expect(readGuide).not.toHaveBeenCalled();
  });

  it("checks the session in the selected space and serves the guide with the request nonce", async () => {
    api.mockResolvedValue(Response.json({ id: eventId }));
    const response = await requestGuide({ workspace: space });
    expect(api).toHaveBeenCalledExactlyOnceWith(
      new URL(`/api/events/${eventId}`, origin),
      expect.objectContaining({
        headers: {
          authorization: "Bearer session-token",
          "x-workspace-id": space,
        },
        cache: "no-store",
        redirect: "manual",
      }),
    );
    expectPrivate(response, 200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(await response.text()).toBe(
      `<main>Venues</main><script nonce="${nonce}">start()</script>`,
    );
  });

  it("checks access again after a successful visit without a space", async () => {
    api
      .mockResolvedValueOnce(Response.json({ id: eventId }))
      .mockResolvedValueOnce(new Response(null, { status: 403 }));
    expectPrivate(await requestGuide(), 200);
    expect(api).toHaveBeenCalledWith(
      new URL(`/api/events/${eventId}`, origin),
      expect.objectContaining({
        headers: { authorization: "Bearer session-token" },
      }),
    );
    expectPrivate(await requestGuide(), 404);
    expect(readGuide).toHaveBeenCalledOnce();
  });
});
