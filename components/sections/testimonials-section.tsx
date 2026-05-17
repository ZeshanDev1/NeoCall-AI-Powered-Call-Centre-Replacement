"use client"

import { motion } from "motion/react"
import { TestimonialsColumn } from "@/components/ui/testimonials-column"

const testimonials = [
  {
    text: "NeoCall reduced our customer service costs by 60% in the first month. Our support team now focuses on complex issues while the AI handles routine questions.",
    image: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&h=150&fit=crop&crop=face",
    name: "Sarah Chen",
    role: "Operations Manager at RetailCo",
  },
  {
    text: "Setup was incredibly easy. Within an hour, our phone lines were handling calls 24/7 with zero human intervention needed outside business hours.",
    image: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&h=150&fit=crop&crop=face",
    name: "Marcus Johnson",
    role: "Owner at ServicePro",
  },
  {
    text: "Our customer satisfaction scores went up because customers get instant answers instead of waiting on hold. NeoCall is a game-changer.",
    image: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150&h=150&fit=crop&crop=face",
    name: "Emily Rodriguez",
    role: "Director at QuickReply",
  },
  {
    text: "The call transcripts and analytics give us incredible insights into what customers actually want. We've improved our product based on this data.",
    image: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&h=150&fit=crop&crop=face",
    name: "David Park",
    role: "Product Manager at TechVenture",
  },
  {
    text: "NeoCall handles our after-hours calls perfectly. It routes complex issues to our team seamlessly with all the context they need.",
    image: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&h=150&fit=crop&crop=face",
    name: "Aisha Patel",
    role: "Customer Support Lead",
  },
  {
    text: "The integration with our CRM was seamless. Now every customer interaction is automatically logged, giving us complete visibility.",
    image: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&h=150&fit=crop&crop=face",
    name: "James Wilson",
    role: "CEO at GrowthHub",
  },
  {
    text: "Unbelievable ROI. We went from hiring seasonal staff to handle call volume to having AI do it for a fraction of the cost.",
    image: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&h=150&fit=crop&crop=face",
    name: "Lisa Thompson",
    role: "CFO at ScaleUp Inc",
  },
  {
    text: "The natural speech quality is impressive. Customers can't even tell they're talking to an AI. That's the level of sophistication we needed.",
    image: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150&h=150&fit=crop&crop=face",
    name: "Michael Brown",
    role: "Support Manager at CloudServe",
  },
  {
    text: "Finally, a call center solution that actually works. No more wasted calls or frustrated customers. NeoCall gets the job done.",
    image: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&h=150&fit=crop&crop=face",
    name: "Rachel Kim",
    role: "Business Owner at Premier Services",
  },
]

const firstColumn = testimonials.slice(0, 3)
const secondColumn = testimonials.slice(3, 6)
const thirdColumn = testimonials.slice(6, 9)

const logos = ["RetailCo", "ServicePro", "CloudServe", "HealthTech", "FinanceHub", "LogisticsPro"]

export function TestimonialsSection() {
  return (
    <section id="testimonials" className="px-6 py-24 bg-zinc-900/30">
      <div className="max-w-6xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          viewport={{ once: true }}
          className="flex flex-col items-center justify-center max-w-xl mx-auto mb-12"
        >
          <div className="border border-zinc-800 py-1.5 px-4 rounded-full text-sm text-zinc-400">Testimonials</div>

          <h2 className="font-display mt-6 text-center text-5xl font-bold tracking-tight text-zinc-100 md:text-6xl lg:text-7xl">
            Loved by businesses everywhere
          </h2>
          <p className="text-center mt-4 text-zinc-500 text-lg text-balance md:text-xl lg:text-2xl">
            See how NeoCall is transforming customer service across industries.
          </p>
        </motion.div>

        <div className="flex justify-center gap-6 [mask-image:linear-gradient(to_bottom,transparent,black_25%,black_75%,transparent)] max-h-[740px] overflow-hidden">
          <TestimonialsColumn testimonials={firstColumn} duration={15} />
          <TestimonialsColumn testimonials={secondColumn} className="hidden md:block" duration={19} />
          <TestimonialsColumn testimonials={thirdColumn} className="hidden lg:block" duration={17} />
        </div>

        <div className="mt-16 pt-16 border-t border-zinc-800/50">
          <p className="text-center text-sm text-zinc-500 mb-8">Trusted by industry leaders</p>
          <div className="relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_20%,black_80%,transparent)]">
            <motion.div
              className="flex gap-12 md:gap-16"
              animate={{
                x: ["0%", "-50%"],
              }}
              transition={{
                x: {
                  duration: 20,
                  repeat: Number.POSITIVE_INFINITY,
                  ease: "linear",
                },
              }}
            >
              {/* Duplicate logos for seamless loop */}
              {[...logos, ...logos].map((logo, index) => (
                <span
                  key={`${logo}-${index}`}
                  className="text-xl font-semibold text-zinc-700 whitespace-nowrap flex-shrink-0"
                >
                  {logo}
                </span>
              ))}
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  )
}
