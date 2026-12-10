'use client'

import Link from 'next/link'
import Image from 'next/image'
import { Suspense, useEffect, useRef, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  AlertCircleIcon,
  CheckCircleIcon,
  EyeIcon,
  EyeOffIcon,
  LoaderIcon,
  UserIcon,
} from 'lucide-react'
import { isSafeRelativePath, resolveSafeNextPath } from '@/lib/auth/clientValidation'
import { AUTH_VISUALS, pickRandomAuthVisual } from '@/lib/auth/authVisuals'
import { useAuthFlow } from '@/hooks/auth/useAuthFlow'

const VERIFICATION_CODE_LENGTH = 6

function RegisterInner() {
  const searchParams = useSearchParams()
  const router = useRouter()

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [verificationDigits, setVerificationDigits] = useState<string[]>(
    () => Array.from({ length: VERIFICATION_CODE_LENGTH }, () => ''),
  )
  const [authVisual, setAuthVisual] = useState<string | null>(null)
  const verificationInputRefs = useRef<Array<HTMLInputElement | null>>([])

  const nextPath = resolveSafeNextPath(searchParams.get('next'))

  const {
    email,
    setEmail,
    password,
    setPassword,
    confirmPassword,
    setConfirmPassword,
    loading,
    message,
    setMessage,
    inAppBrowserName,
    pendingVerificationEmail,
    resendingConfirmation,
    resendCooldown,
    verifyingCode,
    signup,
    resendConfirmationEmail,
    verifySignupCode,
    resetVerificationStep,
    signInWithGoogle,
    maybeAutoStartGoogleOAuth,
    openInExternalBrowser,
  } = useAuthFlow({
    nextPath,
    emailConfirmRedirectPath: '/account',
    onAuthenticated: () => {
      router.push(nextPath)
      router.refresh()
    },
  })

  const isVerificationStep = Boolean(pendingVerificationEmail)
  const verificationCode = verificationDigits.join('')
  const canSubmitRegister =
    firstName.trim().length > 0 &&
    lastName.trim().length > 0 &&
    email.trim().length > 0 &&
    password.trim().length > 0 &&
    confirmPassword.trim().length > 0

  useEffect(() => {
    const popupNotice = searchParams.get('popup_notice')
    if (popupNotice === 'email_in_database_register') {
      setMessage({
        type: 'error',
        text: 'Cette adresse e-mail existe déjà dans notre base. Prochaine étape: crée ton compte.',
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  useEffect(() => {
    const storageKey = 'overbound-auth-visual'
    const persisted = window.localStorage.getItem(storageKey)
    if (persisted && AUTH_VISUALS.includes(persisted as (typeof AUTH_VISUALS)[number])) {
      setAuthVisual(persisted)
      return
    }

    const randomVisual = pickRandomAuthVisual()
    window.localStorage.setItem(storageKey, randomVisual)
    setAuthVisual(randomVisual)
  }, [])

  useEffect(() => {
    maybeAutoStartGoogleOAuth(searchParams.get('oauth'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  useEffect(() => {
    if (!isVerificationStep) return
    verificationInputRefs.current[0]?.focus()
  }, [isVerificationStep])

  const handleRegister = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const wentToVerification = await signup({ firstName: firstName.trim(), lastName: lastName.trim() })
    if (!wentToVerification) {
      setVerificationDigits(Array.from({ length: VERIFICATION_CODE_LENGTH }, () => ''))
      setFirstName('')
      setLastName('')
    }
  }

  const handleVerificationDigitChange = (index: number, value: string) => {
    const digitsOnly = value.replace(/\D/g, '')
    if (!digitsOnly) {
      setVerificationDigits((prev) => {
        const next = [...prev]
        next[index] = ''
        return next
      })
      return
    }

    setVerificationDigits((prev) => {
      const next = [...prev]
      digitsOnly.slice(0, VERIFICATION_CODE_LENGTH - index).split('').forEach((digit, offset) => {
        next[index + offset] = digit
      })
      return next
    })

    const nextIndex = Math.min(index + digitsOnly.length, VERIFICATION_CODE_LENGTH - 1)
    verificationInputRefs.current[nextIndex]?.focus()
  }

  const handleVerificationPaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '')
    if (!pasted) return
    event.preventDefault()
    setVerificationDigits((prev) => {
      const next = [...prev]
      pasted.slice(0, VERIFICATION_CODE_LENGTH).split('').forEach((digit, index) => {
        next[index] = digit
      })
      return next
    })

    const focusIndex = Math.min(pasted.length, VERIFICATION_CODE_LENGTH) - 1
    if (focusIndex >= 0) {
      verificationInputRefs.current[focusIndex]?.focus()
    }
  }

  const handleVerificationKeyDown = (event: React.KeyboardEvent<HTMLInputElement>, index: number) => {
    if (event.key === 'Backspace') {
      if (verificationDigits[index]) {
        setVerificationDigits((prev) => {
          const next = [...prev]
          next[index] = ''
          return next
        })
        return
      }
      if (index > 0) {
        verificationInputRefs.current[index - 1]?.focus()
        setVerificationDigits((prev) => {
          const next = [...prev]
          next[index - 1] = ''
          return next
        })
      }
      return
    }

    if (event.key === 'ArrowLeft' && index > 0) {
      verificationInputRefs.current[index - 1]?.focus()
      return
    }

    if (event.key === 'ArrowRight' && index < VERIFICATION_CODE_LENGTH - 1) {
      verificationInputRefs.current[index + 1]?.focus()
    }
  }

  const handleVerifyCode = async () => {
    const verified = await verifySignupCode(verificationCode)
    if (verified) {
      setVerificationDigits(Array.from({ length: VERIFICATION_CODE_LENGTH }, () => ''))
    }
  }

  const handleResetVerificationStep = () => {
    resetVerificationStep()
    setVerificationDigits(Array.from({ length: VERIFICATION_CODE_LENGTH }, () => ''))
  }

  return (
    <main className="bg-background text-white">
      <div className="grid min-h-[calc(100dvh-96px)] lg:grid-cols-[40%_60%]">
        <section className="relative hidden lg:block">
          {authVisual ? (
            <Image src={authVisual} alt="Course Overbound" fill priority sizes="40vw" className="object-cover" />
          ) : null}
          <div className="absolute inset-0 bg-black/35" />
        </section>

        <section className="flex items-center justify-center px-6 py-8 lg:px-14">
          <div className="w-full max-w-lg space-y-6">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-label text-primary">Overbound</p>
              <h1 className="text-4xl font-display font-bold uppercase uppercase leading-none">
                {isVerificationStep ? 'Vérifie ton email' : 'Créer un compte'}
              </h1>
            </div>

            {!isVerificationStep ? (
              <>
                <form onSubmit={handleRegister} className="space-y-5">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <label htmlFor="firstName" className="text-sm text-muted-foreground">Prénom</label>
                      <Input
                        id="firstName"
                        type="text"
                        value={firstName}
                        onChange={(event) => setFirstName(event.target.value)}
                        disabled={loading}
                        required
                        autoComplete="given-name"
                        placeholder="Jean"
                        className="h-11 border-border bg-card/60 text-white placeholder:text-subtle"
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="lastName" className="text-sm text-muted-foreground">Nom</label>
                      <Input
                        id="lastName"
                        type="text"
                        value={lastName}
                        onChange={(event) => setLastName(event.target.value)}
                        disabled={loading}
                        required
                        autoComplete="family-name"
                        placeholder="Dupont"
                        className="h-11 border-border bg-card/60 text-white placeholder:text-subtle"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="email" className="text-sm text-muted-foreground">Adresse e-mail</label>
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      disabled={loading}
                      autoComplete="email"
                      placeholder="vous@exemple.com"
                      className="h-11 border-border bg-card/60 text-white placeholder:text-subtle"
                    />
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="password" className="text-sm text-muted-foreground">Mot de passe</label>
                    <div className="relative">
                      <Input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        disabled={loading}
                        autoComplete="new-password"
                        placeholder="••••••••"
                        className="h-11 border-border bg-card/60 pr-10 text-white placeholder:text-subtle"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-0 top-1/2 -translate-y-1/2 rounded-xl p-2 text-muted-foreground hover:text-foreground"
                        aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      >
                        {showPassword ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="confirmPassword" className="text-sm text-muted-foreground">Confirmer le mot de passe</label>
                    <Input
                      id="confirmPassword"
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      disabled={loading}
                      autoComplete="new-password"
                      placeholder="••••••••"
                      className="h-11 border-border bg-card/60 text-white placeholder:text-subtle"
                    />
                  </div>

                  <p className="text-xs text-subtle">
                    En vous connectant, vous acceptez nos{' '}
                    <Link href="/cgu" className="text-primary underline-offset-4 underline">conditions d’utilisation</Link>
                    {' '}et notre{' '}
                    <Link href="/privacy-policies" className="text-primary underline-offset-4 underline">politique de confidentialité</Link>.
                    Tu peux demander la suppression de ton compte et de tes données à tout moment depuis ton profil.
                  </p>

                  <Button
                    type="submit"
                    className="h-12 w-full rounded-full bg-primary font-semibold text-primary-foreground hover:bg-primary/90"
                    disabled={loading || !canSubmitRegister}
                  >
                    {loading ? (
                      <>
                        <LoaderIcon className="mr-2 h-4 w-4 animate-spin" />
                        Création…
                      </>
                    ) : (
                      <>
                        <UserIcon className="mr-2 h-4 w-4" />
                        Créer mon compte
                      </>
                    )}
                  </Button>
                </form>

                <div className="space-y-4">
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-border" />
                    </div>
                    <div className="relative flex justify-center">
                      <span className="bg-background px-3 text-xs uppercase tracking-wide text-subtle">ou</span>
                    </div>
                  </div>
                  <Button
                    onClick={() => {
                      if (inAppBrowserName) {
                        openInExternalBrowser('google')
                        return
                      }
                      void signInWithGoogle()
                    }}
                    variant="outline"
                    className="h-12 w-full rounded-full border-primary/60 bg-primary/15 text-white shadow-[0_0_30px_-12px_rgba(34,197,94,0.75)] hover:bg-primary/25"
                    disabled={loading}
                  >
                    <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                      <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                    Continuer avec Google
                  </Button>
                </div>

                {inAppBrowserName ? (
                  <Alert>
                    <AlertCircleIcon className="h-4 w-4" />
                    <AlertDescription className="space-y-2">
                      <p>Le navigateur intégré ({inAppBrowserName}) bloque souvent la connexion Google.</p>
                      <Button type="button" variant="secondary" size="sm" onClick={() => openInExternalBrowser('google')}>
                        Ouvrir dans Safari / Chrome
                      </Button>
                    </AlertDescription>
                  </Alert>
                ) : null}
              </>
            ) : (
              <div className="space-y-4 rounded-2xl border border-border bg-card/60 p-5">
                <p className="text-sm text-muted-foreground">
                  Saisis le code envoyé à <span className="font-semibold text-white">{pendingVerificationEmail}</span>.
                </p>
                <div className="flex justify-center gap-2 sm:gap-3">
                  {verificationDigits.map((digit, index) => (
                    <input
                      key={index}
                      ref={(element) => {
                        verificationInputRefs.current[index] = element
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={index === 0 ? 'one-time-code' : 'off'}
                      pattern="[0-9]*"
                      value={digit}
                      onChange={(event) => handleVerificationDigitChange(index, event.target.value)}
                      onKeyDown={(event) => handleVerificationKeyDown(event, index)}
                      onPaste={handleVerificationPaste}
                      onFocus={(event) => event.target.select()}
                      disabled={verifyingCode}
                      className="h-14 w-11 rounded-xl border border-border bg-background text-center text-2xl font-semibold text-white outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/40 sm:h-16 sm:w-12"
                      aria-label={`Chiffre ${index + 1} du code`}
                    />
                  ))}
                </div>
                <div className="space-y-2">
                  <Button
                    type="button"
                    className="h-12 w-full rounded-full bg-primary font-semibold text-primary-foreground hover:bg-primary/90"
                    onClick={handleVerifyCode}
                    disabled={verifyingCode || verificationCode.trim().length !== VERIFICATION_CODE_LENGTH}
                  >
                    {verifyingCode ? (
                      <>
                        <LoaderIcon className="mr-2 h-4 w-4 animate-spin" />
                        Vérification…
                      </>
                    ) : (
                      'Valider le code'
                    )}
                  </Button>
                  <div className="flex items-center justify-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-label text-muted-foreground hover:text-white"
                      onClick={resendConfirmationEmail}
                      disabled={loading || resendingConfirmation || verifyingCode || resendCooldown > 0}
                    >
                      {resendingConfirmation ? (
                        <>
                          <LoaderIcon className="mr-1 h-3 w-3 animate-spin" />
                          Envoi…
                        </>
                      ) : resendCooldown > 0 ? (
                        `Renvoyer dans ${resendCooldown}s`
                      ) : (
                        'Renvoyer le code'
                      )}
                    </Button>
                  </div>
                  <Button type="button" variant="ghost" className="w-full text-muted-foreground" onClick={handleResetVerificationStep}>
                    Modifier mon email
                  </Button>
                </div>
              </div>
            )}

            {message ? (
              <div className="space-y-2">
                <Alert variant={message.type === 'error' ? 'destructive' : 'default'}>
                  {message.type === 'error' ? <AlertCircleIcon className="h-4 w-4" /> : <CheckCircleIcon className="h-4 w-4" />}
                  <AlertDescription>{message.text}</AlertDescription>
                </Alert>
              </div>
            ) : null}

            <div className="text-center text-sm text-muted-foreground">
              Déjà un compte ?{' '}
              <Link
                href={
                  (() => {
                    const next = searchParams.get('next')
                    return isSafeRelativePath(next)
                      ? `/auth/login?next=${encodeURIComponent(next)}`
                      : '/auth/login'
                  })()
                }
                className="text-primary underline-offset-4 underline"
              >
                Se connecter
              </Link>
            </div>

          </div>
        </section>
      </div>
    </main>
  )
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-[60vh] items-center justify-center bg-linear-to-b from-background to-muted/20 p-6">
          <div className="text-sm text-muted-foreground">Chargement de la page d’inscription…</div>
        </main>
      }
    >
      <RegisterInner />
    </Suspense>
  )
}
