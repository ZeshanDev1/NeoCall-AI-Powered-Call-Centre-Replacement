import mongoose, { Document, Schema, Types } from 'mongoose'

export interface IPlan extends Document {
  _id: Types.ObjectId
  userId: Types.ObjectId
  planName: 'Basic' | 'Pro' | 'Enterprise'
  price: number
  callsPerMonth: number
  features: string[]
  renewalDate: Date
  status: 'active' | 'expired'
  paymentMethod: 'bank_transfer' | 'stripe'
  paymentStatus: 'pending_verification' | 'verified'
  transferReference?: string
  createdAt: Date
  updatedAt: Date
}

const PlanSchema: Schema<IPlan> = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    planName: {
      type: String,
      required: true,
      enum: ['Basic', 'Pro', 'Enterprise'],
    },
    price: {
      type: Number,
      default: 0,
    },
    callsPerMonth: {
      type: Number,
      default: 0,
    },
    features: {
      type: [String],
      default: [],
    },
    renewalDate: {
      type: Date,
    },
    status: {
      type: String,
      enum: ['active', 'expired'],
      default: 'active',
    },
    paymentMethod: {
      type: String,
      enum: ['bank_transfer', 'stripe'],
      default: 'stripe',
    },
    paymentStatus: {
      type: String,
      enum: ['pending_verification', 'verified'],
      default: 'pending_verification',
    },
    transferReference: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
)

export default mongoose.models.Plan || mongoose.model<IPlan>('Plan', PlanSchema)
