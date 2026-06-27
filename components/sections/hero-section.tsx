"use client"

import Link from "next/link"
import { motion, useReducedMotion } from "framer-motion"
import { Sparkles, ArrowRight } from "lucide-react"

const HERO_WORDS = [
  { text: "Automate", gradient: false },
  { text: "your", gradient: false },
  { text: "phone", gradient: true },
  { text: "calls", gradient: true },
  { text: "with", gradient: true },
  { text: "AI.", gradient: true },
] as const

const WORD_STAGGER = 0.22
const WORD_DELAY = 0.35

function AnimatedHeroHeadline() {
  const reduceMotion = useReducedMotion()

  if (reduceMotion) {
    return (
      <h1 className="font-display hero-title text-balance tracking-tight text-zinc-100">
        Automate your
        <span className="block bg-gradient-to-r from-zinc-200 via-zinc-100 to-zinc-400 bg-clip-text text-transparent">
          phone calls with AI.
        </span>
      </h1>
    )
  }

  return (
    <h1 className="font-display hero-title text-balance tracking-tight text-zinc-100">
      <span className="block">
        {HERO_WORDS.slice(0, 2).map((word, index) => (
          <motion.span
            key={word.text}
            custom={index}
            initial="hidden"
            animate="visible"
            variants={{
              hidden: { opacity: 0, y: 14, filter: "blur(6px)" },
              visible: (i: number) => ({
                opacity: 1,
                y: 0,
                filter: "blur(0px)",
                transition: {
                  delay: WORD_DELAY + i * WORD_STAGGER,
                  duration: 0.5,
                  ease: [0.22, 1, 0.36, 1],
                },
              }),
            }}
            className="mr-[0.28em] inline-block last:mr-0"
          >
            {word.text}
          </motion.span>
        ))}
      </span>
      <span className="block">
        {HERO_WORDS.slice(2).map((word, index) => (
          <motion.span
            key={word.text}
            custom={index + 2}
            initial="hidden"
            animate="visible"
            variants={{
              hidden: { opacity: 0, y: 14, filter: "blur(6px)" },
              visible: (i: number) => ({
                opacity: 1,
                y: 0,
                filter: "blur(0px)",
                transition: {
                  delay: WORD_DELAY + i * WORD_STAGGER,
                  duration: 0.5,
                  ease: [0.22, 1, 0.36, 1],
                },
              }),
            }}
            className="mr-[0.28em] inline-block bg-gradient-to-r from-zinc-200 via-zinc-100 to-zinc-400 bg-clip-text text-transparent last:mr-0"
          >
            {word.text}
          </motion.span>
        ))}
        <motion.span
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 1, 0] }}
          transition={{
            delay: WORD_DELAY + HERO_WORDS.length * WORD_STAGGER,
            duration: 0.8,
            times: [0, 0.2, 0.7, 1],
            repeat: 2,
            repeatDelay: 0.1,
          }}
          aria-hidden
          className="ml-0.5 inline-block w-[3px] translate-y-[0.06em] rounded-full bg-zinc-300 align-middle"
          style={{ height: "0.85em" }}
        />
      </span>
    </h1>
  )
}

export function HeroSection() {
  return (
    <section className="relative flex min-h-[calc(100svh-4rem)] flex-col items-center justify-center overflow-hidden px-4 pb-16 pt-28 sm:px-6 lg:min-h-[calc(100svh-5rem)] lg:pb-16 lg:pt-32">

      {/* Background gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-b from-zinc-900/50 via-transparent to-transparent" />

      {/* Content */}
      <div className="relative z-10 mx-auto grid w-full max-w-3xl grid-cols-1 items-center gap-8 lg:max-w-7xl lg:grid-cols-[58fr_42fr] lg:gap-0 xl:gap-0">

        {/* ── Left column – copy ── */}
        <div className="order-2 flex flex-col items-center pt-8 text-center sm:pt-10 lg:order-1 lg:items-start lg:pt-12 lg:text-left lg:pl-6 xl:pt-14 xl:pl-10">

          {/* Badge */}
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-zinc-700 bg-zinc-900/80 px-4 py-2 sm:mb-9 sm:px-5 sm:py-2.5">
            <Sparkles className="h-4 w-4 shrink-0 text-zinc-400" />
            <span className="text-sm font-medium tracking-wide text-zinc-400 sm:text-base">
              AI-Powered Customer Support — 24/7
            </span>
          </div>

          {/* Headline */}
          <AnimatedHeroHeadline />

          {/* Subheadline */}
          <p className="mt-5 max-w-lg text-pretty text-base leading-relaxed text-zinc-400 sm:mt-6 sm:text-lg">
            NeoCall answers, qualifies, and resolves customer calls 24/7 — so your team can focus on what matters most.
          </p>

          {/* CTAs */}
          <div className="mt-9 flex w-full flex-col items-center gap-4 sm:w-auto sm:flex-row lg:items-start">
            <Link
              href="/auth/login"
              className="inline-flex w-full items-center justify-center rounded-full bg-white px-6 py-3 text-base font-semibold text-black transition-all hover:scale-105 hover:bg-zinc-200 hover:shadow-[0_0_20px_rgba(255,255,255,0.3)] sm:w-auto sm:px-8 sm:py-3.5"
            >
              Start Free Trial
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
            <div className="hidden h-10 w-px bg-zinc-800 sm:block" />
            <div className="flex flex-col items-center gap-0.5 sm:items-start">
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((i) => (
                  <svg key={i} xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="#FACC15" stroke="#FACC15" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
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
        {/*
          CHANGES from original:
          - lg:justify-center instead of lg:justify-end  → robot no longer hugs the far-right wall
          - Removed lg:-mt-6 xl:-mt-10                  → vertical alignment consistent
          - Robot width: clamp(18rem, 40vw, 30rem)       → ~50% bigger than the original clamp(12rem,32vw,20rem)
          - Two floating UI cards bridge robot ↔ copy visually so the two halves feel glued
        */}
        <div className="order-1 flex items-center justify-center lg:order-2">
          <div className="relative flex items-center justify-center">

            {/* Ambient glow behind robot */}
            <div className="absolute h-3/4 w-3/4 rounded-full bg-indigo-500/12 blur-3xl" />

            {/* Speaking rings */}
            <div className="animate-speak-ring           absolute inset-0 rounded-full border border-white/20" />
            <div className="animate-speak-ring-outer     absolute inset-0 rounded-full border border-white/12" />
            <div className="animate-speak-ring-outermost absolute inset-0 rounded-full border border-white/6" />

            {/* Floating card — bottom-left, bleeds toward copy */}
            <div className="surface-card absolute -bottom-3 -left-12 z-20 flex items-center gap-3 rounded-2xl border border-zinc-700/50 bg-zinc-900/90 px-4 py-3 shadow-2xl backdrop-blur-md lg:-left-16">
               
               
              <span className="relative ml-1 flex h-2 w-2 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
            </div>

             
            {/* Robot — significantly bigger */}
            <img
              src="/robot-call.svg"
              alt="Animated AI Robot Assistant"
              className="hero-robot relative z-10 object-contain drop-shadow-2xl"
              style={{ width: "clamp(20rem, 46vw, 34rem)", height: "auto", aspectRatio: "1/1" }}
            />
          </div>
        </div>

      </div>
    </section>
  )
}
