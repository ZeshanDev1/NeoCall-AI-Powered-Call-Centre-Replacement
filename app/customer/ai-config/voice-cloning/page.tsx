"use client"

import { useState, useRef, useEffect } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { AlertCircle, CheckCircle2, Loader2, Trash2, Upload } from "lucide-react"
import { AIConfigTabs } from "@/app/customer/ai-config/components/ai-config-tabs"

interface VoiceFile {
  fileName: string
  fileSize: string
  duration: string
  channels: string
  uploadedAt: string
}

export default function VoiceCloningPage() {
  const [voiceFile, setVoiceFile] = useState<VoiceFile | null>(null)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const fileInputRef = useRef<HTMLInputElement>(null)
  const audioContextRef = useRef<AudioContext | null>(null)

  // Load existing voice file info on mount
  useEffect(() => {
    const loadVoiceFileInfo = async () => {
      try {
        setError("")
        const response = await fetch("/api/customer/ai-config/voice-cloning", {
          credentials: "include",
        })

        const data = await response.json()

        if (response.ok && data.voiceFile) {
          setVoiceFile({
            fileName: data.voiceFile.fileName,
            fileSize: data.voiceFile.fileSize || "Unknown",
            duration: data.voiceFile.duration || "Unknown",
            channels: data.voiceFile.channels || "Unknown",
            uploadedAt: data.voiceFile.uploadedAt || "Unknown",
          })
        }
      } catch (err: any) {
        console.error("Error loading voice file info:", err)
      } finally {
        setLoading(false)
      }
    }

    loadVoiceFileInfo()
  }, [])

  const initAudioContext = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)()
    }
    return audioContextRef.current
  }

  const validateAudioFile = async (file: File): Promise<{ valid: boolean; error?: string; duration?: number; channels?: number }> => {
    // Check file type
    if (file.type !== "audio/wav" && !file.name.endsWith(".wav")) {
      return { valid: false, error: "Only .WAV files are allowed" }
    }

    // Check file size (max 100MB)
    if (file.size > 100 * 1024 * 1024) {
      return { valid: false, error: "File size must not exceed 100MB" }
    }

    try {
      const audioContext = initAudioContext()
      const arrayBuffer = await file.arrayBuffer()
      const audioBuffer = await audioContext.decodeAudioData(arrayBuffer)

      const duration = audioBuffer.duration
      const channels = audioBuffer.numberOfChannels

      // Check duration (30 seconds to 5 minutes)
      if (duration < 30) {
        return { valid: false, error: "Voice file must be at least 30 seconds long", duration, channels }
      }

      if (duration > 300) {
        return { valid: false, error: "Voice file must not exceed 5 minutes", duration, channels }
      }

      // Check if mono (1 channel)
      if (channels !== 1) {
        return { valid: false, error: `Voice file must be mono (1 channel). Your file has ${channels} channels`, duration, channels }
      }

      return { valid: true, duration, channels }
    } catch (err: any) {
      return { valid: false, error: "Failed to read audio file. Please ensure it's a valid WAV file" }
    }
  }

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    setError("")
    setSuccess("")
    setUploading(true)

    try {
      // Basic file validation first
      if (file.type !== "audio/wav" && !file.name.endsWith(".wav")) {
        setError("Only .WAV files are allowed")
        setUploading(false)
        return
      }

      if (file.size > 100 * 1024 * 1024) {
        setError("File size must not exceed 100MB")
        setUploading(false)
        return
      }

      // Skip client-side audio validation for now - let server handle it
      // const validation = await validateAudioFile(file)
      // if (!validation.valid) {
      //   setError(validation.error || "Invalid audio file")
      //   setUploading(false)
      //   return
      // }

      // Upload file
      const formData = new FormData()
      formData.append("file", file)

      const response = await fetch("/api/customer/ai-config/voice-cloning", {
        method: "POST",
        body: formData,
        credentials: "include",
      })

      console.log('Upload response status:', response.status)
      console.log('Upload response headers:', Object.fromEntries(response.headers.entries()))

      // Check if response is actually JSON
      const contentType = response.headers.get("content-type")
      console.log('Content-Type:', contentType)

      if (!contentType || !contentType.includes("application/json")) {
        const text = await response.text()
        console.error("Non-JSON response:", text)
        setError(`Server error: ${text || 'Invalid response format'}. Please try again.`)
        setUploading(false)
        return
      }

      const data = await response.json()
      console.log('Response data:', data)

      if (!response.ok) {
        setError(data.error || "Failed to upload voice file")
        setUploading(false)
        return
      }

      setVoiceFile({
        fileName: data.voiceFile.fileName,
        fileSize: data.voiceFile.fileSize,
        duration: data.voiceFile.duration,
        channels: data.voiceFile.channels,
        uploadedAt: data.voiceFile.uploadedAt,
      })
      setSuccess(data.message || "Voice file uploaded successfully!")

      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = ""
      }
    } catch (err: any) {
      console.error("Upload error:", err)
      setError(err.message || "Failed to upload voice file")
    } finally {
      setUploading(false)
    }
  }

  const handleDeleteVoiceFile = async () => {
    if (!confirm("Are you sure you want to delete this voice file?")) return

    setError("")
    setSuccess("")
    setUploading(true)

    try {
      const response = await fetch("/api/customer/ai-config/voice-cloning", {
        method: "DELETE",
        credentials: "include",
      })

      const data = await response.json()

      if (!response.ok) {
        setError(data.error || "Failed to delete voice file")
        return
      }

      setVoiceFile(null)
      setSuccess("Voice file deleted successfully")
    } catch (err: any) {
      setError(err.message || "Failed to delete voice file")
    } finally {
      setUploading(false)
    }
  }

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes"
    const k = 1024
    const sizes = ["Bytes", "KB", "MB"]
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + " " + sizes[i]
  }

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.round(seconds % 60)
    return `${mins}m ${secs}s`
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

      {/* Error Alert */}
      {error && (
        <Card className="border-destructive/20 bg-destructive/10 p-4">
          <div className="flex items-center gap-2 text-destructive text-sm">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        </Card>
      )}

      {/* Success Alert */}
      {success && (
        <Card className="border-green-500/20 bg-green-500/10 p-4">
          <div className="flex items-center gap-2 text-green-600 dark:text-green-400 text-sm">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        </Card>
      )}

      {/* Voice Cloning Section */}
      <Card className="bg-card border-border p-8">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-foreground mb-2">Voice Cloning</h2>
          <p className="text-muted-foreground text-sm">Upload a WAV file to clone your voice for AI responses</p>
        </div>

        {/* Requirements */}
        <div className="mb-6 p-4 bg-card border border-border rounded-lg">
          <h3 className="font-semibold text-foreground mb-3">File Requirements:</h3>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-accent"></span>
              File format: <span className="font-mono text-foreground">.WAV</span> only
            </li>
            <li className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-accent"></span>
              Duration: <span className="font-mono text-foreground">30 seconds to 5 minutes</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-accent"></span>
              Audio channels: <span className="font-mono text-foreground">Mono (1 channel)</span>
            </li>
          </ul>
        </div>

        {!voiceFile ? (
          // Upload Area
          <div className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-card p-12">
            <Upload className="mb-4 h-12 w-12 text-muted-foreground" />
            <p className="mb-2 text-foreground font-semibold">Upload your voice file</p>
            <p className="mb-6 text-muted-foreground text-sm text-center max-w-md">
              Choose a .WAV file to clone your voice for AI responses
            </p>
            <Button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="gap-2 bg-black text-white hover:bg-black/90"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" />
                  Select File
                </>
              )}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".wav,audio/wav"
              onChange={handleFileUpload}
              className="hidden"
              disabled={uploading}
            />
          </div>
        ) : (
          // Voice File Info
          <div className="space-y-4">
            <div className="flex items-start justify-between p-4 bg-card border border-border rounded-lg">
              <div className="flex-1">
                <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-green-600" />
                  Voice File Uploaded
                </h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-muted-foreground mb-1">File Name</p>
                    <p className="text-foreground font-mono break-all">{voiceFile.fileName}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-1">File Size</p>
                    <p className="text-foreground font-mono">{voiceFile.fileSize}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-1">Duration</p>
                    <p className="text-foreground font-mono">{voiceFile.duration}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-1">Channels</p>
                    <p className="text-foreground font-mono">{voiceFile.channels}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-muted-foreground mb-1">Uploaded</p>
                    <p className="text-foreground text-sm">{voiceFile.uploadedAt}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <Button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                variant="outline"
                className="border-border hover:bg-card bg-transparent"
              >
                <Upload className="h-4 w-4 mr-2" />
                Replace File
              </Button>
              <Button
                onClick={handleDeleteVoiceFile}
                disabled={uploading}
                variant="outline"
                className="border-destructive/20 bg-destructive/10 text-destructive hover:bg-destructive/20"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete
              </Button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".wav,audio/wav"
              onChange={handleFileUpload}
              className="hidden"
              disabled={uploading}
            />
          </div>
        )}
      </Card>
    </div>
  )
}
