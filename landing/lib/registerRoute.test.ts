import assert from "node:assert/strict";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import path from "path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { POST } from "../app/api/auth/register/route";
import { resetStoreForTests } from "./store";

process.env.LANDING_DATA_DIR = mkdtempSync(path.join(tmpdir(), "shifo-register-route-"));
process.env.BCRYPT_ROUNDS = "4";
process.env.NEXT_PUBLIC_APP_URL = "https://app-shahobidin-4.vercel.app";
process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";

const originalFetch = globalThis.fetch;

function jsonRequest(body: unknown) {
  return new Request("http://localhost:3000/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/register", { concurrency: 1 }, () => {
  beforeEach(async () => {
    process.env.CRM_SUPABASE_DISABLED = "1";
    process.env.BCRYPT_ROUNDS = "4";
    await resetStoreForTests();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env.CRM_SUPABASE_DISABLED = "1";
  });

  test("happy path returns a CRM handoff", async () => {
    const response = await POST(jsonRequest({
      name: "Dilnoza Rahimova",
      clinic: "Smile Dental",
      phone: "901112233",
      password: "parol1234",
    }));
    const data = await response.json() as { ok?: boolean; handoffUrl?: string; clinicId?: string };
    assert.equal(response.status, 200);
    assert.equal(data.ok, true);
    assert.match(String(data.handoffUrl), /\/login#handoff=/);
    assert.ok(data.clinicId);
  });

  test("duplicate phone returns 409", async () => {
    const payload = { name: "Dilnoza Rahimova", clinic: "Smile Dental", phone: "901112233", password: "parol1234" };
    assert.equal((await POST(jsonRequest(payload))).status, 200);
    const again = await POST(jsonRequest(payload));
    const data = await again.json() as { error?: string };
    assert.equal(again.status, 409);
    assert.match(String(data.error), /errIdentityTaken/);
  });

  test("CRM bridge uses the app auth URL and maps a CRM outage to 502", async () => {
    delete process.env.CRM_SUPABASE_DISABLED;
    const urls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("/rest/v1/")) throw new Error("anon key write");
      return new Response(JSON.stringify({ ok: false, error: "db_error" }), { status: 500 });
    }) as typeof fetch;

    const response = await POST(jsonRequest({
      name: "Jasur Aliyev",
      clinic: "Nur Dent",
      phone: "939998877",
      password: "sinovparol1",
    }));
    const data = await response.json() as { error?: string };
    assert.equal(response.status, 502);
    assert.match(String(data.error), /errCrmWriteFailed/);
    assert.equal(urls.some((url) => url.startsWith("https://app-shahobidin-4.vercel.app/api/auth?action=signup-session")), true);
    assert.equal(urls.some((url) => url.includes("/rest/v1/")), false);
  });
});
