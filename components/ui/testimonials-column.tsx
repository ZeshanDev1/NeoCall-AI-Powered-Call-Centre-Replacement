"use client"

import React from "react"

interface Testimonial {
  text: string
  image: string
  name: string
  role: string
}

export const TestimonialsColumn = (props: {
  className?: string
  testimonials: Testimonial[]
  duration?: number
}) => {
  return (
    <div className={props.className}>
      <div
        className="testimonial-column flex flex-col gap-6 pb-6 will-change-transform"
        style={{ ["--duration" as never]: `${props.duration || 10}s` }}
      >
        {Array.from({ length: 2 }).map((_, index) => (
          <React.Fragment key={index}>
            {props.testimonials.map(({ text, image, name, role }, itemIndex) => (
              <div
                className="w-full max-w-xs rounded-2xl border border-zinc-800/50 bg-zinc-900/50 p-8 shadow-lg shadow-black/20 backdrop-blur-sm"
                key={`${name}-${itemIndex}`}
              >
                <p className="leading-relaxed text-zinc-300">{text}</p>
                <div className="mt-6 flex items-center gap-3">
                  <img
                    width={40}
                    height={40}
                    src={image || "/placeholder.svg"}
                    alt={name}
                    className="h-10 w-10 rounded-full object-cover ring-2 ring-zinc-800"
                  />
                  <div className="flex flex-col">
                    <span className="font-medium tracking-tight leading-5 text-zinc-100">{name}</span>
                    <span className="text-sm leading-5 text-zinc-500">{role}</span>
                  </div>
                </div>
              </div>
            ))}
          </React.Fragment>
        ))}
      </div>
    </div>
  )
}
