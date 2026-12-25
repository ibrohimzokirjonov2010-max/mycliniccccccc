"use client";

import { FormEvent, useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { canonicalPlanId, chargeAmount, formatUzs, getTariff, type BillingCycle, type PlanId } from "@/config/tariffs";
import { crmLoginUrl } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLandingI18n } from "@/components/i18n-provider";

type Mode = "login" | "register";

type AuthResult = {
  message: string;
  clinicId: string;
  username: string;
  clinicName: string;
  expiresAt: string;
  handoffUrl: string;
  crmUrl: string;
  step?: "choose" | "payment" | "crm";
  resumeToken?: string;
  plan?: string;
  cycle?: BillingCycle;
  amountUzs?: number;
  paymeLive?: boolean;
  clickLive?: boolean;
  orderId?: string;
  supportUrl?: string;
  paymentUrl?: string;
  pending?: boolean;
};

export function AuthPanel({
  mode,
  onMode,
  plan = "pro",
  cycle = "month",
}: {
  mode: Mode;
  onMode?: (mode: Mode) => void;
  plan?: PlanId;
  cycle?: BillingCycle;
}) {
  return mode === "login" ? <LoginForm onMode={onMode} /> : <RegisterForm onMode={onMode} plan={plan} cycle={cycle} />;
}

export function RegisterWithPlan() {
  const params = useSearchParams();
  const plan = canonicalPlanId(params.get("plan") || "") || "pro";
  const cycle: BillingCycle = params.get("cycle") === "year" ? "year" : "month";
  const resume = params.get("resume") || "";
  if (resume) return <ResumeWait token={resume} />;
  return <AuthPanel mode="register" plan={plan} cycle={cycle} />;
}

function switchMode(mode: Mode, onMode?: (mode: Mode) => void) {
  if (onMode) {
    onMode(mode);
    return;
  }
  window.location.assign(mode === "login" ? crmLoginUrl() : "/royxatdan-otish");
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-mute">{hint}</p> : null}
    </div>
  );
}

function goCrm(url: string) {
  window.location.assign(url);
}

export function ResumeWait({ token }: { token: string }) {
  const { t, te } = useLandingI18n();
  const [note, setNote] = useState(t("resumeWait"));
  useEffect(() => {
    let stopped = false;
    let timer = 0;
    const tick = async () => {
      try {
        const response = await fetch("/api/auth/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const data = (await response.json()) as AuthResult & { error?: string };
        if (stopped) return;
        if (data.handoffUrl) {
          goCrm(data.handoffUrl);
          return;
        }
        setNote(data.error ? te(data.error, "resumeWait") : t("resumeWait"));
      } catch {
        if (!stopped) setNote(t("networkRetrying"));
      }
      timer = window.setTimeout(tick, 4000);
    };
    void tick();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [token, t, te]);
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9db7ff]">{t("payEyebrow")}</p>
      <h2 className="mt-2 text-3xl font-semibold tracking-tight">{t("waitingCrm")}</h2>
      <p className="mt-3 text-sm text-mute">{note}</p>
    </div>
  );
}

