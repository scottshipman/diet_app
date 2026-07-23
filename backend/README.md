# backend — Lambda API proxy

Thin stateless Lambda behind API Gateway: USDA FoodData Central lookups +
Bedrock invocations. Never persists user medical history, symptoms, or
tracker data — see `../plans/diet-app-architecture.md` for the full
rationale. `../infra/README.md` documents the AWS resources this deploys
into; this file documents the backend package's own code.

## Commands

```bash
npm run backend:test        # Jest, from repo root
npm run backend:typecheck   # tsc --noEmit, from repo root
```

## USDA snapshot ingestion

**Current status (2026-07-23): parked — the live API is the actual
implementation.** The snapshot pipeline below is fully built and tested,
but the real ~1.0GB snapshot file can't be downloaded+opened within
Lambda's request timeout on a cold start (confirmed even at Lambda's
10240MB memory maximum — see "Phase 13" at the bottom of this section,
now scoped with a chosen fix — EFS — but not yet built).
Rather than keep chasing that fix, the owner chose to keep
`searchUsdaFoods`/`getUsdaFoodDetail` running on the live FoodData Central
API for now — genuinely fine at current (pre-launch, single-developer)
usage, well under FDC's 1,000 req/hr cap. The S3 bucket/IAM
grant/env vars stay deployed but the bucket is deliberately kept empty;
`usdaClient.ts`'s snapshot-then-live-fallback logic means this is safe to
leave exactly as-is — nothing needs to change to keep the current
(working) behavior. Read on for how the pipeline works when it's revived.

`src/services/usdaClient.ts`'s `searchUsdaFoods`/`getUsdaFoodDetail` used
to call `api.nal.usda.gov` live on every request, with no caching
anywhere — a real cost/rate-limit risk at any real usage (FDC's live API
is capped at 1,000 requests/hour) and the opposite of this app's
local-first, minimize-live-calls posture everywhere else. USDA also
publishes its datasets as free bulk CSV downloads, no API key required —
so instead of building a client-side cache in front of the live API, the
backend ingests those bulk downloads once into a single SQLite file and
serves lookups from it directly, with the live API kept only as an
automatic fallback for whenever the snapshot hasn't been built/uploaded
yet.

**Three USDA data types are ingested, as of 2026-07-22:**
- **Branded Foods** — real products, brand-name search, and the only type
  with label-declared added sugar and free-text ingredients (needed for
  `ingredientFlags.ts`'s allergen/dye heuristic). Refreshed ~twice yearly.
- **Foundation Foods** — lab-tested, comprehensive nutrient panels for
  minimally-processed generic foods ("Milk, whole, 3.25% milkfat").
  Refreshed ~twice yearly.
- **SR Legacy** — the decades-standard reference database. USDA's own
  download page states it "will not be updated" — a one-time ingestion,
  never re-run.

**Why all three, not Branded-only (the original Phase 6 scope):** Branded
Foods only contains what's printed on a product label, and most everyday
branded items (plain milk, juice, yogurt) don't voluntarily declare most
micronutrients — confirmed live (2026-07-22) by comparing a fortified
protein shake (17/29 `NutrientProfile` fields populated) against plain
milk/OJ/yogurt (6-9/29 fields populated) from the real API. That
sparseness meant the Tracker's vitamins/minerals grid and
symptom-correlation notes barely moved for real manual food-log entries.
Foundation/SR Legacy fill that gap — at the cost of reintroducing, for
those two data types only, the "no added-sugar field, no ingredients
text" gap Branded-only was designed to avoid (`addedSugarG` and the three
`inferIngredientFlags()` booleans default to `0`/`false` for them, same
existing fallback behavior, just now reachable more often). Owner-accepted
tradeoff — Foundation Foods are raw/minimally-processed (a `0`
added-sugar default is usually genuinely true), SR Legacy's small
composite/homemade-style minority (e.g. "cookies, homemade") is the
narrower real risk, accepted given SR Legacy's standing as an
already-broadly-used nutrition-science reference dataset.

