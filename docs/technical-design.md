# ფესვები — ტექნიკური დიზაინი (MVP / პილოტი)

**ვერსია:** 1.0 · **თარიღი:** 2026-12-21 · **სტატუსი:** შეთანხმებულია (grilling, 4 რაუნდი) · **წყარო:** [PRD](../fesvebi-prd.md), [Discovery](../fesvebi-discovery.md), [Research](../fesvebi-research.md)

ეს დოკუმენტი არის GitHub tickets-ის წყარო. ყოველი არქიტექტურული გადაწყვეტილება მოკლედ არის დასაბუთებული აქ, ხოლო ცალკე ჩანაწერი აქვს `docs/adr/`-ში. დიაგრამები: [`docs/architecture.excalidraw`](architecture.excalidraw). ეკრანების დიზაინი: [`docs/design/`](design/README.md).

ენის წესი: ეს დოკუმენტი ქართულადაა, ტექნიკური ტერმინები ინგლისურად. კოდი, კომენტარები, commit-ები, ADR-ები, `AGENTS.md` და tickets — ინგლისურად.

---

## 0. გადაწყვეტილებების შეჯამება

| #   | თემა                   | გადაწყვეტილება                                                                                                                                                                                                                       | ADR  |
| --- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| 1   | თანხის გზა             | MVP: დონორი თავად რიცხავს საბანკო გადარიცხვით პირდაპირ სკოლის (ან პარტნიორის) ანგარიშზე უნიკალური კოდით; ბუღალტერი ხელით ადასტურებს. ბარათის პროვაიდერი — მოგვიანებით, `PaymentProvider` ადაპტერად. პლატფორმა თანხას არასდროს ფლობს. | 0001 |
| 2   | არქიტექტურა            | pnpm + Turborepo მონორეპო: `apps/web` (Next.js), `apps/api` (NestJS), `packages/shared`, `packages/api-client`, `packages/config`                                                                                                    | 0002 |
| 3   | ბაზა                   | PostgreSQL (Supabase) + Prisma                                                                                                                                                                                                       | 0003 |
| 4   | ფინანსური აღრიცხვა     | Append-only ledger, თანხა მთელ თეთრებში (`bigint`), იდემპოტენტურობის გასაღები, შესწორება მხოლოდ საპირისპირო ჩანაწერით                                                                                                                | 0004 |
| 5   | ავთენტიფიკაცია         | Better Auth NestJS-ში; დონორი — პაროლი / Google / magic link (არასავალდებულო); სკოლა — მხოლოდ მოწვევით; organization plugin = სკოლა                                                                                                           | 0005 |
| 6   | ვალიდაცია და კონტრაქტი | Zod სქემები `packages/shared`-ში → `nestjs-zod` → OpenAPI → `orval` → ტიპიზებული TanStack Query hooks                                                                                                                                | 0006 |
| 7   | ჰოსტინგი               | Vercel Hobby (web), Render Free (api), Supabase Free (Postgres + Storage), Resend, Sentry, GitHub Actions — ყველაფერი უფასო                                                                                                          | 0007 |
| 8   | კონფიდენციალურობა      | ბავშვის პერსონალური მონაცემები პლატფორმაზე **არ ინახება**                                                                                                                                                                            | 0008 |
| 9   | ენა                    | UI და წერილები მხოლოდ ქართულად; UI-ის ყველა ტექსტი `next-intl` ლექსიკონში, წერილების — შაბლონებში                                                                                                                                    | —    |
| 10  | შეტყობინებები          | მხოლოდ ელფოსტა (Resend + React Email)                                                                                                                                                                                                | —    |
| 11  | UI დიზაინი             | „ფესვის ხაზი“: ეკრანები, ლოგო და წესები `docs/design/`-ში; ფერები მხოლოდ `globals.css`-ის პალიტრაში                                                                                                                                  | —    |

---

## 1. ფარგლები

### 1.1 MVP-ში შედის

- სკოლების საჯარო კატალოგი (2–3 სკოლა), ძებნა სახელით/მუნიციპალიტეტით.
- დონორის მიერ არაჩართული სკოლის შეთავაზება (მხოლოდ ინტერესის ჩანაწერი, თანხის გარეშე).
- სკოლის ონბორდინგი: განაცხადი → ოპერატორის შემოწმება → მოწვევა → პროფილი და რეკვიზიტები.
- სასტიპენდიო პროგრამა და რაუნდები, პირობების გაყინვა, მდგომარეობების მანქანა.
- დონაცია (pledge) → საბანკო გადარიცხვა → ბუღალტრის დადასტურება → ledger.
- სტიპენდიის გაცემის ჩანაწერი მტკიცებულებით (ბავშვის მონაცემების გარეშე).
- ნაშთის ერთჯერადი გადატანა მომდევნო რაუნდში; დაბრუნება დონორებზე პროპორციულად.
- საჯარო ფინანსური ანგარიში და საბოლოო snapshot.
- სკოლის პოსტები წინასწარი დამტკიცების გარეშე; შეტყობინება/დამალვა.
- არასავალდებულო დონორის ანგარიში და დონაციების ისტორია.
- აუდიტის ჟურნალი, ოპერატორის პანელი.

### 1.2 MVP-ში არ შედის (YAGNI)

ბარათით გადახდა, ავტომატური CSV შეჯერება, ფორმალური ქვითარი, განმეორებადი დონაციები, დონორის ბალანსი, კომენტარები, მოსწავლეთა განაცხადების პორტალი, სახელობითი პოსტები, კერძო სკოლები, სხვა ფონდები (კვება, ბიბლიოთეკა...), ინგლისური ენა, SMS/push, რთული ტექსტური რედაქტორი.

### 1.3 დაუდასტურებელი PRD-ის საკითხები და როგორ იზოლირებს მათ დიზაინი

| ღია საკითხი (PRD §9)                             | დიზაინში                                                                                                       |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| ვინ იღებს და გასცემს თანხას (სკოლა თუ პარტნიორი) | `RecipientEntity` ტიპით `SCHOOL` / `PARTNER`; რაუნდზე ცალკე `recipientId` და `disburserId`                     |
| გადასახადი                                       | `Disbursement`-ში `grossTetri`, `taxWithheldTetri`, `netTetri`; წესი რაუნდის პირობებში ტექსტად                 |
| საკომისიო და მისი გადამხდელი                     | `FeeRecord` `paidBy: SEPARATE_FUNDING \| ROUND`; მხოლოდ `ROUND` ხვდება ledger-ში                               |
| გადახდის პროვაიდერი                              | `PaymentMethod` enum (`BANK_TRANSFER` MVP-ში); ადაპტერის ინტერფეისი დოკუმენტირებულია, არ არის იმპლემენტირებული |
| ქვითრის გამცემი                                  | MVP-ში მხოლოდ დადასტურების წერილი, რომელიც ცხადად ამბობს, რომ ქვითარი არ არის                                  |

---

## 2. შეუვალი წესები (ინვარიანტები)

ეს წესები ჩაიწერება `AGENTS.md`-ში და ყოველ PR-ში მოწმდება.

1. **თანხა** ყველგან არის მთელი რიცხვი თეთრებში (`bigint` / `BigInt`). `float`, `number` თანხისთვის, `Decimal` — აკრძალულია. ფორმატირება მხოლოდ `packages/shared/money`-ით.
2. **Ledger მხოლოდ ემატება.** `UPDATE`/`DELETE` ledger-ის ცხრილზე აკრძალულია (ბაზის დონეზე trigger-ით). შეცდომა სწორდება `CORRECTION` ჩანაწერით.
3. **Ledger-ში წერს მხოლოდ `LedgerService`.** სხვა მოდულები მას იძახებენ.
4. **ყოველ ledger ჩანაწერს აქვს უნიკალური `idempotencyKey`.** განმეორებითი მოთხოვნა არ ქმნის ორმაგ ჩანაწერს.
5. **მოლოდინში მყოფი pledge არასდროს ითვლება ჯამში.** საჯარო ჯამი = მხოლოდ ledger.
6. **ნაშთი ვერასდროს გახდება უარყოფითი** (თითოეული `origin`-ისთვის ცალკე), ამოწმებს `LedgerService` ტრანზაქციაში, რაუნდის რიგის ჩაკეტვით (`SELECT … FOR UPDATE`).
7. **`CARRIED` თანხა მეორედ ვეღარ გადადის.**
8. **გაცემა დასრულებულია მხოლოდ მტკიცებულებით** (`evidenceFileId` სავალდებულოა `CONFIRMED`-ისთვის).
9. **ბავშვის სახელი, პირადი ნომერი, ფოტო, ოჯახის მდგომარეობა არსად ინახება** — არც ბაზაში, არც ლოგებში.
10. **რაუნდის პირობები იყინება პირველი pledge-ის შექმნისას.**
11. **ვებ-ინტერფეისის ყველა ტექსტი `apps/web/messages/ka.json`-შია.** წერილების ტექსტი მათ შაბლონებშია (§14).

---

## 3. არქიტექტურა

```
ბრაუზერი
   │  HTTPS (ერთი დომენი)
   ▼
Vercel — Next.js (apps/web)
   ├─ საჯარო გვერდები: Server Components + ISR
   ├─ პანელები: Client Components + TanStack Query
   └─ rewrites: /api/*  ──────────────►  Render — NestJS (apps/api)
                                           ├─ Better Auth (/api/auth/*)
                                           ├─ დომენის მოდულები
                                           ├─ Prisma ──► Supabase Postgres
                                           ├─ S3 client ──► Supabase Storage (public / private buckets)
                                           ├─ Resend (ელფოსტა)
                                           └─ Sentry
GitHub Actions: CI, ღამის pg_dump backup, საათობრივი jobs tick
```

**რატომ rewrites:** Vercel და Render სხვადასხვა დომენზეა; Next.js-ის `rewrites` `/api/*`-ს Render-ზე გადაამისამართებს, ასე რომ ბრაუზერისთვის ყველაფერი ერთ origin-ზეა და სესიის cookie (`httpOnly`, `Secure`, `SameSite=Lax`) მუშაობს CORS-ისა და third-party cookie-ების გარეშე.

**რატომ ISR საჯარო გვერდებზე:** SEO, სიჩქარე და Render Free-ის ცივი სტარტის (≈1 წთ) დამალვა. API მონაცემის შეცვლისას იძახებს Next-ის `/api/revalidate` endpoint-ს (საიდუმლო გასაღებით) შესაბამისი tag-ით.

**ფონური ამოცანები:** Render Free-ზე background worker არ არის და სერვისი იძინებს. ამიტომ:

- სისწორე **არ არის დამოკიდებული** cron-ზე: pledge-ის შექმნა და ჩარიცხვის დადასტურება თარიღებს პირდაპირ ამოწმებს. დადასტურებისას გადამწყვეტია, როდის გადარიცხა დონორმა, და არა ის, როდის ამოწმებს ბუღალტერი ამონაწერს ან მოასწრო თუ არა tick-მა pledge-ის `EXPIRED`-ად მონიშვნა (§7.4).
- GitHub Actions scheduled workflow (production-ზე საათში ერთხელ) იძახებს `POST /internal/jobs/tick`-ს (`X-Job-Secret`), რომელიც: ვადაგასულ pledge-ებს მონიშნავს `EXPIRED`-ად; რაუნდებს გადაიყვანს `READY→FUNDRAISING` და `FUNDRAISING→DISBURSING`-ზე თარიღების მიხედვით; აგზავნის ვადის შეხსენებებს (§14). შეხსენება ვადის გასვლაზე ადრე სრულდება, და თუ მისი დღე სულ გამოტოვდა, წერილი აღარ იგზავნება.
- tick-ის ყოველი ნაბიჯი და ყოველი რაუნდი დამოუკიდებელია: ერთის შეცდომა დანარჩენებს არ აჩერებს, მაგრამ პასუხი მაშინ 500-ია და workflow ვარდება. შეჩერებული სკოლის `READY` რაუნდს tick გამოტოვებს და სკოლის აღდგენის შემდეგ გადაიყვანს (§9.11).
- pledge-ები 50-იან batch-ებად მუშავდება, თითო ცალკე ტრანზაქციაში. `UPDATE` სტატუსს ხელახლა ამოწმებს, ამიტომ ერთდროული tick მეორე წერილს არ აგზავნის და ერთდროულად დადასტურებული pledge `EXPIRED` არ ხდება.
- პასუხი ყოველთვის `{ steps, errors }`-ია, 500-ის დროსაც (`steps`: `roundsStarted`, `roundsEnded`, `remindersSent`, `pledgesExpired`), და endpoint OpenAPI-ში არ შედის: მას მხოლოდ workflow იძახებს.

---

## 4. ტექნოლოგიური სტეკი

| ფენა            | ტექნოლოგია                                                                                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Monorepo        | pnpm workspaces, Turborepo                                                                                                                           |
| ენა             | TypeScript (strict), Node.js LTS                                                                                                                     |
| Web             | Next.js (App Router), React, Tailwind CSS, shadcn/ui, next-intl, TanStack Query, react-hook-form + Zod                                               |
| API             | NestJS 11 (`nestjs-zod` ჯერ არ უჭერს მხარს NestJS 12-ს), nestjs-zod, @nestjs/swagger, @nestjs/throttler, helmet, pino (nestjs-pino)                  |
| ბაზა            | PostgreSQL (Supabase), Prisma 7 (`prisma.config.mts`: მიგრაციები `DIRECT_URL`-ით, აპლიკაცია `DATABASE_URL`-ით და `@prisma/adapter-pg`-ით), `pg_trgm` |
| Auth            | Better Auth (email + password, magic link, Google, organization, two-factor plugins)                                                                             |
| ფაილები         | Supabase Storage (S3-თავსებადი) / MinIO ლოკალურად, `@aws-sdk/client-s3`, `sharp` (EXIF წაშლა, resize)                                                |
| ელფოსტა         | Resend (ლოკალურად SMTP → Mailpit) + React Email                                                                                                      |
| სპამისგან დაცვა | Cloudflare Turnstile                                                                                                                                 |
| მონიტორინგი     | Sentry (web + api)                                                                                                                                   |
| ტესტები         | Vitest, fast-check, Testcontainers (Postgres, MinIO), Playwright, MSW (web)                                                                          |
| ხარისხი         | ESLint (flat config, `eslint-plugin-boundaries`/`import/no-cycle`), Prettier, Husky, lint-staged, commitlint                                         |
| CI/CD           | GitHub Actions; Vercel და Render Git ინტეგრაცია                                                                                                      |

---

## 5. რეპოს სტრუქტურა

```
fesvebi/
├── AGENTS.md                  # კანონიკური წესები ყველა აგენტისთვის
├── CLAUDE.md                  # @AGENTS.md + Claude-ის სპეციფიკა
├── .claude/
│   ├── settings.json
│   ├── agents/ledger-reviewer.md
│   ├── agents/privacy-reviewer.md
│   └── skills/implement-ticket/SKILL.md
├── .github/
│   ├── workflows/ci.yml  backup.yml  restore-test.yml  jobs-tick.yml
│   ├── ISSUE_TEMPLATE/ticket.yml
│   └── pull_request_template.md
├── docs/
│   ├── technical-design.md
│   ├── architecture.excalidraw
│   ├── design/                # UI დიზაინი: წესები, ეკრანები (HTML + PNG), ლოგო
│   └── adr/0001-…md
├── docker-compose.yml         # postgres + minio + mailpit (ლოკალური)
├── render.yaml                # staging API (Render Blueprint)
├── infra/                     # backup სკრიპტები, Supabase-ის CA სერტიფიკატი
├── turbo.json  pnpm-workspace.yaml  package.json  .env.example
├── apps/
│   ├── web/
│   │   ├── messages/ka.json
│   │   └── src/
│   │       ├── app/
│   │       │   ├── (public)/            # /, /schools, /schools/[slug], /rounds/[id], /rounds/[id]/report, /donate/[roundId], /pledges/[code]
│   │       │   ├── (auth)/              # /login, /register, /forgot-password, /reset-password, /invite/[token]
│   │       │   ├── donor/               # /donor/donations
│   │       │   ├── school/              # სკოლის პანელი
│   │       │   ├── operator/            # ოპერატორის პანელი
│   │       │   └── api/revalidate/route.ts
│   │       ├── features/<feature>/      # components/, hooks/, schemas re-export
│   │       ├── components/ui/           # shadcn (გენერირებული)
│   │       ├── components/              # საერთო layout კომპონენტები
│   │       └── lib/                     # auth-client, query-client, format
│   └── api/
│       ├── prisma/schema.prisma  prisma/migrations/  prisma/seed.ts
│       └── src/
│           ├── main.ts  app.module.ts
│           ├── common/                  # guards, decorators, filters, pipes, prisma.service, config
│           └── modules/
│               ├── auth/  municipalities/  schools/  onboarding/  programs/  rounds/
│               ├── donations/  ledger/  disbursements/  refunds/
│               ├── posts/  reports/  files/  notifications/  audit/  jobs/
└── packages/
    ├── shared/        # zod სქემები, enums, money, round state-machine ცხრილი, permissions
    ├── api-client/    # orval-ის გენერირებული (ხელით არ იცვლება)
    └── config/        # tsconfig, eslint, prettier ბაზური კონფიგები
```

### 5.1 მოდულის შიდა სტრუქტურა (NestJS)

```
modules/donations/
├── donations.module.ts
├── donations.controller.ts        # მხოლოდ HTTP: DTO-ები, guards, response mapping
├── donations.service.ts           # ბიზნეს-ლოგიკა, Prisma პირდაპირ
├── dto/                           # createZodDto(sharedSchema)
├── donations.service.spec.ts      # unit
└── donations.e2e-spec.ts          # ინტეგრაციული (Testcontainers)
```

წესები:

- Controller-ში ბიზნეს-ლოგიკა არ არის.
- ცალკე repository ფენა არ არის (YAGNI) — გამონაკლისია `ledger`, სადაც `LedgerRepository` ერთადერთი ადგილია, რომელიც `ledger_entry` ცხრილს ეხება.
- მოდულები ერთმანეთს მხოლოდ ექსპორტირებული service-ებით იძახებენ; ციკლური დამოკიდებულება ESLint-ით აკრძალულია.
- დომენის მოვლენები (`donation.confirmed`, `round.transitioned`) — `@nestjs/event-emitter`-ით შეტყობინებებისა და revalidate-ისთვის; ფინანსური ლოგიკა მოვლენებზე **არ** არის დამოკიდებული (ის სინქრონულია ტრანზაქციაში).
- ტრანზაქცია, რომელიც მოვლენას გასცემს, `TransactionService.run((tx, emitAfterCommit) => …)`-ით ეშვება (`src/common/`): მოვლენები მეხსიერებაში გროვდება და მხოლოდ commit-ის შემდეგ გაიცემა, rollback-ისას იკარგება. ტრანზაქციის შიგნით გამოძახებული service ორივე არგუმენტს იღებს და საკუთარ ტრანზაქციას არ ხსნის. მოვლენის ტიპს მისი გამცემი მოდული აღწერს.

