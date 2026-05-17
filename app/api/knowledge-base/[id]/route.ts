import { NextRequest, NextResponse } from 'next/server'
import { Types } from 'mongoose'
import dbConnect from '@/lib/mongodb'
import KnowledgeFile from '@/lib/models/KnowledgeFile'
import User from '@/lib/models/User'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import { deleteFile, generateStorageKey, uploadFile } from '@/lib/cloudinary-storage'
import { requireActiveSubscription, resolveCustomerAccess } from '@/lib/subscription'

interface RouteParams {
  params: Promise<{ id: string }>
}

/**
 * GET /api/knowledge-base/[id]
 * Get details of a specific knowledge file
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }
    const auth = authResult as AuthPayload
    const { id } = await params

    if (!Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid file ID' }, { status: 400 })
    }

    await dbConnect()

    const billingAccess = await resolveCustomerAccess(auth)
    if (billingAccess.error) {
      return billingAccess.error
    }

    const file = await KnowledgeFile.findOne({
      _id: new Types.ObjectId(id),
      userId: billingAccess.userId,
    }).lean()

    if (!file) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 })
    }
    const result: any = {
      id: (file as any)._id.toString(),
      filename: (file as any).originalName,
      size: (file as any).size,
      mimeType: (file as any).mimeType,
      storageProvider: (file as any).storageProvider,
      storageKey: (file as any).storageKey,
      storageUrl: (file as any).storageUrl,
      cloudinaryPublicId: (file as any).cloudinaryPublicId,
      cloudinaryUrl: (file as any).cloudinaryUrl,
      status: (file as any).status,
      errorMessage: (file as any).errorMessage,
      createdAt: (file as any).createdAt,
      updatedAt: (file as any).updatedAt,
    }

    // If file is ready and a storage URL exists, try to fetch text content
    try {
      if (result.status === 'ready' && (result.storageUrl || result.cloudinaryUrl)) {
        const fetchUrl = result.storageUrl || result.cloudinaryUrl
        // Only attempt to fetch for likely-text mime types or small files
        const isLikelyText = typeof result.mimeType === 'string' && (result.mimeType.startsWith('text') || result.mimeType === 'application/json')
        const maxInlineSize = 5 * 1024 * 1024 // 5MB
        if (isLikelyText || (result.size && result.size <= maxInlineSize)) {
          try {
            const r = await fetch(fetchUrl as string)
            if (r.ok) {
              const text = await r.text()
              result.fullContent = text
            }
          } catch (fetchErr) {
            console.warn('Failed to fetch stored file content:', fetchErr)
          }
        }
      }
    } catch (innerErr) {
      console.warn('Error while attempting to include file content:', innerErr)
    }

    return NextResponse.json(result)
  } catch (error) {
    console.error('Error fetching knowledge file:', error)
    return NextResponse.json({ error: 'Failed to fetch knowledge file' }, { status: 500 })
  }
}

/**
 * DELETE /api/knowledge-base/[id]
 * Delete a knowledge file
 */
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }
    const auth = authResult as AuthPayload
    const { id } = await params

    if (!Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid file ID' }, { status: 400 })
    }

    await dbConnect()

    const billingAccess = await resolveCustomerAccess(auth)
    if (billingAccess.error) {
      return billingAccess.error
    }

    const file = await KnowledgeFile.findOne({
      _id: new Types.ObjectId(id),
      userId: billingAccess.userId,
    })

    if (!file) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 })
    }

    const fileKey = file.storageKey || file.cloudinaryPublicId
    if (fileKey) {
      try {
        await deleteFile(fileKey, file.storageProvider)
      } catch (cloudinaryError) {
        console.error('Failed to delete file from Cloudinary:', cloudinaryError)
        return NextResponse.json(
          {
            error: 'Failed to delete file from Cloudinary. Database record was preserved.',
          },
          { status: 502 }
        )
      }
    }

    await file.deleteOne()

    return NextResponse.json({
      message: 'File deleted successfully',
      cloudinarySynced: true,
    })
  } catch (error) {
    console.error('Error deleting knowledge file:', error)
    return NextResponse.json({ error: 'Failed to delete knowledge file' }, { status: 500 })
  }
}

