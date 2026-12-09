interface NamedParticipant {
  firstName?: string
  lastName?: string
}

export const DUPLICATE_PARTICIPANT_MESSAGE =
  'Cette personne est déjà inscrite sur cette commande. Un participant ne peut avoir qu’un seul dossard par commande.'

const normalize = (value: string | undefined) =>
  (value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[\s'’-]+/g, ' ')
    .trim()

/** Same first and last name, whatever the case, accents or spacing. A blank name never matches. */
export const participantNameKey = ({ firstName, lastName }: NamedParticipant): string | null => {
  const first = normalize(firstName)
  const last = normalize(lastName)
  return first && last ? `${first}|${last}` : null
}

/** Positions of the participants who repeat an earlier one of the same order. The first occurrence stays valid. */
export const duplicateParticipantIndexes = (participants: readonly NamedParticipant[]): Set<number> => {
  const seen = new Set<string>()
  const duplicates = new Set<number>()
  participants.forEach((participant, index) => {
    const key = participantNameKey(participant)
    if (!key) return
    if (seen.has(key)) duplicates.add(index)
    else seen.add(key)
  })
  return duplicates
}