export function RegisterForm({
  onMode,
  plan = "pro",
  cycle = "month",
}: {
  onMode?: (mode: Mode) => void;
  plan?: PlanId;
  cycle?: BillingCycle;
}) {
  const { t, te } = useLandingI18n();
  const [planId] = useState<PlanId>(plan);
  const [cycleId] = useState<BillingCycle>(cycle);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AuthResult | null>(null);
  const [payment, setPayment] = useState<AuthResult | null>(null);

  useEffect(() => {
    if (!payment?.resumeToken || payment.paymentUrl) return undefined;
    let stopped = false;
    let timer = 0;
    const tick = async () => {
      try {
        const response = await fetch("/api/auth/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: payment.resumeToken }),
        });
        const data = (await response.json()) as AuthResult;
        if (!stopped && data.handoffUrl) {
          goCrm(data.handoffUrl);
          return;
        }
      } catch {
        /* keep waiting */
      }
      if (!stopped) timer = window.setTimeout(tick, 4000);
    };
    timer = window.setTimeout(tick, 4000);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [payment]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") || "");
    const confirm = String(form.get("confirm") || "");
    if (password !== confirm) {
      setError(t("passwordsMismatch"));
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(form.get("name") || ""),
          clinic: String(form.get("clinic") || ""),
          phone: String(form.get("phone") || ""),
          password,
          plan: planId,
          cycle: cycleId,
        }),
      });
      const data = (await response.json()) as AuthResult & { error?: string };
      if (!response.ok) {
        setError(te(data.error, "registerFailed"));
        return;
      }
      if (data.handoffUrl) {
        goCrm(data.handoffUrl);
        return;
      }
      setResult(data);
    } catch {
      setError(t("networkError"));
    } finally {
      setPending(false);
    }
  }

  async function continueWith(action: "trial" | "pay", provider?: "payme" | "click") {
    if (!result?.resumeToken) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/auth/continue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: result.resumeToken, action, provider }),
      });
      const data = (await response.json()) as AuthResult & { error?: string };
      if (!response.ok) {
        setError(te(data.error, "continueFailed"));
        return;
      }
      if (data.handoffUrl) {
        goCrm(data.handoffUrl);
        return;
      }
      if (data.paymentUrl) {
        goCrm(data.paymentUrl);
        return;
      }
      setPayment(data);
    } catch {
      setError(t("networkError"));
    } finally {
      setPending(false);
    }
  }

  if (payment) {
    const amount = formatUzs(payment.amountUzs || 0);
    return (
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9db7ff]">{t("payPending")}</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight">{t("buyPlan")}</h2>
        <p className="mt-3 text-sm leading-relaxed text-mute">
          {t("merchantOffline")}
        </p>
        <dl className="mt-5 space-y-3 rounded-2xl border border-line bg-[#0c121c] p-4 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-mute">{t("planLabel")}</dt>
            <dd className="font-semibold">{getTariff(payment.plan || "")?.name} · {payment.cycle === "year" ? t("yearlyShort") : t("monthlyShort")}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-mute">{t("amountLabel")}</dt>
            <dd className="font-semibold">{t("amountSom", { amount })}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-mute">{t("orderLabel")}</dt>
            <dd className="font-semibold">{payment.orderId?.slice(0, 8)}</dd>
          </div>
        </dl>
        <Button asChild className="mt-5 w-full" size="lg">
          <a href={payment.supportUrl || "https://t.me/dentist_shaxin"} target="_blank" rel="noreferrer">{t("payTelegram")}</a>
        </Button>
        <p className="mt-3 text-center text-xs text-mute">{t("waitConfirmKeep")}</p>
        {error ? <p className="mt-3 text-sm font-semibold text-rose-300" role="alert">{error}</p> : null}
      </div>
    );
  }

  if (result) {
    const amount = formatUzs(result.amountUzs || chargeAmount(result.plan || planId, result.cycle || cycleId));
    const live = Boolean(result.paymeLive || result.clickLive);
    return (
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9db7ff]">{t("accountOpened")}</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight">{t("trialOrPay")}</h2>
        <p className="mt-3 text-sm leading-relaxed text-mute">
          {t("accountCreated", { clinic: result.clinicName, plan: getTariff(result.plan || "")?.name || "" })}
        </p>
        <dl className="mt-5 space-y-3 rounded-2xl border border-line bg-[#0c121c] p-4 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-mute">{t("clinicId")}</dt>
            <dd className="font-semibold tracking-wide">{result.clinicId}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-mute">Login</dt>
            <dd className="font-semibold">{result.username}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-mute">{t("payEyebrow")}</dt>
            <dd className="font-semibold">{t("amountSom", { amount })}</dd>
          </div>
        </dl>
        <div className="mt-5 grid gap-2">
          <Button type="button" className="w-full" size="lg" disabled={pending} onClick={() => continueWith("trial")}>
            {pending ? t("opening") : t("startTrial")}
          </Button>
          {live && result.paymeLive ? (
            <Button type="button" variant="outline" className="w-full" disabled={pending} onClick={() => continueWith("pay", "payme")}>{t("buyPayme")}</Button>
          ) : null}
          {live && result.clickLive ? (
            <Button type="button" variant="outline" className="w-full" disabled={pending} onClick={() => continueWith("pay", "click")}>{t("buyClick")}</Button>
          ) : null}
          {!live ? (
            <Button type="button" variant="outline" className="w-full" disabled={pending} onClick={() => continueWith("pay")}>
              {t("buyPlan")}
            </Button>
          ) : null}
        </div>
        {error ? <p className="mt-3 text-sm font-semibold text-rose-300" role="alert">{error}</p> : null}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9db7ff]">{t("registerEyebrow")}</p>
        <h2 className="mt-1 text-3xl font-semibold tracking-tight">{t("openClinicAccount")}</h2>
      </div>
      <Field id="reg-name" label={t("nameLabel")}>
        <Input id="reg-name" name="name" autoComplete="name" required placeholder="Dilnoza Rahimova" />
      </Field>
      <Field id="reg-phone" label={t("phoneLabel")}>
        <Input id="reg-phone" name="phone" inputMode="tel" autoComplete="tel" required placeholder="+998 90 123 45 67" />
      </Field>
      <Field id="reg-clinic" label={t("clinicNameLabel")}>
        <Input id="reg-clinic" name="clinic" autoComplete="organization" required placeholder="Smile Dental" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="reg-password" label={t("passwordLabel")}>
          <Input id="reg-password" name="password" type="password" autoComplete="new-password" required minLength={8} placeholder={t("passwordHint")} />
        </Field>
        <Field id="reg-confirm" label={t("confirmPassword")}>
          <Input id="reg-confirm" name="confirm" type="password" autoComplete="new-password" required minLength={8} placeholder={t("reenter")} />
        </Field>
      </div>
      <p className="rounded-xl border border-line bg-[#0c121c] px-3 py-2 text-sm font-semibold text-white">
        {t("trialProBanner")}
      </p>
      {error ? <p className="text-sm font-semibold text-rose-300" role="alert">{error}</p> : null}
      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending ? t("opening") : t("openAccount")}
      </Button>
      <p className="text-center text-sm text-mute">
        {t("haveAccount")}{" "}
        <button type="button" className="font-semibold text-[#9db7ff]" onClick={() => switchMode("login", onMode)}>
          {t("login")}
        </button>
      </p>
    </form>
  );
}

