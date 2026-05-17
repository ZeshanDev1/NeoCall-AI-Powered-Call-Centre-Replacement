import { NextRequest, NextResponse } from "next/server"
import dbConnect from "@/lib/mongodb"
import User from "@/lib/models/User"
import Auth from "@/lib/models/Auth"
import bcrypt from "bcryptjs"
import { otpStore } from "@/lib/auth/password-reset-otp"

export async function POST(request: NextRequest) {
  try {
    await dbConnect()

    const { email, action, otp, newPassword } = await request.json()

    if (!email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 })
    }

    const normalizedEmail = email.toLowerCase()
    const storedData = otpStore.get(normalizedEmail)

    if (action === "verify-otp") {
      if (!otp) {
        return NextResponse.json({ error: "OTP is required" }, { status: 400 })
      }

      if (!storedData) {
        return NextResponse.json(
          { error: "No OTP request found. Please request a new OTP." },
          { status: 400 }
        )
      }

      const now = Date.now()

      // Check if OTP has expired
      if (now > storedData.expiresAt) {
        otpStore.delete(normalizedEmail)
        return NextResponse.json(
          { error: "OTP has expired. Please request a new one." },
          { status: 400 }
        )
      }

      // Verify OTP
      if (otp !== storedData.otp) {
        return NextResponse.json(
          { error: "Invalid OTP. Please try again." },
          { status: 400 }
        )
      }

      // Generate a reset token valid for 10 minutes
      const resetToken = Math.random().toString(36).substring(2, 15)
      const resetTokenExpiry = now + 10 * 60 * 1000

      storedData.resetToken = resetToken
      storedData.resetTokenExpiresAt = resetTokenExpiry

      return NextResponse.json({
        success: true,
        message: "OTP verified successfully",
        resetToken,
        expiresIn: 10 * 60, // 10 minutes
      })
    }

    if (action === "reset-password") {
      if (!newPassword) {
        return NextResponse.json(
          { error: "New password is required" },
          { status: 400 }
        )
      }

      if (!storedData || !storedData.resetToken) {
        return NextResponse.json(
          { error: "Invalid reset session. Please start over." },
          { status: 400 }
        )
      }

      if (storedData.resetTokenExpiresAt && Date.now() > storedData.resetTokenExpiresAt) {
        otpStore.delete(normalizedEmail)
        return NextResponse.json(
          { error: "Reset session expired. Please request a new OTP." },
          { status: 400 }
        )
      }

      // Password validation
      if (newPassword.length < 8) {
        return NextResponse.json(
          { error: "Password must be at least 8 characters long" },
          { status: 400 }
        )
      }

      // Check password strength
      const hasUpperCase = /[A-Z]/.test(newPassword)
      const hasLowerCase = /[a-z]/.test(newPassword)
      const hasNumbers = /\d/.test(newPassword)
      const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(newPassword)

      if (!hasUpperCase || !hasLowerCase || !hasNumbers) {
        return NextResponse.json(
          {
            error:
              "Password must contain uppercase, lowercase, and numbers",
          },
          { status: 400 }
        )
      }

      try {
        const auth = await Auth.findOne({ email: normalizedEmail })

        if (!auth) {
          return NextResponse.json(
            { error: "Account not found" },
            { status: 404 }
          )
        }

        auth.password = newPassword
        await auth.save()

        const user = await User.findOne({ email: normalizedEmail })
        if (user && typeof user.password !== "undefined") {
          user.password = newPassword
          await user.save().catch(() => undefined)
        }

        // Clear OTP store
        otpStore.delete(normalizedEmail)

        return NextResponse.json({
          success: true,
          message: "Password reset successfully. You can now login with your new password.",
        })
      } catch (error) {
        console.error("Password reset error:", error)
        return NextResponse.json(
          { error: "Failed to reset password. Please try again." },
          { status: 500 }
        )
      }
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 })
  } catch (error) {
    console.error("Reset password error:", error)
    return NextResponse.json(
      { error: "An error occurred. Please try again later." },
      { status: 500 }
    )
  }
}
