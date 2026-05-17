"use client"

import type React from "react"
import { ArrowRight } from "lucide-react"
import { LiquidMetalBorder } from "@/components/ui/liquid-metal-border"
import { cn } from "@/lib/utils"

interface LiquidCtaButtonProps {
  children: React.ReactNode
  className?: string
  onClick?: () => void
  theme?: "light" | "dark"
}

export function LiquidCtaButton({ children, className, onClick, theme = "dark" }: LiquidCtaButtonProps) {
  const isLight = theme === "light"

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("group relative inline-flex overflow-hidden rounded-full p-[1.5px] transition-transform duration-300 hover:scale-[1.03] active:scale-95", className)}
    >
      <span className="absolute inset-[-1000%] animate-[spin_4s_linear_infinite] bg-[conic-gradient(from_90deg_at_50%_50%,rgba(255,255,255,0.0)_0%,rgba(255,255,255,0.5)_50%,rgba(255,255,255,0.0)_100%)] opacity-80" />
      <div
        className={cn(
          "inline-flex h-full w-full items-center gap-3 justify-center rounded-full px-10 py-4.5 text-base shadow-[0_18px_40px_-16px_rgba(255,255,255,0.22)] backdrop-blur-3xl",
          isLight
            ? "bg-zinc-100/90 text-zinc-700"
            : "bg-zinc-950/90 text-zinc-100",
        )}
      >
        <span className="text-base font-semibold tracking-tight transition-colors sm:text-lg">
          {children}
        </span>
        <ArrowRight
          className="h-5 w-5 transition-transform duration-300 group-hover:translate-x-1"
        />
      </div>
    </button>
  )
}