### 5.2 Web feature-ის სტრუქტურა

```
features/pledge/
├── components/PledgeForm.tsx
├── components/TransferInstructions.tsx
└── hooks/use-create-pledge.ts     # ახვევს orval-ის hook-ს, თუ საჭიროა
```

`app/` შეიცავს მხოლოდ route-ებს და კომპოზიციას; ლოგიკა `features/`-შია.

---

## 6. დომენის მოდელი

### 6.1 ერთეულები

```
Municipality 1─* School 1─1 Organization (Better Auth) 1─* Member(role)
School 1─* SchoolSlug               (ახლანდელი და ყველა ძველი slug)
School 1─* RecipientEntity          (SCHOOL ან PARTNER; რეკვიზიტები)
School 1─* ScholarshipProgram 1─* Round
Round *─1 RecipientEntity (recipient)   Round *─1 RecipientEntity (disburser)
Round 0..1─1 Round (previousRound — ნაშთის გადატანისთვის)
Round 1─* Pledge 1─* BankConfirmation
Round 1─* LedgerEntry
Round 1─* Disbursement     Round 1─* Refund     Round 1─* FeeRecord
Round 1─0..1 RoundReportSnapshot
School 1─* Post 1─* PostFlag
SchoolApplication, SchoolSuggestion, FileObject, AuditLog
```

### 6.2 Prisma სქემის ესკიზი

> ესკიზია, არა საბოლოო; ველების სახელები ticket-ში შეიძლება დაზუსტდეს. თანხის ყველა ველი `BigInt`, სუფიქსით `Tetri`.

```prisma
enum PlatformRole   { OPERATOR }
enum SchoolRole     { SCHOOL_ADMIN SCHOOL_ACCOUNTANT }      // Better Auth member.role
enum SchoolStatus   { ACTIVE SUSPENDED }
enum ApplicationStatus { SUBMITTED APPROVED REJECTED }
enum RecipientType  { SCHOOL PARTNER }
enum RoundStatus    { DRAFT IN_REVIEW READY FUNDRAISING DISBURSING CLOSED SUSPENDED CANCELLED }
enum PledgeStatus   { PENDING CONFIRMED EXPIRED CANCELLED }
enum PaymentMethod  { BANK_TRANSFER }
enum LedgerType     { DONATION_CONFIRMED CARRYOVER_IN CARRYOVER_OUT DISBURSEMENT TAX_WITHHELD FEE REFUND CORRECTION }
enum FundOrigin     { NEW CARRIED }
enum DisbursementStatus { DRAFT CONFIRMED }
enum PayeeType      { GUARDIAN ADULT_STUDENT PARTNER_PROGRAM }
enum RefundStatus   { PLANNED COMPLETED FAILED }
enum FeePaidBy      { SEPARATE_FUNDING ROUND }
enum PostStatus     { PUBLISHED HIDDEN_BY_SCHOOL HIDDEN_BY_OPERATOR }
enum FileBucket     { PUBLIC PRIVATE }

model Municipality { id String @id; nameKa String @unique; schools School[] }

model School {
  id             String   @id @default(cuid())
  organizationId String   @unique             // Better Auth organization
  slug           String   @unique              // ახლანდელი მისამართი; იცვლება (§9.1)
  name           String                        // pg_trgm index
  registryCode   String   @unique              // სკოლის საიდენტიფიკაციო კოდი
  municipalityId String
  address        String?
  description    String?
  logoFileId     String?
  status         SchoolStatus @default(ACTIVE)
  createdAt      DateTime @default(now())
}

model SchoolSlug {                                 // ყოველი slug, რომელიც სკოლას ოდესმე ჰქონია, ახლანდელის ჩათვლით
  slug String @id                                  // სხვა სკოლა ვეღარ დაიკავებს
  schoolId String; createdAt DateTime @default(now())
}

model SchoolApplication {
  id String @id @default(cuid())
  schoolName String; registryCode String; municipalityId String
  contactName String; contactEmail String; contactPhone String?
  authorizationLetterFileId String @unique        // PRIVATE bucket; ერთი წერილი — ერთი განაცხადი
  status ApplicationStatus @default(SUBMITTED)
  reviewedById String?; reviewNote String?; reviewedAt DateTime?
  schoolId String?                                 // შეიქმნება APPROVED-ზე
  createdAt DateTime @default(now())
}

model SchoolSuggestion {                           // „შესთავაზე სკოლა“ — თანხის გარეშე
  id String @id @default(cuid())
  schoolName String; municipalityId String?
  message String?; suggesterEmail String?; createdAt DateTime @default(now())
}

model RecipientEntity {
  id String @id @default(cuid())
  schoolId String
  type RecipientType
  legalName String; identificationCode String
  accountHolder String; iban String; bankName String
  treasuryCode String?                               // სახაზინო ანგარიშისთვის
  paymentPurposeTemplate String                      // დანიშნულების ტექსტის შაბლონი, {code} ჩანაცვლებით
  revision Int @default(1)                           // ყოველ ცვლილებაზე იზრდება; ოპერატორი კონკრეტულ ვერსიას ადასტურებს (§9.1)
  verifiedAt DateTime?; verifiedById String?         // ოპერატორი ამოწმებს
  createdAt DateTime @default(now())
}

model ScholarshipProgram {
  id String @id @default(cuid())
  schoolId String; slug String; title String; description String
  @@unique([schoolId, slug])
}

model Round {
  id String @id @default(cuid())
  programId String; number Int
  status RoundStatus @default(DRAFT)
  statusBeforeSuspend RoundStatus?
  statusReason String?                               // შეჩერების ან გაუქმების მიზეზი; საჯაროა (§8.2)
  // პირობები — იყინება termsLockedAt-ის შემდეგ; მონახაზში შეიძლება null იყოს (§9.2)
  goalTetri BigInt?
  minScholarshipNetTetri BigInt?                     // „ხელზე მისაღები“ მინიმუმი
  selectionCriteria String?; eligibleGroup String?; allocationRule String?
  taxNote String?; refundPolicy String?; feePolicy String?
  fundraisingStartsAt DateTime?; fundraisingEndsAt DateTime?
  disbursementDeadline DateTime?; carryoverDeadline DateTime?
  pledgeExpiryDays Int @default(14)                  // ყოველთვის 14, ფორმაში არ ჩანს
  recipientId String?; disburserId String?
  termsLockedAt DateTime?
  previousRoundId String? @unique                    // ერთ რაუნდს მაქს. ერთი წინამორბედი
  reviewNote String?                                 // ოპერატორის შენიშვნა სკოლისთვის; საჯარო არ არის
  @@unique([programId, number])
}

model Pledge {
  id String @id @default(cuid())
  roundId String
  referenceCode String @unique                       // მაგ. FSV-7K3Q (Crockford base32, ორაზროვანი სიმბოლოების, მათ შორის 0-ისა და 1-ის, გარეშე)
  amountTetri BigInt                                  // დაპირებული
  method PaymentMethod @default(BANK_TRANSFER)
  donorUserId String?; donorEmail String
  publicName String?                                  // null = ანონიმური საჯაროდ
  status PledgeStatus @default(PENDING)
  statusToken String @unique                          // სტუმრის სტატუსის გვერდისთვის (hash ინახება)
  idempotencyKey String @unique                       // განმეორებული მოთხოვნა იმავე pledge-ს პოულობს (§9.3)
  expiresAt DateTime; createdAt DateTime @default(now())
  expiryReminderSentAt DateTime?                      // შეხსენება ერთხელ იგზავნება
  @@index([roundId])
  @@index([donorUserId])
}

model BankConfirmation {                              // ბუღალტრის მიერ დადასტურებული ჩარიცხვა
  id String @id @default(cuid())
  pledgeId String; roundId String
  receivedTetri BigInt; bankDate DateTime
  bankTransactionRef String                           // ბანკის ტრანზაქციის ID
  recipientId String
  confirmedById String; createdAt DateTime @default(now())
  reversedAt DateTime?                                // შესწორებამ სრულად გააუქმა (§7.4); რიგი არ იშლება
  // ერთი ჩარიცხვა = ერთი მოქმედი დადასტურება: unique index raw SQL-ით, იხ. ქვემოთ
}

model LedgerEntry {
  id String @id @default(cuid())
  roundId String
  type LedgerType
  origin FundOrigin
  amountTetri BigInt                                  // ხელმოწერილი: + შემოსვლა, − გასვლა
  pledgeId String?; disbursementId String?; refundId String?; feeRecordId String?
  relatedEntryId String?                              // CARRYOVER_OUT↔IN წყვილი, CORRECTION → შესწორებული
  sourceRoundId String?                               // CARRIED თანხის წარმოშობის რაუნდი
  idempotencyKey String @unique
  evidenceFileId String?
  occurredAt DateTime                                 // რეალური (ბანკის) თარიღი
  recordedAt DateTime @default(now())
  createdById String
  note String?
  @@index([roundId, origin])
  @@index([pledgeId])
  @@index([relatedEntryId])
  @@index([idempotencyKey])                           // text_pattern_ops: ერთი მოთხოვნის ჩანაწერები გასაღების დასაწყისით იძებნება
}

model Disbursement {
  id String @id @default(cuid())
  roundId String
  schoolInternalRef String                            // სკოლის შიდა ნომერი, არა ბავშვის მონაცემი
  payeeType PayeeType
  grossTetri BigInt; taxWithheldTetri BigInt; netTetri BigInt   // net >= minScholarshipNetTetri
  paidAt DateTime?
  evidenceFileId String?                              // სავალდებულოა CONFIRMED-ზე
  status DisbursementStatus @default(DRAFT)
  createdById String; confirmedById String?
}

model Refund {
  id String @id @default(cuid())
  roundId String; pledgeId String
  origin FundOrigin; amountTetri BigInt
  status RefundStatus @default(PLANNED)
  evidenceFileId String?; completedAt DateTime?; failureNote String?
  batchId String                                       // ერთი დაბრუნების გეგმის ჯგუფი
}

model FeeRecord {
  id String @id @default(cuid())
  roundId String; amountTetri BigInt; paidBy FeePaidBy; description String
  evidenceFileId String?; createdById String
}

model RoundReportSnapshot { roundId String @id; data Json; createdAt DateTime @default(now()) }

model Post {
  id String @id @default(cuid())
  schoolId String; roundId String?
  title String; body String                            // მარტივი ტექსტი (ბმულები, ახალი ხაზები)
  imageFileIds String[]                                // მაქს. 6
  status PostStatus @default(PUBLISHED)
  hiddenReason String?
  authorId String; createdAt DateTime @default(now()); updatedAt DateTime @updatedAt
}

model PostFlag {
  id String @id @default(cuid())
  postId String; reason String; reporterEmail String?
  resolvedAt DateTime?; resolvedById String?; createdAt DateTime @default(now())
}

model FileObject {
  id String @id                                        // შემთხვევითი UUID, presign-ისას იქმნება (§13)
  bucket FileBucket; key String @unique
  mimeType String; sizeBytes Int; purpose String
  schoolId String?; uploadedById String?; createdAt DateTime @default(now())
}

model AuditLog {
  id String @id @default(cuid())
  actorId String?; action String                       // მაგ. "round.transition", "disbursement.confirm"
  entityType String; entityId String
  before Json?; after Json?                            // PII-ის გარეშე
  ip String?; createdAt DateTime @default(now())
  @@index([entityType, entityId])
}
```

ბაზის დამატებითი დაცვა (raw SQL მიგრაციით):

- `ledger_entry`-ზე trigger, რომელიც `UPDATE` და `DELETE`-ს კრძალავს.
- `CHECK ("amountTetri" <> 0)` `ledger_entry`-ზე: ნულოვანი ჩანაწერი თანხას არ ამოძრავებს.
- `audit_log`-ზე იგივე trigger.
- `CHECK (net_tetri = gross_tetri - tax_withheld_tetri)` `disbursement`-ზე.
- ნაწილობრივი unique index `bank_confirmation (recipientId, bankTransactionRef) WHERE reversedAt IS NULL`: ერთი ჩარიცხვა ერთხელ დასტურდება, მაგრამ გაუქმებული დადასტურების შემდეგ სწორ pledge-ს მიეწერება.
- `pg_trgm` GIN index `school.name`-ზე. სკოლების ძებნა (`GET /schools?q=`) პოულობს სახელს, რომელიც ტექსტს შეიცავს (`ILIKE`) ან რომელშიც მსგავსი სიტყვაა (`word_similarity` ≥ 0.4). `similarity` არ გამოიყენება, რადგან სახელის დანარჩენ სიტყვებსაც ითვლის და გრძელ სახელში შეცდომით დაწერილ სიტყვას ვერ პოულობს.

---

## 7. Ledger

### 7.1 ჩანაწერების ტიპები

| ტიპი                 | ნიშანი | origin      | როდის იქმნება                                                        | ვინ                          |
| -------------------- | ------ | ----------- | -------------------------------------------------------------------- | ---------------------------- |
| `DONATION_CONFIRMED` | +      | NEW         | ბუღალტერი ადასტურებს ჩარიცხვას                                       | SCHOOL_ACCOUNTANT            |
| `CARRYOVER_OUT`      | −      | NEW         | ნაშთის გადატანა (წყარო რაუნდი)                                       | SCHOOL_ACCOUNTANT            |
| `CARRYOVER_IN`       | +      | CARRIED     | იგივე ტრანზაქციაში (სამიზნე რაუნდი)                                  | —                            |
| `DISBURSEMENT`       | −      | NEW/CARRIED | გაცემის დადასტურება (`netTetri`)                                     | SCHOOL_ACCOUNTANT            |
| `TAX_WITHHELD`       | −      | NEW/CARRIED | იგივე ტრანზაქციაში, თუ `taxWithheldTetri > 0`                        | —                            |
| `FEE`                | −      | NEW         | საკომისიო, მხოლოდ `paidBy = ROUND`                                   | SCHOOL_ACCOUNTANT            |
| `REFUND`             | −      | NEW/CARRIED | დაბრუნება `COMPLETED` (მტკიცებულებით)                                | SCHOOL_ACCOUNTANT            |
| `CORRECTION`         | ±      | ორიგინალის  | შეცდომის გასწორება, `relatedEntryId` → ორიგინალი; მიზეზი სავალდებულო | OPERATOR                     |

### 7.2 ბალანსები (გამოთვლადი, არ ინახება)

```
balance(round, origin) = SUM(amountTetri) WHERE roundId = round AND origin = origin
available(round)       = balance(NEW) + balance(CARRIED) − SUM(Refund.amount WHERE status = PLANNED)
confirmedDonations     = SUM(DONATION_CONFIRMED) + შესაბამისი CORRECTION-ები
```

### 7.3 `LedgerService` API (ერთადერთი ჩამწერი)

```ts
confirmDonation(input: { pledgeId; receivedTetri; bankDate; bankTransactionRef; actorId; idempotencyKey })
carryOver(input: { fromRoundId; toRoundId; actorId; idempotencyKey })
confirmDisbursement(input: { disbursementId; actorId; idempotencyKey })
recordFee(input: { feeRecordId; actorId; idempotencyKey })
completeRefund(input: { refundId; evidenceFileId; actorId; idempotencyKey })
correct(input: { entryId; amountTetri; reason; actorId; idempotencyKey })
getBalances(roundId): { NEW: bigint; CARRIED: bigint; reservedForRefunds: bigint; available: bigint }
```

ყოველი მეთოდი:

1. ხსნის Prisma ინტერაქტიულ ტრანზაქციას (`Serializable` ან `SELECT … FOR UPDATE` რაუნდის რიგზე).
2. ამოწმებს `idempotencyKey`-ს — თუ უკვე არსებობს, აბრუნებს არსებულ შედეგს (არა შეცდომას).
3. ამოწმებს რაუნდის მდგომარეობას (§8.3 ცხრილი) და ინვარიანტებს (ბალანსი ≥ 0 თითოეული origin-ისთვის).
4. წერს ჩანაწერ(ებ)ს, ანახლებს პროექციას (მაგ. `Pledge.status = CONFIRMED`), წერს `AuditLog`-ს.
5. ტრანზაქციის შემდეგ ასხივებს დომენის მოვლენას (ელფოსტა, revalidate).

`idempotencyKey` გენერირდება კლიენტზე (UUID) ფორმის გახსნისას და გადაეცემა `Idempotency-Key` header-ით — ორმაგი დაჭერა ან ხელახალი მცდელობა ორმაგ ჩანაწერს არ ქმნის. `BankConfirmation`-ის unique index `(recipientId, bankTransactionRef)`-ზე (§6.2) მეორე დაცვაა ერთი და იმავე ჩარიცხვის ორჯერ დადასტურებისგან.

- თუ ერთი ოპერაცია რამდენიმე ჩანაწერს ქმნის, პირველს მოთხოვნის გასაღები აქვს, დანარჩენებს კი — ნომრით: `<key>:2`, `<key>:3`. განმეორებითი მოთხოვნა ყველას ერთად პოულობს.
- გასაღები ერთ რაუნდს ეკუთვნის. თუ ის სხვა რაუნდის ოპერაციამ უკვე გამოიყენა, ეს განმეორება არ არის და პასუხია `409` `IDEMPOTENCY_KEY_REUSED`: არსებული შედეგი შეიძლება სხვა სკოლისა იყოს.
- header-ის გარეშე პასუხია `400` `IDEMPOTENCY_KEY_REQUIRED`, არა-UUID მნიშვნელობაზე — `400` `VALIDATION_FAILED` (`@IdempotencyKey()`).

### 7.4 წესები

