import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import User from '@/lib/models/User'
import AIConfig from '@/lib/models/AIConfig'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import { resolveCustomerAccess } from '@/lib/subscription'
import { generateVoiceCloneStorageKey, uploadFile, deleteFile } from '@/lib/cloudinary-storage'
import mongoose from 'mongoose'

export const dynamic = 'force-dynamic'
export const maxDuration = 60 // 60 seconds for timeout (default is 30)

async function getCustomerUser(auth: AuthPayload) {
  try {
    const billingAccess = await resolveCustomerAccess(auth)
    if (billingAccess.error) {
      return { error: billingAccess.error }
    }

    const user = await User.findById(billingAccess.userId)
    if (!user) {
      return { error: 'User not found' }
    }

    return { user }
  } catch (err: any) {
    console.error('Error in getCustomerUser:', err)
    return { error: err.message || 'Failed to get user' }
  }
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
      return NextResponse.json({ error: resolved.error }, { status: 401 })
    }

    const user = resolved.user
    const config = await AIConfig.findOne({ userId: user._id })

    if (!config?.audioFileUrl) {
      return NextResponse.json({
        voiceFile: null,
      })
    }

    return NextResponse.json({
      voiceFile: {
        fileName: config.audioFileUrl.split('/').pop() || 'Voice File',
        fileUrl: config.audioFileUrl,
        uploadedAt: config.updatedAt?.toLocaleString() || 'Unknown',
      },
    })
  } catch (error: any) {
    console.error('Error fetching voice cloning config:', error)
    return NextResponse.json({ error: 'Failed to fetch voice cloning config' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  let user: any = null
  try {
    console.log('Voice upload request received')
    console.log('Request method:', request.method)
    console.log('Request headers:', Object.fromEntries(request.headers.entries()))
    
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      console.log('Auth failed - returning error response')
      return authResult
    }

    console.log('Auth successful, userId:', (authResult as AuthPayload).userId)

    await dbConnect()

    const resolved = await getCustomerUser(authResult as AuthPayload)
    if (resolved.error) {
      console.log('Customer access resolution failed')
      return resolved.error
    }

    user = resolved.user
    console.log('User authenticated and has customer access:', user._id, user.email)

    let formData: FormData
    try {
      console.log('Parsing FormData...')
      // Get the body with streaming if needed
      const contentType = request.headers.get('content-type')
      console.log('Content-Type:', contentType)
      
      if (contentType && contentType.includes('multipart/form-data')) {
        formData = await request.formData()
      } else {
        return NextResponse.json({ error: 'Content-Type must be multipart/form-data' }, { status: 400 })
      }
      console.log('FormData parsed successfully')
    } catch (err: any) {
      console.error('Error parsing FormData:', err)
      return NextResponse.json({ error: 'Invalid form data: ' + (err.message || 'Failed to parse') }, { status: 400 })
    }

    const file = formData.get('file') as File

    if (!file) {
      console.error('No file in FormData')
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    if (!(file instanceof File)) {
      console.error('Invalid file format')
      return NextResponse.json({ error: 'Invalid file format' }, { status: 400 })
    }

    console.log('File received:', {
      name: file.name,
      size: file.size,
      type: file.type,
      sizeMB: (file.size / (1024 * 1024)).toFixed(2)
    })

    // Validate file type
    if (file.type !== 'audio/wav' && !file.name.toLowerCase().endsWith('.wav')) {
      return NextResponse.json({ error: 'Only .WAV files are allowed' }, { status: 400 })
    }

    // Validate file size (max 100MB)
    if (file.size > 100 * 1024 * 1024) {
      return NextResponse.json({ error: 'File size must not exceed 100MB' }, { status: 400 })
    }

    if (file.size < 1024) {
      return NextResponse.json({ error: 'File size is too small' }, { status: 400 })
    }

    // Read file buffer
    let buffer: ArrayBuffer
    try {
      console.log('Reading file buffer...')
      buffer = await file.arrayBuffer()
      console.log('File buffer read successfully, size:', buffer.byteLength)
    } catch (err: any) {
      console.error('Error reading file:', err)
      return NextResponse.json({ error: 'Failed to read file: ' + (err.message || 'Unknown error') }, { status: 400 })
    }

    const fileBuffer = Buffer.from(buffer)

    // Validate WAV file structure and extract audio info
    console.log('Validating WAV file...')
    const audioInfo = validateAndParseWavFile(fileBuffer)
    if (!audioInfo.valid) {
      console.error('WAV validation failed:', audioInfo.error)
      return NextResponse.json({ error: audioInfo.error }, { status: 400 })
    }

    console.log('WAV validation passed. Duration:', audioInfo.duration, 'Channels:', audioInfo.channels)

    const duration = audioInfo.duration!
    const channels = audioInfo.channels!

    // Check duration (30 seconds to 5 minutes)
    if (duration < 30) {
      return NextResponse.json({ error: 'Voice file must be at least 30 seconds long' }, { status: 400 })
    }

    if (duration > 300) {
      return NextResponse.json({ error: 'Voice file must not exceed 5 minutes' }, { status: 400 })
    }

    // Check if mono (1 channel)
    if (channels !== 1) {
      return NextResponse.json({ error: `Voice file must be mono (1 channel). Your file has ${channels} channels` }, { status: 400 })
    }

    // Upload file to Cloudinary
    let uploadResult
    try {
      console.log('Uploading to Cloudinary...')
      const storageKey = generateVoiceCloneStorageKey(user._id.toString(), file.name)
      uploadResult = await uploadFile(storageKey, fileBuffer, file.type || 'audio/wav')
      console.log('Cloudinary upload successful:', uploadResult.url)
    } catch (err: any) {
      console.error('Error uploading to Cloudinary:', err)
      return NextResponse.json({ error: 'Failed to upload file to storage: ' + (err.message || 'Unknown error') }, { status: 500 })
    }

    // Save to AIConfig with audioFileUrl field
    let config
    try {
      console.log('Saving to database...')
      config = await AIConfig.findOneAndUpdate(
        { userId: user._id },
        {
          $set: {
            audioFileUrl: uploadResult.url,
            'preferences.voiceCloning': {
              fileName: file.name,
              fileSize: formatFileSize(file.size),
              duration: formatDuration(duration),
              channels: `${channels} channel${channels > 1 ? 's' : ''}`,
              uploadedAt: new Date().toLocaleString(),
              fileUrl: uploadResult.url,
              storageKey: uploadResult.key,
            },
          },
        },
        { new: true, upsert: true }
      )
      console.log('Database save successful, config ID:', config._id)
    } catch (err: any) {
      console.error('Error saving to database:', err)
      return NextResponse.json({ error: 'Failed to save file info: ' + (err.message || 'Unknown error') }, { status: 500 })
    }

    const response = {
      success: true,
      voiceFile: {
        fileName: file.name,
        fileSize: formatFileSize(file.size),
        duration: formatDuration(duration),
        channels: `${channels} channel${channels > 1 ? 's' : ''}`,
        uploadedAt: new Date().toLocaleString(),
        fileUrl: uploadResult.url,
      },
      message: 'Voice file uploaded successfully',
    }

    console.log('Sending response')
    return NextResponse.json(response, { 
      status: 200,
      headers: {
        'Content-Type': 'application/json',
      }
    })
  } catch (error: any) {
    console.error('Error uploading voice file:', error)
    return NextResponse.json({ 
      error: error.message || 'Failed to upload voice file',
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const resolved = await getCustomerUser(authResult as AuthPayload)
    if (resolved.error) {
      return NextResponse.json({ error: resolved.error }, { status: 401 })
    }

    const user = resolved.user

    // Get current config to find storage key
    const config = await AIConfig.findOne({ userId: user._id })
    const storageKey = config?.preferences?.voiceCloning?.storageKey

    if (storageKey) {
      try {
        await deleteFile(storageKey)
      } catch (err: any) {
        console.error('Error deleting from Cloudinary:', err)
        // Continue even if delete fails
      }
    }

    // Remove voice cloning data from AIConfig
    try {
      await AIConfig.findOneAndUpdate(
        { userId: user._id },
        {
          $unset: {
            audioFileUrl: 1,
            'preferences.voiceCloning': 1,
          },
        }
      )
    } catch (err: any) {
      console.error('Error updating database:', err)
      return NextResponse.json({ error: 'Failed to delete file info: ' + (err.message || 'Unknown error') }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      message: 'Voice file deleted successfully',
    }, { status: 200 })
  } catch (error: any) {
    console.error('Error deleting voice file:', error)
    return NextResponse.json({ 
      error: error.message || 'Failed to delete voice file',
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    }, { status: 500 })
  }
}

// Helper functions

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i]
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = Math.round(seconds % 60)
  return `${mins}m ${secs}s`
}

interface AudioInfo {
  valid: boolean
  error?: string
  duration?: number
  channels?: number
}

function validateAndParseWavFile(buffer: Buffer): AudioInfo {
  // Check minimum WAV file size (44 bytes for header)
  if (buffer.length < 44) {
    return { valid: false, error: 'Invalid WAV file: too small' }
  }

  // Check RIFF header
  if (buffer.toString('ascii', 0, 4) !== 'RIFF') {
    return { valid: false, error: 'Invalid WAV file: missing RIFF header' }
  }

  // Check WAVE format
  if (buffer.toString('ascii', 8, 12) !== 'WAVE') {
    return { valid: false, error: 'Invalid WAV file: missing WAVE format' }
  }

  try {
    // Find fmt chunk
    let fmtOffset = 12
    let audioFormat = 0
    let numChannels = 0
    let sampleRate = 0
    let byteRate = 0
    let blockAlign = 0
    let bitsPerSample = 0

    // Parse chunks
    while (fmtOffset < buffer.length - 8) {
      const chunkId = buffer.toString('ascii', fmtOffset, fmtOffset + 4)
      const chunkSize = buffer.readUInt32LE(fmtOffset + 4)

      if (chunkId === 'fmt ') {
        audioFormat = buffer.readUInt16LE(fmtOffset + 8)
        numChannels = buffer.readUInt16LE(fmtOffset + 10)
        sampleRate = buffer.readUInt32LE(fmtOffset + 12)
        byteRate = buffer.readUInt32LE(fmtOffset + 16)
        blockAlign = buffer.readUInt16LE(fmtOffset + 20)
        bitsPerSample = buffer.readUInt16LE(fmtOffset + 22)
        break
      }

      fmtOffset += 8 + chunkSize
    }

    if (audioFormat === 0 || numChannels === 0 || sampleRate === 0 || bitsPerSample === 0) {
      return { valid: false, error: 'Invalid WAV file: missing fmt chunk' }
    }

    const supportedFormats = new Set([1, 3, 65534])
    if (!supportedFormats.has(audioFormat)) {
      return { valid: false, error: 'Unsupported WAV encoding. Please export as PCM or IEEE float.' }
    }

    // Find data chunk
    let dataOffset = 12
    let dataSize = 0

    while (dataOffset < buffer.length - 8) {
      const chunkId = buffer.toString('ascii', dataOffset, dataOffset + 4)
      const chunkSize = buffer.readUInt32LE(dataOffset + 4)

      if (chunkId === 'data') {
        dataSize = chunkSize
        break
      }

      dataOffset += 8 + chunkSize
    }

    if (dataSize === 0) {
      return { valid: false, error: 'Invalid WAV file: no data chunk found' }
    }

    let duration = 0
    if (byteRate > 0) {
      duration = dataSize / byteRate
    } else {
      const frameCount = dataSize / (numChannels * (bitsPerSample / 8))
      duration = frameCount / sampleRate
    }

    return {
      valid: true,
      duration,
      channels: numChannels,
    }
  } catch (err) {
    return { valid: false, error: 'Failed to parse WAV file' }
  }
}
