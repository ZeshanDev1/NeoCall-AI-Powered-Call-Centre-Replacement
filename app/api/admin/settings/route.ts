import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import Auth from '@/lib/models/Auth'
import User from '@/lib/models/User'
import AdminSetting, { AdminProfileRole } from '@/lib/models/AdminSetting'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const ALLOWED_ROLES: AdminProfileRole[] = [
  'Super Admin',
  'Admin',
  'Finance Admin',
  'Support Admin',
  'Technical Admin',
]

function normalizeEmail(value: string) {
  return String(value || '').toLowerCase().trim()
}

async function requireAdmin(auth: AuthPayload) {
  const adminAuth = await Auth.findById(auth.userId).select('role').lean()
  if (!adminAuth || adminAuth.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  return null
}

async function getOrCreateSettingsDoc(updatedBy?: string) {
  let settings = await AdminSetting.findOne({ key: 'global' })
  if (!settings) {
    settings = await AdminSetting.create({
      key: 'global',
      platformName: 'NeoCall',
      supportEmail: 'support@neocall.com',
      maintenanceMode: false,
      defaultAdminRole: 'Admin',
      updatedBy: updatedBy || undefined,
    })
  }
  return settings
}

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) return authResult

    await dbConnect()

    const adminError = await requireAdmin(authResult as AuthPayload)
    if (adminError) return adminError

    const settings = await getOrCreateSettingsDoc((authResult as AuthPayload).userId)

    const authAdmins = await Auth.find({ role: 'admin' })
      .select('_id email userId createdAt')
      .sort({ createdAt: 1 })
      .lean()

    const userIds = authAdmins.map((a: any) => a.userId).filter(Boolean)
    const users = userIds.length
      ? await User.find({ _id: { $in: userIds } }).select('_id name email').lean()
      : []

    const userMap = new Map(users.map((u: any) => [String(u._id), u]))
    const profileByAuthId = new Map(
      (settings.adminProfiles || []).map((p: any) => [String(p.authId), p])
    )

    const admins = authAdmins.map((admin: any) => {
      const user = userMap.get(String(admin.userId))
      const profile = profileByAuthId.get(String(admin._id))
      const role = (profile?.role as AdminProfileRole | undefined) || settings.defaultAdminRole || 'Admin'

      return {
        id: String(admin._id),
        userId: String(admin.userId || ''),
        name: profile?.name || user?.name || 'Admin User',
        email: admin.email,
        role,
        createdAt: admin.createdAt,
      }
    })

    return NextResponse.json({
      settings: {
        platformName: settings.platformName || 'NeoCall',
        supportEmail: settings.supportEmail || '-',
        maintenanceMode: !!settings.maintenanceMode,
        defaultAdminRole: settings.defaultAdminRole || 'Admin',
      },
      admins,
      roleOptions: ALLOWED_ROLES,
      permissionMatrix: [
        { permission: 'View all businesses', admin: true, finance: true, support: true, tech: true },
        { permission: 'Manage billing', admin: true, finance: true, support: false, tech: false },
        { permission: 'View system logs', admin: true, finance: false, support: false, tech: true },
        { permission: 'Resolve support tickets', admin: true, finance: false, support: true, tech: true },
      ],
    })
  } catch (error) {
    console.error('Error fetching admin settings:', error)
    return NextResponse.json({ error: 'Failed to fetch admin settings' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) return authResult

    await dbConnect()

    const adminError = await requireAdmin(authResult as AuthPayload)
    if (adminError) return adminError

    const body = await request.json()
    const name = String(body?.name || '').trim()
    const email = normalizeEmail(body?.email || '')
    const password = String(body?.password || '')
    const role = String(body?.role || 'Admin') as AdminProfileRole

    if (!name || !email || !password) {
      return NextResponse.json({ error: 'Name, email and password are required' }, { status: 400 })
    }

    if (password.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 })
    }

    if (!ALLOWED_ROLES.includes(role)) {
      return NextResponse.json({ error: 'Invalid admin role' }, { status: 400 })
    }

    const existingAuth = await Auth.findOne({ email }).select('_id role').lean()
    if (existingAuth) {
      return NextResponse.json({ error: 'An auth account already exists for this email' }, { status: 409 })
    }

    let user = await User.findOne({ email }).select('_id name email role').lean()
    if (!user) {
      user = await User.create({
        name,
        email,
        role: 'super_admin',
        profileCompleted: true,
        approvalStatus: 'approved',
      })
    }

    const newAuth = await Auth.create({
      email,
      password,
      role: 'admin',
      userId: user._id,
    })

    const settings = await getOrCreateSettingsDoc((authResult as AuthPayload).userId)

    settings.adminProfiles = [
      ...(settings.adminProfiles || []).filter((entry: any) => String(entry.authId) !== String(newAuth._id)),
      {
        authId: newAuth._id,
        userId: user._id,
        email,
        name,
        role,
        createdAt: new Date(),
      },
    ]
    settings.updatedBy = (authResult as AuthPayload).userId as any
    await settings.save()

    return NextResponse.json({
      message: 'Administrator created successfully',
      admin: {
        id: String(newAuth._id),
        userId: String(user._id),
        name,
        email,
        role,
        createdAt: newAuth.createdAt,
      },
    })
  } catch (error) {
    console.error('Error creating administrator:', error)
    return NextResponse.json({ error: 'Failed to create administrator' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) return authResult

    await dbConnect()

    const adminError = await requireAdmin(authResult as AuthPayload)
    if (adminError) return adminError

    const body = await request.json()
    const settings = await getOrCreateSettingsDoc((authResult as AuthPayload).userId)

    const hasSettingsUpdate = !!body?.settings
    if (hasSettingsUpdate) {
      const platformName = String(body.settings.platformName || '').trim()
      const supportEmail = normalizeEmail(body.settings.supportEmail || '')
      const maintenanceMode = !!body.settings.maintenanceMode
      const defaultAdminRole = String(body.settings.defaultAdminRole || '') as AdminProfileRole

      if (!platformName || !supportEmail) {
        return NextResponse.json({ error: 'Platform name and support email are required' }, { status: 400 })
      }

      if (!ALLOWED_ROLES.includes(defaultAdminRole)) {
        return NextResponse.json({ error: 'Invalid default admin role' }, { status: 400 })
      }

      settings.platformName = platformName
      settings.supportEmail = supportEmail
      settings.maintenanceMode = maintenanceMode
      settings.defaultAdminRole = defaultAdminRole
    }

    const hasRoleUpdate = !!body?.adminId && !!body?.role
    if (hasRoleUpdate) {
      const adminId = String(body.adminId)
      const role = String(body.role) as AdminProfileRole
      if (!ALLOWED_ROLES.includes(role)) {
        return NextResponse.json({ error: 'Invalid admin role' }, { status: 400 })
      }

      const adminAuth = await Auth.findById(adminId).select('_id email userId').lean()
      if (!adminAuth) {
        return NextResponse.json({ error: 'Administrator not found' }, { status: 404 })
      }

      const user = await User.findById(adminAuth.userId).select('name').lean()
      const existingIndex = (settings.adminProfiles || []).findIndex(
        (entry: any) => String(entry.authId) === String(adminAuth._id)
      )

      if (existingIndex >= 0) {
        settings.adminProfiles[existingIndex].role = role
      } else {
        settings.adminProfiles.push({
          authId: adminAuth._id as any,
          userId: adminAuth.userId as any,
          email: adminAuth.email,
          name: user?.name || 'Admin User',
          role,
          createdAt: new Date(),
        } as any)
      }
    }

    settings.updatedBy = (authResult as AuthPayload).userId as any
    await settings.save()

    return NextResponse.json({ message: 'Admin settings updated successfully' })
  } catch (error) {
    console.error('Error updating admin settings:', error)
    return NextResponse.json({ error: 'Failed to update admin settings' }, { status: 500 })
  }
}
