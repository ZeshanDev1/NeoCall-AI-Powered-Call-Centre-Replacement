"use client"

import { useEffect, useMemo, useState } from "react"
import { Bar, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import {
  AlertCircle,
  BadgeCheck,
  CalendarDays,
  Clock3,
  Filter,
  Loader2,
  PencilLine,
  Phone,
  PhoneCall,
  Power,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  TrendingUp,
  UserCheck,
  UserX,
  Users,
  Zap,
  NotebookText,
  User,
  Bot,
  Mail,
  Building2,
  ChevronRight
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  type BusinessPlanGroup,
  type BusinessStatus,
} from "@/lib/admin-businesses"

type PlanFilter = "all" | BusinessPlanGroup
type StatusFilter = "all" | BusinessStatus
type DateFilter = "all" | "7d" | "30d" | "90d" | "1y"
type ActionTabType = "overview" | "manage" | "calls"

interface BusinessListItem {
  id: string
  businessName: string
  owner: string
  company: string
  email: string
  phone: string
  assignedPhoneNumber: string
  website: string
  businessType: string
  industry: string
  description: string
  address: string
  approvalStatus: string
  accountStatus: string
  status: BusinessStatus
  planName: string
  planGroup: BusinessPlanGroup
  callsToday: number
  callsThisMonth: number
  totalCalls: number
  joinedAt: string | null
  updatedAt: string | null
}

interface BusinessMetrics {
  totalBusinesses: number
  activeBusinesses: number
  suspendedBusinesses: number
  totalCallsToday: number
}

interface BusinessDetailResponse {
  business: {
    id: string
    businessName: string
    owner: string
    company: string
    email: string
    phone: string
    assignedPhoneNumber: string
    website: string
    businessType: string
    industry: string
    description: string
    address: string
    approvalStatus: string
    accountStatus: string
    status: BusinessStatus
    planName: string
    planGroup: BusinessPlanGroup
    callsToday: number
    callsThisMonth: number
    joinedAt: string | null
    updatedAt: string | null
    restrictionReason: string
    adminNotice: string
  }
  stats: {
    totalCalls: number
    callsToday: number
    callsThisMonth: number
    activeCalls: number
    avgDuration: number
  }
  liveCalls: Array<{
    id: string
    caller: string
    callType: string
    status: string
    durationSeconds: number
    duration: string
    date: string
  }>
  callLogs: Array<{
    id: string
    caller: string
    receiver: string
    callType: string
    status: string
    durationSeconds: number
    duration: string
    resolution: string
    date: string
    transcript?: string
  }>
  usageGraph: Array<{
    day: string
    calls: number
  }>
  plan: {
    planName: string
    status: string
    price: number
    callsPerMonth: number
    renewalDate: string | null
    paymentStatus: string
  } | null
}

interface EditDraft {
  businessName: string
  owner: string
  company: string
  phone: string
  assignedPhoneNumber: string
  website: string
  businessType: string
  industry: string
  address: string
  description: string
}

interface ActionFormState {
  suspendDays: string
  suspendReason: string
  alertMessage: string
  phoneNumber: string
}

const STATUS_LABELS: Record<BusinessStatus, string> = {
  active: "Active",
  suspended: "Suspended",
  pending: "Pending",
}

function formatDate(value: string | null) {
  if (!value) return "-"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "-"
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date)
}

function formatShortDate(value: string | null) {
  if (!value) return "-"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "-"
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(date)
}

function formatDuration(seconds: number) {
  const totalSeconds = Math.max(0, Math.round(Number(seconds) || 0))
  if (totalSeconds < 60) {
    return `${totalSeconds}s`
  }

  const minutes = Math.floor(totalSeconds / 60)
  const remainingSeconds = totalSeconds % 60
  return `${minutes}m ${remainingSeconds.toString().padStart(2, "0")}s`
}

function normalize(value: string) {
  return value.trim().toLowerCase()
}

function createEditDraft(business: BusinessListItem | null): EditDraft {
  return {
    businessName: business?.businessName || "",
    owner: business?.owner || "",
    company: business?.company || "",
    phone: business?.phone || "",
    assignedPhoneNumber: business?.assignedPhoneNumber || "",
    website: business?.website || "",
    businessType: business?.businessType || "",
    industry: business?.industry || "",
    address: business?.address || "",
    description: business?.description || "",
  }
}

