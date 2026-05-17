import mongoose, { Document, Schema, Types } from 'mongoose'

export type OutboundFileCampaignStatus = 'start' | 'stop' | 'complete' | 'idle'

export interface IOutboundLead {
  name: string
  email?: string
  phone: string
  reason?: string
  scheduledTime?: string
  status: 'scheduled' | 'rescheduled' | 'completed' | 'failed'
  errorMessage?: string
}

export interface IOutboundCampaign extends Document {
  _id: Types.ObjectId
  userId: Types.ObjectId
  filename: string
  mimeType: string
  size: number
  fileStatus: 'ready'
  storageProvider: 'cloudinary'
  storageKey: string
  storageUrl: string
  campaignStatus: OutboundFileCampaignStatus
  externalCampaignId?: string
  leads: IOutboundLead[]
  createdAt: Date
  updatedAt: Date
}

const OutboundLeadSchema = new Schema<IOutboundLead>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, trim: true },
    phone: { type: String, required: true, trim: true },
    reason: { type: String, trim: true },
    scheduledTime: { type: String, trim: true },
    status: { type: String, enum: ['scheduled', 'rescheduled', 'completed', 'failed'], default: 'scheduled' },
    errorMessage: { type: String, trim: true },
  },
  { _id: false }
)

const OutboundCampaignSchema = new Schema<IOutboundCampaign>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    filename: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    size: { type: Number, required: true, min: 0 },
    fileStatus: { type: String, enum: ['ready'], default: 'ready', required: true },
    storageProvider: { type: String, enum: ['cloudinary'], required: true },
    storageKey: { type: String, required: true, trim: true },
    storageUrl: { type: String, required: true, trim: true },
    campaignStatus: { type: String, enum: ['start', 'stop', 'complete', 'idle'], default: 'idle' },
    externalCampaignId: { type: String, trim: true },
    leads: { type: [OutboundLeadSchema], default: [] },
  },
  { timestamps: true, collection: 'outboundcampaignfiles' }
)

OutboundCampaignSchema.index({ userId: 1, createdAt: -1 })

const ExistingOutboundCampaign = mongoose.models.OutboundCampaign as mongoose.Model<IOutboundCampaign> | undefined

if (ExistingOutboundCampaign) {
  delete mongoose.models.OutboundCampaign
}

export default mongoose.model<IOutboundCampaign>('OutboundCampaign', OutboundCampaignSchema)
