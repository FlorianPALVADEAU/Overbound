# ADR - Architecture Decision Records

Conventions:

- Nommage: `ADR-0001-short-title.md`
- Une décision majeure par fichier
- Statut explicite (`Proposed`, `Accepted`, `Superseded`)
- Lien vers PR/issue si applicable

Template: `docs/templates/adr-template.md`

## Index

- [ADR-0001 - Hexagonal architecture as baseline](./ADR-0001-hexagonal-architecture-baseline.md)
- [ADR-0002 - Supabase with organization-first RLS](./ADR-0002-supabase-organization-rls.md)
- [ADR-0003 - Resend for transactional outbound email](./ADR-0003-resend-transactional-email.md)
- [ADR-0004 - Architecture Reality vs Hexagonal Theory](./ADR-0004-architecture-reality-vs-hexagonal-theory.md)
- [ADR-0005 - Design system tokenisé et garde-fou en cliquet](./ADR-0005-design-system.md)
- [ADR-0006 - Emails marketing via Amazon SES, audience portée par Supabase](./ADR-0006-marketing-email-ses-supabase-audience.md)
- [ADR-0007 - Emails transactionnels via Amazon SES, sortie de Resend](./ADR-0007-transactional-email-ses.md)
- [ADR-0008 - Accès direct à la base refusé par défaut, contrôle de sécurité avant chaque commit](./ADR-0008-deny-by-default-database-access.md)
