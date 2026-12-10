import * as React from 'react'
import EmailLayout from './EmailLayout'
import { CtaButton, Eyebrow, Paragraph, SmallPrint, Title } from './blocks'

interface PopupSubscribeConfirmationRequestEmailProps {
  firstName?: string | null
  confirmUrl: string
}

export function PopupSubscribeConfirmationRequestEmail({ firstName, confirmUrl }: PopupSubscribeConfirmationRequestEmailProps) {
  return (
    <EmailLayout preview="Confirme ton adresse pour recevoir les nouvelles d'Overbound et ton code de bienvenue.">
      <Eyebrow>Newsletter</Eyebrow>
      <Title>{firstName ? `${firstName}, confirme ton adresse` : 'Confirme ton adresse'}</Title>
      <Paragraph>
        Tu as demandé à recevoir les nouvelles d&apos;Overbound : annonces d&apos;événements, changements de prix et
        actualités. Clique sur le bouton pour confirmer que cette adresse est bien la tienne. Ton code de bienvenue
        arrive juste après.
      </Paragraph>

      <CtaButton href={confirmUrl}>Je confirme mon inscription</CtaButton>

      <SmallPrint>
        Ce lien est valable 48 heures. Si tu n&apos;as rien demandé, ignore cet email : sans ton clic, rien n&apos;est
        enregistré et tu ne recevras aucun message de notre part.
      </SmallPrint>
    </EmailLayout>
  )
}

export default PopupSubscribeConfirmationRequestEmail
