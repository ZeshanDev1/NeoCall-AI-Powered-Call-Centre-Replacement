"use client"

import Link from "next/link"
import { LiquidCtaButton } from "@/components/buttons/liquid-cta-button"
import { Sparkles, ArrowRight } from "lucide-react"

export function HeroSection() {
  return (
    <section className="relative flex min-h-[calc(100svh-4rem)] flex-col items-center justify-center overflow-hidden px-4 pb-16 pt-36 sm:px-6 lg:min-h-[calc(100svh-5rem)] lg:pb-20 lg:pt-44">
      {/* Background gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-b from-zinc-900/50 via-transparent to-transparent" />

      {/* Content */}
      <div className="relative z-10 mx-auto grid w-full max-w-3xl grid-cols-1 items-center gap-10 lg:max-w-[90rem] lg:grid-cols-2 lg:gap-16 xl:gap-20">

        {/* ── Left column – copy ── */}
        <div className="order-2 flex flex-col items-center text-center lg:order-1 lg:items-start lg:text-left lg:pl-6 xl:pl-10">

          {/* Badge */}
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-zinc-700 bg-zinc-900/80 px-4 py-2 sm:mb-9 sm:px-5 sm:py-2.5">
            <Sparkles className="h-4 w-4 shrink-0 text-zinc-400" />
            <span className="text-sm font-medium tracking-wide text-zinc-400 sm:text-base">
              AI-Powered Customer Support — 24/7
            </span>
          </div>

          {/* Headline */}
          <h1 className="font-display text-balance text-5xl font-black leading-[1.0] tracking-tight text-zinc-100 sm:text-6xl md:text-7xl xl:text-8xl">
            Automate your
            <span className="block bg-gradient-to-r from-zinc-200 via-zinc-100 to-zinc-400 bg-clip-text text-transparent">
              phone calls with AI.
            </span>
          </h1>

          {/* Subheadline */}
          <p className="mt-6 max-w-lg text-pretty text-lg leading-relaxed text-zinc-400 sm:mt-7 sm:text-xl">
            NeoCall answers, qualifies, and resolves customer calls 24/7 — so your team can focus on what matters most.
          </p>

          {/* CTAs */}
          <div className="mt-9 flex w-full flex-col items-center gap-4 sm:w-auto sm:flex-row lg:items-start">
            <Link href="/auth/login" className="w-full sm:w-auto">
              <LiquidCtaButton className="w-full sm:w-auto">Start Free Trial</LiquidCtaButton>
            </Link>
            <Link
              href="#features"
              className="group inline-flex items-center gap-2 px-2 py-3 text-base font-medium text-zinc-400 transition-colors hover:text-zinc-100"
            >
              <span>See how it works</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
          </div>

          {/* Divider */}
          <div className="mt-9 h-px w-full max-w-sm bg-zinc-800/60 lg:max-w-none" />

          {/* Social proof */}
          <div className="mt-6 flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6 lg:items-start">
            {/* Avatars */}
            <div className="flex -space-x-3">
              {[
                "https://images.unsplash.com/photo-1633332755192-727a05c4013d?q=80&w=200",
                "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?q=80&w=200",
                "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?q=80&w=200&h=200&auto=format&fit=crop",
                "https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=80&w=200",
                "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=200",
              ].map((src, idx) => (
                <img
                  key={idx}
                  src={src}
                  alt="Customer"
                  style={{ zIndex: idx + 1 }}
                  className="h-11 w-11 rounded-full border-2 border-zinc-950 object-cover transition hover:-translate-y-1"
                />
              ))}
            </div>

            {/* Divider */}
            <div className="hidden h-10 w-px bg-zinc-800 sm:block" />

            {/* Stars + text */}
            <div className="flex flex-col items-center gap-0.5 sm:items-start">
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((i) => (
                  <svg
                    key={i}
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="#FACC15"
                    stroke="#FACC15"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z" />
                  </svg>
                ))}
                <span className="ml-1.5 text-sm font-semibold text-zinc-300">4.9 / 5</span>
              </div>
              <p className="text-sm text-zinc-500">
                Trusted by <span className="font-semibold text-zinc-300">1,000+</span> businesses worldwide
              </p>
            </div>
          </div>

        </div>

        {/* ── Right column – Robot Visual ── */}
        <div className="order-1 flex justify-center lg:order-2 lg:justify-end lg:-mt-16 xl:-mt-24">
          {/* Speaking-wave rings + glow container */}
          <div className="relative flex items-center justify-center">

            {/* Ambient glow behind robot */}
            <div className="absolute h-2/3 w-2/3 rounded-full bg-indigo-500/10 blur-3xl" />

            {/* Speaking rings — pulse outward like sound waves */}
            <div className="animate-speak-ring           absolute inset-0 rounded-full border border-white/20" />
            <div className="animate-speak-ring-outer     absolute inset-0 rounded-full border border-white/12" />
            <div className="animate-speak-ring-outermost absolute inset-0 rounded-full border border-white/6" />

            <img
              src="/robot-call.svg"
              alt="Animated AI Robot Assistant"
              className="hero-robot relative h-56 w-56 max-w-full object-contain drop-shadow-2xl sm:h-72 sm:w-72 md:h-80 md:w-80 lg:h-[32rem] lg:w-[32rem] xl:h-[38rem] xl:w-[38rem]"
            />
          </div>
        </div>

      </div>
    </section>
  )
}
