import { wrapHtmlWithLayout } from '@/lib/email/wrapWithLayout'
import { getEmailAssetsBaseUrl } from '@/lib/email/config'
import { sendTransactionalEmail } from '@/lib/email/transport/transactional'
import type { CreatorReward, CreatorSubmission } from './types'

const EMAIL_FROM = process.env.SEND_FROM_EMAIL || 'no-reply@overbound-race.com'
const TEAM_EMAIL = 'contact@overbound-race.com'

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const parisDate = (iso: string | null) => new Date(iso ?? Date.now()).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })

const line = (label: string, value: string) => `<p style="margin: 0 0 12px;">${label} : <strong>${escapeHtml(value)}</strong></p>`

const link = (href: string, label: string) =>
  `<p style="margin: 16px 0 0;"><a href="${href}" style="color: #2563eb; text-decoration: none;">${label}</a></p>`

export interface CreatorAmbassadorIdentity {
  ambassadorId: string
  name: string
  email: string
}

async function sendToTeam(subject: string, preview: string, htmlContent: string) {
  const { error } = await sendTransactionalEmail({
    from: EMAIL_FROM,
    to: TEAM_EMAIL,
    subject,
    html: wrapHtmlWithLayout({ preview, htmlContent }),
  })
  if (error) throw new Error(`SES: ${error.message}`)
}

/** Tells the team a content link or a club relay waits for a decision. Every field comes from the ambassador, so it is escaped. */
export async function sendCreatorSubmissionTeamEmail(params: { ambassador: CreatorAmbassadorIdentity; submission: CreatorSubmission }) {
  const { ambassador, submission } = params
  const siteUrl = getEmailAssetsBaseUrl()
  const isContent = submission.kind === 'content'
  await sendToTeam(
    isContent ? 'Créateur : nouveau contenu à valider' : 'Créateur : nouveau relais à valider',
    'Une soumission Créateur attend ta décision',
    `
      <h2 style="margin: 0 0 12px; font-size: 20px;">${isContent ? 'Nouveau contenu à valider' : 'Nouveau relais à valider'}</h2>
      ${line('Ambassadeur', ambassador.name)}
      ${line('Email', ambassador.email)}
      ${isContent && submission.url ? line('Lien', submission.url) : ''}
      ${!isContent && submission.contact_name ? line('Contact', submission.contact_name) : ''}
      ${submission.note ? line('Note', submission.note) : ''}
      ${line('Envoyé le', parisDate(submission.created_at))}
      ${link(`${siteUrl}/dashboard/ambassadors/creator`, 'Traiter la soumission')}
    `,
  )
}

/**
 * Tells the team an ambassador claimed a creator reward. A discount reward is already handed over
 * (its code is generated at once), so the email only informs; anything else waits for the team.
 */
export async function sendCreatorClaimTeamEmail(params: {
  ambassador: CreatorAmbassadorIdentity
  reward: Pick<CreatorReward, 'reward_level' | 'reward_name' | 'claimed_at'>
  promoCode: string | null
}) {
  const { ambassador, reward, promoCode } = params
  const siteUrl = getEmailAssetsBaseUrl()
  const toHandOver = promoCode === null
  await sendToTeam(
    toHandOver ? 'Créateur : récompense à remettre' : 'Créateur : code de réduction généré',
    toHandOver ? 'Un ambassadeur réclame une récompense Créateur' : 'Un ambassadeur a obtenu son code Créateur',
    `
      <h2 style="margin: 0 0 12px; font-size: 20px;">${toHandOver ? 'Une récompense Créateur est à remettre' : 'Code Créateur généré, rien à faire'}</h2>
      ${line('Ambassadeur', ambassador.name)}
      ${line('Email', ambassador.email)}
      ${line('Récompense', `Palier ${reward.reward_level} : ${reward.reward_name}`)}
      ${promoCode ? line('Code', promoCode) : ''}
      ${line('Réclamée le', parisDate(reward.claimed_at))}
      ${link(`${siteUrl}/dashboard/ambassadors/creator`, toHandOver ? 'Marquer la récompense comme remise' : 'Ouvrir la voie Créateur')}
      ${link(`${siteUrl}/dashboard/ambassadors/${encodeURIComponent(ambassador.ambassadorId)}`, 'Ouvrir la fiche de l’ambassadeur')}
    `,
  )
}

