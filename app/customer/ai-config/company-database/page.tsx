"use client"

import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react"
import { AIConfigTabs } from "@/app/customer/ai-config/components/ai-config-tabs"

export default function CompanyDatabasePage() {
  const [companyDatabaseUrl, setCompanyDatabaseUrl] = useState("")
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

        setCompanyDatabaseUrl(data.companyDatabaseUrl || "")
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
        body: JSON.stringify({ companyDatabaseUrl }),
      })

      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || "Failed to save company database URL")
      }

      setCompanyDatabaseUrl(data.companyDatabaseUrl || "")
      setSuccess("Company database URL saved successfully")
    } catch (err: any) {
      setError(err.message || "Failed to save company database URL")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Company Database</h1>
        <p className="text-muted-foreground">Add your company database URL for retrieval workflows</p>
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
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="companyDatabaseUrl" className="text-foreground">Company Database URL</Label>
              <Input
                id="companyDatabaseUrl"
                type="url"
                value={companyDatabaseUrl}
                onChange={(e) => setCompanyDatabaseUrl(e.target.value)}
                placeholder="https://your-company-db.example.com"
                className="bg-input border-border text-foreground"
              />
              <p className="text-xs text-muted-foreground">Enter a full URL. Example: https://api.company.com/vector-search</p>
            </div>

            <div className="flex gap-3">
              <Button onClick={handleSave} disabled={saving} className="bg-black text-white hover:bg-black/90">
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save URL"
                )}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
