import mongoose, { Document, Schema } from 'mongoose'
import { FixedPlanConfig } from '@/lib/subscription'

export interface IBillingPlanConfig extends FixedPlanConfig {
  enabled: boolean
}

export interface IBillingConfig extends Document {
  key: 'global'
  plans: IBillingPlanConfig[]
  updatedBy?: mongoose.Types.ObjectId
  createdAt: Date
  updatedAt: Date
}

const BillingPlanSchema = new Schema<IBillingPlanConfig>(
  {
    planName: { type: String, required: true, enum: ['Basic', 'Pro', 'Enterprise'] },
    price: { type: Number, required: true, min: 0 },
    callsPerMonth: { type: Number, required: true, min: 0 },
    features: { type: [String], default: [] },
    enabled: { type: Boolean, default: true },
  },
  { _id: false }
)

const BillingConfigSchema = new Schema<IBillingConfig>(
  {
    key: { type: String, enum: ['global'], unique: true, default: 'global' },
    plans: { type: [BillingPlanSchema], default: [] },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'Auth' },
  },
  { timestamps: true }
)

export default mongoose.models.BillingConfig || mongoose.model<IBillingConfig>('BillingConfig', BillingConfigSchema)
