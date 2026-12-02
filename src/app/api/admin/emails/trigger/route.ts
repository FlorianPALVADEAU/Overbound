import { formatProfileName, firstNameFromUserMetadata } from '@/lib/account/profile'
import type { SendResult } from '@/lib/email/transport'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const triggerBodySchema = z.object({ type: z.string().trim().min(1) })
import { createSupabaseServer } from '@/lib/supabase/server'
import { withRequestLogging } from '@/lib/logging/adminRequestLogger'
import { requireAdmin } from '@/lib/auth/requireAdmin'
import {
  sendOnboardingEmail,
  sendProfileCompletionReminderEmail,
  sendEventPrepEmail,
  sendPostEventThankYouEmail,
  sendTicketEmail,
  sendNewEventAnnouncementEmail,
  sendEventOpeningEmail,
  sendPriceChangeReminderEmail,
  sendPromoCampaignEmail,
  sendInactiveUserEmail,
  sendAbandonedCheckoutEmail,
  sendEventUpdateEmail,
  sendAdminDigestEmail,
  sendVolunteerRecruitmentEmail,
  sendVolunteerAssignmentEmail,
  sendB2bQuoteConfirmationEmail,
} from '@/lib/email'
import { sendAmbassadorRewardEarnedEmail, sendAmbassadorRewardStatusEmail } from '@/lib/ambassadors/email'
import { getEmailAssetsBaseUrl } from '@/lib/email/config'
import { loadNextEdition } from '@/lib/seo/loadNextEdition'
import { labelOf, PROJECT_TYPES, TEAM_SIZES } from '@/lib/b2b/quoteRequest'

export const runtime = 'nodejs'


/** Marketing senders report failures instead of throwing: a test send must not claim success on a rejection. */
function assertSent(result: SendResult) {
  if (!result.ok) {
    throw new Error(`${result.error.code}: ${result.error.message}`)
  }
}

const SITE_URL = getEmailAssetsBaseUrl()
const ACCOUNT_URL = `${SITE_URL}/account`
const EVENTS_URL = `${SITE_URL}/events`
const BLOG_URL = `${SITE_URL}/blog`
const ADMIN_LOGS_URL = `${SITE_URL}/dashboard/logs`
const CAMPAIGN_HERO_IMAGE_PATH =
  '/images/og/crowd.jpg'

const SAMPLE_QR =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAJQAAACUCAYAAAB1PADUAAAAAklEQVR4AewaftIAAATiSURBVO3BQY4bSRAEwfAC//9lXx3zVECjkzNaIczwj1QtOaladFK16KRq0UnVopOqRSdVi06qFp1ULTqpWnRSteikatFJ1aKTqkUnVYtOqhZ98hKQn6TmBsgTaiYgk5oJyKTmm4D8JDVvnFQtOqladFK16JNlajYB2aTmCSBPALlR84aaTUA2nVQtOqladFK16JMvA/KEmieATGomIBOQSc2NmgnIG0Bu1DwB5Ak133RSteikatFJ1aJP/nFqboBMaiYgN0AmNU8A+ZecVC06qVp0UrXok38MkE1qJiCTmieATGr+JSdVi06qFp1ULfrky9T8JjUTkEnNG0Bu1ExqNqn5m5xULTqpWnRSteiTZUB+k5oJyKRmAjKpmYBMaiYgk5oJyKRmAjKpuQHyNzupWnRSteikatEnL6n5mwCZ1HyTmieAPKHm/+SkatFJ1aKTqkWfvARkUjMB2aRmUvMEkCfUTEBu1NyoeQLIJjXfdFK16KRq0UnVok+WAZnUTECeUDMBmdRsAnKj5gk1TwC5UTMBuVEzAZnUbDqpWnRSteikatEnP0zNBOQGyKRmAvKEmgnIE0CeUHMD5EbNBGRScwPkJ51ULTqpWnRStQj/yAtAJjVvAJnUPAFkUjMBmdRMQCY1bwC5UTMBuVEzAblRMwG5UfPGSdWik6pFJ1WLPvllQCY1E5AbNZOaCcgNkEnNBORGzQRkUnMDZFIzAblR84aaTSdVi06qFp1ULfrky4BMaiY1E5BJzQTkCTU3QG7U3ACZ1ExAJjWTmhs1E5An1Pykk6pFJ1WLTqoWffKSmhs1E5BJzaRmAjKpeQPIpOYJIJOaCcgbQCY1N2pugExqvumkatFJ1aKTqkX4R14AcqNmE5AbNTdAbtRMQCY1E5BJzQ2QGzUTkEnNBORGzU86qVp0UrXopGrRJ8vU3ACZ1ExA3gAyqZnUPKFmAjKpmYDcqJmA3Kh5Qs1vOqladFK16KRqEf6RF4DcqPlNQCY1N0Bu1DwBZFIzAblR839yUrXopGrRSdWiT5apuQFyo2YC8oSaGyBvAJnUTEBugExqngAyqZmAPKFm00nVopOqRSdViz75y6m5ATIBmdTcALlRcwNkUnMD5AbIjZoJyI2aGyCTmjdOqhadVC06qVr0yQ9T8wSQGzUTkBsgN2omIE8AuVEzAXkCyBtAJjWbTqoWnVQtOqlahH/kfwzIpOYGyI2aGyCTmieA3Kh5Asik5gkgk5o3TqoWnVQtOqla9MlLQH6SmknNBOQJNW8AuVEzqZmA3ACZ1NwAeULNppOqRSdVi06qFn2yTM0mIDdAJjUTkEnNBGRSMwGZ1DwBZFLzhJon1Pymk6pFJ1WLTqoWffJlQJ5Qs0nNG2omIJOaTUC+CcikZtNJ1aKTqkUnVYs+qSsgN0AmNZOaJ9TcAPmbnVQtOqladFK16JN/DJBJzY2aGzUTkEnNBOQJNROQGzUTkBsgP+mkatFJ1aKTqkWffJmab1JzA2RSMwGZ1NyomYBMam6ATEBu1NyomYDcqPmmk6pFJ1WLTqoWfbIMyE8C8gSQGyCTmgnIDZBJzY2aGyBvqJmATGo2nVQtOqladFK1CP9I1ZKTqkUnVYtOqhadVC06qVp0UrXopGrRSdWik6pFJ1WLTqoWnVQtOqladFK16KRq0X9aSko0AxfyTgAAAABJRU5ErkJggg=='

