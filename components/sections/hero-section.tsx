"use client"

import Link from "next/link"
import { LiquidCtaButton } from "@/components/buttons/liquid-cta-button"
import { Sparkles, ArrowRight } from "lucide-react"

export function HeroSection() {
  return (
    <section className="relative flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center overflow-hidden px-6 pb-12 pt-24 lg:min-h-[calc(100vh-5rem)] lg:pb-10 lg:pt-28">
      {/* Background gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-b from-zinc-900/50 via-transparent to-transparent" />

      {/* Content */}
      <div className="relative z-10 mx-auto w-full max-w-7xl">
        {/* Badge - customize your announcement */}
        <div className="mb-8 flex justify-center lg:justify-start">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/80 px-4 py-2">
            <Sparkles className="h-4 w-4 text-zinc-400" />
            <span className="text-sm font-medium tracking-wide text-zinc-400 sm:text-base">AI-Powered Customer Support — 24/7</span>
          </div>
        </div>

        {/* Main Content - Tagline and Robot Visual Side by Side */}
        <div className="mb-8 grid items-center gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 xl:gap-16">
          {/* Left side - Tagline */}
          <div className="flex items-center justify-center lg:justify-start lg:pr-4">
            <p className="font-display max-w-2xl text-center text-4xl font-black leading-[0.95] tracking-tight text-zinc-100 sm:text-5xl md:text-6xl lg:text-left lg:text-7xl xl:text-8xl">
              Automate your
              <span className="block bg-gradient-to-r from-zinc-200 via-zinc-100 to-zinc-400 bg-clip-text text-transparent">
                phone calls with AI.
              </span>
            </p>
          </div>

          {/* Right side - Robot Visual */}
          <div className="flex justify-center lg:justify-end">
            <img
              src="/robot-call.svg"
              alt="Animated AI Robot Assistant"
              className="hero-robot h-[20rem] w-[20rem] max-w-[28rem] object-contain shadow-lg sm:h-[22rem] sm:w-[22rem] md:h-[26rem] md:w-[26rem] lg:h-[30rem] lg:w-[30rem]"
            />
          </div>
        </div>

        {/* Subheadline and CTAs - Below */}
        <div className="mx-auto max-w-3xl text-center lg:mx-0 lg:text-left">
          {/* CTAs */}
          <div className="flex flex-col justify-start gap-3 sm:flex-row">
            <Link href="/auth/login">
              <LiquidCtaButton>Start Free Trial</LiquidCtaButton>
            </Link>
            <Link
              href="#features"
              className="group flex items-center justify-center gap-2 px-2 py-3 text-sm font-medium text-zinc-400 transition-colors hover:text-zinc-100 sm:justify-start sm:text-base"
            >
              <span>See how it works</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-300" />
            </Link>
          </div>
        </div>

        {/* Social proof */}
        <div className="mt-8 flex w-full flex-col items-center justify-center gap-4 lg:mt-6">
          <div className="flex flex-col items-center gap-4 lg:flex-row lg:items-center lg:gap-5">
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
            <div className="hidden h-8 w-px bg-zinc-800 lg:block" />
            <div className="flex flex-col items-center lg:items-start">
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
              <p className="text-sm text-zinc-500 lg:text-left">
                Trusted by <span className="text-zinc-300 font-medium">1,000+</span> businesses
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
