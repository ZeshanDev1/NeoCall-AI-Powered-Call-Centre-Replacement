import mongoose, { Document, Schema, Types } from 'mongoose'
import * as bcrypt from 'bcryptjs'

export interface IAuth extends Document {
  _id: Types.ObjectId
  email: string
  password: string
  role: 'customer' | 'admin'
  userId: Types.ObjectId
  comparePassword(candidatePassword: string): Promise<boolean>
  createdAt: Date
  updatedAt: Date
}

const AuthSchema: Schema<IAuth> = new Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['customer', 'admin'],
      default: 'customer',
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
)

AuthSchema.pre('save', async function () {
  if (!this.isModified('password')) {
    return
  }

  const salt = await bcrypt.genSalt(10)
  this.password = await bcrypt.hash(this.password, salt)
})

AuthSchema.methods.comparePassword = async function (candidatePassword: string) {
  return bcrypt.compare(candidatePassword, this.password)
}

export default mongoose.models.Auth || mongoose.model<IAuth>('Auth', AuthSchema)
