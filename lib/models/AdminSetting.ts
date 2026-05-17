import mongoose, { Document, Schema, Types } from 'mongoose'

export type AdminProfileRole = 'Super Admin' | 'Admin' | 'Finance Admin' | 'Support Admin' | 'Technical Admin'

export interface IAdminProfile {
  authId: Types.ObjectId
  userId: Types.ObjectId
  email: string
  name?: string
  role: AdminProfileRole
  createdAt: Date
}

export interface IAdminSetting extends Document {
  key: 'global'
  platformName: string
  supportEmail: string
  maintenanceMode: boolean
  defaultAdminRole: AdminProfileRole
  adminProfiles: IAdminProfile[]
  updatedBy?: Types.ObjectId
  createdAt: Date
  updatedAt: Date
}

const AdminProfileSchema = new Schema<IAdminProfile>(
  {
    authId: { type: Schema.Types.ObjectId, ref: 'Auth', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, trim: true },
    role: {
      type: String,
      enum: ['Super Admin', 'Admin', 'Finance Admin', 'Support Admin', 'Technical Admin'],
      default: 'Admin',
    },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
)

const AdminSettingSchema = new Schema<IAdminSetting>(
  {
    key: { type: String, enum: ['global'], unique: true, default: 'global' },
    platformName: { type: String, default: 'NeoCall', trim: true },
    supportEmail: { type: String, default: 'support@neocall.com', lowercase: true, trim: true },
    maintenanceMode: { type: Boolean, default: false },
    defaultAdminRole: {
      type: String,
      enum: ['Super Admin', 'Admin', 'Finance Admin', 'Support Admin', 'Technical Admin'],
      default: 'Admin',
    },
    adminProfiles: { type: [AdminProfileSchema], default: [] },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'Auth' },
  },
  { timestamps: true }
)

export default mongoose.models.AdminSetting || mongoose.model<IAdminSetting>('AdminSetting', AdminSettingSchema)
