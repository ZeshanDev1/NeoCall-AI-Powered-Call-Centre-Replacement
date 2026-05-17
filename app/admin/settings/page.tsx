"use client"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AlertCircle, Plus, Save } from "lucide-react"
import { useEffect, useMemo, useState } from "react"

type AdminRole = "Super Admin" | "Admin" | "Finance Admin" | "Support Admin" | "Technical Admin"

type AdminMember = {
  id: string
  userId: string
  name: string
  email: string
  role: AdminRole
  createdAt: string
}

type PermissionRow = {
  permission: string
  admin: boolean
  finance: boolean
  support: boolean
  tech: boolean
}

type SettingsPayload = {
  settings: {
    platformName: string
    supportEmail: string
    maintenanceMode: boolean
    defaultAdminRole: AdminRole
  }
  admins: AdminMember[]
  roleOptions: AdminRole[]
  permissionMatrix: PermissionRow[]
}

export default function AdminSettingsPage() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const [creating, setCreating] = useState(false)
  const [message, setMessage] = useState("")

  const [admins, setAdmins] = useState<AdminMember[]>([])
  const [roleOptions, setRoleOptions] = useState<AdminRole[]>(["Admin", "Finance Admin", "Support Admin", "Technical Admin"])
  const [permissions, setPermissions] = useState<PermissionRow[]>([])

  const [platformName, setPlatformName] = useState("")
  const [supportEmail, setSupportEmail] = useState("")
  const [maintenanceMode, setMaintenanceMode] = useState(false)
  const [defaultAdminRole, setDefaultAdminRole] = useState<AdminRole>("Admin")

  const [adminName, setAdminName] = useState("")
  const [adminEmail, setAdminEmail] = useState("")
  const [adminPassword, setAdminPassword] = useState("")
  const [adminRole, setAdminRole] = useState<AdminRole>("Admin")

  const [editedRoles, setEditedRoles] = useState<Record<string, AdminRole>>({})

  const adminRows = useMemo(
    () => admins.map((admin) => ({ ...admin, selectedRole: editedRoles[admin.id] || admin.role })),
    [admins, editedRoles]
  )

  const loadSettings = async () => {
    try {
      setError("")
      setMessage("")
      const res = await fetch("/api/admin/settings", {
        credentials: "include",
        cache: "no-store",
      })
      const json: SettingsPayload & { error?: string } = await res.json()
      if (!res.ok) throw new Error(json.error || "Failed to load admin settings")

      setPlatformName(json.settings.platformName || "")
      setSupportEmail(json.settings.supportEmail || "")
      setMaintenanceMode(!!json.settings.maintenanceMode)
      setDefaultAdminRole(json.settings.defaultAdminRole || "Admin")
      setAdmins(json.admins || [])
      setPermissions(json.permissionMatrix || [])
      setRoleOptions(json.roleOptions || ["Admin", "Finance Admin", "Support Admin", "Technical Admin"])
      setAdminRole((json.settings.defaultAdminRole || "Admin") as AdminRole)
    } catch (err: any) {
      setError(err.message || "Failed to load admin settings")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadSettings()
  }, [])

  const saveSystemSettings = async () => {
    try {
      setSaving(true)
      setError("")
      setMessage("")

      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settings: {
            platformName,
            supportEmail,
            maintenanceMode,
            defaultAdminRole,
          },
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Failed to save settings")
      setMessage("System settings saved")
    } catch (err: any) {
      setError(err.message || "Failed to save settings")
    } finally {
      setSaving(false)
    }
  }

  const createAdministrator = async () => {
    try {
      setCreating(true)
      setError("")
      setMessage("")

      const res = await fetch("/api/admin/settings", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: adminName,
          email: adminEmail,
          password: adminPassword,
          role: adminRole,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Failed to create administrator")

      setAdminName("")
      setAdminEmail("")
      setAdminPassword("")
      setAdminRole(defaultAdminRole)
      setMessage("Administrator added successfully")
      await loadSettings()
    } catch (err: any) {
      setError(err.message || "Failed to create administrator")
    } finally {
      setCreating(false)
    }
  }

  const saveAdminRole = async (adminId: string) => {
    try {
      const nextRole = editedRoles[adminId]
      if (!nextRole) return

      setError("")
      setMessage("")

      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminId, role: nextRole }),
      })

      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Failed to update admin role")

      setMessage("Administrator role updated")
      await loadSettings()
    } catch (err: any) {
      setError(err.message || "Failed to update admin role")
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Admin Settings</h1>
        <p className="text-muted-foreground">Manage administrators and system-wide settings</p>
      </div>

      {error && (
        <Card className="bg-destructive/10 border-destructive/20 p-4">
          <div className="flex items-center gap-2 text-destructive text-sm">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
        </Card>
      )}

      {message && (
        <Card className="bg-green-500/10 border-green-500/20 p-4">
          <p className="text-green-400 text-sm">{message}</p>
        </Card>
      )}

      {/* Add New Admin */}
      <Card className="bg-card border-border p-8">
        <h2 className="text-2xl font-bold text-foreground mb-6">Add New Administrator</h2>
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="adminName" className="text-foreground">
                Name
              </Label>
              <Input
                id="adminName"
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                placeholder="Full name"
                className="bg-input border-border text-foreground mt-2"
                disabled={loading || creating}
              />
            </div>
            <div>
              <Label htmlFor="adminEmail" className="text-foreground">
                Email
              </Label>
              <Input
                id="adminEmail"
                type="email"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="admin@example.com"
                className="bg-input border-border text-foreground mt-2"
                disabled={loading || creating}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="adminPassword" className="text-foreground">
              Temporary Password
            </Label>
            <Input
              id="adminPassword"
              type="password"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="bg-input border-border text-foreground mt-2"
              disabled={loading || creating}
            />
          </div>

          <div>
            <Label htmlFor="adminRole" className="text-foreground">
              Role
            </Label>
            <select
              id="adminRole"
              value={adminRole}
              onChange={(e) => setAdminRole(e.target.value as AdminRole)}
              className="w-full mt-2 px-4 py-2 rounded-lg bg-input border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
              disabled={loading || creating}
            >
              {roleOptions.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </div>
          <Button className="gap-2 bg-black text-white hover:bg-black/90" disabled={loading || creating} onClick={createAdministrator}>
            <Plus className="w-4 h-4" />
            {creating ? "Adding..." : "Add Administrator"}
          </Button>
        </div>
      </Card>

      {/* Existing Admins */}
      <Card className="bg-card border-border p-8">
        <h2 className="text-2xl font-bold text-foreground mb-6">Current Administrators</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-4 font-medium text-muted-foreground">Name</th>
                <th className="text-left py-3 px-4 font-medium text-muted-foreground">Email</th>
                <th className="text-left py-3 px-4 font-medium text-muted-foreground">Role</th>
                <th className="text-left py-3 px-4 font-medium text-muted-foreground">Joined</th>
                <th className="text-left py-3 px-4 font-medium text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td className="py-6 px-4 text-muted-foreground" colSpan={5}>
                    Loading administrators...
                  </td>
                </tr>
              ) : adminRows.length === 0 ? (
                <tr>
                  <td className="py-6 px-4 text-muted-foreground" colSpan={5}>
                    No administrator accounts found.
                  </td>
                </tr>
              ) : (
                adminRows.map((admin) => (
                  <tr key={admin.id} className="border-b border-border hover:bg-card/50 transition">
                    <td className="py-4 px-4 text-foreground font-medium">{admin.name}</td>
                    <td className="py-4 px-4 text-muted-foreground">{admin.email}</td>
                    <td className="py-4 px-4 text-foreground text-sm">
                      <select
                        value={admin.selectedRole}
                        onChange={(e) =>
                          setEditedRoles((prev) => ({
                            ...prev,
                            [admin.id]: e.target.value as AdminRole,
                          }))
                        }
                        className="px-3 py-2 rounded-lg bg-input border border-border text-foreground"
                        disabled={loading}
                      >
                        {roleOptions.map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-4 px-4 text-muted-foreground">
                      {admin.createdAt ? new Date(admin.createdAt).toLocaleDateString() : "-"}
                    </td>
                    <td className="py-4 px-4">
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-border hover:bg-card bg-transparent"
                        onClick={() => saveAdminRole(admin.id)}
                        disabled={loading || admin.selectedRole === admin.role}
                      >
                        Save Role
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Permissions */}
      <Card className="bg-card border-border p-8">
        <h2 className="text-2xl font-bold text-foreground mb-6">Role Permissions</h2>
        <div className="space-y-4">
          {permissions.map((perm, idx) => (
            <div key={idx} className="p-4 bg-card/50 border border-border rounded-lg">
              <p className="text-foreground font-medium mb-3">{perm.permission}</p>
              <div className="grid grid-cols-4 gap-2 text-xs">
                {[
                  { label: "Admin", value: perm.admin },
                  { label: "Finance", value: perm.finance },
                  { label: "Support", value: perm.support },
                  { label: "Tech", value: perm.tech },
                ].map((role) => (
                  <div key={role.label} className="flex items-center gap-2">
                    <input type="checkbox" checked={role.value} readOnly className="w-4 h-4 rounded border-border" />
                    <span className="text-muted-foreground">{role.label}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
