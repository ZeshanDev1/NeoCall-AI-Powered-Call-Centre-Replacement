import mongoose, { Document, Schema, Types } from 'mongoose'

export interface IInvoice extends Document {
  _id: Types.ObjectId
  planId?: Types.ObjectId
  userId: Types.ObjectId
  invoiceNumber: string
  amount: number
  status: 'paid' | 'pending' | 'failed'
  date: Date
  createdAt: Date
  updatedAt: Date
}

const InvoiceSchema: Schema<IInvoice> = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ['paid', 'pending', 'failed'],
      default: 'pending',
    },
    date: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
)

export default mongoose.models.Invoice || mongoose.model<IInvoice>('Invoice', InvoiceSchema)
