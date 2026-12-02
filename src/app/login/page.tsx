"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  KeyRound,
} from "lucide-react";
import { signIn } from "next-auth/react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { LoginShaderStage } from "@/components/login/LoginShaderStage";
import { BASE_PATH } from "@/lib/config";

export default function LoginPage() {
  const [emailOrId, setEmailOrId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isForgotOpen, setIsForgotOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailOrId.trim()) {
      setError("Please enter your corporate email or Employee ID.");
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await signIn("credentials", {
        redirect: false,
        email: emailOrId.trim(),
        password,
      });

      if (!res?.ok || res?.error) {
        setError(
          res?.error === "CredentialsSignin"
            ? "Invalid email/Employee ID or password."
            : res?.error || "Invalid credentials"
        );
      } else {
        window.location.href = BASE_PATH;
      }
    } catch {
      setError("Unable to reach authentication service. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100 grid grid-cols-1 lg:grid-cols-12">
      {/* Left 55% (7 cols): Interactive WebGL Obsidian & Chrome E Shader Stage */}
      <section className="lg:col-span-7 relative">
        <LoginShaderStage />
      </section>

      {/* Right 45% (5 cols): Precision Neutral Sign-In Workspace */}
      <section className="lg:col-span-5 flex flex-col justify-between p-5 sm:p-8 lg:p-10 bg-[#FAFAFA] dark:bg-[#09090B]">
        {/* Top Bar */}
        <div className="flex items-center justify-between max-w-sm mx-auto w-full">
          <div className="flex items-center gap-2.5">
            <BrandLogo size="sm" alt="ESS Logo" />
            <span className="text-[15px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              ESS <span className="text-zinc-400 dark:text-zinc-500 font-normal">OS</span>
            </span>
          </div>

          <ThemeToggle />
        </div>

        {/* Main Sign-In Card */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-sm mx-auto w-full my-auto py-8"
        >
          <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 sm:p-7 space-y-5">
            <div className="space-y-1">
              <h1 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50 tracking-tight">
                Sign in to ESS OS
              </h1>
              <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
                Enter your corporate email or employee ID to continue.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-500/20 text-xs font-medium"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="login-email"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Email or Employee ID
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input
                    id="login-email"
                    type="text"
                    required
                    autoComplete="username"
                    name="email"
                    value={emailOrId}
                    onChange={(e) => setEmailOrId(e.target.value)}
                    placeholder="name@esscompany.com or EMP-001"
                    className="w-full h-10 pl-9 pr-3 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-[13px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="login-password"
                    className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsForgotOpen(true)}
                    className="text-xs text-blue-600 dark:text-blue-400 font-medium hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    name="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full h-10 pl-9 pr-10 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-[13px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-10 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-zinc-50 dark:text-zinc-900 font-semibold text-[13px] flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                {loading ? (
                  <span>Signing in...</span>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </motion.div>

        {/* Minimal Footer */}
        <div className="text-center text-xs text-zinc-400 dark:text-zinc-500 space-y-1 max-w-sm mx-auto w-full">
          <div>ESS Company © {new Date().getFullYear()} · Business Operations OS</div>
          <div className="flex items-center justify-center gap-3 text-[11px]">
            <Link
              href="/privacy"
              className="hover:text-zinc-700 dark:hover:text-zinc-200 hover:underline"
            >
              Privacy Policy
            </Link>
            <span>·</span>
            <Link
              href="/terms"
              className="hover:text-zinc-700 dark:hover:text-zinc-200 hover:underline"
            >
              Terms &amp; Conditions
            </Link>
          </div>
        </div>
      </section>

      {/* Password Reset Assistance Sheet */}
      <BottomSheet
        isOpen={isForgotOpen}
        onClose={() => setIsForgotOpen(false)}
        title="Password Reset Assistance"
        subtitle="Workspace credentials are managed centrally by ESS HR / Administration."
      >
        <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-zinc-700 dark:text-zinc-300 shrink-0 mt-0.5" />
            <div className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                Administrator-Verified Reset Required
              </p>
              <p>
                To protect internal client, KYC, and financial records, self-service email resets
                are disabled on this workspace.
              </p>
              <p>
                Contact your ESS Company Owner or HR Administrator to issue a temporary credential
                reset. Once signed in, rotate your password from{" "}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  Settings &rarr; Account Security
                </strong>
                .
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsForgotOpen(false)}
            className="w-full h-9 px-4 rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:opacity-90 text-white dark:text-zinc-900 font-medium text-xs flex items-center justify-center gap-1.5 transition-opacity"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Back to Sign In</span>
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
