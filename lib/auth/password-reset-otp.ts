import nodemailer from "nodemailer"

export type OtpRecord = {
  otp: string
  expiresAt: number
  attempts: number
  lastAttemptTime: number
  resetToken?: string
  resetTokenExpiresAt?: number
}

declare global {
  // eslint-disable-next-line no-var
  var __neoCallPasswordResetOtpStore: Map<string, OtpRecord> | undefined
}

export const otpStore = globalThis.__neoCallPasswordResetOtpStore ?? new Map<string, OtpRecord>()

if (!globalThis.__neoCallPasswordResetOtpStore) {
  globalThis.__neoCallPasswordResetOtpStore = otpStore
}

export function createPasswordResetTransporter() {
  const user = process.env.SMTP_USER || process.env.GMAIL_USER || ""
  const pass = (process.env.SMTP_PASSWORD || process.env.GMAIL_PASSWORD || "").replace(/\s+/g, "")

  // Return a transporter that throws only when sendMail is called, not at construction time.
  // This prevents missing SMTP env vars from crashing the Next.js build.
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || "false").toLowerCase() === "true",
    auth: { user, pass },
  })

  if (!user || !pass) {
    // Patch sendMail to give a clear runtime error rather than an SMTP auth failure
    const originalSendMail = transport.sendMail.bind(transport)
    transport.sendMail = (...args: Parameters<typeof originalSendMail>) => {
      return Promise.reject(new Error("SMTP credentials are not configured (SMTP_USER / SMTP_PASSWORD missing)"))
    }
  }

  return transport
}