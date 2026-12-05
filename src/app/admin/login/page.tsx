"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { adminLogin, adminVerifyOTP, adminResendOTP } from "@/actions/admin";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Shield, Lock, Mail, ArrowLeft, RefreshCw } from "lucide-react";

type Stage = "credentials" | "otp";

export default function AdminLoginPage() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [userId, setUserId] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const codeInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (cooldown > 0) {
      const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [cooldown]);

  useEffect(() => {
    if (stage === "otp" && codeInputRef.current) {
      codeInputRef.current.focus();
    }
  }, [stage]);

  async function handleCredentialsSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const formData = new FormData();
      formData.set("email", email);
      formData.set("password", password);

      const result = await adminLogin(formData);

      if (!result.success) {
        setError(result.error || "Login failed");
        setLoading(false);
        return;
      }

      if (result.stage === "otp" && result.userId && result.email) {
        setUserId(result.userId);
        setUserEmail(result.email);
        setStage("otp");
        if (result.cooldown) {
          setCooldown(result.cooldown);
        }
      }
      setLoading(false);
    } catch {
      setError("Server error. Check configuration.");
      setLoading(false);
    }
  }

  async function handleOTPSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const formData = new FormData();
      formData.set("userId", userId);
      formData.set("email", userEmail);
      formData.set("code", code);

      const result = await adminVerifyOTP(formData);

      if (!result.success) {
        setError(result.error || "Verification failed");
        setCode("");
        setLoading(false);
        return;
      }

      router.push("/admin");
    } catch {
      setError("Server error. Try again.");
      setLoading(false);
    }
  }

  async function handleResendCode() {
    if (cooldown > 0) return;

    setError("");
    setLoading(true);

    try {
      const formData = new FormData();
      formData.set("userId", userId);
      formData.set("email", userEmail);

      const result = await adminResendOTP(formData);

      if (!result.success) {
        if (result.cooldown) {
          setCooldown(result.cooldown);
        }
        setError(result.error || "Failed to resend code");
        setLoading(false);
        return;
      }

      setCooldown(60);
      setCode("");
      setLoading(false);
    } catch {
      setError("Server error. Try again.");
      setLoading(false);
    }
  }

  function handleBack() {
    setStage("credentials");
    setCode("");
    setError("");
    setUserId("");
    setUserEmail("");
  }

  function handleCodeChange(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 6);
    setCode(digits);
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-900 to-black flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-gray-800/50 backdrop-blur-sm border border-gray-700 rounded-2xl p-8">
          <div className="flex items-center justify-center gap-3 mb-8">
            <div className="p-3 bg-amber-500/20 rounded-xl">
              <Shield className="w-8 h-8 text-amber-500" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white">Admin Panel</h1>
              <p className="text-gray-400 text-sm">OVK Miner</p>
            </div>
          </div>

          {stage === "credentials" && (
            <form onSubmit={handleCredentialsSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  <Mail className="w-4 h-4 inline mr-2" />
                  Email
                </label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.com"
                  required
                  disabled={loading}
                  className="bg-gray-900/50 border-gray-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  <Lock className="w-4 h-4 inline mr-2" />
                  Password
                </label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  required
                  disabled={loading}
                  className="bg-gray-900/50 border-gray-600"
                />
              </div>

              {error && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
                  {error}
                </div>
              )}

              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-amber-500 hover:bg-amber-600 text-black font-semibold"
              >
                {loading ? "Authenticating..." : "Continue"}
              </Button>
            </form>
          )}

          {stage === "otp" && (
            <div className="space-y-6">
              <button
                onClick={handleBack}
                className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>

              <div className="text-center">
                <p className="text-gray-300">
                  Verification code sent to
                </p>
                <p className="text-amber-500 font-medium">{userEmail}</p>
              </div>

              <form onSubmit={handleOTPSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2 text-center">
                    Enter 6-digit code
                  </label>
                  <Input
                    ref={codeInputRef}
                    type="text"
                    inputMode="numeric"
                    value={code}
                    onChange={(e) => handleCodeChange(e.target.value)}
                    placeholder="000000"
                    required
                    disabled={loading}
                    className="bg-gray-900/50 border-gray-600 text-center text-2xl tracking-[0.5em] font-mono"
                    maxLength={6}
                  />
                </div>

                {error && (
                  <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm text-center">
                    {error}
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={loading || code.length !== 6}
                  className="w-full bg-amber-500 hover:bg-amber-600 text-black font-semibold"
                >
                  {loading ? "Verifying..." : "Verify Code"}
                </Button>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={handleResendCode}
                    disabled={loading || cooldown > 0}
                    className="inline-flex items-center gap-2 text-sm text-gray-400 hover:text-amber-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                    {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        <p className="text-center text-gray-500 text-sm mt-6">
          Authorized personnel only
        </p>
      </div>
    </div>
  );
}
