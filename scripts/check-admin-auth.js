#!/usr/bin/env node
require('dotenv').config()
const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')

const MONGODB_URI = process.env.MONGODB_URI
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@gmail.com').toLowerCase()
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123'

if (!MONGODB_URI) {
  throw new Error('Please define MONGODB_URI in your environment before running check-admin-auth script')
}

async function run() {
  try {
    console.log('Connecting to MongoDB...')
    const conn = await mongoose.connect(MONGODB_URI, { bufferCommands: false })
    console.log('Connected')

    // Use the native collection to avoid requiring TS model files
    const authDoc = await conn.connection.db.collection('auths').findOne({ email: ADMIN_EMAIL })
    if (!authDoc) {
      console.error('No Auth record found for', ADMIN_EMAIL)
      process.exit(1)
    }

    console.log('Auth found. role=%s, userId=%s', authDoc.role, authDoc.userId)

    const hash = authDoc.password
    if (!hash) {
      console.error('Auth record has no password hash')
      process.exit(1)
    }

    const ok = await bcrypt.compare(ADMIN_PASSWORD, hash)
    console.log('bcrypt.compare result for provided ADMIN_PASSWORD:', ok)

    const userDoc = await conn.connection.db.collection('users').findOne({ _id: authDoc.userId })
    console.log('Linked user doc:', userDoc ? { email: userDoc.email, name: userDoc.name } : null)

    process.exit(0)
  } catch (err) {
    console.error('Error:', err && err.message ? err.message : err)
    process.exit(1)
  }
}

run()
