import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { AlertCircle, CheckCircle2, Eye, EyeOff, X } from 'lucide-react'

type Mode = 'login' | 'signup' | 'forgot' | 'otp' | 'profile' | 'reset'
type OtpPurpose = 'signup' | 'forgot'
type OAuthProvider = 'google' | 'facebook'
type ProviderStatus = { google: boolean; facebook: boolean }

type LoginProps = {
  onLogin: (identifier: string, password: string, tenantCode: string) => void
  error: string
  ambiguous?: boolean
  initialMode?: Mode
  apiStatus: string
  databaseStatus: string
}

const otpLength = 6
const oauthErrorMessages: Record<string, string> = {
  ambiguous: 'Email ini terdaftar pada lebih dari satu usaha. Masukkan kode usaha agar kami dapat memilih akun yang benar.',
  google_unavailable: 'Masuk dengan Google belum diaktifkan oleh administrator.',
  facebook_unavailable: 'Masuk dengan Facebook belum diaktifkan oleh administrator.',
  server_auth_not_configured: 'Konfigurasi keamanan sesi server belum siap. Silakan hubungi administrator.',
  redirect_not_configured: 'Alamat pengalihan OAuth belum dikonfigurasi dengan benar.',
  invalid_tenant_code: 'Kode usaha tidak valid. Periksa kembali kode usaha Anda.',
  tenant_code_not_matched: 'Email tersebut tidak ditemukan pada usaha dengan kode yang dimasukkan.',
  email_unavailable: 'Penyedia OAuth tidak memberikan email yang dapat diverifikasi.',
  verification_failed: 'Verifikasi akun gagal. Silakan coba kembali atau gunakan metode masuk lain.',
  invalid_state: 'Sesi keamanan OAuth tidak valid atau kedaluwarsa. Silakan ulangi.'
}

function GoogleIcon() {
  return <svg viewBox="0 0 48 48" aria-hidden="true" className="oauth-provider-icon">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.91c-.58 2.96-2.26 5.48-4.75 7.18l7.73 6C44.4 38.02 46.98 31.95 46.98 24.55Z" />
    <path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.9 23.9 0 0 0 0 21.56l7.98-6.19Z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.8l-7.73-6c-2.15 1.45-4.9 2.3-8.16 2.3-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
  </svg>
}

function FacebookIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className="oauth-provider-icon">
    <path fill="#1877F2" d="M24 12a12 12 0 1 0-13.875 11.85v-8.38H7.08V12h3.045V9.35c0-3.005 1.79-4.665 4.53-4.665 1.312 0 2.685.235 2.685.235v2.95h-1.512c-1.49 0-1.955.925-1.955 1.875V12h3.328l-.532 3.47h-2.796v8.38A12.002 12.002 0 0 0 24 12Z" />
    <path fill="#fff" d="M16.669 15.47 17.2 12h-3.328V9.745c0-.95.465-1.875 1.955-1.875h1.512V4.92s-1.373-.235-2.685-.235c-2.74 0-4.53 1.66-4.53 4.665V12H7.08v3.47h3.045v8.38a12.1 12.1 0 0 0 3.747 0v-8.38h2.797Z" />
  </svg>
}

