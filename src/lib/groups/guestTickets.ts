/**
 * Billets achetés par un membre du groupe pour quelqu'un d'autre (collègue, ami sans compte).
 * Ils restent rattachés au compte de l'acheteur : sans cette liste, l'invité est invisible dans le groupe.
 */
export interface GuestTicket {
  registration_id: string
  /** Email complet du participant : réservé à l'admin. */
  email: string
  owner_profile_id: string
  bib_number: number | null
}

/** Version destinée aux participants : l'email est masqué (`da***@free.fr`). */
export interface PublicGuestTicket extends Omit<GuestTicket, 'email'> {
  masked_email: string
}

export interface GroupRegistrationRow {
  id: string
  user_id: string | null
  email: string | null
  bib_number: number | null
  companion_of: string | null
  cancelled_at: string | null
}

export const maskEmail = (email: string): string => {
  const [local, domain] = email.split('@')
  if (!domain) return '***'
  return `${local.slice(0, 2)}***@${domain}`
}

const normalize = (value: string | null | undefined) => (value ?? '').trim().toLowerCase()

/**
 * Un billet est « invité » quand son email diffère de celui du compte qui le possède.
 * Les dossards OPEN compagnons (`companion_of`) et les billets annulés sont ignorés.
 * Sans email de propriétaire connu, on ne devine rien : le billet n'est pas listé.
 */
export const findGuestTickets = (
  registrations: GroupRegistrationRow[],
  ownerEmails: ReadonlyMap<string, string | null>,
): GuestTicket[] =>
  registrations.flatMap((registration) => {
    if (registration.cancelled_at || registration.companion_of || !registration.user_id) return []
    const ownerEmail = normalize(ownerEmails.get(registration.user_id))
    const email = normalize(registration.email)
    if (!ownerEmail || !email || email === ownerEmail) return []
    return [
      {
        registration_id: registration.id,
        email,
        owner_profile_id: registration.user_id,
        bib_number: registration.bib_number,
      },
    ]
  })

export const toPublicGuestTicket = ({ email, ...rest }: GuestTicket): PublicGuestTicket => ({
  ...rest,
  masked_email: maskEmail(email),
})