- **დონაციის დადასტურება:** `receivedTetri` შეიძლება განსხვავდებოდეს pledge-ისგან — ledger-ში იწერება რეალურად მიღებული. pledge `CONFIRMED`; ერთ pledge-ს ერთი მოქმედი დადასტურება აქვს (თუ დონორმა ორჯერ გადარიცხა — მეორე ჩარიცხვა გამონაკლისია, §9.8).
- **ვადა და ჩარიცხვა:** დადასტურებისთვის `bankDate` არ უნდა იყოს არც `expiresAt`-ის, არც `fundraisingEndsAt`-ის დღეზე გვიან. ბანკის ამონაწერში მხოლოდ დღეა, ამიტომ დღეები ედრება, `Asia/Tbilisi` დროით, და ბოლო დღეც ითვლება. უფრო გვიანი ჩარიცხვა გამონაკლისია (§9.8). შეგროვების ადრე დახურვა ამ თარიღებს არ ცვლის (§8.2).
- **ვადაგასული pledge:** `EXPIRED` ნიშნავს, რომ ჩარიცხვას აღარ ველოდებით, და არა იმას, რომ დროულად გადარიცხული თანხა იკარგება. თუ `bankDate` წესს აკმაყოფილებს, ბუღალტერი `EXPIRED` pledge-საც ადასტურებს და ის `CONFIRMED` ხდება, სანამ რაუნდის სტატუსი დადასტურებას უშვებს (§8.3).
- **შესწორება:** `CORRECTION`-ს მხოლოდ ოპერატორი ქმნის. შეცდომას ბუღალტერი პლატფორმის გარეთ ატყობინებს (§9.8).
  - სწორდება მხოლოდ ორიგინალი ჩანაწერი და არა სხვა `CORRECTION`. თუ შესწორება თავად არის არასწორი, იმავე ორიგინალზე ახალი იწერება.
  - ორიგინალისა და მისი შესწორებების ჯამი ნიშანს ვერ იცვლის: ის ან 0-ია, ან ორიგინალის ნიშანი აქვს. ზედა ზღვარი არ არის, რადგან შეცდომით ნაკლები თანხაც შეიძლება ჩაიწეროს. ბალანსი ≥ 0 აქაც მოქმედებს.
  - `DONATION_CONFIRMED`-ის **ნაწილობრივი** შესწორებისას pledge `CONFIRMED` რჩება. მიღებული თანხა ყველგან, სადაც ჩანს, ledger-იდან მოდის: ჩანაწერს დამატებული შესწორებები.
  - **სრული გაუქმებისას** (ჯამი 0) იმავე ტრანზაქციაში `BankConfirmation.reversedAt` ივსება, pledge კი ბრუნდება `PENDING`-ზე, ან `EXPIRED`-ზე, თუ `expiresAt` გავიდა. ამის შემდეგ იგივე ჩარიცხვა სწორ pledge-ს მიეწერება და ეს pledge-იც შეიძლება ხელახლა დადასტურდეს. გაუქმებული ჩანაწერი აღარ სწორდება. დონორს წერილი ავტომატურად არ ეგზავნება.
  - ოპერატორის მოთხოვნა შეიცავს თანხას, რომელიც მან ნახა (`correctedTetri`: ორიგინალი და მისი შესწორებები). რაუნდის ჩაკეტვის შემდეგ ის ledger-ს ედრება, და თუ თანხა უკვე სხვაა, შესწორება არ იწერება. ასე ერთი შეცდომა ორჯერ არ სწორდება, როცა პასუხი დაიკარგა ან ორი ოპერატორი ერთდროულად მუშაობს. იგივე `Idempotency-Key` პირველ პასუხს აბრუნებს და თანხა აღარ მოწმდება.
  - უარი: 409 `ROUND_CLOSED` (§8.3), `LEDGER_ENTRY_CHANGED` (ჩანაწერი ამასობაში შესწორდა), `LEDGER_ENTRY_IS_CORRECTION` (`CORRECTION`-ის შესწორება), `LEDGER_ENTRY_REVERSED` (სრულად გაუქმებული ჩანაწერი), `CORRECTION_CHANGES_SIGN` (ჯამი ნიშანს შეიცვლიდა), `LEDGER_NEGATIVE_BALANCE` (ბალანსი უარყოფითი გახდებოდა).
- **გაცემის რიგი:** `DISBURSEMENT` ჯერ `CARRIED` ნაშთს ხარჯავს, შემდეგ `NEW`-ს (ძველი თანხა, რომელიც ვეღარ გადავა, პირველი იხარჯება). წესი ქვეყნდება რაუნდის პირობებში. თუ ერთი გაცემა ორივე origin-ს ხარჯავს, იქმნება ორი ჩანაწერი.
- **გადატანა:** მხოლოდ `NEW` ნაშთი; მხოლოდ იმავე პროგრამის შემდეგ რაუნდში (`toRound.previousRoundId = fromRound.id`); მხოლოდ `carryoverDeadline`-მდე; სამიზნე რაუნდი `DRAFT`…`FUNDRAISING`-შია. ერთი რაუნდიდან გადატანა ერთხელ.
- **დაბრუნების გეგმა:** `RefundService.plan(roundId)` ითვლის თითოეული origin-ის ნაშთს და ანაწილებს **პროპორციულად** შენატანებზე:
  - `NEW`: იმავე რაუნდის დადასტურებული pledge-ების მიხედვით;
  - `CARRIED`: `sourceRoundId`-ის pledge-ების მიხედვით.
  - დამრგვალება თეთრამდე **largest remainder** მეთოდით, ასე რომ ჯამი ზუსტად ემთხვევა.
  - იქმნება `Refund` ჩანაწერები `PLANNED`. ledger ჩანაწერი იქმნება **მხოლოდ** `COMPLETED`-ზე მტკიცებულებით — დაუბრუნებელი თანხა არ ჩანს დაბრუნებულად.
- **საკომისიო:** `SEPARATE_FUNDING` ანგარიშში ჩანს ინფორმაციულად და ledger-ში არ იწერება (ნაშთს მეორედ არ აკლდება).

### 7.5 ტესტირების ინვარიანტები (fast-check)

შემთხვევითი ოპერაციების მიმდევრობისთვის (დადასტურება, გაცემა, გადატანა, დაბრუნება, შესწორება, განმეორებითი მოთხოვნები):

- ნებისმიერ მომენტში `balance(NEW) ≥ 0` და `balance(CARRIED) ≥ 0`.
- ერთი და იგივე `idempotencyKey` ზუსტად ერთ ჩანაწერს ქმნის.
- `CARRIED` თანხა არასდროს ჩნდება `CARRYOVER_OUT`-ში.
- დაბრუნების გეგმის ჯამი = დასაბრუნებელი ნაშთი (თეთრამდე).
- დახურულ რაუნდში `balance = 0` და `PLANNED` დაბრუნება არ არის.
- PRD §7.6-ის ოთხი სცენარი + §6-ის მაგალითი (300 → გადატანა, +250, −500, ნაშთი 50) — როგორც ცალკე, წაკითხვადი ტესტები.

---

## 8. რაუნდის მდგომარეობების მანქანა

### 8.1 მდგომარეობები

| სტატუსი       | PRD                    | საჯაროა?                                | pledge?                  |
| ------------- | ---------------------- | --------------------------------------- | ------------------------ |
| `DRAFT`       | მოსამზადებელი          | არა                                     | არა                      |
| `IN_REVIEW`   | (ოპერატორის შემოწმება) | არა                                     | არა                      |
| `READY`       | მზადაა დონაციისთვის    | კი                                      | არა (დაწყების თარიღამდე) |
| `FUNDRAISING` | თანხის შეგროვება       | კი                                      | **კი**                   |
| `DISBURSING`  | შეჯერება და გაცემა     | კი                                      | არა                      |
| `CLOSED`      | დახურული               | კი (საბოლოო ანგარიში)                   | არა                      |
| `SUSPENDED`   | შეჩერებული             | კი (შეჩერების შენიშვნითა და მიზეზით)    | არა                      |
| `CANCELLED`   | გაუქმებული             | კი (მიზეზით; შეუვსებელი პირობა არ ჩანს) | არა                      |

### 8.2 გადასვლები

ცხრილი ცხოვრობს `packages/shared/src/rounds/transitions.ts`-ში (ერთი წყარო web-ისა და api-სთვის — UI ღილაკებს ამით აჩვენებს/მალავს).

| საიდან                                          | სად                   | ვინ                          | პირობა                                                                                              |
| ----------------------------------------------- | --------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------- |
| DRAFT                                           | IN_REVIEW             | SCHOOL_ADMIN                 | ყველა პირობა შევსებულია და §9.2-ის წესებს აკმაყოფილებს; recipient და disburser `verifiedAt != null` |
| IN_REVIEW, READY                                | DRAFT                 | OPERATOR                     | `reviewNote` სავალდებულო                                                                            |
| IN_REVIEW                                       | READY                 | OPERATOR                     | —                                                                                                   |
| READY                                           | FUNDRAISING           | system / SCHOOL_ADMIN        | `now ≥ fundraisingStartsAt`                                                                         |
| FUNDRAISING                                     | DISBURSING            | system / SCHOOL_ADMIN        | system: `now ≥ fundraisingEndsAt`; SCHOOL_ADMIN: ნებისმიერ დროს (ადრე დახურვა)                      |
| DISBURSING                                      | CLOSED                | SCHOOL_ACCOUNTANT / OPERATOR | `available = 0`, `PLANNED` დაბრუნება არ არის, `PENDING` pledge არ არის; ქმნის `RoundReportSnapshot` |
| READY, FUNDRAISING                              | SUSPENDED             | OPERATOR, SCHOOL_ADMIN       | მიზეზი სავალდებულო (`statusReason`); ინახება `statusBeforeSuspend`                                  |
| SUSPENDED                                       | `statusBeforeSuspend` | OPERATOR                     | `statusReason` იშლება                                                                               |
| DRAFT, IN_REVIEW, READY, FUNDRAISING, SUSPENDED | CANCELLED             | OPERATOR                     | მიზეზი სავალდებულო (`statusReason`)                                                                 |
| CANCELLED                                       | CLOSED                | SCHOOL_ACCOUNTANT / OPERATOR | იგივე, რაც DISBURSING→CLOSED                                                                        |

შეჩერებული სკოლის (`School.status = SUSPENDED`) რაუნდი ვერ გადადის `IN_REVIEW`, `READY` და `FUNDRAISING` მდგომარეობაში (§9.11).

- **მიზეზი:** `statusReason` რაუნდის საჯარო გვერდზე ჩანს. ამიტომ სკოლისა და ოპერატორის ფორმაში წერია, რომ ტექსტი საჯარო გახდება და ბავშვის ამოსაცნობი დეტალი არ უნდა შეიცავდეს (§9.10). აუდიტში მიზეზი არ იწერება (§16).
- **მონახაზის გაუქმება:** `DRAFT` ან `IN_REVIEW` რაუნდის გაუქმება მის პირობებსაც საჯაროს ხდის (§8.1). გაუქმების დიალოგი ამას ამბობს და ითხოვს, რომ ტექსტი, რომელშიც ბავშვის დეტალია, სკოლას დაუბრუნდეს ან გასწორდეს.
- **დამტკიცებული რაუნდის დაბრუნება:** `READY → DRAFT` ასწორებს შეცდომას, რომელიც დამტკიცების შემდეგ აღმოჩნდა. რაუნდი საჯარო აღარ არის და ხელახლა გადის შემოწმებას.
- **ადრე დახურვა:** მიზეზი არ ეთითება და გადასვლა შეუქცევადია, ამიტომ UI ჯერ დასტურს ითხოვს. `fundraisingEndsAt` არ იცვლება. ახალი pledge აღარ მიიღება; `PENDING` pledge ვადის გასვლამდე ძალაში რჩება და ჩარიცხვა ისევ დასტურდება §7.4-ის წესით.

ყოველი გადასვლა → `AuditLog` + მოვლენა `round.transitioned` → revalidate + ელფოსტა (საჭიროებისას).

უარყოფილი გადასვლის კოდები:

- `ROUND_TRANSITION_NOT_ALLOWED` (409): ცხრილში ასეთი გადასვლა არ არის ან როლი არ ემთხვევა.
- `ROUND_TRANSITION_REASON_REQUIRED` (400): აკლია მიზეზი ან შენიშვნა.
- `ROUND_TRANSITION_CONDITION_NOT_MET` (409): პირობა არ სრულდება. `errors`-ში ყოველი დაუკმაყოფილებელი პირობაა: ველი (`path`) და კოდი (`roundConditionSchema`), რომელსაც web თარგმნის.
- `SCHOOL_SUSPENDED` (403): სკოლა შეჩერებულია; ეხება ოპერატორსაც, შეჩერებიდან დაბრუნების დროსაც.
- `ROUND_TRANSITION_NOT_AVAILABLE` (409): `→ CLOSED`, სანამ დახურვა P-05-ში დაემატება.

### 8.3 დაშვებული ფინანსური ოპერაციები მდგომარეობის მიხედვით

| ოპერაცია                   | დაშვებულია                                                                        |
| -------------------------- | --------------------------------------------------------------------------------- |
| pledge-ის შექმნა           | FUNDRAISING (და `now` ფანჯარაშია, სკოლა `ACTIVE`-ია და მიმღების `verifiedAt != null`) |
| გადარიცხვის მოთხოვნა       | FUNDRAISING, DISBURSING (ინსტრუქცია და შეხსენება; დანარჩენი პირობები: §9.3)       |
| დონაციის დადასტურება       | FUNDRAISING, DISBURSING, SUSPENDED, CANCELLED (`bankDate`-ის წესი: §7.4)          |
| გაცემა                     | DISBURSING                                                                        |
| გადატანა (გამავალი)        | DISBURSING, CANCELLED                                                             |
| დაბრუნების გეგმა/დასრულება | DISBURSING, CANCELLED                                                             |
| საკომისიო, შესწორება       | ყველა, CLOSED-ის გარდა                                                            |

`CANCELLED` არ ნიშნავს, რომ ფინანსური დამუშავება დასრულდა — თანხა თავდაპირველი პირობებით მუშავდება, სანამ რაუნდი `CLOSED` არ გახდება.

---

## 9. ძირითადი ნაკადები

### 9.1 სკოლის ონბორდინგი

1. `/schools/apply` — საჯარო ფორმა (Turnstile): სკოლა, კოდი, მუნიციპალიტეტი, კონტაქტი, უფლებამოსილების წერილი (PDF/სურათი → PRIVATE bucket). → `SchoolApplication(SUBMITTED)`, ელფოსტა ოპერატორს.
   - წერილი მიიღება, თუ ატვირთვა დასრულებულია, purpose არის `AUTHORIZATION_LETTER` და ფაილი სხვა განაცხადზე მიბმული არ არის; სხვაგვარად 422 `AUTHORIZATION_LETTER_UNUSABLE` (მიზეზი არ ზუსტდება). უცნობი მუნიციპალიტეტი — 422 `MUNICIPALITY_NOT_FOUND`.
   - სტუმარს სესია არ აქვს, ამიტომ ფაილი მისია, თუ მისი `id` იცის: ის შემთხვევითი UUID-ია, რომელსაც presign მხოლოდ ამტვირთველს უბრუნებს. სხვა პასუხში მიუბმელი ფაილის `id` არ უნდა მოხვდეს.
2. ოპერატორი `/operator/applications` — ხედავს წერილს (signed URL), ამტკიცებს ან უარყოფს შენიშვნით.
   - განაცხადი ერთხელ განიხილება; განმეორება — 409 `APPLICATION_ALREADY_REVIEWED`. განაცხადის ყოველი გახსნა ახალ ბმულს გასცემს და აუდიტში იწერება, ამიტომ გვერდი განაცხადს თავისით არ ხსნის.
3. დამტკიცებისას ერთ ტრანზაქციაში: Better Auth organization + `School` (slug სახელიდან იქმნება) + მოწვევა `SCHOOL_ADMIN` როლით კონტაქტის ელფოსტაზე.
   - თუ ამ საიდენტიფიკაციო კოდით სკოლა უკვე არსებობს — 409 `SCHOOL_ALREADY_EXISTS`, და განაცხადი განსახილველი რჩება.
   - მოწვევა 48 საათს მოქმედებს. ბმულის ტოკენი მოწვევის შემთხვევითი `id`-ია.
4. წარმომადგენელი იღებს მოწვევას (`/invite/[token]`) → შედის პაროლით, Google-ით ან magic link-ით.
   - გვერდი სკოლასა და როლს მხოლოდ შესულ მოწვეულს აჩვენებს. „მიღება“ მას წევრად ხდის, სკოლას სესიაში ააქტიურებს და `/school`-ს ხსნის. აუდიტში იწერება `member.join`: ვინ, რომელ სკოლაში და რა როლით გაწევრიანდა.
   - სხვა ელფოსტით შესული ნებისმიერ შემთხვევაში 403 `INVITATION_EMAIL_MISMATCH`-ს იღებს და მოწვევის მდგომარეობას ვერ იგებს. მოწვეული: 409 `INVITATION_ALREADY_ACCEPTED`, 410 `INVITATION_EXPIRED`; უცნობი ან გაუქმებული — 404 `INVITATION_NOT_FOUND`.
5. `/school/settings` — პროფილი და ლოგო; `/school/recipients` — `RecipientEntity` რეკვიზიტები; `/school/members` — ბუღალტრისა და სხვა ადმინის მოწვევა.
6. ოპერატორი სკოლის დეტალში (`/operator/schools`) ხედავს რეკვიზიტებს სრულად და ადასტურებს (`verifiedAt`) — რეკვიზიტის შეცვლა `verifiedAt`-ს აუქმებს. სიაში მონიშნულია სკოლა, რომელსაც დაუდასტურებელი რეკვიზიტი აქვს.

**სკოლის მონაცემების შეცვლა:**

- SCHOOL_ADMIN ცვლის `slug`-ს, `address`-ს, `description`-სა და ლოგოს. `PATCH /school` მხოლოდ გამოგზავნილ ველებს ცვლის; `null` შლის მისამართს ან აღწერას.
- ლოგო მიიღება, თუ ატვირთვა დასრულებულია, purpose არის `SCHOOL_LOGO` და ფაილი ამავე სკოლისაა; სხვაგვარად 422 `SCHOOL_LOGO_UNUSABLE` (მიზეზი არ ზუსტდება).
- `name`, `registryCode` და `municipalityId` უფლებამოსილების წერილით არის გადამოწმებული, ამიტომ მათ მხოლოდ ოპერატორი ასწორებს. `PATCH /operator/schools/:id` მხოლოდ გამოგზავნილ ველებს ცვლის; დაკავებული კოდი — 409 `SCHOOL_ALREADY_EXISTS`, უცნობი მუნიციპალიტეტი — 422 `MUNICIPALITY_NOT_FOUND`. ახალი სახელი organization-შიც იწერება, რადგან მოწვევის წერილი და სკოლის პანელი სახელს იქიდან იღებს.

**რეკვიზიტები** (`RecipientEntity`):

- SCHOOL_ADMIN ამატებს და ცვლის; ბუღალტერი მათ ვერ ხედავს. წაშლა MVP-ში არ არის. `PATCH /school/recipients/:id` მხოლოდ გამოგზავნილ ველებს ცვლის; `null` შლის სახაზინო კოდს.
- `iban` ქართულია (`GE`, 22 სიმბოლო) და მისი საკონტროლო ციფრები მოწმდება; ინახება ჰარების გარეშე. `identificationCode` ორგანიზაციის 9-ნიშნა კოდია (პირადი ნომერი არ მიიღება), `paymentPurposeTemplate` კი `{code}`-ს აუცილებლად შეიცავს. წესი `packages/shared`-შია.
- ნებისმიერი ველის ცვლილება `verifiedAt`-სა და `verifiedById`-ს აცარიელებს და `revision`-ს ზრდის. იმავე მონაცემების ხელახლა შენახვა ცვლილება არ არის: დადასტურება რჩება და აუდიტში არაფერი იწერება.
- ოპერატორი იმას ადასტურებს, რასაც ეკრანზე ხედავდა: `POST /operator/recipients/:id/verify` იღებს `revision`-ს. თუ სკოლამ მონაცემები ამასობაში შეცვალა — 409 `RECIPIENT_CHANGED`, და რეკვიზიტი დაუდასტურებელი რჩება. დადასტურების გამეორება არაფერს ცვლის.