export default function Login({ onLogin, error, ambiguous = false, initialMode, apiStatus, databaseStatus }: LoginProps) {
  const search = new URLSearchParams(window.location.search)
  const oauthProfilePath = search.get('oauth') === 'profile'
  const [mode, setMode] = useState<Mode>(oauthProfilePath ? 'profile' : initialMode ?? (window.location.pathname === '/daftar-usaha' || window.location.pathname === '/register' ? 'signup' : window.location.pathname === '/lupa-kata-sandi' ? 'forgot' : 'login'))
  const [oauthSignup, setOauthSignup] = useState(oauthProfilePath)
  const [oauthError, setOauthError] = useState(search.get('oauth_error') || '')
  const [oauthNotice, setOauthNotice] = useState('')
  const [providers, setProviders] = useState<ProviderStatus>({ google: false, facebook: false })
  const [providersLoaded, setProvidersLoaded] = useState(false)
  const [legalDialog, setLegalDialog] = useState<'terms' | 'privacy' | null>(null)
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
    let active = true
    fetch('/api/auth/oauth/providers', { credentials: 'include', headers: { Accept: 'application/json' } })
      .then(async response => {
        if (!response.ok) throw new Error('Provider status unavailable')
        const data = await response.json()
        if (active) setProviders({ google: data.google === true, facebook: data.facebook === true })
      })
      .catch(() => {
        if (active) setProviders({ google: false, facebook: false })
      })
      .finally(() => { if (active) setProvidersLoaded(true) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const oauth = params.get('oauth')
    const oauthErrorParam = params.get('oauth_error') || ''
    if (oauth === 'profile') {
      setMode('profile')
      setOauthSignup(true)
    }
    if (oauthErrorParam) {
      setOauthError(oauthErrorParam)
      if (oauthErrorParam === 'ambiguous') setMode('login')
    }
  }, [])

  useEffect(() => {
    if (mode !== 'otp' || countdown <= 0) return
    const timer = window.setTimeout(() => setCountdown(value => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [mode, countdown])

  function switchMode(next: Mode) {
    setMode(next)
    setOauthSignup(false)
    setOauthError('')
    setOauthNotice('')
    setNotice('')
    setFormError('')
    setOtp(Array(otpLength).fill(''))
    const paths: Record<Mode, string> = { login: '/login', signup: '/daftar-usaha', forgot: '/lupa-kata-sandi', otp: '/verifikasi-otp', profile: '/lengkapi-profil', reset: '/atur-kata-sandi' };\n    window.history.replaceState({}, '', paths[next])
  }

  function startOAuth(provider: OAuthProvider, flow: 'login' | 'signup') {
    setOauthNotice('')
    setOauthError('')
    if (!providersLoaded) {
      setOauthNotice('Status layanan masuk sosial sedang diperiksa. Coba kembali beberapa saat lagi.')
      return
    }
    if (!providers[provider]) {
      setOauthNotice('Masuk dengan ' + (provider === 'google' ? 'Google' : 'Facebook') + ' belum diaktifkan pada server. Administrator perlu melengkapi konfigurasi OAuth.')
      return
    }
    const params = new URLSearchParams({ flow })
    if (tenantCode.trim()) params.set('tenant_code', tenantCode.trim().toUpperCase())
    window.location.assign('/api/auth/oauth/' + provider + '?' + params.toString())
  }

  async function resolveOAuthTenant() {
    setFormError('')
    if (!tenantCode.trim()) {
      setFormError('Masukkan kode usaha untuk memilih akun yang benar.')
      return
    }
    try {
      const response = await fetch('/api/auth/oauth/resolve', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant_code: tenantCode.trim().toUpperCase() })
      })
      const data = await response.json()
      if (!response.ok || !data.ok) throw new Error(data.message || 'Akun tidak dapat dipilih.')
      window.location.assign('/dashboard')
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : 'Akun tidak dapat dipilih.')
    }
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

  async function submit(event: FormEvent<HTMLFormElement>) {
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

    if (mode === 'profile' && oauthSignup) {
      if (businessName.trim().length < 3) {
        setFormError('Nama usaha minimal 3 karakter.')
        return
      }
      try {
        const response = await fetch('/api/auth/oauth/complete-signup', {
          method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ business_name: businessName.trim() })
        })
        const data = await response.json()
        if (!response.ok || !data.ok) {
          if (data.redirect) {
            window.location.assign(data.redirect)
            return
          }
          throw new Error(data.message || 'Pendaftaran usaha belum berhasil.')
        }
        window.location.assign(data.redirect || '/dashboard')
      } catch (reason) {
        setFormError(reason instanceof Error ? reason.message : 'Pendaftaran usaha belum berhasil.')
      }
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
  const title = mode === 'login' ? 'Masuk ke Akun'
    : mode === 'signup' ? 'Buat Akun'
      : mode === 'forgot' ? 'Lupa Kata Sandi'
        : mode === 'otp' ? 'Verifikasi OTP'
          : mode === 'profile' ? 'Lengkapi Profil Usaha' : 'Atur Kata Sandi Baru'
  const subtitle = mode === 'login' ? 'Masuk untuk melanjutkan pengelolaan usaha Anda.'
    : mode === 'signup' ? 'Daftarkan akun baru untuk mulai menggunakan Sparepart Enzonic.'
      : mode === 'forgot' ? 'Masukkan email atau nomor telepon terdaftar. Kami akan mengirimkan kode verifikasi.'
        : mode === 'otp' ? 'Masukkan 6 digit kode yang dikirim ke ' + (destination || 'alamat terdaftar') + '.'
          : mode === 'profile' ? (oauthSignup ? 'Satu langkah lagi. Masukkan nama usaha untuk menyelesaikan pendaftaran.' : 'Lengkapi informasi usaha dan buat kata sandi untuk akun Anda.')
            : 'Buat kata sandi baru untuk mengamankan akun Anda.'
  const showTenantChoice = (ambiguous || oauthError === 'ambiguous') && mode === 'login'
  const showTechnicalWarning = apiStatus === 'error' || databaseStatus === 'error'

  return (
    <main className="login-screen">
      <form className="panel login-card" onSubmit={submit}>
        <header className="auth-card-header">
          <div className="auth-logo-frame">
            <img className="login-brand-logo" src="/brand/sparepart-enzonic.png" alt="Logo Sparepart Enzonic" />
          </div>
          <span className="auth-header-eyebrow">SISTEM MANAJEMEN USAHA</span>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </header>

        <section className="auth-card-body">
          {(error && mode === 'login' || formError) && (
            <div className="form-alert error-alert" role="alert">
              <AlertCircle size={17} />
              <span>{mode === 'login' && error ? error : formError}</span>
            </div>
          )}
          {(oauthError || oauthNotice) && (
            <div className="form-alert info-alert" role="status">
              <AlertCircle size={17} />
              <span>{oauthNotice || oauthErrorMessages[oauthError] || 'Proses OAuth belum dapat dilanjutkan. Silakan coba kembali.'}</span>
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
              {showTenantChoice && (
                <label className="field">
                  Kode usaha
                  <input autoComplete="organization" placeholder="Masukkan kode usaha" value={tenantCode} onChange={event => setTenantCode(event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))} minLength={3} maxLength={30} pattern="[A-Z0-9-]{3,30}" />
                </label>
              )}
              {oauthError !== 'ambiguous' && (
                <>
                  <label className="field">
                    Email / Nomor telepon
                    <input autoComplete="username" inputMode="text" placeholder="Contoh: budi@email.com" value={identifier} onChange={event => setIdentifier(event.target.value)} required />
                  </label>
                  <label className="field">
                    Kata sandi
                    <div className="auth-password-wrap">
                      <input type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Masukkan kata sandi" value={password} onChange={event => setPassword(event.target.value)} required />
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
                </>
              )}
              {oauthError === 'ambiguous' && (
                <>
                  <button className="auth-secondary-action" type="button" onClick={resolveOAuthTenant}>Lanjutkan dengan kode usaha</button>
                  <button className="auth-back" type="button" onClick={() => setOauthError('')}>Masuk dengan email / nomor telepon</button>
                </>
              )}
              <div className="auth-social-divider"><span>atau masuk dengan</span></div>
              <div className="auth-social-actions">
                <button className="auth-google-button" type="button" onClick={() => startOAuth('google', 'login')}><GoogleIcon />Masuk dengan Google</button>
                <button className="auth-google-button" type="button" onClick={() => startOAuth('facebook', 'login')}><FacebookIcon />Masuk dengan Facebook</button>
              </div>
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
              <p className="auth-agreement">
                Dengan mendaftar, Anda menyetujui <button type="button" className="auth-inline-link" onClick={() => setLegalDialog('terms')}>Syarat &amp; Ketentuan</button> serta <button type="button" className="auth-inline-link" onClick={() => setLegalDialog('privacy')}>Kebijakan Privasi</button>.
              </p>
              <button className="primary-button auth-submit" type="submit">Daftar</button>
              <div className="auth-social-divider"><span>atau daftar dengan</span></div>
              <div className="auth-social-actions">
                <button className="auth-google-button" type="button" onClick={() => startOAuth('google', 'signup')}><GoogleIcon />Daftar dengan Google</button>
                <button className="auth-google-button" type="button" onClick={() => startOAuth('facebook', 'signup')}><FacebookIcon />Daftar dengan Facebook</button>
              </div>
              <div className="auth-bottom-link">
                Sudah punya akun? <button type="button" onClick={() => switchMode('login')}>Masuk</button>
              </div>
            </>
          )}

          {mode === 'forgot' && (
            <>
              <label className="field">
                Email / Nomor telepon terdaftar
                <input autoComplete="username" placeholder="Contoh: budi@email.com atau 0812..." value={identifier} onChange={event => setIdentifier(event.target.value)} required />
              </label>
              <button className="primary-button auth-submit" type="submit">Kirim OTP</button>
              <div className="auth-bottom-link"><button type="button" onClick={() => switchMode('login')}>Kembali ke halaman masuk</button></div>
            </>
          )}

          {mode === 'otp' && (
            <>
              <div className="otp-inputs" role="group" aria-label="Masukkan 6 digit kode OTP">
                {otp.map((digit, index) => (
                  <input key={index} ref={element => { otpRefs.current[index] = element }} aria-label={`Digit OTP ${index + 1}`} type="text" inputMode="numeric" autoComplete={index === 0 ? 'one-time-code' : 'off'} pattern="[0-9]*" maxLength={1} value={digit} onChange={event => updateOtp(index, event.target.value)} onKeyDown={event => handleOtpKeyDown(index, event)} />
                ))}
              </div>
              <button className="primary-button auth-submit" type="submit">Verifikasi OTP</button>
              <div className="auth-resend">
                <span>Tidak menerima kode?</span>
                <button type="button" disabled={countdown > 0} onClick={() => { setCountdown(59); setNotice('Pengiriman ulang OTP akan diaktifkan setelah konfigurasi email selesai.') }}>
                  Kirim ulang {countdown > 0 ? `00:${String(countdown).padStart(2, '0')}` : 'sekarang'}
                </button>
              </div>
              <div className="auth-bottom-link"><button type="button" onClick={() => switchMode('login')}>Kembali ke halaman masuk</button></div>
            </>
          )}

          {mode === 'profile' && oauthSignup && (
            <>
              <label className="field">
                Nama Usaha
                <input autoComplete="organization" placeholder="Masukkan nama usaha" value={businessName} onChange={event => setBusinessName(event.target.value)} minLength={3} maxLength={150} required />
              </label>
              <button className="primary-button auth-submit" type="submit">Buat Usaha &amp; Masuk</button>
              <div className="auth-bottom-link"><button type="button" onClick={() => switchMode('login')}>Kembali ke halaman masuk</button></div>
            </>
          )}

          {mode === 'profile' && !oauthSignup && (
            <>
              <label className="field">
                Nama Usaha
                <input autoComplete="organization" placeholder="Masukkan nama usaha" value={businessName} onChange={event => setBusinessName(event.target.value)} minLength={2} maxLength={150} required />
              </label>
              <label className="field">
                Kata sandi
                <div className="auth-password-wrap">
                  <input type={showNewPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Minimal 12 karakter" minLength={12} maxLength={128} value={newPassword} onChange={event => setNewPassword(event.target.value)} required />
                  <button type="button" aria-label={showNewPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} onClick={() => setShowNewPassword(value => !value)}>{showNewPassword ? <EyeOff size={19} /> : <Eye size={19} />}</button>
                </div>
              </label>
              <label className="field">
                Konfirmasi Kata sandi
                <div className="auth-password-wrap">
                  <input type={showConfirmPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Ulangi kata sandi" minLength={12} maxLength={128} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} required />
                  <button type="button" aria-label={showConfirmPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} onClick={() => setShowConfirmPassword(value => !value)}>{showConfirmPassword ? <EyeOff size={19} /> : <Eye size={19} />}</button>
                </div>
              </label>
              <button className="primary-button auth-submit" type="submit">Selesaikan Pendaftaran</button>
              <div className="auth-bottom-link"><button type="button" onClick={() => switchMode('login')}>Kembali ke halaman masuk</button></div>
            </>
          )}

          {mode === 'reset' && (
            <>
              <label className="field">
                Kata sandi baru
                <div className="auth-password-wrap">
                  <input type={showNewPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Masukkan kata sandi baru" minLength={10} maxLength={128} value={newPassword} onChange={event => setNewPassword(event.target.value)} required />
                  <button type="button" aria-label={showNewPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} onClick={() => setShowNewPassword(value => !value)}>{showNewPassword ? <EyeOff size={19} /> : <Eye size={19} />}</button>
                </div>
              </label>
              <label className="field">
                Konfirmasi kata sandi baru
                <div className="auth-password-wrap">
                  <input type={showConfirmPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Ulangi kata sandi baru" minLength={10} maxLength={128} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} required />
                  <button type="button" aria-label={showConfirmPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} onClick={() => setShowConfirmPassword(value => !value)}>{showConfirmPassword ? <EyeOff size={19} /> : <Eye size={19} />}</button>
                </div>
              </label>
              <button className="primary-button auth-submit" type="submit">Simpan Kata Sandi Baru</button>
              <div className="auth-bottom-link"><button type="button" onClick={() => switchMode('login')}>Kembali ke halaman masuk</button></div>
            </>
          )}
        </section>
      </form>

      {showTechnicalWarning && (
        <div className="auth-status-warning" role="status">
          <span className="auth-status-dot is-error" />
          <span>{apiStatus === 'error' ? 'Koneksi API bermasalah' : 'Koneksi database bermasalah'}. Beberapa layanan mungkin tidak tersedia.</span>
        </div>
      )}

      {legalDialog && (
        <div className="auth-legal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setLegalDialog(null) }}>
          <section className="auth-legal-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-legal-title">
            <header>
              <h2 id="auth-legal-title">{legalDialog === 'terms' ? 'Syarat & Ketentuan' : 'Kebijakan Privasi'}</h2>
              <button type="button" aria-label="Tutup" onClick={() => setLegalDialog(null)}><X size={18} /></button>
            </header>
            {legalDialog === 'terms' ? (
              <div className="auth-legal-content">
                <p>Dengan menggunakan Sparepart Enzonic, Anda menyatakan bahwa informasi akun dan usaha yang diberikan benar serta Anda berwenang mengelola usaha tersebut.</p>
                <p>Pengguna wajib menjaga kerahasiaan akses akun, menggunakan aplikasi sesuai hukum, dan memastikan transaksi yang dicatat sesuai dokumen usaha. Pemilik usaha bertanggung jawab atas pengaturan pengguna dan pemeriksaan data usahanya.</p>
                <p>Akses dapat dibatasi apabila ditemukan penyalahgunaan, risiko keamanan, atau pelanggaran ketentuan. Perubahan penting pada ketentuan akan diinformasikan melalui aplikasi.</p>
              </div>
            ) : (
              <div className="auth-legal-content">
                <p>Sparepart Enzonic memproses nama, email, nomor telepon, identitas usaha, dan informasi autentikasi untuk menyediakan layanan serta mengamankan akun.</p>
                <p>Jika Anda masuk melalui Google atau Facebook, aplikasi menerima identitas penyedia, nama, dan email yang dibagikan untuk menghubungkan akun. Token akses penyedia digunakan untuk mengambil profil dan tidak disimpan sebagai kredensial login aplikasi.</p>
                <p>Data operasional dipisahkan berdasarkan usaha. Cookie sesi aplikasi bersifat HttpOnly. Informasi tidak dijual kepada pihak lain dan hanya dibagikan jika diperlukan untuk operasional layanan atau diwajibkan hukum.</p>
              </div>
            )}
            <button className="primary-button auth-submit" type="button" onClick={() => setLegalDialog(null)}>Saya mengerti</button>
          </section>
        </div>
      )}
    </main>
  )
}
