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

**Current status (2026-07-23): live, served from EFS.** `searchUsdaFoods`/
`getUsdaFoodDetail` invoke a second, EFS-attached Lambda
(`diet-app-usda-snapshot-reader`) that reads the ~1.0GB snapshot straight
off its EFS mount — no per-request download, which is what fixed the
cold-start timeout that had this parked on the live API for about a day
(see "Phase 13" below for the incident and the architecture decision).
Any failure invoking that Lambda falls back to the live FoodData Central
API exactly as before — same "never a broken search" posture, just with
a real snapshot behind it now instead of an empty bucket. Read on for how
the pipeline works.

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

3. Sync it onto EFS — `aws lambda invoke --function-name
   diet-app-usda-snapshot-reader --payload '{"operation":"sync"}' ...`
   (exact command printed as the `UsdaSnapshotSyncCommand` CloudFormation
   output). This is Phase 13's addition — see below.

4. `diet-app-usda-snapshot-reader`'s handler
   (`src/handlers/usdaSnapshotReader.ts`) opens the EFS-mounted file via
   `src/services/usdaSnapshotStore.ts`'s `getUsdaSnapshotDb()`
   (`USDA_SNAPSHOT_LOCAL_PATH` set to the EFS mount path — no S3 download
   involved at request time at all) and calls the same
   `searchUsdaFoodsFromSnapshot`/`getUsdaFoodDetailFromSnapshot` functions
   `usdaClient.ts` always used — an FTS5 `MATCH` for search, a keyed
   lookup for detail. `diet-app-api-handler`'s `searchUsdaFoods`/
   `getUsdaFoodDetail` invoke that Lambda synchronously
   (`usdaSnapshotReaderClient.ts`) and fall back to the live API on any
   failure — a cold-start hiccup, a Lambda-level error, the reader being
   unreachable — the same "never a broken search" posture as always.

   `getUsdaSnapshotDb()`'s older `USDA_SNAPSHOT_S3_BUCKET`/`KEY`
   download-into-`/tmp` branch (what 502'd in the original 2026-07-22
   incident) is no longer reachable in production — `apiHandler` doesn't
   set those env vars anymore, only the reader Lambda does, and the reader
   Lambda always has `USDA_SNAPSHOT_LOCAL_PATH` set instead, which takes
   priority. That branch stays in the code (and its regression test
   stays, in `usdaSnapshotStore.test.ts`) purely as a documented,
   still-correct fallback for anyone testing an S3-backed configuration
   locally — it's just not what the deployed app uses anymore.

   `USDA_SNAPSHOT_LOCAL_PATH` is also the primary hook for local
   dev/testing generally — point it straight at a file on disk (see the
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

### Phase 13 (built 2026-07-23): fixed the snapshot cold-start timeout via EFS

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
(what to build, acceptance criteria — now checked off). Built as:
`diet-app-usda-snapshot-reader` (`src/handlers/usdaSnapshotReader.ts`,
`infra/lib/backend-stack.ts`), a VPC-attached Lambda with an EFS access
point mounted at `/mnt/usda-snapshot` and no internet egress — it only
ever reads that mount and (for its `sync` operation) talks to S3 through
a free Gateway VPC Endpoint, no NAT Gateway involved. `usdaClient.ts`'s
`searchUsdaFoods`/`getUsdaFoodDetail` invoke it synchronously via
`usdaSnapshotReaderClient.ts` (`@aws-sdk/client-lambda`'s `InvokeCommand`)
and fall back to the live API on any failure — `diet-app-api-handler`
itself needed zero VPC/infra changes, only a new env var
(`USDA_SNAPSHOT_READER_FUNCTION_NAME`) and an `lambda:InvokeFunction`
grant scoped to the reader function.

One design choice not fully spec'd upfront: rather than a third Lambda
dedicated to the S3→EFS sync step, the reader Lambda handles both
`search`/`detail` (invoked by `apiHandler`) and `sync` (invoked manually
via `aws lambda invoke` after a re-ingest, gated by IAM — the same
AWS-credential trust already required for the `aws s3 cp` upload step,
not by anything in the request payload). One function/role/VPC
attachment to maintain instead of two, since the sync operation only
runs a couple times a year — sized (1769MB/5min) for that occasional
bulk-streaming workload, which costs nothing extra on the fast, common
search/detail path since Lambda bills by GB-seconds actually consumed.
The `sync` operation streams the S3 object onto a temp file on the EFS
mount, then atomically renames it into place, so a concurrent
search/detail request never observes a half-written file — a container
that already has the old file open keeps serving it until recycled, the
same "next cold start picks up the refresh" behavior this app has always
had for snapshot updates.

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

**Verified live (2026-07-23), same method used to find the original bug:**
a real 2,008,178-food snapshot (~1.03GB) built via `npm run ingest:usda`,
uploaded to S3, synced onto EFS via `diet-app-usda-snapshot-reader`'s
`sync` operation (~33s to stream the full file over NFS), then both
Lambdas forced cold (`aws lambda update-function-configuration` with a
no-op description change, to guarantee a fresh execution environment) and
hit with real Cognito-signed requests against the deployed API — not unit
tests, which mock the snapshot as a small fixture file and would never
have caught the original bug:

- Fully cold end-to-end (`apiHandler` cold → invokes `usdaSnapshotReaderFn`
  cold → EFS mount + `node:sqlite` open + FTS5 query): **2730ms** wall
  time for `GET /usda/search?query=milk`, vs. the old S3-download design's
  28+ second timeout at *any* memory size. Per-function CloudWatch
  breakdown for that request: `apiHandler` Init 492ms + Duration 1827ms
  (which includes the full cross-service invoke of the reader Lambda and
  waiting on its response); `usdaSnapshotReaderFn` Init 346ms + Duration
  299ms, `Max Memory Used: 124MB` (vs. up to 1330MB during the `sync`
  operation's file streaming — confirms `search`/`detail` itself is
  cheap; the 1769MB sizing is for `sync`'s benefit, not this path's).
- Warm requests: 143-587ms end-to-end.
- Real Foundation Foods results confirmed reachable and richer than a
  same-named Branded item (e.g. "chicken breast raw" surfacing generic
  USDA reference entries alongside branded ones, each `(Generic)`-suffixed
  per `applyGenericSuffix()`).

All comfortably under the 5-second acceptance target, and `cdk diff`
before this deploy confirmed zero `AWS::EC2::NatGateway` (or any other
always-on fixed-cost resource) in the change set.
