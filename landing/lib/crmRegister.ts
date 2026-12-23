import { appUrl } from "./utils";
import type { FetchLike } from "./tenants";

const TERMS_VERSION = "v2-2026-10";
const USERNAME_RE = /^[a-z0-9][a-z0-9._]{2,29}$/;
const RESERVED = new Set(["admin", "root", "administrator"]);

export class CrmRegisterError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export type CrmRegisterInput = {
  name: string;
  clinicName: string;
  phone: string;
  email: string;
  password: string;
  username: string;
};

export type CrmRegisterResult = {
  clinicId: string;
  userId: string;
  username: string;
};

function crmAuthUrl(action: string) {
  return `${appUrl().replace(/\/$/, "")}/api/auth?action=${encodeURIComponent(action)}`;
}

export function crmUsername(email: string, phone: string, seed: string) {
  const local = (email.split("@")[0] || "").toLowerCase().replace(/[^a-z0-9._]/g, "").slice(0, 30);
  const digits = phone.replace(/\D/g, "").slice(-6);
  const fallback = `dr${digits || seed.toLowerCase().replace(/[^a-z0-9]/g, "").slice(-6) || "clinic"}`;
  let base = local.length >= 3 ? local : fallback;
  if (!USERNAME_RE.test(base) || RESERVED.has(base)) base = fallback;
  if (!USERNAME_RE.test(base) || RESERVED.has(base)) base = `clinic${seed.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "user"}`;
  return base.slice(0, 30);
}

async function readBody(response: Response) {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function failFromCrm(status: number, error: string) {
  if (status === 409 || error === "phone_taken" || error === "username_taken" || error === "clinic_taken") {
    throw new CrmRegisterError("Bu telefon yoki email allaqachon ro'yxatdan o'tgan. Kirishdan foydalaning.", 409);
  }
  if (error === "weak_password") {
    throw new CrmRegisterError("Parol kamida 8 ta belgi va 1 ta raqamdan iborat bo'lsin.", 400);
  }
  if (error === "phone_format" || error === "phone_required") {
    throw new CrmRegisterError("Telefon raqamini +998 bilan kiriting.", 400);
  }
  if (error === "bad_username") {
    throw new CrmRegisterError("Login yaratilmadi. Qayta urinib ko'ring.", 400);
  }
  if (status === 429 || error === "too_many_requests") {
    throw new CrmRegisterError("Juda ko'p urinish. Birozdan keyin qayta urinib ko'ring.", 429);
  }
  throw new CrmRegisterError("Klinika CRM ga yozilmadi. Qayta urinib ko'ring.", 502);
}

async function postCrm(action: string, body: Record<string, unknown>, fetchImpl: FetchLike) {
  const response = await fetchImpl(crmAuthUrl(action), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  return { response, data: await readBody(response) };
}

async function registerLegacy(input: CrmRegisterInput, fetchImpl: FetchLike): Promise<CrmRegisterResult> {
  const clinicId = input.clinicName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || `clinic-${input.username}`;
  const { response, data } = await postCrm(
    "register",
    {
      clinic: { id: clinicId, name: input.clinicName, plan: "pro" },
      admin: {
        username: input.username,
        password: input.password,
        name: input.name,
        full_name: input.name,
        phone: input.phone,
      },
    },
    fetchImpl,
  );
  if (response.status !== 200 || data.ok !== true || !data.clinic_id) {
    failFromCrm(response.status, String(data.error || ""));
  }
  return {
    clinicId: String(data.clinic_id),
    userId: String(data.user_id || `user-${data.clinic_id}`),
    username: input.username,
  };
}

/** Create the clinic through CRM `/api/auth`, which already holds the service role. */
export async function registerClinicOnCrm(input: CrmRegisterInput, fetchImpl: FetchLike = fetch): Promise<CrmRegisterResult> {
  let username = input.username;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const opened = await postCrm(
      "signup-session",
      {
        role: "owner",
        clinic_name: input.clinicName,
        name: input.name,
        username,
        phone: input.phone,
        password: input.password,
        plan: "pro",
        terms_version: TERMS_VERSION,
        consent: true,
      },
      fetchImpl,
    );
    const openError = String(opened.data.error || "");
    if (opened.response.status === 400 && openError === "bad_request") {
      return registerLegacy({ ...input, username }, fetchImpl);
    }
    if (openError === "bad_username" && attempt < 3) {
      username = `${username.slice(0, 20)}${attempt + 2}`.slice(0, 30);
      continue;
    }
    if (opened.response.status !== 200 || typeof opened.data.signup_token !== "string") {
      failFromCrm(opened.response.status, openError);
    }

    const created = await postCrm("register", { signup_token: opened.data.signup_token }, fetchImpl);
    const createError = String(created.data.error || "");
    if (createError === "username_taken" && attempt < 3) {
      username = `${username.slice(0, 20)}${attempt + 2}`.slice(0, 30);
      continue;
    }
    if (created.response.status !== 200 || created.data.ok !== true || !created.data.clinic_id || !created.data.user_id) {
      failFromCrm(created.response.status, createError);
    }
    return {
      clinicId: String(created.data.clinic_id),
      userId: String(created.data.user_id),
      username,
    };
  }
  throw new CrmRegisterError("Klinika CRM ga yozilmadi. Qayta urinib ko'ring.", 502);
}
