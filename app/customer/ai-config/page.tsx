"use client"

import { useState, useEffect } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { AIConfigTabs } from "@/app/customer/ai-config/components/ai-config-tabs"
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react"

export default function AIConfigPage() {
  const [preferences, setPreferences] = useState<any>({
    assistantName: "NeoBot",
    greetingMessage: "Hello! Welcome to our service. How can I help you today?",
    personalityType: "Professional",
    formalityLevel: 50
  })

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  useEffect(() => {
    const loadConfig = async () => {
      try {
        setError("")
        const response = await fetch("/api/customer/ai-config", { credentials: "include" })
        const data = await response.json()

        if (!response.ok) {
          throw new Error(data.error || "Failed to load AI config")
        }

        if (data.preferences) {
          setPreferences((prev: any) => ({ ...prev, ...data.preferences }))
        }
      } catch (err: any) {
        setError(err.message || "Failed to load AI config")
      } finally {
        setLoading(false)
      }
    }

    void loadConfig()
  }, [])

  const handleSave = async () => {
    setSaving(true)
    setError("")
    setSuccess("")

    try {
      const response = await fetch("/api/customer/ai-config", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferences }),
      })

      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || "Failed to save AI configuration")
      }

      if (data.preferences) {
        setPreferences((prev: any) => ({ ...prev, ...data.preferences }))
      }
      setSuccess("Personality settings saved successfully")
    } catch (err: any) {
      setError(err.message || "Failed to save AI configuration")
    } finally {
      setSaving(false)
    }
  }

  const handleChange = (key: string, value: any) => {
    setPreferences((prev: any) => ({ ...prev, [key]: value }))
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-foreground">AI Configuration</h1>
        <p className="text-muted-foreground">Customize your AI assistant behavior and settings</p>
      </div>

      {/* Tabs */}
      <AIConfigTabs />

      {error ? (
        <Card className="border-destructive/20 bg-destructive/10 p-4">
          <div className="flex items-center gap-2 text-destructive text-sm">
            <AlertCircle className="h-4 w-4" />
            <span>{error}</span>
          </div>
        </Card>
      ) : null}

      {success ? (
        <Card className="border-green-500/20 bg-green-500/10 p-4">
          <div className="flex items-center gap-2 text-green-600 text-sm">
            <CheckCircle2 className="h-4 w-4" />
            <span>{success}</span>
          </div>
        </Card>
      ) : null}

      {/* Content */}
      <div className="space-y-6">
        <Card className="bg-card border-border p-8">
          <h2 className="text-2xl font-bold text-foreground mb-6">Assistant Personality</h2>

          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">Assistant Name</label>
                <input
                  type="text"
                  placeholder="e.g., Alex"
                  value={preferences.assistantName || ""}
                  onChange={(e) => handleChange("assistantName", e.target.value)}
                  className="w-full px-4 py-2 rounded-lg bg-input border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">Greeting Message</label>
                <textarea
                  placeholder="Welcome message for calls"
                  value={preferences.greetingMessage || ""}
                  onChange={(e) => handleChange("greetingMessage", e.target.value)}
                  rows={3}
                  className="w-full px-4 py-2 rounded-lg bg-input border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">Personality Type</label>
                <select 
                  value={preferences.personalityType || "Professional"} 
                  onChange={(e) => handleChange("personalityType", e.target.value)}
                  className="w-full px-4 py-2 rounded-lg bg-input border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                >
                  <option>Professional</option>
                  <option>Friendly</option>
                  <option>Technical</option>
                  <option>Custom</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-4">Formality Level</label>
                <input 
                  type="range" 
                  min="0" 
                  max="100" 
                  value={preferences.formalityLevel ?? 50} 
                  onChange={(e) => handleChange("formalityLevel", Number(e.target.value))}
                  className="w-full" 
                />
                <div className="flex justify-between text-xs text-muted-foreground mt-2">
                  <span>Casual</span>
                  <span>Formal</span>
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <Button onClick={handleSave} disabled={saving} className="bg-black text-white hover:bg-black/90">
                  {saving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    "Save Changes"
                  )}
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
