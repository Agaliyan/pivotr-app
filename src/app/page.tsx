"use client";

import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { Loader2, BrainCog, Network, ArrowUpRight } from "lucide-react";

const loadingPhases = [
  "Analyzing Profile...",
  "Extracting Operational Context...",
  "Vectorizing Skills...",
  "Calculating Match Matrices...",
];

export default function Home() {
  const router = useRouter();
  const [isProcessing, setIsProcessing] = useState(false);
  const [loadingText, setLoadingText] = useState(loadingPhases[0]);
  const [input, setInput] = useState("");

  useEffect(() => {
    if (!isProcessing) return;
    let phase = 0;
    setLoadingText(loadingPhases[phase]);
    const interval = setInterval(() => {
      phase += 1;
      if (phase < loadingPhases.length) {
        setLoadingText(loadingPhases[phase]);
      }
    }, 1000);
    const timeout = setTimeout(() => {
      clearInterval(interval);
      router.push("/dashboard");
    }, 4000);
    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [isProcessing, router]);

  if (isProcessing) {
    return (
      <main className="flex flex-col min-h-[calc(100vh-80px)] items-center justify-center p-6 z-40 text-center">
        <Loader2 className="text-amber-700 h-12 w-12 animate-spin mb-6" />
        <div className="text-amber-600 font-mono text-sm tracking-wide mt-4">{loadingText}</div>
      </main>
    );
  }

  return (
    <main className="w-full max-w-4xl mx-auto px-6 py-16 flex flex-col items-center justify-center text-center">
      <h1 className="font-serif text-4xl md:text-5xl font-bold text-[#F5F5F0] tracking-tight mb-4 leading-tight">
        Translate Your Experience into a Tech Career.
      </h1>
      <div className="text-stone-400 text-lg max-w-2xl mx-auto mb-10">
        Pivotr semantically translates your operational background into IT skills and maps your personalized learning journey.
      </div>
      <form
        className="w-full"
        onSubmit={e => {
          e.preventDefault();
          setIsProcessing(true);
        }}
      >
        <textarea
          className="w-full bg-[#292524] border border-stone-800 text-[#F5F5F0] text-base p-6 rounded-xl min-h-[200px] shadow-inner focus-visible:ring-1 focus-visible:ring-amber-700 focus-visible:ring-offset-0 resize-none placeholder:text-stone-500 mb-4"
          placeholder="Describe your day-to-day operational background in plain English..."
          value={input}
          onChange={e => setInput(e.target.value)}
          required
        />
        <button
          type="submit"
          className="w-full bg-amber-700 hover:bg-amber-800 text-[#F5F5F0] font-medium text-lg px-8 py-6 rounded-xl shadow-md mt-6 transition-transform active:scale-95"
        >
          Map My Career
        </button>
      </form>
      {/* How It Works Section */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-16 pt-12 border-t border-stone-800/40 w-full">
        <div className="bg-[#292524]/40 border border-stone-800/60 rounded-xl p-6 text-left flex flex-col items-start">
          <BrainCog className="mb-3 text-amber-700" />
          <div className="font-sans font-semibold text-[#F5F5F0] text-base mb-2">Semantic Skill Extraction</div>
          <div className="text-stone-400 text-sm">We analyze your real-world experience and extract transferable IT skills using AI.</div>
        </div>
        <div className="bg-[#292524]/40 border border-stone-800/60 rounded-xl p-6 text-left flex flex-col items-start">
          <Network className="mb-3 text-amber-700" />
          <div className="font-sans font-semibold text-[#F5F5F0] text-base mb-2">Personalized Career Mapping</div>
          <div className="text-stone-400 text-sm">Your skills are mapped to local IT roles, visualized as an interactive roadmap.</div>
        </div>
        <div className="bg-[#292524]/40 border border-stone-800/60 rounded-xl p-6 text-left flex flex-col items-start">
          <ArrowUpRight className="mb-3 text-amber-700" />
          <div className="font-sans font-semibold text-[#F5F5F0] text-base mb-2">Actionable Learning Path</div>
          <div className="text-stone-400 text-sm">Get a clear, step-by-step plan to close your skill gaps and pivot into tech.</div>
        </div>
      </section>
    </main>
  );
}