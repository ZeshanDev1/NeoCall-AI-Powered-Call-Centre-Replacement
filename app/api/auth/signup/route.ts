import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import User from '@/lib/models/User'
import Auth from '@/lib/models/Auth'
import AIConfig from '@/lib/models/AIConfig'
import { getPasswordPolicyMessage, isValidPasswordStrength } from '@/lib/auth-config'

export async function POST(request: NextRequest) {
  try {
    const { email, password, company, name } = await request.json()

    // Validation
    if (!email || !password || !company) {
      return NextResponse.json(
        { error: 'Email, password, and company are required' },
        { status: 400 }
      )
    }

    if (!isValidPasswordStrength(password)) {
      return NextResponse.json(
        { error: getPasswordPolicyMessage() },
        { status: 400 }
      )
    }

    // Connect to database
    await dbConnect()

    // Check if user already exists
    const existingAuth = await Auth.findOne({ email: email.toLowerCase() })
    if (existingAuth) {
      return NextResponse.json(
        { error: 'Email already registered' },
        { status: 409 }
      )
    }

    // Create user profile
    const user = new User({
      email: email.toLowerCase(),
      name: name || company,
      company,
    })

    const savedUser = await user.save()

    // Create auth record with hashed password
    const auth = new Auth({
      email: email.toLowerCase(),
      password, // Will be hashed by pre-save middleware
      role: 'customer',
      userId: savedUser._id,
    })

    const savedAuth = await auth.save()

    // Create default AIConfig for the new business
    await AIConfig.create({
      userId: savedUser._id,
      companyDatabaseUrl: '',
      preferences: {}
    })

    return NextResponse.json(
      {
        success: true,
        message: 'Account created successfully',
        user: {
          id: savedUser._id,
          email: savedUser.email,
          name: savedUser.name,
          company: savedUser.company,
        },
      },
      { status: 201 }
    )
  } catch (error: any) {
    console.error('Signup error:', error)

    // Handle duplicate key error
    if (error.code === 11000) {
      return NextResponse.json(
        { error: 'Email already registered' },
        { status: 409 }
      )
    }

    return NextResponse.json(
      { error: error.message || 'Signup failed' },
      { status: 500 }
    )
  }
}
