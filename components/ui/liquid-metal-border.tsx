"use client"

import type React from "react"
import { cn } from "@/lib/utils"

interface LiquidMetalBorderProps {
  children: React.ReactNode
  className?: string
  borderRadius?: number
  borderWidth?: number
  colorBack?: string
  colorTint?: string
  repetition?: number
  softness?: number
  shiftRed?: number
  shiftBlue?: number
  distortion?: number
  contour?: number
  angle?: number
  speed?: number
  scale?: number
  opacity?: number
  theme?: "light" | "dark"
}

export function LiquidMetalBorder({
  children,
  className,
  borderRadius = 9999,
  borderWidth = 3,
  colorBack,
  colorTint,
  opacity = 0.8,
  theme = "dark",
}: LiquidMetalBorderProps) {
  const defaultColorBack = theme === "light" ? "#cbd5e1" : "#52525b"
  const defaultColorTint = theme === "light" ? "#ffffff" : "#f8fafc"

  return (
    <div
      className={cn("relative", className)}
      style={{
        borderRadius,
        padding: borderWidth,
      }}
    >
      <div
        className="absolute inset-0 overflow-hidden"
        style={{
          borderRadius,
          opacity,
          background: `linear-gradient(135deg, ${colorBack || defaultColorBack} 0%, ${colorTint || defaultColorTint} 50%, ${colorBack || defaultColorBack} 100%)`,
        }}
      />
      <div
        className="relative z-10"
        style={{
          borderRadius: Math.max(0, borderRadius - borderWidth),
        }}
      >
        {children}
      </div>
    </div>
  )
}
