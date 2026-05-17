"use client"

import type React from "react"

import Link from "next/link"
import { Suspense, useState, useEffect } from "react"
import { useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AlertCircle, CheckCircle2 } from "lucide-react"
import { useRouter } from "next/navigation"
import Script from "next/script"
import { AuthAlert, AuthShell } from "@/app/auth/components/auth-shell"

declare global {
  interface Window {
    google?: any
  }
}

function LoginPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [googleReady, setGoogleReady] = useState(false)
  const [error, setError] = useState("")
  const [successMessage, setSuccessMessage] = useState(searchParams.get("message") || "")
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID

  useEffect(() => {
    if (!googleClientId) {
      return
    }

    if (typeof window !== "undefined" && window.google) {
      setGoogleReady(true)
      return
    }

    const intervalId = window.setInterval(() => {
      if (window.google) {
        setGoogleReady(true)
        window.clearInterval(intervalId)
      }
    }, 250)

    const timeoutId = window.setTimeout(() => {
      window.clearInterval(intervalId)
    }, 10000)

    return () => {
      window.clearInterval(intervalId)
      window.clearTimeout(timeoutId)
    }
  }, [googleClientId])

  useEffect(() => {
    // Clear success message after 5 seconds
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(""), 5000)
      return () => clearTimeout(timer)
    }
  }, [successMessage])

  useEffect(() => {
    if (!googleReady || !window.google) return

    const clientId = googleClientId
    if (!clientId) {
      return
    }

    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: async (credentialResponse: { credential?: string }) => {
        const credential = credentialResponse?.credential
        if (!credential) {
          setError("Google sign-in failed")
          return
        }

        setLoading(true)
        setError("")

        try {
          const response = await fetch("/api/auth/google", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ credential, remember: false }),
          })

          const data = await response.json()
          if (!response.ok) {
            setError(data.error || "Google sign-in failed")
            setLoading(false)
            return
          }

          localStorage.removeItem("authToken")

          if (data.user.role === "admin") {
            router.push("/admin/dashboard")
          } else {
            router.push("/customer/dashboard")
          }
        } catch {
          setError("Google sign-in failed")
          setLoading(false)
        }
      },
    })

    const target = document.getElementById("google-signin-login")
    if (target) {
      const rafId = window.requestAnimationFrame(() => {
        target.innerHTML = ""
        const width = Math.max(240, Math.floor(target.getBoundingClientRect().width || 0))
        window.google.accounts.id.renderButton(target, {
          theme: "outline",
          size: "large",
          width,
          shape: "rectangular",
          logo_alignment: "left",
          text: "continue_with",
        })
      })

      return () => window.cancelAnimationFrame(rafId)
    }
  }, [googleReady, googleClientId, router])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setLoading(true)

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password, remember: false }),
      })

      const data = await response.json()

      if (!response.ok) {
        setError(data.error || "Login failed. Please check your credentials.")
        setLoading(false)
        return
      }

      // Session is maintained via secure HttpOnly cookie issued by the server.
      localStorage.removeItem("authToken")

      // Redirect based on role
      if (data.user.role === "admin") {
        router.push("/admin/dashboard")
      } else {
        router.push("/customer/dashboard")
      }
    } catch (err) {
      setError("An error occurred. Please try again.")
      setLoading(false)
    }
  }

  return (
    <>
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onLoad={() => setGoogleReady(true)}
      />
      <AuthShell
        badge="Welcome Back"
        title="Sign in to NeoCall"
        subtitle="Access your workspace with a cleaner interface designed for focus and speed."
        sideKicker="NeoCall Platform"
        sideTitle="One secure sign in for your calling command center."
        sideDescription="Move from conversations to outcomes with cleaner workflows, sharper analytics, and reliable automation."
        cardFooter={
          <>
            Don't have an account?{" "}
            <Link href="/auth/signup" className="font-semibold text-black underline-offset-4 hover:text-black/80 hover:underline">
              Sign up
            </Link>
          </>
        }
      >
        {successMessage ? (
          <AuthAlert type="success" text={successMessage} icon={<CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />} />
        ) : null}
        {error ? <AuthAlert type="error" text={error} icon={<AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />} /> : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email" className="text-sm font-semibold text-zinc-700">
              Email
            </Label>
            <Input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="h-11 rounded-xl !border-zinc-200 !bg-white !text-zinc-900 placeholder:!text-zinc-400 focus-visible:!border-zinc-300 focus-visible:!ring-zinc-200"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password" className="text-sm font-semibold text-zinc-700">
              Password
            </Label>
            <Input
              id="password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="h-11 rounded-xl !border-zinc-200 !bg-white !text-zinc-900 placeholder:!text-zinc-400 focus-visible:!border-zinc-300 focus-visible:!ring-zinc-200"
            />
          </div>

          <div className="flex justify-end text-sm">
            <Link href="/auth/forgot-password" className="font-medium text-zinc-900 hover:text-zinc-700">
              Forgot password?
            </Link>
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="h-11 w-full rounded-xl bg-zinc-950 text-white transition hover:bg-zinc-900"
          >
            {loading ? "Signing in..." : "Sign In"}
          </Button>

          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-zinc-200" />
            </div>
            <div className="relative flex justify-center">
              <span className="rounded-md bg-white px-3 text-xs uppercase tracking-wider text-zinc-500">or</span>
            </div>
          </div>

          <div
            id="google-signin-login"
            className="flex h-11 w-full items-center justify-center overflow-hidden rounded-xl border border-zinc-200 bg-white text-zinc-900 [&>div]:bg-white [&>div]:text-zinc-900"
          />
        </form>
      </AuthShell>
    </>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <LoginPageContent />
    </Suspense>
  )
}
