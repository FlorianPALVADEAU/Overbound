---
title: "CGV Overbound : frais de gestion pour changement de billet (article 10, v2026-12-07)"
version: 0.1
author: "florian.plvd@gmail.com"
legal_review: false
reviewed_by: ""
review_date: ""
notes: "Nouveau sous-article 'Changement de billet à la demande du participant' dans l'article 10. A faire relire par un avocat AVANT publication et AVANT déploiement."
---

Ceci n'est pas un conseil juridique. Consultez un avocat qualifié.

> **NE PAS DÉPLOYER avant revue d'un avocat.** `CGV_VERSION` vaut déjà `2026-12-07` dans le code : le déploiement stampe cette version sur les nouvelles commandes.

## Décision du porteur du risque (2026-12-07)

Un participant qui demande à changer un billet déjà acheté (OPEN vers RANKED, ou tout autre changement de billet ou de format) paie : (a) la différence de prix catalogue, (b) 10 EUR TTC de frais de gestion forfaitaires par billet modifié. Frais volontairement dissuasifs. Changement soumis aux places disponibles, impossible à partir de J-1 inclus. Aucun frais si le changement est causé par l'organisateur (annulation, report, changement d'horaire). Les frais ne s'appliquent qu'aux commandes passées sous la nouvelle version ; les billets déjà vendus gardent la version acceptée, rien n'est rétroactif.

## Emplacement

Sous-article de l'article 10 (`src/app/cgv/page.tsx`, ancre `#changement-billet`), après l'option « billet flexible ». Aucun renumérotage, l'article 9 n'est pas modifié. Montant : constante `TICKET_CHANGE_FEE_CENTS` (`src/lib/tickets/ticketChangeFee.ts`).

## Texte exact de la clause

**Changement de billet à la demande du participant**

**Principe :** pour les commandes passées sous la version des présentes CGV datée du 7 décembre 2026 ou d'une version ultérieure, l'acheteur d'origine peut demander à changer un billet déjà acheté contre un autre billet du même événement (par exemple d'un format OPEN vers un format RANKED, ou inversement, ou tout autre changement de billet ou de format). Cette demande est faite par email à l'adresse de support. Le changement n'est pas un droit : il dépend des places disponibles sur le billet demandé et n'est accepté qu'après confirmation écrite d'Overbound.

**Prix à payer :** le changement donne lieu au paiement (a) de la différence entre le prix catalogue du nouveau billet, au jour de la demande, et le prix catalogue de l'ancien billet, lorsque le nouveau billet est plus cher, et (b) de frais de gestion forfaitaires de 10,00 € TTC par billet modifié. Ces frais couvrent le traitement de la demande, la mise à jour de l'inscription, du dossard et des documents associés ; ils sont dus une fois par billet et par changement, y compris lorsque le nouveau billet est moins cher ou de même prix. Ils sont indiqués avant que la demande ne soit confirmée et ne sont pas remboursables. Lorsque le nouveau billet est moins cher, la différence de prix n'est ni remboursée ni convertie en avoir, sauf geste commercial écrit d'Overbound.

**Délai :** aucun changement n'est possible à partir de la veille de l'événement incluse (J-1), ni après la validation du billet au contrôle d'accès.

**Exclusion :** ces frais ne sont pas dus lorsque le changement est causé par Overbound (annulation, report ou changement d'horaire de l'événement, articles 9.1 à 9.3). Le changement de titulaire est un transfert et relève de l'article 8, non du présent paragraphe. Les billets vendus avant la version des CGV du 7 décembre 2026 restent soumis à la version acceptée lors de leur achat.

## Justification

- Un changement de billet mobilise l'équipe (vérification des places, SAS, dossard, documents, emails) : les frais couvrent ce traitement et dissuadent les changements de dernière minute qui désorganisent les SAS.
- Cohérence avec les frais de transfert (art. 8.2) et l'option billet flexible (art. 10).
- Choix produit assumé : le montant dépasse le coût strict de traitement.

## Points à faire valider par l'avocat

- Droit de rétractation : l'exclusion L221-28 12° (activités de loisirs à date déterminée) est déjà acceptée à l'art. 7. Vérifier qu'elle couvre bien la modification d'un contrat déjà conclu et le paiement complémentaire.
- Proportionnalité : frais forfaitaires de 10 EUR dissuasifs, risque de qualification en clause pénale (art. 1231-5 Code civil) ou de clause abusive (L212-1 Code de la consommation, déséquilibre significatif). Faut-il justifier le montant par le coût réel ?
- Frais dus même si le nouveau billet est moins cher et sans remboursement de la différence : acceptable ?
- Information précontractuelle (L111-1, L112-1) : le prix des frais est dans les CGV acceptées à l'achat ; faut-il aussi l'afficher dans le tunnel d'achat, sur la page billet ou la FAQ ?
- Clarté et intelligibilité (L211-1) et l'articulation avec le transfert (art. 8) et le billet flexible.
- Non-rétroactivité : les commandes portant `cgv_version` antérieure ne sont jamais soumises à ces frais (le support doit vérifier `orders.cgv_version` avant d'en demander).
- Exclusion organisateur : confirmer la formulation des cas où les frais ne sont pas dus.

## Mise en oeuvre

Aucun code ne collecte ces frais : le changement admin reste `NO_MOVEMENT` (FDR-0010). Le support encaisse manuellement (lien de paiement) avant de confirmer le changement, après avoir vérifié `cgv_version >= 2026-12-07`.

## Checklist avant déploiement

- [ ] Relecture et validation par un avocat (nom, date, `legal_review: true`)
- [ ] Montant et formulation confirmés ou ajustés
- [ ] Affichage du frais dans le tunnel d'achat ou la FAQ décidé
- [ ] `CGV_VERSION` = date du déploiement réel (ajuster si la publication est décalée)
- [ ] Migration `20261027120000_orders_cgv_version.sql` déjà appliquée en production
- [ ] Support informé de la procédure manuelle et du contrôle de `cgv_version`
- [ ] Aucun tiret demi-cadratin dans le texte (`noEnDash.test.ts`)