Search results from Foundation/SR Legacy get a visible `" (Generic)"`
suffix (`usdaClient.ts`'s `applyGenericSuffix()`) — no brand exists to
disambiguate with (as Branded results do — see below), and the suffix
doubles as a hint that the result likely has a *more* complete nutrient
panel than a same-named Branded item, not less.

**Branded Foods' `description` disambiguation:** many real, distinct
Branded products share an identical generic `description` (e.g. dozens of
different manufacturers' products all named exactly `"CHICKEN NUGGETS"`,
owner-reported live 2026-07-22) — `combineDescriptionAndBrand()` appends
the brand owner/name whenever it isn't already part of the text, applied
on both the live and snapshot paths so a rebuilt snapshot can't
reintroduce the bug.

**Pipeline:**

1. `backend/scripts/ingestUsdaFoodSnapshot.ts` downloads (via `curl`) and
   unzips (via `unzip`) each USDA CSV release (`--branded-only` skips
   Foundation/SR Legacy for a faster dev-loop iteration), then calls
   `src/services/usdaSnapshotBuilder.ts`'s `buildUsdaSnapshot()`, which
   streams each source's `food.csv` + `food_nutrient.csv` (joined against
   its own `nutrient.csv` to resolve each row's stable `nutrient_nbr`,
   matching exactly what `src/config/nutrientMap.ts` already maps; Branded
   Foods' `branded_food.csv` additionally supplies `ingredients`/`brand` —
   Foundation/SR Legacy have no equivalent file, so those columns simply
   stay `NULL` for their rows) into a single SQLite file: one `foods`
   table (`fdc_id`, `description`, `data_type`, `ingredients`, `brand`,
   and every nutrient field `USDA_NUTRIENT_NUMBERS`/
   `OMEGA_3_NUTRIENT_NUMBERS` map to — see `src/config/usdaSnapshotSchema.ts`,
   the shared field list both the builder and the reader use so they can't
   drift apart) plus an FTS5 virtual table over `description` for search.

   ```bash
   npm run ingest:usda --workspace backend
   # writes ./usda-food-snapshot.sqlite in the repo root by default;
   # --out/--cache-dir/--branded-only and per-source --*-url/--*-data-dir
   # flags override the defaults — see the script's own header comment.
   ```

2. Upload the resulting file to the S3 bucket CDK provisions
   (`infra/lib/backend-stack.ts`'s `UsdaSnapshotBucket`) — the exact
   command, with the real bucket name, is printed as a CloudFormation
   output (`UsdaSnapshotUploadCommand`) after `npm run infra:deploy`.

3. `src/services/usdaSnapshotStore.ts`'s `getUsdaSnapshotDb()` downloads
   that object into `/tmp` on a cold Lambda start (cached at module scope
   across warm invocations within the same container — one S3 fetch per
   container, not per request) and opens it read-only via `node:sqlite`
   (built into Node 22+, avoiding the native-module Lambda-bundling
   headache a package like `better-sqlite3` would introduce). `usdaClient
   .ts` queries it directly — an FTS5 `MATCH` for search, a keyed lookup
   for detail — and falls back to the live API both when no snapshot is
   configured at all (`USDA_SNAPSHOT_S3_BUCKET`/`KEY` unset) *and* when
   the S3 object isn't there yet (a real incident, 2026-07-22: infra was
   deployed with the env vars set before any snapshot had been uploaded,
   and an unhandled S3 `NoSuchKey` was 502ing every `/usda/*` request
   until this fallback was added) — both cases degrade gracefully rather
   than failing the request, which is also why this deploys safely before
   the first snapshot upload.

   `USDA_SNAPSHOT_LOCAL_PATH` bypasses S3 entirely and points straight at
   a file on disk — the primary hook for local dev/testing (see the
   `usdaSnapshotStore.test.ts`/`usdaClient.test.ts` "local snapshot
   configured" cases, which build a tiny fixture snapshot from
   `src/services/__tests__/fixtures/usda-{branded,foundation,sr-legacy}-sample/`
   rather than mocking `fetch` or `node:sqlite`).

**What this doesn't solve:** this is food/nutrient *lookup* data only, not
recipes. The recipe corpus is a separate pipeline — see `app/README.md`
"MyPlate ingestion notes" (resolved 2026-07-22, differently than
originally scoped in the PRD).

