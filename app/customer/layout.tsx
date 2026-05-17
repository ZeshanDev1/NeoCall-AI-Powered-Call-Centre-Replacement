"use client"

import type React from "react"
import { Sidebar } from "@/components/sidebar"
import { useEffect, useState } from "react"

export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [isReady, setIsReady] = useState(false)

  useEffect(() => {
    setIsReady(true)
  }, [])

  if (!isReady) {
    return (
      <div className="flex min-h-screen bg-background">
        <Sidebar />
        <div className="flex-1 lg:ml-64">
          <main className="p-4 lg:p-8">Loading...</main>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex-1 lg:ml-64">
        <main className="p-4 lg:p-8">{children}</main>
      </div>
    </div>
  )
}
