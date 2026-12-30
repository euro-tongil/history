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
links, typography assets and absence of credentials. Live checks confirm that DatoCMS accepts the schema and enforces uniqueness.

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
migration. Allow for those records in the Free plan budget. The live archive dry run counts these records toward the plan and checks
their versions without requiring a source page mapping.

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

## Live verification on 2026-12-29 (UTC)

The migration ran on Euro Tongil History (241823), primary environment
`main`. A second dry run found no pending migrations. The API rejected a
duplicate 2027 draft with `VALIDATION_UNIQUE` on År.

Using the management API, we saved and reopened a temporary Year page
with dated and undated paragraphs. The published-only build excluded the
initial draft. After publication it generated `/history/years/2027.html`.
Reordering the paragraphs and changing the wording in a draft left the
generated HTML byte-identical. Republishing showed both changes. We
unpublished and removed the temporary page. No GitHub Pages deployment ran.

A local sample using the first paragraph of 1944 matched the archive's
navigation, heading, typography and paragraph layout at 390 and 1440 pixels.
The public 1944 HTML matched the repository file byte for byte.

After cleanup the live inventory had one migration record and zero uploads.
Including that record, the full archive projection was 109 of 300 records
and 84.46 of 200 MB. The project's daily counters reported 77,435 bytes of
API traffic and zero asset traffic at the time of the check. These counters
can lag and do not measure other projects on the account.

DatoCMS listed one active collaborator assigned to Editor. The role grants
all record and upload actions on `main` for any creator with no exclusions.
The Year page model has no approval workflow. This allows the collaborator
to save and publish independently. The publish cycle above used the schema
profile. The project owner separately confirmed that the collaborator
could save, reopen and publish a Year page in the DatoCMS editor.

## Repeat the acceptance checks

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

## Textfärg i 1944 års pilot

I **Innehåll** kan du markera ett ord och välja **Röd**, **Grön**, **Blå**,
**Magenta**, **Bladgrön**, **Lila** eller **Vinröd** i verktygsfältet.
Håll pekaren över färgknapparna för att se namnen.

- Ta bort färgen genom att markera ordet och klicka på den aktiva färgen.
- Byt färg genom att först ta bort den gamla och sedan välja den nya.
  Knapparna fungerar oberoende av varandra. Gör likadant för textstorlek.
- Välj **Vänster**, **Centrerad** eller **Marginaljusterad** för ett stycke
  eller en rubrik.

### Kontroll som redaktör

1. Öppna 1944 och markera bara **Gil** i **Seon Gil Choi**. Välj Röd.
   Spara utkastet, öppna det igen och kontrollera att hela namnet fortfarande
   är i fetstil och att varken de andra orden eller kommatecknet har ändrats.
2. Kör `pnpm build` och kontrollera att utkastet inte syns på testsidan.
   Publicera i DatoCMS, bygg igen och öppna `/history/years/1944.html`
   via `pnpm preview`.
3. Upprepa med ordet **tortyr** i länken i sista stycket. Lämna
   utropstecknet utanför markeringen. Följ länken och jämför adressen
   med originalet. Kontrollera att länken öppnas i en ny flik.
4. Byt färg och ta sedan bort färgen på båda orden. Spara, öppna igen,
   publicera och bygg om efter varje ändring. Kontrollera att originalet
   är återställt.

## Reproduce the 1944 pilot

The [editor migration](../schema/1798584760_textFormatting.js) installs
[Custom Text Styles 2.0.0](https://www.datocms.com/plugins/i/datocms-plugin-custom-text-styles)
and configures the seven foreground marks, four sizes and three alignments.
The approved pilot uses two-step recoloring. The plugin cannot enforce
exclusive marks. If multiple colors remain, Astro uses the last stored color.

The project owner confirmed that the collaborator completed the 1944 checks
with the Editor role. They colored individual words in bold text and in a
link, saved and reopened drafts, published, followed the link, changed and
cleared the colors, and restored the original formatting.

`node migration/1944.js --dry-run` prints the intended record without CMS
access. For an isolated fixture, pipe HTML containing a main element to
`node migration/1944.js --sample`. With approval, `node migration/1944.js --write`
uses the schema token to create and reopen a draft on project 241823, main.
It skips an existing year and never publishes. This importer covers the prose
pilot only. Repeatable updates and media import belong to the wider migration.

The pilot is already published in DatoCMS. No GitHub Pages deployment ran.
For subsequent inventory checks use
`pnpm migrate --dry-run --live --snapshot .migration/snapshot.json`.
The local snapshot maps years/1944.html to the imported record and version.
Keep it when reconciling later edits. Run `pnpm build` after publication.

## Bilder och dokument

- Lägg till **Bild** i **Innehåll** på en egen rad eller mitt i ett stycke.
  Välj **Original** och öppna filens metadata. Ange alternativtext och skriv
  bildtexten i **Titel**. Lämna **Äldre miniatyr** tom för nya foton.
- Ange bredd i pixlar, välj placering och markera **Visa ram** vid behov.
  Välj **Ingen länk**, **Förstora** eller **Extern länk**. För en extern
  länk måste du också fylla i hela adressen med https eller http.
  Med **Förstora** blir bilden högst 320 pixlar bred om du utelämnar bredden.
- Lägg till **Dokument** i ett stycke. Välj filen och ange länktexten i
  **Titel**. Utan titel visas filnamnet.
- Spara, öppna igen och publicera. Kontrollera efter nästa bygge att
  bildtext och placering stämmer, att bilden öppnar rätt sida eller original
  och att den hämtade filen går att öppna.

## 1974 media pilot

Run `node migration/1974.js --dry-run` to see the image paths alongside
the source hashes. Add `--snapshot .migration/snapshot.json` to resolve
them to file fields for the Bild blocks. Both modes are read-only.
The pilot upload used the repository path as
`default_field_metadata.custom_data.sv.archivePath`. Preserve this metadata
when replacing a file. New uploads without it use their ID and format.
The build fetches published media and generates smaller previews locally.
During migration it fills missing files from the repository for direct
bookmarks, including documents outside the pilot.

The media migration ran on project 241823, main. The management API pilot
published 1974 with 24 image files and a temporary link to 6princip.pdf.
At 390 and 1440 pixels all 11 thumbnail links matched their originals,
the 524-pixel image shrank to 354 pixels on mobile, and the browser made
no external requests. The downloaded PDF matched the original byte for byte.
The temporary link was removed and the historical page republished.
The project owner confirmed that the collaborator completed the image
and document checks with the Editor role, including independent publication.
