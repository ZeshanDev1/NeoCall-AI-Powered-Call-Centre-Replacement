#!/usr/bin/env node

/*
  scripts/ensure-admin.js
  Idempotently create or update an admin account using ADMIN_EMAIL and ADMIN_PASSWORD
  from the environment. Useful for provisioning fixed credentials for the NeoCall admin.

  Usage:
    ADMIN_EMAIL=admin@domain.com ADMIN_PASSWORD=strongPass node scripts/ensure-admin.js

  The script will print helpful guidance if required env vars are missing.
*/

// Load .env.local first (commonly used by Next.js) then fallback to .env
try {
  require('dotenv').config({ path: '.env.local' })
} catch (e) {
  // ignore
}
require('dotenv').config()
const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')

const MONGODB_URI = process.env.MONGODB_URI
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').toLowerCase().trim()
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD
const ADMIN_NAME = process.env.ADMIN_NAME || 'NeoCall Admin'

if (!MONGODB_URI) {
  console.error('\nMissing MONGODB_URI environment variable.')
  process.exit(1)
}

if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error('\nMissing ADMIN_EMAIL or ADMIN_PASSWORD environment variables.')
  console.error('Run like: ADMIN_EMAIL=admin@domain.com ADMIN_PASSWORD=StrongPass node scripts/ensure-admin.js')
  process.exit(1)
}

// Inline schemas to avoid TypeScript/ESM imports at runtime
const UserSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true },
  name: { type: String, required: true },
  company: String,
  phone: String,
}, { timestamps: true })

const AuthSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true })

const User = mongoose.models.User || mongoose.model('User', UserSchema)
const Auth = mongoose.models.Auth || mongoose.model('Auth', AuthSchema)

async function ensureAdmin() {
  try {
    console.log('Connecting to MongoDB...')
    await mongoose.connect(MONGODB_URI)
    console.log('Connected to MongoDB')

    // Look up an existing auth for the admin email
    const existingAuth = await Auth.findOne({ email: ADMIN_EMAIL })

    if (existingAuth) {
      console.log(`Found existing auth for ${ADMIN_EMAIL} (role=${existingAuth.role})`)

      // Ensure role is admin
      if (existingAuth.role !== 'admin') {
        existingAuth.role = 'admin'
        await existingAuth.save()
        console.log('Updated role to admin')
      }

      // Ensure user exists and link
      let user = null
      if (existingAuth.userId) {
        user = await User.findById(existingAuth.userId)
      }
      if (!user) {
        user = await User.findOne({ email: ADMIN_EMAIL })
      }
      if (!user) {
        user = await User.create({ email: ADMIN_EMAIL, name: ADMIN_NAME })
        console.log('Created missing user record for admin')
      }

      // Update auth.userId if missing
      if (!existingAuth.userId || existingAuth.userId.toString() !== user._id.toString()) {
        existingAuth.userId = user._id
      }

      // Update password if different (we'll always overwrite to ensure fixed credentials)
      const salt = await bcrypt.genSalt(10)
      existingAuth.password = await bcrypt.hash(ADMIN_PASSWORD, salt)
      await existingAuth.save()
      console.log('Updated admin password and saved auth record')

      console.log(`\nAdmin ensured: ${ADMIN_EMAIL}`)
      process.exit(0)
    }

    // No existing auth; create both user and auth
    console.log('No existing admin found — creating new admin user and auth record')
    const user = await User.create({ email: ADMIN_EMAIL, name: ADMIN_NAME })
    const salt = await bcrypt.genSalt(10)
    const hashed = await bcrypt.hash(ADMIN_PASSWORD, salt)

    await Auth.create({
      email: ADMIN_EMAIL,
      password: hashed,
      role: 'admin',
      userId: user._id,
    })

    console.log(`\nAdmin created: ${ADMIN_EMAIL}`)
    process.exit(0)
  } catch (err) {
    console.error('\nError ensuring admin:', err && err.message ? err.message : err)
    process.exit(1)
  }
}

ensureAdmin()
