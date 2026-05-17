import mongoose, { Schema, Document, Types } from 'mongoose'

export interface IUser extends Document {
  _id: Types.ObjectId
  name: string
  email: string
  password?: string
  role: 'business_admin' | 'agent' | 'super_admin'
  company?: string
  businessName?: string
  businessType?: string
  industry?: string
  description?: string
  website?: string
  phone?: string
  address?: string
  profileCompleted: boolean
  freeCallsLeft: number
  approvalStatus: 'not_submitted' | 'pending' | 'approved' | 'rejected'
  approvalRequestedAt?: Date
  approvalReviewedAt?: Date
  approvalReviewedBy?: Types.ObjectId
  approvalNote?: string
  neoCallPhoneNumber?: string
  accountStatus?: 'active' | 'restricted'
  restrictionReason?: string
  restrictionUpdatedAt?: Date
  adminNotice?: string
  adminNoticeUpdatedAt?: Date
  phoneUpdatedAt?: Date
  // companyDatabaseUrl and audioFileUrl moved to AIConfig
  outbound_campaign_status?: string
  createdAt: Date
  updatedAt: Date
}

const UserSchema = new Schema<IUser>({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String },
  role: { type: String, enum: ['business_admin', 'agent', 'super_admin'], default: 'business_admin' },
  company: String,
  businessName: String,
  businessType: String,
  industry: String,
  description: String,
  website: String,
  phone: String,
  address: String,
  profileCompleted: { type: Boolean, default: false },
  freeCallsLeft: { type: Number, default: 50 },
  approvalStatus: { type: String, enum: ['not_submitted', 'pending', 'approved', 'rejected'], default: 'not_submitted' },
  approvalRequestedAt: Date,
  approvalReviewedAt: Date,
  approvalReviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  approvalNote: String,
  neoCallPhoneNumber: String,
  accountStatus: { type: String, enum: ['active', 'restricted'], default: 'active' },
  restrictionReason: String,
  restrictionUpdatedAt: Date,
  adminNotice: String,
  adminNoticeUpdatedAt: Date,
  phoneUpdatedAt: Date,
  // companyDatabaseUrl and audioFileUrl moved to AIConfig
  outbound_campaign_status: { type: String, default: 'inactive' },
}, { timestamps: true })

export default mongoose.models.User || mongoose.model<IUser>('User', UserSchema)