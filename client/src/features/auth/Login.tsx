import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react'

type Mode = 'login' | 'signup' | 'forgot' | 'otp' | 'profile' | 'reset'
type OtpPurpose = 'signup' | 'forgot'

type LoginProps = {
  onLogin: (identifier: string, password: string, tenantCode: string) => void
  error: string
  ambiguous?: boolean
  initialMode?: Mode
  apiStatus: string
  databaseStatus: string
}

const otpLength = 6

export default function Login({ onLogin, error, ambiguous = false, initialMode, apiStatus, databaseStatus }: LoginProps) {
  const [mode, setMode] = useState<Mode>(initialMode ?? (window.location.pathname === '/daftar-usaha' || window.location.pathname === '/register' ? 'signup' : 'login'))
  const [otpPurpose, setOtpPurpose] = useState<OtpPurpose>('signup')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [businessName, setBusinessName] = useState('')
  const [otp, setOtp] = useState<string[]>(Array(otpLength).fill(''))
  const [countdown, setCountdown] = useState(59)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [tenantCode, setTenantCode] = useState('')
  const [notice, setNotice] = useState('')
  const [formError, setFormError] = useState('')
  const otpRefs = useRef<Array<HTMLInputElement | null>>([])

  useEffect(() => {
    if (mode !== 'otp' || countdown <= 0) return
    const timer = window.setTimeout(() => setCountdown(value => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [mode, countdown])

  function switchMode(next: Mode) {
    setMode(next)
    setNotice('')
    setFormError('')
    setOtp(Array(otpLength).fill(''))
    window.history.replaceState({}, '', next === 'signup' ? '/daftar-usaha' : '/login')
  }

  function startOtp(purpose: OtpPurpose) {
    setOtpPurpose(purpose)
    setOtp(Array(otpLength).fill(''))
    setCountdown(59)
    setNotice('Tampilan verifikasi siap. Pengiriman OTP akan diaktifkan setelah konfigurasi email selesai.')
    setFormError('')
    setMode('otp')
  }

  function updateOtp(index: number, value: string) {
    const digit = value.replace(/\D/g, '').slice(-1)
    setOtp(current => current.map((item, position) => position === index ? digit : item))
    if (digit && index < otpLength - 1) otpRefs.current[index + 1]?.focus()
  }

  function handleOtpKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace' && !otp[index] && index > 0) otpRefs.current[index - 1]?.focus()
    if (event.key === 'ArrowLeft' && index > 0) otpRefs.current[index - 1]?.focus()
    if (event.key === 'ArrowRight' && index < otpLength - 1) otpRefs.current[index + 1]?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice('')
    setFormError('')

    if (mode === 'login') {
      onLogin(identifier.trim(), password, tenantCode.trim().toUpperCase())
      return
    }

    if (mode === 'signup') {
      startOtp('signup')
      return
    }

    if (mode === 'forgot') {
      startOtp('forgot')
      return
    }

    if (mode === 'otp') {
      if (otp.join('').length !== otpLength) {
        setFormError('Masukkan seluruh 6 digit kode OTP.')
        return
      }
      setNotice('Verifikasi OTP akan dihubungkan setelah konfigurasi email selesai.')
      if (otpPurpose === 'signup') setMode('profile')
      else setMode('reset')
      return
    }

    if (mode === 'profile') {
      if (newPassword.length < 12) {
        setFormError('Kata sandi minimal 12 karakter.')
        return
      }
      if (newPassword !== confirmPassword) {
        setFormError('Konfirmasi kata sandi tidak sama.')
        return
      }
      setNotice('Profil pendaftaran siap. Aktivasi akun akan disambungkan bersama layanan OTP email.')
      return
    }

    if (mode === 'reset') {
      if (newPassword.length < 10) {
        setFormError('Kata sandi minimal 10 karakter.')
        return
      }
      if (newPassword !== confirmPassword) {
        setFormError('Konfirmasi kata sandi tidak sama.')
        return
      }
      setNotice('Pembaruan kata sandi akan diaktifkan setelah layanan email OTP dikonfigurasi.')
    }
  }

  const destination = otpPurpose === 'signup' ? (email || phone) : identifier
  const apiLabel = apiStatus === 'ok' ? 'Terhubung' : apiStatus === 'error' ? 'Bermasalah' : 'Memeriksa'
  const databaseLabel = databaseStatus === 'ok' ? 'Terhubung' : databaseStatus === 'error' ? 'Bermasalah' : 'Memeriksa'
  const apiClass = apiStatus === 'error' || databaseStatus === 'error' ? 'is-error' : apiStatus === 'ok' && databaseStatus === 'ok' ? 'is-online' : 'is-checking'

  return (
    <main className="login-screen">
      <form className="panel login-card" onSubmit={submit}>
        <div className="login-brand">
          <img className="login-brand-logo" src="/brand/sparepart-enzonic.png" alt="Sparepart Enzonic" />
        </div>
        <span className="eyebrow">SISTEM MANAJEMEN USAHA</span>

        <div className="auth-heading">
          <h1>
            {mode === 'login' && 'Masuk ke Akun'}
            {mode === 'signup' && 'Buat Akun'}
            {mode === 'forgot' && 'Lupa Kata Sandi'}
            {mode === 'otp' && 'Verifikasi OTP'}
            {mode === 'profile' && 'Lengkapi Profil Usaha'}
            {mode === 'reset' && 'Atur Kata Sandi Baru'}
          </h1>
          <p>
            {mode === 'login' && 'Masuk untuk melanjutkan pengelolaan usaha Anda.'}
            {mode === 'signup' && 'Daftarkan akun baru untuk mulai menggunakan Sparepart Management.'}
            {mode === 'forgot' && 'Masukkan email atau nomor telepon terdaftar. Kami akan mengirimkan kode verifikasi.'}
            {mode === 'otp' && <>Masukkan 6 digit kode yang dikirim ke <strong>{destination || 'alamat terdaftar'}</strong>.</>}
            {mode === 'profile' && 'Lengkapi informasi usaha dan buat kata sandi untuk akun Anda.'}
            {mode === 'reset' && 'Buat kata sandi baru untuk mengamankan akun Anda.'}
          </p>
        </div>

        {(error && mode === 'login' || formError) && (
          <div className="form-alert error-alert" role="alert">
            <AlertCircle size={17} />
            <span>{mode === 'login' ? error : formError}</span>
          </div>
        )}
        {notice && (
          <div className="form-alert success-alert" role="status">
            <CheckCircle2 size={17} />
            <span>{notice}</span>
          </div>
        )}

        {mode === 'login' && (
          <>
            {ambiguous && (
              <label className="field">
                Kode usaha / tenant
                <input
                  autoComplete="organization"
                  placeholder="Masukkan kode usaha"
                  value={tenantCode}
                  onChange={event => setTenantCode(event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))}
                  minLength={3}
                  maxLength={30}
                  pattern="[A-Z0-9-]{3,30}"
                  required
                />
              </label>
            )}
            <label className="field">
              Email / Nomor telepon
              <input
                autoComplete="username"
                inputMode="text"
                placeholder="Contoh: budi@email.com"
                value={identifier}
                onChange={event => setIdentifier(event.target.value)}
                required
              />
            </label>
            <label className="field">
              Kata sandi
              <div className="auth-password-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Masukkan kata sandi"
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  required
                />
                <button type="button" aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} onClick={() => setShowPassword(value => !value)}>
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </label>
            <div className="auth-login-options">
              <label className="auth-remember">
                <input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} />
                <span>Ingat saya</span>
              </label>
              <button type="button" className="auth-text-button" onClick={() => switchMode('forgot')}>Lupa kata sandi?</button>
            </div>
            <button className="primary-button auth-submit" type="submit">Masuk</button>
            <div className="auth-bottom-link">
              Belum punya akun? <button type="button" onClick={() => switchMode('signup')}>Daftar</button>
            </div>
          </>
        )}

        {mode === 'signup' && (
          <>
            <label className="field">
              Nama Lengkap
              <input autoComplete="name" placeholder="Masukkan nama lengkap" value={fullName} onChange={event => setFullName(event.target.value)} minLength={2} maxLength={150} required />
            </label>
            <label className="field">
              No. Telepon
              <input type="tel" autoComplete="tel" inputMode="tel" placeholder="Contoh: 081234567890" value={phone} onChange={event => setPhone(event.target.value)} maxLength={30} required />
            </label>
            <label className="field">
              Email
              <input type="email" autoComplete="email" placeholder="Contoh: budi@email.com" value={email} onChange={event => setEmail(event.target.value)} maxLength={190} required />
            </label>
            <p className="auth-agreement">Dengan mendaftar, Anda menyetujui Syarat &amp; Ketentuan serta Kebijakan Privasi yang berlaku.</p>
            <button className="primary-button auth-submit" type="submit">Daftar</button>
            <button className="auth-google-button" type="button" onClick={() => setNotice('Pendaftaran dengan Google akan disediakan pada tahap integrasi berikutnya.')}>
              <span className="google-mark" aria-hidden="true">G</span>
              Daftar dengan Gmail
            </button>
            <div className="auth-bottom-link">
              Sudah punya akun? <button type="button" onClick={() => switchMode('login')}>Login</button>
            </div>
          </>
        )}

        {mode === 'forgot' && (
          <>
            <label className="field">
              Email / Nomor telepon terdaftar
              <input
                autoComplete="username"
                placeholder="Contoh: budi@email.com atau 0812..."
                value={identifier}
                onChange={event => setIdentifier(event.target.value)}
                required
              />
            </label>
            <button className="primary-button auth-submit" type="submit">Kirim OTP</button>
            <div className="auth-bottom-link">
              <button type="button" onClick={() => switchMode('login')}>Kembali ke login</button>
            </div>
          </>
        )}

        {mode === 'otp' && (
          <>
            <div className="otp-inputs" role="group" aria-label="Masukkan 6 digit kode OTP">
              {otp.map((digit, index) => (
                <input
                  key={index}
                  ref={element => { otpRefs.current[index] = element }}
                  aria-label={`Digit OTP ${index + 1}`}
                  type="text"
                  inputMode="numeric"
                  autoComplete={index === 0 ? 'one-time-code' : 'off'}
                  pattern="[0-9]*"
                  maxLength={1}
                  value={digit}
                  onChange={event => updateOtp(index, event.target.value)}
                  onKeyDown={event => handleOtpKeyDown(index, event)}
                />
              ))}
            </div>
            <button className="primary-button auth-submit" type="submit">Verifikasi OTP</button>
            <div className="auth-resend">
              <span>Tidak menerima kode?</span>
              <button type="button" disabled={countdown > 0} onClick={() => { setCountdown(59); setNotice('Pengiriman ulang OTP akan diaktifkan setelah konfigurasi email selesai.') }}>
                Kirim ulang {countdown > 0 ? `00:${String(countdown).padStart(2, '0')}` : 'sekarang'}
              </button>
            </div>
            <div className="auth-bottom-link">
              <button type="button" onClick={() => switchMode('login')}>Kembali ke login</button>
            </div>
          </>
        )}

        {mode === 'profile' && (
          <>
            <label className="field">
              Nama Usaha
              <input autoComplete="organization" placeholder="Masukkan nama usaha" value={businessName} onChange={event => setBusinessName(event.target.value)} minLength={2} maxLength={150} required />
            </label>
            <label className="field">
              Kata sandi
              <div className="auth-password-wrap">
                <input type={showNewPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Minimal 12 karakter" minLength={12} maxLength={128} value={newPassword} onChange={event => setNewPassword(event.target.value)} required />
                <button type="button" aria-label={showNewPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} onClick={() => setShowNewPassword(value => !value)}>
                  {showNewPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </label>
            <label className="field">
              Konfirmasi Kata sandi
              <div className="auth-password-wrap">
                <input type={showConfirmPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Ulangi kata sandi" minLength={12} maxLength={128} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} required />
                <button type="button" aria-label={showConfirmPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} onClick={() => setShowConfirmPassword(value => !value)}>
                  {showConfirmPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </label>
            <button className="primary-button auth-submit" type="submit">Selesaikan Pendaftaran</button>
            <div className="auth-bottom-link">
              <button type="button" onClick={() => switchMode('login')}>Kembali ke login</button>
            </div>
          </>
        )}

        {mode === 'reset' && (
          <>
            <label className="field">
              Kata sandi baru
              <div className="auth-password-wrap">
                <input type={showNewPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Masukkan kata sandi baru" minLength={10} maxLength={128} value={newPassword} onChange={event => setNewPassword(event.target.value)} required />
                <button type="button" aria-label={showNewPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} onClick={() => setShowNewPassword(value => !value)}>
                  {showNewPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </label>
            <label className="field">
              Konfirmasi kata sandi baru
              <div className="auth-password-wrap">
                <input type={showConfirmPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Ulangi kata sandi baru" minLength={10} maxLength={128} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} required />
                <button type="button" aria-label={showConfirmPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} onClick={() => setShowConfirmPassword(value => !value)}>
                  {showConfirmPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </label>
            <button className="primary-button auth-submit" type="submit">Simpan Kata Sandi Baru</button>
            <div className="auth-bottom-link">
              <button type="button" onClick={() => switchMode('login')}>Kembali ke login</button>
            </div>
          </>
        )}
      </form>

      <footer className="auth-status-footer">
        <span className={`auth-status-dot ${apiClass}`} />
        <span>API {apiLabel}</span>
        <span className="auth-status-separator">•</span>
        <span>Database {databaseLabel}</span>
      </footer>
    </main>
  )
}