/**
 * PUT /api/knowledge-base/[id]
 * Update file content
 */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }
    const auth = authResult as AuthPayload
    const { id } = await params

    if (!Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid file ID' }, { status: 400 })
    }

    const body = await request.json()
    const content = typeof body?.content === 'string' ? body.content : ''

    if (!content.trim()) {
      return NextResponse.json({ error: 'File content is required' }, { status: 400 })
    }

    const contentBuffer = Buffer.from(content, 'utf-8')
    const maxFileSize = 5 * 1024 * 1024
    if (contentBuffer.byteLength > maxFileSize) {
      return NextResponse.json({ error: 'File too large. Maximum size: 5MB' }, { status: 400 })
    }

    await dbConnect()

    const billingAccess = await resolveCustomerAccess(auth)
    if (billingAccess.error) {
      return billingAccess.error
    }

    const subscriptionError = requireActiveSubscription(
      billingAccess.hasActiveSubscription,
      'Knowledge source update requires completed payment. Please select or renew a plan in Billing.'
    )
    if (subscriptionError) {
      return subscriptionError
    }

    const user = await User.findById(billingAccess.authRecord.userId).select('approvalStatus').lean()
    if (!user || user.approvalStatus !== 'approved') {
      return NextResponse.json(
        {
          error: 'Knowledge source update is locked until your business profile is approved by admin',
        },
        { status: 403 }
      )
    }

    const file = await KnowledgeFile.findOne({
      _id: new Types.ObjectId(id),
      userId: billingAccess.userId,
    })

    if (!file) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 })
    }

    const fileName = file.originalName || file.filename || 'knowledge.txt'
    const previousFileKey = file.storageKey || file.cloudinaryPublicId || null
    const customerUserId = billingAccess.userId.toString()
    const storageKey = file.storageKey || file.cloudinaryPublicId || generateStorageKey(customerUserId, fileName)

    file.status = 'processing'
    file.errorMessage = undefined
    file.size = contentBuffer.byteLength
    file.storageKey = storageKey
    file.cloudinaryPublicId = storageKey
    await file.save()

    try {
      const storageResult = await uploadFile(storageKey, contentBuffer, file.mimeType || 'text/plain')

      file.status = 'ready'
      file.errorMessage = undefined
      file.storageProvider = storageResult.provider
      file.storageKey = storageResult.key
      file.storageUrl = storageResult.url
      if (storageResult.provider === 'cloudinary') {
        file.cloudinaryPublicId = storageResult.key
        file.cloudinaryUrl = storageResult.url
      }
      await file.save()

      let cloudinarySynced = true

      if (previousFileKey && previousFileKey !== storageResult.key) {
        try {
          await deleteFile(previousFileKey, 'cloudinary')
        } catch (cloudinaryCleanupError) {
          console.error('Failed to delete previous Cloudinary file during update:', cloudinaryCleanupError)
          cloudinarySynced = false
        }
      }

      return NextResponse.json({
        id: file._id.toString(),
        filename: file.originalName,
        size: file.size,
        status: file.status,
        cloudinarySynced,
        message: 'File updated successfully',
      })
    } catch (processingError: any) {
      console.error('Error updating knowledge file:', processingError)

      file.status = 'error'
      file.errorMessage = processingError.message || 'Failed to update file'
      await file.save()

      return NextResponse.json({ error: processingError.message || 'Failed to update file' }, { status: 500 })
    }
  } catch (error) {
    console.error('Error editing knowledge file:', error)
    return NextResponse.json({ error: 'Failed to edit knowledge file' }, { status: 500 })
  }
}
