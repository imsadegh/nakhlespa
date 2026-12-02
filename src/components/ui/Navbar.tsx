import Link from 'next/link'
import { CustomerBookingsDrawer } from '@/components/customer/CustomerBookingsDrawer'
import { ThemeToggle } from './ThemeToggle'
import { NavBookButton } from './NavBookButton'
import { bookings } from '@/db/schema'
import { db } from '@/lib/db'
import { getCustomerSessionFromCookies } from '@/lib/customer-auth'
import { desc, eq } from 'drizzle-orm'
import { BrandLogoMark } from './BrandLogoMark'

export async function Navbar() {
  const session = await getCustomerSessionFromCookies()
  const [latestBooking] = session
    ? await db.select({ customerName: bookings.customerName })
        .from(bookings)
        .where(eq(bookings.customerPhone, session.phone))
        .orderBy(desc(bookings.createdAt))
        .limit(1)
    : []

  return (
    <>
    <div className="fixed top-0 inset-x-0 h-20 pointer-events-none"
      style={{ zIndex: 49, background: 'linear-gradient(to bottom, color-mix(in srgb, var(--bg-base) 85%, transparent) 0%, transparent 100%)' }} />
    <div className="fixed top-0 inset-x-0 z-50 flex justify-center px-2 sm:px-6 pt-3 pointer-events-none">
    <nav className="w-full max-w-screen-xl flex items-center justify-between px-3 sm:px-7 py-3
      rounded-2xl pointer-events-auto
      backdrop-blur-[40px] sm:backdrop-blur-[56px] saturate-150
      border shadow-[0_4px_24px_rgba(0,0,0,0.10),0_1px_4px_rgba(0,0,0,0.06),inset_0_1px_0_rgba(255,255,255,0.20)]"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-base) 65%, transparent)',
        borderColor: 'var(--border-base)',
      }}>

      <Link href="/" aria-label="نخلسپا" className="flex items-center gap-2 text-lg font-bold transition-opacity hover:opacity-80"
        style={{ color: 'var(--text-primary)' }}>
        <BrandLogoMark className="size-9 sm:size-10" />
        <span className="text-sm sm:text-lg">نخل<span className="text-[#C6A55B]">سپا</span></span>
      </Link>

      <div className="hidden gap-5 lg:flex">
        <Link href="/#services" className="text-xs transition-colors hover:text-[#C6A55B]"
          style={{ color: 'var(--text-muted)' }}>خدمات</Link>
        <Link href="/#how" className="text-xs transition-colors hover:text-[#C6A55B]"
          style={{ color: 'var(--text-muted)' }}>درباره ما</Link>
        <Link href="/#contact" className="text-xs transition-colors hover:text-[#C6A55B]"
          style={{ color: 'var(--text-muted)' }}>تماس</Link>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <ThemeToggle />
        <CustomerBookingsDrawer
          customerName={latestBooking?.customerName ?? null}
          isAuthenticated={Boolean(session)}
        />
        <NavBookButton />
      </div>
    </nav>
    </div>
    </>
  )
}
