"use client"

import type React from "react"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import { LayoutDashboard, BookOpen, Settings, Phone, BarChart3, CreditCard, LogOut, Menu, X, User } from "lucide-react"
import { useState } from "react"

interface NavItem {
  href: string
  label: string
  icon: React.ReactNode
  description?: string
}

interface SidebarProps {
  isAdmin?: boolean
}

export function Sidebar({ isAdmin = false }: SidebarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  const handleLogout = async () => {
    setLoggingOut(true)
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
      })
      localStorage.removeItem("authToken")
      router.push("/auth/login")
    } catch (error) {
      console.error("Logout failed:", error)
      setLoggingOut(false)
    }
  }

  const customerNavItems: NavItem[] = [
    { href: "/customer/dashboard", label: "Dashboard", icon: <LayoutDashboard className="w-5 h-5" /> },
    { href: "/customer/profile", label: "Profile", icon: <User className="w-5 h-5" /> },
    { href: "/customer/knowledge-base", label: "Knowledge Source", icon: <BookOpen className="w-5 h-5" /> },
    { href: "/customer/outbound-calls", label: "Outbound Campaign", icon: <Phone className="w-5 h-5" /> },
    { href: "/customer/ai-config", label: "AI Configuration", icon: <Settings className="w-5 h-5" /> },
    { href: "/customer/live-monitoring", label: "Live Monitoring", icon: <Phone className="w-5 h-5" /> },
    { href: "/customer/call-history", label: "Call History", icon: <BarChart3 className="w-5 h-5" /> },
    { href: "/customer/analytics", label: "Analytics", icon: <BarChart3 className="w-5 h-5" /> },
    { href: "/customer/billing", label: "Billing", icon: <CreditCard className="w-5 h-5" /> },
  ]

  const adminNavItems: NavItem[] = [
    { href: "/admin/dashboard", label: "Dashboard", icon: <LayoutDashboard className="w-5 h-5" /> },
    { href: "/admin/businesses", label: "Manage Businesses", icon: <Phone className="w-5 h-5" /> },
    { href: "/admin/billing", label: "Billing", icon: <CreditCard className="w-5 h-5" /> },
    { href: "/admin/performance", label: "Performance", icon: <BarChart3 className="w-5 h-5" /> },
    { href: "/admin/monitoring", label: "Monitoring", icon: <Settings className="w-5 h-5" /> },
    { href: "/admin/settings", label: "Settings", icon: <Settings className="w-5 h-5" /> },
  ]

  const navItems = isAdmin ? adminNavItems : customerNavItems

  return (
    <>
      {/* Mobile Menu Button */}
      <div className="lg:hidden fixed top-4 left-4 z-50">
        <button
          onClick={() => setOpen(!open)}
          className="p-2 rounded-lg bg-card border border-border hover:bg-secondary transition"
        >
          {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Sidebar */}
      <div
        className={cn(
          "fixed left-0 top-0 h-screen w-64 bg-sidebar border-r border-sidebar-border transition-transform duration-300 z-40",
          open ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
      >
        <div className="p-6 space-y-8">
          {/* Logo */}
          <div className="text-2xl font-bold text-sidebar-primary">
            NeoCall
          </div>

          {/* Navigation */}
          <nav className="space-y-2">
            {navItems.map((item) => {
              const isActive = pathname === item.href || pathname?.startsWith(item.href + "/")
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 rounded-lg transition",
                    isActive
                      ? "bg-sidebar-primary text-sidebar-primary-foreground"
                      : "text-sidebar-foreground hover:bg-sidebar-accent",
                  )}
                >
                  {item.icon}
                  <span className="font-medium">{item.label}</span>
                </Link>
              )
            })}
          </nav>
        </div>

        {/* Bottom Section */}
        <div className="absolute bottom-0 left-0 right-0 p-6 border-t border-sidebar-border">
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sidebar-foreground hover:bg-sidebar-accent transition disabled:opacity-50"
          >
            <LogOut className="w-5 h-5" />
            <span className="font-medium">{loggingOut ? "Logging out..." : "Logout"}</span>
          </button>
        </div>
      </div>

      {/* Overlay */}
      {open && <div className="fixed inset-0 bg-black/50 z-30 lg:hidden" onClick={() => setOpen(false)} />}
    </>
  )
}
