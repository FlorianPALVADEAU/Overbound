import { useQuery } from '@tanstack/react-query'

export interface CompletionDetails {
  registration: {
    id: string
    bibNumber: number | null
    startTime: string | null
    event: { title: string | null; date: string | null; location: string | null }
    ticketName: string | null
  }
  defaults: { firstName: string; lastName: string; birthDate: string }
  askTshirtSize: boolean
  tshirtSizes: readonly string[]
}

export const COMPLETION_QUERY_KEY = (registrationId: string) => ['account', 'registration-completion', registrationId] as const

const fetchCompletion = async (registrationId: string): Promise<CompletionDetails> => {
  const response = await fetch(`/api/account/registrations/${registrationId}/complete`, { cache: 'no-store', credentials: 'include' })
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}))
    throw new Error(payload.error || 'Impossible de charger cette inscription.')
  }
  return (await response.json()) as CompletionDetails
}

export const useCompletionDetails = (registrationId: string) =>
  useQuery<CompletionDetails, Error>({
    queryKey: COMPLETION_QUERY_KEY(registrationId),
    queryFn: () => fetchCompletion(registrationId),
    retry: false,
  })
