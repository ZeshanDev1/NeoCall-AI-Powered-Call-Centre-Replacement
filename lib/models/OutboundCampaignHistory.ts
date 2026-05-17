import mongoose, { Document, Schema, Types } from 'mongoose'

export interface IOutboundCampaignHistory extends Document {
  _id: Types.ObjectId
  userId: Types.ObjectId
  campaignId: Types.ObjectId
  filename: string
  storageUrl?: string
  status: string
  totals: {
    total: number
    completed: number
    failed: number
    scheduled: number
    rescheduled: number
    progress: number
  }
  deletedAt: Date
  createdAt: Date
  updatedAt: Date
}

const TotalsSchema = new Schema(
  {
    total: { type: Number, default: 0 },
    completed: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    scheduled: { type: Number, default: 0 },
    rescheduled: { type: Number, default: 0 },
    progress: { type: Number, default: 0 },
  },
  { _id: false }
)

const OutboundCampaignHistorySchema = new Schema<IOutboundCampaignHistory>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    campaignId: { type: Schema.Types.ObjectId, ref: 'OutboundCampaign', required: true },
    filename: { type: String, required: true, trim: true },
    storageUrl: { type: String, trim: true },
    status: { type: String, default: 'deleted' },
    totals: { type: TotalsSchema, default: () => ({}) },
    deletedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true, collection: 'outboundcampaignhistories' }
)

OutboundCampaignHistorySchema.index({ userId: 1, deletedAt: -1 })

const ExistingOutboundCampaignHistory =
  mongoose.models.OutboundCampaignHistory as mongoose.Model<IOutboundCampaignHistory> | undefined

if (ExistingOutboundCampaignHistory) {
  delete mongoose.models.OutboundCampaignHistory
}

export default mongoose.model<IOutboundCampaignHistory>('OutboundCampaignHistory', OutboundCampaignHistorySchema)
