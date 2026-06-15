import { NextRequest, NextResponse } from "next/server"
import dbConnect from "@/lib/mongodb"
import Auth from "@/lib/models/Auth"
import { createPasswordResetTransporter, otpStore } from "@/lib/auth/password-reset-otp"

export async function POST(request: NextRequest) {
  // Transporter created lazily at request-time so missing SMTP env vars don't crash the build
  const transporter = createPasswordResetTransporter()
  try {
    await dbConnect()

    const { email, action } = await request.json()

    if (!email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 })
    }

    const normalizedEmail = email.toLowerCase().trim()

    if (action === "check-email") {
      // Check if email exists in the system
      const auth = await Auth.findOne({ email: normalizedEmail })

      if (!auth) {
        return NextResponse.json(
          { error: "Email not found in our system" },
          { status: 404 }
        )
      }

      return NextResponse.json({
        success: true,
        message: "Email verified. You can proceed to reset your password.",
      })
    }

    if (action === "send-otp") {
      // Check if email exists
      const auth = await Auth.findOne({ email: normalizedEmail })

      if (!auth) {
        return NextResponse.json(
          { error: "Email not found in our system" },
          { status: 404 }
        )
      }

      // Rate limiting: Check if user recently requested OTP
      const storedData = otpStore.get(normalizedEmail)
      const now = Date.now()

      if (storedData) {
        // Rate limit: Max 5 attempts per hour
        if (storedData.attempts >= 5) {
          const timeSinceFirstAttempt = now - (storedData.lastAttemptTime - 3600000)
          if (timeSinceFirstAttempt < 3600000) {
            return NextResponse.json(
              { error: "Too many OTP requests. Please try again after 1 hour." },
              { status: 429 }
            )
          } else {
            // Reset after 1 hour
            otpStore.delete(normalizedEmail)
          }
        }

        // Resend limit: Wait 60 seconds between requests
        if (now - storedData.lastAttemptTime < 60000) {
          const remainingSeconds = Math.ceil((60000 - (now - storedData.lastAttemptTime)) / 1000)
          return NextResponse.json(
            {
              error: `Please wait ${remainingSeconds}s before requesting a new OTP`,
              remainingTime: remainingSeconds,
            },
            { status: 429 }
          )
        }
      }

      // Generate OTP (6 digits)
      const otp = Math.floor(100000 + Math.random() * 900000).toString()
      const expiresAt = now + 15 * 60 * 1000 // 15 minutes
      
      // Update OTP store using the exact requested user email
      otpStore.set(normalizedEmail, {
        otp,
        expiresAt,
        attempts: (storedData?.attempts || 0) + 1,
        lastAttemptTime: now,
      })

      const senderEmail = process.env.SENDER_EMAIL || process.env.SMTP_USER || "noreply@neocall.com";

      // Send OTP via email securely to the exact normalizedEmail
      try {
        console.log(`[Auth] Dispatching OTP Reset Email to: ${normalizedEmail}`);
        
        await transporter.sendMail({
          from: `"NeoCall Support" <${senderEmail}>`,
          to: normalizedEmail,
          replyTo: senderEmail,
          subject: "Password Reset OTP - NeoCall",
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h2 style="color: #333;">Password Reset Request</h2>
              <p>Hi there,</p>
              <p>We received a request to reset your NeoCall account password.</p>
              <p style="font-size: 16px; margin: 20px 0;">Your OTP code is:</p>
              <div style="background-color: #f0f0f0; padding: 20px; text-align: center; border-radius: 8px; margin: 20px 0;">
                <span style="font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #000;">${otp}</span>
              </div>
              <p style="color: #666; font-size: 14px;">This code will expire in 15 minutes.</p>
              <p style="color: #666; font-size: 14px;">If you did not request this, please ignore this email.</p>
              <hr style="border: none; border-top: 1px solid #ddd; margin: 20px 0;">
              <p style="color: #999; font-size: 12px;">© NeoCall. All rights reserved.</p>
            </div>
          `,
        })

        return NextResponse.json({
          success: true,
          message: "OTP sent to your email",
          expiresIn: 15 * 60, // 15 minutes
        })
      } catch (emailError) {
        console.error("Email sending error:", emailError)
        return NextResponse.json(
          { error: "Failed to send OTP. Please try again later." },
          { status: 500 }
        )
      }
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 })
  } catch (error) {
    console.error("Forgot password error:", error)
    return NextResponse.json(
      { error: "An error occurred. Please try again later." },
      { status: 500 }
    )
  }
}
