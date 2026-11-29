import { redirect } from 'next/navigation'

/** One screen for every bib: the account home. Old links and `?ticket=` keep working. */
export default async function AccountTicketsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const ticket = (await searchParams).ticket
  const id = Array.isArray(ticket) ? ticket[0] : ticket
  redirect(id ? `/account?ticket=${encodeURIComponent(id)}` : '/account')
}