**slug** (`/schools/[slug]`):

- დამტკიცებისას იქმნება სახელის ლათინური ტრანსლიტერაციით (ეროვნული სისტემა, აპოსტროფების გარეშე); თუ დაკავებულია, ბოლოში ემატება რიცხვი (`-2`, `-3` …). სახელის გასწორება slug-ს არ ცვლის.
- ფორმატი: 3–60 სიმბოლო, პატარა ლათინური ასოები, ციფრები და დეფისი. `/schools/`-ის ქვეშ არსებული route-ის სახელი (`apply`) დაუშვებელია. წესი `packages/shared`-შია.
- SCHOOL_ADMIN-ს მისი შეცვლა ნებისმიერ დროს შეუძლია. ყოველი slug `SchoolSlug`-ში რჩება და სხვა სკოლას აღარ მიეცემა (409 `SCHOOL_SLUG_TAKEN`); თვითონ სკოლას ძველის დაბრუნება შეუძლია.
- ძველი მისამართი ახალზე გადამისამართდება: `GET /schools/:slug` ძველ slug-ზეც პოულობს სკოლას და ახლანდელ slug-ს აბრუნებს. გადამისამართება დროებითია (307), რადგან მუდმივს ბრაუზერი იმახსოვრებს და ძველი slug-ის დაბრუნებისას წრე შეიკვრებოდა. slug-ის შეცვლისას revalidate ეხება სკოლის ყველა slug-ის tag-ს.

**წევრები:**

- სკოლის წევრი მხოლოდ მოწვევით ხდება. SCHOOL_ADMIN იწვევს `SCHOOL_ACCOUNTANT`-სა და `SCHOOL_ADMIN`-ს და შეუძლია მოლოდინში მყოფი მოწვევის გაუქმება; გაუქმებული ბმული აღარ მუშაობს.
  - სკოლის წევრს ხელახლა ვერ მოიწვევენ (409 `SCHOOL_MEMBER_EXISTS`), ერთ მისამართზე კი ერთდროულად მხოლოდ ერთი მოქმედი მოწვევაა (409 `INVITATION_ALREADY_PENDING`): ახლისთვის ძველი უნდა გაუქმდეს ან ვადა გაუვიდეს. სიაში ვადაგასული მოწვევა არ ჩანს.
  - ერთი ადამიანი სკოლის წევრი მხოლოდ ერთხელ არის: `member`-ს აქვს უნიკალური ინდექსი (`organizationId`, `userId`). წევრი, რომელსაც მოწვევა მაინც აქვს, მის გახსნასა და მიღებაზე 409 `SCHOOL_MEMBER_EXISTS`-ს იღებს.
- SCHOOL_ADMIN შლის წევრს, საკუთარი თავის ჩათვლით. ბოლო SCHOOL_ADMIN-ის წაშლა აკრძალულია (409 `LAST_SCHOOL_ADMIN`), ერთდროული მოთხოვნების დროსაც: მოწვევა და წაშლა ჯერ organization-ის რიგს კეტავს (`lockMembership`), ამიტომ ერთი სკოლის ცვლილებები რიგრიგობით სრულდება.
- როლის შეცვლა MVP-ში არ არის: წევრი იშლება და ხელახლა იწვევა.
- ოპერატორი იწვევს მხოლოდ `SCHOOL_ADMIN`-ს და აუქმებს მოლოდინში მყოფ მოწვევას: როცა პირველი მოწვევა ვადაგასულია ან არასწორ ელფოსტაზე წავიდა, ან სკოლას ადმინი აღარ ჰყავს. ოპერატორი თვითონ სკოლის წევრი არ ხდება.

### 9.2 რაუნდის მომზადება

1. SCHOOL_ADMIN ქმნის `ScholarshipProgram`-ს და `Round`-ს (`DRAFT`). სკოლას ერთი პროგრამა აქვს: მეორის შექმნას API უარყოფს.
2. ავსებს პირობებს; ფორმა იყენებს `roundTermsSchema`-ს `packages/shared`-დან. მონახაზი ნაწილობრივ შევსებულიც ინახება, სრული სქემა კი `IN_REVIEW`-ზე გადასვლისას მოწმდება.
3. თუ არსებობს წინა რაუნდი ნაშთით, `previousRoundId` ეთითება.
4. `IN_REVIEW` → ოპერატორი → `READY` → თარიღზე `FUNDRAISING`.

პირობების წესები:

- **რედაქტირება** მხოლოდ `DRAFT`-შია შესაძლებელი. პროგრამის ან რაუნდის იმავე მონაცემების ხელახლა შენახვა ცვლილება არ არის და აუდიტში არ იწერება.
- **თარიღები:** `fundraisingStartsAt < fundraisingEndsAt < disbursementDeadline < carryoverDeadline`. `IN_REVIEW`-ზე გადასვლისას შეგროვების დაწყება დღეს ან უფრო გვიანაა.
- **დღეები:** ფორმაში თარიღი მთელი დღეა, `Asia/Tbilisi` დროით. შეგროვება პირველი დღის დასაწყისში იწყება, ყოველი ბოლო ვადა კი თავის დღესაც მოიცავს. JSON-ში თარიღი დღეა (`"2027-01-15"`), ბაზაში კი დაწყება ინახება დღის პირველ მომენტად (00:00), ბოლო ვადა — უკანასკნელად (23:59:59.999); გარდაქმნა `packages/shared/src/day.ts`-შია.
- **მონახაზი:** თარიღებისა და თანხის წესი მონახაზშიც მოქმედებს, მაგრამ მხოლოდ უკვე შევსებულ მეზობელ ველებს შორის.
- **წინა რაუნდი:** `previousRoundId` მხოლოდ იმავე პროგრამის უფრო ადრინდელი რაუნდია (ნაკლები `number`), რომელსაც შემდეგი ჯერ არ აქვს.
- **თანხა:** `minScholarshipNetTetri ≤ goalTetri`.
- **pledge-ის ვადა** ყოველთვის 14 დღეა და სკოლა მას ვერ ცვლის.

### 9.3 დონაცია (pledge)

```
დონორი ──► /donate/[roundId]
  ფორმა: თანხა (ლარი, მიმდინარე წესით მინიმუმის გარეშე), ელფოსტა, საჯარო სახელი (არასავალდებულო, ჩანს „ანონიმური“ ნაგულისხმევად), Turnstile
  ჩანს გადახდამდე: მიმღები (სკოლა/პარტნიორი), გადასახდელი თანხა, საკომისიოს შენიშვნა („ბანკის საკომისიოს წინასწარ ვერ ვადგენთ“), რაუნდის პირობების ბმული
POST /api/v1/rounds/:id/pledges (Idempotency-Key)
  ── ტრანზაქცია: თუ termsLockedAt null → ჩაკეტე; შექმენი Pledge(PENDING, referenceCode, expiresAt)
  ◄── { referenceCode, statusUrl, amountTetri, expiresAt, transferInstructions{ accountHolder, iban, bankName, treasuryCode, purpose: "FSV-7K3Q …" } }
  ელფოსტა დონორს: ინსტრუქცია + სტატუსის ბმული
დონორი ბანკში აკეთებს გადარიცხვას, დანიშნულებაში კოდით
```

- სტუმარი სტატუსს ხედავს `/pledges/[code]?t=<statusToken>`-ზე; ავტორიზებული — `/donor/donations`-ზე.
- უარი: 409 `ROUND_NOT_ACCEPTING_PLEDGES` (სტატუსი ან ფანჯარა, §8.3), 409 `RECIPIENT_NOT_VERIFIED` (იხ. ქვემოთ), 403 `SCHOOL_SUSPENDED` (§9.11), 404 `ROUND_NOT_FOUND` (უცნობი ან ჯერ არასაჯარო რაუნდი). ამ დროს ფორმა აღარ ჩანს.
- **დაუდასტურებელი რეკვიზიტი დონორს არასდროს ეჩვენება.** თუ სკოლამ მიმღების რეკვიზიტები შეგროვების დროს შეცვალა, რაუნდი ახალ pledge-ს არ იღებს, სანამ ოპერატორი მათ არ დაადასტურებს (§9.1); `pledgeAllowed` იმავე წესს მიჰყვება. პასუხი და წერილი იმ რეკვიზიტებს აჩვენებს, რომლებიც pledge-ის ტრანზაქციაში შემოწმდა: ისინი ხელახლა არ იკითხება, ამიტომ ერთდროული ცვლილება მათში ვერ მოხვდება.
  - სტატუსის გვერდი ამ დროსაც აჩვენებს pledge-ს, მის კოდსა და სტატუსს, მაგრამ რეკვიზიტების ადგილას წერია, რომ ისინი მოწმდება. დადასტურების შემდეგ იქ უკვე ახალი რეკვიზიტებია.
- **ინსტრუქცია მხოლოდ მაშინ ჩანს, როცა თანხა მისაღებია.** წესი ერთია სტატუსის გვერდისა და შეხსენებისთვის (§14): `transferBlockOf` `packages/shared`-ში. თუ `PENDING` pledge-ის გადარიცხვა ახლა არ შეიძლება, API `transferInstructions: null`-ს და მიზეზს (`transferBlock`) აბრუნებს, გვერდი კი მიზეზს ხსნის. თუ რამდენიმე მიზეზია, ჩანს ამ სიაში პირველი:
  - `DEADLINE_PASSED`: გადარიცხვის ბოლო დღე (`expiresAt` ან `fundraisingEndsAt`, რომელიც ადრეა) გავიდა. დღეები ედრება, თბილისის დროით, და ბოლო დღეც ითვლება (§7.4). გვერდი pledge-ს ვადაგასულად აჩვენებს, თუნდაც ის ჯერ `PENDING` იყოს;
  - `ROUND_CANCELLED`, `ROUND_SUSPENDED`: რაუნდი გაუქმებული ან შეჩერებულია. ადრე დახურულ (`DISBURSING`) რაუნდში ინსტრუქცია რჩება (§8.2);
  - `SCHOOL_SUSPENDED`: სკოლა შეჩერებულია (§9.11);
  - `RECIPIENT_NOT_VERIFIED`: რეკვიზიტები მოწმდება.
- იგივე `Idempotency-Key` იმავე რაუნდზე იმავე პასუხს აბრუნებს და მეორე წერილს არ აგზავნის; სხვა რაუნდზე — 409 `IDEMPOTENCY_KEY_REUSED`. თუ მიმღების რეკვიზიტები განმეორებისას დაუდასტურებელია, პასუხი 409 `RECIPIENT_NOT_VERIFIED`-ია და pledge უცვლელი რჩება; დადასტურების შემდეგ პასუხში უკვე ახალი რეკვიზიტებია. ფორმა უცვლელ მონაცემს იმავე გასაღებით აგზავნის, შეცვლილს კი — ახლით.
- სტატუსის ტოკენი შემთხვევითი არ არის: ის `Idempotency-Key`-ის HMAC-ია `BETTER_AUTH_SECRET`-იდან მიღებული გასაღებით. ბაზაში მხოლოდ ტოკენის ჰეშია, განმეორებულ მოთხოვნას კი იგივე ბმული უნდა დაუბრუნდეს.
  - ამიტომ `BETTER_AUTH_SECRET`-ის შეცვლის შემდეგ `/me/pledges`-ში ძველი pledge-ების ბმულები აღარ იხსნება (404): ისინი ახალი გასაღებით ითვლება, ბაზაში კი ძველი ტოკენის ჰეშია. პირველ წერილში გაგზავნილი ბმული ისევ მუშაობს.
- `expiresAt` = შექმნა + `pledgeExpiryDays`. რადგან `fundraisingEndsAt`-ის შემდეგ გადარიცხული თანხა არ დასტურდება (§7.4), ინსტრუქცია და წერილი დონორს ამ ორიდან უფრო ადრეულ დღეს აჩვენებს.
- სტატუსის გვერდი: `GET /pledges/:code?t=` არასწორ ტოკენსა და არარსებულ კოდზე ერთნაირ 404 `PLEDGE_NOT_FOUND`-ს აბრუნებს. `t`-ს გარეშე მოთხოვნა ნებისმიერ კოდზე ერთნაირ 400-ს იღებს, ამიტომ არც ის ამხელს pledge-ის არსებობას. პასუხში დონორის ელფოსტა და სახელი არ არის, რეკვიზიტები კი მხოლოდ `PENDING` pledge-ს აქვს. Endpoint საჯაროა, მაგრამ პასუხი `no-store`-ით ბრუნდება; გვერდი არ ინახება, არ ინდექსირდება და თავის მისამართს სხვა გვერდებს არ გადასცემს (`no-referrer`), რადგან მასში ტოკენია.
- `GET /me/pledges` რეკვიზიტებს არ შეიცავს: ყოველ pledge-ს თავისი სტატუსის ბმული (`statusUrl`) ახლავს, რომელსაც მხოლოდ ანგარიშის მფლობელი იღებს. დადასტურებულ pledge-ს მიღებული თანხაც აქვს ledger-იდან (`receivedTetri`, §7.4).
- სტუმრის pledge-ები იმავე (დადასტურებული) ელფოსტით რეგისტრაციისას ავტომატურად ებმება ანგარიშს.
  - მიბმა ხდება მაშინ, როცა მისამართი დადასტურდება: magic link-ით ან Google-ით — მომხმარებლის შექმნისას (`databaseHooks.user.create.after`), პაროლით — წერილის ბმულის გახსნისას ან პაროლის აღდგენისას (`onPasswordReset`). დაუდასტურებელი ანგარიშის მისამართს magic link-იც ადასტურებს. არსებული მომხმარებლის დადასტურებას `databaseHooks.user.update` იჭერს: `before` ხედავს, რომ განახლება `emailVerified: true`-ს წერს, `after` კი აბამს. უკვე დადასტურებული მომხმარებლის სხვა განახლება, მაგალითად 2FA-ს ჩართვა, არაფერს აბამს. სხვა მომხმარებელზე უკვე მიბმული pledge არ გადადის.
  - არსებული ანგარიშის ელფოსტით შექმნილი სტუმრის pledge შესვლისას არ ებმება; ის ბმულით ჩანს.

### 9.4 ჩარიცხვის დადასტურება

1. SCHOOL_ACCOUNTANT `/school/rounds/[id]/pledges?status=PENDING` — ძებნა კოდით. კოდით ძებნა `EXPIRED` pledge-საც პოულობს, რომ დაგვიანებით შემოწმებული ჩარიცხვა არ დაიკარგოს (§7.4).
2. ბანკის ამონაწერში პოულობს ჩარიცხვას, შეჰყავს: მიღებული თანხა, ბანკის თარიღი, ბანკის ტრანზაქციის ID.
3. `LedgerService.confirmDonation` → `DONATION_CONFIRMED`; pledge `CONFIRMED`; ელფოსტა დონორს; საჯარო ჯამის revalidate (`round:<id>` და სკოლის ყოველი `school:<slug>`).

უარი ყოველთვის `409`-ია: `ROUND_NOT_ACCEPTING_CONFIRMATIONS`, `BANK_DATE_AFTER_FUNDRAISING_END`, `PLEDGE_NOT_CONFIRMABLE`, `BANK_DATE_AFTER_PLEDGE_EXPIRY`, `BANK_TRANSACTION_ALREADY_CONFIRMED`. მომავალი `bankDate` `400`-ია. `bankDate` ინახება, როგორც დღის დასაწყისი `Asia/Tbilisi` დროით.

კოდით ძებნა ნაწილობრივ კოდსაც პოულობს და, თუ `status` არ არის მითითებული, ყველა სტატუსს მოიცავს. მიღებული თანხა სიაშიც და დონორის სტატუსის გვერდზეც ledger-იდან მოდის, შესწორებებით (§7.4). ტრანზაქციის ID-ს მხოლოდ ბუღალტერი ხედავს: ის არც დონორის პასუხშია, არც ელფოსტაში, არც აუდიტში, არც ლოგში.

### 9.5 გაცემა

1. რაუნდი `DISBURSING`. სკოლა შიგნით ირჩევს სტიპენდიანტ(ებ)ს — **პლატფორმის გარეთ**.
2. SCHOOL_ACCOUNTANT ქმნის `Disbursement(DRAFT)`: შიდა ნომერი, მიმღების ტიპი, gross/tax/net (ვალიდაცია: `net ≥ minScholarshipNetTetri`, `gross ≤ available`).
3. გადარიცხვის შემდეგ ტვირთავს მტკიცებულებას (ბავშვის მონაცემები დაფარული) → `confirmDisbursement` → `DISBURSEMENT` (+`TAX_WITHHELD`).
4. საჯარო ანგარიშში ჩანს მხოლოდ რაოდენობა და ჯამები (§9.9).

### 9.6 ნაშთის გადატანა

ბუღალტერი `/school/rounds/[id]` → „ნაშთის გადატანა“ → ირჩევს შემდეგ რაუნდს (იმავე პროგრამაში, `previousRoundId` ბმით) → `carryOver` ქმნის `CARRYOVER_OUT`(NEW) და `CARRYOVER_IN`(CARRIED, `sourceRoundId`). ფიზიკური გადარიცხვა არ არის — თანხა იმავე მიმღებთანაა.

### 9.7 დაბრუნება

1. ბუღალტერი ან ოპერატორი → „დაბრუნების გეგმა“ → `RefundService.plan` → `Refund(PLANNED)` ჩანაწერები, ხილული პროცენტით და თანხით თითოეულ pledge-ზე.
2. ელფოსტა დონორებს: „თქვენ დაგიბრუნდებათ X ₾“, ანგარიშის მოთხოვნის ინსტრუქციით (რეკვიზიტებს პლატფორმა არ ინახავს — დონორი პირდაპირ მიმღებს აწვდის, MVP-ში ელფოსტით).
3. თითოეულის შესრულებისას — მტკიცებულება → `completeRefund` → `REFUND`. წარუმატებელი → `FAILED` შენიშვნით (თანხა რჩება `PLANNED`-ის ტოლად რეზერვში, სანამ ხელახლა არ დაიგეგმება).

### 9.8 გამონაკლისები (MVP: ხელით, ოპერატორის კოორდინაციით)

