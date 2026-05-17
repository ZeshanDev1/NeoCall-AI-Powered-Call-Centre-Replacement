import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import Invoice from '@/lib/models/Invoice'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import { resolveCustomerAccess } from '@/lib/subscription'

function sanitizeFileName(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, '_')
}

function escapePdfText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

function buildStyledInvoicePdf(data: {
  invoiceNumber: string
  invoiceDate: string
  amount: string
  status: string
}): Buffer {
  const status = String(data.status || 'PENDING').toUpperCase()
  const statusColor =
    status === 'PAID'
      ? '0.10 0.62 0.33'
      : status === 'PENDING'
        ? '0.86 0.53 0.04'
        : '0.86 0.21 0.27'

  const content = [
    // Header background
    'q',
    '0.09 0.13 0.25 rg',
    '0 750 595 92 re',
    'f',
    'Q',

    // Header text
    'BT',
    '/F2 30 Tf',
    '1 1 1 rg',
    `1 0 0 1 48 796 Tm (${escapePdfText('NeoCall')}) Tj`,
    '/F1 11 Tf',
    `1 0 0 1 50 776 Tm (${escapePdfText('Billing and Subscription Platform')}) Tj`,
    '/F2 19 Tf',
    `1 0 0 1 430 792 Tm (${escapePdfText('INVOICE')}) Tj`,
    'ET',

    // Invoice metadata block
    'q',
    '0.96 0.97 0.99 rg',
    '40 640 515 88 re',
    'f',
    'Q',

    'BT',
    '/F2 12 Tf',
    '0.13 0.15 0.20 rg',
    `1 0 0 1 56 703 Tm (${escapePdfText('Invoice Number')}) Tj`,
    `1 0 0 1 250 703 Tm (${escapePdfText('Invoice Date')}) Tj`,
    `1 0 0 1 430 703 Tm (${escapePdfText('Status')}) Tj`,
    '/F1 12 Tf',
    `1 0 0 1 56 682 Tm (${escapePdfText(data.invoiceNumber)}) Tj`,
    `1 0 0 1 250 682 Tm (${escapePdfText(data.invoiceDate)}) Tj`,
    'ET',

    // Status badge
    'q',
    `${statusColor} rg`,
    '430 666 95 26 re',
    'f',
    'Q',
    'BT',
    '/F2 11 Tf',
    '1 1 1 rg',
    `1 0 0 1 456 675 Tm (${escapePdfText(status)}) Tj`,
    'ET',

    // Bill from section
    'BT',
    '/F2 13 Tf',
    '0.13 0.15 0.20 rg',
    `1 0 0 1 48 612 Tm (${escapePdfText('Bill From')}) Tj`,
    '/F1 11 Tf',
    `1 0 0 1 48 592 Tm (${escapePdfText('NeoCall Technologies')}) Tj`,
    `1 0 0 1 48 576 Tm (${escapePdfText('support@neocall.ai')}) Tj`,
    `1 0 0 1 48 560 Tm (${escapePdfText('www.neocall.ai')}) Tj`,
    'ET',

    // Bill to section
    'BT',
    '/F2 13 Tf',
    '0.13 0.15 0.20 rg',
    `1 0 0 1 330 612 Tm (${escapePdfText('Bill To')}) Tj`,
    '/F1 11 Tf',
    `1 0 0 1 330 592 Tm (${escapePdfText('NeoCall Customer')}) Tj`,
    `1 0 0 1 330 576 Tm (${escapePdfText('Delivered electronically')}) Tj`,
    'ET',

    // Line items table
    'q',
    '0.13 0.15 0.20 rg',
    '40 520 515 1 re f',
    'Q',
    'BT',
    '/F2 12 Tf',
    '0.13 0.15 0.20 rg',
    `1 0 0 1 50 498 Tm (${escapePdfText('Description')}) Tj`,
    `1 0 0 1 410 498 Tm (${escapePdfText('Amount')}) Tj`,
    '/F1 11 Tf',
    `1 0 0 1 50 474 Tm (${escapePdfText('NeoCall Monthly Subscription')}) Tj`,
    `1 0 0 1 410 474 Tm (${escapePdfText('$' + data.amount)}) Tj`,
    'ET',
    'q',
    '0.90 0.92 0.95 rg',
    '40 448 515 1 re f',
    'Q',

    // Total block
    'q',
    '0.97 0.98 1.00 rg',
    '325 370 230 66 re',
    'f',
    'Q',
    'BT',
    '/F2 12 Tf',
    '0.13 0.15 0.20 rg',
    `1 0 0 1 340 414 Tm (${escapePdfText('Total Due')}) Tj`,
    '/F2 20 Tf',
    `1 0 0 1 438 396 Tm (${escapePdfText('$' + data.amount)}) Tj`,
    'ET',

    // Footer note
    'BT',
    '/F1 10 Tf',
    '0.35 0.39 0.46 rg',
    `1 0 0 1 48 126 Tm (${escapePdfText('Thank you for choosing NeoCall. This invoice was generated automatically.')}) Tj`,
    `1 0 0 1 48 110 Tm (${escapePdfText('For billing support, contact support@neocall.ai')}) Tj`,
    'ET',
  ].join('\n')

  const streamLength = Buffer.byteLength(content, 'utf8')
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Count 1 /Kids [3 0 R] >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 6 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${streamLength} >>\nstream\n${content}\nendstream\nendobj\n`,
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
  ]

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = [0]

  for (const object of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'))
    pdf += object
  }

  const startXref = Buffer.byteLength(pdf, 'utf8')
  let xref = `xref\n0 ${objects.length + 1}\n`
  xref += '0000000000 65535 f \n'

  for (let i = 1; i < offsets.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }

  const trailer = [
    'trailer',
    `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
    'startxref',
    String(startXref),
    '%%EOF',
  ].join('\n')

  return Buffer.from(pdf + xref + trailer, 'utf8')
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ invoiceNumber: string }> }
) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const resolved = await resolveCustomerAccess(authResult as AuthPayload)
    if (resolved.error) {
      return resolved.error
    }

    const { userId } = resolved
    const { invoiceNumber } = await params
    const decodedInvoiceNumber = decodeURIComponent(invoiceNumber || '').trim()

    if (!decodedInvoiceNumber) {
      return NextResponse.json({ error: 'Invoice number is required' }, { status: 400 })
    }

    const invoice = await Invoice.findOne({ userId, invoiceNumber: decodedInvoiceNumber }).lean()
    if (!invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
    }

    const amount = Number(invoice.amount || 0).toFixed(2)
    const invoiceDate = invoice.date ? new Date(invoice.date).toISOString().split('T')[0] : 'N/A'
    const status = String(invoice.status || '').toUpperCase()

    const pdfBytes = buildStyledInvoicePdf({
      invoiceNumber: invoice.invoiceNumber,
      invoiceDate,
      amount,
      status,
    })

    const safeFileName = sanitizeFileName(invoice.invoiceNumber)

    return new NextResponse(new Uint8Array(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${safeFileName}.pdf"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    console.error('Error downloading invoice:', error)
    return NextResponse.json({ error: 'Failed to download invoice' }, { status: 500 })
  }
}
