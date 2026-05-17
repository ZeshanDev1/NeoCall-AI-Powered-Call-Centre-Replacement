"use client"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { useState, useEffect } from "react"
import { AIConfigTabs } from "@/app/customer/ai-config/components/ai-config-tabs"
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react"

export default function LanguagesPage() {
  const [preferences, setPreferences] = useState<any>({
    primaryLanguage: "English",
    secondaryLanguage: "None",
    autoDetectLanguage: true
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
          // Normalize stored lowercase language values for UI display
          const normalizeDisplay = (val: any) => {
            if (!val && val !== "") return val
            const s = String(val)
            if (s.toLowerCase() === "none") return "None"
            return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
          }

          const prefs = { ...data.preferences }
          if (prefs.primaryLanguage) prefs.primaryLanguage = normalizeDisplay(prefs.primaryLanguage)
          if (prefs.secondaryLanguage) prefs.secondaryLanguage = normalizeDisplay(prefs.secondaryLanguage)

          setPreferences((prev: any) => ({ ...prev, ...prefs }))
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
      // Send language selections in lowercase to the server
      const outgoingPrefs = { ...preferences }
      if (typeof outgoingPrefs.primaryLanguage === 'string') {
        outgoingPrefs.primaryLanguage = outgoingPrefs.primaryLanguage.toLowerCase()
      }
      if (typeof outgoingPrefs.secondaryLanguage === 'string') {
        outgoingPrefs.secondaryLanguage = outgoingPrefs.secondaryLanguage.toLowerCase()
      }

      const response = await fetch("/api/customer/ai-config", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferences: outgoingPrefs }),
      })

      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || "Failed to save AI configuration")
      }

      if (data.preferences) {
        setPreferences((prev: any) => ({ ...prev, ...data.preferences }))
      }
      setSuccess("Language settings saved successfully")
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
        <h1 className="text-3xl font-bold text-foreground">Language Configuration</h1>
        <p className="text-muted-foreground">Set up language support for your AI assistant</p>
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
        <h2 className="text-2xl font-bold text-foreground mb-6">Language Settings</h2>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">Primary Language</label>
              <DropdownSelect
                value={preferences.primaryLanguage || 'English'}
                options={[
                  'English','Urdu','Arabic','Hindi','French','Spanish','Portuguese','Italian','German','Chinese','Japanese'
                ]}
                onChange={(v: string) => handleChange('primaryLanguage', v)}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">Secondary Language (Optional)</label>
              <DropdownSelect
                value={preferences.secondaryLanguage || 'None'}
                options={['None','English','Urdu','Arabic','Hindi','French','Spanish','Portuguese','Italian','German','Chinese','Japanese']}
                onChange={(v: string) => handleChange('secondaryLanguage', v)}
              />
            </div>

            <div>
              <label className="flex items-center gap-3 cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={preferences.autoDetectLanguage !== false}
                  onChange={(e) => handleChange("autoDetectLanguage", e.target.checked)}
                  className="w-4 h-4 rounded border-border" 
                />
                <span className="text-foreground text-sm">Auto-detect caller language</span>
              </label>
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
                primaryLanguage: "English",
                secondaryLanguage: "None",
                autoDetectLanguage: true
              }))} variant="outline" className="border-border hover:bg-card bg-transparent">
                Discard
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}

  // Simple dropdown that always opens downwards
  function DropdownSelect({ value, options, onChange }: { value: string; options: string[]; onChange: (v: string) => void }) {
    const [open, setOpen] = useState(false)
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          className="w-full text-left px-4 py-2 rounded-lg bg-input border border-border text-foreground flex items-center justify-between"
        >
          <span>{value}</span>
          <svg className="ml-2 h-4 w-4 text-muted-foreground" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 111.06 1.06l-4.24 4.24a.75.75 0 01-1.06 0L5.21 8.27a.75.75 0 01.02-1.06z" clipRule="evenodd" />
          </svg>
        </button>

        {open ? (
          <ul className="absolute z-50 left-0 right-0 mt-1 max-h-60 overflow-auto rounded-md bg-card border border-border shadow-lg">
            {options.map((opt) => (
              <li key={opt}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChange(opt)
                    setOpen(false)
                  }}
                  className="w-full text-left px-4 py-2 hover:bg-accent/10"
                >
                  {opt}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    )
  }
