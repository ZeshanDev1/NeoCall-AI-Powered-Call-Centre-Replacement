#!/usr/bin/env node

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Define schemas inline
const UserSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true },
  name: { type: String, required: true },
  company: String,
  phone: String,
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const AuthSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now }
});

const PlanSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  planName: String,
  price: Number,
  callsPerMonth: Number,
  features: [String],
  renewalDate: Date,
  status: { type: String, enum: ['active', 'expired'], default: 'active' },
  createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', UserSchema);
const Auth = mongoose.model('Auth', AuthSchema);
const Plan = mongoose.model('Plan', PlanSchema);

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  throw new Error('Please define MONGODB_URI in your environment before running seed script');
}

async function seedDatabase() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✓ Connected to MongoDB');

    // Clear existing data and drop indexes
    console.log('Clearing existing data...');
    try {
      await User.collection.drop();
    } catch (err) {
      // Collection doesn't exist yet, that's fine
    }
    try {
      await Auth.collection.drop();
    } catch (err) {}
    try {
      await Plan.collection.drop();
    } catch (err) {}
    console.log('✓ Cleared existing data');

    // Create sample users (allow overriding admin credentials via environment vars)
    console.log('Creating users...');

    const CUSTOMER_EMAIL = process.env.CUSTOMER_EMAIL || 'customer@example.com'
    const CUSTOMER_NAME = process.env.CUSTOMER_NAME || 'John Customer'
    const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@example.com'
    const ADMIN_NAME = process.env.ADMIN_NAME || 'Admin User'

    const customerUser = await User.create({
      email: CUSTOMER_EMAIL,
      name: CUSTOMER_NAME,
      company: 'Acme Corporation',
      phone: '+1-555-0100',
    })

    const adminUser = await User.create({
      email: ADMIN_EMAIL,
      name: ADMIN_NAME,
      company: 'NeoCall Inc',
      phone: '+1-555-0200',
    })

    console.log('✓ Created users')

    // Create auth records with hashed passwords
    console.log('Creating auth records...')
    const salt = await bcrypt.genSalt(10)

    const DEFAULT_PASSWORD = 'password123'
    const customerPassword = process.env.CUSTOMER_PASSWORD || DEFAULT_PASSWORD
    const adminPassword = process.env.ADMIN_PASSWORD || DEFAULT_PASSWORD

    const hashedCustomerPassword = await bcrypt.hash(customerPassword, salt)
    const hashedAdminPassword = await bcrypt.hash(adminPassword, salt)

    await Auth.create([
      {
        email: CUSTOMER_EMAIL,
        password: hashedCustomerPassword,
        role: 'customer',
        userId: customerUser._id,
      },
      {
        email: ADMIN_EMAIL,
        password: hashedAdminPassword,
        role: 'admin',
        userId: adminUser._id,
      },
    ])

    console.log('✓ Created auth records')

    // Create plans
    console.log('Creating plans...');
    const renewalDate = new Date();
    renewalDate.setMonth(renewalDate.getMonth() + 1);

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
    ]);
    console.log('✓ Created plans');

    console.log('\n✅ Database seeding completed successfully!\n');
    console.log('Demo Credentials:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Customer:');
    console.log('  Email:    customer@example.com');
    console.log('  Password: password123');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Admin:');
    console.log('  Email:    admin@example.com');
    console.log('  Password: password123');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    process.exit(0);
  } catch (error) {
    console.error('❌ Seeding error:', error.message);
    process.exit(1);
  }
}

seedDatabase();
