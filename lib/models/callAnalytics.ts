import mongoose, { Document, Schema, Types } from 'mongoose'

export interface ICallAnalytics extends Document {
  _id: Types.ObjectId
  userId: Types.ObjectId
  date: string
  totalCalls: number
  completedCalls: number
  missedCalls: number
  failedCalls: number
  avgDuration: number
  sentimentSummary: {
    positive: number
    negative: number
    neutral: number
  }
  topTopics: string[]
  createdAt: Date
  updatedAt: Date
}

const CallAnalyticsSchema: Schema<ICallAnalytics> = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    date: {
      type: String,
      required: true,
      trim: true,
    },
    totalCalls: {
      type: Number,
      default: 0,
      min: 0,
    },
    completedCalls: {
      type: Number,
      default: 0,
      min: 0,
    },
    missedCalls: {
      type: Number,
      default: 0,
      min: 0,
    },
    failedCalls: {
      type: Number,
      default: 0,
      min: 0,
    },
    avgDuration: {
      type: Number,
      default: 0,
      min: 0,
    },
    sentimentSummary: {
      positive: { type: Number, default: 0, min: 0 },
      negative: { type: Number, default: 0, min: 0 },
      neutral: { type: Number, default: 0, min: 0 },
    },
    topTopics: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
)

CallAnalyticsSchema.index({ userId: 1, date: 1 }, { unique: true })

export default mongoose.models.CallAnalytics || mongoose.model<ICallAnalytics>('CallAnalytics', CallAnalyticsSchema)