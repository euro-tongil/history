# Edit and publish a Year page

[Issue #6](https://github.com/euro-tongil/history/issues/6) adds a Year page
model and an isolated Astro build. The existing archive and GitHub Pages
configuration stay in place. The build has a small index of published years
so both navigation bars work. The original Index content and automatic
latest-year emphasis belong to [#12](https://github.com/euro-tongil/history/issues/12).

## Local checks

Use Node.js 22.23.4 or newer and pnpm 10 from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm test
```

The Year page tests capture the migration's CMA requests locally and run Astro
against simulated CDA responses in a temporary directory. They need no tokens.
They verify the schema payload, published-only requests, generated files,
links, typography assets and absence of credentials. Only the live editor can
confirm that DatoCMS accepts the schema and enforces the validators.

### Inspect the schema without changing it

Use `.env.local` for local secrets. See [the variable names](../.env.example).
The default CLI profile uses `DATOCMS_CMA_READ_TOKEN`.

```sh
pnpm exec datocms schema:inspect --profile=default
pnpm exec datocms migrations:run --source=main --dry-run --profile=default
```

The dry run discovers the [migration](../schema/1798584759_createYearPage.js)
and simulates the fork. It skips the migration body. The separate `schema`
profile uses `DATOCMS_CMA_SCHEMA_TOKEN`. Confirm the project, environment,
permissions and Free plan allowances before applying the migration. Get
explicit approval before modifying the primary schema, inviting anyone or
publishing content.

The CLI creates a hidden tracking model and one `schema_migration` record per
migration. Allow for those records in the Free plan budget. The archive dry run
in #5 currently rejects unmapped records. Account for migration tracking
records separately before using that comparison on a migrated project.

### Build after publication

```sh
pnpm build
pnpm preview
```

Only `DATOCMS_CDA_PUBLISHED_TOKEN` is needed for the build. Give it published
CDA access without preview or management access. The build reads the primary
environment once and stops on query errors, missing content, duplicate paths
or an empty published collection. The preview serves static files from
`site/dist/`. Open `/history/` on the preview server, then follow a year link
such as `/history/years/1944.html`. Run the build again after publishing.
Neither command deploys anything. Stop the local server with
`pnpm exec astro preview stop --root site`.

## Så redigerar du en årssida

1. Öppna **År** och skapa en ny sida. Ange ett fyrsiffrigt årtal i **År**.
   Årtalet blir sidans rubrik och en del av webbadressen. Om året redan finns,
   öppna den befintliga sidan.
2. Välj **Markerat år** om året ska fortsätta att vara markerat i index när
   nyare år publiceras.
3. Skriv i **Innehåll**. Blanda stycken med och utan datum i den ordning du
   vill att de ska visas. Skriv datumet direkt i texten.
4. Spara ett utkast. Öppna det igen och kontrollera att texten ser rätt ut.
   Både årtal och innehåll behövs för att spara.
5. Publicera när texten är klar. Om du sparar fler ändringar som utkast visas
   den senast publicerade texten tills du publicerar igen.

## Live acceptance checks

- Confirm the Year page model in Euro Tongil History (241823). The field
  `year` is a four-digit string because the DatoCMS integer field lacks a
  uniqueness validator. Draft mode is on and invalid draft saves are off.
  Check that a second record for the same year is rejected.
- Use the invited collaborator account to create, arrange, save and reopen
  dated and undated prose. Verify that a draft-only year has no generated
  file. With no other published years the build should stop.
- After approval, publish, build and check the page. Save an edit as a draft
  and rebuild. Verify the previous text remains. Publish the edit with
  approval and check that the next build contains it.
- Compare both navigation bars, typography, wrapping, background and spacing
  against the original at desktop and mobile widths. Verify the public
  archive is unchanged.
- Check actual records, collaborators, models, storage and bandwidth against
  the project's Free plan allowances, including the build requests.
