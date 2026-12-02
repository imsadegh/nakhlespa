import { NextRequest, NextResponse } from 'next/server'
import { and, eq, inArray, ne, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { addons, BookingStatus, bookingCustomizations, bookings as bookingsTable, bookingAddons, customizationOptions, discountCodes, services, workingHours } from '@/db/schema'
import { zibalRequest } from '@/lib/zibal'
import { validatePromoCode, checkLoyaltyDiscount } from '@/lib/discounts'
import { CUSTOMIZATION_CATALOG, getCustomizationAdditionalPriceFromCatalog, toCustomizationSnapshot, validateCustomizationAgainstCatalog } from '@/lib/booking-customization'
import { validateHealthIntake } from '@/lib/health-intake'
import { getSlotsForServices } from '@/lib/slots'
import { getCustomizationTier, ONLINE_BOOKABLE_SERVICES, PAUSED_BATH_ADDON, SPA_PACKAGE_NAMES } from '@/lib/spa-packages'
import { getReservedMinutes, MAX_SIMULTANEOUS_BOOKINGS } from '@/lib/booking-timing'
import type { Booking } from '@/db/schema'
import { randomUUID } from 'crypto'
import type { BookingCreateInput, BookingCustomization, Gender } from '@/types'
import { BOOKING_PAYMENT_HOLD_MS } from '@/lib/booking-payment'

function addMinutesToTime(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number)
  const total = h * 60 + m + minutes
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

export async function POST(req: NextRequest) {
  let body: { bookings: BookingCreateInput[]; promoCode?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const { bookings, promoCode } = body
  if (!Array.isArray(bookings) || bookings.length === 0 || bookings.length > MAX_SIMULTANEOUS_BOOKINGS) {
    return NextResponse.json({ error: 'bookings must contain one or two guests' }, { status: 400 })
  }

  for (const b of bookings) {
    if (!b || typeof b !== 'object' || !b.serviceId || !b.customerName || !b.customerPhone || !b.date || !b.startTime) {
      return NextResponse.json({ error: 'Missing required fields in one or more bookings' }, { status: 400 })
    }
    if (b.gender !== 'FEMALE' && b.gender !== 'MALE') {
      return NextResponse.json({ error: 'gender must be FEMALE or MALE' }, { status: 400 })
    }
    if (b.addonIds !== undefined && !Array.isArray(b.addonIds)) {
      return NextResponse.json({ error: 'addonIds must be an array' }, { status: 400 })
    }
  }

  if (bookings.some(b => b.date !== bookings[0].date || b.startTime !== bookings[0].startTime)) {
    return NextResponse.json({ error: 'All bookings in a group must share a date and start time' }, { status: 400 })
  }
  const jsDate = new Date(`${bookings[0].date}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bookings[0].date) || Number.isNaN(jsDate.getTime()) || jsDate.toISOString().slice(0, 10) !== bookings[0].date) {
    return NextResponse.json({ error: 'Invalid booking date' }, { status: 400 })
  }

  // All bookings in a group must share the same gender
  const genders = [...new Set(bookings.map(b => b.gender))]
  if (genders.length !== 1) {
    return NextResponse.json({ error: 'All bookings in a group must have the same gender' }, { status: 400 })
  }
  const gender = genders[0] as Gender

  const validatedHealthIntakes = new Map<BookingCreateInput, NonNullable<BookingCreateInput['healthIntake']>>()
  for (const b of bookings) {
    const validation = validateHealthIntake(b.healthIntake, gender)
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 })
    }
    validatedHealthIntakes.set(b, validation.value)
  }

  const serviceIds = [...new Set(bookings.map(b => b.serviceId))]
  const serviceRows = await db.select().from(services).where(and(inArray(services.id, serviceIds), eq(services.isActive, true)))
  if (serviceRows.length !== serviceIds.length) {
    return NextResponse.json({ error: 'One or more services not found or inactive' }, { status: 404 })
  }
  if (serviceRows.some(service => service.tier !== null || !ONLINE_BOOKABLE_SERVICES.has(service.nameFa))) {
    return NextResponse.json({ error: 'Only packages and consultation can be booked online' }, { status: 400 })
  }
  const serviceMap = new Map(serviceRows.map(s => [s.id, s]))

  const customizationCatalog = await db.select().from(customizationOptions).where(eq(customizationOptions.isActive, true))
  const catalog = customizationCatalog.length > 0
    ? customizationCatalog.map(option => ({
      id: option.id,
      category: option.category as never,
      code: option.code,
      label: option.code === 'VIP_FREE_NEW' ? 'کیسه و لیف نو رایگان (شاهانه)' : option.labelFa,
      description: option.code === 'VIP_FREE_NEW' ? 'مخصوص بسته شاهانه، به‌صورت خودکار انتخاب می‌شود.' : option.descriptionFa,
      additionalPrice: option.additionalPrice,
      requiresTier: option.requiresTier,
      isActive: option.isActive,
      sortOrder: option.sortOrder,
    }))
    : CUSTOMIZATION_CATALOG

  const validatedCustomizations = new Map<BookingCreateInput, BookingCustomization | null>()
  for (const b of bookings) {
    const svc = serviceMap.get(b.serviceId)!
    const validation = validateCustomizationAgainstCatalog(b.customization, getCustomizationTier(svc.nameFa, svc.tier), catalog, SPA_PACKAGE_NAMES.has(svc.nameFa))
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 })
    }
    validatedCustomizations.set(b, validation.value)
  }

  const allAddonIds = [...new Set(bookings.flatMap(b => b.addonIds ?? []))]
  const fetchedAddons = allAddonIds.length > 0
    ? await db.select({ id: addons.id, price: addons.price, durationMinutes: addons.durationMinutes, requiresTier: addons.requiresTier }).from(addons).where(and(inArray(addons.id, allAddonIds), eq(addons.isActive, true), ne(addons.nameFa, PAUSED_BATH_ADDON)))
    : []
  if (fetchedAddons.length !== allAddonIds.length) {
    return NextResponse.json({ error: 'One or more add-ons are invalid' }, { status: 400 })
  }
  const addonMap = new Map(fetchedAddons.map(a => [a.id, a]))

  for (const b of bookings) {
    const svc = serviceMap.get(b.serviceId)!
    const addonIds = [...new Set(b.addonIds ?? [])]
    if (svc.tier === null && addonIds.some(id => addonMap.get(id)?.requiresTier)) {
      return NextResponse.json({ error: 'A tier-restricted add-on was selected for a non-tier service' }, { status: 400 })
    }
  }

  // Prevent booking the same room twice; package services can repeat.
  const bookedServiceIds = bookings
    .filter(booking => serviceMap.get(booking.serviceId)?.tier !== null)
    .map(booking => booking.serviceId)
  if (new Set(bookedServiceIds).size !== bookedServiceIds.length) {
    return NextResponse.json({ error: 'Each room can only be booked once per group' }, { status: 400 })
  }

  // Server-side gender window enforcement
  const jsDayMap: Record<number, number> = { 6: 0, 0: 1, 1: 2, 2: 3, 3: 4, 4: 5, 5: 6 }
  const dayOfWeek = jsDayMap[jsDate.getUTCDay()]
  const [workingDay] = await db.select().from(workingHours).where(and(eq(workingHours.dayOfWeek, dayOfWeek), eq(workingHours.gender, gender), eq(workingHours.isOpen, true))).limit(1)
  if (!workingDay) {
    return NextResponse.json({ error: 'No working hours configured for this gender and day' }, { status: 400 })
  }
  const openMin = timeToMinutes(workingDay.openTime)
  const closeMin = timeToMinutes(workingDay.closeTime)
  const startMin = timeToMinutes(bookings[0].startTime)
  if (startMin < openMin || startMin >= closeMin) {
    return NextResponse.json({ error: 'Selected time is outside the allowed session window for this gender' }, { status: 400 })
  }

  const groupToken = randomUUID()
  const bookingDate = jsDate

  const bookingData = bookings.map(b => {
    const svc = serviceMap.get(b.serviceId)!
    const addonIds = [...new Set(b.addonIds ?? [])]
    const selectedAddons = addonIds.map(id => addonMap.get(id)!)
    const addonsPricePaid = selectedAddons.reduce((s, a) => s + a.price, 0)
    const durationMinutes = svc.durationMinutes + selectedAddons.reduce((sum, addon) => sum + addon.durationMinutes, 0)
    const endTime = addMinutesToTime(b.startTime, getReservedMinutes(durationMinutes))
    const validatedCustomization = validatedCustomizations.get(b)!
    const validatedHealthIntake = validatedHealthIntakes.get(b)!
    const isSpaPackage = SPA_PACKAGE_NAMES.has(svc.nameFa)
    const customizationTier = getCustomizationTier(svc.nameFa, svc.tier)
    const customizationPricePaid = getCustomizationAdditionalPriceFromCatalog(validatedCustomization, customizationTier, catalog, isSpaPackage)
    const customizationSnapshots = toCustomizationSnapshot(validatedCustomization!, customizationTier, catalog, isSpaPackage)
    return { b, svc, selectedAddons, addonsPricePaid, customizationPricePaid, customizationSnapshots, endTime, validatedCustomization, validatedHealthIntake }
  })

  const subtotal = bookingData.reduce((s, { svc, addonsPricePaid, customizationPricePaid }) => s + svc.price + addonsPricePaid + customizationPricePaid, 0)
  const payerPhone = bookings[0].customerPhone
  const firstServiceName = serviceMap.get(bookings[0].serviceId)!.nameFa

  let discountAmount = 0
  let discountCodeId: string | null = null

  if (promoCode) {
    const promoResult = await validatePromoCode(promoCode, payerPhone, subtotal)
    if (promoResult.valid) {
      discountAmount = promoResult.discountAmount
      discountCodeId = promoResult.codeId
    }
  } else {
    const loyaltyResult = await checkLoyaltyDiscount(payerPhone, subtotal)
    if (loyaltyResult.eligible) {
      discountAmount = loyaltyResult.discountAmount
      discountCodeId = loyaltyResult.codeId
    }
  }

  const totalPrice = Math.max(0, subtotal - discountAmount)
  const paymentDescription = bookings.length === 1
    ? `رزرو ${firstServiceName} — نخلسپا`
    : `رزرو گروهی ${bookings.length} غرفه — نخلسپا`

  const createdBookings = await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('booking-capacity'), hashtext(${bookingDate.toISOString()}))`)
    const slots = await getSlotsForServices(bookings[0].date, bookingData.map(({ b }) => ({ serviceId: b.serviceId, addonIds: b.addonIds ?? [] })), gender, tx)
    if (!slots.some(slot => slot.startTime === bookings[0].startTime && !slot.taken)) return []

    const created: Booking[] = []
    const paymentExpiresAt = new Date(Date.now() + BOOKING_PAYMENT_HOLD_MS)
    for (const { b, selectedAddons, addonsPricePaid, customizationSnapshots, endTime, validatedCustomization, validatedHealthIntake } of bookingData) {
      const [booking] = await tx.insert(bookingsTable).values({
        serviceId: b.serviceId, customerName: b.customerName, customerPhone: b.customerPhone,
        customerNotes: b.customerNotes, date: bookingDate, startTime: b.startTime, endTime,
        gender, status: BookingStatus.PENDING_PAYMENT, paymentExpiresAt, addonsPricePaid, groupToken,
        customization: validatedCustomization,
        healthIntake: validatedHealthIntake,
        discountCodeId, discountAmount,
      }).returning()
      created.push(booking)
      if (selectedAddons.length) {
        await tx.insert(bookingAddons).values(selectedAddons.map(a => ({ bookingId: booking.id, addonId: a.id, pricePaid: a.price })))
      }
      if (customizationSnapshots.length) {
        await tx.insert(bookingCustomizations).values(customizationSnapshots.map(snapshot => ({ bookingId: booking.id, ...snapshot })))
      }
    }
    if (discountCodeId) await tx.update(discountCodes).set({ usedCount: sql`${discountCodes.usedCount} + 1` }).where(eq(discountCodes.id, discountCodeId))
    return created
  })

  const payerBooking = createdBookings[0]
  if (!payerBooking) {
    return NextResponse.json({ error: 'Requested time slot is no longer available' }, { status: 409 })
  }

  try {
    const mockCallbackUrl = process.env.NODE_ENV !== 'production' && process.env.ZIBAL_MOCK === 'true'
      ? new URL('/api/bookings/verify', req.url).toString()
      : undefined
    const { trackId, paymentUrl } = await zibalRequest(totalPrice, paymentDescription, payerPhone, mockCallbackUrl)
    await db.update(bookingsTable).set({ zibalTrackId: trackId }).where(eq(bookingsTable.id, payerBooking.id))
    return NextResponse.json({ paymentUrl })
  } catch (err) {
    console.error('Zibal request failed, rolling back bookings', err)
    try {
      await db.delete(bookingsTable).where(eq(bookingsTable.groupToken, groupToken))
    } catch (deleteErr) {
      console.error('CRITICAL: failed to delete orphaned bookings for groupToken', groupToken, deleteErr)
    }
    return NextResponse.json({ error: 'Payment gateway error' }, { status: 502 })
  }
}
