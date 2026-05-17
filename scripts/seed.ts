import mongoose from 'mongoose'
import User from '../lib/models/User'
import Auth from '../lib/models/Auth'
import Plan from '../lib/models/Plan'
import bcrypt from 'bcryptjs'

const MONGODB_URI = process.env.MONGODB_URI

if (!MONGODB_URI) {
  throw new Error('Please define MONGODB_URI in your environment before running seed script')
}

async function seedDatabase() {
  try {
    // Connect to MongoDB
    await mongoose.connect(MONGODB_URI)
    console.log('Connected to MongoDB')

    // Clear existing data
    await User.deleteMany({})
    await Auth.deleteMany({})
    await Plan.deleteMany({})
    console.log('Cleared existing data')

    // Create sample users
    const customerUser = await User.create({
      email: 'customer@example.com',
      name: 'John Customer',
      company: 'Acme Corporation',
      phone: '+1-555-0100',
    })

    const adminUser = await User.create({
      email: 'admin@example.com',
      name: 'Admin User',
      company: 'NeoCall Inc',
      phone: '+1-555-0200',
    })

    console.log('Created users')

    // Create auth records with hashed passwords
    const salt = await bcrypt.genSalt(10)
    const hashedPassword = await bcrypt.hash('password123', salt)

    await Auth.create([
      {
        email: 'customer@example.com',
        password: hashedPassword,
        role: 'customer',
        userId: customerUser._id,
      },
      {
        email: 'admin@example.com',
        password: hashedPassword,
        role: 'admin',
        userId: adminUser._id,
      },
    ])

    console.log('Created auth records')

    // Create plans
    const renewalDate = new Date()
    renewalDate.setMonth(renewalDate.getMonth() + 1)

    await Plan.create([
      {
        userId: customerUser._id,
        planName: 'Starter',
        price: 299,
        callsPerMonth: 1000,
        features: [
          '1,000 calls/month',
          'Basic AI customization',
          'Email support',
          '1 user account',
        ],
        renewalDate,
        status: 'active',
      },
      {
        userId: adminUser._id,
        planName: 'Enterprise',
        price: 999,
        callsPerMonth: 50000,
        features: [
          '50,000 calls/month',
          'Advanced AI customization',
          'Priority support',
          'Unlimited user accounts',
          'Advanced analytics',
        ],
        renewalDate,
        status: 'active',
      },
    ])

    console.log('Created plans')

    console.log('✅ Database seeding completed successfully!')
    console.log('\nDemo Credentials:')
    console.log('Customer:')
    console.log('  Email: customer@example.com')
    console.log('  Password: password123')
    console.log('\nAdmin:')
    console.log('  Email: admin@example.com')
    console.log('  Password: password123')

    process.exit(0)
  } catch (error) {
    console.error('Seeding error:', error)
    process.exit(1)
  }
}

seedDatabase()
