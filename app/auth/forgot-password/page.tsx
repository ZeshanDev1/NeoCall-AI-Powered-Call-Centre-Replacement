"use client"

import React, { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CheckCircle2, AlertCircle, ArrowLeft, Eye, EyeOff, Lock, Mail, Code } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AuthShell } from "@/app/auth/components/auth-shell"

export default function ForgotPasswordPage() {
  const router = useRouter()
  const [step, setStep] = useState<"email" | "otp" | "password" | "success">("email")
  const [email, setEmail] = useState("")
  const [otp, setOtp] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  
  const [timeRemaining, setTimeRemaining] = useState(0)
  const [resendCountdown, setResendCountdown] = useState(0)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [resetToken, setResetToken] = useState("")

  // Timer effect for OTP expiry
  useEffect(() => {
    let interval: NodeJS.Timeout
    if (timeRemaining > 0) {
      interval = setInterval(() => {
        setTimeRemaining((prev) => prev - 1)
      }, 1000)
    }
    return () => clearInterval(interval)
  }, [timeRemaining])

  // Timer effect for resend countdown
  useEffect(() => {
    let interval: NodeJS.Timeout
    if (resendCountdown > 0) {
      interval = setInterval(() => {
        setResendCountdown((prev) => prev - 1)
      }, 1000)
    }
    return () => clearInterval(interval)
  }, [resendCountdown])

  const handleCheckEmail = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")
    setSuccess("")

    if (!email) {
      setError("Please enter your email")
      setLoading(false)
      return
    }

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.toLowerCase(), action: "check-email" }),
      })

      const data = await res.json()
      if (!res.ok) {
        setError(data.error || "Email not found in our system")
        setLoading(false)
        return
      }

      setSuccess("Email verified. Sending OTP...")
      setLoading(false)
      
      // Auto-send OTP after email verification
      setTimeout(() => handleSendOtp(), 500)
    } catch (err: any) {
      setError(err.message || "An error occurred")
      setLoading(false)
    }
  }

  const handleSendOtp = async () => {
    setLoading(true)
    setError("")

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.toLowerCase(), action: "send-otp" }),
      })

      const data = await res.json()
      if (!res.ok) {
        if (res.status === 429) {
          setError(data.error || "Too many requests. Please wait.")
          setResendCountdown(data.remainingTime || 60)
        } else {
          setError(data.error || "Failed to send OTP")
        }
        setLoading(false)
        return
      }

      setSuccess("OTP sent to your email")
      setStep("otp")
      setOtp("")
      setTimeRemaining(data.expiresIn || 900) // 15 minutes
      setResendCountdown(60) // 60 seconds before resend is available
      setLoading(false)
    } catch (err: any) {
      setError(err.message || "An error occurred")
      setLoading(false)
    }
  }

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    if (!otp || otp.length !== 6) {
      setError("Please enter a valid 6-digit OTP")
      setLoading(false)
      return
    }

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.toLowerCase(), otp, action: "verify-otp" }),
      })

      const data = await res.json()
      if (!res.ok) {
        setError(data.error || "Invalid or expired OTP")
        setLoading(false)
        return
      }

      setResetToken(data.resetToken)
      setSuccess("OTP verified. Please set your new password.")
      setStep("password")
      setLoading(false)
    } catch (err: any) {
      setError(err.message || "An error occurred")
      setLoading(false)
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    // Validation
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters")
      setLoading(false)
      return
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match")
      setLoading(false)
      return
    }

    // Password strength check
    const hasUpperCase = /[A-Z]/.test(newPassword)
    const hasLowerCase = /[a-z]/.test(newPassword)
    const hasNumbers = /\d/.test(newPassword)

    if (!hasUpperCase || !hasLowerCase || !hasNumbers) {
      setError("Password must contain uppercase, lowercase, and numbers")
      setLoading(false)
      return
    }

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.toLowerCase(),
          newPassword,
          action: "reset-password",
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        setError(data.error || "Failed to reset password")
        setLoading(false)
        return
      }

      setSuccess(data.message || "Password reset successfully!")
      setStep("success")
      setLoading(false)
      
      // Redirect after 2 seconds
      setTimeout(() => {
        router.push("/auth/login?message=Password reset successful. Please sign in with your new password.")
      }, 2000)
    } catch (err: any) {
      setError(err.message || "An error occurred")
      setLoading(false)
    }
  }

  const handleBack = () => {
    if (step === "otp") {
      setStep("email")
      setOtp("")
      setError("")
      setSuccess("")
      setTimeRemaining(0)
    } else if (step === "password") {
      setStep("otp")
      setNewPassword("")
      setConfirmPassword("")
      setError("")
    }
  }

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  }

  const handleResendOtp = async () => {
    setLoading(true)
    setError("")
    try {
      await handleSendOtp()
    } catch (err: any) {
      setError(err.message || "An error occurred")
      setLoading(false)
    }
  }

  return (
    <AuthShell
      badge="Reset Password"
      title="Recover your account"
      subtitle={
        step === "email"
          ? "Enter your email to verify your account and reset your password"
          : step === "otp"
          ? "Enter the OTP sent to your email"
          : step === "password"
          ? "Create a strong new password"
          : "Password reset successful"
      }
      sideKicker="NeoCall Platform"
      sideTitle="Secure password reset"
      sideDescription="We take your account security seriously. Your password will be securely updated."
      cardFooter={
        <>
          Back to{" "}
          <Link href="/auth/login" className="font-semibold text-black underline-offset-4 hover:text-black/80 hover:underline">
            login
          </Link>
        </>
      }
    >
      {error && (
        <div className="mb-4 p-4 rounded-lg bg-red-50 border border-red-200 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
          <span className="text-red-700 text-sm font-medium">{error}</span>
        </div>
      )}

      {success && (
        <div className="mb-4 p-4 rounded-lg bg-green-50 border border-green-200 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-green-600 mt-0.5 shrink-0" />
          <span className="text-green-700 text-sm font-medium">{success}</span>
        </div>
      )}

      {step === "email" && (
        <form onSubmit={handleCheckEmail} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email" className="text-sm font-semibold text-zinc-700 flex items-center gap-2">
              <Mail className="h-4 w-4" /> Email Address
            </Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              required
              disabled={loading}
              className="h-11 rounded-xl border-zinc-200! bg-white! text-zinc-900! placeholder:text-zinc-400! focus-visible:border-zinc-300! focus-visible:ring-zinc-200!"
            />
            <p className="text-xs text-zinc-500 mt-1">We'll send a verification code to this email</p>
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="h-11 w-full rounded-xl bg-zinc-950 text-white transition hover:bg-zinc-900 font-semibold"
          >
            {loading ? "Verifying email..." : "Continue"}
          </Button>
        </form>
      )}

      {step === "otp" && (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="otp" className="text-sm font-semibold text-zinc-700 flex items-center gap-2">
              <Code className="h-4 w-4" /> OTP Code
            </Label>
            <Input
              id="otp"
              type="text"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              maxLength={6}
              required
              disabled={loading}
              className="h-11 rounded-xl text-center text-2xl tracking-widest font-mono border-zinc-200! bg-white! text-zinc-900! placeholder:text-zinc-400! focus-visible:border-zinc-300! focus-visible:ring-zinc-200!"
            />
            <p className="text-xs text-zinc-500">Check your email for the 6-digit code</p>
          </div>

          <div className="flex items-center justify-between p-3 rounded-lg bg-zinc-100">
            <div>
              {timeRemaining > 0 ? (
                <div>
                  <p className="text-xs text-zinc-600 font-medium">Code expires in</p>
                  <p className="text-lg font-mono font-bold text-zinc-900">{formatTime(timeRemaining)}</p>
                </div>
              ) : (
                <p className="text-sm font-medium text-red-600">Code expired</p>
              )}
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={handleResendOtp}
              disabled={loading || resendCountdown > 0}
              className="rounded-lg"
            >
              {resendCountdown > 0 ? `Resend in ${resendCountdown}s` : "Resend OTP"}
            </Button>
          </div>

          <Button
            type="submit"
            disabled={loading || timeRemaining <= 0 || otp.length !== 6}
            className="h-11 w-full rounded-xl bg-zinc-950 text-white transition hover:bg-zinc-900 font-semibold"
          >
            {loading ? "Verifying..." : "Verify OTP"}
          </Button>

          <Button
            type="button"
            variant="outline"
            className="h-11 w-full rounded-xl"
            onClick={handleBack}
            disabled={loading}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
        </form>
      )}

      {step === "password" && (
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="newPassword" className="text-sm font-semibold text-zinc-700 flex items-center gap-2">
              <Lock className="h-4 w-4" /> New Password
            </Label>
            <div className="relative">
              <Input
                id="newPassword"
                type={showPassword ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                required
                disabled={loading}
                className="h-11 rounded-xl pr-10 border-zinc-200! bg-white! text-zinc-900! placeholder:text-zinc-400! focus-visible:border-zinc-300! focus-visible:ring-zinc-200!"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-700"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-xs text-zinc-500">
              Must contain 8+ characters, uppercase, lowercase, and numbers
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirmPassword" className="text-sm font-semibold text-zinc-700">
              Confirm Password
            </Label>
            <div className="relative">
              <Input
                id="confirmPassword"
                type={showConfirmPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                required
                disabled={loading}
                className="h-11 rounded-xl pr-10 border-zinc-200! bg-white! text-zinc-900! placeholder:text-zinc-400! focus-visible:border-zinc-300! focus-visible:ring-zinc-200!"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-700"
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            disabled={loading || newPassword.length < 8 || newPassword !== confirmPassword}
            className="h-11 w-full rounded-xl bg-zinc-950 text-white transition hover:bg-zinc-900 font-semibold"
          >
            {loading ? "Resetting..." : "Reset Password"}
          </Button>

          <Button
            type="button"
            variant="outline"
            className="h-11 w-full rounded-xl"
            onClick={handleBack}
            disabled={loading}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
        </form>
      )}

      {step === "success" && (
        <div className="text-center space-y-4">
          <div className="inline-flex items-center justify-center h-16 w-16 rounded-full bg-green-100">
            <CheckCircle2 className="h-8 w-8 text-green-600" />
          </div>
          <div>
            <p className="text-lg font-semibold text-zinc-900">Password reset successful!</p>
            <p className="text-sm text-zinc-600 mt-1">Redirecting to login page...</p>
          </div>
        </div>
      )}
    </AuthShell>
  )
}
