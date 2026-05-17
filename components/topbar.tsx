"use client"

import { Bell, Search, Settings } from "lucide-react"
import { Input } from "@/components/ui/input"

export function Topbar() {
  return (
    <div className="fixed top-0 right-0 left-64 lg:left-64 bg-background border-b border-border z-30">
      <div className="px-6 py-4 flex items-center justify-between gap-4">
        {/* Search */}
        <div className="flex-1 max-w-md">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search..."
              className="pl-10 bg-input border-border text-foreground placeholder:text-muted-foreground"
            />
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-4">
          <button className="p-2 rounded-lg hover:bg-card transition relative">
            <Bell className="w-5 h-5 text-muted-foreground" />
            <div className="absolute top-1 right-1 w-2 h-2 bg-accent rounded-full"></div>
          </button>
          <button className="p-2 rounded-lg hover:bg-card transition">
            <Settings className="w-5 h-5 text-muted-foreground" />
          </button>
          <div className="w-10 h-10 rounded-lg bg-accent/20 border border-accent/30 flex items-center justify-center text-accent font-semibold">
            AC
          </div>
        </div>
      </div>
    </div>
  )
}
