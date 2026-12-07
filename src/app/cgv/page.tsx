import type { Metadata } from 'next';
import Link from 'next/link'
import { COMPANY_INFO } from '@/constants/companyInfo'
import { CGV_VERSION } from '@/constants/legalVersions'
import {
  HEALTH_PROOF_MINOR_SENTENCE,
  HEALTH_PROOF_SENTENCE,
  MINOR_EMERGENCY_PROCEDURE,
  PARTICIPANTS_ARE_THIRD_PARTIES,
} from '@/constants/participantNotice'
import { TICKET_TRANSFER_FEE_CENTS, formatTransferFee } from '@/lib/tickets/transferPolicy'
import { FLEXIBLE_REFUND_DEADLINE_DAYS, FLEXIBLE_TICKET_FEE_CENTS } from '@/lib/tickets/flexibleTicket'
import { TICKET_CHANGE_FEE_CENTS } from '@/lib/tickets/ticketChangeFee'
import { Container, Section } from '@/components/ds'
import { LegalHeader } from '@/components/legal/LegalHeader'

const formatFlexibleFee = () =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(FLEXIBLE_TICKET_FEE_CENTS / 100)

const formatTicketChangeFee = () =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(TICKET_CHANGE_FEE_CENTS / 100)

export const metadata: Metadata = {
  title: { absolute: "Conditions Générales de Vente (CGV) - Billetterie | Overbound Race" },
  description: "Conditions de vente Overbound Race : tarifs, paiement, annulation, transfert de dossard, droit de rétractation. Vente de billets pour courses d'obstacles OCR.",
  alternates: {
    canonical: 'https://overbound-race.com/cgv'
  },
  robots: {
    index: true,
    follow: true,
  }
};

// **IMPORTANT: any substantive edit of this page requires bumping CGV_VERSION (src/constants/legalVersions.ts)
// in the same commit. See CLAUDE.md, section « CGV : versionnage obligatoire ».**
const lastUpdated = CGV_VERSION.split('-').reverse().join('/')

const toc = [
  { id: 'intro', label: '1. Objet et acceptation' },
  { id: 'mentions-legales', label: '2. Identification du vendeur' },
  { id: 'services', label: '3. Services proposés' },
  { id: 'inscription', label: '4. Modalités d\'inscription' },
  { id: 'tarifs', label: '5. Tarifs et frais' },
  { id: 'paiement', label: '6. Modalités de paiement' },
  { id: 'retractation', label: '7. Droit de rétractation' },
  { id: 'transfert', label: '8. Transfert de dossard (cession)' },
  { id: 'annulation-organisateur', label: '9. Annulation, report ou modification par l\'organisateur' },
  { id: 'annulation-participant', label: '10. Annulation par le participant, billet flexible et changement de billet' },
  { id: 'conditions-participation', label: '11. Conditions de participation' },
  { id: 'responsabilite', label: '12. Responsabilité et assurances' },
  { id: 'litiges', label: '13. Litiges et médiation' },
  { id: 'loi', label: '14. Loi applicable' },
]

