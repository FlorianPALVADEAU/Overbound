import type { Metadata } from 'next';
import Link from 'next/link'
import { containerClass } from '@/components/ds'
import { LegalHeader } from '@/components/legal/LegalHeader'

export const metadata: Metadata = {
  title: { absolute: "Politique de confidentialité RGPD - Protection des données | Overbound Race" },
  description: "Politique de confidentialité et protection des données personnelles Overbound Race. Conforme RGPD. Droits d'accès, rectification, suppression et portabilité.",
  alternates: {
    canonical: 'https://overbound-race.com/privacy-policies'
  },
  robots: {
    index: true,
    follow: true,
  }
};

const lastUpdated = '22/12/2026'

const toc = [
  { id: 'intro', label: '1. Objet de la politique' },
  { id: 'responsable', label: '2. Responsable de traitement & contact' },
  { id: 'donnees-collectees', label: '3. Données collectées' },
  { id: 'finalites', label: '4. Finalités & bases légales' },
  { id: 'destinataires', label: '5. Destinataires & sous-traitants' },
  { id: 'duree', label: '6. Durées de conservation' },
  { id: 'droits', label: '7. Droits des personnes & modalités d’exercice' },
  { id: 'securite', label: '8. Sécurité & confidentialité' },
  { id: 'transferts', label: '9. Transferts hors Union européenne' },
  { id: 'mineurs', label: '10. Situation des mineurs' },
  { id: 'cookies', label: '11. Cookies & technologies similaires' },
  { id: 'decisions', label: '12. Décisions automatisées & profilage' },
  { id: 'partenariats', label: '13. Partenariats & co-responsabilité' },
  { id: 'mise-a-jour', label: '14. Mise à jour de la politique' },
  { id: 'recours', label: '15. Recours & droit de saisir la CNIL' },
]

