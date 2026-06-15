"use client"

import type React from "react"

import Link from "next/link"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, CheckCircle2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AuthAlert, AuthShell } from "@/app/auth/components/auth-shell"
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button"
import { useCallback } from "react"

export default function SignupPage() {
  const router = useRouter()

  const [name, setName] = useState("")
  const [company, setCompany] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const handleGoogleCredential = useCallback(
    async (credential: string) => {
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
    [router]
  )

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setSuccess("")
    setLoading(true)

    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, company, email, password }),
      })

      const data = await response.json()
      if (!response.ok) {
        setError(data.error || "Signup failed. Please try again.")
        setLoading(false)
        return
      }

      setSuccess("Account created successfully. Redirecting to login...")
      window.setTimeout(() => {
        router.push("/auth/login?message=Account created successfully. Please sign in.")
      }, 1200)
    } catch {
      setError("An error occurred. Please try again.")
      setLoading(false)
    }
  }

  return (
    <AuthShell
        badge="Start Free"
      title="Create your NeoCall account"
      subtitle="Set up your workspace in minutes with a clear, distraction-free signup flow."
      sideKicker="NeoCall Platform"
      sideTitle="Start simple. Scale confidently."
      sideDescription="Bring your team, campaigns, and customer conversations into one focused AI calling platform."
      cardFooter={
        <>
          Already have an account?{" "}
          <Link href="/auth/login" className="font-semibold text-black underline-offset-4 hover:text-black/80 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {success ? <AuthAlert type="success" text={success} icon={<CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />} /> : null}
      {error ? <AuthAlert type="error" text={error} icon={<AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />} /> : null}

        <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="name" className="text-sm font-semibold text-zinc-700">
            Full Name
          </Label>
          <Input
            id="name"
            type="text"
            placeholder="John Doe"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 rounded-xl !border-zinc-200 !bg-white !text-zinc-900 placeholder:!text-zinc-400 focus-visible:!border-zinc-300 focus-visible:!ring-zinc-200"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="company" className="text-sm font-semibold text-zinc-700">
            Company
          </Label>
          <Input
            id="company"
            type="text"
            placeholder="Your company"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            required
            className="h-11 rounded-xl !border-zinc-200 !bg-white !text-zinc-900 placeholder:!text-zinc-400 focus-visible:!border-zinc-300 focus-visible:!ring-zinc-200"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="email" className="text-sm font-semibold text-zinc-700">
            Email
          </Label>
          <Input
            id="email"
            type="email"
            placeholder="you@company.com"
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
            placeholder="Create a strong password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="h-11 rounded-xl !border-zinc-200 !bg-white !text-zinc-900 placeholder:!text-zinc-400 focus-visible:!border-zinc-300 focus-visible:!ring-zinc-200"
          />
        </div>

        <Button
          type="submit"
          disabled={loading}
          className="h-11 w-full rounded-xl bg-zinc-950 text-white transition hover:bg-zinc-900"
        >
          {loading ? "Creating account..." : "Create Account"}
        </Button>

        <GoogleSignInButton
          containerId="google-signin-signup"
          onCredential={handleGoogleCredential}
          className="flex min-h-[44px] w-full justify-center pt-2"
        />
      </form>
    </AuthShell>
  )
}