- ვადის შემდეგ ჩარიცხვა (`bankDate` §7.4-ის დღეებზე გვიანაა), კოდის გარეშე ჩარიცხვა, მეორედ ჩარიცხვა, არასწორი თანხა: ბუღალტერი არ ადასტურებს pledge-ს; აფიქსირებს ოპერატორთან; თანხა ბრუნდება ბანკის მეშვეობით პლატფორმის გარეთ. თუ თანხა ledger-ში უკვე შეცდომით აისახა, ოპერატორი `/operator/rounds`-იდან ხსნის რაუნდის ჩანაწერებს და ქმნის `CORRECTION`-ს (§7.4).
- გამონაკლისების სტრუქტურირებული აღრიცხვა (`TransferException` ერთეული) — პილოტის შემდეგ, თუ სიხშირე ამას მოითხოვს.

### 9.9 საჯარო ანგარიში

`GET /api/v1/rounds/:id/report` — ითვლება ledger-იდან (ISR, tag `round:<id>`):

| ხაზი                                                                             | წყარო                                 |
| -------------------------------------------------------------------------------- | ------------------------------------- |
| დადასტურებული შემოწირულობები და დონორების რაოდენობა                              | `DONATION_CONFIRMED` (+CORRECTION)    |
| თანხის მიმღები (რეალური)                                                         | `Round.recipient`                     |
| წინა რაუნდიდან გადმოტანილი                                                       | `CARRYOVER_IN`                        |
| მომდევნო რაუნდში გადატანილი                                                      | `CARRYOVER_OUT`                       |
| დადასტურებულად გაცემული სტიპენდიები (ჯამი; რაოდენობა — თუ ≥ 3, სხვაგვარად „1–2“) | `DISBURSEMENT`                        |
| გადასახადად დაკავებული                                                           | `TAX_WITHHELD`                        |
| საკომისიო და ვინ დაფარა                                                          | `FEE` + `FeeRecord(SEPARATE_FUNDING)` |
| დაბრუნებული / დაგეგმილი დაბრუნება                                                | `REFUND` / `Refund(PLANNED)`          |
| დარჩენილი მიზნობრივი ნაშთი (NEW / CARRIED ცალ-ცალკე)                             | ბალანსები                             |
| მდგომარეობა, ბოლო განახლება                                                      | `Round.status`, `max(recordedAt)`     |

მოლოდინში მყოფი pledge-ების ჯამი **არ** ჩანს „შეგროვებულში“; შეიძლება ჩანდეს ცალკე, მკაფიოდ მონიშნული „დაპირებული, ჯერ დაუდასტურებელი“. `CLOSED`-ზე ანგარიში იყინება `RoundReportSnapshot`-ში.

სტიპენდიანტების რაოდენობის ზღვარი (3) კონფიგურირებადია და ემსახურება PRD-ის მოთხოვნას, რომ მცირე სკოლაში ბავშვი არ იყოს ამოცნობადი.

### 9.10 სკოლის პოსტები

- SCHOOL_ADMIN ქმნის/ასწორებს/მალავს პოსტს: სათაური, ტექსტი (მარტივი; ბმულები ავტომატურად, HTML არა), ≤ 6 ფოტო.
- ფოტო: presigned upload → API ამოწმებს ტიპს/ზომას → `sharp`: EXIF/GPS წაშლა, max 1600px, WebP → PUBLIC bucket.
- ფორმაში გამაფრთხილებელი ტექსტი: „არ გამოაქვეყნოთ ბავშვის სახელი, სახე ან სხვა ამოსაცნობი დეტალი“.
- ნებისმიერ ვიზიტორს შეუძლია „შეტყობინება“ (Turnstile) → `PostFlag` → ოპერატორს ელფოსტა → შეუძლია `HIDDEN_BY_OPERATOR` მიზეზით.

### 9.11 სკოლის შეჩერება

ოპერატორი სკოლას აჩერებს (`SUSPENDED`) და აღადგენს (`ACTIVE`) `/operator/schools`-იდან. ახალი თანხა აღარ მიიღება, უკვე გადარიცხული კი ბოლომდე მუშავდება და საჯაროდ ჩანს.

- **საჯაროდ:** სკოლა არ ჩანს ძებნასა და სიებში (`GET /schools`, მთავარი გვერდი). მისი გვერდი, რაუნდები და ანგარიშები ბმულით იხსნება, შეჩერების შენიშვნით.
- **რაუნდები:** სტატუსი თავისით არ იცვლება, მაგრამ ახალი pledge არ მიიღება (`SCHOOL_SUSPENDED`), ახალი რაუნდი არ იქმნება და არცერთი რაუნდი არ გადადის `IN_REVIEW`, `READY` ან `FUNDRAISING` მდგომარეობაში.
- **სკოლის წევრები** შედიან და ყველაფერს ხედავენ, რასაც მათი როლი ნებას რთავს. ცვლილება შეუძლიათ მხოლოდ დაწყებული ფინანსური საქმის დასასრულებლად: §8.3-ის ოპერაციები (pledge-ის შექმნის გარდა), მათი მტკიცებულების ატვირთვა და რაუნდის გადასვლა `DISBURSING`, `SUSPENDED` ან `CLOSED` მდგომარეობაში, §8.2-ის წესით. პროფილი, რეკვიზიტები, წევრები, პოსტები და რაუნდის პირობები მხოლოდ იკითხება.
- **ოპერატორის** უფლებები არ იცვლება.

`@RequireSchoolRole` შეჩერებული სკოლის ყოველ ცვლილებას ნაგულისხმევად უარყოფს (403, `SCHOOL_SUSPENDED`); ზემოთ ჩამოთვლილი endpoint-ები ცხადად მოინიშნება დაშვებულად (`@AllowWhenSuspended()`, მხოლოდ მეთოდზე). როლი პირველი მოწმდება, ამიტომ უცხო სკოლის შეჩერებას ვერ იგებს.

- ფაილის ატვირთვა ამ guard-ს არ გადის, ამიტომ იმავეს `FilesService` ამოწმებს: შეჩერებული სკოლა ლოგოს ვერ ტვირთავს.
- მოლოდინში მყოფი მოწვევა შეჩერებულ სკოლაშიც მიიღება: მოწვეული ჯერ წევრი არ არის, ოპერატორმა კი უადმინოდ დარჩენილ სკოლას ადმინი შეჩერების დროსაც უნდა დაუბრუნოს.
- შეჩერებისა და აღდგენის გამეორება არაფერს ცვლის და აუდიტშიც მეორედ არ იწერება.
- სკოლის პანელი ყოველ გვერდზე შეჩერების შენიშვნას აჩვენებს (`GET /school`-ის `status`).

---

## 10. ავთენტიფიკაცია და ავტორიზაცია

### 10.1 Better Auth კონფიგურაცია (`apps/api/src/modules/auth`)

- შესვლის გზები: ელფოსტა და პაროლი (მთავარი), Google, magic link.
- Plugins: `magicLink` (წერილი `NotificationsModule`-ით, §14), `organization` (სკოლა; როლები `SCHOOL_ADMIN`, `SCHOOL_ACCOUNTANT`; მოწვევები), `twoFactor` (TOTP; სავალდებულო OPERATOR-ისთვის), Google social provider (მხოლოდ დონორებისთვის რეალურად; ტექნიკურად ყველასთვის).
- Prisma adapter — Better Auth-ის ცხრილები იმავე ბაზაში.
- Magic link ერთჯერადია და 5 წუთს მოქმედებს; ბაზაში მისი ტოკენი ჰეშად ინახება.
- პაროლი (`emailAndPassword`, `password.ts`): 10–128 სიმბოლო, სხვა წესი არ არის; ბაზაში მხოლოდ ჰეშია.
  - სესია მხოლოდ დადასტურებული ელფოსტით იხსნება. დასადასტურებელი ბმული 24 საათს მოქმედებს; დაუდასტურებელ მომხმარებელს სწორი პაროლით შესვლისას ახალი ეგზავნება.
  - რეგისტრაცია და პაროლის აღდგენა არ ამჟღავნებს, აქვს თუ არა მისამართს ანგარიში. არსებული ანგარიშის მფლობელს რეგისტრაციის მცდელობაზე წერილი მისდის.
  - პაროლი მხოლოდ წერილის ბმულით იცვლება (`/reset-password`; ერთჯერადი, 60 წუთი, ტოკენი ბაზაში ჰეშად). ასე აყენებს პაროლს ისიც, ვინც მანამდე magic link-ით ან Google-ით შედიოდა. ახალი პაროლი ყველა სესიას ასრულებს. `/change-password`, `/verify-password` და `/send-verification-email` გამორთულია.
  - ვინც მისამართი პირველმა დაარეგისტრირა, მაგრამ არ დაადასტურა, მფლობელის magic link-ით შესვლის ან პაროლის აღდგენის შემდეგ წვდომას კარგავს: მისი პაროლი და მიბმული ანგარიშები იშლება. პაროლის აღდგენა ელფოსტასაც ადასტურებს (`confirmEmailAfterReset`), Better Auth-ის `databaseHooks`-ის გვერდის ავლით.
  - მიღებული რისკი: თუ მფლობელი სხვის მიერ დაწყებული რეგისტრაციის წერილში დადასტურებას დააჭერს, იმ სხვის პაროლიც ამოქმედდება. ამაზე წერილი აფრთხილებს; პაროლის აღდგენა ასეთ პაროლს ცვლის და სესიებს ასრულებს.
  - ერთ მისამართზე 15 წუთში 10 არასწორი პაროლის შემდეგ პაროლით შესვლა ჩერდება (429 `TOO_MANY_PASSWORD_ATTEMPTS`, `password-attempts.ts`); magic link და Google ისევ მუშაობს. მრიცხველი მეხსიერებაშია, რადგან API ერთი ინსტანსია (ADR 0007). Better Auth-ის საკუთარი ლიმიტი IP-ს ეყრდნობა, რომელსაც არ ვინახავთ.
- `BETTER_AUTH_URL` web-ის origin-ია და არა API-ის: წერილის ბმული და Google-ის callback (`<site>/api/auth/callback/google`) rewrites-ით აღწევს API-მდე. `GOOGLE_*` წყვილის გარეშე Google-ით შესვლა გამორთულია.
- Google-იდან ინახება მხოლოდ ელფოსტა და ანგარიშის იდენტიფიკატორი; სახელი, სურათი და ტოკენები — არა. Google-ს მხოლოდ `openid` და `email` scope-ს ვთხოვთ. სახელს და სურათს არცერთი შესვლა არ ინახავს (`databaseHooks.user.create`), არც შესვლის ბმულის მოთხოვნიდან (`databaseHooks.verification.create`), ხოლო `/link-social` და `/update-user` გამორთულია, რადგან მათით ტოკენის ან სახელის შენახვა მაინც შეიძლებოდა. სესიაში არც IP მისამართი იწერება და არც ბრაუზერის `User-Agent`.
- სკოლის როლებს Better Auth-ში არცერთი უფლება არ აქვს (არც მოწვევა, არც წევრის ან organization-ის შეცვლა), რადგან `/api/auth/organization/*` ჩვენს წესებსა (§9.1) და აუდიტს გვერდს აუვლიდა. წევრებს მხოლოდ ჩვენი endpoint-ები მართავს. მოწვევას `InvitationsService` ჩვენს ტრანზაქციაში წერს, Better Auth-ის ფორმატით.
  - `/organization/leave`, `/organization/list-members`, `/organization/list-invitations` და `/organization/get-full-organization` გამორთულია (`membership.ts`): ისინი უფლებას არ ამოწმებს, მხოლოდ წევრობას. პირველი აუდიტსა და ბოლო ადმინის წესს აუვლიდა გვერდს, დანარჩენი კი წევრების ელფოსტებს ბუღალტერსაც აჩვენებდა.
  - გამორთულია `/organization/get-invitation`, `/organization/list-user-invitations` და `/organization/reject-invitation`-იც: მოწვევას ჩვენი endpoint აჩვენებს, უარყოფა კი აუდიტის გარეშე დარჩებოდა. მოწვევის მიღებას არცერთი მათგანი არ სჭირდება.
- მოწვევას Better Auth-ის `accept-invitation` იღებს, და მხოლოდ მოწვეული, დადასტურებული ელფოსტით (`requireEmailVerificationOnInvitation`). ნახვა ჩვენი endpoint-ია (`GET /invitation`): Better Auth-ის `get-invitation` ოპერატორის მოწვევას არ აჩვენებდა, რადგან ოპერატორი სკოლის წევრი არ არის, და ვადაგასულს მიღებულისგან არ არჩევდა.
  - მიღების აუდიტის ჩანაწერი (`member.join`, `audit-acceptance.ts`) იმავე ტრანზაქციაში იწერება, რომელშიც Better Auth წევრს ქმნის. მოწვევის საკუთარი hook-ები ტრანზაქციის გარეთ სრულდება, ამიტომ ჩანაწერს `databaseHooks.session.update.before` წერს: Better Auth წევრის შექმნისთანავე, იმავე ტრანზაქციაში ააქტიურებს სკოლას. თუ ჩანაწერი ვერ შეინახა, წევრობაც უქმდება და მოწვევა ისევ მისაღებია. მოწვევის `id` ჩანაწერში არ ხვდება, რადგან ის ბმულის ტოკენია.
- აქტიური organization: მიღებისას ხდება ახალი სკოლა; შესვლისას — ერთადერთი სკოლა, თუ მომხმარებელი მხოლოდ ერთის წევრია (`databaseHooks.session.create`). დანარჩენ შემთხვევაში სკოლას თვითონ ირჩევს (`set-active`, მხოლოდ წევრისთვის).
- `user.platformRole` დამატებითი ველი (`OPERATOR` | null) — ოპერატორს მხოლოდ CLI ბრძანება ნიშნავს (`pnpm --filter api cli operator:grant <email>`, იხ. `README.md`), UI-დან ან HTTP-ით არა.
- ოპერატორის 2FA (`two-factor.ts`): `twoFactor` plugin მეორე ფაქტორს მხოლოდ პაროლით შესვლისას ითხოვს, magic link და Google კი მაშინვე სრულ სესიას იძლევა. ამიტომ დადასტურება სესიაზე იწერება (`session.twoFactorVerified`) და მას guard ამოწმებს (§10.2). პაროლით შესვლისას კოდს თვითონ `/login` ითხოვს, ხოლო 2FA-ის ჩართვას, თუ მომხმარებელს პაროლი აქვს, ისიც სჭირდება.
  - დადასტურება მხოლოდ იმ სესიას ეხება, რომელშიც კოდი შეიყვანეს. კოდი აპიდანაა (TOTP) ან ერთჯერადი სარეზერვო კოდია; საიდუმლო და სარეზერვო კოდები ბაზაში დაშიფრულია.
  - ზედიზედ 10 არასწორი კოდის შემდეგ შემოწმება 15 წუთით ჩერდება ყველა სესიაში (429 `ACCOUNT_TEMPORARILY_LOCKED`). Better Auth-ის საკუთარი ზღვარი ღია სესიაზე არ მოქმედებს.
  - `/two-factor/get-totp-uri`, `/two-factor/generate-backup-codes` და `/two-factor/disable` გამორთულია: ისინი ნებისმიერ სესიას ენდობა, ანუ მხოლოდ ელფოსტაზე წვდომით 2FA-ს გვერდი აევლებოდა. 2FA-ის გადაყენება (მაგ. ტელეფონის დაკარგვისას, როცა სარეზერვო კოდებიც აღარ არის) ჯერ მხოლოდ ბაზიდან შეიძლება.
- სესია: cookie, `httpOnly`, `Secure`, `SameSite=Lax`, 30 დღე დონორისთვის; სკოლის/ოპერატორის როლით — 12 საათი უმოქმედობის შემდეგ.
  - Better Auth-ის `expiresIn` ყველასთვის ერთია (30 დღე), ამიტომ 12-საათიან ვადას Better Auth-ის `hooks.before` ამოწმებს (`create-auth.ts`) `session.updatedAt`-ით და ვადაგასულ სესიას შლის. მხოლოდ guard-ში შემოწმება არ იკმარებდა: `/api/auth/get-session` სესიას guard-ის გარეშე განაახლებდა.
  - აქტივობა `updatedAt`-ში მაქსიმუმ 5 წუთში ერთხელ იწერება (`updateAge`), ამიტომ სესია შეიძლება 12 საათზე 5 წუთით ადრე დასრულდეს, გვიან კი არასდროს.
  - შეზღუდვა ეხება ყველას, ვინც ოპერატორია ან რომელიმე სკოლის წევრია, აქტიური organization-ის მიუხედავად.
- საჯარო თვითრეგისტრაცია ქმნის მხოლოდ დონორის ანგარიშს. სკოლის როლი მხოლოდ მოწვევით (ვინ ვის იწვევს — §9.1).

### 10.2 NestJS guards

```ts
@Public()                         // ავტორიზაციის გარეშე
@OptionalSession()                // სტუმარიც და შესულიც; ვინ არის — @CurrentVisitor()
@RequirePlatformRole('OPERATOR')
@RequireSchoolRole('SCHOOL_ADMIN', 'SCHOOL_ACCOUNTANT')     // აქტიური organization-ის წევრი ერთ-ერთი როლით
@CurrentUser()  @CurrentSchool()  // პარამეტრები: შესული მომხმარებელი და აქტიური სკოლა
```

- დეკორატორის გარეშე endpoint სესიას მოითხოვს: გლობალური `SessionGuard` უსესიოს 401 `UNAUTHORIZED`-ს უბრუნებს. ის `modules/auth`-შია, რადგან `AuthService` სჭირდება და `common/` მოდულზე ვერ იქნება დამოკიდებული; დანარჩენი guard-ები `common/guards`-შია.
- არასაკმარისი როლი, აქტიური organization-ის არქონა ან შეწყვეტილი წევრობა → 403 `FORBIDDEN`. წევრობა ყოველ მოთხოვნაზე ბაზიდან იკითხება, ამიტომ წაშლილი წევრი წვდომას მაშინვე კარგავს.
- `@RequirePlatformRole('OPERATOR')` დამატებით ითხოვს, რომ მომხმარებელს 2FA ჩართული ჰქონდეს და მიმდინარე სესიაში დადასტურებული; სხვაგვარად 403 `TWO_FACTOR_REQUIRED`. როლი პირველი მოწმდება, ამიტომ არა-ოპერატორი ყოველთვის `FORBIDDEN`-ს იღებს.
- სკოლა მხოლოდ სესიის აქტიური organization-იდან მოდის (`@CurrentSchool()`), არასდროს body-დან ან პარამეტრიდან.
- სხვა სკოლის რესურსი → 404 `NOT_FOUND`, ზუსტად ისე, როგორც არარსებული: service-ები `where: { id, schoolId }`-ით ეძებენ და პასუხი რესურსის არსებობას არ ამჟღავნებს.

ყოველი სკოლის რესურსზე წვდომა მოწმდება `resource.schoolId === session.activeOrganization.schoolId` — ერთი სკოლა ვერ ხედავს მეორის მონაცემებს (ინტეგრაციული ტესტი სავალდებულოა).

