import * as React from 'react'
import EmailLayout from './EmailLayout'
import { CtaButton, Eyebrow, FactList, Paragraph, SmallPrint, Title } from './blocks'

interface CheckoutReminderEmailProps {
  eventTitle: string
  resumeUrl: string
}

/** The one email a visitor asked for from the checkout. No unsubscribe link: nothing else will follow. */
export function CheckoutReminderEmail({ eventTitle, resumeUrl }: CheckoutReminderEmailProps) {
  return (
    <EmailLayout preview={`Reprends ton inscription à ${eventTitle}.`}>
      <Eyebrow>Ton rappel</Eyebrow>
      <Title>Reprends ton inscription là où tu t’es arrêté</Title>
      <Paragraph>
        Tu as demandé un rappel pour finir ton inscription. Tes informations saisies sont conservées sur l’appareil que tu utilisais.
      </Paragraph>
      <FactList rows={[{ label: 'Événement', value: eventTitle }]} />
      <CtaButton href={resumeUrl}>Finaliser mon inscription</CtaButton>
      <SmallPrint>
        Les places sont remises en vente en continu, donc rien n’est réservé tant que le paiement n’est pas fait. Ce rappel est le seul email que
        tu recevras de cette demande, et ton adresse est supprimée sous 30 jours. Une question ? Réponds simplement à cet email.
      </SmallPrint>
    </EmailLayout>
  )
}

export default CheckoutReminderEmail
