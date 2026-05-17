import mongoose, { Document, Schema, Types } from 'mongoose'

export interface IKnowledgeFile extends Document {
  _id: Types.ObjectId
  userId: Types.ObjectId
  filename: string
  originalName: string
  mimeType: string
  size: number
  storageProvider: 'cloudinary'
  storageKey?: string
  storageUrl?: string
  cloudinaryPublicId?: string
  cloudinaryUrl?: string
  status: 'processing' | 'ready' | 'error'
  errorMessage?: string
  createdAt: Date
  updatedAt: Date
}

const KnowledgeFileSchema: Schema<IKnowledgeFile> = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    filename: {
      type: String,
      required: true,
      trim: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
    },
    mimeType: {
      type: String,
      required: true,
      trim: true,
    },
    size: {
      type: Number,
      required: true,
      min: 0,
    },
    storageProvider: {
      type: String,
      enum: ['cloudinary'],
      default: 'cloudinary',
    },
    storageKey: {
      type: String,
      trim: true,
    },
    storageUrl: {
      type: String,
      trim: true,
    },
    cloudinaryPublicId: {
      type: String,
      trim: true,
    },
    cloudinaryUrl: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: ['processing', 'ready', 'error'],
      default: 'processing',
      index: true,
    },
    errorMessage: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
)

KnowledgeFileSchema.index({ userId: 1, createdAt: -1 })

const existingModel = mongoose.models.KnowledgeFile as mongoose.Model<IKnowledgeFile> | undefined

if (existingModel) {
  const enumValues = (existingModel.schema.path('storageProvider') as any)?.enumValues as string[] | undefined
  if (!enumValues || enumValues.length !== 1 || enumValues[0] !== 'cloudinary') {
    delete mongoose.models.KnowledgeFile
  }
}

export default (mongoose.models.KnowledgeFile as mongoose.Model<IKnowledgeFile>) ||
  mongoose.model<IKnowledgeFile>('KnowledgeFile', KnowledgeFileSchema)