export default function CGVPage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <LegalHeader
        title="Conditions Générales de Vente"
        lead="Conditions applicables à l'achat de billets et inscriptions aux événements Overbound"
        size="page"
        updated={
          <>
            Dernière mise à jour : <time dateTime={CGV_VERSION}>{lastUpdated}</time>
          </>
        }
      />
      <Section spacing="compact">
      <Container size="page">

        <div className="grid gap-8 lg:grid-cols-[280px_1fr]">
          {/* Table of contents */}
          <aside className="lg:sticky lg:top-24 lg:h-fit">
            <nav className="rounded-lg border bg-card p-6">
              <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider">Sommaire</h2>
              <ul className="space-y-2 text-sm">
                {toc.map((item) => (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      className="text-muted-foreground transition hover:text-primary"
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>

          {/* Content */}
          <div className="prose-overbound">
            {/* 1. Objet */}
            <section id="intro" className="mb-12">
              <h2 className="text-2xl font-bold">1. Objet et acceptation</h2>
              <p>
                Les présentes Conditions Générales de Vente (ci-après « CGV ») régissent la vente de billets et
                d'inscriptions aux événements sportifs proposés sur la plateforme Overbound accessible à l'adresse{' '}
                <Link href="/" className="text-primary underline">
                  https://overbound-race.com
                </Link>
                .
              </p>
              <p>
                En procédant à l'achat d'un billet ou d'une inscription, l'acheteur reconnaît avoir pris connaissance
                des présentes CGV et les accepter sans réserve. La personne qui reçoit un dossard par transfert les
                accepte à son tour au moment où elle le récupère (article 8).
              </p>
              <p>
                Ces CGV prévalent sur toute autre version ou tout autre document contradictoire. Overbound se réserve
                le droit de modifier les CGV à tout moment, les conditions applicables étant celles en vigueur à la
                date de la commande.
              </p>
            </section>

            {/* 2. Identification */}
            <section id="mentions-legales" className="mb-12">
              <h2 className="text-2xl font-bold">2. Identification du vendeur</h2>
              <div className="space-y-2 text-sm">
                <p>
                  <strong>Vendeur :</strong> {COMPANY_INFO.legalName}, exploitant la marque {COMPANY_INFO.tradeName} (ci-après « Overbound »)
                </p>
                <p>
                  <strong>Forme juridique :</strong> {COMPANY_INFO.legalForm} au capital de {COMPANY_INFO.capital}
                </p>
                <p>
                  <strong>Siège social :</strong> {COMPANY_INFO.address.full}
                </p>
                <p>
                  <strong>RCS :</strong> {COMPANY_INFO.rcs.full}
                </p>
                <p>
                  <strong>TVA intracommunautaire :</strong> {COMPANY_INFO.vat}
                </p>
                <p>
                  <strong>Contact :</strong>{' '}
                  <Link href={`mailto:${COMPANY_INFO.contact.email}`} className="text-primary underline">
                    {COMPANY_INFO.contact.email}
                  </Link>{' '}
                  Tél : {COMPANY_INFO.contact.phone}
                </p>
              </div>
            </section>

            {/* 3. Services */}
            <section id="services" className="mb-12">
              <h2 className="text-2xl font-bold">3. Services proposés</h2>
              <p>Overbound propose la vente de billets et inscriptions pour :</p>
              <ul>
                <li>Des courses d'obstacles (OCR) de différents formats et niveaux</li>
                <li>Des événements sportifs hybrides (trail, course urbaine, course nature)</li>
                <li>Des sessions d'entraînement et workshops</li>
                <li>Des événements spéciaux (Kids OCR, etc.)</li>
              </ul>
              <p>
                Chaque événement est décrit dans une fiche détaillée précisant : le format, la distance, le niveau de
                difficulté, les obstacles, la date, le lieu, les horaires et les tarifs.
              </p>
              <h3 id="option-open" className="text-xl font-semibold">Option « format OPEN » (second dossard)</h3>
              <p>
                <strong>Principe :</strong> lorsque la fiche d'un billet RANKED la propose, l'acheteur peut ajouter, pour
                chaque participant, l'option « format OPEN » au prix fixe affiché lors de la commande. Elle donne droit à
                un second dossard, avec son propre QR code, sa propre médaille et son propre départ (SAS) sur le billet
                OPEN de l'événement, en plus du dossard RANKED. Le prix de l'option n'est pas remisable : les codes
                promotionnels et la remise groupe ne s'y appliquent pas.
              </p>
              <p>
                <strong>Départ :</strong> le SAS OPEN est choisi lors de la commande, parmi les SAS disponibles qui
                partent au moins 20 minutes après l'heure limite de fin du RANKED, indiquée au moment du choix. Les SAS
                complets ou trop proches du RANKED ne sont pas sélectionnables. Le départ du dossard OPEN n'est pas lié à
                l'éventuel départ commun d'un groupe.
              </p>
              <p>
                <strong>Un seul ensemble :</strong> le dossard OPEN de l'option suit le dossard RANKED auquel il est
                rattaché. Il ne peut être ni transféré, ni annulé, ni remboursé séparément : le transfert (article 8)
                et l'annulation (article 10) du dossard RANKED comprennent le dossard OPEN. Le prix de l'option est
                alors remboursé avec le billet dans les cas où celui-ci l'est. En cas d'annulation de l'événement par
                Overbound, l'article 9 s'applique à chacun des deux dossards.
              </p>
            </section>

            {/* 4. Inscription */}
            <section id="inscription" className="mb-12">
              <h2 className="text-2xl font-bold">4. Modalités d'inscription</h2>
              <p>
                <strong>Conditions d'âge :</strong> la participation est réservée aux personnes majeures (18 ans
                révolus à la date de l'événement), sauf si la page de l'événement indique qu'il est ouvert aux
                participants de 16 et 17 ans. Dans ce cas, un participant de 16 ou 17 ans ne peut s'inscrire qu'au
                format OPEN, jamais au format RANKED, et doit remplir les conditions de l'article 11. Aucune
                inscription n'est acceptée avant 16 ans. Overbound refuse ou annule l'inscription d'un participant
                qui ne remplit pas ces conditions.
              </p>
              <p>
                <strong>Billet d'un participant mineur :</strong> l'acheteur d'un billet pour un participant de 16 ou
                17 ans certifie être son représentant légal ou agir avec l'accord de celui-ci. Il renseigne à
                l'inscription les coordonnées du représentant légal et de l'adulte référent (article 11).
              </p>
              <p>
                <strong>Création de compte :</strong> L'inscription nécessite la création d'un compte personnel avec
                des informations exactes et à jour. L'acheteur s'engage à fournir des informations véridiques.
              </p>
              <p>
                <strong>Commande pour plusieurs participants :</strong> l'acheteur qui inscrit d'autres personnes
                déclare agir avec leur accord. Il s'engage à leur transmettre, avant l'événement, les présentes CGV, le
                règlement de l'événement et la décharge de responsabilité, et à s'assurer qu'elles en acceptent les
                termes. Chaque participant reste tenu de respecter ces documents.
              </p>
            </section>

            {/* 5. Tarifs */}
            <section id="tarifs" className="mb-12">
              <h2 className="text-2xl font-bold">5. Tarifs et frais</h2>
              <p>
                <strong>Prix affichés :</strong> Tous les prix sont affichés en euros (€) toutes taxes comprises (TTC).
              </p>
              <p>
                <strong>Frais de dossier :</strong> Les prix comprennent les frais de dossier Overbound, sauf mention
                contraire.
              </p>
              <p>
                <strong>Frais de paiement :</strong> Des frais supplémentaires peuvent s'appliquer selon le mode de
                paiement choisi (carte bancaire, virement SEPA).
              </p>
              <p>
                <strong>Tarification progressive :</strong> Les prix peuvent évoluer selon des paliers tarifaires
                (early bird, tarif normal, tarif tardif) ou selon la disponibilité des places.
              </p>
              <p>
                <strong>Prix ferme :</strong> Le prix applicable est celui en vigueur au moment de la validation de la
                commande.
              </p>
            </section>

            {/* 6. Paiement */}
            <section id="paiement" className="mb-12">
              <h2 className="text-2xl font-bold">6. Modalités de paiement</h2>
              <p>
                <strong>Moyens de paiement acceptés :</strong>
              </p>
              <ul>
                <li>Carte bancaire (Visa, Mastercard, American Express), y compris via Apple Pay et Google Pay</li>
                <li>Klarna, selon les modalités (paiement immédiat ou en plusieurs fois) proposées par Klarna au moment du paiement</li>
                <li>Virement SEPA (selon disponibilité)</li>
              </ul>
              <p>
                <strong>Sécurisation :</strong> Les paiements sont sécurisés par notre prestataire Stripe Payments
                Europe Ltd. Les transactions bénéficient du chiffrement SSL/TLS. Overbound ne conserve aucune donnée
                bancaire complète.
              </p>
              <p>
                <strong>Paiement avec Klarna :</strong> Le paiement avec Klarna est soumis aux conditions générales et à
                la politique de confidentialité de Klarna, avec lesquelles l'acheteur contracte directement. Overbound
                est réglé de la totalité du prix dès la commande, quelle que soit l'échéance choisie auprès de Klarna :
                toute échéance, tout retard ou tout défaut de paiement relève de la relation entre l'acheteur et Klarna
                et ne modifie pas l'inscription auprès d'Overbound. Les remboursements dus par Overbound en application
                des présentes CGV sont effectués via Klarna, qui les impute sur les sommes restant dues par l'acheteur.
              </p>
              <p>
                <strong>Validation de la commande :</strong> La commande est validée après confirmation du paiement.
                Une confirmation est envoyée par email avec le récapitulatif de l'achat.
              </p>
              <p>
                <strong>Facturation :</strong> Une facture électronique est délivrée et accessible depuis l'espace
                personnel. Les organisations peuvent demander une facture professionnelle à{' '}
                <Link href={`mailto:${COMPANY_INFO.emails.billing}`} className="text-primary underline">
                  {COMPANY_INFO.emails.billing}
                </Link>
                .
              </p>
              <p>
                <strong>Paiement échelonné :</strong> En cas de paiement en plusieurs fois directement avec Overbound (hors Klarna), le défaut de paiement
                d'une échéance entraîne l'annulation de l'inscription après relance restée sans réponse sous 7 jours.
              </p>
            </section>

            {/* 7. Rétractation */}
            <section id="retractation" className="mb-12">
              <h2 className="text-2xl font-bold">7. Droit de rétractation</h2>
              <p>
                <strong>Exclusion du droit de rétractation :</strong> Conformément à l'article L221-28 12° du Code de
                la consommation, les inscriptions à des activités sportives à date déterminée sont exclues du droit de
                rétractation de 14 jours.
              </p>
              <p>
                En validant votre inscription, vous reconnaissez et acceptez expressément cette exclusion du droit de
                rétractation.
              </p>
            </section>

            {/* 8. Transfert */}
            <section id="transfert" className="mb-12">
              <h2 className="text-2xl font-bold">8. Transfert de dossard (cession de l'inscription)</h2>
              <p>
                <strong>8.1 Principe.</strong> Overbound autorise par avance, au sens de l'article 1216 du Code civil,
                le titulaire d'un dossard (le « cédant ») à céder son inscription à une autre personne (le
                « bénéficiaire »). Le transfert s'effectue uniquement depuis l'espace personnel de la plateforme
                Overbound.
              </p>
              <p>
                <strong>8.2 Frais.</strong> Le transfert est soumis à des frais de {formatTransferFee(TICKET_TRANSFER_FEE_CENTS)} TTC,
                payés par le cédant avant l'activation du lien de transfert, une seule fois par dossard. Ce service est
                exécuté immédiatement après le paiement, à la demande expresse du cédant, qui renonce à son droit de
                rétractation (article L221-28 1° du Code de la consommation). Les frais de transfert ne sont pas
                remboursables, y compris en cas d'annulation de l'événement.
              </p>
              <p>
                <strong>8.3 Conditions.</strong> Le bénéficiaire doit remplir les conditions de participation
                (article 11), disposer d'un compte Overbound, renseigner son identité et un contact d'urgence, signer
                personnellement la décharge de responsabilité et accepter le règlement de l'événement, les CGU et les
                présentes CGV. Le transfert est possible jusqu'à la veille de l'événement. Un dossard ne peut être
                transféré qu'une seule fois.
              </p>
              <p>
                <strong>8.4 Effets.</strong> La cession prend effet au moment où le bénéficiaire signe et récupère le
                dossard ; cette signature électronique constitue l'écrit qui constate la cession. Le bénéficiaire
                devient seul titulaire de l'inscription et seul participant autorisé. Overbound libère expressément le
                cédant, pour l'avenir, de ses obligations de participant (article 1216-1 du Code civil). Le cédant perd
                tout droit sur le dossard : son QR code d'accès est désactivé. Chacune des deux parties reçoit une
                confirmation écrite du transfert.
              </p>
              <p>
                <strong>8.5 Paiement et remboursement.</strong> Le contrat de vente (prix payé, facture) reste au nom
                de l'acheteur d'origine. Si un remboursement est dû, notamment en cas d'annulation de l'événement
                (article 9), il est versé à l'acheteur d'origine sur le moyen de paiement utilisé lors de l'achat. Les
                arrangements financiers entre le cédant et le bénéficiaire relèvent de leur seule responsabilité ;
                Overbound n'y est pas partie.
              </p>
              <p>
                <strong>8.6 Revente interdite.</strong> La revente d'un dossard à un prix supérieur au prix payé, sa
                mise en vente sur une plateforme de revente ou sa cession à titre habituel sont interdites (article
                313-6-2 du Code pénal). Overbound peut refuser ou annuler, sans remboursement, un transfert réalisé en
                violation de cette règle, en cas de fraude, d'identité incomplète ou inexacte, de non-respect des
                conditions de participation ou de risque pour la sécurité.
              </p>
              <p>
                <strong>8.7 Après la veille de l'événement.</strong> Aucun transfert n'est possible, sauf accord écrit
                exceptionnel d'Overbound. Pour toute difficulté, contactez{' '}
                <Link href={`mailto:${COMPANY_INFO.emails.support}`} className="text-primary underline">
                  {COMPANY_INFO.emails.support}
                </Link>
                .
              </p>
            </section>

            {/* 9. Annulation organisateur */}
            <section id="annulation-organisateur" className="mb-12">
              <h2 className="text-2xl font-bold">9. Annulation, report ou modification par l'organisateur</h2>
              <p>
                <strong>9.1 Annulation.</strong> Si Overbound annule l'événement, quelle qu'en soit la cause, y compris
                un cas de force majeure ou une décision administrative, le prix du billet et des options non fournies
                est remboursé à l'acheteur d'origine, sur le moyen de paiement utilisé, dans un délai de 30 jours à
                compter de l'annonce de l'annulation. Les frais de transfert de dossard, qui rémunèrent un service déjà
                exécuté, ne sont pas remboursés.
              </p>
              <p>
                <strong>9.2 Report.</strong> Overbound peut reporter l'événement à une autre date lorsque sa tenue à la
                date prévue est impossible ou dangereuse : cas de force majeure, décision d'une autorité
                administrative, conditions météorologiques, sanitaires ou de sécurité, indisponibilité du site ou d'un
                prestataire essentiel à la sécurité de l'événement. Le report est annoncé par email à l'acheteur
                d'origine et au titulaire du dossard dès que la décision est prise, au plus tard la veille de la date
                initiale, avec le motif, la nouvelle date et les délais ci-dessous. Si aucune nouvelle date n'est fixée
                dans les 90 jours suivant l'annonce, l'événement est considéré comme annulé et l'article 9.1
                s'applique. En cas de report, l'inscription reste valable pour la nouvelle date sans démarche. Le titulaire du dossard qui ne peut pas participer à la nouvelle date
                peut, au choix : (a) transférer son dossard dans les conditions de l'article 8, y compris les frais
                de transfert qui y sont prévus ; (b) demander le remboursement dans les conditions ci-dessous.
              </p>
              <p>
                <strong>9.2.1 Report pour une cause extérieure.</strong> Lorsque le report résulte d'un cas de force
                majeure, d'une décision d'une autorité administrative ou de conditions (météo, sécurité, santé
                publique) rendant la tenue de l'événement dangereuse ou impossible, l'acheteur d'origine peut demander
                le remboursement de 80 % du prix du billet effectivement payé (calculé comme indiqué à l'article 10).
                Les 20 % restants correspondent aux frais déjà engagés par Overbound et non récupérables (dossards,
                médailles, prestations et installations réservées ou livrées). Overbound précise sur demande la nature
                de ces frais. Les options non fournies sont remboursées ; les options personnalisées déjà fabriquées ne
                le sont pas.
              </p>
              <p>
                <strong>9.2.2 Autre report.</strong> Lorsque le report ne résulte pas d'une cause extérieure au sens
                de l'article 9.2.1, ou lorsque la nouvelle date est postérieure de plus de 12 mois à la date initiale,
                le remboursement porte sur 100 % du prix du billet effectivement payé.
              </p>
              <p>
                <strong>9.2.3 Demande.</strong> La demande est faite par l'acheteur d'origine, par email à{' '}
                <Link href={`mailto:${COMPANY_INFO.emails.support}`} className="text-primary underline">
                  {COMPANY_INFO.emails.support}
                </Link>
                , dans les 15 jours suivant l'annonce du report et au plus tard la veille de la nouvelle date.
                Overbound en accuse réception par écrit et rembourse sur le moyen de paiement utilisé dans les 30 jours
                suivant la demande. L'email d'annonce du report rappelle ce délai. À défaut de demande dans le délai,
                l'inscription est maintenue pour la nouvelle date et le remboursement n'est plus dû au titre du
                report. Les frais de transfert déjà payés ne sont pas remboursés. L'option « billet flexible » reste
                utilisable dans les conditions de l'article 10, appréciées par rapport à la nouvelle date.
                Le remboursement s'applique billet par billet, y compris pour une commande de plusieurs billets ou un
                pack, et il est versé à l'acheteur d'origine. Il met fin aux avantages attachés au billet remboursé,
                notamment les points ambassadeur.
              </p>
              <p>
                <strong>9.3 Adaptation.</strong> Pour des raisons de sécurité, de météo ou sur demande d'une autorité,
                Overbound peut adapter le parcours, les obstacles, les horaires ou les SAS de départ, ou interrompre
                une épreuve en cours. Ces adaptations ne donnent pas lieu à remboursement lorsque l'événement se tient
                à la date et au lieu prévus.
              </p>
              <p>
                <strong>9.4 Indemnisation.</strong> En cas de force majeure, aucune indemnité autre que le
                remboursement prévu au 9.1 n'est due (article 1218 du Code civil). En dehors de ce cas, les droits du
                consommateur à réparation s'appliquent dans les conditions du droit commun. Overbound recommande de
                privilégier des réservations de transport et d'hébergement modifiables ou remboursables. Les participants sont
                informés par email de toute annulation, report ou adaptation significative.
              </p>
            </section>

            {/* 10. Annulation participant */}
            <section id="annulation-participant" className="mb-12">
              <h2 className="text-2xl font-bold">10. Annulation par le participant</h2>
              <p>
                <strong>Principe :</strong> sauf option « billet flexible » (ci-dessous), les inscriptions sont
                définitives et ne donnent lieu à aucun remboursement, avoir ni compensation volontaire, quelle que soit
                la raison invoquée par le participant.
              </p>
              <p>
                Cette règle inclut notamment les empêchements personnels, blessures, situations médicales,
                changements de disponibilité et toute autre circonstance exceptionnelle. Elle s'applique sans
                préjudice des droits impératifs éventuellement prévus par la loi applicable.
              </p>
              <p>
                Le transfert de dossard reste possible dans les conditions prévues à l'article 8 ; il ne constitue pas
                un remboursement.
              </p>
              <h3 id="billet-flexible" className="text-xl font-semibold">Option « billet flexible »</h3>
              <p>
                <strong>Principe :</strong> lors de la commande, l'acheteur peut ajouter, pour chaque participant,
                l'option « billet flexible » au prix fixe de {formatFlexibleFee()} TTC par billet. Cette option permet
                d'annuler le billet concerné et d'en obtenir le remboursement, <strong>sans avoir à justifier d'un
                motif</strong>, jusqu'à {FLEXIBLE_REFUND_DEADLINE_DAYS} jours avant la date de l'événement. Elle constitue
                une modalité tarifaire du billet et non un contrat d'assurance.
              </p>
              <p>
                <strong>Montant remboursé :</strong> le prix effectivement payé pour ce billet, après déduction des
                réductions et codes promotionnels appliqués à la commande, réparties entre les billets au prorata de leur
                prix. Si le billet comprend l'option « format OPEN » (article 3), son prix est remboursé avec le billet. Le
                prix de l'option billet flexible, les autres options (textile, photos…) et les frais de transfert
                éventuels ne sont pas remboursés.
              </p>
              <p>
                <strong>Modalités :</strong> l'annulation se fait depuis l'espace personnel, par l'acheteur d'origine,
                tant qu'il est titulaire du billet. Le remboursement est effectué sur le moyen de paiement utilisé lors
                de l'achat ; une confirmation est envoyée par email. L'annulation est définitive : le dossard et son QR
                code sont supprimés et la place est remise en vente.
              </p>
              <p>
                <strong>Exclusions :</strong> l'option n'est plus utilisable après le délai ci-dessus, après la
                validation du billet au contrôle d'accès, ni lorsque le billet a été transféré (article 8) : le
                transfert fait perdre l'option. En cas d'annulation de l'événement par Overbound, l'article 9
                s'applique ; le prix de l'option n'est alors pas remboursé, le service de flexibilité ayant été fourni
                jusqu'à cette date.
              </p>
              <h3 id="changement-billet" className="text-xl font-semibold">Changement de billet à la demande du participant</h3>
              <p>
                <strong>Principe :</strong> pour les commandes passées sous la version des présentes CGV datée du{' '}
                7 décembre 2026 ou d'une version ultérieure, l'acheteur d'origine peut demander à changer un billet déjà
                acheté contre un autre billet du même événement (par exemple d'un format OPEN vers un format RANKED, ou
                inversement, ou tout autre changement de billet ou de format). Cette demande est faite par email à{' '}
                <Link href={`mailto:${COMPANY_INFO.emails.support}`} className="text-primary underline">
                  {COMPANY_INFO.emails.support}
                </Link>
                . Le changement n'est pas un droit : il dépend des places disponibles sur le billet demandé et
                n'est accepté qu'après confirmation écrite d'Overbound.
              </p>
              <p>
                <strong>Prix à payer :</strong> le changement donne lieu au paiement (a) de la différence entre le prix
                catalogue du nouveau billet, au jour de la demande, et le prix catalogue de l'ancien billet, lorsque le
                nouveau billet est plus cher, et (b) de frais de gestion forfaitaires de {formatTicketChangeFee()} TTC par
                billet modifié. Ces frais couvrent le traitement de la demande, la mise à jour de l'inscription, du
                dossard et des documents associés ; ils sont dus une fois par billet et par changement, y compris
                lorsque le nouveau billet est moins cher ou de même prix. Ils sont indiqués avant que la demande ne soit
                confirmée et ne sont pas remboursables. Lorsque le nouveau billet est moins cher, la différence de prix
                n'est ni remboursée ni convertie en avoir, sauf geste commercial écrit d'Overbound.
              </p>
              <p>
                <strong>Délai :</strong> aucun changement n'est possible à partir de la veille de l'événement incluse
                (J-1), ni après la validation du billet au contrôle d'accès.
              </p>
              <p>
                <strong>Exclusion :</strong> ces frais ne sont pas dus lorsque le changement est causé par Overbound
                (annulation, report ou changement d'horaire de l'événement, articles 9.1 à 9.3). Le changement de
                titulaire est un transfert et relève de l'article 8, non du présent paragraphe. Les billets vendus
                avant la version des CGV du 7 décembre 2026 restent soumis à la version acceptée lors de leur achat.
              </p>
            </section>

            {/* 11. Conditions participation */}
            <section id="conditions-participation" className="mb-12">
              <h2 className="text-2xl font-bold">11. Conditions de participation</h2>
              <p>
                <strong>Âge :</strong> la participation est réservée aux personnes majeures, sauf ouverture de
                l'événement aux participants de 16 et 17 ans (article 4). Aucun dossard ne peut être transféré à une
                personne mineure.
              </p>
              <p>
                <strong>Participants de 16 et 17 ans :</strong> sur un événement qui leur est ouvert, ils participent
                au format OPEN uniquement. Au retrait du dossard, le mineur remet l'autorisation parentale (modèle
                fourni par Overbound) signée par son représentant légal et par lui-même, et présente sa pièce
                d'identité et l'attestation de santé prévue ci-dessous. Un adulte référent, désigné à l'inscription,
                est présent sur le site et joignable pendant toute la participation du mineur. Sans l'un de ces
                éléments, le départ est refusé et le prix du billet n'est pas remboursé. En dehors de l'épreuve, le
                mineur reste sous la responsabilité de son représentant légal et de l'adulte référent : Overbound
                n'assure ni garde ni surveillance de mineurs, sans préjudice de ses obligations de sécurité pendant
                l'épreuve. {MINOR_EMERGENCY_PROCEDURE}
              </p>
              <p>
                <strong>Aptitude physique :</strong> chaque participant certifie disposer d'une condition physique
                compatible avec une course à obstacles et ne pas avoir connaissance d'une contre-indication médicale.
              </p>
              <p>
                <strong>Justificatif de santé :</strong> {HEALTH_PROOF_SENTENCE} Il appartient à chaque participant
                de l'obtenir avant l'événement, y compris pour les dossards reçus par transfert. {HEALTH_PROOF_MINOR_SENTENCE}
              </p>
              <p>
                <strong>Décharge signée :</strong> chaque participant signe personnellement la décharge de
                responsabilité. La signature d'une autre personne ne vaut pas pour lui, sauf pour un participant
                mineur : sa décharge est signée par son représentant légal, ou par la personne qui agit avec l'accord
                de celui-ci.
              </p>
              <p>
                <strong>Identité :</strong> le dossard est personnel. Une pièce d'identité est demandée au retrait du
                dossard. Overbound peut refuser le départ si l'identité présentée ne correspond pas à celle du
                titulaire du dossard.
              </p>
              <p>
                <strong>Équipements obligatoires :</strong> le port d'équipements adaptés (chaussures de trail ou
                running, protections) peut être vérifié. Le non-respect entraîne une mise hors course sans
                remboursement.
              </p>
              <p>
                <strong>Règlement sportif :</strong> chaque participant s'engage à respecter le règlement sportif de
                l'événement, le briefing de sécurité et les instructions des organisateurs.
              </p>
            </section>

            {/* 12. Responsabilité */}
            <section id="responsabilite" className="mb-12">
              <h2 className="text-2xl font-bold">12. Responsabilité et assurances</h2>
              <p>
                <strong>Responsabilité d'Overbound :</strong> Overbound met en œuvre les moyens nécessaires à la
                sécurité des participants (parcours, obstacles, encadrement, secours). Elle répond des dommages causés
                par sa faute dans les conditions du droit commun. Aucune stipulation des présentes CGV ne limite la
                réparation d'un dommage corporel causé par une faute d'Overbound.
              </p>
              <p>
                <strong>Limites :</strong> Overbound n'est pas responsable :
              </p>
              <ul>
                <li>Des dommages résultant des risques normaux et inhérents à la pratique d'une course à obstacles, en l'absence de faute de sa part</li>
                <li>Des dommages causés par le participant lui-même, par un autre participant ou par un tiers, sous réserve de sa propre faute</li>
                <li>Des dommages résultant d'un cas de force majeure</li>
                <li>Des prestations vendues directement par des partenaires tiers</li>
                <li>Des erreurs de saisie commises par l'acheteur</li>
              </ul>
              <p>
                <strong>Assurance responsabilité civile :</strong> conformément à l'article L321-1 du Code du sport,
                Overbound est assurée auprès de {COMPANY_INFO.insurance.insurer} (contrat «{' '}
                {COMPANY_INFO.insurance.product} » n° {COMPANY_INFO.insurance.policyNumber}, souscrit le{' '}
                {COMPANY_INFO.insurance.validFrom}, première échéance le {COMPANY_INFO.insurance.validUntil}, renouvelé
                chaque année par tacite reconduction) pour sa responsabilité
                civile au titre des activités suivantes : {COMPANY_INFO.insurance.coveredActivities}. Plafonds de
                garantie :
              </p>
              <ul>
                {COMPANY_INFO.insurance.limits.map((limit) => (
                  <li key={limit.label}>
                    {limit.label} : {limit.amount}
                  </li>
                ))}
              </ul>
              <p>
                <strong>Ce que cette assurance couvre :</strong> les dommages causés à des tiers, participants
                compris, lorsque la cause est imputable à Overbound, dans les limites et conditions du contrat.
                L'attestation d'assurance est communiquée sur simple demande à{' '}
                <Link href={`mailto:${COMPANY_INFO.contact.email}`} className="text-primary underline">
                  {COMPANY_INFO.contact.email}
                </Link>
                .
              </p>
              <p>
                <strong>Ce que cette assurance ne couvre pas :</strong> les dommages que le participant se cause à
                lui-même, en l'absence de faute d'Overbound (par exemple une chute sur un obstacle conforme). Ses
                frais médicaux, son invalidité ou son décès restent alors à sa charge, sauf assurance personnelle.
              </p>
              <p>
                <strong>Dommage causé à un autre participant :</strong> {PARTICIPANTS_ARE_THIRD_PARTIES}
              </p>
              <p>
                <strong>Validité :</strong> le contrat ci-dessus est celui en vigueur à la date de publication de ces
                CGV. Overbound communique sur demande l'attestation d'assurance en vigueur à la date de chaque
                événement.
              </p>
              <p>
                <strong>Assurance individuelle accident :</strong> Overbound recommande à chaque participant de
                souscrire une assurance individuelle accident (indemnités en cas de blessure, d'invalidité ou de
                décès). Une licence sportive ou une assurance personnelle peut déjà inclure cette garantie : il
                appartient au participant de le vérifier avant l'événement.
              </p>
              <p>
                <strong>Engagements et risques du participant :</strong> en s'inscrivant, le participant reconnaît
                avoir été informé des risques de la pratique (chutes, fractures, blessures graves, invalidité,
                décès), de l'étendue et des limites de l'assurance décrites ci-dessus, et de l'intérêt de souscrire
                une assurance individuelle accident. Il s'engage à respecter le règlement et les consignes de
                sécurité, à présenter le justificatif de santé et une pièce d'identité au retrait du dossard, et à
                interrompre sa participation en cas de danger.
              </p>
            </section>

            {/* 13. Litiges */}
            <section id="litiges" className="mb-12">
              <h2 className="text-2xl font-bold">13. Litiges et médiation</h2>
              <p>
                <strong>Réclamation :</strong> Toute réclamation doit être adressée en priorité par email à{' '}
                <Link href={`mailto:${COMPANY_INFO.contact.email}`} className="text-primary underline">
                  {COMPANY_INFO.contact.email}
                </Link>
                . Overbound s'engage à répondre dans un délai de 7 jours ouvrés.
              </p>
              <p>
                <strong>Médiation :</strong> Conformément à l'article L.612-1 du Code de la consommation, tout
                consommateur a le droit de recourir gratuitement à un médiateur de la consommation en vue de la
                résolution amiable d'un litige.
              </p>
              <div className="rounded-lg border bg-muted/30 p-4">
                <p className="font-semibold">Médiateur de la consommation :</p>
                <p>{COMPANY_INFO.mediation.name}</p>
                <p>{COMPANY_INFO.mediation.address}</p>
                <p>
                  Site web :{' '}
                  <Link
                    href={COMPANY_INFO.mediation.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline"
                  >
                    {COMPANY_INFO.mediation.website.replace('https://', '')}
                  </Link>
                </p>
              </div>
            </section>

            {/* 14. Loi applicable */}
            <section id="loi" className="mb-12">
              <h2 className="text-2xl font-bold">14. Loi applicable</h2>
              <p>
                Les présentes CGV sont régies par le droit français. Tout litige relatif à leur interprétation ou à
                leur exécution relève des juridictions françaises.
              </p>
              <p>
                Pour les consommateurs, conformément à l'article R. 631-3 du Code de la consommation, la juridiction
                compétente est celle du domicile du défendeur ou du lieu d'exécution de la prestation.
              </p>
            </section>

            {/* Footer links */}
            <div className="mt-12 rounded-lg border bg-muted/30 p-6">
              <h3 className="mb-4 font-semibold">Documents complémentaires</h3>
              <ul className="space-y-2 text-sm">
                <li>
                  <Link href="/cgu" className="text-primary underline">
                    Conditions Générales d'Utilisation (CGU)
                  </Link>
                </li>
                <li>
                  <Link href="/privacy-policies" className="text-primary underline">
                    Politique de confidentialité
                  </Link>
                </li>
                <li>
                  <Link href="/mentions-legales" className="text-primary underline">
                    Mentions légales
                  </Link>
                </li>
                <li>
                  <Link href="/cookies" className="text-primary underline">
                    Politique de cookies
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </Container>
      </Section>
    </main>
  )
}
