import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, UNAUTHORIZED_EVENT, apiFetch } from "./apiClient";

function fakeResponse(status: number, body: object) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
}

describe("apiFetch session loss", () => {
  let fired: number;

  beforeEach(() => {
    fired = 0;
    const target = new EventTarget();
    target.addEventListener(UNAUTHORIZED_EVENT, () => { fired++; });
    vi.stubGlobal("window", target);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("announces a rejected session on a normal request, and still throws", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse(401, { success: false, message: "Unauthorized" })));
    await expect(apiFetch("/stats/admin")).rejects.toMatchObject({ status: 401, message: "Unauthorized" });
    expect(fired).toBe(1);
  });

  it("does not announce for the app's own session check or for sign-in attempts", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse(401, { success: false, message: "Unauthorized" })));
    await expect(apiFetch("/users/me")).rejects.toBeInstanceOf(ApiError);
    await expect(apiFetch("/auth/sign-in/email", { method: "POST" })).rejects.toBeInstanceOf(ApiError);
    expect(fired).toBe(0);
  });

  it("stays quiet for other errors and for successes", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(fakeResponse(403, { success: false, message: "Forbidden" })).mockResolvedValueOnce(fakeResponse(200, { success: true, data: { ok: 1 } })));
    await expect(apiFetch("/users")).rejects.toMatchObject({ status: 403 });
    await expect(apiFetch("/users")).resolves.toEqual({ ok: 1 });
    expect(fired).toBe(0);
  });
});

describe("apiFetch errors", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("carries the server's reason code and any extra details", async () => {
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse(403, { success: false, code: "WRONG_PORTAL", message: "Use the manager sign-in.", useInstead: "manager" })));
    const error = (await apiFetch("/auth/sign-in/email", { method: "POST" }).catch((e: unknown) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(403);
    expect(error.code).toBe("WRONG_PORTAL");
    expect(error.message).toBe("Use the manager sign-in.");
    expect(error.details).toEqual({ useInstead: "manager" });
  });

  it("works without a code", async () => {
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse(500, { success: false, message: "Internal Server Error" })));
    const error = (await apiFetch("/hostels").catch((e: unknown) => e)) as ApiError;
    expect(error.code).toBeUndefined();
    expect(error.details).toEqual({});
  });
});