export function LoginForm({ onMode }: { onMode?: (mode: Mode) => void }) {
  const { t, te } = useLandingI18n();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AuthResult | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: String(form.get("identifier") || ""),
          password: String(form.get("password") || ""),
        }),
      });
      const data = (await response.json()) as AuthResult & { error?: string };
      if (!response.ok) {
        setError(te(data.error, "loginFailed"));
        return;
      }
      setResult(data);
    } catch {
      setError(t("networkError"));
    } finally {
      setPending(false);
    }
  }

  if (result) {
    return (
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9db7ff]">{t("accountFound")}</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight">{t("crmReady")}</h2>
        <p className="mt-3 text-sm text-mute">
          {result.clinicName} · login <span className="font-semibold text-ink">{result.username}</span>
        </p>
        <Button asChild className="mt-5 w-full" size="lg">
          <a href={result.handoffUrl}>{t("enterCrm")}</a>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9db7ff]">{t("accountEyebrow")}</p>
        <h2 className="mt-1 text-3xl font-semibold tracking-tight">{t("login")}</h2>
      </div>
      <Field id="login-id" label={t("loginIdLabel")}>
        <Input id="login-id" name="identifier" autoComplete="username" required placeholder="dilnoza@smile.uz" />
      </Field>
      <Field id="login-password" label={t("passwordLabel")}>
        <Input id="login-password" name="password" type="password" autoComplete="current-password" required placeholder={t("passwordLabel")} />
      </Field>
      {error ? <p className="text-sm font-semibold text-rose-300" role="alert">{error}</p> : null}
      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending ? t("checking") : t("login")}
      </Button>
      <p className="text-center text-sm text-mute">
        {t("noAccount")}{" "}
        <button type="button" className="font-semibold text-[#9db7ff]" onClick={() => switchMode("register", onMode)}>
          {t("register")}
        </button>
      </p>
    </form>
  );
}

export function TrialButton({
  children,
  size = "lg",
  variant = "default",
  className,
}: {
  children: ReactNode;
  size?: "default" | "lg" | "xl";
  variant?: "default" | "outline" | "cream" | "ghost" | "dark";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" size={size} variant={variant} className={className} onClick={() => setOpen(true)}>
        {children}
      </Button>
      <AuthDialog open={open} onOpenChange={setOpen} initial="register" />
    </>
  );
}

export function AuthDialog({
  open,
  onOpenChange,
  initial,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: Mode;
}) {
  const [mode, setMode] = useState<Mode>(initial);
  useEffect(() => {
    if (open) setMode(initial);
  }, [open, initial]);
  return (
    <AuthDialogFrame open={open} onOpenChange={onOpenChange} mode={mode}>
      <AuthPanel mode={mode} onMode={setMode} />
    </AuthDialogFrame>
  );
}

function AuthDialogFrame({
  open,
  onOpenChange,
  mode,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: Mode;
  children: ReactNode;
}) {
  const { t } = useLandingI18n();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader className="sr-only">
          <DialogTitle>{mode === "login" ? t("login") : t("register")}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
