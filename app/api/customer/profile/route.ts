import { NextRequest, NextResponse } from 'next/server'
import { Types } from 'mongoose'
import dbConnect from '@/lib/mongodb'
import User from '@/lib/models/User'
import Auth from '@/lib/models/Auth'
import KnowledgeFile from '@/lib/models/KnowledgeFile'
import { deleteFile } from '@/lib/cloudinary-storage'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'

const requiredProfileFields = [
  'businessName',
  'businessType',
  'industry',
  'description',
  'website',
  'phone',
  'address',
] as const

type ProfileField = (typeof requiredProfileFields)[number]

function isProfileComplete(input: Partial<Record<ProfileField, string>>) {
  return requiredProfileFields.every((key) => {
    const value = input[key]
    return typeof value === 'string' && value.trim().length > 0
  })
}

async function getCustomerUser(auth: AuthPayload) {
  const authRecord = await Auth.findById(auth.userId).select('role userId').lean()

  if (!authRecord || authRecord.role !== 'customer') {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }

  const user = await User.findById(authRecord.userId)
  if (!user) {
    return { error: NextResponse.json({ error: 'User not found' }, { status: 404 }) }
  }

  return { user }
}

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const resolved = await getCustomerUser(authResult as AuthPayload)
    if (resolved.error) {
      return resolved.error
    }

    const user = resolved.user

    return NextResponse.json({
      profile: {
        businessName: user.businessName || '',
        businessType: user.businessType || '',
        industry: user.industry || '',
        description: user.description || '',
        website: user.website || '',
        phone: user.phone || '',
        address: user.address || '',
      },
      profileCompleted: !!user.profileCompleted,
      approvalStatus: user.approvalStatus || 'not_submitted',
      approvalRequestedAt: user.approvalRequestedAt || null,
      approvalReviewedAt: user.approvalReviewedAt || null,
      approvalNote: user.approvalNote || '',
      neoCallPhoneNumber: user.neoCallPhoneNumber || '',
      canUploadKnowledgeBase: true,
    })
  } catch (error) {
    console.error('Error fetching customer profile:', error)
    return NextResponse.json(
      { error: 'Failed to fetch customer profile' },
      { status: 500 }
    )
  }
}

export async function PUT(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }
    const auth = authResult as AuthPayload

    await dbConnect()

    const resolved = await getCustomerUser(auth)
    if (resolved.error) {
      return resolved.error
    }

    const user = resolved.user
    const body = await request.json()

    const profileInput: Record<ProfileField, string> = {
      businessName: typeof body.businessName === 'string' ? body.businessName.trim() : '',
      businessType: typeof body.businessType === 'string' ? body.businessType.trim() : '',
      industry: typeof body.industry === 'string' ? body.industry.trim() : '',
      description: typeof body.description === 'string' ? body.description.trim() : '',
      website: typeof body.website === 'string' ? body.website.trim() : '',
      phone: typeof body.phone === 'string' ? body.phone.trim() : '',
      address: typeof body.address === 'string' ? body.address.trim() : '',
    }

    const previousProfile: Record<ProfileField, string> = {
      businessName: user.businessName || '',
      businessType: user.businessType || '',
      industry: user.industry || '',
      description: user.description || '',
      website: user.website || '',
      phone: user.phone || '',
      address: user.address || '',
    }

    const wasApproved = user.approvalStatus === 'approved'
    const profileChanged = requiredProfileFields.some(
      (field) => previousProfile[field] !== profileInput[field]
    )
    let deletedKnowledgeBase = false

    const completed = isProfileComplete(profileInput)

    user.businessName = profileInput.businessName
    user.businessType = profileInput.businessType
    user.industry = profileInput.industry
    user.description = profileInput.description
    user.website = profileInput.website
    user.phone = profileInput.phone
    user.address = profileInput.address
    user.profileCompleted = completed

    if (!completed) {
      user.approvalStatus = 'not_submitted'
      user.approvalRequestedAt = undefined
      user.approvalReviewedAt = undefined
      user.approvalReviewedBy = undefined
      user.approvalNote = undefined
    } else if (wasApproved && profileChanged) {
      user.approvalStatus = 'pending'
      user.approvalRequestedAt = new Date()
      user.approvalReviewedAt = undefined
      user.approvalReviewedBy = undefined
      user.approvalNote = undefined
    }

    if (profileChanged) {
      const knowledgeFiles = await KnowledgeFile.find({
        userId: new Types.ObjectId(auth.userId),
      })
        .select('_id storageKey cloudinaryPublicId storageProvider')
        .lean()

      if (knowledgeFiles.length > 0) {
        await Promise.all(
          knowledgeFiles.map(async (file: any) => {
            const fileKey = file.storageKey || file.cloudinaryPublicId
            if (!fileKey) {
              return
            }
            try {
              await deleteFile(fileKey, file.storageProvider)
            } catch (storageError) {
              console.error('Failed to delete knowledge file from storage:', storageError)
            }
          })
        )

        await KnowledgeFile.deleteMany({
          _id: { $in: knowledgeFiles.map((file: any) => file._id) },
        })
        deletedKnowledgeBase = true
      }
    }

    await user.save()

    const baseMessage = completed
      ? user.approvalStatus === 'pending' && wasApproved && profileChanged
        ? 'Profile updated successfully.'
        : user.approvalStatus === 'approved'
        ? 'Profile saved. Approved profile remains active.'
        : 'Profile saved successfully.'
      : 'Profile saved. Complete all required fields before requesting approval.'

    return NextResponse.json({
      success: true,
      profileCompleted: user.profileCompleted,
      approvalStatus: user.approvalStatus,
      deletedKnowledgeBase,
      message: deletedKnowledgeBase
        ? `${baseMessage} Existing knowledge source was removed because the profile was edited.`
        : baseMessage,
    })
  } catch (error) {
    console.error('Error updating customer profile:', error)
    return NextResponse.json(
      { error: 'Failed to update customer profile' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }
    const auth = authResult as AuthPayload

    await dbConnect()

    const resolved = await getCustomerUser(auth)
    if (resolved.error) {
      return resolved.error
    }

    const user = resolved.user

    // Delete all knowledge files for this user
    const knowledgeFiles = await KnowledgeFile.find({
      userId: new Types.ObjectId(auth.userId),
    })
      .select('_id storageKey cloudinaryPublicId storageProvider')
      .lean()

    if (knowledgeFiles.length > 0) {
      await Promise.all(
        knowledgeFiles.map(async (file: any) => {
          const fileKey = file.storageKey || file.cloudinaryPublicId
          if (!fileKey) {
            return
          }
          try {
            await deleteFile(fileKey, file.storageProvider)
          } catch (storageError) {
            console.error('Failed to delete knowledge file from storage:', storageError)
          }
        })
      )

      await KnowledgeFile.deleteMany({
        _id: { $in: knowledgeFiles.map((file: any) => file._id) },
      })
    }

    // Reset profile information
    user.businessName = ''
    user.businessType = ''
    user.industry = ''
    user.description = ''
    user.website = ''
    user.phone = ''
    user.address = ''
    user.profileCompleted = false
    user.approvalStatus = 'not_submitted'
    user.approvalRequestedAt = undefined
    user.approvalReviewedAt = undefined
    user.approvalReviewedBy = undefined
    user.approvalNote = undefined
    user.neoCallPhoneNumber = ''

    await user.save()

    return NextResponse.json({
      success: true,
      message: 'Business profile deleted successfully',
    })
  } catch (error) {
    console.error('Error deleting customer profile:', error)
    return NextResponse.json(
      { error: 'Failed to delete customer profile' },
      { status: 500 }
    )
  }
}
