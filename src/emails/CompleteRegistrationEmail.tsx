import * as React from 'react'
import EmailLayout from './EmailLayout'
import { CtaButton, Eyebrow, FactList, Paragraph, SmallPrint, Title } from './blocks'

interface CompleteRegistrationEmailProps {
  firstName?: string | null
  eventTitle: string
  eventDateLabel: string
  ticketName: string | null
  bibNumber: number | null
  /** Departure already given, e.g. "12h10". The holder can ask for another one by replying. */
  departureLabel: string | null
  completeUrl: string
  /** The first email carried a link that did not work: say so before anything else. */
  isCorrection?: boolean
}

/** Sent once to a holder whose registration was rebuilt after the checkout data was lost: one step left. */
export function CompleteRegistrationEmail({
  firstName,
  eventTitle,
  eventDateLabel,
  ticketName,
  bibNumber,
  departureLabel,
  completeUrl,
  isCorrection = false,
}: CompleteRegistrationEmailProps) {
  const rows = [
    { label: 'Événement', value: eventTitle },
    { label: 'Date', value: eventDateLabel },
    ...(ticketName ? [{ label: 'Billet', value: ticketName }] : []),
    ...(bibNumber !== null ? [{ label: 'Dossard', value: String(bibNumber) }] : []),
    ...(departureLabel ? [{ label: 'Départ (SAS)', value: departureLabel }] : []),
  ]

  return (
    <EmailLayout preview={`Ta place est réservée. Il manque ta décharge signée pour ${eventTitle}.`}>
      <Eyebrow>Dernière étape</Eyebrow>
      <Title>Ta place est réservée, finalise ton inscription</Title>
      <Paragraph>{firstName ? `Bonjour ${firstName},` : 'Bonjour,'}</Paragraph>
      {isCorrection ? (
        <Paragraph>
          Le lien de notre email précédent ne fonctionnait pas, c’est une erreur de notre part. Voici le bon : tu peux ignorer l’ancien message.
        </Paragraph>
      ) : null}
      <Paragraph>
        Ton paiement est bien reçu et ta place est réservée. À l’ouverture de la billetterie, un incident technique de notre côté a effacé les
        informations que tu avais saisies : ton inscription existe, mais il lui manque ta décharge signée, ton contact d’urgence et, selon
        l’offre, ta taille de T-shirt. Désolés pour ça.
      </Paragraph>
      <FactList rows={rows} />
      <CtaButton href={completeUrl}>Finaliser mon inscription</CtaButton>
      <SmallPrint>
        Ça prend deux minutes. Tu seras invité à te connecter avec l’adresse de ton compte. Sans décharge signée, le départ ne pourra pas être
        validé le jour de l’événement. Ton créneau de départ t’a été attribué automatiquement : réponds à cet email si tu préfères un autre créneau,
        nous le changerons pour toi.
      </SmallPrint>
    </EmailLayout>
  )
}

export default CompleteRegistrationEmail