### 10.3 უფლებების მატრიცა

| მოქმედება                                           | Guest    | DONOR | SCHOOL_ADMIN    | SCHOOL_ACCOUNTANT       | OPERATOR                           |
| --------------------------------------------------- | -------- | ----- | --------------- | ----------------------- | ---------------------------------- |
| კატალოგი, საჯარო ანგარიში, პოსტები                  | ✓        | ✓     | ✓               | ✓                       | ✓                                  |
| pledge-ის შექმნა                                    | ✓        | ✓     | ✓               | ✓                       | ✓                                  |
| საკუთარი დონაციების ისტორია                         | (ბმულით) | ✓     |                 |                         |                                    |
| სკოლის განაცხადი / შეთავაზება                       | ✓        | ✓     |                 |                         |                                    |
| სკოლის პროფილი (slug, მისამართი, აღწერა, ლოგო)      |          |       | ✓               |                         |                                    |
| სკოლის სახელი, საიდენტიფიკაციო კოდი, მუნიციპალიტეტი |          |       |                 |                         | ✓                                  |
| წევრის მოწვევა და მოწვევის გაუქმება                 |          |       | ✓               |                         | ✓ (იწვევს მხოლოდ `SCHOOL_ADMIN`-ს) |
| წევრის წაშლა                                        |          |       | ✓               |                         |                                    |
| სკოლის შეჩერება/აღდგენა                             |          |       |                 |                         | ✓                                  |
| რეკვიზიტები (რედაქტირება)                           |          |       | ✓               |                         |                                    |
| რეკვიზიტების ვერიფიკაცია                            |          |       |                 |                         | ✓                                  |
| რაუნდის შექმნა/რედაქტირება/გაგზავნა                 |          |       | ✓               |                         |                                    |
| შეგროვების ადრე დახურვა                             |          |       | ✓               |                         |                                    |
| რაუნდის დამტკიცება/უარყოფა/შეჩერება/გაუქმება        |          |       | შეჩერება        |                         | ✓                                  |
| pledge-ების ნახვა (დონორის ელფოსტით)                |          |       |                 | ✓                       | ✓                                  |
| ჩარიცხვის დადასტურება                               |          |       |                 | ✓                       |                                    |
| გაცემა, გადატანა, დაბრუნება, საკომისიო              |          |       |                 | ✓                       |                                    |
| შესწორება (`CORRECTION`)                            |          |       |                 |                         | ✓                                  |
| პოსტები                                             |          |       | ✓               |                         | დამალვა                            |
| აუდიტის ჟურნალი                                     |          |       | საკუთარი სკოლის | საკუთარი სკოლის         | ✓                                  |

შეჩერებულ სკოლაში წევრების უფლებები იზღუდება (§9.11).

SCHOOL_ADMIN დონორების ელფოსტებს **ვერ** ხედავს — მხოლოდ ბუღალტერი (შეჯერებისთვის) და ოპერატორი.

---

## 11. API

### 11.1 კონვენციები

- REST, prefix `/api/v1`; Better Auth — `/api/auth/*`.
- ყველა DTO = `createZodDto(schema)` `packages/shared`-დან; პასუხებიც Zod სქემით აღიწერება (OpenAPI-ში სწორი ტიპებისთვის).
- თანხა JSON-ში — **string** (`"50000"` თეთრი), რადგან `BigInt` JSON-ში არ სერიალიზდება; `packages/shared/money` გარდაქმნის.
- შეცდომის ფორმატი (RFC 9457-ის მსგავსი): `{ type, title, status, code, detail?, errors? }`; `code` — სტაბილური სტრიქონი (`ROUND_NOT_ACCEPTING_PLEDGES`), რომელსაც web `ka.json`-ში თარგმნის.
- პაგინაცია: cursor (`?cursor=&limit=`), პასუხი — `{ items, nextCursor }`. `nextCursor` შემდეგი გვერდის პირველი ჩანაწერია და არა ამ გვერდის ბოლო: ბოლო შეიძლება ამასობაში ფილტრიდან გავიდეს და მაშინ ერთი ჩანაწერი გამოგვრჩებოდა.
- ფინანსური POST-ები მოითხოვენ `Idempotency-Key` header-ს.
- Turnstile-ით დაცული POST-ები მოითხოვენ `X-Turnstile-Token` header-ს (`@RequireTurnstile()`, §15).
- ყველა პასუხი, რომელიც `@Public()` endpoint-იდან არ მოდის, უარის ჩათვლით, `Cache-Control: no-store`-ით ბრუნდება (`SessionGuard`), რომ პირადი მონაცემი ბრაუზერსა და proxy-ს არ შეენახა.
- OpenAPI: `GET /api/v1/openapi.json`; `pnpm gen:api` → `packages/api-client` (orval, TanStack Query hooks + Zod).

### 11.2 Endpoints (MVP)

**საჯარო**

```
GET   /municipalities
GET   /schools?q=&municipalityId=&cursor=  # შეჩერებული სკოლების გარეშე
GET   /schools/:slug                       # პროფილი + აქტიური რაუნდები; ძველი slug-ითაც
GET   /schools/:slug/posts
GET   /rounds/:id                          # პირობები + დადასტურებული თანხა (confirmedTetri) ledger-იდან
GET   /rounds/:id/report
POST  /rounds/:id/pledges                  # Turnstile, Idempotency-Key
GET   /pledges/:code?t=token               # სტუმრის სტატუსი
POST  /school-applications                 # Turnstile
POST  /school-suggestions                  # Turnstile; 204
POST  /posts/:id/flags                     # Turnstile
POST  /files/presign                       # მხოლოდ განაცხადის წერილისთვის (Turnstile) ან ავტორიზებულისთვის
POST  /files/:id/complete                  # presign-ის uploadToken-ით
```

**დონორი**

```
GET   /me/pledges
```

**შესული მომხმარებელი**

```
GET   /invitation?token=             # სკოლა და როლი, მხოლოდ მოწვეულს; ტოკენი query-შია, რომ ლოგში არ მოხვდეს
```

**სკოლა** (აქტიური organization-ის კონტექსტში)

```
GET/PATCH  /school
GET   /school/members  ·  DELETE /school/members/:id
POST  /school/invitations  ·  DELETE /school/invitations/:id
GET/POST /school/recipients  ·  PATCH /school/recipients/:id
GET/POST /school/programs  ·  PATCH /school/programs/:id    # GET ორივე როლს, ცვლილება მხოლოდ ადმინს
GET/POST /school/rounds  ·  PATCH /school/rounds/:id        # იგივე; მხოლოდ DRAFT
POST /school/rounds/:id/transitions {to, reason?}
GET   /school/rounds/:id/pledges?status=&code=&cursor=&limit=   # მხოლოდ ბუღალტერს; ახალი პირველი; ნაგულისხმევად PENDING, კოდით კი ყველა სტატუსი
POST  /school/pledges/:id/confirm {receivedTetri, bankDate, bankTransactionRef}   # მხოლოდ ბუღალტერს; Idempotency-Key
GET/POST /school/rounds/:id/disbursements  ·  PATCH /school/disbursements/:id  ·  POST /school/disbursements/:id/confirm
POST  /school/rounds/:id/carryover {toRoundId}
POST  /school/rounds/:id/refund-plan  ·  POST /school/refunds/:id/complete  ·  POST /school/refunds/:id/fail
POST  /school/rounds/:id/fees
GET/POST/PATCH/DELETE /school/posts
GET   /school/audit-log
```

**ოპერატორი**

```
GET   /operator/applications?status=  ·  GET /operator/applications/:id   # დეტალი: კონტაქტი და წერილის signed URL
POST  /operator/applications/:id/approve  ·  POST /operator/applications/:id/reject {reviewNote}
GET   /operator/schools?status=  ·  GET/PATCH /operator/schools/:id   # დეტალი: წევრები, მოწვევები, რეკვიზიტები
POST  /operator/schools/:id/suspend|reactivate
POST  /operator/schools/:id/invitations  ·  DELETE /operator/schools/:id/invitations/:invitationId
POST  /operator/recipients/:id/verify {revision}
GET   /operator/rounds?status=&cursor=&limit=   # ნაგულისხმევად IN_REVIEW; სრული პირობებით და IBAN-ის გარეშე, დეტალის endpoint არ არის
POST  /operator/rounds/:id/transitions {to, reason?}
GET   /operator/rounds/:id/ledger?cursor=&limit=   # რაუნდის ჩანაწერები, ახალი პირველი; pledge-ის კოდითა და შესწორებული თანხით (correctedTetri), დონორის ელფოსტის გარეშე
POST  /operator/ledger/:entryId/corrections {amountTetri, correctedTetri, reason}   # Idempotency-Key; correctedTetri: ნანახი თანხა, სხვაობისას 409 LEDGER_ENTRY_CHANGED (§7.4)
GET   /operator/flags  ·  POST /operator/posts/:id/hide|unhide
GET   /operator/suggestions?cursor=&limit=   # ახალი პირველი; ყველა ველით, დეტალის endpoint არ არის
GET   /operator/audit-log
```

**შიდა**

```
POST  /internal/jobs/tick            # X-Job-Secret
GET   /health
```

---

## 12. Frontend

### 12.1 Routes

| Route                               | რენდერი             | აღწერა                                                                                                                    |
| ----------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `/`                                 | ISR                 | შესავალი, აქტიური რაუნდები, როგორ მუშაობს                                                                                 |
| `/schools`                          | SSR (search params) | ძებნა + მუნიციპალიტეტის ფილტრი                                                                                            |
| `/schools/[slug]`                   | ISR                 | სკოლა, პროგრამა, რაუნდები, პოსტები; ძველი slug გადამისამართდება                                                           |
| `/rounds/[id]`                      | ISR                 | პირობები, მიმღები, პროგრესი, CTA                                                                                          |
| `/rounds/[id]/report`               | ISR                 | ფინანსური ანგარიში                                                                                                        |
| `/donate/[roundId]`                 | ISR + client ფორმა  | pledge ფორმა → ინსტრუქცია                                                                                                 |
| `/pledges/[code]`                   | dynamic             | სტუმრის სტატუსი                                                                                                           |
| `/schools/apply`, `/suggest-school` | client              | ფორმები                                                                                                                   |
| `/login`, `/invite/[token]`         | client              | Better Auth                                                                                                               |
| `/register`, `/forgot-password`, `/reset-password` | client | Better Auth: ანგარიშის შექმნა და პაროლის დაყენება                                                                          |
| `/donor/donations`                  | client              | ისტორია                                                                                                                   |
| `/school/…`                         | client              | dashboard, settings, members, recipients, rounds, pledges, disbursements, refunds, posts, audit                           |
| `/operator/two-factor`              | client              | 2FA-ის ჩართვა და კოდის შეყვანა; აქ გადადის ოპერატორი, როცა API `TWO_FACTOR_REQUIRED`-ს აბრუნებს (`OperatorQueryProvider`) |
| `/operator/…`                       | client              | applications, schools, rounds review, flags, suggestions, audit                                                           |
| `/about`, `/privacy`, `/terms`      | static              | პროექტის აღწერა და იურიდიული ტექსტები (იხ. ქვემოთ)                                                                        |

`src/proxy.ts` (Next.js-ის ყოფილი middleware): `/school/*`, `/operator/*`, `/donor/*` სესიის cookie-ის გარეშე გადადის `/login?callbackURL=…`-ზე. ის მხოლოდ cookie-ის არსებობას ამოწმებს და API-ს არ მიმართავს; სესიისა და როლის საბოლოო შემოწმება ყოველთვის API-შია.

`/school`-ის ჩარჩო (`SchoolFrame`) გვერდს მხოლოდ მაშინ აჩვენებს, როცა სესიას აქტიური სკოლა აქვს; სხვაგვარად სკოლის არჩევას სთავაზობს. სკოლის შეცვლისას გვერდის query cache იცლება.

სტატიკური გვერდების ტექსტი:

- `/about` ეყრდნობა PRD-სა და ADR 0001-ს: თანხა პირდაპირ მიმღებთან მიდის, პლატფორმა მას არ ფლობს, ყოველი დადასტურებული ლარი საჯაროდ აღირიცხება.
- `/privacy` და `/terms` საბოლოო ტექსტამდე აჩვენებს დროებითს: თავში მკაფიო შენიშვნა, რომ ტექსტი დროებითია, შემდეგ მოკლედ მხოლოდ ის, რასაც სისტემა რეალურად აკეთებს (რა მონაცემი ინახება და ვინ ხედავს — §15; ბავშვის მონაცემი არ ინახება; პლატფორმა თანხას არ ფლობს). დამუშავების სამართლებრივ საფუძველსა და შენახვის ვადებზე დროებითი ტექსტი არაფერს ამტკიცებს.
- სანამ პირველი რაუნდი გაიხსნება, `/about` და `/terms` თავშივე ამბობს, რომ რაუნდი ჯერ არ არის და ტექსტი აღწერს, როგორ იმუშავებს დაფინანსება (`legal.noRound`). პირველი რაუნდის გახსნისას ეს წინადადება იშლება.
- `/privacy`-ისა და `/terms`-ის საბოლოო ტექსტი პირველი რაუნდის გახსნამდე უნდა გამოქვეყნდეს.

### 12.2 პრინციპები

- Server Components საჯაროდ; მონაცემი `fetch`-ით API-დან `next: { tags: [...] }`-ით.
- **revalidate:** ISR გვერდი ინახება მანამ, სანამ მის tag-ს API არ გააუქმებს. commit-ის შემდეგ დომენის მოვლენაზე `RevalidationService` (`apps/api/src/common/revalidation/`) აგზავნის `POST /api/revalidate {tags}`-ს, `Authorization: Bearer <WEB_REVALIDATE_SECRET>`-ით. Tag უქმდება მაშინვე (`{ expire: 0 }`): შემდეგი ვიზიტორი ძველ გვერდს აღარ ხედავს. შეცდომა მხოლოდ ილოგება და არ მეორდება, ამიტომ სკოლისა და რაუნდის გვერდებს დროის ზღვარიც აქვს, 3600 წამი: ამის შემდეგ პირველი ვიზიტორი ძველ გვერდს კიდევ ერთხელ ხედავს, მისი ვიზიტი კი გვერდს ფონურად აახლებს, ამიტომ წაშლილი ტექსტი საჯაროდ სამუდამოდ არ რჩება. Tag-ის სახელები `packages/shared`-შია (`cacheTags`).
- რაუნდის ყოველი გადასვლა (`round.transitioned`) აახლებს რაუნდისა და მისი სკოლის გვერდებს, სკოლისას — ყველა მისამართზე. პირველი pledge (`round.termsLocked`) აახლებს რაუნდის გვერდს, რომ პირობების გაყინვა გამოჩნდეს.
- სკოლის გვერდს აახლებს `school.updated` (პროფილის ან რეკვიზიტების შეცვლა, რეკვიზიტების დადასტურება, ოპერატორის გასწორება, შეჩერება და აღდგენა), `program.updated` (პროგრამის შეცვლა) და `application.approved`: ახალი სკოლის მისამართი შეიძლება უკვე შენახული იყოს 404-ად. ყოველი მათგანი სკოლის რაუნდების გვერდებსაც აახლებს: იქ სკოლის სახელი, პროგრამის ტექსტები, მიმღები, გამცემი და შეჩერების შენიშვნა ჩანს.
- მთავარი გვერდი სკოლების სიას ყოველ 60 წამში ერთხელ აახლებს. build-ს გაშვებული API არ სჭირდება: თუ ის მიუწვდომელია, სკოლების განყოფილება პირველ განახლებამდე არ ჩანს.
- პანელები: orval hooks + TanStack Query; ფორმები: shadcn `<Field>` (`<Form>` ამ სტილში აღარ არის) + react-hook-form + `zodResolver(sharedSchema)`.
- ტექსტები: `useTranslations()`; API შეცდომის `code` → `errors.<code>`.
- თანხა: `formatGel(tetri)` — ქართული ფორმატი (`12 345,67 ₾`) `Intl`-ის გარეშე, რადგან Chrome-ს `ka` ლოკალის რიცხვების მონაცემები არ აქვს და `Intl.NumberFormat('ka-GE')` ბრაუზერის ენაზე გადადის; შეყვანა ლარში → `parseGelToTetri` (`packages/shared/money`).
- Mobile-first, WCAG AA (ფერის კონტრასტი, keyboard navigation, label-ები, `aria-live` სტატუსებზე).
- დიზაინი: ყოველი გვერდი [`docs/design/`](design/README.md)-ის მიხედვით კეთდება. იქ არის ეკრანები, ქართული ტექსტები, კომპონენტების ზომები და ცხრილი „ეკრანი → route → ticket“. თუ ეკრანი და ეს დოკუმენტი ერთმანეთს არ ემთხვევა, ჯერ კითხვა დაისმის.

### 12.3 თემა და ლოგო

- ფერის მნიშვნელობა ერთადერთ ადგილას წერია: პალიტრა `apps/web/src/app/globals.css`-ის დასაწყისში (`--beet`, `--leaf` …). როლები (`--primary`, `--border` …) პალიტრაზე მიუთითებს, კომპონენტები კი მხოლოდ როლებს იყენებს Tailwind კლასებით (`bg-primary`). ფერის გლობალურად შესაცვლელად იცვლება ერთი ხაზი პალიტრაში.
- `apps/web/src`-ში პირდაპირ ჩაწერილ ფერს (hex, `rgb()`, `bg-red-500`) ESLint კრძალავს.
- `theme.spec.ts` ამოწმებს ტექსტის კონტრასტს (WCAG AA) და იმას, რომ ბრაუზერის ხატულა თემის ფერს ემთხვევა.
- CSS ცვლადებს ვერ კითხულობს ხატულები (`icon.svg`, `apple-icon.png`, `favicon.ico`) და ელფოსტის შაბლონები (`apps/api/src/modules/notifications/templates/palette.ts` და `logo.png`): ფერის შეცვლისას ისინი ცალკე ახლდება. წერილების ფერებისა და ლოგოს დამთხვევას API-ის ტესტი ამოწმებს.
- მწვანე (`confirmed`) ნიშნავს მხოლოდ „დადასტურებულია“ ან „დასრულებულია“ და ღილაკზე არ გამოიყენება. მუქი თემა არ გვაქვს.
- ფონტი Google Sans (`next/font`), რადგან ქართულს, ლათინურს და ₾-ს ერთი ოჯახი ფარავს.
- ლოგო: `LogoMark` (`src/components/logo.tsx`), ფერს თემიდან იღებს.

---

## 13. ფაილები

| Bucket    | შინაარსი                                                           | წვდომა                                            |
| --------- | ------------------------------------------------------------------ | ------------------------------------------------- |
| `public`  | სკოლის ლოგო, პოსტის ფოტოები (დამუშავებული)                         | საჯარო URL (CDN)                                  |
| `private` | უფლებამოსილების წერილი, გაცემის/დაბრუნების/საკომისიოს მტკიცებულება | მხოლოდ API-ით, როლის შემოწმებით → signed URL 5 წთ |

