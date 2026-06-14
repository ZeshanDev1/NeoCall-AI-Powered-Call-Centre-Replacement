"use client"

import Link from "next/link"
import { LiquidCtaButton } from "@/components/buttons/liquid-cta-button"
import { Sparkles, ArrowRight } from "lucide-react"

export function HeroSection() {
  return (
    <section className="relative flex min-h-[calc(100svh-4rem)] flex-col items-center justify-center overflow-hidden px-4 pb-16 pt-24 sm:px-6 lg:min-h-[calc(100svh-5rem)] lg:pb-20 lg:pt-28">
      {/* Background gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-b from-zinc-900/50 via-transparent to-transparent" />

      {/* Content */}
      <div className="relative z-10 mx-auto grid w-full max-w-3xl grid-cols-1 items-center gap-10 lg:max-w-7xl lg:grid-cols-2 lg:gap-12 xl:gap-16">
        {/* Left column - copy */}
        <div className="order-2 flex flex-col items-center text-center lg:order-1 lg:items-start lg:text-left">
          {/* Badge - customize your announcement */}
          <div className="mb-6 flex sm:mb-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/80 px-3 py-1.5 sm:px-4 sm:py-2">
              <Sparkles className="h-4 w-4 shrink-0 text-zinc-400" />
              <span className="text-xs font-medium tracking-wide text-zinc-400 sm:text-sm">AI-Powered Customer Support — 24/7</span>
            </div>
          </div>

          {/* Tagline */}
          <h1 className="font-display text-balance text-4xl font-black leading-[1.05] tracking-tight text-zinc-100 sm:text-5xl md:text-6xl xl:text-7xl">
            Automate your
            <span className="block bg-gradient-to-r from-zinc-200 via-zinc-100 to-zinc-400 bg-clip-text text-transparent">
              phone calls with AI.
            </span>
          </h1>

          {/* Subheadline */}
          <p className="mt-5 max-w-xl text-pretty text-base text-zinc-400 sm:mt-6 sm:text-lg">
            NeoCall answers, qualifies, and resolves customer calls 24/7 — so your team can focus on what matters most.
          </p>

          {/* CTAs */}
          <div className="mt-8 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row lg:justify-start">
            <Link href="/auth/login" className="w-full sm:w-auto">
              <LiquidCtaButton className="w-full sm:w-auto">Start Free Trial</LiquidCtaButton>
            </Link>
            <Link
              href="#features"
              className="group flex items-center justify-center gap-2 px-2 py-3 text-sm font-medium text-zinc-400 transition-colors hover:text-zinc-100 sm:text-base"
            >
              <span>See how it works</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-300" />
            </Link>
          </div>

          {/* Social proof */}
          <div className="mt-10 flex w-full flex-col items-center gap-4 lg:items-start">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-5">
            <div className="flex -space-x-3">
              <img
                src="https://images.unsplash.com/photo-1633332755192-727a05c4013d?q=80&w=200"
                alt="Customer avatar"
                className="w-10 h-10 rounded-full border-2 border-zinc-950 hover:-translate-y-1 transition object-cover z-[1]"
              />
              <img
                src="https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?q=80&w=200"
                alt="Customer avatar"
                className="w-10 h-10 rounded-full border-2 border-zinc-950 hover:-translate-y-1 transition object-cover z-[2]"
              />
              <img
                src="https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?q=80&w=200&h=200&auto=format&fit=crop"
                alt="Customer avatar"
                className="w-10 h-10 rounded-full border-2 border-zinc-950 hover:-translate-y-1 transition object-cover z-[3]"
              />
              <img
                src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=80&w=200"
                alt="Customer avatar"
                className="w-10 h-10 rounded-full border-2 border-zinc-950 hover:-translate-y-1 transition object-cover z-[4]"
              />
              <img
                src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=80&w=200"
                alt="Customer avatar"
                className="w-10 h-10 rounded-full border-2 border-zinc-950 hover:-translate-y-1 transition object-cover z-[5]"
              />
            </div>
            <div className="hidden h-8 w-px bg-zinc-800 sm:block" />
            <div className="flex flex-col items-center sm:items-start">
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((i) => (
                  <svg
                    key={i}
                    xmlns="http://www.w3.org/2000/svg"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="#FACC15"
                    stroke="#FACC15"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z" />
                  </svg>
                ))}
                <span className="ml-1 text-sm font-medium text-zinc-400">4.9</span>
              </div>
              <p className="text-sm text-zinc-500 text-center sm:text-left">
                Trusted by <span className="text-zinc-300 font-medium">1,000+</span> businesses
              </p>
            </div>
          </div>
        </div>

        {/* Right column - Robot Visual */}
        <div className="order-1 flex justify-center lg:order-2 lg:justify-end">
          <img
            src="/robot-call.svg"
            alt="Animated AI Robot Assistant"
            className="hero-robot h-48 w-48 max-w-full object-contain drop-shadow-lg sm:h-64 sm:w-64 md:h-72 md:w-72 lg:h-[26rem] lg:w-[26rem] xl:h-[30rem] xl:w-[30rem]"
          />
        </div>
      </div>
    </section>
  )
}