**Refresh cadence:** Branded Foods and Foundation Foods are both
republished roughly twice a year (April/October) — re-run step 1 with a
bumped default URL (see `usdaSnapshotDownload.ts`'s doc comment) and
step 2 when that happens. SR Legacy is frozen and never needs re-ingesting.
No scheduled/automated refresh — a manual re-run is the right cadence at
this app's current scale, matching how the app owner already re-runs
other one-off scripts in this repo.

### Phase 13 (scoped in `plans/diet-app-implementation-plan.md`, not yet built): fix the snapshot cold-start timeout via EFS

The real, fully-ingested snapshot (Branded + Foundation + SR Legacy,
2,008,178 foods) is **~1.0GB**. Downloading that from S3 into `/tmp` and
opening it via `node:sqlite` doesn't complete within a cold Lambda
invocation before hitting the request timeout — confirmed live
(2026-07-22) with a real upload + real cold-start requests, not simulated:

- At the original 256MB/10s config: cold search request 502'd.
- Bumped to 1769MB/28s (AWS's documented second-full-vCPU memory
  threshold; 28s was chosen to stay just under API Gateway's fixed,
  non-configurable 29s hard integration timeout): still timed out, with
  `Max Memory Used: 1223 MB` per CloudWatch — i.e. it ran out of time
  mid-download/open, not mid-computation.
- Bumped to **10240MB — Lambda's absolute memory maximum**: still timed
  out at 28s, with `Max Memory Used: 1251 MB` — essentially unchanged
  from the 1769MB run. This conclusively rules out memory/CPU as the
  bottleneck (Lambda scales network throughput and CPU with memory, and
  a 6x memory increase bought no measurable improvement), so whatever
  the real constraint is, it isn't compute.

**Decision (owner-confirmed 2026-07-23): mount the snapshot via EFS,
served from a second, EFS-attached Lambda** — see
`plans/diet-app-implementation-plan.md`'s "Phase 13" for the full spec
(what to build, acceptance criteria). Short version: a new VPC+EFS-
attached Lambda with no internet egress reads the mounted snapshot file
directly (no per-request S3 transfer at all); the existing
`diet-app-api-handler` keeps its current non-VPC setup unchanged and
synchronously invokes the new Lambda when it wants a snapshot lookup,
falling back to the live API on any failure exactly as it does today.
Two Lambdas, not one VPC-attached Lambda, specifically to avoid a NAT
Gateway (see the cost note below).

This was picked over four other options, all evaluated against a
**$3/month-per-user cost ceiling at daily-use volume** and a target of
sub-5-second responses:

- **RDS/Aurora (any provisioned tier) and OpenSearch (including
  "Serverless")** — ruled out on cost alone. Both have a fixed monthly
  floor regardless of usage (RDS's cheapest instance, OpenSearch
  Serverless's minimum OCU allocation) that's well north of the entire
  per-user budget on its own.
- **Provisioned Concurrency** — same problem: an ongoing cost to keep a
  container warm 24/7, independent of actual traffic.
- **DynamoDB with a hand-built inverted index** — genuinely cheap
  (on-demand pricing has no floor) and eliminates cold-file-load risk by
  construction, but rejected because it means throwing away the already-
  built, already-tested FTS5 full-text search (real relevance ranking,
  phrase/prefix matching) for a simplified reimplementation — a real
  search-*quality* regression risk to fix a speed problem, which
  undercuts the actual point of this pipeline (richer search over the 2M-
  food corpus, not just faster search).
- **S3 HTTP-range-reads (a WASM SQLite VFS reading page-by-page, never
  downloading the whole file)** — architecturally the "purest" fix for
  the diagnosed bottleneck and cheap, but the lowest-confidence option:
  `node:sqlite` has no pluggable VFS (would require a WASM SQLite
  runtime instead), and every real-world example of this pattern is a
  browser client with a persistent HTTP cache — not a cold Lambda
  invocation making fresh requests every time. Worth revisiting later
  with a real timed prototype, but not the first move.

**The one real cost trap this design deliberately avoids:** VPC-
attaching a *single* Lambda that also needs public internet access (for
the live-API fallback) forces a NAT Gateway — a flat ~$32-45/month
charge regardless of traffic, 10x+ the entire per-user budget by itself.
The two-Lambda split sidesteps this: the EFS-attached Lambda never needs
internet egress at all, so no NAT Gateway is required anywhere in this
design.

**Not done, and no longer a blocking prerequisite:** timestamping the S3
download vs. the SQLite open inside `getUsdaSnapshotDb()` to see exactly
where the 28 seconds went. EFS sidesteps the S3-transfer question
entirely regardless of which half of that time was transfer vs. open, so
this stays "useful context to gather during the build," not "must-do
before picking a fix."

Whichever exact implementation lands, re-verify with the same method
used to find this bug: a real upload to the real S3 bucket + real signed
cold-start requests against the deployed API (not just unit tests, which
mock the snapshot as a small fixture file and would never have caught
this).
