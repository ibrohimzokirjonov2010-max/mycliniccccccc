import assert from "node:assert/strict";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import path from "path";
import { beforeEach, describe, test } from "node:test";
import { registerAccount } from "./accounts";
import {
  formatSalesAlertMessage,
  formatTashkentTimestamp,
  sendSalesAlert,
} from "./salesAlert";
import { resetStoreForTests } from "./store";

process.env.LANDING_DATA_DIR = mkdtempSync(path.join(tmpdir(), "shifo-sales-alert-"));
process.env.BCRYPT_ROUNDS = "4";
process.env.NEXT_PUBLIC_APP_URL = "https://app-shahobidin-4.vercel.app";
process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";

const TOKEN = "123456:TEST-SALES-TOKEN";
const CHAT = "-1001234567890";

function productionEnv(extra: Record<string, string> = {}): {
  VERCEL_ENV: string;
  SALES_TELEGRAM_BOT_TOKEN: string;
  SALES_TELEGRAM_CHAT_ID: string;
} {
  return {
    VERCEL_ENV: "production",
    SALES_TELEGRAM_BOT_TOKEN: TOKEN,
    SALES_TELEGRAM_CHAT_ID: CHAT,
    ...extra,
  };
}

function jsonResponse(status: number, body: unknown = { ok: true }) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function request() {
  return new Request("http://localhost:3000/api/auth/register");
}

