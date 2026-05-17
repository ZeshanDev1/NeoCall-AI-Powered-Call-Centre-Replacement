"use client"

import Link from "next/link"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Input } from "@/components/ui/input"
import {
  Upload,
  FileText,
  Trash2,
  Loader2,
  CheckCircle,
  XCircle,
  AlertCircle,
  Eye,
} from "lucide-react"
import { useState, useEffect, useRef, useCallback } from "react"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Progress } from "@/components/ui/progress"

interface KnowledgeFile {
  id: string
  filename: string
  size: number
  status: "processing" | "ready" | "error"
  errorMessage?: string
  mimeType?: string
  createdAt: string
  updatedAt: string
}

interface FileDetails extends KnowledgeFile {
  fullContent?: string
}

type ApprovalStatus = "not_submitted" | "pending" | "approved" | "rejected"

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(dateString: string): string {
  const date = new Date(dateString)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMins / 60)
  const diffDays = Math.floor(diffHours / 24)

  if (diffMins < 1) return "Just now"
  if (diffMins < 60) return `${diffMins} min ago`
  if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? "s" : ""} ago`
  if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? "s" : ""} ago`
  return date.toLocaleDateString()
}

function getStatusIcon(status: string) {
  switch (status) {
    case "ready":
      return <CheckCircle className="w-4 h-4 text-green-500" />
    case "processing":
      return <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
    case "error":
      return <XCircle className="w-4 h-4 text-destructive" />
    default:
      return <AlertCircle className="w-4 h-4 text-muted-foreground" />
  }
}

function getStatusBadge(status: string) {
  const baseClasses = "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
  switch (status) {
    case "ready":
      return `${baseClasses} bg-green-500/10 text-green-500`
    case "processing":
      return `${baseClasses} bg-blue-500/10 text-blue-500`
    case "error":
      return `${baseClasses} bg-destructive/10 text-destructive`
    default:
      return `${baseClasses} bg-muted text-muted-foreground`
  }
}

