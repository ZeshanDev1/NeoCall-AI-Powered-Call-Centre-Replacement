import type React from "react"
import { Sidebar } from "@/components/sidebar"

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar isAdmin={true} />
      <div className="flex-1 lg:ml-64">
        <main className="p-4 lg:p-8">{children}</main>
      </div>
    </div>
  )
}