ატვირთვის ნაკადი:

1. `POST /files/presign {purpose, mimeType, size}` → API ამოწმებს უფლებას/ტიპს/ზომას და აბრუნებს `{id, uploadUrl, uploadToken}`-ს.
2. ბრაუზერი ფაილს პირდაპირ საცავში აგზავნის: PUT `uploadUrl`-ზე, 15 წუთის განმავლობაში. ბმული მხოლოდ `private` bucket-ის `incoming/<id>` key-ზე წერს (purpose-ის მიუხედავად, რადგან შეუმოწმებელი ფაილი საჯარო არ უნდა იყოს) და ხელმოწერა მოიცავს ზომასა და `Content-Type`-ს.
3. `POST /files/:id/complete {uploadToken}` → API ამოწმებს magic bytes-ს, სურათს `sharp`-ით ხელახლა აკოდირებს (ორიენტაცია სრულდება, მეტამონაცემები იშლება), წერს purpose-ის bucket-ის საბოლოო key-ზე, ქმნის `FileObject`-ს და შლის `incoming/`-ის ობიექტს. გამეორება უსაფრთხოა: იგივე პასუხი ბრუნდება. თუ შიგთავსი არ მიიღება (`FILE_CONTENT_INVALID`, `FILE_TOO_LARGE`), `incoming/`-ის ობიექტი მაშინვე იშლება.

- **purpose-ების ცხრილი** (bucket, ტიპები, ზომა, ვინ ტვირთავს) `packages/shared/src/files.ts`-შია. სურათი: JPEG, PNG, WebP; სურათიც და PDF-იც ≤ 10 MB. სურათი 64 მეგაპიქსელზე მეტი არ მიიღება, რადგან პატარა ფაილი მეხსიერებაში შეიძლება უზარმაზარ სურათად გაიშალოს.
- **`uploadToken`** (`upload-token.ts`) ხელმოწერილია, 1 საათს მოქმედებს და შეიცავს presign-ისას შემოწმებულ მონაცემს (purpose, ტიპი, სკოლა, ამტვირთველი), ამიტომ დაუსრულებელი ატვირთვა ბაზაში არ ინახება. ის ამტკიცებს, რომ ფაილს ასრულებს ის, ვინც დაიწყო. სკოლის ფაილზე complete დამატებით ამოწმებს სესიის აქტიურ სკოლასა და როლს.
- საბოლოო key-ზე იწერება უკვე შემოწმებული ბაიტები და არა `CopyObject`: ატვირთვის ბმული ჯერ კიდევ მოქმედებს და შემოწმებასა და კოპირებას შორის ობიექტი შეიძლებოდა შეცვლილიყო.
- **შეცდომები:** `FILE_TYPE_NOT_ALLOWED`, `FILE_TOO_LARGE`, `FILE_CONTENT_INVALID` (422), `FILE_NOT_UPLOADED` (409), `UPLOAD_TOKEN_INVALID` (403); უცნობი purpose — `VALIDATION_FAILED` (400).
- **Private ფაილის ნახვა:** `FilesService.getPrivateUrl(fileId, actor)` აბრუნებს 5-წუთიან ბმულს და წერს აუდიტში. უფლებას ამოწმებს ის endpoint, რომელიც მას იძახებს.
- **Web:** ველი `<FileUpload>` (`src/features/files/`) სამივე ნაბიჯს ფაილის არჩევისთანავე ასრულებს. სტუმრის ფორმაში presign-სა და გაგზავნას Turnstile-ის სხვადასხვა ტოკენი სჭირდება: `useTurnstile()` თითოეულს ახალს აძლევს და, თუ ტოკენი ჯერ არ არის, ელოდება.
- დაუსრულებელი `incoming/` ფაილები იშლება jobs tick-ით (24სთ).

`StorageService` ერთი S3 ადაპტერია; Supabase Storage / MinIO — მხოლოდ `.env` განსხვავება. ლოკალურ bucket-ებს `docker-compose.yml` ქმნის.

---

## 14. შეტყობინებები (ელფოსტა)

`NotificationsModule` უსმენს დომენის მოვლენებს; შაბლონები React Email-ით, ქართულად.

- **ტრანსპორტი** env-ით ირჩევა: თუ `RESEND_API_KEY` მითითებულია, წერილი Resend-ის HTTP API-ით იგზავნება, სხვა შემთხვევაში — SMTP-ით `SMTP_URL`-ზე (ლოკალურად Mailpit). თუ არცერთი არ არის მითითებული, API არ ირთვება. Staging-სა და production-ზე ყოველთვის Resend-ის HTTP API გამოიყენება, რადგან Render Free გამავალ SMTP პორტებს ბლოკავს (§18.1).
- **ტექსტი**, წერილის თემის (subject) ჩათვლით, `notifications` მოდულის შაბლონებში წერია; service-ები შაბლონს მხოლოდ მონაცემს აწვდიან.
- **გაგზავნა** მხოლოდ `MailService.send({ to, template, props })`-ით ხდება. ის შეცდომას არ ისვრის: წარუმატებელი გაგზავნა მხოლოდ ილოგება, მიმღების ჰეშით და მხოლოდ შეცდომის კოდებით; `props` და შეცდომის ტექსტი არ იწერება, რადგან სერვერმა მასში შეიძლება წერილის ნაწილი გაიმეოროს. განმეორებით გაგზავნა MVP-ში არ არის.
- **ლოგო** წერილს თან ერთვის (`cid:`), ამიტომ წერილი საიტის მისამართზე არ არის დამოკიდებული.
- **გარე რესურსი** (ფონტი, სურათი) წერილში არ იტვირთება, რადგან ის მესამე მხარეს წერილის გახსნას შეატყობინებდა; Google Sans მხოლოდ მაშინ ჩანს, თუ მოწყობილობას უკვე აქვს.

| მოვლენა                                                       | მიმღები                                                                                                                                                   |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| magic link, ელფოსტის დადასტურება, პაროლის აღდგენა, მოწვევა                                           | მომხმარებელი                                                                                                                                              |
| `pledge.created` — გადარიცხვის ინსტრუქცია + სტატუსის ბმული    | დონორი                                                                                                                                                    |
| `donation.confirmed` (ცხადად: „ეს არ არის ფორმალური ქვითარი“) | დონორი                                                                                                                                                    |
| `round.closed` — საბოლოო ანგარიშის ბმული                      | რაუნდის დონორები                                                                                                                                          |
| `refund.planned`, `refund.completed`                          | შესაბამისი დონორი                                                                                                                                         |
| `pledge.expiring` (1 დღით ადრე, ერთხელ) — კოდი, თანხა, ვადა და გადარიცხვის ინსტრუქცია. სტატუსის ბმული არ არის, რადგან ბაზაში ტოკენის მხოლოდ ჰეშია; წერილი ამბობს, რომ ბმული პირველ წერილშია | დონორი |
| `application.submitted`, `round.submitted`, `post.flagged`    | ყველა ოპერატორი (`platformRole = OPERATOR`), თითოეულს ცალკე წერილი; `application.submitted`-ის წერილში მხოლოდ პანელის ბმულია, განაცხადის მონაცემის გარეშე |
| `application.approved/rejected`, `round.approved/rejected`    | სკოლის კონტაქტი / SCHOOL_ADMIN; `application.rejected`-ის წერილში ოპერატორის შენიშვნაა, დამტკიცებისას კი მოწვევა ცალკე წერილად მიდის; `round.rejected` რაუნდის ყოველ დაბრუნებაზე იგზავნება (`→ DRAFT`), `reviewNote`-ით                      |

**`pledge.expiring` გადარიცხვას ითხოვს**, ამიტომ მხოლოდ მაშინ იგზავნება, როცა ეს თანხა მისაღები და დასადასტურებელია (იგივე წესი აქვს ინსტრუქციას, §9.3). წესი წაკითხულ მონაცემებზე კიდევ ერთხელ მოწმდება, სანამ pledge შეხსენებულად მოინიშნება, რადგან რეკვიზიტები ან სტატუსი ამასობაში შეიძლება შეიცვალოს:

- მიმღების რეკვიზიტები დადასტურებულია (§9.3);
- `fundraisingEndsAt` არ გასულა (§7.4);
- რაუნდი `FUNDRAISING` ან ადრე დახურული `DISBURSING`-ია (§8.2), სკოლა კი `ACTIVE` (§9.11): შეჩერებული ან გაუქმებული რაუნდი ახალ თანხას არ იღებს.

თუ პირობა ბოლო დღის განმავლობაში შესრულდა, წერილს შემდეგი tick აგზავნის; თუ არა, შეხსენება არ არის. `expiryReminderSentAt` წერილის გაგზავნამდე ივსება, ამიტომ წარუმატებელი წერილი არ მეორდება. `EXPIRED`-ად მონიშვნა ამ პირობებზე არ არის დამოკიდებული.

---

## 15. უსაფრთხოება და კონფიდენციალურობა

- **PII მინიმიზაცია:** დონორი — ელფოსტა, არასავალდებულო საჯარო სახელი; სკოლის შემთავაზებელი — არასავალდებულო ელფოსტა, რომელსაც მხოლოდ ოპერატორი ხედავს; სკოლის განმცხადებელი — საკონტაქტო პირის სახელი, ელფოსტა, არასავალდებულო ტელეფონი და უფლებამოსილების წერილი, რომლებსაც მხოლოდ ოპერატორი ხედავს; სკოლის თანამშრომელი და ოპერატორი — ელფოსტა და აუდიტის ჟურნალში შენახული IP მისამართი; მათი სახელი არ ინახება (§10.1); მოწვეული — ელფოსტა, ანგარიშის შექმნამდეც, რომელსაც მოლოდინში მყოფ მოწვევაში სკოლის ადმინისტრატორი და ოპერატორი ხედავს; მიმღები (სკოლა ან პარტნიორი) — საბანკო რეკვიზიტები (`RecipientEntity`), რომლებსაც პანელში სკოლის ადმინისტრატორი და ოპერატორი ხედავს, დონორი კი — თავისი pledge-ის ინსტრუქციაში. ბავშვზე — არაფერი. დონორის საბანკო რეკვიზიტები არ ინახება.
- **ლოგები:** pino-ს ყოველი დასრულებული სტრიქონი გადის საერთო `redact` ფუნქციაში — `email`, `iban`, `authorization`, `cookie`, `publicName`, token-ები, ბანკის ტრანზაქციის ID (`bankTransactionRef`), Postgres-ის უარყოფილი რიგი (`Failing row contains …`) და განმეორებული გასაღების მნიშვნელობები (`Key (…)=(…)`), ნებისმიერ სიღრმეზე და ტექსტის შიგნითაც (pino-ს ჩაშენებული `redact` მხოლოდ ფიქსირებულ path-ებს ფარავს); query string ლოგში არ იწერება; `/invite/`-ისა და `/invitations/`-ის შემდეგ მოწვევის ტოკენიც იშლება, ისევე როგორც `invitationId` და ატვირთული ფაილის `id` `/files/`-ისა და `incoming/`-ის შემდეგ; Sentry `beforeSend` (web და api) იგივე ფუნქციით `packages/shared`-დან, ხოლო SDK-ის ავტომატური შეგროვება (request body, cookie, header, IP, query) გამორთულია; ელფოსტა ლოგში ჰეშად.
- **Rate limit:** `@nestjs/throttler` — auth endpoint-ები 5/წთ/IP, pledge 10/სთ/IP, ფორმები 5/სთ/IP. `request.ip`, `request.hostname` და `request.protocol` იმ header-ებიდან მოდის, რომელთა გაყალბება API-ს პირდაპირ გამომძახებელს შეუძლია, ამიტომ მხოლოდ მათზე არ უნდა იყოს დამოკიდებული არც rate limit, არც წვდომის გადაწყვეტილება, და არც ბმული იგება მათგან (ბმულისთვის — ფიქსირებული საბაზო URL env-იდან).
- **Turnstile** ყველა საჯარო POST-ზე (pledge, განაცხადი, შეთავაზება, flag).
  - API: `@RequireTurnstile()` ტოკენს Cloudflare-ის `siteverify`-ით ამოწმებს. თუ ტოკენი აკლია ან არავალიდურია, ან Cloudflare მიუწვდომელია, პასუხია 403 `TURNSTILE_FAILED`. IP მისამართი Cloudflare-ს არ ეგზავნება.
  - `POST /files/presign` ტოკენს მხოლოდ სტუმრისგან ითხოვს (`@RequireTurnstileFromGuests()`).
  - Web: `<TurnstileWidget>` (`src/components/turnstile-widget.tsx`) ფორმას ტოკენს აძლევს. ტოკენი ერთჯერადია და guard მას body-ის ვალიდაციამდე ხარჯავს, ამიტომ ფორმა ყოველი გაგზავნის შემდეგ, წარუმატებლის შემდეგაც, `reset()`-ს იძახებს.
- **HTTP:** helmet, CSP (Next-ში), HSTS; CORS არ გვჭირდება (rewrites).
- **პაროლი:** ბაზაში მხოლოდ ჰეშია (Better Auth, scrypt); აღდგენის ტოკენიც ჰეშად ინახება და ლოგში არ ხვდება, რადგან ბმულის query-შია და არა path-ში. წესები და მცდელობების ზღვარი — §10.1.
- **სესია:** 2FA ოპერატორისთვის; სკოლის მომხმარებლების მოკლე სესია.
- **Multi-tenant იზოლაცია:** ყოველი სკოლის query შეიცავს `schoolId`-ს; ინტეგრაციული ტესტები „სკოლა A ვერ ხედავს სკოლა B-ს“.
- **ფაილები:** private bucket-ზე პირდაპირი წვდომა არ არის; signed URL მოკლევადიანია და იწერება აუდიტში.
- **სტატუსის ტოკენი:** `statusToken` ბაზაში ჰეშად; ბმულს აქვს მხოლოდ კითხვის უფლება.
- **მოწვევის ტოკენი:** მოწვევის `id`, ბაზაში ღია ტექსტად, რადგან Better Auth მოწვევას ამ `id`-ით ეძებს. ეს მისაღებია: მხოლოდ ტოკენი არაფერს ხსნის, ნახვასა და მიღებას მოწვეული, დადასტურებული ელფოსტით გახსნილი სესიაც სჭირდება.
- **შესწორების მიზეზი:** `CORRECTION`-ის `note` თავისუფალი ტექსტია და **ვერ წაიშლება**, რადგან ledger append-only-ა. ამიტომ ფორმა ითხოვს, რომ მასში ამოსაცნობი დეტალი არ ჩაიწეროს. მას მხოლოდ ოპერატორი ხედავს; საჯარო პასუხი, გვერდი ან ანგარიში `note`-ს არასდროს აბრუნებს.
- **Secrets:** მხოლოდ env ცვლადებში (Vercel/Render/GitHub secrets); `.env.example` რეპოში; `zod`-ით ვალიდაცია აპლიკაციის სტარტზე.
- **დამოკიდებულებები:** Dependabot / `pnpm audit` CI-ში.
- **მონაცემების შენახვის ვადა:** ფიქსირდება PRD §9.5-ის დადასტურების შემდეგ; ტექნიკურად — ვადაგასული pledge-ის ელფოსტის ანონიმიზაცია N დღის შემდეგ (job), ticket ღია პარამეტრით. N-მა ბუღალტერს დაგვიანებული დადასტურებისთვის დრო უნდა დაუტოვოს (§7.4); ანონიმიზებულ მისამართზე წერილი არ იგზავნება. ღიაა ასევე ვადა:
  - აუდიტის ჟურნალში შენახული IP მისამართისა;
  - უარყოფილი განაცხადის მონაცემებისა (საკონტაქტო პირი, წერილი, შენიშვნა);
  - ატვირთული წერილისა, რომელიც არცერთ განაცხადს არ მიება;
  - ვადაგასული და გაუქმებული მოწვევისა (მასში ელფოსტაა);
  - სკოლის შემთავაზებლის ელფოსტისა.

---

## 16. აუდიტი, ლოგები, მონიტორინგი

- `AuditLog` — ყოველი ცვლილება სკოლის/ოპერატორის მხრიდან: გადასვლები, დადასტურებები, გაცემები, ფაილების ნახვა (private), წევრების ცვლილება, პოსტის დამალვა. `@Audited('<entity>.<action>')` დეკორატორი + `AuditService.record()` ტრანზაქციაში.
  - `@Audited` მხოლოდ ქმედებას ასახელებს. კონტექსტს (`actorId`, `action`, `ip`) controller-ის მეთოდი `@CurrentAuditContext()`-ით იღებს და service-ს გადასცემს, რომელიც `record(tx, …)`-ს ცვლილების ტრანზაქციაში იძახებს. ორივე დეკორატორი `src/common/decorators/`-შია, რადგან მოდული სხვა მოდულიდან მხოლოდ service-სა და module-ს იღებს.
  - `before`/`after`-ში მხოლოდ `fields`-ში ცხადად ჩამოთვლილი ველები ინახება, დამატებით საერთო `redact`-ით გავლილი. `redact` ვერ ცნობს სახელს, ტელეფონის ნომერსა და პირად ნომერს, ამიტომ ასეთი ველი სიაში არასდროს შედის, ისევე როგორც თავისუფალი ტექსტი: `schoolInternalRef`, მიზეზი, პოსტის სათაური ან ტექსტი, სკოლის სახელი, მისამართი და აღწერა. `school.update`-ში ამიტომ სკოლის ცვლილებიდან მხოლოდ `slug` და `logoFileId` ჩანს, ოპერატორისგან კი — `registryCode` და `municipalityId`; `school.suspend` და `school.reactivate` სტატუსს ინახავს.
  - `member.invite` და `invitation.cancel` სკოლაზე იწერება (`entityType: school`) და მხოლოდ როლს ინახავს: მოწვევის `id` ბმულის ტოკენია, მისამართი კი ელფოსტაა. `member.remove` ინახავს წევრის `id`-ს, `userId`-ს, სკოლასა და როლს.
  - `recipient.create`, `recipient.update` და `recipient.verify` ინახავს სკოლას, ტიპს, საიდენტიფიკაციო და სახაზინო კოდებს, `revision`-ს, `verifiedAt`-სა და IBAN-ის მხოლოდ ბოლო 4 ციფრს (`accountEnding`), რომ ანგარიშის შეცვლა ჩანდეს. სრული IBAN, სახელები, ბანკი და დანიშნულება არ ინახება.
  - `program.create` და `program.update` ინახავს მხოლოდ სკოლას (`slug` სახელის ტრანსლიტერაციაა, ამიტომ არ იწერება), `round.create` და `round.update` კი — პროგრამას, ნომერს, სტატუსს, თანხებს, თარიღებს, მიმღებს, გამცემსა და წინა რაუნდს. სახელი, აღწერა და პირობების ტექსტები თავისუფალი ტექსტია და არ ინახება. `round.transition` მხოლოდ `status`-სა და `statusBeforeSuspend`-ს ინახავს, მიზეზისა და შენიშვნის გარეშე.
  - ledger-ის ყოველ ჩანაწერს თავისი აუდიტი აქვს (`entityType: ledger_entry`): რაუნდი, ტიპი, origin, თანხა, თარიღი და დაკავშირებული `id`-ები. `note` თავისუფალი ტექსტია და არ ინახება.
  - `ip` არის `X-Forwarded-For`-ის პირველი მისამართი (`trust proxy`). მას Vercel ადგენს, მაგრამ ვინც API-ს პირდაპირ Render-ზე მიმართავს, შეუძლია გააყალბოს, ამიტომ მინიშნებაა და არა მტკიცებულება.
  - `operator.grant` ერთადერთი ჩანაწერია CLI-დან: `actorId` ცარიელია, რადგან ბრძანებამ გამშვები არ იცის, და ინახება მხოლოდ `platformRole`.