const handlePost = async (request: NextRequest) => {
  try {
    const auth = await requireAdmin(request)
    if (!auth.ok) {
      return auth.response
    }
    const user = auth.user

    if (!user.email) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
    }

    const supabase = await createSupabaseServer()
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, first_name, last_name, phone, date_of_birth, marketing_opt_in')
      .eq('id', user.id)
      .single()

    if (!profile) {
      return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })
    }

    const parsedPayload = triggerBodySchema.safeParse(await request.json().catch(() => null))
    if (!parsedPayload.success) {
      return NextResponse.json({ error: 'Type d’email manquant.' }, { status: 400 })
    }
    const type = parsedPayload.data.type

    const firstName = profile.first_name ?? firstNameFromUserMetadata(user.user_metadata)
    const displayName = formatProfileName(profile) ?? user.email

    const handlers: Record<string, () => Promise<string>> = {
      onboarding: async () => {
        await sendOnboardingEmail({
          to: user.email!,
          firstName,
          accountUrl: ACCOUNT_URL,
          eventsUrl: EVENTS_URL,
          blogUrl: BLOG_URL,
        })
        return 'Email onboarding envoyé.'
      },
      profile_nudge: async () => {
        await sendProfileCompletionReminderEmail({
          to: user.email!,
          firstName,
          accountUrl: ACCOUNT_URL,
          missingFields: ['Téléphone', 'Date de naissance'],
        })
        return 'Rappel profil incomplet envoyé.'
      },
      event_prep: async () => {
        await sendEventPrepEmail({
          to: user.email!,
          participantName: displayName ?? 'Athlète',
          eventTitle: 'Ultra Arena',
          eventDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          eventLocation: 'Parc de Miribel-Jonage',
          weeksRemaining: 2,
          checklist: [
            'Vérifie ton équipement et ton QR code dans ton compte.',
            'Planifie ton covoiturage.',
            'Hydrate-toi régulièrement cette semaine.',
          ],
          trainingUrl: `${SITE_URL}/blog`,
        })
        return 'Email de préparation envoyé.'
      },
      post_event: async () => {
        await sendPostEventThankYouEmail({
          to: user.email!,
          participantName: displayName ?? 'Athlète',
          eventTitle: 'Horizon',
          eventId: 'ec2b4789-0081-4754-8539-1fcfd191092e',
          userId: user.id,
          feedbackUrl: `${SITE_URL}/feedback/form`,
          nextEventUrl: EVENTS_URL,
          photosUrl: `${SITE_URL}/blog/photos`,
        })
        return 'Email de remerciement envoyé.'
      },
      ticket_confirmation: async () => {
        const sent = await sendTicketEmail({
          to: user.email!,
          participantName: displayName ?? 'Athlète',
          eventTitle: 'Ultra Arena',
          eventDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
          eventLocation: 'Lac de Vassivière',
          ticketName: 'Format Élite 12 km',
          qrUrl: SAMPLE_QR,
          manageUrl: `${ACCOUNT_URL}/tickets`,
        })
        // The transport reports a rejected send in `error` without throwing: a test send must not claim success.
        if (sent.error) throw new Error(sent.error.message)
        return 'Billet de démonstration envoyé.'
      },
      b2b_quote_confirmation: async () => {
        const edition = await loadNextEdition()
        await sendB2bQuoteConfirmationEmail({
          to: user.email!,
          contactName: displayName ?? 'Claire Martin',
          companyName: 'Entreprise de démonstration',
          teamSizeLabel: labelOf(TEAM_SIZES, '10-19'),
          projectTypeLabel: labelOf(PROJECT_TYPES, 'tickets'),
          editionWindow: edition.window,
          editionStatus: edition.detailsStatus,
        })
        return 'Confirmation de devis entreprise envoyée.'
      },
      marketing_new_event: async () => {
        assertSent(await sendNewEventAnnouncementEmail({
          to: user.email!,
          firstName,
          userId: user.id,
          eventTitle: 'Night Run Paris',
          eventDate: 'Vendredi 12 septembre',
          eventLocation: 'Paris — Bois de Boulogne',
          eventUrl: `${EVENTS_URL}/night-run`,
          highlight: 'Format nocturne inédit + obstacles lumineux.',
        }))
        return 'Annonce nouvel événement envoyée.'
      },
      event_opening: async () => {
        await sendEventOpeningEmail({
          to: user.email!,
          firstName,
          userId: user.id,
          eventTitle: 'Ultra Arena 2026',
          eventDate: 'Samedi 12 septembre 2026',
          eventLocation: 'Base de loisirs de Saint-Quentin-en-Yvelines',
          eventUrl: `${EVENTS_URL}/ultra-arena-2026`,
          heroImageUrl: `${SITE_URL}${CAMPAIGN_HERO_IMAGE_PATH}`,
          offerTitle: '-25% sur les 35 premiers inscrits',
          offerDescription: "Aucun code requis : la réduction s'applique automatiquement au checkout.",
        })
        return 'Email ouverture inscriptions envoyé.'
      },
      marketing_price_change: async () => {
        assertSent(await sendPriceChangeReminderEmail({
          to: user.email!,
          firstName,
          userId: user.id,
          eventTitle: 'Overbound Marseille',
          eventDate: 'Samedi 4 octobre',
          deadlineLabel: 'demain à 23h59',
          eventUrl: `${EVENTS_URL}/overbound-marseille`,
          currentPriceLabel: '49,00 €',
          nextPriceLabel: '59,00 €',
        }))
        return 'Rappel changement de prix envoyé.'
      },
      marketing_promo: async () => {
        assertSent(await sendPromoCampaignEmail({
          to: user.email!,
          firstName,
          userId: user.id,
          title: 'Offre spéciale Overbound',
          message: 'Bénéficie de -20% sur ta prochaine inscription avec le code ci-dessous.',
          ctaLabel: 'Voir les événements',
          ctaUrl: EVENTS_URL,
          promoCode: 'OB-WELCOME20',
          promoDetails: "Valable jusqu'au 30 juin sur tous les formats Overbound.",
        }))
        return 'Email promo envoyé.'
      },
      reactivation_inactive: async () => {
        await sendInactiveUserEmail({
          to: user.email!,
          firstName,
          userId: user.id,
          lastEventTitle: 'Overbound Grenoble 2024',
          eventsUrl: EVENTS_URL,
          highlightEventTitle: 'Ultra Arena',
          highlightEventUrl: `${EVENTS_URL}/ultra-arena`,
        })
        return 'Relance inactifs envoyée.'
      },
      reactivation_abandoned_checkout: async () => {
        await sendAbandonedCheckoutEmail({
          to: user.email!,
          firstName,
          eventTitle: 'Horizon',
          ticketName: 'Format Expérience 8 km',
          resumeUrl: `${EVENTS_URL}/horizon/register`,
          incentive: 'Rappelle-toi : ton panier est toujours réservé pendant 48h.',
        })
        return 'Relance checkout envoyée.'
      },
      event_update: async () => {
        await sendEventUpdateEmail({
          to: user.email!,
          participantName: displayName ?? 'Athlète',
          eventTitle: 'Overbound Alpes',
          previousDate: 'Samedi 18 octobre 2026, 09:00',
          newDate: 'Dimanche 19 octobre 2026, 09:00',
          previousLocation: 'Grenoble',
          newLocation: 'Autrans — Vercors',
          statusMessage: 'Le lieu a été ajusté pour offrir un parcours encore plus spectaculaire.',
          manageUrl: `${ACCOUNT_URL}/tickets`,
        })
        return 'Notification mise à jour événement envoyée.'
      },
      admin_digest: async () => {
        const now = new Date()
        await sendAdminDigestEmail({
          to: user.email!,
          periodLabel: `${new Date(now.getTime() - 60 * 60 * 1000).toLocaleString('fr-FR')} → ${now.toLocaleString('fr-FR')}`,
          totalActions: 3,
          totalErrors: 1,
          logsUrl: ADMIN_LOGS_URL,
          items: [
            {
              timestamp: new Date(now.getTime() - 15 * 60 * 1000).toISOString(),
              summary: 'Création événement admin',
              statusCode: 200,
              userEmail: user.email,
              actionType: 'Création événement admin',
              path: '/api/admin/events',
              durationMs: 285,
            },
            {
              timestamp: new Date(now.getTime() - 10 * 60 * 1000).toISOString(),
              summary: 'Erreur import documents',
              statusCode: 500,
              userEmail: user.email,
              actionType: 'Upload document admin',
              path: '/api/admin/documents',
              durationMs: 412,
            },
            {
              timestamp: new Date(now.getTime() - 5 * 60 * 1000).toISOString(),
              summary: 'Mise à jour ticket',
              statusCode: 200,
              userEmail: user.email,
              actionType: 'Mise à jour ticket',
              path: '/api/admin/tickets',
              durationMs: 180,
            },
          ],
        })
        return 'Digest admin envoyé.'
      },
      volunteer_recruitment: async () => {
        const baseDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
        await sendVolunteerRecruitmentEmail({
          to: user.email!,
          firstName,
          headlineEvent: {
            id: 'evt_headline',
            title: 'Overbound Lyon',
            date: baseDate.toISOString(),
            location: 'Lyon — Parc de Gerland',
            checkinWindow: '07:00 → 09:30',
          },
          otherEvents: [
            {
              id: 'evt_1',
              title: 'Night Run Paris',
              date: new Date(baseDate.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(),
              location: 'Paris — Bois de Boulogne',
              checkinWindow: '18:00 → 21:00',
            },
            {
              id: 'evt_2',
              title: 'Tribal Kids',
              date: new Date(baseDate.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString(),
              location: 'Annecy — Base nautique',
              checkinWindow: '08:30 → 12:00',
            },
          ],
          callToActionUrl: `${SITE_URL}/volunteers`,
        })
        return 'Digest bénévoles envoyé.'
      },
      volunteer_assignment: async () => {
        await sendVolunteerAssignmentEmail({
          to: user.email!,
          firstName,
          eventTitle: 'Overbound Lyon',
          eventDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
          eventLocation: 'Parc de Gerland',
          shiftStart: '07:00',
          shiftEnd: '11:30',
          arrivalInstructions: 'Rendez-vous à la tente bénévoles pour récupérer ton badge et ton t-shirt.',
          contactEmail: 'contact@overbound-race.com',
          contactPhone: '+33 6 52 26 60 54',
          checkinUrl: `${SITE_URL}/admin/checkin?event=demo`,
        })
        return 'Brief bénévole envoyé.'
      },
      ambassador_reward_earned: async () => {
        await sendAmbassadorRewardEarnedEmail({
          to: user.email!,
          firstName,
          ambassadorCode: 'OB-AMBASSADOR',
          rewards: [
            { reward_level: 1, reward_name: 'Badge ambassadeur + accès classement' },
          ],
        })
        return 'Mock palier ambassadeur envoyé.'
      },
      ambassador_reward_status: async () => {
        await sendAmbassadorRewardStatusEmail({
          to: user.email!,
          firstName,
          ambassadorCode: 'OB-AMBASSADOR',
          reward: { reward_level: 4, reward_name: 'Dossard Open offert' },
          statusLabel: 'Réclamée',
        })
        return 'Mock statut récompense envoyé.'
      },
    }

    const handler = handlers[type]

    if (!handler) {
      return NextResponse.json({ error: `Type d’email inconnu : ${type}` }, { status: 400 })
    }

    const message = await handler()

    return NextResponse.json({ success: true, message })
  } catch (error) {
    console.error('[admin email trigger] unexpected error', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}

export const POST = withRequestLogging(handlePost, {
  actionType: 'Envoi email test admin',
})