describe("sales telegram alerts", { concurrency: 1 }, () => {
  beforeEach(async () => {
    process.env.BCRYPT_ROUNDS = "4";
    await resetStoreForTests();
  });

  test("no-ops outside production and when Telegram env is missing", async () => {
    const previewCalls: string[] = [];
    const preview = await sendSalesAlert({ clinicName: "Smile" }, {
      env: { VERCEL_ENV: "preview", SALES_TELEGRAM_BOT_TOKEN: TOKEN, SALES_TELEGRAM_CHAT_ID: CHAT },
      fetch: (async (url: string) => {
        previewCalls.push(String(url));
        return jsonResponse(200);
      }) as typeof fetch,
    });
    assert.deepEqual(preview, { sent: false, reason: "not_production" });
    assert.equal(previewCalls.length, 0);

    const missingCalls: string[] = [];
    const missing = await sendSalesAlert({ clinicName: "Smile" }, {
      env: { VERCEL_ENV: "production" },
      fetch: (async (url: string) => {
        missingCalls.push(String(url));
        return jsonResponse(200);
      }) as typeof fetch,
    });
    assert.deepEqual(missing, { sent: false, reason: "unconfigured" });
    assert.equal(missingCalls.length, 0);
  });

  test("posts an escaped Uzbek Telegram payload in Asia/Tashkent time", async () => {
    const now = new Date("2026-12-20T10:52:00.000Z");
    const calls: Array<{ url: string; body: string }> = [];
    const result = await sendSalesAlert({
      clinicName: "Smile <Dent> & Co",
      ownerName: 'Ali "Vali"',
      phone: "+998901112233",
      city: "Toshkent",
      source: "landing",
      trialEnd: "2027-01-03",
      clinicId: "tabc123",
      registeredAt: now,
    }, {
      env: productionEnv(),
      now,
      fetch: (async (url: string, init?: RequestInit) => {
        calls.push({ url: String(url), body: String(init?.body || "") });
        return jsonResponse(200);
      }) as typeof fetch,
    });
    assert.deepEqual(result, { sent: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, `https://api.telegram.org/bot${TOKEN}/sendMessage`);
    const payload = JSON.parse(calls[0].body) as { chat_id: string; text: string; parse_mode: string };
    assert.equal(payload.chat_id, CHAT);
    assert.equal(payload.parse_mode, "HTML");
    assert.match(payload.text, /Yangi klinika ro'yxatdan o'tdi/);
    assert.match(payload.text, /Smile &lt;Dent&gt; &amp; Co/);
    assert.match(payload.text, /Ali &quot;Vali&quot;/);
    assert.match(payload.text, /Manba: landing/);
    assert.match(payload.text, /14 kunlik Pro sinov/);
    assert.match(payload.text, /UTC\+5/);
    assert.equal(payload.text.includes("<Dent>"), false);
    assert.equal(formatTashkentTimestamp(now).includes("15:52:00"), true);
    assert.equal(formatSalesAlertMessage({ clinicName: "A" }, now).includes("Manba: landing"), true);
  });

  test("timeout, network failure, and Telegram 500 do not throw", async () => {
    const warnings: string[] = [];
    const original = console.warn;
    console.warn = (...args: unknown[]) => { warnings.push(args.map(String).join(" ")); };
    try {
      const timeout = await sendSalesAlert({ clinicName: "Smile" }, {
        env: productionEnv(),
        timeoutMs: 20,
        fetch: ((_url: string, init?: RequestInit) => new Promise((_, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const error = new Error("aborted");
            error.name = "AbortError";
            reject(error);
          });
        })) as typeof fetch,
      });
      assert.equal(timeout.sent, false);
      assert.equal(timeout.reason, "timeout");

      const network = await sendSalesAlert({ clinicName: "Smile" }, {
        env: productionEnv(),
        fetch: (async () => { throw new Error(`connect failed ${TOKEN}`); }) as typeof fetch,
      });
      assert.equal(network.sent, false);

      const failed = await sendSalesAlert({ clinicName: "Smile" }, {
        env: productionEnv(),
        fetch: (async () => jsonResponse(500, { ok: false })) as typeof fetch,
      });
      assert.equal(failed.sent, false);
      assert.equal(warnings.some((line) => line.includes(TOKEN)), false);
    } finally {
      console.warn = original;
    }
  });

  test("landing registration alerts only when the CRM clinic did not already exist", async () => {
    const previous = {
      CRM_SUPABASE_DISABLED: process.env.CRM_SUPABASE_DISABLED,
      CRM_SUPABASE_URL: process.env.CRM_SUPABASE_URL,
      CRM_SUPABASE_KEY: process.env.CRM_SUPABASE_KEY,
      VERCEL_ENV: process.env.VERCEL_ENV,
      SALES_TELEGRAM_BOT_TOKEN: process.env.SALES_TELEGRAM_BOT_TOKEN,
      SALES_TELEGRAM_CHAT_ID: process.env.SALES_TELEGRAM_CHAT_ID,
    };
    delete process.env.CRM_SUPABASE_DISABLED;
    process.env.CRM_SUPABASE_URL = "https://crm.example.test";
    process.env.CRM_SUPABASE_KEY = "crm-key";
    process.env.VERCEL_ENV = "production";
    process.env.SALES_TELEGRAM_BOT_TOKEN = TOKEN;
    process.env.SALES_TELEGRAM_CHAT_ID = CHAT;

    const clinics = new Map<string, Record<string, unknown>>();
    const telegram: string[] = [];
    const fetchImpl = async (url: string, init?: RequestInit) => {
      if (String(url).includes("api.telegram.org")) {
        telegram.push(String(init?.body || ""));
        return jsonResponse(200);
      }
      if (String(url).includes("/rest/v1/clinics") && (!init?.method || init.method === "GET")) {
        const id = decodeURIComponent(String(url).split("id=eq.")[1]?.split("&")[0] || "");
        const row = clinics.get(id);
        return jsonResponse(200, row ? [row] : []);
      }
      if (String(url).includes("/rest/v1/clinics") && init?.method === "POST") {
        const row = JSON.parse(String(init.body || "{}")) as Record<string, unknown>;
        clinics.set(String(row.id), {
          id: row.id,
          name: row.name,
          status: row.status,
          expires_at: row.expires_at,
          plan: row.plan,
          logo: row.logo,
          monthly_fee: row.monthly_fee,
        });
        return jsonResponse(201, {});
      }
      if (String(url).includes("/rest/v1/users")) return jsonResponse(201, {});
      return jsonResponse(200, []);
    };

    try {
      const created = await registerAccount(
        { name: "Dilnoza Rahimova", clinic: "Smile Dental", phone: "901112233", password: "parol1234" },
        request(),
        fetchImpl,
      );
      assert.equal(created.ok, true);
      assert.equal(telegram.length, 1);
      assert.match(telegram[0], /Smile Dental/);
      assert.match(telegram[0], /Manba: landing/);
    } finally {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      process.env.CRM_SUPABASE_DISABLED = "1";
    }
  });

  test("landing skips the alert when readCrmClinic finds the clinic before writing", async () => {
    const previous = {
      CRM_SUPABASE_DISABLED: process.env.CRM_SUPABASE_DISABLED,
      CRM_SUPABASE_URL: process.env.CRM_SUPABASE_URL,
      CRM_SUPABASE_KEY: process.env.CRM_SUPABASE_KEY,
      VERCEL_ENV: process.env.VERCEL_ENV,
      SALES_TELEGRAM_BOT_TOKEN: process.env.SALES_TELEGRAM_BOT_TOKEN,
      SALES_TELEGRAM_CHAT_ID: process.env.SALES_TELEGRAM_CHAT_ID,
    };
    delete process.env.CRM_SUPABASE_DISABLED;
    process.env.CRM_SUPABASE_URL = "https://crm.example.test";
    process.env.CRM_SUPABASE_KEY = "crm-key";
    process.env.VERCEL_ENV = "production";
    process.env.SALES_TELEGRAM_BOT_TOKEN = TOKEN;
    process.env.SALES_TELEGRAM_CHAT_ID = CHAT;

    const telegram: string[] = [];
    let clinicReads = 0;
    const fetchImpl = async (url: string, init?: RequestInit) => {
      if (String(url).includes("api.telegram.org")) {
        telegram.push(String(init?.body || ""));
        return jsonResponse(200);
      }
      if (String(url).includes("/rest/v1/clinics") && (!init?.method || init.method === "GET")) {
        clinicReads += 1;
        const id = decodeURIComponent(String(url).split("id=eq.")[1]?.split("&")[0] || "");
        return jsonResponse(200, [{
          id,
          name: "Existing Dental",
          status: "Active",
          expires_at: "2027-01-03",
          plan: "pro",
          logo: "",
          monthly_fee: 189000,
        }]);
      }
      if (String(url).includes("/rest/v1/")) return jsonResponse(201, {});
      return jsonResponse(200, []);
    };

    try {
      const created = await registerAccount(
        { name: "Jasur Aliyev", clinic: "Existing Dental", phone: "939998877", password: "sinovparol" },
        request(),
        fetchImpl,
      );
      assert.equal(created.ok, true);
      assert.equal(clinicReads >= 1, true);
      assert.equal(telegram.length, 0);
    } finally {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      process.env.CRM_SUPABASE_DISABLED = "1";
    }
  });

  test("Telegram failure does not break landing signup", async () => {
    const previous = {
      CRM_SUPABASE_DISABLED: process.env.CRM_SUPABASE_DISABLED,
      VERCEL_ENV: process.env.VERCEL_ENV,
      SALES_TELEGRAM_BOT_TOKEN: process.env.SALES_TELEGRAM_BOT_TOKEN,
      SALES_TELEGRAM_CHAT_ID: process.env.SALES_TELEGRAM_CHAT_ID,
    };
    process.env.CRM_SUPABASE_DISABLED = "1";
    process.env.VERCEL_ENV = "production";
    process.env.SALES_TELEGRAM_BOT_TOKEN = TOKEN;
    process.env.SALES_TELEGRAM_CHAT_ID = CHAT;
    try {
      const created = await registerAccount(
        { name: "Ali Karimov", clinic: "Nur Dent", phone: "901110000", password: "parol1234" },
        request(),
        (async () => { throw new Error("telegram down"); }) as typeof fetch,
      );
      assert.equal(created.ok, true);
      assert.equal(created.clinicName, "Nur Dent");
    } finally {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