- Request ID (`x-request-id`) ყოველ ლოგსა და Sentry event-ში.
- `/health` — ბაზის შემოწმებით; GitHub Actions jobs tick ამავდროულად uptime-ის მარტივი შემოწმებაა (ვარდნისას workflow ვარდება → GitHub ელფოსტა).
- პილოტის საზომები (PRD §8) ითვლება ბაზიდან ოპერატორის dashboard-ზე: დონორების რაოდენობა, საშუალო შენატანი, რამდენი pledge-ით შედგა სტიპენდია, დადასტურებამდე საშუალო დრო, აუხსნელი სხვაობა დახურვისას.

---

## 17. ტესტირების სტრატეგია

| დონე          | ხელსაწყო                                              | რას ფარავს                                                                                                                          |
| ------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Unit          | Vitest                                                | `packages/shared` (money, transitions, schemas), service-ების წმინდა ლოგიკა, refund allocation                                      |
| Property      | fast-check                                            | ledger ინვარიანტები (§7.5)                                                                                                          |
| Integration   | Vitest + Testcontainers (Postgres, MinIO) + Supertest | ყოველი endpoint: ავტორიზაცია, multi-tenant, იდემპოტენტურობა, ტრანზაქციები, trigger-ები                                              |
| Web component | Vitest + Testing Library + MSW                        | ფორმები, შეცდომების ჩვენება                                                                                                         |
| E2E           | Playwright (staging-ის მსგავს docker გარემოზე)        | (1) დონორი: ძებნა → pledge → ბუღალტრის დადასტურება → ჯამი; (2) PRD §7.6-ის ოთხი სცენარი; (3) ონბორდინგი; (4) პოსტი + flag + დამალვა |

წესები: ახალი ფინანსური ლოგიკა — ჯერ ტესტი (TDD); ledger/donations/disbursements/refunds მოდულებში coverage ≥ 90% (CI ამოწმებს); bug fix-ს თან ახლავს რეგრესიის ტესტი.

---

## 18. გარემოები, CI/CD, Backup

### 18.1 გარემოები

|           | Local                | Staging                                           | Production                                      |
| --------- | -------------------- | ------------------------------------------------- | ----------------------------------------------- |
| Web       | `next dev`           | Vercel (preview ყოველ PR-ზე + staging `main`-დან) | Vercel production (tag `v*`)                    |
| API       | `nest start --watch` | Render Free (`main`)                              | Render Free → Starter, თუ ცივი სტარტი პრობლემაა |
| DB        | docker Postgres      | Supabase პროექტი #1                               | Supabase პროექტი #2                             |
| Storage   | MinIO                | Supabase Storage #1                               | Supabase Storage #2                             |
| Email     | Mailpit (SMTP)       | Resend (sandbox/ტესტ დომენი)                      | Resend (საკუთარი დომენი)                        |
| Turnstile | ტესტ გასაღებები      | ტესტ გასაღებები                                   | რეალური                                         |

ცნობილი შეზღუდვები (გადამოწმდა 2026-12): Vercel Hobby მხოლოდ არაკომერციული გამოყენებისთვისაა — **production-მდე წერილობით დავადასტუროთ Vercel-თან**, სხვაგვარად Cloudflare Workers (OpenNext) ალტერნატივაა. Render Free იძინებს 15 წთ-ის შემდეგ (≈1 წთ ჩართვა), 750 სთ/თვე workspace-ზე, გამავალი SMTP პორტები (25, 465, 587) დაბლოკილია. Supabase Free: 500 MB DB, 1 GB storage, პაუზა 7 დღის უმოქმედობის შემდეგ, ავტომატური backup არ არის.

### 18.2 CI (`.github/workflows/ci.yml`, ყოველ PR-ზე)

1. `pnpm install --frozen-lockfile` (Turborepo cache)
2. `lint` · `typecheck` · `format:check`
3. `gen:api` + `git diff --exit-code` (გენერირებული კლიენტი სინქრონშია)
4. `prisma migrate diff` (მიგრაცია სქემასთან სინქრონშია)
5. `test` (unit + integration Testcontainers-ით)
6. `build`
7. Playwright E2E (`main`-ზე და `e2e` label-ით PR-ზე)

Branch protection: `main`-ზე merge მხოლოდ მწვანე CI-ით და PR-ით; squash merge; PR title — Conventional Commit.

### 18.3 Deploy

- Vercel და Render — Git ინტეგრაცია (`main` → staging, tag → production); ცალკე `deploy.yml` არ გვჭირდება. Render deploy-ს მხოლოდ მწვანე CI-ის შემდეგ იწყებს.
- Vercel-ის ცალკე გარემოები (custom environments) ფასიანია, ამიტომ პროექტის Production გარემო `main`-ს მიჰყვება და **staging-ის როლს ასრულებს**. რეალური production-ის გამიჯვნა — H-07.
- მიგრაციები და seed: `prisma migrate deploy` და მის შემდეგ `prisma db seed` Render-ის build command-ის **ბოლო ნაბიჯებია**, რადგან უფასო გეგმაზე pre-deploy command არ არის. Seed ყოველ deploy-ზე ეშვება, ამიტომ მხოლოდ საცნობარო მონაცემს ამატებს და განმეორებით გაშვებას უძლებს. თუ რომელიმე ჩავარდა, deploy უქმდება და ძველი ვერსია აგრძელებს მუშაობას.
- ბაზასთან კავშირი: Supabase session pooler, პორტი 5432 (პირდაპირი მისამართი მხოლოდ IPv6-ია), `sslmode=verify-full` და `infra/supabase-ca.crt`.
- მიგრაციები მხოლოდ წინ (expand → migrate → contract), რომ deploy-ის დროს ძველი კოდი არ გატყდეს.

### 18.4 Backup (`backup.yml`, `restore-test.yml`)

- **ყოველ ღამე:** `pg_dump` (`public` სქემა და `pg_trgm` extension, რომლის გარეშეც ინდექსი ვერ აღდგება) → `gpg` დაშიფვრა საჯარო გასაღებით → private Cloudflare R2 bucket, 30-დღიანი შენახვით (bucket-ის lifecycle წესი). GitHub Actions artifact არ გამოიყენება, რადგან რეპო საჯაროა. ეს ასევე Supabase პროექტს აქტიურად ინარჩუნებს.
- **თვეში ერთხელ:** ბოლო backup აღდგება ცარიელ Postgres-ზე; workflow ვარდება, თუ აღდგენა ვერ მოხერხდა ან ბოლო backup 48 საათზე ძველია.
- **გარემოები:** ახლა მხოლოდ staging; production ემატება H-07-ში.
- **გასაღები:** პირადი `gpg` გასაღები GitHub Actions secrets-შია და მას მხოლოდ აღდგენის ტესტი იყენებს; ასლი ინახება offline.
- GitHub საჯარო რეპოში 60 დღის უაქტივობის შემდეგ schedule-ს თიშავს — მაშინ workflow ხელით უნდა ჩაირთოს.

---

## 19. კონფიგურაცია (`.env.example`)

```
# api
DATABASE_URL=            DIRECT_URL=
BETTER_AUTH_SECRET=      BETTER_AUTH_URL=
GOOGLE_CLIENT_ID=        GOOGLE_CLIENT_SECRET=
S3_ENDPOINT=  S3_REGION=  S3_ACCESS_KEY=  S3_SECRET_KEY=  S3_BUCKET_PUBLIC=  S3_BUCKET_PRIVATE=  PUBLIC_FILES_BASE_URL=
RESEND_API_KEY=          SMTP_URL=            EMAIL_FROM=      # RESEND_API_KEY ან SMTP_URL სავალდებულოა
TURNSTILE_SECRET_KEY=
SENTRY_DSN=
JOB_SECRET=              WEB_REVALIDATE_URL=  WEB_REVALIDATE_SECRET=
PUBLIC_REPORT_MIN_RECIPIENTS=3
# web
API_INTERNAL_URL=        # rewrites destination
NEXT_PUBLIC_SITE_URL=    NEXT_PUBLIC_TURNSTILE_SITE_KEY=  NEXT_PUBLIC_SENTRY_DSN=
REVALIDATE_SECRET=
```

ყოველი აპი env-ს სტარტზე Zod-ით ამოწმებს (`config/env.ts`) და არასწორ კონფიგურაციაზე არ ირთვება.

---

## 20. ეტაპები, ეპიკები და Tickets

ფორმატი: `ID — სათაური` · დამოკიდებულება. ყოველი ticket — ვერტიკალური ნაჭერი (ბაზა → API → UI → ტესტი), ერთი PR. მიღების კრიტერიუმები ticket-ში დაიწერება ამ დოკუმენტის შესაბამისი სექციიდან.

### M0 — საძირკველი

- **F-01** Monorepo skeleton: pnpm, Turborepo, `packages/config` (tsconfig/eslint/prettier), Husky, lint-staged, commitlint · —
- **F-02** `docker-compose.yml`: Postgres, MinIO, Mailpit; `.env.example` · F-01
- **F-03** NestJS skeleton: config (Zod env), pino, helmet, global exception filter (error format), `/health`, Swagger · F-01
- **F-04** Prisma setup + `PrismaService` + პირველი მიგრაცია (Municipality) + გაშვებადი `prisma/seed.ts` მინიმალური მონაცემით (სრულ სიას ამატებს C-01) · F-02, F-03
- **F-05** `packages/shared`: money utils (tetri↔GEL, format, parse) ტესტებით · F-01
- **F-06** Next.js skeleton: Tailwind, shadcn, next-intl (`ka`), layout, ფონტი, `rewrites` → API · F-01
- **F-07** orval pipeline: `gen:api` → `packages/api-client`, CI sync check · F-03, F-06
- **F-08** CI workflow (lint, typecheck, test, build, gen check, migrate diff) + PR/issue templates · F-04, F-07
- **F-09** Testcontainers ინტეგრაციული ტესტების ბაზა + test helpers (factories) · F-04
- **F-10** Staging deploy: Supabase #1, Render, Vercel; მიგრაციები build-ის ბოლოს · F-08
- **F-11** Backup workflow + restore test · F-10
- **F-12** Sentry (web + api) PII redaction-ით · F-03, F-06

### M1 — იდენტობა და ონბორდინგი

- **A-01** Better Auth: Prisma adapter, magic link (Resend/Mailpit), Google, სესიის cookie rewrites-ის მეშვეობით · F-04, F-06
- **A-02** Guards: `@Public`, `@RequirePlatformRole`, `@RequireSchoolRole` + multi-tenant ტესტები · A-01
- **A-03** ოპერატორის დანიშვნის CLI ბრძანება + 2FA სავალდებულო ოპერატორისთვის · A-01
- **A-04** ელფოსტის ინფრასტრუქტურა: NotificationsModule, React Email base layout, event-emitter · F-03
- **A-05** Turnstile verify guard (api) + widget (web) · F-03, F-06
- **A-08** ელფოსტითა და პაროლით შესვლა: რეგისტრაცია, ელფოსტის დადასტურება, პაროლის აღდგენა · A-01, A-03
- **A-06** Storage: S3 adapter, presign/complete, private signed URLs, `sharp` დამუშავება · F-04
- **A-07** AuditModule: `AuditLog` + `@Audited` + append-only trigger · F-04
- **O-01** სკოლის განაცხადი (საჯარო ფორმა + წერილის ატვირთვა) · A-05, A-06
- **O-02** ოპერატორი: განაცხადების სია, დამტკიცება (org + School + მოწვევა) / უარყოფა · O-01, A-02, A-07
- **O-03** მოწვევის მიღება + შესვლა + სკოლის კონტექსტი · O-02
- **O-04** სკოლის პროფილი და ლოგო · O-03
- **O-05** წევრების მართვა (მოწვევა, მოწვევის გაუქმება, წაშლა) · O-03
- **O-06** RecipientEntity რეკვიზიტები + ოპერატორის ვერიფიკაცია · O-03, O-08
- **O-07** „შესთავაზე სკოლა“ ფორმა + ოპერატორის სია · A-05
- **O-08** ოპერატორი: სკოლების სია და დეტალი, მონაცემების გასწორება, ადმინის მოწვევა, შეჩერება/აღდგენა · O-02

### M2 — საჯარო კატალოგი

- **C-01** მუნიციპალიტეტების სრული სია F-04-ის seed-ში + `GET /municipalities` · F-04
- **C-02** სკოლების ძებნა (`pg_trgm`) + `/schools` გვერდი · C-01, O-04
- **C-03** სკოლის გვერდი `/schools/[slug]` (ISR + revalidate მექანიზმი) · C-02
- **C-04** მთავარი, about, privacy, terms გვერდები · F-06

### M3 — პროგრამა და რაუნდი

- **R-01** `transitions.ts` shared ცხრილი + unit ტესტები · F-05
- **R-02** Program + Round CRUD (DRAFT), `roundTermsSchema` · O-06, R-01
- **R-03** რაუნდის გადასვლები API (`RoundsService.transition`) + აუდიტი + მოვლენები · R-02, A-07
- **R-04** ოპერატორის რაუნდების განხილვა (approve/reject/suspend/cancel) · R-03
- **R-05** jobs tick endpoint + GitHub Actions workflow (READY→FUNDRAISING, FUNDRAISING→DISBURSING) · R-03
- **R-06** საჯარო რაუნდის გვერდი `/rounds/[id]` · R-02, C-03

### M4 — დონაციები და ledger

- **L-01** LedgerEntry სქემა + append-only trigger + `LedgerService` ბირთვი (idempotency, ბალანსები, ჩაკეტვა) + property ტესტები · F-09, R-02
- **D-01** Pledge შექმნა: reference code, terms lock, Turnstile, Idempotency-Key, ინსტრუქციის ეკრანი + ელფოსტა · L-01, A-05, R-06
- **D-02** სტუმრის სტატუსის გვერდი `/pledges/[code]` · D-01
- **D-03** ბუღალტრის pending სია + `confirmDonation` + დონორის ელფოსტა + revalidate · D-01
- **D-04** საჯარო ჯამები და პროგრესი რაუნდის გვერდზე (მხოლოდ ledger-იდან) · D-03
- **D-05** pledge-ის ვადის გასვლა (tick) + შეხსენების ელფოსტა · D-01, R-05
- **D-06** დონორის ანგარიში: `/donor/donations` + სტუმრის pledge-ების მიბმა · D-01, A-01
- **D-07** ოპერატორის ledger `CORRECTION` · L-01

### M5 — გაცემა, ნაშთი, დაბრუნება, ანგარიში

- **P-01** Disbursement DRAFT → მტკიცებულება → CONFIRMED (CARRIED-first, tax) · L-01, A-06
- **P-02** FeeRecord (ROUND / SEPARATE_FUNDING) · L-01
- **P-03** ნაშთის გადატანა (`carryOver`) + წესები · L-01, R-03
- **P-04** დაბრუნების გეგმა (largest remainder) + complete/fail + ელფოსტები · L-01
- **P-05** რაუნდის დახურვა: შემოწმებები + `RoundReportSnapshot` · P-01, P-03, P-04
- **P-06** საჯარო ფინანსური ანგარიში `/rounds/[id]/report` (§9.9, რაოდენობის ზღვარი) · P-05
- **P-07** PRD §7.6 ოთხი სცენარის + §6-ის მაგალითის ინტეგრაციული ტესტები · P-06

### M6 — პოსტები

- **S-01** პოსტის CRUD + ფოტოები (EXIF strip) + PII გაფრთხილება · A-06, O-03
- **S-02** პოსტები სკოლის გვერდზე · S-01, C-03
- **S-03** Flag + ოპერატორის დამალვა/გამოჩენა · S-01, A-05

### M7 — გამაგრება და გაშვება

- **H-01** Rate limiting ყველა საჯარო endpoint-ზე · F-03
- **H-02** აუდიტის ჟურნალის UI (სკოლა / ოპერატორი) · A-07
- **H-03** ოპერატორის dashboard პილოტის საზომებით · P-06
- **H-04** Playwright E2E ოთხი მთავარი გზა · P-07, S-03
- **H-05** Accessibility და მობილურის შემოწმება · ყველა UI
- **H-06** PII-ის ანონიმიზაციის job (ვადა — PRD §9.5-ის შემდეგ) · D-05
- **H-07** Production გარემო (Supabase #2, დომენი, Resend დომენი, Turnstile, Vercel ToS დადასტურება) · F-10
- **H-08** Release checklist + v0.1.0 · ყველა

**პარალელიზმი:** M0-ის შემდეგ M1 (auth/onboarding) და M2 (catalog) შეიძლება პარალელურად; L-01 შეიძლება დაიწყოს R-02-ის პარალელურად (სქემა + service unit ტესტებით).

---

## 21. ADR-ების ინდექსი

| #                                                     | სათაური                                                                    |
| ----------------------------------------------------- | -------------------------------------------------------------------------- |
| [0001](adr/0001-bank-transfer-direct-to-recipient.md) | MVP payments: bank transfer directly to the recipient, manual confirmation |
| [0002](adr/0002-monorepo-next-nest.md)                | Monorepo with Next.js web and NestJS API                                   |
| [0003](adr/0003-postgres-prisma-supabase.md)          | PostgreSQL on Supabase with Prisma (not MongoDB)                           |
| [0004](adr/0004-append-only-ledger.md)                | Append-only ledger in integer tetri                                        |
| [0005](adr/0005-better-auth.md)                       | Better Auth inside NestJS; schools as organizations                        |
| [0006](adr/0006-zod-openapi-orval.md)                 | Shared Zod schemas, OpenAPI, orval-generated client                        |
| [0007](adr/0007-free-tier-hosting.md)                 | Free-tier hosting and its constraints                                      |
| [0008](adr/0008-no-child-pii.md)                      | No child personal data on the platform                                     |
