"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"

const tabs = [
  { href: "/customer/ai-config", label: "Personality" },
  { href: "/customer/ai-config/behavior", label: "Behavior" },
  { href: "/customer/ai-config/languages", label: "Languages" },
  { href: "/customer/ai-config/company-database", label: "Company Database" },
  { href: "/customer/ai-config/voice-cloning", label: "Voice Cloning" },
]

export function AIConfigTabs() {
  const pathname = usePathname()

  return (
    <div className="flex overflow-x-auto border-b border-border">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={cn(
            "whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition",
            pathname === tab.href
              ? "border-black text-black dark:border-white dark:text-white"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          {tab.label}
        </Link>
      ))}
    </div>
  )
}
