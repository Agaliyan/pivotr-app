# Product Requirements Document (PRD): Pivotr

## 1. Project Overview & Vision
**Name:** Pivotr
**Description:** A high-performance SaaS MVP designed to generate deterministic, step-by-step career transition maps for professionals shifting industries (e.g., Hospitality to Tech).
**Core Differentiator:** Pivotr grounds its AI generations in real-world, localized job market data using a Retrieval-Augmented Generation (RAG) pipeline, preventing AI hallucinations and generic advice.

## 2. Academic Constraints & Philosophy (The 80/20 Split)
To meet strict university grading criteria, Pivotr must definitively prove it is NOT an "AI Wrapper." 
*   **80% Custom Software Engineering:** Database architecture, Auth, Row Level Security (RLS), RAG pipeline logic, React Flow canvas state, and deterministic adapter mapping are purely human-written/controlled.
*   **20% AI Microservice:** The AI model is strictly isolated to an NLP data-transformation role, forced mathematically into outputting rigid JSON. It does not dictate application logic or UI.

## 3. The User Journey (MVP Flow)
1.  **Authentication:** User signs up/logs in via Supabase Auth.
2.  **Input:** User enters their current bio/experience and desired target role in a simple UI.
3.  **Vector Search (RAG):** The backend converts the user's input into a vector embedding and searches the `local_tech_jobs` database for the top 3 most relevant real-world job profiles.
4.  **AI Extraction:** The Next.js API sends the user's bio + the top 3 matched jobs to the Groq LLM microservice to extract current skills and map specific milestones required to reach the target job.
5.  **Transformation:** A custom deterministic adapter mathematically converts the AI's JSON output into X/Y coordinates for the frontend canvas.
6.  **Visualization:** The React Flow canvas renders an interactive, animated roadmap.
7.  **Persistence:** The user clicks "Save," storing the map graph securely in their Supabase profile.

## 4. Current Status
*   [x] Next.js App Router Initialized.
*   [x] Supabase Project Provisioned.
*   [x] Core Database Schema & RLS Migrations Executed (`profiles`, `career_maps`, `local_tech_jobs` with `pgvector`).
*   [ ] Dataset Ingestion (Seed local jobs to Supabase).
*   [ ] Authentication (Login/Signup UI).
*   [ ] RAG Pipeline & Groq API Route.
*   [ ] Deterministic React Flow Adapter.
*   [ ] Frontend Dashboard & Canvas UI.
*   [ ] Save-to-Database Functionality.

## 5. Future Roadmap (Post-MVP / Next Semester)
*   Live integration with LinkedIn/Glassdoor APIs for real-time job scraping.
*   Advanced Skill Gap Scoring algorithm.
*   Community hub for users to share and vote on successful transition maps.