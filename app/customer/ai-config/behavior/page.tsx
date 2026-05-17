"use client"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { useState, useEffect } from "react"
import { AIConfigTabs } from "@/app/customer/ai-config/components/ai-config-tabs"
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react"

export default function BehaviorPage() {
  const [preferences, setPreferences] = useState<any>({
    escalationRules: "Auto-escalate on repeated failures",
    behaviorTone: "Professional",
    maxResponseLength: 50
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
      setSuccess("Behavior settings saved successfully")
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
      <div>
        <h1 className="text-3xl font-bold text-foreground">AI Behavior Configuration</h1>
        <p className="text-muted-foreground">Control how your AI responds to calls</p>
      </div>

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

      <Card className="bg-card border-border p-8">
        <h2 className="text-2xl font-bold text-foreground mb-6">Behavior Settings</h2>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">Escalation Rules</label>
              <select 
                value={preferences.escalationRules || "Auto-escalate on repeated failures"}
                onChange={(e) => handleChange("escalationRules", e.target.value)}
                className="w-full px-4 py-2 rounded-lg bg-input border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
              >
                <option>Auto-escalate on repeated failures</option>
                <option>Ask for confirmation before escalating</option>
                <option>Manual escalation only</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">Tone Settings</label>
              <select 
                value={preferences.behaviorTone || "Professional"}
                onChange={(e) => handleChange("behaviorTone", e.target.value)}
                className="w-full px-4 py-2 rounded-lg bg-input border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
              >
                <option>Professional</option>
                <option>Friendly</option>
                <option>Formal</option>
                <option>Casual</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-4">Maximum Response Length</label>
              <input
                type="range"
                min="10"
                max="100"
                value={preferences.maxResponseLength ?? 50}
                onChange={(e) => handleChange("maxResponseLength", Number(e.target.value))}
                className="w-full"
              />
              <div className="flex justify-between text-xs text-muted-foreground mt-2">
                <span>Short (10)</span>
                <span className="font-semibold">{preferences.maxResponseLength ?? 50} words</span>
                <span>Long (100)</span>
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
              <Button onClick={() => setPreferences((prev: any) => ({
                ...prev, 
                escalationRules: "Auto-escalate on repeated failures",
                behaviorTone: "Professional",
                maxResponseLength: 50
              }))} variant="outline" className="border-border hover:bg-card bg-transparent">
                Reset to Defaults
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
