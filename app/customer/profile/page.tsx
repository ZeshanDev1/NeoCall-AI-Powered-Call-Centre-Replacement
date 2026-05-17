"use client"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { AlertCircle, CheckCircle2, Loader2, Trash2, Copy, RefreshCw } from "lucide-react"
import { useEffect, useMemo, useState } from "react"

type ApprovalStatus = "not_submitted" | "pending" | "approved" | "rejected"

interface ProfileForm {
  businessName: string
  businessType: string
  industry: string
  description: string
  website: string
  phone: string
  address: string
}

const initialForm: ProfileForm = {
  businessName: "",
  businessType: "",
  industry: "",
  description: "",
  website: "",
  phone: "",
  address: "",
}

export default function ProfilePage() {
  const [form, setForm] = useState<ProfileForm>(initialForm)
  const [loading, setLoading] = useState(true)
  const [billingLoading, setBillingLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [hasActiveSubscription, setHasActiveSubscription] = useState(false)
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus>("not_submitted")
  const [approvalNote, setApprovalNote] = useState("")
  const [neoCallPhoneNumber, setNeoCallPhoneNumber] = useState("")
  const [copiedNumber, setCopiedNumber] = useState(false)
  const [showApprovalCelebration, setShowApprovalCelebration] = useState(false)
  const [knowledgeBaseCount, setKnowledgeBaseCount] = useState<number | null>(null)

  const profileCompleted = useMemo(() => {
    return Object.values(form).every((value) => value.trim().length > 0)
  }, [form])

  const loadProfile = async (showSuccess = false) => {
    try {
      setError("")
      const response = await fetch("/api/customer/profile", {
        credentials: "include",
      })

      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || "Failed to load profile")
      }

      setForm({
        businessName: data.profile?.businessName || "",
        businessType: data.profile?.businessType || "",
        industry: data.profile?.industry || "",
        description: data.profile?.description || "",
        website: data.profile?.website || "",
        phone: data.profile?.phone || "",
        address: data.profile?.address || "",
      })
      setApprovalStatus((data.approvalStatus || "not_submitted") as ApprovalStatus)
      setApprovalNote(data.approvalNote || "")
      setNeoCallPhoneNumber(data.neoCallPhoneNumber || "")
      setIsEditing((data.approvalStatus || "not_submitted") !== "approved")

      if (showSuccess) {
        setSuccess("Profile refreshed successfully")
      }
    } catch (err: any) {
      setError(err.message || "Failed to load profile")
    } finally {
      setLoading(false)
    }
  }

  const loadBillingStatus = async () => {
    try {
      const response = await fetch("/api/billing/status", {
        credentials: "include",
      })

      if (!response.ok) {
        setHasActiveSubscription(false)
        return
      }

      const data = await response.json()
      setHasActiveSubscription(!!data?.hasActiveSubscription)
    } catch {
      setHasActiveSubscription(false)
    } finally {
      setBillingLoading(false)
    }
  }

  useEffect(() => {
    loadProfile()
    loadBillingStatus()
  }, [])

  useEffect(() => {
    if (approvalStatus !== "approved") {
      setShowApprovalCelebration(false)
      return
    }

    const hidden = window.localStorage.getItem("neocall_profile_celebration_dismissed")
    setShowApprovalCelebration(hidden !== "1")
  }, [approvalStatus])

  useEffect(() => {
    const loadKnowledgeBaseState = async () => {
      if (approvalStatus !== "approved" || !hasActiveSubscription) {
        setKnowledgeBaseCount(0)
        return
      }

      try {
        const response = await fetch("/api/knowledge-base", {
          credentials: "include",
        })

        if (!response.ok) {
          setKnowledgeBaseCount(0)
          return
        }

        const data = await response.json()
        setKnowledgeBaseCount(Array.isArray(data?.files) ? data.files.length : 0)
      } catch {
        setKnowledgeBaseCount(0)
      }
    }

    void loadKnowledgeBaseState()
  }, [approvalStatus, hasActiveSubscription])

  const handleChange = (field: keyof ProfileForm, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  const handleSaveProfile = async (): Promise<ApprovalStatus | null> => {
    setSaving(true)
    setError("")
    setSuccess("")

    try {
      const response = await fetch("/api/customer/profile", {
        method: "PUT",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      })

      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || "Failed to save profile")
      }

      const nextStatus = (data.approvalStatus || "not_submitted") as ApprovalStatus
      setApprovalStatus(nextStatus)
      setSuccess(data.message || "Profile saved successfully")

      if (nextStatus === "approved") {
        setIsEditing(false)
      } else if (nextStatus === "pending") {
        setIsEditing(false)
      }

      return nextStatus
    } catch (err: any) {
      setError(err.message || "Failed to save profile")
      return null
    } finally {
      setSaving(false)
    }
  }

  const handleRequestApproval = async () => {
    if (!profileCompleted) {
      setError("Complete your business profile before selecting payment")
      return
    }

    if (!hasActiveSubscription) {
      setError("Complete payment first by selecting a plan in Billing")
      return
    }

    setSubmitting(true)
    setError("")
    setSuccess("")

    try {
      const nextStatus = await handleSaveProfile()
      if (!nextStatus) {
        return
      }

      if (nextStatus === "approved") {
        setSuccess("Profile approved. Knowledge base upload is enabled.")
        return
      }

      if (nextStatus === "pending") {
        setSuccess("Payment completed. Waiting for admin approval.")
        return
      }

      const response = await fetch("/api/customer/profile/request-approval", {
        method: "POST",
        credentials: "include",
      })

      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || "Failed to request approval")
      }

      setApprovalStatus("pending")
      setSuccess("Payment completed. Waiting for admin approval.")
    } catch (err: any) {
      setError(err.message || "Failed to request approval")
    } finally {
      setSubmitting(false)
    }
  }

  const handleCopyNumber = async () => {
    if (!neoCallPhoneNumber) {
      return
    }

    try {
      await navigator.clipboard.writeText(neoCallPhoneNumber)
      setCopiedNumber(true)
      setTimeout(() => setCopiedNumber(false), 1500)
    } catch {
      setError("Failed to copy number")
    }
  }

  const handleDeleteBusiness = async () => {
    if (!window.confirm("Are you sure you want to delete your business? This action cannot be undone.")) {
      return
    }

    try {
      setError("")
      const response = await fetch("/api/customer/profile", {
        method: "DELETE",
        credentials: "include",
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || "Failed to delete business")
      }

      // Reset form and status
      setForm(initialForm)
      setApprovalStatus("not_submitted")
      setNeoCallPhoneNumber("")
      setSuccess("Business deleted successfully")
    } catch (err: any) {
      setError(err.message || "Failed to delete business")
    }
  }

  const requestButtonDisabled = loading || billingLoading || saving || submitting
  const profileStepDone = profileCompleted
  const isApproved = approvalStatus === "approved"

  const profileFields = [
    { label: "Business Name", value: form.businessName },
    { label: "Business Type", value: form.businessType },
    { label: "Industry", value: form.industry },
    { label: "Website", value: form.website },
    { label: "Phone", value: form.phone },
    { label: "Address", value: form.address },
  ]

  const statusContent =
    approvalStatus === "approved"
      ? {
          title: "Approved",
          classes: "bg-green-500/10 text-green-600 border border-green-500/20",
        }
      : approvalStatus === "pending"
      ? {
          title: "Pending",
          classes: "bg-blue-500/10 text-blue-600 border border-blue-500/20",
        }
      : {
          title: "Not Submitted",
          classes: "bg-secondary text-foreground border border-border",
        }

  const dismissCelebration = () => {
    window.localStorage.setItem("neocall_profile_celebration_dismissed", "1")
    setShowApprovalCelebration(false)
  }

  return (
    <div className="w-full max-w-none space-y-6 pb-8">
      {error && (
        <Card className="bg-destructive/10 border-destructive/20 p-4">
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
        </Card>
      )}

      {success && (
        <Card className="bg-green-500/10 border-green-500/20 p-4">
          <div className="flex items-center gap-2 text-green-600">
            <CheckCircle2 className="w-4 h-4" />
            <span>{success}</span>
          </div>
        </Card>
      )}

      {/* APPROVED STATE */}
      {isApproved && (
        <>
          {/* Top Congratulations Card (prominent) */}
          <Card className="rounded-[1.75rem] border-border/70 bg-card/90 p-6 sm:p-8 shadow-sm">
            <div className="flex flex-col items-start gap-4">
              <div className="w-full text-left">
                <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-0">Congratulations! Your Business is Approved 🎉</h1>
              </div>

              {neoCallPhoneNumber ? (
                <div className="w-full flex flex-col items-start gap-3 mt-2">
                  <p className="text-sm font-medium text-muted-foreground">Allotted Number</p>
                  <div className="flex items-center gap-3">
                    <p className="text-2xl md:text-3xl font-semibold text-foreground">{neoCallPhoneNumber}</p>
                    <Button onClick={handleCopyNumber} variant="outline" className="h-9 w-9 rounded-full">
                      {copiedNumber ? <span className="text-sm">Copied</span> : <Copy className="w-4 h-4" />}
                    </Button>
                    <Button onClick={() => loadProfile(true)} variant="outline" className="h-9 w-9 rounded-full" title="Refresh">
                      <RefreshCw className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          </Card>

          {/* Business Info Display */}
          <Card className="rounded-[1.75rem] border-border/70 bg-card/90 p-6 sm:p-8 shadow-sm">
            <h2 className="text-xl font-semibold text-foreground mb-6">Registered Business Information</h2>
            
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {profileFields.map((field) => (
                  <div key={field.label} className="space-y-2">
                    <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">{field.label}</p>
                    <p className="text-base font-medium text-foreground">{field.value || "—"}</p>
                  </div>
                ))}
              </div>

              <div className="space-y-2 pt-4 border-t border-border/70">
                <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">Description</p>
                <p className="text-base text-foreground leading-relaxed">{form.description || "—"}</p>
              </div>
            </div>
          </Card>

          {/* Delete Business Option */}
          <Card className="rounded-[1.75rem] border-border/70 bg-card/90 p-6 sm:p-8 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-foreground">Delete Business</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  Permanently remove your business profile and all associated data.
                </p>
              </div>
              <div className="sm:ml-4">
                <Button onClick={handleDeleteBusiness} variant="destructive" className="shrink-0">
                  <Trash2 className="w-4 h-4 mr-2" />
                  Delete Business
                </Button>
              </div>
            </div>
          </Card>
        </>
      )}

      {/* NOT APPROVED STATE - REGISTRATION FORM */}
      {!isApproved && (
        <Card className="rounded-[1.75rem] border-border/70 bg-card p-6 sm:p-8">
          <div className="mb-8">
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-2">Register Your Business</h1>
            <p className="text-sm text-muted-foreground">
              Fill in your business details to get started. All fields are required.
            </p>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                await handleSaveProfile()
              }}
              className="space-y-6"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="businessName" className="text-sm font-medium">
                    Business Name *
                  </Label>
                  <Input
                    id="businessName"
                    value={form.businessName}
                    onChange={(e) => handleChange("businessName", e.target.value)}
                    placeholder="Your Business Name"
                    className="border-border/70 bg-background"
                    disabled={saving}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="businessType" className="text-sm font-medium">
                    Business Type *
                  </Label>
                  <Input
                    id="businessType"
                    value={form.businessType}
                    onChange={(e) => handleChange("businessType", e.target.value)}
                    placeholder="e.g., Sole Proprietor, LLC"
                    className="border-border/70 bg-background"
                    disabled={saving}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="industry" className="text-sm font-medium">
                    Industry *
                  </Label>
                  <Input
                    id="industry"
                    value={form.industry}
                    onChange={(e) => handleChange("industry", e.target.value)}
                    placeholder="e.g., E-commerce, Healthcare"
                    className="border-border/70 bg-background"
                    disabled={saving}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="website" className="text-sm font-medium">
                    Website *
                  </Label>
                  <Input
                    id="website"
                    value={form.website}
                    onChange={(e) => handleChange("website", e.target.value)}
                    placeholder="https://yourwebsite.com"
                    className="border-border/70 bg-background"
                    disabled={saving}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="phone" className="text-sm font-medium">
                    Phone *
                  </Label>
                  <Input
                    id="phone"
                    value={form.phone}
                    onChange={(e) => handleChange("phone", e.target.value)}
                    placeholder="+1 (555) 123-4567"
                    className="border-border/70 bg-background"
                    disabled={saving}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="address" className="text-sm font-medium">
                    Address *
                  </Label>
                  <Input
                    id="address"
                    value={form.address}
                    onChange={(e) => handleChange("address", e.target.value)}
                    placeholder="Business Address"
                    className="border-border/70 bg-background"
                    disabled={saving}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description" className="text-sm font-medium">
                  Business Description *
                </Label>
                <Textarea
                  id="description"
                  value={form.description}
                  onChange={(e) => handleChange("description", e.target.value)}
                  placeholder="Tell us about your business..."
                  rows={4}
                  className="border-border/70 bg-background resize-none"
                  disabled={saving}
                />
              </div>

              <Button
                type="submit"
                disabled={saving || !profileCompleted}
                className="w-full bg-black text-white hover:bg-black/90 py-2 sm:py-3"
              >
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Business Information"
                )}
              </Button>
            </form>
          )}
        </Card>
      )}
    </div>
  )
}
