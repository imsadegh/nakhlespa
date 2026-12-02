import Image from 'next/image'

export function BrandLogoMark({ className }: { className: string }) {
  return (
    <Image
      src="/nakhlespa-logo.png"
      alt=""
      width={314}
      height={311}
      className={`shrink-0 rounded-full object-cover ${className}`}
    />
  )
}
