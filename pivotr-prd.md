# 📄 MASTER PROJECT PRD: Pivotr

## 1. Project Overview (The A-Z Vision)
**Name:** Pivotr
**Concept:** An AI-powered career translation and migration engine, initially targeting the Sri Lankan tech ecosystem. 
**Problem:** Non-technical workers (e.g., hospitality, operations) possess highly transferable soft and operational skills but fail to pivot into tech because standard job boards rely on rigid "keyword matching" (e.g., CVs lacking "Agile" get rejected). 
**Solution:** Pivotr allows users to input their day-to-day operational experience in plain English. The platform semantically translates this into technical competencies, maps them against a localized IT job dataset using vector math, and outputs an interactive, node-based learning roadmap to close skill gaps.

### Core Differentiators (Uniqueness)
1. **Semantic Translation vs. Keyword Matching:** Uses an LLM (OpenAI) to extract underlying operational patterns and translate them into IT competencies.
2. **Vector-Based Gap Analysis:** Employs `pgvector` and cosine similarity to mathematically calculate the distance between the user's extracted skills and the target job's required skills.
3. **Bipartite Visual Roadmap:** Abandons standard text-heavy dashboards for an interactive, glowing node-based network graph (React Flow) that visually proves the math and maps out missing skills.

---

## 2. The Complete Architecture (End-State Tech Stack)
When fully realized (Phase 2), Pivotr will utilize a decoupled microservice architecture:
* **Frontend:** Next.js 14 (App Router), Tailwind CSS, shadcn/ui, `@xyflow/react` (React Flow).
* **Backend:** Python FastAPI microservice to handle heavy AI loads.
* **AI Engine:** OpenAI API for semantic skill extraction, Hugging Face `sentence-transformers` for creating vector embeddings.
* **Database:** Supabase (PostgreSQL) leveraging the `pgvector` extension for similarity matching, plus standard user Auth tables.

---

## 3. The Phased Execution Plan (AGENT DIRECTIVES)
**CRITICAL INSTRUCTION FOR AI AGENT:** We are building this project in two distinct phases. **You are strictly confined to Phase 1 until the user explicitly commands you to begin Phase 2.**

### Phase 1: The "Smoke and Mirrors" MVP (Current Focus)
**Goal:** Build a highly polished, interactive, high-fidelity frontend prototype to secure academic approval. 
**Rules for Phase 1:**
* **NO BACKEND:** Do not write Python. Do not write FastAPI routes. Do not attempt to integrate OpenAI APIs or Hugging Face. Do not set up `pgvector`.
* **Mocked Data:** All AI processing and career mapping must be faked using `setTimeout` loading states and hardcoded JSON variables on the frontend.
* **Real Auth:** Supabase Authentication (Email/Password) WILL be functional.

### Phase 2: Full Stack Integration (Do Not Execute Yet)
**Goal:** Connect the Next.js frontend to the FastAPI backend, set up Supabase databases, deploy the ETL pipeline, and activate live LLM extraction.

---

