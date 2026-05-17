"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"

type AuthShellProps = {
  badge: string
  title: string
  subtitle: string
  sideKicker: string
  sideTitle: string
  sideDescription: string
  cardFooter: ReactNode
  children: ReactNode
}

export function AuthShell({
  badge,
  title,
  subtitle,
  sideKicker,
  sideTitle,
  sideDescription,
  cardFooter,
  children,
}: AuthShellProps) {
  return (
    <div className="relative min-h-[100svh] overflow-hidden bg-white text-zinc-900">

      <Link
        href="/"
        className="absolute left-4 top-4 z-20 inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 transition hover:-translate-y-0.5 hover:bg-zinc-50"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Home
      </Link>

      <div className="relative z-10 grid min-h-[100svh] grid-cols-1 lg:grid-cols-2">
        <section className="hidden bg-zinc-950 px-8 py-8 text-white lg:flex lg:items-center lg:justify-center">
          <div className="w-full max-w-xl">
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-zinc-400">{sideKicker}</p>
            <h2 className="text-4xl font-black leading-[1.04] tracking-tight text-white xl:text-5xl">{sideTitle}</h2>
            <div className="mt-5 h-px w-24 bg-linear-to-r from-white/80 to-transparent" />
            <p className="mt-5 max-w-md text-sm leading-7 text-zinc-400">{sideDescription}</p>
          </div>
        </section>

        <section className="flex items-center justify-center px-4 py-16 sm:px-8 lg:py-10">
          <div className="w-full max-w-lg rounded-[28px] border border-zinc-200 bg-white p-6 shadow-[0_24px_60px_-42px_rgba(0,0,0,0.22)] sm:p-8">
            <div className="mb-3 inline-flex rounded-full border border-zinc-200 bg-white px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-zinc-800">
              {badge}
            </div>
            <h1 className="mb-2 text-3xl font-extrabold tracking-tight text-zinc-900 sm:text-4xl">{title}</h1>
            <p className="mb-5 text-sm leading-6 text-zinc-500 sm:text-[15px]">{subtitle}</p>

            {children}

            <div className="mt-5 border-t border-zinc-200 pt-4 text-center text-sm text-zinc-500">{cardFooter}</div>
          </div>
        </section>
      </div>
    </div>
  )
}

export function AuthAlert({
  type,
  text,
  icon,
}: {
  type: "error" | "success"
  text: string
  icon: ReactNode
}) {
  const styles =
    type === "error"
      ? "border-zinc-200 bg-white text-zinc-900"
      : "border-zinc-200 bg-white text-zinc-900"

  return (
    <div className={`mb-5 flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${styles}`}>
      {icon}
      <p>{text}</p>
    </div>
  )
}
