export type RegisterValidationInput = {
  firstName: string
  lastName: string
  email: string
  password: string
  confirmPassword: string
}

export type RegisterValidationError =
  | 'missing_required_fields'
  | 'invalid_email'
  | 'password_too_short'
  | 'password_mismatch'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const AUTH_CONFIG_ERROR_MESSAGE =
  "Erreur de configuration : URL de l'application introuvable."

export function isValidEmail(value: string) {
  return EMAIL_REGEX.test(value)
}

const SAME_ORIGIN_PROBE = 'https://same-origin.invalid'

/**
 * True only for a path on this site. Rejects protocol-relative URLs (`//host`),
 * backslash tricks (`/\host`, browsers read `\` as `/`), absolute URLs and
 * control characters. Pentest 2026-12-10, CAND-05 and the server callback.
 */
export function isSafeRelativePath(value: string | null | undefined): value is string {
  if (!value || value[0] !== '/') return false
  if (value[1] === '/' || value.includes('\\')) return false
  if (/[\u0000-\u001f\u007f]/.test(value)) return false
  try {
    return new URL(value, SAME_ORIGIN_PROBE).origin === SAME_ORIGIN_PROBE
  } catch {
    return false
  }
}

export function resolveSafeNextPath(next: string | null | undefined, fallback = '/account') {
  return isSafeRelativePath(next) ? next : fallback
}

export function resolveAuthBaseUrl(runtimeOrigin?: string | null, envSiteUrl?: string | null) {
  // Prefer the canonical site URL so the OAuth flow starts and ends on the
  // same host. middleware.ts force-redirects any non-canonical host to
  // envSiteUrl before the callback route can exchange the PKCE code, so
  // anchoring on runtimeOrigin here would strand the code verifier cookie
  // on the host the user happened to load the page from (apex vs www,
  // preview domain, etc.) — see PKCE "code verifier not found" bug.
  const base = envSiteUrl || runtimeOrigin || null
  if (!base) return null
  return base.replace(/\/$/, '')
}

export function buildAuthCallbackUrl(baseUrl: string, nextPath: string) {
  return `${baseUrl}/auth/callback?next=${encodeURIComponent(nextPath)}`
}

export function validateRegisterInput(input: RegisterValidationInput): RegisterValidationError | null {
  if (
    !input.firstName.trim() ||
    !input.lastName.trim() ||
    !input.email ||
    !input.password ||
    !input.confirmPassword
  ) {
    return 'missing_required_fields'
  }

  if (!isValidEmail(input.email)) {
    return 'invalid_email'
  }

  if (input.password.length < 6) {
    return 'password_too_short'
  }

  if (input.password !== input.confirmPassword) {
    return 'password_mismatch'
  }

  return null
}

export function registerValidationErrorMessage(error: RegisterValidationError) {
  switch (error) {
    case 'missing_required_fields':
      return 'Veuillez remplir tous les champs obligatoires.'
    case 'invalid_email':
      return 'Adresse email invalide.'
    case 'password_too_short':
      return 'Le mot de passe doit contenir au moins 6 caractères.'
    case 'password_mismatch':
      return 'Les mots de passe ne correspondent pas.'
  }
}

export function mapRegisterAuthErrorMessage(message: string) {
  const normalized = message.toLowerCase()
  const accountAlreadyExists =
    normalized.includes('already registered') ||
    normalized.includes('already exists') ||
    normalized.includes('user already')

  if (accountAlreadyExists) {
    return 'Cette adresse est déjà utilisée. Connecte-toi avec Google ou utilise "Mot de passe oublié".'
  }

  return message
}

export const ACCOUNT_ALREADY_EXISTS_MESSAGE =
  'Un compte existe déjà avec cette adresse. Connecte-toi avec ton mot de passe, avec Google, ou utilise "Mot de passe oublié".'

/**
 * Supabase hides existing accounts (email enumeration protection): signUp on a
 * confirmed address returns no error and no email is sent, but the returned
 * user has an empty `identities` array.
 */
export function isExistingAccountSignup(user: { identities?: unknown[] | null } | null | undefined) {
  return Boolean(user && Array.isArray(user.identities) && user.identities.length === 0)
}

export function mapResendConfirmationErrorMessage(message: string) {
  const normalized = message.toLowerCase()
  const isRateLimited =
    normalized.includes('security purposes') ||
    normalized.includes('wait') ||
    normalized.includes('too many')

  if (isRateLimited) {
    return "Trop de demandes rapprochées. Attends une minute puis réessaie de renvoyer l'email."
  }

  return message
}

export function mapOAuthCallbackErrorMessage(message: string) {
  const normalized = message.toLowerCase()
  const looksLikeInAppBrowserBlock =
    normalized.includes('access_denied') ||
    normalized.includes('popup closed') ||
    normalized.includes('user canceled') ||
    normalized.includes('webview') ||
    normalized.includes('browser') ||
    normalized.includes('oauth provider error')

  if (looksLikeInAppBrowserBlock) {
    return 'La connexion Google a été bloquée par le navigateur intégré. Ouvre cette page dans Safari/Chrome puis réessaie.'
  }

  return message
}