## 4. Phase 1 Setup & Installation Guide (For the Agent)
The agent will ensure the following dependencies are installed and configured for Phase 1:
1. `npx create-next-app@latest` (TypeScript, App Router, Tailwind).
2. `npx shadcn-ui@latest init` (Default style).
3. `npm install @supabase/supabase-js` (For Auth).
4. `npm install @xyflow/react` (For the Career Map network graph).
5. `npm install lucide-react` (For icons).
**Environment Setup:** The project relies on a `.env.local` file containing `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

---

## 5. Design System: "Dark Mocha" (Strictly Enforced)
The UI must feel like a premium, quiet coffee shop to cure career anxiety.
* **Background:** Deep Charcoal/Mocha (`bg-[#1A1614]`).
* **Text:** Creamy off-white (`text-[#F5F5F0]`). Headings use a modern Serif font; body uses a clean Sans-Serif.
* **Surfaces/Cards:** Warm Taupe (`bg-[#292524]`) with subtle borders (`border-stone-800`).
* **Accents (Buttons/Glows):** Burnt Caramel/Amber (`bg-amber-700` or `#D97706`). NO neon blues or greens.
* **Shapes:** Softened corners (`rounded-lg` or `rounded-xl` globally). NO heavy drop shadows.

---

## 6. Phase 1 Component & Visual Specifications (Execution Order)

### Component 0: The Universal Global Header (`<GlobalHeader />`)
* **Layout:** Must be a fixed or sticky top bar across ALL pages. Structured as a flex row with `items-center justify-between w-full border-b border-stone-800/80 bg-[#292524]/90 backdrop-blur-md px-8 py-4 z-50`.
* **Left Section:** Logo text "Pivotr" styled in a prominent Serif font: `font-serif text-2xl font-bold tracking-tight text-[#F5F5F0]`.
* **Middle Section:** Horizontal navigation menu links ("How It Works", "Explore Paths") styled with `text-stone-400 hover:text-[#F5F5F0] text-sm font-medium transition-colors gap-6 flex`.
* **Right Section:** Auth state indicator button. If unauthenticated, display a clean "Sign In" button styled with `bg-amber-700 hover:bg-amber-800 text-[#F5F5F0] rounded-lg px-4 py-2 text-sm font-medium transition-colors`. If authenticated, show a user profile bubble and a "Sign Out" option.

### Feature 1: The Upgraded SaaS Landing Page
* **Layout:** Top-to-bottom viewport containing the `<GlobalHeader />`, followed by a single-column container layout (`w-full max-w-4xl mx-auto px-6 py-16 flex flex-col items-center justify-center text-center`).
* **SaaS Hero Block:** A striking header styled in an elegant Serif font: `font-serif text-4xl md:text-5xl font-bold text-[#F5F5F0] tracking-tight mb-4 leading-tight`. Text: "Translate Your Experience into a Tech Career." Below it, a clean, descriptive subtitle line: `text-stone-400 text-lg max-w-2xl mx-auto mb-10`.
* **The Main Input Field:** A premium, expansive shadcn `Textarea` element styled with `w-full bg-[#292524] border border-stone-800 text-[#F5F5F0] text-base p-6 rounded-xl min-h-[200px] shadow-inner focus-visible:ring-1 focus-visible:ring-amber-700 focus-visible:ring-offset-0 resize-none placeholder:text-stone-500`. Placeholder reads: "Describe your day-to-day operational background in plain English..."
* **The Primary Call-to-Action:** Positioned directly centered underneath the Textarea. A wide shadcn `Button` styled with `bg-amber-700 hover:bg-amber-800 text-[#F5F5F0] font-medium text-lg px-8 py-6 rounded-xl shadow-md mt-6 transition-transform active:scale-95`. Text: "Map My Career".
* **SaaS "How It Works" Section:** Placed underneath the input card section. A clean 3-column layout grid: `grid grid-cols-1 md:grid-cols-3 gap-6 mt-16 pt-12 border-t border-stone-800/40 w-full`. Each column contains a card element styled with `bg-[#292524]/40 border border-stone-800/60 rounded-xl p-6 text-left`. Features a small bold subheader (`font-sans font-semibold text-[#F5F5F0] text-base mb-2`) and a line of crisp explanatory text (`text-stone-400 text-sm`).

### Feature 2: The Authentication View (Login / Sign Up)
* **Layout:** Underneath the `<GlobalHeader />`, a clean viewport section centered: `flex min-h-[calc(100vh-80px)] items-center justify-center p-4 bg-[#1A1614]`.
* **Card Container:** A structured shadcn `Card` element styled with `w-full max-w-md bg-[#292524] border border-stone-800 p-8 rounded-xl shadow-xl flex flex-col gap-6`.
* **Form Inputs:** Input components for Email and Password fields using shadcn `Input` styled with `bg-[#1A1614] border border-stone-800 text-[#F5F5F0] rounded-lg p-3 text-sm focus-visible:ring-1 focus-visible:ring-amber-700`.
* **Action Buttons:** A main authentication submission button styled with `w-full bg-amber-700 hover:bg-amber-800 text-[#F5F5F0] py-2.5 rounded-lg text-sm font-medium transition-colors`. Below it, a line separator reading "or continue with" leading to secondary Social OAuth button blocks styled with `w-full bg-[#1A1614] hover:bg-stone-800 border border-stone-800 text-stone-300 rounded-lg py-2.5 text-xs transition-colors flex items-center justify-center gap-2`.

### Feature 3: The Mocked AI Loading Sequence
* **Layout:** Full screen modal overlay layout or view block: `flex flex-col items-center justify-center bg-[#1A1614] min-h-[calc(100vh-80px)] p-6 z-40 text-center`.
* **Component Design:** A clean processing element containing a central, glowing circular progress bar spinner or loading indicator using an accent color: `text-amber-700 h-12 w-12 animate-spin mb-6`. 
* **Dynamic Text System:** A primary status header reading "Analyzing Profile..." followed by a secondary text box string that dynamically switches text fields inside a 3-4 second window using a timed state hook: "Extracting Operational Context..." -> "Vectorizing Skills..." -> "Querying Local Datasets..." -> "Calculating Match Matrices...". Text color must remain locked to `text-amber-600 font-mono text-sm tracking-wide mt-2`.

### Feature 4: The Career Map Dashboard Layout (React Flow Integration)
* **Layout Structure:** Displays the `<GlobalHeader />` at the absolute top layout boundary. Directly below it sits the main page container flow: `w-full max-w-7xl mx-auto px-8 py-8 flex flex-col gap-6 bg-[#1A1614]`.
* **Page Section Header:** A clean `h1` section title block positioned directly inside the main content canvas area, *below the header context element rather than replacing it*. Styled with `font-serif text-3xl font-bold text-[#F5F5F0] tracking-tight`. Text: "Your Career Map". Below it, a small muted description line: `text-stone-400 text-sm`.
* **Graph Architecture Space:** A massive side-by-side bipartite split layout or specialized view window leveraging an active `@xyflow/react` (React Flow) canvas block styled with `w-full h-[500px] bg-[#292524]/30 border border-stone-800/80 rounded-xl relative overflow-hidden`.
* **Left Column Nodes (Extracted Skills):** Custom React Flow node components arranged vertically. Styled as interactive, clean pill shapes using `bg-[#292524] border border-stone-800 text-stone-200 px-4 py-3 rounded-lg text-sm font-medium shadow-sm min-w-[180px] flex items-center justify-between`.
* **Right Column Nodes (Target Roles):** Larger, block-style custom destination node components. Styled as cards using `bg-[#292524] border border-stone-700 text-[#F5F5F0] p-5 rounded-xl shadow-md min-w-[240px] flex flex-col gap-2`. Features the target position name prominently, paired with an integrated percentage match accent label reading "85% Match" colored in a bold text style or subtle badge layout block using `text-amber-600 font-bold bg-amber-700/10 px-2.5 py-1 rounded text-xs w-max`.
* **Connecting Path Edges:** SVG connector components drawing clean bezier curve connections between node terminals. Rendered as custom edges styled with glowing amber/gold accent parameters: `stroke-amber-600/90 stroke-[2.5px] drop-shadow-[0_0_8px_rgba(217,119,6,0.5)] animate-pulse`.

### Feature 5: The Interactive Roadmap
* **Layout:** Arranged directly underneath or side-by-side with the React Flow workspace panel block.
* **Component Framework:** A cleanly structured timeline view block listing "Missing Skills" cards. Each list item incorporates a standard shadcn `Checkbox` element styled with `border-stone-700 data-[state=checked]:bg-amber-700 data-[state=checked]:border-amber-700`.
* **Dynamic Styling Behavior:** Checking an item triggers an active frontend conditional state toggle that instantly applies line-strike-through parameters and drops font opacity across the adjacent skill step label: `text-stone-500 line-through opacity-60 transition-all duration-300`.

### Feature 6: The Skill Resource Drawer
* **Component Architecture:** Built utilizing a functional shadcn `Sheet` block component triggered to slide smoothly onto the page canvas space from the right viewport frame boundary (`side="right"`).
* **Visual Styling:** Container wrapper styled with `h-full w-full sm:max-w-md bg-[#292524] border-l border-stone-800 p-8 text-[#F5F5F0] shadow-2xl flex flex-col gap-6 z-50`.
* **Information Stack:** Features a prominent Serif title displaying the selected competency name (`font-serif text-2xl font-bold text-[#F5F5F0]`). The main content body outlines educational objectives, followed by a bottom section containing stacked learning links styled as standalone action elements: `w-full bg-[#1A1614] hover:bg-stone-800 text-stone-200 border border-stone-800/80 rounded-lg p-4 text-sm font-medium flex items-center justify-between group transition-colors cursor-pointer`.