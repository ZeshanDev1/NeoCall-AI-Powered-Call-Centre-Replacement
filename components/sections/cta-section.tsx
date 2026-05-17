import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { LiquidCtaButton } from "@/components/buttons/liquid-cta-button"

export function CtaSection() {
  return (
    <section className="px-6 py-24">
      <div className="max-w-3xl mx-auto text-center">
        <h2 className="font-display text-5xl md:text-6xl lg:text-7xl font-bold text-zinc-100 mb-6">Let NeoCall handle your calls</h2>
        <p className="text-lg text-zinc-500 mb-10 text-balance md:text-xl lg:text-2xl">
          Join 1,000+ businesses already saving time and money with AI-powered call handling. Start your free trial today and get your first week free.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link href="/auth/login">
            <LiquidCtaButton>Start Free Trial</LiquidCtaButton>
          </Link>
          <Link
            href="#"
            className="group flex items-center gap-2 px-6 py-3 text-sm font-medium text-zinc-400 hover:text-zinc-100 transition-colors"
          >
            <span>Schedule a demo</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-300" />
          </Link>
        </div>
      </div>
    </section>
  )
}
