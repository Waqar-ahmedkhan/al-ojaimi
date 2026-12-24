"use client";
import React, { Suspense, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandMark } from "@/components/ui/BrandMark";

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCount, setErrorCount] = useState(0);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const usernameRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);

  const triggerError = (message: string, focusTarget?: "username" | "password") => {
    setError(message);
    setErrorCount((c) => c + 1);
    if (focusTarget === "username") {
      usernameRef.current?.focus();
    } else if (focusTarget === "password") {
      passwordRef.current?.focus();
    }
  };

  const handlePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
    el.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
  };

  const handlePointerLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty("--spot-x", "50%");
    el.style.setProperty("--spot-y", "0%");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      triggerError(
        "Enter your username and password to continue.",
        !trimmedUser ? "username" : "password"
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: trimmedUser, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        triggerError(data.error || "Invalid username or password.");
        return;
      }
      const safeNext =
        nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";
      router.push(safeNext);
      router.refresh();
    } catch {
      triggerError("Network error while signing in.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#07080c] text-[#f3f4f6]">
      {/* Full-bleed substation canvas with subtle Ken Burns drift */}
      <img
        src="/images/substation-hero.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55 animate-slow-drift select-none"
      />

      {/* Deep multi-stop architectural gradient veil */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(125deg,rgba(7,8,12,0.88)_0%,rgba(7,8,12,0.58)_48%,rgba(7,8,12,0.84)_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07080c]/95 via-transparent to-[#07080c]/45"
      />

      {/* Ambient radial light pools behind the glass */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-[8%] h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.11)_0%,transparent_68%)] blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 left-[14%] h-[480px] w-[480px] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.06)_0%,transparent_70%)] blur-2xl"
      />

      {/* Foreground two-zone architectural grid */}
      <div className="relative z-10 mx-auto grid min-h-screen max-w-[1400px] grid-cols-1 lg:grid-cols-12">
        {/* Left: Editorial showcase */}
        <section className="hidden flex-col justify-between p-12 lg:col-span-7 lg:flex xl:p-16">
          <div>
            <div className="inline-flex items-center gap-2.5 rounded-full border border-white/[0.14] bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-[#e5e7eb] backdrop-blur-2xl backdrop-saturate-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
              <BrandMark size="xs" />
              <span>Mohammed Al-Ojaimi Group · DMM-Branch</span>
            </div>
          </div>

          <div className="max-w-xl space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.14] bg-white/[0.06] px-3 py-1 font-mono text-[11px] tracking-tight text-[#e5e7eb] backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#34d399]" />
              <span>CN 4400022064 · SEC Eastern Province</span>
            </div>

            <h2 className="text-3xl font-semibold leading-[1.15] tracking-tight text-[#f3f4f6] xl:text-[38px]">
              Addition of 13.8kV Circuit Breakers at Existing Substations in Dammam
            </h2>

            <p className="text-sm leading-relaxed text-[#b4bac8]">
              Primavera P6 schedule health, critical-path lookaheads, FAT delivery, and Finance ERP cost control in one calm workspace.
            </p>

            {/* Single unified frosted glass telemetry bar */}
            <div className="pt-1">
              <div className="inline-grid grid-cols-3 divide-x divide-white/[0.12] rounded-2xl border border-white/[0.14] bg-white/[0.055] backdrop-blur-2xl backdrop-saturate-150 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.18)]">
                <div className="px-5 py-3.5">
                  <div className="font-mono text-lg font-semibold text-[#fbbf24] tabular-nums">
                    SAR 55.6M
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#b4bac8]">Internal Budget</div>
                </div>
                <div className="px-5 py-3.5">
                  <div className="font-mono text-lg font-semibold text-[#34d399] tabular-nums">
                    3,317
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#b4bac8]">P6 Activities</div>
                </div>
                <div className="px-5 py-3.5">
                  <div className="font-mono text-lg font-semibold text-[#f3f4f6] tabular-nums">
                    4 Stages
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#b4bac8]">EPC Pipeline</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Floating smoked-glass sign-in monolith */}
        <section className="flex items-center justify-center p-6 sm:p-10 lg:col-span-5">
          <div
            key={errorCount > 0 ? `shake-${errorCount}` : "idle"}
            ref={cardRef}
            onMouseMove={handlePointerMove}
            onMouseLeave={handlePointerLeave}
            style={
              {
                "--spot-x": "50%",
                "--spot-y": "0%",
              } as React.CSSProperties
            }
            className={`group relative w-full max-w-[420px] overflow-hidden rounded-[28px] border border-white/[0.16] bg-[#10131c]/62 p-7 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_32px_96px_-16px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,255,255,0.24)] sm:p-9 ${
              errorCount > 0 ? "animate-gentle-shake" : "animate-fade-in"
            }`}
          >
            {/* Pointer-tracking specular glass sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
              style={{
                background:
                  "radial-gradient(340px circle at var(--spot-x) var(--spot-y), rgba(255,255,255,0.085), transparent 62%)",
              }}
            />
            {/* Top specular rim highlight */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
            />

            <div className="relative z-10 space-y-6">
              {/* Header */}
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-3">
                  <BrandMark
                    size="sm"
                    className="rounded-xl shadow-[0_8px_24px_-6px_rgba(251,191,36,0.32)]"
                  />
                  <span className="rounded-full border border-white/[0.12] bg-white/[0.06] px-2.5 py-0.5 font-mono text-[10px] text-[#c7cdd9] lg:hidden">
                    CN 4400022064
                  </span>
                </div>
                <div className="space-y-1">
                  <h1 className="text-[21px] font-semibold tracking-tight text-[#f3f4f6]">
                    Al-Ojaimi DMM-Branch P6 Control
                  </h1>
                  <p className="text-xs leading-relaxed text-[#a1a8b8]">
                    Sign in to access schedule health, delivery, and cost control.
                  </p>
                </div>
              </div>

              {/* Custom-validated glass form (no native Chrome tooltip) */}
              <form noValidate onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-2xl border border-[#fb7185]/35 bg-[#fb7185]/12 px-3.5 py-2.5 text-xs font-medium text-[#fecdd3] backdrop-blur-md animate-pop-in"
                  >
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#fb7185]" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label
                    htmlFor="login-username"
                    className="pl-1 text-xs font-medium text-[#d1d5db]"
                  >
                    Username
                  </Label>
                  <Input
                    ref={usernameRef}
                    id="login-username"
                    name="username"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Enter username"
                    className="h-11 rounded-2xl border-white/[0.12] bg-black/30 px-4 text-sm text-[#f3f4f6] placeholder:text-[#8e95a5] transition-all duration-150 hover:border-white/[0.2] focus-visible:border-white/[0.32] focus-visible:bg-black/40 focus-visible:ring-white/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="login-password"
                    className="pl-1 text-xs font-medium text-[#d1d5db]"
                  >
                    Password
                  </Label>
                  <div className="relative">
                    <Input
                      ref={passwordRef}
                      id="login-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Enter password"
                      className="h-11 rounded-2xl border-white/[0.12] bg-black/30 pl-4 pr-16 text-sm text-[#f3f4f6] placeholder:text-[#8e95a5] transition-all duration-150 hover:border-white/[0.2] focus-visible:border-white/[0.32] focus-visible:bg-black/40 focus-visible:ring-white/20"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium text-[#a1a8b8] transition-colors hover:bg-white/[0.08] hover:text-[#f3f4f6]"
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>

                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="relative flex h-11 w-full cursor-pointer items-center justify-center overflow-hidden rounded-full bg-[#f3f4f6] text-sm font-semibold text-[#0b0c10] shadow-[0_12px_32px_-8px_rgba(243,244,246,0.32),inset_0_1px_0_rgba(255,255,255,0.9)] transition-all duration-150 hover:bg-white active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-65"
                  >
                    {submitting ? "Signing in..." : "Sign In"}
                  </button>
                </div>
              </form>

              {/* Single-line minimal footer */}
              <div className="flex items-center justify-center gap-2 border-t border-white/[0.09] pt-4 text-[11px] text-[#9ca3af]">
                <span className="h-[5px] w-[5px] shrink-0 rounded-full bg-[#34d399] animate-status-pulse" />
                <span>Encrypted session · Recorded in project audit trail</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#07080c]" />}>
      <LoginFormInner />
    </Suspense>
  );
}
