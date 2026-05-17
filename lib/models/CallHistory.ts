import mongoose, { Document, Schema } from 'mongoose'

export interface ICallHistory extends Document {
  _id: mongoose.Types.ObjectId
  userId: mongoose.Types.ObjectId
  agentId?: mongoose.Types.ObjectId
  callId: string
  duration: number
  status: 'completed' | 'missed' | 'failed'
  date: Date
  phoneNumber?: string
  transcript?: string
  knowledgeHits?: number
  sentiment?: 'positive' | 'negative' | 'neutral'
  topics?: string[]
  createdAt: Date
  updatedAt: Date
}

const CallHistorySchema = new Schema<ICallHistory>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    agentId: { type: Schema.Types.ObjectId, ref: 'User' },
    callId: { type: String, required: true, unique: true, trim: true },
    duration: { type: Number, required: true, default: 0 },
    status: { type: String, enum: ['completed', 'missed', 'failed'], required: true },
    date: { type: Date, required: true, default: Date.now, index: true },
    phoneNumber: { type: String, trim: true },
    transcript: { type: String },
    knowledgeHits: { type: Number, default: 0 },
    sentiment: { type: String, enum: ['positive', 'negative', 'neutral'] },
    topics: [{ type: String }],
  },
  { timestamps: true }
)

export default mongoose.models.CallHistory || mongoose.model<ICallHistory>('CallHistory', CallHistorySchema)