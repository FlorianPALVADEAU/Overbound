import { renderEmail } from '@/lib/email/render'
import BootcampRegistrationEmail from '@/emails/BootcampRegistrationEmail'
import { sendTransactionalEmail } from '@/lib/email/transport/transactional'

const FROM = "Florian d'Overbound <no-reply@overbound-race.com>"

export async function sendBootcampRegistrationEmail(params: {
  to: string
  firstName: string | null
  bootcampTitle: string
  startsAt: string
  locationName: string
  locationAddress: string | null
}) {
  const html = await renderEmail(
    BootcampRegistrationEmail({
      firstName: params.firstName,
      bootcampTitle: params.bootcampTitle,
      startsAt: params.startsAt,
      locationName: params.locationName,
      locationAddress: params.locationAddress,
    }),
  )

  return sendTransactionalEmail({
    from: FROM,
    to: params.to,
    subject: `Ta place est confirmée — ${params.bootcampTitle}`,
    html,
  })
}
