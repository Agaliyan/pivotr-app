# Technical Specification: Pivotr

## 1. Core Technology Stack
*   **Framework:** Next.js (App Router, TypeScript).
*   **UI & Styling:** Tailwind CSS, Shadcn UI components.
*   **Interactive Canvas:** `@xyflow/react` (React Flow).
*   **Database, Auth & Vector Store:** Supabase (PostgreSQL with `pgvector` extension).
*   **AI Inference:** Groq API (`groq-sdk`).

## 2. Database Schema (Supabase)
*   **`profiles`**: 
    *   `id` (UUID, linked to auth.users)
    *   `full_name` (Text)
    *   `updated_at` (Timestamp)
*   **`career_maps`**: 
    *   `id` (UUID)
    *   `user_id` (FK to profiles)
    *   `title` (Text)
    *   `graph_data` (JSONB - holds React Flow nodes/edges)
    *   `created_at` (Timestamp)
*   **`local_tech_jobs`**: 
    *   `job_id` (Text/UUID)
    *   `job_title` (Text)
    *   `employer` (Text)
    *   `industry_sector` (Text)
    *   `required_skills` (Text/Array)
    *   `raw_description` (Text)
    *   `vector` (Vector embedding column, 384 dimensions for local/Transformer models).

## 3. AI Architecture & Model Selection
*   **Primary Model:** `openai/gpt-oss-20b` (Hosted on Groq).
*   **Reasoning:** A 3.6B active parameter MoE model that is highly efficient, inexpensive, and fulfills the "lightweight" constraint. 
*   **Enforcement:** API calls MUST utilize Groq's `response_format: { type: "json_object" }` with strict schema decoding. Markdown wrapping is strictly prohibited.

## 4. System Architectures

### A. RAG Ingestion Pipeline
1.  Read `seed_jobs.json`.
2.  Pass job details through a local embedding model (e.g., `@xenova/transformers` or `openai/text-embedding-3-small`).
3.  Upsert records and vectors to `local_tech_jobs`.

### B. The Deterministic Adapter Pattern
1.  AI output schema: `{ extractedSkills: string[], milestones: { id, title, description }[] }`.
2.  Adapter function `convertToReactFlow(data)` maps JSON array indices to mathematical Y-axis coordinates (e.g., `y: index * 150`).
3.  Adapter explicitly defines source/target IDs for React Flow `Edge` generation.
4.  UI layer solely consumes the deterministic `Node[]` and `Edge[]` output. Raw AI text never touches the DOM directly.