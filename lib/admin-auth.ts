import Auth from '@/lib/models/Auth'
import User from '@/lib/models/User'

function getConfiguredAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').toLowerCase().trim()
  const password = process.env.ADMIN_PASSWORD || ''
  const name = (process.env.ADMIN_NAME || 'NeoCall Admin').trim()

  return {
    email,
    password,
    name,
    isConfigured: Boolean(email && password),
  }
}

export function isConfiguredAdminEmail(email: string): boolean {
  const admin = getConfiguredAdmin()
  return Boolean(admin.email && email === admin.email)
}

export async function ensureAdminCredentialsInAtlas(): Promise<void> {
  const admin = getConfiguredAdmin()

  if (!admin.isConfigured) {
    return
  }

  const existingAuth = await Auth.findOne({ email: admin.email })
  let adminUser = existingAuth?.userId ? await User.findById(existingAuth.userId) : null

  if (!adminUser) {
    adminUser = await User.findOne({ email: admin.email })
  }

  if (!adminUser) {
    adminUser = await User.create({
      email: admin.email,
      name: admin.name,
      role: 'super_admin',
      profileCompleted: true,
      approvalStatus: 'approved',
    })
  } else {
    if (adminUser.name !== admin.name) {
      adminUser.name = admin.name
    }
    if (adminUser.role !== 'super_admin') {
      adminUser.role = 'super_admin'
    }
    if (adminUser.approvalStatus !== 'approved') {
      adminUser.approvalStatus = 'approved'
    }
    if (!adminUser.profileCompleted) {
      adminUser.profileCompleted = true
    }
    await adminUser.save()
  }

  if (!existingAuth) {
    await Auth.create({
      email: admin.email,
      password: admin.password,
      role: 'admin',
      userId: adminUser._id,
    })
    return
  }

  existingAuth.role = 'admin'
  existingAuth.userId = adminUser._id
  existingAuth.password = admin.password
  await existingAuth.save()
}
