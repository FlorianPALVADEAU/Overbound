import { notFound } from 'next/navigation'
import { CelebrationPlayground } from './CelebrationPlayground'

// Dev-only: replay the post-purchase celebration without a real registration.
export default async function CelebrationPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ n?: string }>
}) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { n } = await searchParams
  const count = Math.min(Math.max(Number(n) || 1, 1), 50)
  return <CelebrationPlayground teamSize={count} />
}
