"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Upload, Play, Square, DownloadCloud, AlertCircle, CheckCircle2, Clock, Phone, Trash2 } from "lucide-react"

type LeadStatus = "scheduled" | "rescheduled" | "completed" | "failed"
type CampaignStatus = "start" | "stop" | "complete"

interface OutboundLead {
  name: string
  email?: string
  phone: string
  reason?: string
  scheduledTime?: string
  status: LeadStatus
  errorMessage?: string
  failureReason?: string
}

interface OutboundCampaign {
  id: string
  name: string
  sourceFileName: string
  sourceStatus?: string
  status: CampaignStatus
  startedAt?: string | null
  stoppedAt?: string | null
  createdAt: string
  updatedAt: string
  totals: {
    total: number
    completed: number
    failed: number
    scheduled: number
    rescheduled: number
    progress: number
  }
  leads: OutboundLead[]
}

interface OutboundCampaignHistory {
  id: string
  campaignId: string
  filename: string
  storageUrl?: string
  status: string
  totals: {
    total: number
    completed: number
    failed: number
    scheduled: number
    rescheduled: number
    progress: number
  }
  deletedAt?: string
}

export default function OutboundCallsPage() {
  const [campaigns, setCampaigns] = useState<OutboundCampaign[]>([])
  const [histories, setHistories] = useState<OutboundCampaignHistory[]>([])
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>("")
  const [activeCampaignId, setActiveCampaignId] = useState<string>("")
  const [filePanelMode, setFilePanelMode] = useState<"view" | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)
  const [error, setError] = useState("")
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [campaignToDelete, setCampaignToDelete] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const selectedCampaign = useMemo(
    () => campaigns.find((campaign) => campaign.id === selectedCampaignId) || campaigns[0],
    [campaigns, selectedCampaignId]
  )

  const activeCampaign = useMemo(
    () => campaigns.find((campaign) => campaign.id === activeCampaignId),
    [campaigns, activeCampaignId]
  )

  const refreshCampaigns = async (nextSelectedId?: string) => {
    const response = await fetch("/api/outbound-campaign", { cache: "no-store" })
    const data = await response.json()

    if (!response.ok) {
      throw new Error(data?.error || "Failed to load campaigns")
    }

    const list: OutboundCampaign[] = Array.isArray(data?.campaigns) ? data.campaigns : []
    const historyList: OutboundCampaignHistory[] = Array.isArray(data?.histories) ? data.histories : []
    setCampaigns(list)
    setHistories(historyList)

    if (list.length === 0) {
      setSelectedCampaignId("")
      setActiveCampaignId("")
      setFilePanelMode(null)
      return
    }

    if (nextSelectedId && list.some((item) => item.id === nextSelectedId)) {
      setSelectedCampaignId(nextSelectedId)
      setActiveCampaignId(nextSelectedId)
      setFilePanelMode("view")
      return
    }

    if (selectedCampaignId && list.some((item) => item.id === selectedCampaignId)) {
      setActiveCampaignId(selectedCampaignId)
      setFilePanelMode("view")
      return
    }

    setSelectedCampaignId(list[0].id)
    setActiveCampaignId(list[0].id)
    setFilePanelMode("view")
  }

  useEffect(() => {
    refreshCampaigns().catch((err) => {
      setError(err.message || "Failed to load campaigns")
    })
  }, [])

  useEffect(() => {
    const interval = setInterval(() => {
      refreshCampaigns().catch(() => {
        // Keep the current campaign data visible if a refresh fails.
      })
    }, 15000)

    return () => clearInterval(interval)
  }, [selectedCampaignId])

  const handleFileUpload = async (file: File) => {
    setError("")
    setIsUploading(true)

    try {
      const formData = new FormData()
      formData.append("file", file)

      const response = await fetch("/api/outbound-campaign", {
        method: "POST",
        body: formData,
      })

      const data = await response.json()
      if (!response.ok) {
        throw new Error(data?.error || "Upload failed")
      }

      const newId = String(data?.campaign?.id || "")
      await refreshCampaigns(newId)
      setActiveCampaignId(newId)
      setFilePanelMode("view")
    } catch (err: any) {
      setError(err?.message || "Failed to upload campaign file")
    } finally {
      setIsUploading(false)
    }
  }

  const openFilePanel = (campaignId: string) => {
    setSelectedCampaignId(campaignId)
    setActiveCampaignId(campaignId)
    setFilePanelMode("view")
  }

  const openDeleteDialog = (campaignId: string) => {
    setCampaignToDelete(campaignId)
    setDeleteDialogOpen(true)
  }

  const handleDeleteCampaign = async () => {
    if (!campaignToDelete) return

    const campaignData = campaigns.find((campaign) => campaign.id === campaignToDelete)
    const fileName = campaignData?.sourceFileName || campaignData?.name || "this campaign"

    setError("")
    setIsUpdating(true)
    setDeleteDialogOpen(false)

    try {
      const response = await fetch(`/api/outbound-campaign/${campaignToDelete}`, {
        method: "DELETE",
      })

      const data = await response.json()
      if (!response.ok) {
        throw new Error(data?.error || "Failed to delete campaign")
      }

      if (activeCampaignId === campaignToDelete) {
        setActiveCampaignId("")
        setFilePanelMode(null)
      }

      await refreshCampaigns()
    } catch (err: any) {
      setError(err?.message || "Failed to delete campaign")
    } finally {
      setIsUpdating(false)
      setCampaignToDelete(null)
    }
  }

  const handleCampaignAction = async (action: "start" | "stop" | "complete") => {
    if (!selectedCampaign?.id) return

    setError("")
    setIsUpdating(true)

    try {
      const response = await fetch(`/api/outbound-campaign/${selectedCampaign.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      })

      const data = await response.json()
      if (!response.ok) {
        throw new Error(data?.error || `Failed to ${action} campaign`)
      }

      await refreshCampaigns(selectedCampaign.id)
    } catch (err: any) {
      setError(err?.message || `Failed to ${action} campaign`)
    } finally {
      setIsUpdating(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) {
      void handleFileUpload(file)
    }
  }

  const downloadTemplate = () => {
    const csv = [
      "phone_number,first_name,last_name,email,call_purpose,language,timezone,scheduled_time,max_attempts,agent_notes",
      "+923001234567,Ahmed,Khan,ahmed@example.com,payment_reminder,ur,Asia/Karachi,2025-05-10T14:30:00,3,\"Customer has overdue invoice of PKR 5500. Deadline May 15. Offer extension till May 20 if needed.\"",
      "+923451234567,Sara,Malik,sara@example.com,appointment,en,Asia/Karachi,2025-05-10T15:00:00,2,\"Appointment with Dr. Ayesha Khan on May 12 at 3 PM. Ask for confirmation.\"",
      "+923111234567,Bilal,Ahmed,bilal@example.com,survey,en,Asia/Karachi,2025-05-10T16:00:00,3,\"Ask satisfaction, issues, and recommendation feedback.\"",
      "+923331234567,Zara,Sheikh,zara@example.com,sales_followup,ur,Asia/Karachi,2025-05-11T10:00:00,3,\"Follow up for NeoCall Pro Plan. Mention 20% discount till May 15.\"",
      "+923001111111,Omar,Siddiqui,omar@example.com,payment_reminder,en,Asia/Karachi,2025-05-11T11:30:00,2,\"Overdue PKR 12000. Ask payment before May 14. Escalate if disputed.\"",
    ].join("\n")

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = "outbound-campaign-template.csv"
    document.body.appendChild(link)
    link.click()
    link.remove()
  }

  const failedLeads = selectedCampaign?.leads?.filter((lead) => lead.status === "failed") || []
  const rescheduledLeads = selectedCampaign?.leads?.filter((lead) => lead.status === "rescheduled") || []

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Outbound Campaign</h1>
        <p className="text-muted-foreground">Manage outbound campaigns separately from AI configuration.</p>
      </div>

      {error && (
        <Card className="bg-red-400/10 border-red-500/40 p-4 text-sm text-red-200">{error}</Card>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) {
            void handleFileUpload(file)
          }
          e.currentTarget.value = ""
        }}
      />

      {campaigns.length === 0 ? (
        <Card className="bg-card border-border p-8">
          <h2 className="text-xl font-semibold text-foreground mb-4">Upload Campaign CSV</h2>

          <div
            onDragOver={(e) => {
              e.preventDefault()
              setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-lg p-10 text-center transition cursor-pointer ${
              isDragging ? "border-accent bg-accent/5" : "border-border hover:border-accent/50"
            }`}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-foreground font-medium mb-1">
              {isUploading ? "Uploading campaign..." : "Drag and drop your CSV file here"}
            </p>
            <p className="text-muted-foreground text-sm mb-4">or click to browse</p>
            <Button variant="outline" className="border-border hover:bg-card bg-transparent" disabled={isUploading}>
              {isUploading ? "Uploading..." : "Select CSV"}
            </Button>
          </div>

          <div className="mt-6 p-4 bg-card/50 border border-border rounded-lg flex items-center justify-between">
            <div>
              <p className="text-foreground text-sm font-medium">Need a template?</p>
              <p className="text-muted-foreground text-xs">Download sample CSV format</p>
            </div>
            <Button size="sm" variant="outline" className="border-border hover:bg-card gap-2 bg-transparent" onClick={downloadTemplate}>
              <DownloadCloud className="w-4 h-4" />
              Download Template
            </Button>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {campaigns.map((campaign) => (
            <div key={campaign.id} className="space-y-6">
              {/* Campaign Status Card - Modern Display */}
              <Card className="bg-linear-to-br from-accent/10 to-accent/5 border-accent/30 p-8">
                <div className="space-y-6">
                  <div className="space-y-2">
                    <h2 className="text-3xl font-bold text-foreground">{campaign.sourceFileName || campaign.name}</h2>
                    <p className="text-muted-foreground">{campaign.totals.total} total leads</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <Stat label="Total Calls" value={campaign.totals.total.toString()} icon={<Phone className="w-5 h-5" />} />
                    <Stat label="Completed" value={campaign.totals.completed.toString()} icon={<CheckCircle2 className="w-5 h-5 text-green-400" />} />
                    <Stat label="Failed" value={campaign.totals.failed.toString()} icon={<AlertCircle className="w-5 h-5 text-red-400" />} />
                    <Stat label="Scheduled" value={campaign.totals.scheduled.toString()} icon={<Clock className="w-5 h-5 text-blue-400" />} />
                    <Stat label="Rescheduled" value={campaign.totals.rescheduled.toString()} icon={<Clock className="w-5 h-5 text-amber-400" />} />
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-foreground">Campaign Progress</p>
                      <p className="text-sm font-semibold text-accent">{campaign.totals.progress}%</p>
                    </div>
                    <div className="w-full bg-card/50 border border-border rounded-full h-3 overflow-hidden">
                      <div className="bg-accent h-full rounded-full transition-all duration-500" style={{ width: `${campaign.totals.progress}%` }} />
                    </div>
                  </div>

                  <div className="pt-4 border-t border-accent/20">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <p className="text-sm font-medium text-foreground mb-1">Campaign Status</p>
                        <p className="text-xs text-muted-foreground">Current: <span className="font-semibold capitalize text-accent">{campaign.status}</span></p>
                      </div>
                      <div className={`px-4 py-2 rounded-full text-sm font-semibold ${
                        campaign.status === 'start' 
                          ? 'bg-green-500/20 text-green-600 border border-green-500/30' 
                          : 'bg-slate-500/20 text-slate-600 border border-slate-500/30'
                      }`}>
                        {campaign.status === 'start' ? '● Running' : '● Stopped'}
                      </div>
                    </div>

                    <div className="flex gap-3 mt-6">
                      {(() => {
                        const sourceStatus = String(campaign.sourceStatus || campaign.status || "").toLowerCase()
                        const startLabel =
                          sourceStatus === "completed" || sourceStatus === "complete"
                            ? "Restart Campaign"
                            : sourceStatus === "stopped" || sourceStatus === "stop" || sourceStatus === "paused"
                            ? "Resume Campaign"
                            : "Start Campaign"

                        return (
                      <Button
                        onClick={() => void handleCampaignAction("start")}
                        disabled={isUpdating || campaign.status === "start"}
                        className="bg-black text-white hover:bg-black/90 gap-2 flex-1"
                      >
                        <Play className="w-4 h-4" />
                        {startLabel}
                      </Button>
                        )
                      })()}
                      <Button
                        onClick={() => void handleCampaignAction("stop")}
                        disabled={isUpdating || campaign.status !== "start"}
                        variant="outline"
                        className="border-border hover:bg-card gap-2 bg-transparent flex-1"
                      >
                        <Square className="w-4 h-4" />
                        Stop Campaign
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>

              {/* File Management Card */}
              <Card className="bg-card border-border p-6">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <h3 className="text-lg font-semibold text-foreground">Campaign File</h3>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openFilePanel(campaign.id)}
                      disabled={isUpdating}
                    >
                      View Entries
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openDeleteDialog(campaign.id)}
                      disabled={isUpdating}
                      title="Delete file"
                    >
                      <Trash2 className="w-4 h-4 text-red-400" />
                    </Button>
                  </div>
                </div>

                <div className="p-4 bg-card/50 border border-border rounded-lg">
                  <p className="text-sm font-medium text-foreground mb-1">{campaign.sourceFileName || campaign.name}</p>
                  <p className="text-xs text-muted-foreground">Uploaded on {new Date(campaign.createdAt).toLocaleDateString()}</p>
                </div>
              </Card>

              {/* File Editor Panel */}
              {activeCampaignId === campaign.id && filePanelMode && (
                <Card className="bg-card border-border p-6">
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div>
                      <h3 className="text-lg font-semibold text-foreground">Campaign Entries</h3>
                      <p className="text-xs text-muted-foreground mt-1">
                        {campaign.sourceFileName || campaign.name}
                      </p>
                    </div>
                  </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-full">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left py-3 px-4 font-medium text-muted-foreground">Name</th>
                      <th className="text-left py-3 px-4 font-medium text-muted-foreground">Phone</th>
                      <th className="text-left py-3 px-4 font-medium text-muted-foreground">Reason</th>
                      <th className="text-left py-3 px-4 font-medium text-muted-foreground">Scheduled Time</th>
                      <th className="text-left py-3 px-4 font-medium text-muted-foreground">Status</th>
                      <th className="text-left py-3 px-4 font-medium text-muted-foreground">Failure Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {campaign.leads.map((lead, index) => (
                      <tr key={`${lead.phone}-${index}`} className="border-b border-border hover:bg-card/50 transition">
                        <td className="py-2 px-3">
                          <span className="text-sm text-foreground">{lead.name}</span>
                        </td>
                        <td className="py-2 px-3">
                          <span className="text-sm text-muted-foreground">{lead.phone}</span>
                        </td>
                        <td className="py-2 px-3">
                          <span className="text-sm text-muted-foreground">{lead.reason || "-"}</span>
                        </td>
                        <td className="py-2 px-3">
                          <span className="text-sm text-muted-foreground">{lead.scheduledTime || "-"}</span>
                        </td>
                        <td className="py-4 px-4">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ${
                              lead.status === "completed"
                                ? "bg-green-500/15 text-green-600"
                                : lead.status === "failed"
                                ? "bg-red-500/15 text-red-600"
                                : lead.status === "rescheduled"
                                ? "bg-amber-500/15 text-amber-600"
                                : "bg-blue-500/15 text-blue-600"
                            }`}
                          >
                            {lead.status}
                          </span>
                        </td>
                        <td className="py-4 px-4">
                          <span className="text-sm text-muted-foreground">{lead.failureReason || lead.errorMessage || "-"}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
                </Card>
              )}
            </div>
          ))}
        </div>
      )}

      {failedLeads.length > 0 && (
        <Card className="bg-card border-border p-6">
          <div className="flex items-center gap-2 mb-4">
            <AlertCircle className="w-5 h-5 text-red-400" />
            <h2 className="text-lg font-semibold text-foreground">Error Log</h2>
          </div>
          <div className="space-y-2">
            {failedLeads.map((lead, index) => (
              <div key={`${lead.phone}-${index}`} className="p-3 bg-red-400/10 border border-red-400/30 rounded-lg text-sm">
                <p className="text-foreground font-medium">
                  {lead.name} ({lead.phone})
                </p>
                <p className="text-muted-foreground text-xs">{lead.errorMessage || "Call failed"}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {rescheduledLeads.length > 0 && (
        <Card className="bg-card border-border p-6">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg font-semibold text-foreground">Rescheduled Leads</h2>
          </div>
          <div className="space-y-2">
            {rescheduledLeads.map((lead, index) => (
              <div key={`${lead.phone}-${index}`} className="p-3 bg-amber-400/10 border border-amber-400/30 rounded-lg text-sm">
                <p className="text-foreground font-medium">
                  {lead.name} ({lead.phone})
                </p>
                <p className="text-muted-foreground text-xs">{lead.failureReason || lead.errorMessage || "Rescheduled for another attempt"}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {histories.length > 0 && (
        <Card className="bg-card border-border/70 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-lg font-semibold text-foreground">Campaign History</h2>
              <p className="text-xs text-muted-foreground">Recently deleted campaigns</p>
            </div>
            <span className="text-xs font-semibold text-muted-foreground">{histories.length} deleted</span>
          </div>
          <div className="space-y-4">
            {histories.map((history) => (
              <div key={history.id} className="rounded-xl border border-border/70 bg-card/60 p-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-foreground">{history.filename || 'Deleted Campaign'}</p>
                    <p className="text-xs text-muted-foreground">
                      Deleted {history.deletedAt ? new Date(history.deletedAt).toLocaleString() : 'recently'}
                    </p>
                  </div>
                  <span className="rounded-full border border-black/10 bg-black/5 px-2.5 py-1 text-[11px] font-semibold text-foreground">
                    Deleted
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                  <div className="rounded-md border border-border/40 bg-background px-3 py-2">
                    <p className="text-muted-foreground">Total</p>
                    <p className="font-semibold text-foreground">{history.totals?.total ?? 0}</p>
                  </div>
                  <div className="rounded-md border border-border/40 bg-background px-3 py-2">
                    <p className="text-muted-foreground">Completed</p>
                    <p className="font-semibold text-foreground">{history.totals?.completed ?? 0}</p>
                  </div>
                  <div className="rounded-md border border-border/40 bg-background px-3 py-2">
                    <p className="text-muted-foreground">Failed</p>
                    <p className="font-semibold text-foreground">{history.totals?.failed ?? 0}</p>
                  </div>
                  <div className="rounded-md border border-border/40 bg-background px-3 py-2">
                    <p className="text-muted-foreground">Rescheduled</p>
                    <p className="font-semibold text-foreground">{history.totals?.rescheduled ?? 0}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Campaign</AlertDialogTitle>
            <AlertDialogDescription>
              {campaigns.find((c) => c.id === campaignToDelete)?.sourceFileName || campaigns.find((c) => c.id === campaignToDelete)?.name || "This campaign"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="text-sm text-muted-foreground">
            This action cannot be undone. The campaign file and all associated data will be permanently deleted.
          </div>
          <div className="flex gap-3 justify-end">
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteCampaign}
              disabled={isUpdating}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isUpdating ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  )
}

function Stat({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="bg-card/50 border border-border rounded-lg p-4">
      <div className="flex items-center gap-2 mb-2">
        {icon}
        <p className="text-muted-foreground text-xs font-medium">{label}</p>
      </div>
      <p className="text-2xl font-bold text-foreground">{value}</p>
    </div>
  )
}