export default function ManageBusinessesPage() {
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [planFilter, setPlanFilter] = useState<PlanFilter>("all")
  const [dateFilter, setDateFilter] = useState<DateFilter>("all")
  const [businesses, setBusinesses] = useState<BusinessListItem[]>([])
  const [metrics, setMetrics] = useState<BusinessMetrics>({
    totalBusinesses: 0,
    activeBusinesses: 0,
    suspendedBusinesses: 0,
    totalCallsToday: 0,
  })
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState("")
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<ActionTabType>("overview")
  const [selectedBusinessId, setSelectedBusinessId] = useState<string | null>(null)
  const [selectedCallDetails, setSelectedCallDetails] = useState<any>(null)
  const [detail, setDetail] = useState<BusinessDetailResponse | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState("")
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState<EditDraft>(createEditDraft(null))
  const [actionForm, setActionForm] = useState<ActionFormState>({
    suspendDays: "",
    suspendReason: "",
    alertMessage: "",
    phoneNumber: "",
  })

  const loadBusinesses = async (silent = false) => {
    try {
      if (silent) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
      setError("")

      const response = await fetch("/api/admin/businesses", {
        credentials: "include",
        cache: "no-store",
      })
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || "Failed to fetch businesses")
      }

      setBusinesses(result.businesses || [])
      setMetrics(result.metrics || { totalBusinesses: 0, activeBusinesses: 0, suspendedBusinesses: 0, totalCallsToday: 0 })
    } catch (err: any) {
      setError(err.message || "Failed to fetch businesses")
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadBusinesses()
  }, [])

  const loadBusinessDetail = async (businessId: string) => {
    try {
      setSelectedBusinessId(businessId)
      setActiveTab("overview")
      setDrawerOpen(true)
      setDetailLoading(true)
      setDetailError("")
      setActionForm({
        suspendDays: "",
        suspendReason: "",
        alertMessage: "",
        phoneNumber: "",
      })

      const response = await fetch(`/api/admin/businesses/${businessId}`, {
        credentials: "include",
        cache: "no-store",
      })
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || "Failed to fetch business details")
      }

      setDetail(result)
      setEditDraft(createEditDraft(result.business))
      setActionForm((prev) => ({
        ...prev,
        phoneNumber: result.business.assignedPhoneNumber || "",
      }))
    } catch (err: any) {
      setDetailError(err.message || "Failed to fetch business details")
      setDetail(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const closeDrawer = () => {
    setDrawerOpen(false)
    setSelectedBusinessId(null)
    setDetail(null)
    setDetailError("")
    setActiveTab("overview")
    setActionForm({
      suspendDays: "",
      suspendReason: "",
      alertMessage: "",
      phoneNumber: "",
    })
  }

  const selectedBusiness = useMemo(
    () => businesses.find((business) => business.id === selectedBusinessId) || null,
    [businesses, selectedBusinessId]
  )

  const filteredBusinesses = useMemo(() => {
    const keyword = normalize(search)
    const now = new Date()

    return businesses.filter((business) => {
      const searchable = [business.businessName, business.owner, business.email, business.company]
        .join(" ")
        .toLowerCase()

      if (keyword && !searchable.includes(keyword)) {
        return false
      }

      if (statusFilter !== "all" && business.status !== statusFilter) {
        return false
      }

      if (planFilter !== "all" && business.planGroup !== planFilter) {
        return false
      }

      if (dateFilter !== "all") {
        if (!business.joinedAt) {
          return false
        }

        const joinedAt = new Date(business.joinedAt)
        if (Number.isNaN(joinedAt.getTime())) {
          return false
        }

        const diffDays = (now.getTime() - joinedAt.getTime()) / (1000 * 60 * 60 * 24)
        if (dateFilter === "7d" && diffDays > 7) return false
        if (dateFilter === "30d" && diffDays > 30) return false
        if (dateFilter === "90d" && diffDays > 90) return false
        if (dateFilter === "1y" && diffDays > 365) return false
      }

      return true
    })
  }, [businesses, dateFilter, planFilter, search, statusFilter])

  const refreshSelectedBusiness = async (businessId: string) => {
    if (selectedBusinessId === businessId) {
      await loadBusinessDetail(businessId)
    }
  }

  const handleMutation = async (businessId: string, request: RequestInit) => {
    setActionLoadingId(businessId)
    setError("")

    try {
      const response = await fetch(`/api/admin/businesses/${businessId}`, {
        credentials: "include",
        cache: "no-store",
        ...request,
      })

      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || "Failed to update business")
      }

      await loadBusinesses(true)
      await refreshSelectedBusiness(businessId)
    } catch (err: any) {
      setError(err.message || "Failed to update business")
    } finally {
      setActionLoadingId(null)
    }
  }

  const handleApprove = async (businessId: string) => {
    const business = businesses.find((b) => b.id === businessId)
    if (!business) return

    await handleMutation(businessId, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "approve",
        assignedPhoneNumber: actionForm.phoneNumber || business.assignedPhoneNumber || business.phone,
      }),
    })
  }

  const handleUpdatePhone = async (businessId: string) => {
    if (!actionForm.phoneNumber.trim()) {
      setError("Please enter a phone number")
      return
    }

    await handleMutation(businessId, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update-phone",
        phone: actionForm.phoneNumber,
      }),
    })
  }

  const handleSuspend = async (businessId: string) => {
    const days = parseInt(actionForm.suspendDays, 10)
    if (!actionForm.suspendReason.trim()) {
      setError("Please provide a suspension reason")
      return
    }

    await handleMutation(businessId, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "suspend",
        reason: actionForm.suspendReason,
        days: isNaN(days) ? null : days,
      }),
    })
  }

  const handleActivate = async (businessId: string) => {
    await handleMutation(businessId, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "activate",
      }),
    })
  }

  const handleSendAlert = async (businessId: string) => {
    if (!actionForm.alertMessage.trim()) {
      setError("Please enter an alert message")
      return
    }

    await handleMutation(businessId, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "notice",
        notice: actionForm.alertMessage,
      }),
    })
  }

  const handleDelete = async (businessId: string) => {
    const business = businesses.find((b) => b.id === businessId)
    if (!business) return

    const confirmed = window.confirm(`Delete ${business.businessName}? This action cannot be undone.`)
    if (!confirmed) return

    await handleMutation(businessId, { method: "DELETE" })
    closeDrawer()
  }

  const handleSaveEdit = async (businessId: string) => {
    await handleMutation(businessId, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update",
        businessName: editDraft.businessName,
        name: editDraft.owner,
        company: editDraft.company,
        phone: editDraft.phone,
        assignedPhoneNumber: editDraft.assignedPhoneNumber,
        website: editDraft.website,
        businessType: editDraft.businessType,
        industry: editDraft.industry,
        address: editDraft.address,
        description: editDraft.description,
      }),
    })
  }

  const activeCalls = detail?.liveCalls || []
  const callLogs = detail?.callLogs || []
  const usageGraph = detail?.usageGraph || []
  const drawerActionsBusiness: BusinessListItem | null = detail
    ? {
        id: detail.business.id,
        businessName: detail.business.businessName,
        owner: detail.business.owner,
        company: detail.business.company,
        email: detail.business.email,
        phone: detail.business.phone,
        assignedPhoneNumber: detail.business.assignedPhoneNumber,
        website: detail.business.website,
        businessType: detail.business.businessType,
        industry: detail.business.industry,
        description: detail.business.description,
        address: detail.business.address,
        approvalStatus: detail.business.approvalStatus,
        accountStatus: detail.business.accountStatus,
        status: detail.business.status,
        planName: detail.business.planName,
        planGroup: detail.business.planGroup,
        callsToday: detail.business.callsToday,
        callsThisMonth: detail.business.callsThisMonth,
        totalCalls: detail.stats.totalCalls,
        joinedAt: detail.business.joinedAt,
        updatedAt: detail.business.updatedAt,
      }
    : selectedBusiness

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold text-foreground">Manage Businesses</h1>
          <p className="max-w-2xl text-muted-foreground">
            View all registered businesses, monitor activity, and manage approval, suspension, edits, and deletion.
          </p>
        </div>
        <Button onClick={() => loadBusinesses(true)} variant="outline" className="w-fit gap-2 bg-transparent">
          {refreshing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Total Businesses",
            value: metrics.totalBusinesses,
            icon: <Users className="h-5 w-5 text-foreground" />,
            tone: "text-foreground",
          },
          {
            label: "Active Businesses",
            value: metrics.activeBusinesses,
            icon: <UserCheck className="h-5 w-5 text-foreground" />,
            tone: "text-foreground",
          },
          {
            label: "Suspended",
            value: metrics.suspendedBusinesses,
            icon: <UserX className="h-5 w-5 text-foreground" />,
            tone: "text-foreground",
          },
          {
            label: "Total Calls Today",
            value: metrics.totalCallsToday,
            icon: <PhoneCall className="h-5 w-5 text-foreground" />,
            tone: "text-foreground",
          },
        ].map((stat) => (
          <Card key={stat.label} className="border-border bg-card p-5 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm text-muted-foreground">{stat.label}</p>
                <h3 className={`mt-2 text-3xl font-semibold ${stat.tone}`}>{stat.value.toLocaleString()}</h3>
              </div>
              <div className="rounded-2xl border border-border/70 bg-background p-3">{stat.icon}</div>
            </div>
          </Card>
        ))}
      </div>

      {error && (
        <Card className="border-destructive/20 bg-destructive/10 p-4 text-destructive">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4" />
            <span>{error}</span>
          </div>
        </Card>
      )}

      <Card className="border-border bg-card p-5 shadow-sm">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="relative w-full xl:max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, email, company"
              className="pl-10"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:w-auto xl:min-w-xl xl:grid-cols-3">
            <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as StatusFilter)}>
              <SelectTrigger className="w-full">
                <Filter className="mr-2 h-4 w-4" />
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="suspended">Suspended</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
              </SelectContent>
            </Select>

            <Select value={planFilter} onValueChange={(value) => setPlanFilter(value as PlanFilter)}>
              <SelectTrigger className="w-full">
                <TrendingUp className="mr-2 h-4 w-4" />
                <SelectValue placeholder="Plan" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Plans</SelectItem>
                <SelectItem value="free">Free</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="enterprise">Enterprise</SelectItem>
              </SelectContent>
            </Select>

            <Select value={dateFilter} onValueChange={(value) => setDateFilter(value as DateFilter)}>
              <SelectTrigger className="w-full">
                <CalendarDays className="mr-2 h-4 w-4" />
                <SelectValue placeholder="Date Joined" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any time</SelectItem>
                <SelectItem value="7d">Last 7 days</SelectItem>
                <SelectItem value="30d">Last 30 days</SelectItem>
                <SelectItem value="90d">Last 90 days</SelectItem>
                <SelectItem value="1y">Last year</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      <Card className="border-border bg-card p-0 shadow-sm">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
            </div>
          ) : filteredBusinesses.length === 0 ? (
            <div className="py-16 text-center text-muted-foreground">No businesses found.</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-muted/40 border-b border-border/70">
                <tr>
                  <th className="px-5 py-4 text-left font-semibold text-muted-foreground tracking-wide">Business Name</th>
                  <th className="px-5 py-4 text-left font-semibold text-muted-foreground tracking-wide">Owner</th>
                  <th className="px-5 py-4 text-left font-semibold text-muted-foreground tracking-wide">Plan</th>
                  <th className="px-5 py-4 text-left font-semibold text-muted-foreground tracking-wide">Calls Today</th>
                  <th className="px-5 py-4 text-left font-semibold text-muted-foreground tracking-wide">Status</th>
                  <th className="px-5 py-4 text-left font-semibold text-muted-foreground tracking-wide">Joined</th>
                  <th className="px-5 py-4 text-left font-semibold text-muted-foreground tracking-wide">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredBusinesses.map((business) => (
                  <tr key={business.id} className="hover:bg-muted/30 transition-colors group">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-lg shrink-0 group-hover:bg-primary group-hover:text-primary-foreground transition-colors shadow-sm">
                          {business.businessName.charAt(0).toUpperCase()}
                        </div>
                        <div className="flex flex-col max-w-[200px]">
                          <span className="font-semibold text-foreground text-sm truncate" title={business.businessName}>
                            {business.businessName}
                          </span>
                          <span className="text-xs text-muted-foreground truncate flex items-center gap-1.5 mt-0.5" title={business.email}>
                            <Mail className="h-3 w-3 shrink-0" />
                            {business.email || "-"}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-muted-foreground shrink-0" />
                        <span className="font-medium text-foreground truncate max-w-[150px]" title={business.owner || "-"}>
                          {business.owner || "-"}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 shadow-sm dark:border-indigo-900/50 dark:bg-indigo-900/30 dark:text-indigo-400">
                        {business.planName}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2 font-semibold text-foreground">
                        {business.callsToday.toLocaleString()}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold shadow-sm ${
                          business.status === "active"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50"
                            : business.status === "suspended"
                            ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border border-red-200 dark:border-red-800/50"
                            : "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border border-blue-200 dark:border-blue-800/50"
                        }`}
                      >
                        {STATUS_LABELS[business.status]}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-muted-foreground text-xs font-medium whitespace-nowrap">
                      {formatDate(business.joinedAt)}
                    </td>
                    <td className="px-5 py-4">
                      <Button 
                        size="sm" 
                        className="h-8 shadow-sm transition-all hover:scale-105 active:scale-95 bg-black text-white hover:bg-black/90 dark:bg-white dark:text-black dark:hover:bg-white/90 font-medium" 
                        onClick={() => loadBusinessDetail(business.id)} 
                        disabled={detailLoading || actionLoadingId === business.id}
                      >
                        {actionLoadingId === business.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            Manage
                            <ChevronRight className="ml-1.5 h-3.5 w-3.5" />
                          </>
                        )}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      <Sheet open={drawerOpen} onOpenChange={(open) => (open ? setDrawerOpen(true) : closeDrawer())}>
        <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-2xl lg:max-w-3xl">
          <SheetHeader className="border-b border-border/70 px-6 py-5">
            <div className="space-y-2">
              <SheetTitle className="text-2xl font-semibold text-foreground">
                {detail?.business.businessName || selectedBusiness?.businessName || "Business Management"}
              </SheetTitle>
              <SheetDescription>
                Manage all aspects of this business account in one place
              </SheetDescription>
            </div>
            {detail?.business && (
              <div className="mt-4 flex flex-wrap gap-2">
                <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${
                  detail.business.status === "active"
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                    : detail.business.status === "suspended"
                    ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                    : "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                }`}>
                  {STATUS_LABELS[detail.business.status]}
                </span>
                <span className="inline-flex items-center rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400">
                  {detail.business.planName}
                </span>
              </div>
            )}
          </SheetHeader>

          <div className="p-6">
            {detailLoading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : detailError && !detail ? (
              <Card className="border-destructive/20 bg-destructive/10 p-4 text-destructive flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{detailError}</span>
              </Card>
            ) : detail ? (
              <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as ActionTabType)} className="w-full">
                <TabsList className="grid w-full grid-cols-3 bg-black/5 dark:bg-white/5 border border-border/30">
                  <TabsTrigger value="overview" className="data-[state=active]:bg-black data-[state=active]:text-white">Overview</TabsTrigger>
                  <TabsTrigger value="manage" className="data-[state=active]:bg-black data-[state=active]:text-white">Manage</TabsTrigger>
                  <TabsTrigger value="calls" className="data-[state=active]:bg-black data-[state=active]:text-white">Calls</TabsTrigger>
                </TabsList>

                {/* Overview Tab */}
                <TabsContent value="overview" className="space-y-5 py-4">
                  <Card className="border-border bg-background p-4">
                    <h4 className="mb-3 font-semibold text-foreground">Key Metrics</h4>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-lg border border-border/50 bg-white p-3">
                        <p className="text-xs text-muted-foreground">Total Calls</p>
                        <p className="mt-1 text-xl font-semibold text-foreground">{detail.stats.totalCalls.toLocaleString()}</p>
                      </div>
                      <div className="rounded-lg border border-border/50 bg-white p-3">
                        <p className="text-xs text-muted-foreground">Calls Today</p>
                        <p className="mt-1 text-xl font-semibold text-foreground">{detail.stats.callsToday}</p>
                      </div>
                      <div className="rounded-lg border border-border/50 bg-white p-3">
                        <p className="text-xs text-muted-foreground">Active Calls</p>
                        <p className="mt-1 text-xl font-semibold text-foreground">{detail.stats.activeCalls}</p>
                      </div>
                      <div className="rounded-lg border border-border/50 bg-white p-3">
                        <p className="text-xs text-muted-foreground">Avg Duration</p>
                        <p className="mt-1 text-lg font-semibold text-foreground">{formatDuration(detail.stats.avgDuration)}</p>
                      </div>
                    </div>
                  </Card>

                  <Card className="border-border bg-background p-4">
                    <h4 className="mb-3 font-semibold text-foreground">Business Information</h4>
                    <div className="space-y-3">
                      <DetailFieldSmall label="Business Name" value={detail.business.businessName} />
                      <DetailFieldSmall label="Owner" value={detail.business.owner} />
                      <DetailFieldSmall label="Email" value={detail.business.email} />
                      <DetailFieldSmall label="Phone" value={detail.business.phone} />
                      <DetailFieldSmall label="Company" value={detail.business.company} />
                      <DetailFieldSmall label="Assigned Phone" value={detail.business.assignedPhoneNumber || "-"} />
                      {detail.business.restrictionReason && (
                        <DetailFieldSmall label="Restriction Reason" value={detail.business.restrictionReason} />
                      )}
                      {detail.business.adminNotice && (
                        <DetailFieldSmall label="Admin Notice" value={detail.business.adminNotice} />
                      )}
                    </div>
                  </Card>
                </TabsContent>

                {/* Manage Tab */}
                <TabsContent value="manage" className="space-y-5 py-4">
                  {error && (
                    <Card className="border-destructive/20 bg-destructive/10 p-3 text-destructive flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span className="text-sm">{error}</span>
                    </Card>
                  )}

                  {/* Approval Section */}
                  {detail.business.approvalStatus !== "approved" && (
                    <Card className="border-l-4 border-l-black border-emerald-200 bg-emerald-50 dark:border-emerald-900/30 dark:bg-emerald-900/10 p-5 shadow-md">
                      <h4 className="mb-3 font-bold text-lg text-black flex items-center gap-2">
                        <BadgeCheck className="h-4 w-4 text-emerald-600" />
                        Approve Business
                      </h4>
                      <p className="mb-3 text-sm text-muted-foreground">This business is pending approval</p>
                      <div className="mb-3">
                        <label className="mb-2 block text-xs font-medium text-foreground">Assign Phone Number</label>
                        <Input
                          value={actionForm.phoneNumber}
                          onChange={(e) => setActionForm((prev) => ({ ...prev, phoneNumber: e.target.value }))}
                          placeholder="+1 (555) 123-4567"
                          className="h-10 rounded-lg"
                        />
                      </div>
                      <Button
                        onClick={() => handleApprove(selectedBusinessId!)}
                        disabled={actionLoadingId === selectedBusinessId}
                        className="w-full bg-black text-white hover:bg-black/90 font-semibold"
                      >
                        {actionLoadingId === selectedBusinessId ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <BadgeCheck className="mr-2 h-4 w-4" />
                        )}
                        Approve Business
                      </Button>

                    </Card>
                  )}
                  {/* Phone Management Section */}
                  <Card className="border-l-4 border-l-black border-border bg-background p-5 shadow-md">
                    <h4 className="mb-3 font-bold text-lg text-black flex items-center gap-2">
                      <Phone className="h-4 w-4 text-foreground" />
                      Phone Number Management
                    </h4>
                    <p className="mb-3 text-sm text-muted-foreground">Allocate or update the assigned phone number for this business</p>
                    <div className="mb-3">
                      <label className="mb-2 block text-xs font-medium text-foreground">Current Assigned Phone</label>
                      <p className="text-sm text-foreground">{detail.business.assignedPhoneNumber || detail.business.phone || "-"}</p>
                    </div>
                    <div className="mb-3">
                      <label className="mb-2 block text-xs font-medium text-foreground">Phone Number</label>
                      <Input
                        value={actionForm.phoneNumber}
                        onChange={(e) => setActionForm((prev) => ({ ...prev, phoneNumber: e.target.value }))}
                        placeholder="+1 (555) 123-4567"
                        className="h-10 rounded-lg"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        onClick={() => handleUpdatePhone(selectedBusinessId!)}
                        disabled={actionLoadingId === selectedBusinessId}
                        className="w-full bg-black text-white hover:bg-black/90 font-semibold"
                      >
                        {actionLoadingId === selectedBusinessId ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <Phone className="mr-2 h-4 w-4" />
                        )}
                        {detail.business.assignedPhoneNumber ? "Update Phone Number" : "Allocate Phone Number"}
                      </Button>
                      <Button
                        onClick={() => { setActionForm((prev) => ({ ...prev, phoneNumber: detail.business.phone || "" })); }}
                        variant="outline"
                        className="w-full"
                      >
                        Use Primary Business Phone
                      </Button>
                    </div>
                  </Card>

                  {/* Alert/Warning Section */}
                  <Card className="border-amber-200 bg-amber-50 dark:border-amber-900/30 dark:bg-amber-900/10 p-4">
                    <h4 className="mb-2 font-semibold text-foreground flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 text-amber-600" />
                      Send Alert or Warning
                    </h4>
                    <p className="mb-3 text-sm text-muted-foreground">Send an important message to the business owner</p>
                    <div className="mb-3">
                      <label className="mb-2 block text-xs font-medium text-foreground">Message</label>
                      <Textarea
                        value={actionForm.alertMessage}
                        onChange={(e) => setActionForm((prev) => ({ ...prev, alertMessage: e.target.value }))}
                        placeholder="Enter your alert or warning message..."
                        className="min-h-24 rounded-lg bg-background"
                      />
                    </div>
                    <Button
                      onClick={() => handleSendAlert(selectedBusinessId!)}
                      disabled={actionLoadingId === selectedBusinessId}
                      className="w-full bg-black text-white hover:bg-black/90 font-semibold"
                    >
                      {actionLoadingId === selectedBusinessId ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <AlertCircle className="mr-2 h-4 w-4" />
                      )}
                      Send Alert
                    </Button>
                  </Card>

                  {/* Delete Section */}
                  <Card className="border-red-200 bg-red-50 dark:border-red-900/30 dark:bg-red-900/10 p-4">
                    <h4 className="mb-2 font-semibold text-foreground flex items-center gap-2">
                      <Trash2 className="h-4 w-4 text-red-600" />
                      Delete Business
                    </h4>
                    <p className="mb-3 text-sm text-muted-foreground">Permanently remove this business from the system</p>
                    <Button
                      onClick={() => handleDelete(selectedBusinessId!)}
                      disabled={actionLoadingId === selectedBusinessId}
                      className="w-full bg-black text-white hover:bg-black/90 font-semibold"
                    >
                      {actionLoadingId === selectedBusinessId ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="mr-2 h-4 w-4" />
                      )}
                      Delete Business Account
                    </Button>
                  </Card>
                </TabsContent>

                {/* Edit tab removed */}

                {/* Calls Tab */}
                <TabsContent value="calls" className="space-y-5 py-4">
                  <Card className="border-border bg-background p-4">
                    <h4 className="mb-4 font-semibold text-foreground">Recent Call Activity</h4>
                    <div className="overflow-x-auto rounded-lg border border-border/50">
                      <table className="w-full text-sm">
                        <thead className="bg-muted/40">
                          <tr>
                            <th className="px-3 py-2 text-left font-medium text-muted-foreground">Caller</th>
                            <th className="px-3 py-2 text-left font-medium text-muted-foreground">Type</th>
                            <th className="px-3 py-2 text-left font-medium text-muted-foreground">Status</th>
                            <th className="px-3 py-2 text-left font-medium text-muted-foreground">Duration</th>
                            <th className="px-3 py-2 text-left font-medium text-muted-foreground">Date</th>
                            <th className="px-3 py-2 text-left font-medium text-muted-foreground">Details</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                          {(detail.callLogs || []).slice(0, 15).map((call) => (
                            <CallHistoryRow key={call.id} call={call} onOpenChat={(callDetails) => {
                              setSelectedCallDetails(callDetails);
                              setDrawerOpen(false);
                            }} />
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                </TabsContent>
              </Tabs>
            ) : (
              <div className="py-16 text-center text-muted-foreground">Select a business to view details.</div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={!!selectedCallDetails} onOpenChange={(open) => !open && setSelectedCallDetails(null)}>
        <SheetContent side="right" className="sm:max-w-xl w-full border-l border-border/70 p-0 flex flex-col h-full bg-background shadow-2xl">
          {selectedCallDetails && (
            <>
              <SheetHeader className="px-6 py-4 border-b border-border/70 shrink-0 bg-muted/20">
                <div className="flex items-start justify-between">
                  <div>
                    <SheetTitle className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
                      <PhoneCall className="h-5 w-5 text-primary" />
                      Call Details
                    </SheetTitle>
                    <SheetDescription className="mt-1.5 flex items-center gap-2 text-xs font-medium">
                       <span>{selectedCallDetails.caller}</span>
                       <span className="h-1 w-1 rounded-full bg-muted-foreground"></span>
                       <span>{formatDate(selectedCallDetails.date)}</span>
                       <span className="h-1 w-1 rounded-full bg-muted-foreground"></span>
                       <span>{selectedCallDetails.duration}</span>
                    </SheetDescription>
                  </div>
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                    selectedCallDetails.status === "completed"
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                      : selectedCallDetails.status === "missed"
                      ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                      : "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                  }`}>
                    {selectedCallDetails.status}
                  </span>
                </div>
              </SheetHeader>
              <div className="flex-1 overflow-y-auto p-6 bg-slate-50 dark:bg-background">
                {selectedCallDetails.transcript ? (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 mb-6 text-sm font-semibold text-muted-foreground border-b pb-2">
                      <NotebookText className="h-4 w-4" />
                      Conversation Transcript
                    </div>
                    {selectedCallDetails.transcript.split('\n').map((turn: string, i: number) => {
                      const match = turn.match(/^\[(.*?)\] (.*)$/)
                      const isAgent = match ? match[1].toLowerCase() === 'agent' || match[1].toLowerCase() === 'assistant' : false
                      const speakerText = match ? match[2] : turn
                      if (!turn.trim()) return null
                      
                      return (
                        <div key={i} className={`flex w-full ${isAgent ? 'justify-start' : 'justify-end'}`}>
                          <div className={`max-w-[85%] px-4 py-3 shadow-sm ${isAgent ? 'bg-white dark:bg-zinc-800 text-foreground rounded-2xl rounded-tl-sm border border-border/50' : 'bg-primary text-primary-foreground rounded-2xl rounded-tr-sm'}`}>
                            <div className="flex items-center gap-1.5 mb-1.5 opacity-80">
                              {isAgent ? <Bot className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
                              <span className="text-[11px] uppercase font-bold tracking-wider">{match ? match[1] : (isAgent ? 'Agent' : 'User')}</span>
                            </div>
                            <p className="text-sm leading-relaxed whitespace-pre-wrap">{speakerText}</p>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                 ) : (
                    <div className="flex flex-col items-center justify-center h-full text-muted-foreground space-y-3">
                      <div className="bg-muted p-4 rounded-full">
                        <NotebookText className="h-8 w-8 opacity-50" />
                      </div>
                      <p className="text-sm font-medium">No transcript available for this call</p>
                    </div>
                 )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}

function DetailFieldSmall({
  label,
  value,
}: {
  label: string
  value: string
}) {
  return (
    <div className="flex items-start justify-between gap-2">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="text-xs text-right font-medium text-foreground">{value || "-"}</p>
    </div>
  )
}

function EditInputSmall({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-foreground">{label}</label>
      <Input value={value} onChange={(event) => onChange(event.target.value)} className="h-10 rounded-lg" />
    </div>
  )
}

function CallHistoryRow({ call, onOpenChat }: { call: any, onOpenChat: (call: any) => void }) {
  return (
    <tr className="hover:bg-muted/20">
      <td className="px-3 py-2 text-foreground">{call.caller}</td>
      <td className="px-3 py-2 text-muted-foreground text-xs">{call.callType || "Inbound"}</td>
      <td className="px-3 py-2">
        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
          call.status === "completed"
            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
            : call.status === "missed"
            ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
            : "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
        }`}>
          {call.status}
        </span>
      </td>
      <td className="px-3 py-2 text-muted-foreground text-xs">{call.duration}</td>
      <td className="px-3 py-2 text-muted-foreground text-xs">{formatDate(call.date)}</td>
      <td className="px-3 py-2">
        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => onOpenChat(call)}>
          View Details
        </Button>
      </td>
    </tr>
  )
}

