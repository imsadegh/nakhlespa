import { NextRequest, NextResponse } from 'next/server'
import { verification } from '@/db/schema'
import { db } from '@/lib/db'
import { and, count, eq, gte } from 'drizzle-orm'
import { sendOtpSms } from '@/lib/smsir'
import { normalizeOtpDigits } from '@/lib/customer-otp'
import { createHash, randomInt } from 'crypto'

function hashCode(code: string) {
  return createHash('sha256').update(code).digest('hex')
}

export async function POST(req: NextRequest) {
  let phone: string
  try {
    ;({ phone } = await req.json())
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  phone = normalizeOtpDigits(phone)
  if (!/^09\d{9}$/.test(phone)) {
    return NextResponse.json({ error: 'شماره موبایل معتبر نیست' }, { status: 400 })
  }

  // Rate limit: max 3 active verifications per phone in last 10 min
  const since = new Date(Date.now() - 10 * 60 * 1000)
  const [{ count: recent }] = await db.select({ count: count() }).from(verification)
    .where(and(eq(verification.identifier, phone), gte(verification.createdAt, since)))
  if (recent >= 3) {
    return NextResponse.json({ error: 'تعداد درخواست بیش از حد مجاز است. لطفاً ۱۰ دقیقه صبر کنید.' }, { status: 429 })
  }

  const code = String(randomInt(100000, 1000000))
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000)
  const verificationId = crypto.randomUUID()

  await db.insert(verification).values({
      id: verificationId,
      identifier: phone,
      value: hashCode(code),
      expiresAt,
      createdAt: new Date(),
      updatedAt: new Date(),
  })

  try {
    await sendOtpSms(phone, code)
  } catch (error) {
    if (process.env.NODE_ENV === 'production') {
      console.error('Customer OTP SMS delivery failed', error)
      try {
        await db.delete(verification).where(eq(verification.id, verificationId))
      } catch (cleanupError) {
        console.error('Failed to remove undelivered customer OTP verification', cleanupError)
      }
      return NextResponse.json({ error: 'ارسال پیامک با خطا مواجه شد' }, { status: 502 })
    }

    console.warn('Customer OTP SMS delivery failed in development; returning the test OTP', error)
  }

  return NextResponse.json({
    ok: true,
    ...(process.env.NODE_ENV !== 'production' ? { devOtp: code } : {}),
  })
}
