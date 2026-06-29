import React from "react";
import Link from "next/link";

export default function GlobalHeader() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-stone-800/80 bg-[#292524]/90 backdrop-blur-md px-8 py-4 flex items-center justify-between">
      {/* Left: Logo */}
      <Link href="/" className="font-serif text-2xl font-bold tracking-tight text-[#F5F5F0] select-none">
        Pivotr
      </Link>
      {/* Middle: Navigation */}
      <nav className="flex gap-6">
        <a href="#how-it-works" className="text-stone-400 hover:text-[#F5F5F0] text-sm font-medium transition-colors">How It Works</a>
        <a href="#explore-paths" className="text-stone-400 hover:text-[#F5F5F0] text-sm font-medium transition-colors">Explore Paths</a>
      </nav>
      {/* Right: Auth Button */}
      <div>
        <Link href="/login" className="bg-amber-700 hover:bg-amber-800 text-[#F5F5F0] rounded-lg px-4 py-2 text-sm font-medium transition-colors">
          Sign In
        </Link>
      </div>
    </header>
  );
}
