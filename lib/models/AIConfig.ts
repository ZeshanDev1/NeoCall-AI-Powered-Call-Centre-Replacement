import mongoose, { Schema, Document, Types } from 'mongoose'

export interface IAIConfig extends Document {
  _id: Types.ObjectId
  userId: Types.ObjectId
  companyDatabaseUrl?: string
  audioFileUrl?: string
  preferences?: any
  createdAt: Date
  updatedAt: Date
}

const AIConfigSchema = new Schema<IAIConfig>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  companyDatabaseUrl: { type: String },
  audioFileUrl: { type: String },
  // Flexible object to store various AI preferences (behavior, languages, voice, etc.)
  preferences: { type: Schema.Types.Mixed, default: {} },
}, { timestamps: true })

export default mongoose.models.AIConfig || mongoose.model<IAIConfig>('AIConfig', AIConfigSchema)
