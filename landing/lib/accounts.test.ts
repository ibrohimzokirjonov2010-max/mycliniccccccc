import assert from "node:assert/strict";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import path from "path";
import { beforeEach, describe, test } from "node:test";
import { loginAccount, parseRegistration, redeemHandoff, registerAccount, sessionStatus, startPayment, startTrial } from "./accounts";
import { isPasswordHash, verifyPassword } from "./password";
import { resetStoreForTests } from "./store";
import { buildCrmRows, writeClinicAccess } from "./tenants";

process.env.LANDING_DATA_DIR = mkdtempSync(path.join(tmpdir(), "shifo-accounts-"));
process.env.CRM_SUPABASE_DISABLED = "1";
process.env.BCRYPT_ROUNDS = "4";
process.env.NEXT_PUBLIC_APP_URL = "https://app-shahobidin-4.vercel.app";
process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;

function request() {
  return new Request("http://localhost:3000/api/auth/register");
}

describe("trial registration", { concurrency: 1 }, () => {
  beforeEach(async () => {
    process.env.CRM_SUPABASE_DISABLED = "1";
    process.env.BCRYPT_ROUNDS = "4";
    await resetStoreForTests();
  });

  test("requires a clinic name, a phone, and a password", () => {
    assert.throws(() => parseRegistration({ name: "Akmal Karimov", password: "parol1234", phone: "901112233" }), /errClinicRequired/);
    assert.throws(() => parseRegistration({ name: "Akmal Karimov", password: "parol1234", clinic: "Smile" }), /errPhoneRequired/);
    assert.throws(() => parseRegistration({ name: "Akmal Karimov", password: "short", clinic: "Smile", phone: "901112233" }), /errPasswordWeak/);
    assert.throws(() => parseRegistration({ name: "Akmal Karimov", password: "parolsiz", clinic: "Smile", phone: "901112233" }), /errPasswordWeak/);
  });

  test("register starts a cardless 14-day Pro trial immediately", async () => {
    const created = await registerAccount(
      {
        name: "Dilnoza Rahimova",
        clinic: "Smile Dental",
        email: "dilnoza@smile.uz",
        phone: "901112233",
        password: "parol1234",
        plan: "basic",
        cycle: "year",
      },
      request(),
    );
    assert.equal(created.step, "crm");
    assert.equal(created.clinicName, "Smile Dental");
    assert.equal(created.username, "dilnoza");
    assert.equal(created.plan, "pro");
    assert.match(created.handoffUrl, /\/login#handoff=/);

    const { listSubscriptions } = await import("./tenants");
    const [saved] = await listSubscriptions();
    assert.equal(isPasswordHash(saved.temporaryPassword), true);
    assert.equal(await verifyPassword("parol1234", saved.temporaryPassword), true);
    assert.equal(saved.subscriptionStatus, "trialing");
    assert.equal(saved.ownerName, "Dilnoza Rahimova");
    const { user, clinic } = buildCrmRows(saved);
    assert.equal(user.username, "dilnoza");
    assert.equal(user.phone, "+998901112233");
    assert.equal(clinic.monthly_fee, 189_000);
    assert.equal(clinic.plan, "pro");
    assert.equal(clinic.status, "Active");

    const logged = await loginAccount("dilnoza@smile.uz", "parol1234", request());
    assert.equal(logged.clinicId, created.clinicId);
    const token = decodeURIComponent(logged.handoffUrl.split("handoff=")[1]?.split("&")[0] ?? "");
    const row = redeemHandoff(token);
    assert.equal(row?.username, "dilnoza");

    await assert.rejects(
      () => registerAccount(
        { name: "Dilnoza Rahimova", clinic: "Smile Dental", phone: "901112233", password: "parol1234" },
        request(),
      ),
      /errIdentityTaken/,
    );
  });

  test("phone registration creates a login from the phone", async () => {
    const created = await registerAccount(
      { name: "Jasur Aliyev", clinic: "Nur Dent", phone: "939998877", password: "sinovparol1", plan: "premium" },
      request(),
    );
    assert.equal(created.username, "dr998877");
    assert.equal(created.plan, "pro");
    assert.match(created.handoffUrl, /\/login#handoff=/);
    const logged = await loginAccount("dr998877", "sinovparol1", request());
    assert.equal(logged.clinicId, created.clinicId);
  });

  test("clinic access update keeps the existing password", async () => {
    const previous = process.env.CRM_SUPABASE_DISABLED;
    delete process.env.CRM_SUPABASE_DISABLED;
    const bodies: string[] = [];
    const fetchImpl = async (url: string, init?: RequestInit) => {
      if (typeof init?.body === "string") bodies.push(init.body);
      if (url.includes("select=password")) return new Response(JSON.stringify([{ password: "hash-keep" }]));
      if (url.includes("select=id,name")) {
        return new Response(JSON.stringify([{
          id: "t1",
          name: "QA",
          status: "Inactive",
          expires_at: "2026-09-30",
          plan: "pro",
          logo: "",
          monthly_fee: 189000,
        }]));
      }
      return new Response("", { status: 201 });
    };
    try {
      await writeClinicAccess("t1", {
        status: "Inactive",
        expiresAt: new Date().toISOString(),
        plan: "pro",
        monthlyFee: 189000,
        logoExtra: { pending_order: { id: "ord", amountUzs: 189000, cycle: "month", planId: "pro", createdAt: "2026-09-30", status: "pending" } },
      }, fetchImpl as typeof fetch);
      const saved = JSON.parse(bodies[0] || "{}") as { password?: string; pending_order?: unknown };
      assert.equal(saved.password, "hash-keep");
      assert.equal(bodies.some((body) => body.includes("pending_order")), true);
    } finally {
      process.env.CRM_SUPABASE_DISABLED = previous;
    }
  });

  test("CRM bridge creates the clinic and hands the owner to CRM login", async () => {
    const previous = process.env.CRM_SUPABASE_DISABLED;
    delete process.env.CRM_SUPABASE_DISABLED;
    const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
    const fetchImpl = async (url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
      calls.push({ url, body });
      if (url.includes("/rest/v1/")) throw new Error("anon supabase write is not allowed");
      if (url.includes("action=signup-session")) {
        assert.equal(body.consent, true);
        assert.equal(body.plan, "pro");
        assert.equal(body.phone, "+998901112233");
        assert.equal(typeof body.password, "string");
        return new Response(JSON.stringify({ ok: true, signup_token: "su_live" }), { status: 200 });
      }
      if (url.includes("action=register")) {
        assert.equal(body.signup_token, "su_live");
        return new Response(JSON.stringify({ ok: true, clinic_id: "smile-dental", user_id: "user-crm99" }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    };
    try {
      const created = await registerAccount(
        { name: "Dilnoza Rahimova", clinic: "Smile Dental", phone: "901112233", password: "parol1234" },
        request(),
        fetchImpl as typeof fetch,
      );
      assert.equal(created.clinicId, "smile-dental");
      assert.equal(created.username, "dr112233");
      assert.match(created.handoffUrl, /^https:\/\/app-shahobidin-4\.vercel\.app\/login#handoff=/);
      const token = decodeURIComponent(created.handoffUrl.split("handoff=")[1]?.split("&")[0] ?? "");
      const row = redeemHandoff(token);
      assert.equal(row?.clinicId, "smile-dental");
      assert.equal(row?.userId, "user-crm99");
      assert.equal(calls.some((call) => call.url.includes("app-shahobidin-4.vercel.app/api/auth")), true);
      assert.equal(JSON.stringify(calls).includes("CRM_SUPABASE"), false);
    } finally {
      process.env.CRM_SUPABASE_DISABLED = previous || "1";
    }
  });

  test("CRM write failure stays a 502 and a duplicate phone stays a 409", async () => {
    const previous = process.env.CRM_SUPABASE_DISABLED;
    delete process.env.CRM_SUPABASE_DISABLED;
    try {
      await assert.rejects(
        () => registerAccount(
          { name: "Malika Tosheva", clinic: "Nur Clinic", phone: "909998877", password: "parol1234" },
          request(),
          (async () => new Response(JSON.stringify({ ok: false, error: "db_error" }), { status: 500 })) as typeof fetch,
        ),
        (error: unknown) => {
          assert.equal((error as { status?: number }).status, 502);
          assert.match(String((error as Error).message), /errCrmWriteFailed/);
          return true;
        },
      );
      await assert.rejects(
        () => registerAccount(
          { name: "Malika Tosheva", clinic: "Nur Clinic", phone: "909998877", password: "parol1234" },
          request(),
          (async (url: string) => {
            if (String(url).includes("signup-session")) {
              return new Response(JSON.stringify({ ok: false, error: "phone_taken" }), { status: 409 });
            }
            return new Response("{}", { status: 500 });
          }) as typeof fetch,
        ),
        (error: unknown) => {
          assert.equal((error as { status?: number }).status, 409);
          return true;
        },
      );
    } finally {
      process.env.CRM_SUPABASE_DISABLED = previous || "1";
    }
  });
});
