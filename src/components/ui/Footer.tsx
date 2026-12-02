import { BrandLogoMark } from './BrandLogoMark'

export function Footer() {
  return (
    <footer id="contact" className="relative z-10 border-t mt-16 py-10"
      style={{ borderColor: 'var(--border-base)' }}>
      <div className="mx-auto max-w-screen-xl px-4 sm:px-8 lg:px-16 sm:flex sm:items-center sm:justify-between">
        <div className="text-center sm:text-right mb-4 sm:mb-0">
          <div className="mb-1 flex items-center justify-center gap-2 text-xl font-bold sm:justify-start" style={{ color: 'var(--text-primary)' }}>
            <BrandLogoMark className="size-10" />
            <span>نخل<span className="text-[#C6A55B]">سپا</span></span>
          </div>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>مرکز ماساژ و آرامش</p>
        </div>
        <div className="text-center sm:text-left">
          <p className="text-xs mb-1" style={{ color: 'var(--text-muted)' }}>قم، پردیسان — تلفن: ۰۲۱-XXXXXXXX</p>
          <p className="text-xs" style={{ color: 'var(--text-faint)' }}>© ۱۴۰۵ نخلسپا. تمام حقوق محفوظ است.</p>
        </div>
        <div
          className="mt-6 flex justify-center rounded-lg border p-2 sm:mt-0 sm:justify-start"
          style={{ borderColor: 'var(--border-base)' }}
        >
          <a
            referrerPolicy="origin"
            target="_blank"
            href="https://trustseal.enamad.ir/?id=6385674&Code=xfctZminW2RZMl4eLYMZaoDctkW4fHc6"
          >
            <img
              referrerPolicy="origin"
              src="https://trustseal.enamad.ir/logo.aspx?id=6385674&Code=xfctZminW2RZMl4eLYMZaoDctkW4fHc6"
              alt=""
              style={{ cursor: 'pointer' }}
            />
          </a>
        </div>
      </div>
    </footer>
  )
}
