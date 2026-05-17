"use client"

import Link from "next/link"
import { PhoneCall } from "lucide-react"

const navLinks = [
  { href: "#features", label: "Features" },
  { href: "#testimonials", label: "Testimonials" },
  { href: "#pricing", label: "Pricing" },
]

export function Navbar() {
  return (
    <header className="fixed top-0 left-0 right-0 z-40 px-3 py-4 sm:px-4">
      <nav className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between rounded-full border border-white/10 bg-black/40 px-5 backdrop-blur-xl shadow-[0_4px_30px_rgba(0,0,0,0.5)] ring-1 ring-white/5 sm:h-16 sm:px-8 lg:px-10 supports-[backdrop-filter]:bg-black/20">
        <Link href="/" className="group flex items-center gap-2.5 font-display text-xl font-bold tracking-tight sm:text-2xl">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 text-white shadow-lg shadow-indigo-500/30 transition-transform duration-300 group-hover:scale-110 group-hover:shadow-indigo-500/50">
            <PhoneCall className="h-4 w-4" />
          </div>
          <span className="bg-gradient-to-r from-white via-zinc-200 to-zinc-400 bg-clip-text text-transparent drop-shadow-md">
            NeoCall
          </span>
        </Link>
        <div className="flex items-center gap-1">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-full px-4 py-2 text-sm font-medium text-zinc-400 transition-colors hover:text-white sm:px-5 sm:text-base hover:bg-white/5"
            >
              {link.label}
            </Link>
          ))}
          <Link
            href="/auth/login"
            className="ml-2 rounded-full bg-white px-5 py-2 text-sm font-semibold text-black transition-all hover:bg-zinc-200 hover:scale-105 hover:shadow-[0_0_20px_rgba(255,255,255,0.3)] sm:px-6 sm:py-2.5 sm:text-base"
          >
            Get Started
          </Link>
        </div>
      </nav>
    </header>
  )
}
