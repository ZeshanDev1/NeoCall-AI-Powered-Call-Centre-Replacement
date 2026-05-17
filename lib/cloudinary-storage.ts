import { v2 as cloudinary } from 'cloudinary'

const CLOUDINARY_UPLOAD_TIMEOUT_MS = Number(process.env.CLOUDINARY_UPLOAD_TIMEOUT_MS || '120000')

type CloudinaryConfig = {
  cloudName?: string
  apiKey?: string
  apiSecret?: string
  uploadPrefix?: string
}

function getTimestampPrefix(): string {
  return Date.now().toString(36)
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_')
}

export function generateStorageKey(userId: string, filename: string): string {
  const safeName = sanitizeFilename(filename)
  return `knowledge-base/${userId}/${getTimestampPrefix()}-${safeName}`
}

export function generateOutboundStorageKey(userId: string, filename: string): string {
  const safeName = sanitizeFilename(filename)
  return `outbound-campaign/${userId}/${getTimestampPrefix()}-${safeName}`
}

export function generateVoiceCloneStorageKey(userId: string, filename: string): string {
  const safeName = sanitizeFilename(filename)
  return `voice-cloning/${userId}/${getTimestampPrefix()}-${safeName}`
}

function getCloudinaryConfig(): CloudinaryConfig {
  return {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
    uploadPrefix: process.env.CLOUDINARY_UPLOAD_PREFIX,
  }
}

function hasCloudinaryConfig(config: CloudinaryConfig): boolean {
  return Boolean(config.cloudName && config.apiKey && config.apiSecret)
}

function configureCloudinary(config: CloudinaryConfig): void {
  cloudinary.config({
    cloud_name: config.cloudName,
    api_key: config.apiKey,
    api_secret: config.apiSecret,
    upload_prefix: config.uploadPrefix,
    secure: true,
  })
}

type StorageUploadResult = {
  provider: 'cloudinary'
  key: string
  url: string
}

async function uploadCloudinary(key: string, body: Buffer): Promise<StorageUploadResult> {
  const config = getCloudinaryConfig()
  configureCloudinary(config)

  const dataUri = `data:application/octet-stream;base64,${body.toString('base64')}`

  const uploadPromise = cloudinary.uploader.upload(dataUri, {
    public_id: key,
    overwrite: true,
    resource_type: 'raw',
    use_filename: false,
  }) as Promise<{ public_id: string; secure_url: string }>

  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => {
      reject(new Error(`Cloudinary upload timed out after ${CLOUDINARY_UPLOAD_TIMEOUT_MS}ms`))
    }, CLOUDINARY_UPLOAD_TIMEOUT_MS)
  })

  const uploadResult = await Promise.race([uploadPromise, timeoutPromise])

  return {
    provider: 'cloudinary',
    key: uploadResult.public_id,
    url: uploadResult.secure_url,
  }
}

async function deleteCloudinary(key: string): Promise<void> {
  const config = getCloudinaryConfig()
  configureCloudinary(config)
  await cloudinary.uploader.destroy(key, { resource_type: 'raw' })
}

export async function uploadFile(
  key: string,
  body: Buffer,
  _contentType: string
): Promise<StorageUploadResult> {
  const config = getCloudinaryConfig()
  if (!hasCloudinaryConfig(config)) {
    throw new Error('Cloudinary storage is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET.')
  }

  return uploadCloudinary(key, body)
}

export async function deleteFile(key: string, _provider?: 'cloudinary'): Promise<void> {
  const config = getCloudinaryConfig()
  if (!hasCloudinaryConfig(config)) {
    throw new Error('Cloudinary storage is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET.')
  }

  await deleteCloudinary(key)
}