export default function KnowledgeBasePage() {
  const [files, setFiles] = useState<KnowledgeFile[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isCheckingAccess, setIsCheckingAccess] = useState(true)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [deleteFileId, setDeleteFileId] = useState<string | null>(null)
  const [viewFile, setViewFile] = useState<FileDetails | null>(null)
  const [isViewOpen, setIsViewOpen] = useState(false)
  const [isLoadingDetails, setIsLoadingDetails] = useState(false)
  const [profileCompleted, setProfileCompleted] = useState(false)
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus>("not_submitted")
  const [hasActiveSubscription, setHasActiveSubscription] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const canUploadKnowledgeBase =
    profileCompleted && hasActiveSubscription && approvalStatus === "approved"
  const uploadTimeoutMs = 120000

  // Fetch files on mount
  const fetchFiles = useCallback(async () => {
    try {
      setError(null)
      const response = await fetch("/api/knowledge-base", {
        credentials: "include",
      })

      if (!response.ok) {
        if (response.status === 403) {
          setFiles([])
          return
        }

        throw new Error("Failed to fetch files")
      }

      const data = await response.json()
      setFiles(data.files)
    } catch (err: any) {
      setError(err.message || "Failed to load knowledge base")
    } finally {
      setIsLoading(false)
    }
  }, [])

  const fetchAccessStatus = useCallback(async () => {
    try {
      const [profileResponse, billingResponse] = await Promise.all([
        fetch("/api/customer/profile", {
          credentials: "include",
        }),
        fetch("/api/billing/status", {
          credentials: "include",
        }),
      ])

      if (profileResponse.ok) {
        const profileData = await profileResponse.json()
        setProfileCompleted(!!profileData?.profileCompleted)
        setApprovalStatus((profileData?.approvalStatus || "not_submitted") as ApprovalStatus)
      }

      if (billingResponse.ok) {
        const billingData = await billingResponse.json()
        setHasActiveSubscription(!!billingData?.hasActiveSubscription)
      }
    } finally {
      setIsCheckingAccess(false)
    }
  }, [])

  useEffect(() => {
    fetchFiles()
    fetchAccessStatus()
  }, [fetchFiles, fetchAccessStatus])

  // Poll for processing files
  useEffect(() => {
    const processingFiles = files.filter((f) => f.status === "processing")
    if (processingFiles.length === 0) return

    const interval = setInterval(() => {
      fetchFiles()
    }, 3000)

    return () => clearInterval(interval)
  }, [files, fetchFiles])

  // Handle file upload
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    if (!canUploadKnowledgeBase) {
      if (!profileCompleted) {
        setError("Complete your business profile before uploading knowledge base files")
      } else if (!hasActiveSubscription) {
        setError("Complete payment first by selecting a plan in Billing")
      } else {
        setError("Knowledge base upload is locked until admin approves your business profile")
      }

      if (fileInputRef.current) {
        fileInputRef.current.value = ""
      }
      return
    }

    const extension = file.name.split(".").pop()?.toLowerCase()
    const allowedExtensions = new Set(["txt", "pdf", "doc", "docx"])

    // Validate file type
    if (!extension || !allowedExtensions.has(extension)) {
      setError("Only .txt, .pdf, .doc, and .docx files are supported")
      return
    }

    // Validate file size (5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError("File size must be less than 5MB")
      return
    }

    setIsUploading(true)
    setUploadProgress(10)
    setError(null)

    try {
      const formData = new FormData()
      formData.append("file", file)

      setUploadProgress(30)

      const uploadController = new AbortController()
      const uploadTimeout = setTimeout(() => {
        uploadController.abort()
      }, uploadTimeoutMs)

      let response: Response
      try {
        response = await fetch("/api/knowledge-base", {
          method: "POST",
          credentials: "include",
          body: formData,
          signal: uploadController.signal,
        })
      } finally {
        clearTimeout(uploadTimeout)
      }

      setUploadProgress(80)

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || "Failed to upload file")
      }

      setUploadProgress(100)

      // Refresh file list
      await fetchFiles()
    } catch (err: any) {
      if (err?.name === "AbortError") {
        setError("Upload timed out after 2 minutes. Please try a smaller PDF or retry.")
      } else {
        setError(err.message || "Failed to upload file")
      }
    } finally {
      setIsUploading(false)
      setUploadProgress(0)
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = ""
      }
    }
  }

  // Handle file deletion
  const handleDelete = async (fileId: string) => {
    try {
      setError(null)
      const response = await fetch(`/api/knowledge-base/${fileId}`, {
        method: "DELETE",
        credentials: "include",
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || "Failed to delete file")
      }

      // Remove from local state
      setFiles((prev) => prev.filter((f) => f.id !== fileId))
      setDeleteFileId(null)
    } catch (err: any) {
      setError(err.message || "Failed to delete file")
    }
  }

  // View file details
  const handleViewFile = async (fileId: string) => {
    setIsLoadingDetails(true)
    setIsViewOpen(true)
    try {
      const response = await fetch(`/api/knowledge-base/${fileId}`, {
        credentials: "include",
      })

      if (!response.ok) {
        throw new Error("Failed to fetch file details")
      }

      const data = await response.json()
      setViewFile(data)
    } catch (err: any) {
      setError(err.message || "Failed to load file details")
      setIsViewOpen(false)
    } finally {
      setIsLoadingDetails(false)
    }
  }

  return (
    <div className="space-y-8">
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.pdf,.doc,.docx,text/plain,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={handleFileUpload}
        className="hidden"
        id="file-upload"
      />

      {/* Header */}
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Knowledge Base</h1>
          <p className="text-muted-foreground">
            Upload documents to train your AI assistant
          </p>
        </div>
      </div>

      {!isCheckingAccess && !canUploadKnowledgeBase && (
        <Card className="bg-secondary border-border p-4">
          <div className="space-y-3 text-sm">
            {!profileCompleted ? (
              <>
                <p className="text-foreground">
                  Complete your business profile before knowledge base upload.
                </p>
                <Button asChild variant="outline" className="bg-transparent">
                  <Link href="/customer/profile">Go to Profile</Link>
                </Button>
              </>
            ) : !hasActiveSubscription ? (
              <>
                <p className="text-foreground">
                  Select a payment option in Billing to continue.
                </p>
                <Button asChild variant="outline" className="bg-transparent">
                  <Link href="/customer/billing">Go to Billing</Link>
                </Button>
              </>
            ) : (
              <>
                <p className="text-foreground">
                  Payment is complete. Wait for admin approval to enable knowledge base upload.
                </p>
                <Button asChild variant="outline" className="bg-transparent">
                  <Link href="/customer/profile">Check Approval Status</Link>
                </Button>
              </>
            )}
          </div>
        </Card>
      )}

      {/* Upload Progress */}
      {isUploading && (
        <Card className="bg-card border-border p-4">
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Processing file...</span>
              <span className="text-muted-foreground">{uploadProgress}%</span>
            </div>
            <Progress value={uploadProgress} className="h-2" />
          </div>
        </Card>
      )}

      {/* Error Message */}
      {error && (
        <Card className="bg-destructive/10 border-destructive/20 p-4">
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setError(null)}
              className="ml-auto h-auto p-1"
            >
              <XCircle className="w-4 h-4" />
            </Button>
          </div>
        </Card>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      )}

      {/* Empty State */}
      {!isLoading && files.length === 0 && (
        <Card className="bg-card border-border p-12">
          <div className="flex flex-col items-center justify-center text-center">
            <FileText className="w-12 h-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold text-foreground mb-2">
              No files uploaded
            </h3>
            <p className="text-muted-foreground mb-4 max-w-md">
              Upload files (.txt, .pdf, .doc, .docx) to build your knowledge
              base. Your AI assistant will use this information to answer
              questions.
            </p>
            <Button
              onClick={() => fileInputRef.current?.click()}
              variant="outline"
              disabled={!canUploadKnowledgeBase}
              className="gap-2"
            >
              <Upload className="w-4 h-4" />
              Upload your first file
            </Button>
          </div>
        </Card>
      )}

      {/* Files List */}
      {!isLoading && files.length > 0 && (
        <div className="space-y-3">
          {files.map((file) => (
            <Card
              key={file.id}
              className="bg-card border-border p-6 hover:border-accent/50 transition"
            >
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-2">
                    <FileText className="w-5 h-5 text-muted-foreground shrink-0" />
                    <h3 className="text-lg font-semibold text-foreground truncate">
                      {file.filename}
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className={getStatusBadge(file.status)}>
                      {getStatusIcon(file.status)}
                      {file.status === "ready"
                        ? "Ready"
                        : file.status === "processing"
                        ? "Processing"
                        : "Error"}
                    </span>
                    <span className="text-muted-foreground">
                      {formatFileSize(file.size)}
                    </span>
                    <span className="text-muted-foreground">
                      {formatDate(file.createdAt)}
                    </span>
                  </div>
                  {file.status === "error" && file.errorMessage && (
                    <p className="text-destructive text-sm mt-2">
                      {file.errorMessage}
                    </p>
                  )}
                </div>
                <div className="flex gap-2 w-full sm:w-auto">
                  <Button size="sm" variant="outline" className="flex-1 sm:flex-none bg-transparent" onClick={() => handleViewFile(file.id)}>
                    <Eye className="w-4 h-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 sm:flex-none bg-transparent"
                    onClick={() => setDeleteFileId(file.id)}
                  >
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog
        open={!!deleteFileId}
        onOpenChange={() => setDeleteFileId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete File</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this file? This action cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteFileId && handleDelete(deleteFileId)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* File Details Sheet */}
      <Sheet open={isViewOpen} onOpenChange={(open) => {
        setIsViewOpen(open)
        if (!open) {
          setViewFile(null)
        }
      }}>
        <SheetContent
          side="right"
          overlayClassName="bg-black/30 backdrop-blur-[1px]"
          className="w-full sm:max-w-[600px] lg:max-w-[700px] p-0 border-l border-border/60 bg-linear-to-b from-card/95 to-card/90 backdrop-blur-md"
        >
          <div className="flex h-full min-h-0 flex-col">
            <SheetHeader className="sticky top-0 z-10 border-b border-border/60 bg-card/92 backdrop-blur-md px-5 py-4 pr-12">
              <SheetTitle className="text-lg font-semibold text-foreground truncate flex items-center gap-2">
                <FileText className="w-5 h-5" />
                {viewFile?.filename || "Knowledge File"}
              </SheetTitle>
              <SheetDescription>
                File details and complete content
              </SheetDescription>
            </SheetHeader>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {isLoadingDetails ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
              ) : viewFile ? (
                <>
                  {/* File Info Card */}
                  <Card className="border-border/70 bg-card p-4 shadow-sm">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Size</p>
                        <p className="mt-1 text-base font-semibold text-foreground">{formatFileSize(viewFile.size)}</p>
                      </div>
                      <div>
                        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Type</p>
                        <p className="mt-1 text-base font-semibold text-foreground">
                          {viewFile.mimeType?.startsWith('text/') ? 'Text' :
                           viewFile.mimeType === 'application/pdf' ? 'PDF' :
                           viewFile.mimeType?.includes('word') ? 'Document' : 'File'}
                        </p>
                      </div>
                      <div className="col-span-2">
                        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Created</p>
                        <p className="mt-1 text-base font-semibold text-foreground">
                          {new Date(viewFile.createdAt).toLocaleDateString()} at{" "}
                          {new Date(viewFile.createdAt).toLocaleTimeString()}
                        </p>
                      </div>
                    </div>
                  </Card>

                  {/* File Status */}
                  <Card className="border-border/70 bg-card p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Status</p>
                      <Badge
                        variant={viewFile.status === "ready" ? "default" : "secondary"}
                        className={
                          viewFile.status === "ready"
                            ? "bg-green-500/10 text-green-700 hover:bg-green-500/20"
                            : ""
                        }
                      >
                        {viewFile.status === "ready" ? "Ready" : viewFile.status}
                      </Badge>
                    </div>
                  </Card>

                  {/* File Content */}
                  <Card className="border-border/60 bg-card/80 p-4 sm:p-5 shadow-sm">
                    <div className="mb-4">
                      <p className="text-sm font-semibold text-foreground">File Content</p>
                    </div>

                    <div className="rounded-2xl border border-border/70 bg-linear-to-b from-background to-card p-3 sm:p-4">
                      {viewFile.fullContent ? (
                        <ScrollArea className="h-[400px] w-full">
                          <pre className="whitespace-pre-wrap wrap-break-word text-sm leading-relaxed font-mono bg-white p-4 rounded-lg border overflow-x-auto">
                            {viewFile.fullContent}
                          </pre>
                        </ScrollArea>
                      ) : (
                        <div className="flex flex-col items-center justify-center py-16 text-center">
                          <FileText className="w-16 h-16 text-muted-foreground mb-4" />
                          <h3 className="text-lg font-semibold text-foreground mb-2">
                            Content Not Available
                          </h3>
                          <p className="text-muted-foreground max-w-md">
                            The content of this file cannot be displayed inline.
                            This may be due to file size, format, or processing status.
                          </p>
                        </div>
                      )}
                    </div>
                  </Card>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <FileText className="w-16 h-16 text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold text-foreground mb-2">
                    File Not Found
                  </h3>
                  <p className="text-muted-foreground max-w-md">
                    The requested file could not be found or has been deleted.
                  </p>
                </div>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