/**
 * Tells the ambassador how the team judged a submission: points and any reward it unlocked, or
 * the reason of a refusal. The reason is written by the team and shown as is, escaped.
 */
export async function sendCreatorDecisionEmail(params: {
  to: string
  firstName: string | null
  submission: Pick<CreatorSubmission, 'kind' | 'url' | 'contact_name' | 'status' | 'points_awarded' | 'decision_reason'>
  unlockedRewards: string[]
  /** The team changed a decision already sent: the mail says so and gives the new total. */
  revised?: boolean
}) {
  const { to, firstName, submission, unlockedRewards, revised = false } = params
  const siteUrl = getEmailAssetsBaseUrl()
  const approved = submission.status === 'approved'
  const subject = submission.kind === 'content' ? 'ton contenu' : 'ton relais'
  const target = submission.kind === 'content' ? submission.url : submission.contact_name
  const points = `${submission.points_awarded} point${submission.points_awarded > 1 ? 's' : ''} créateur`
  const rewardsList = unlockedRewards.map((name) => `<li>${escapeHtml(name)}</li>`).join('')

  const htmlContent = `
      <h2 style="margin: 0 0 12px; font-size: 20px;">${revised ? `On a revu ${subject}` : approved ? `On a validé ${subject}` : `On n’a pas retenu ${subject}`}</h2>
      <p style="margin: 0 0 12px;">Salut ${escapeHtml(firstName?.trim() || 'ambassadeur')},</p>
      ${target ? `<p style="margin: 0 0 12px;">${submission.kind === 'content' ? 'Lien' : 'Contact'} : <strong>${escapeHtml(target)}</strong></p>` : ''}
      ${approved && !revised ? `<p style="margin: 0 0 12px;">Tu gagnes <strong>${points}</strong>. Merci de faire grandir Overbound !</p>` : ''}
      ${approved && revised ? `<p style="margin: 0 0 12px;">Elle te rapporte désormais <strong>${points}</strong> au total.</p>` : ''}
      ${!approved && revised ? '<p style="margin: 0 0 12px;">Finalement, elle n’est pas retenue et ne rapporte pas de point.</p>' : ''}
      ${submission.decision_reason ? `<p style="margin: 0 0 12px;">${approved ? 'Notre retour' : 'Pourquoi'} : ${escapeHtml(submission.decision_reason)}</p>` : ''}
      ${rewardsList ? `<p style="margin: 0 0 8px;">Tu viens de débloquer :</p><ul style="margin: 0 0 12px; padding-left: 18px;">${rewardsList}</ul><p style="margin: 0 0 12px;">Réclame-${unlockedRewards.length > 1 ? 'les' : 'la'} depuis ton espace, onglet Créateur.</p>` : ''}
      ${approved ? '' : '<p style="margin: 0 0 12px;">Tu peux envoyer un autre contenu ou relais quand tu veux.</p>'}
      ${link(`${siteUrl}/ambassadors/dashboard`, 'Ouvrir mon espace ambassadeur')}
    `
  const { error } = await sendTransactionalEmail({
    from: EMAIL_FROM,
    to,
    subject: revised ? 'Créateur : décision revue' : approved ? `Créateur : +${points}` : 'Créateur : soumission non retenue',
    html: wrapHtmlWithLayout({ preview: approved ? `Tu gagnes ${points}` : 'Ta soumission n’a pas été retenue', htmlContent }),
  })
  if (error) throw new Error(`SES: ${error.message}`)
}
