# Pivotr

Pivotr translates prior work experience into grounded Sri Lankan technology
career matches, validates skill gaps, and renders deterministic learning
roadmaps.

## Requirements

- Node.js and npm
- A Supabase project with `pgvector`
- A Groq API key

## Local Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local` from `.env.example` and add the project credentials.

3. Run the SQL migrations in `supabase/migrations` against the Supabase
   project. The Phase 1 migration adds authentication profiles, consent,
   analyses, saved roadmaps, roadmap steps, learning resources, and RLS.

4. Configure Supabase Auth:

   ```text
   Site URL: http://localhost:3000
   Redirect URL: http://localhost:3000/**
   ```

5. Start the development server:

   ```bash
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000).

## Seed Job Data

The ingestion script reads `pivotr_seed_dataset_colombo.json`, generates local
MiniLM embeddings, and inserts the role records into `local_tech_jobs`:

```bash
npx tsx scripts/ingest.ts
```

## Verification

```bash
npm run test:roadmap
npm run lint
npx tsc --noEmit
npm run build
```

The real-model smoke test requires `GROQ_API_KEY`:

```bash
npm run smoke:generate
```

Do not commit `.env.local` or expose `SUPABASE_SERVICE_ROLE_KEY` to browser
code.