const paragraphs = {
  intro: [
    "La présente Politique de confidentialité vise à informer les utilisateurs de la plateforme Overbound (ci-après « la Plateforme » ou « Overbound ») des traitements de données à caractère personnel mis en œuvre, conformément au Règlement (UE) 2016/679 (RGPD) et à la loi Informatique et Libertés du 6 janvier 1978 modifiée.",
    "Elle complète les Conditions Générales d’Utilisation disponibles à l’adresse https://overbound-race.com/cgu et s’applique à toutes les interactions avec Overbound, qu’elles soient numériques ou lors des événements physiques organisés ou opérés par Overbound.",
  ],
  responsable: [
    'Responsable de traitement : Palvadeau Organisation, société par actions simplifiée unipersonnelle au capital de 5 000 €, immatriculée au RCS de Versailles sous le numéro 992 578 229, exploitant la marque Overbound, dont le siège social est situé 105 rue de la Brèche du Houx, 78760 Jouars-Pontchartrain, France.',
    'Délégué à la protection des données : Overbound n’a pas désigné de DPO, cette désignation n’étant pas obligatoire au regard de ses traitements (article 37 du RGPD). Toute question est traitée à l’adresse ci-dessous.',
    'Contact principal : contact@overbound-race.com',
    'Téléphone : +33 (0)6 52 26 60 54',
  ],
  donneesCollectees: [
    'Données d’identification : nom, prénom, date de naissance, nationalité, sexe, photo, identifiant interne.',
    'Coordonnées : adresse postale, adresse email, numéro de téléphone.',
    'Données de compte : identifiant, mots de passe hashés, préférences linguistiques.',
    'Données d’inscription événementielle : format choisi, numéro de dossard, historique des participations.',
    'Données de sécurité : nom et téléphone d’un contact d’urgence (personne tierce, que le participant s’engage à prévenir) et, uniquement avec le consentement exprès du participant, informations de santé utiles aux secours (allergie, traitement…).',
    'Preuve d’acceptation : signature manuscrite dessinée à l’écran, date et heure, adresse IP, navigateur, version et empreinte numérique (SHA-256) du texte de la décharge signée.',
    'Transfert de dossard : identité du cédant et du bénéficiaire, date du transfert, paiement des frais de transfert.',
    'Données financières : informations de paiement traitées par Stripe (quatre derniers chiffres de la carte, token de paiement), factures et historiques de transaction. Si tu paies avec Klarna, ton nom, ton adresse email, ton adresse de facturation et le montant de la commande sont transmis à Klarna, qui les traite selon sa propre politique de confidentialité.',
    'Données techniques : logs de connexion, adresse IP, device, navigateur, zones horodatées, cookies.',
    'Données de performance : chronométrage, classements, statistiques de course, notes et feedbacks.',
    'Données communautaires : messages envoyés via la Plateforme, participations aux forums, réponses aux enquêtes de satisfaction.',
  ],
  finalites: [
    'Gestion des comptes utilisateurs et authentification. Base légale : exécution du contrat (art. 6(1)(b) RGPD).',
    'Inscription aux événements, gestion des dossards et suivi opérationnel. Base légale : exécution du contrat.',
    'Transfert de dossard entre deux personnes et information des deux parties. Base légale : exécution du contrat.',
    'Informations de santé transmises aux secours en cas d’intervention. Base légale : consentement explicite du participant (art. 9(2)(a) RGPD), retirable à tout moment ; sans ce consentement, aucune information de santé n’est conservée.',
    'Contact d’urgence. Base légale : intérêt légitime (sécurité des participants).',
    'Conservation de la décharge signée et des preuves de transfert, pour se défendre en cas de réclamation. Base légale : intérêt légitime (constatation, exercice ou défense de droits en justice).',
    'Gestion de la billetterie, paiement, facturation. Base légale : exécution du contrat et obligation légale (obligation comptable).',
    'Communication d’informations relatives aux événements, newsletters partenaires, offres commerciales. Base légale : consentement explicite ou intérêt légitime (relation clients).',
    'Analyse statistique et amélioration des services (fréquentation, performances, satisfaction). Base légale : intérêt légitime.',
    'Lutte contre la fraude, respect des obligations légales, gestion des litiges. Base légale : obligation légale / intérêt légitime.',
    'Production de contenus média et communication (photos/vidéos). Base légale : intérêt légitime, avec possibilité d’opposition.',
  ],
  destinataires: [
    'Personnel habilité d’Overbound (équipes opérationnelles, support, marketing, finance) soumis à une clause de confidentialité.',
    'Organisateurs partenaires et prestataires logistiques (sécurité, chronométrage, bénévoles) pour les besoins de l’événement.',
    'Sous-traitants techniques : Vercel (hébergement), Supabase (base de données), Stripe et Klarna Bank AB, Suède (paiement), Amazon Web Services, région Stockholm (envoi des emails), Sanity (CMS), Google Analytics et Google Tag Manager (mesure d’audience, avec consentement), Meta et OpenAI (mesure publicitaire, avec consentement), Sentry (suivi des erreurs).',
    'Autorités administratives ou judiciaires lorsqu’une obligation légale l’impose (réquisitions, enquêtes, lutte contre la fraude).',
    "Sponsors et partenaires commerciaux dans le cadre d'opérations marketing, uniquement si l’utilisateur a donné son consentement explicite.",
  ],
  duree: [
    'Compte utilisateur : durée d’activité du compte + 3 ans à compter de la dernière interaction pour relances marketing (intérêt légitime).',
    'Données relatives aux événements (inscriptions, factures) : 10 ans conformément aux obligations comptables et contractuelles.',
    'Décharges signées et preuves de transfert (identité, signature, date, adresse IP) : 10 ans après l’événement, durée de prescription d’une action en réparation d’un dommage corporel (article 2226 du Code civil). Pour un participant mineur, la prescription ne court qu’à sa majorité (article 2235 du Code civil) : sa décharge et son autorisation parentale sont conservées jusqu’à ses 28 ans.',
    'Informations de santé et contact d’urgence : supprimés automatiquement 30 jours après l’événement, ou dès le transfert du dossard pour l’ancien titulaire.',
    'Documents PPS : durée de l’événement + 1 an, puis suppression. Autorisations parentales : jusqu’aux 28 ans du participant, comme sa décharge (voir ci-dessus).',
    'Logs techniques : 12 mois maximum.',
    'Cookies : durée maximale de 13 mois. Choix de consentement renouvelé tous les 12 mois ; justificatif de consentement (choix, date, adresse IP tronquée) conservé 13 mois.',
    'Images et contenus médiatiques : 5 ans, ou suppression anticipée sur demande justifiée.',
  ],
  droits: [
    'Droit d’accès : obtenir confirmation que des données sont traitées, accéder à leur contenu et en recevoir une copie.',
    'Droit de rectification : corriger, compléter ou mettre à jour des données inexactes ou incomplètes.',
    'Droit d’effacement (« droit à l’oubli ») : supprimer des données lorsque leur conservation n’est plus justifiée, dans la limite des obligations légales. Pour un compte connecté, la demande se fait directement depuis Mon compte > Profil > « Supprimer mon compte et mes données ». Les données liées à un paiement (factures) sont conservées 10 ans par obligation comptable, puis supprimées.',
    'Droit d’opposition : s’opposer à tout moment aux traitements fondés sur l’intérêt légitime (marketing, profilage léger).',
    'Droit à la limitation : geler temporairement une partie des traitements en cas de contestation.',
    'Droit à la portabilité : recevoir les données fournies dans un format structuré, couramment utilisé et lisible par machine.',
    'Droit de retirer son consentement : retirer à tout moment son consentement aux traitements reposant sur celui-ci (newsletters, cookies marketing).',
    'Modalités : envoyer un email à contact@overbound-race.com ou un courrier à Palvadeau Organisation (Overbound), 105 rue de la Brèche du Houx, 78760 Jouars-Pontchartrain. Réponse sous un mois (article 12 du RGPD).',
  ],
  securite: [
    'Base de données hébergée dans l’Union européenne (Supabase), chiffrement des données en transit (TLS) et au repos.',
    'Accès aux données des participants réservé aux comptes disposant du rôle administrateur ; règles d’accès appliquées au niveau de la base de données (Row Level Security).',
    'Journalisation des actions sensibles réalisées depuis l’interface d’administration (modification d’inscriptions, transferts).',
    'Signalement des vulnérabilités à contact@overbound-race.com.',
    'En cas de violation de données, notification à la CNIL dans les 72 heures et information des personnes concernées lorsque le risque est élevé (articles 33 et 34 du RGPD).',
  ],
  transferts: [
    "Certains sous-traitants (Stripe Payments Europe Limited, Vercel Inc., Amazon Web Services, Google) sont situés hors de l’UE (États-Unis). Les transferts sont encadrés par des clauses contractuelles types (CCT) approuvées par la Commission européenne et, le cas échéant, des mesures complémentaires (chiffrement, pseudonymisation).",
    'Overbound vérifie régulièrement les certifications et engagements de ses prestataires (Privacy Shield remplacé par le Data Privacy Framework).',
  ],
  mineurs: [
    'L’accès à la Plateforme est possible dès 16 ans. Pour les mineurs de moins de 18 ans souhaitant s’inscrire à un événement payant, une autorisation parentale est exigée.',
    'Les données relatives aux mineurs sont traitées avec une vigilance renforcée : accès restreint, suppression sur demande du représentant légal, sauf les données qu’Overbound doit conserver pour une obligation légale (factures) ou pour la constatation, l’exercice ou la défense de droits en justice (décharge signée, autorisation parentale), pendant les durées indiquées à l’article 6.',
    'Participant de 16 ou 17 ans à un événement ouvert aux mineurs : Overbound collecte le nom et le numéro de téléphone du représentant légal et de l’adulte référent, pour l’inscription, le contrôle des papiers au retrait du dossard et pour les prévenir en cas d’incident (exécution du contrat et sécurité des participants). Ces coordonnées sont supprimées automatiquement 30 jours après l’événement.',
    'L’autorisation parentale papier remise au retrait du dossard est conservée, avec la décharge, jusqu’aux 28 ans du participant (article 6), puis détruite. L’attestation de santé du mineur est contrôlée sur place et n’est pas enregistrée ; seuls la date du contrôle et l’identité du bénévole qui l’a effectué sont conservées.',
  ],
  cookies: [
    'Overbound utilise des cookies nécessaires au fonctionnement du site (authentification, maintien de session), ainsi que, uniquement avec le consentement de l’utilisateur et finalité par finalité, des traceurs de mesure d’audience (Google Analytics, Google Tag Manager) et de publicité (Meta Pixel, API de conversions Meta et pixel OpenAI).',
    'Le consentement est géré via notre bandeau de cookies : l’utilisateur peut modifier ses préférences à tout moment via la page Politique Cookies.',
    'Pour plus de détails, consulter la Politique Cookies : https://overbound-race.com/cookies.',
  ],
  decisions: [
    'Overbound ne recourt pas à des décisions entièrement automatisées produisant des effets juridiques pour les utilisateurs.',
    'Des traitements de profilage peuvent être utilisés pour recommander des événements ou proposer des offres personnalisées. Ils reposent sur l’historique de participation, le niveau déclaré et les préférences sportives. À tout moment, l’utilisateur peut s’y opposer via son espace personnel ou en écrivant à contact@overbound-race.com.',
  ],
  partenariats: [
    "Certaines courses peuvent être co-organisées avec des partenaires locaux (clubs sportifs, salles). Dans ce cadre, un accord de co-responsabilité est mis en place pour définir précisément les responsabilités respectives vis-à-vis des traitements de données. Les informations clés sont communiquées dans le règlement de chaque événement.",
  ],
  miseAJour: [
    "Overbound peut modifier la présente Politique pour tenir compte des évolutions réglementaires ou fonctionnelles. Toute modification substantielle est notifiée par email ou via une bannière d’information au moins 15 jours avant son entrée en vigueur.",
    "La Politique mise à jour est consultable en permanence sur https://overbound-race.com/privacy-policies. La date de dernière mise à jour figure en en-tête de page.",
  ],
  recours: [
    "En cas de difficulté non résolue, l’utilisateur dispose du droit d’introduire une réclamation auprès de la Commission Nationale de l’Informatique et des Libertés (CNIL), 3 Place de Fontenoy, TSA 80715, 75334 Paris Cedex 07, www.cnil.fr.",
    "Les utilisateurs résidant dans un autre pays de l’Union européenne peuvent saisir l’autorité de contrôle compétente de leur lieu de résidence.",
  ],
}

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <LegalHeader
        eyebrow="Politique de confidentialité"
        title="Protection des données personnelles Overbound"
        lead="Découvrez comment Overbound collecte, utilise et protège vos données lors de votre utilisation de la plateforme et de votre participation à nos événements sportifs. Nous détaillons nos engagements, vos droits et nos points de contact dédiés."
        updated={<>Dernière mise à jour : {lastUpdated}</>}
      />

      <section className="border-t border-border bg-background py-16">
        <div className={containerClass()}>
          <div className="rounded-3xl border border-border bg-muted/40 p-6 text-sm text-muted-foreground shadow-lg shadow-primary/10">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Sommaire</h2>
            <p className="mt-2 text-xs text-muted-foreground">
              Naviguez facilement dans la politique grâce à ces ancres. Vous pouvez revenir en haut via « Retour haut de page » à la fin de chaque section.
            </p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {toc.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className="rounded-xl bg-card/80 px-4 py-3 text-sm font-medium text-muted-foreground transition hover:bg-card hover:text-foreground hover:shadow"
                >
                  {item.label}
                </a>
              ))}
            </div>
            <div className="mt-4 rounded-2xl bg-card/80 p-4 text-xs text-muted-foreground">
              Pour toute question, écrivez à{' '}
              <Link href="mailto:contact@overbound-race.com" className="text-primary underline">
                contact@overbound-race.com
              </Link>
              .
            </div>
          </div>

          <article className="mt-12 space-y-12">
            <Section id="intro" title={toc[0].label} paragraphs={paragraphs.intro} />
            <Section id="responsable" title={toc[1].label} bulletList={paragraphs.responsable} />
            <Section id="donnees-collectees" title={toc[2].label} bulletList={paragraphs.donneesCollectees} />
            <Section id="finalites" title={toc[3].label} bulletList={paragraphs.finalites} />
            <Section id="destinataires" title={toc[4].label} bulletList={paragraphs.destinataires} />
            <Section id="duree" title={toc[5].label} bulletList={paragraphs.duree} />
            <Section id="droits" title={toc[6].label} bulletList={paragraphs.droits} />
            <Section id="securite" title={toc[7].label} bulletList={paragraphs.securite} />
            <Section id="transferts" title={toc[8].label} bulletList={paragraphs.transferts} />
            <Section id="mineurs" title={toc[9].label} bulletList={paragraphs.mineurs} />
            <Section id="cookies" title={toc[10].label} bulletList={paragraphs.cookies} />
            <Section id="decisions" title={toc[11].label} bulletList={paragraphs.decisions} />
            <Section id="partenariats" title={toc[12].label} bulletList={paragraphs.partenariats} />
            <Section id="mise-a-jour" title={toc[13].label} paragraphs={paragraphs.miseAJour} />
            <Section id="recours" title={toc[14].label} paragraphs={paragraphs.recours} />
          </article>
        </div>
      </section>
    </main>
  )
}

interface SectionProps {
  id: string
  title: string
  paragraphs?: string[]
  bulletList?: string[]
}

function Section({ id, title, paragraphs: list, bulletList }: SectionProps) {
  return (
    <section id={id} className="scroll-mt-32 space-y-4 rounded-3xl border border-border bg-card/80 p-8 shadow-lg shadow-primary/10">
      <h3 className="text-xl font-semibold">{title}</h3>
      {list
        ? list.map((content, index) => (
            <p key={index} className="leading-relaxed text-muted-foreground">
              {content}
            </p>
          ))
        : null}
      {bulletList ? (
        <ul className="space-y-3 text-muted-foreground">
          {bulletList.map((item, index) => (
            <li key={index} className="flex gap-2">
              <span className="mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" aria-hidden />
              <span className="leading-relaxed">{item}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex justify-end">
        <a href="#intro" className="text-xs font-medium text-primary underline">
          Retour haut de page
        </a>
      </div>
    </section>
  )
}
