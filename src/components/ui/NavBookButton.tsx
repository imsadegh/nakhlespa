'use client'
import { useRouter } from 'next/navigation'
import { useBookingDialog } from '@/components/booking/BookingDialogProvider'
import { GoldButton } from './GoldButton'

export function NavBookButton() {
  const { open, available } = useBookingDialog()
  const router = useRouter()
  const handleClick = () => available ? open() : router.push('/book')
  return (
    <GoldButton onClick={handleClick} className="h-10 shrink-0 px-3 py-0 text-xs sm:h-12 sm:min-w-[5.5rem] sm:px-5 sm:text-sm">رزرو</GoldButton>
  )
}
