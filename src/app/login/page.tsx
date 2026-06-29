"use client";

import { useState } from "react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <div className="flex min-h-[calc(100vh-80px)] items-center justify-center p-4 bg-[#1A1614]">
      <div className="w-full max-w-md bg-[#292524] border border-stone-800 p-8 rounded-xl shadow-xl flex flex-col gap-6">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#F5F5F0]">Welcome Back</h1>
          <div className="text-stone-400 text-sm mt-1">Sign in to your Pivotr account</div>
        </div>
        <form className="flex flex-col gap-4">
          <input
            type="email"
            placeholder="Email"
            className="bg-[#1A1614] border border-stone-800 text-[#F5F5F0] rounded-lg p-3 text-sm focus-visible:ring-1 focus-visible:ring-amber-700"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder="Password"
            className="bg-[#1A1614] border border-stone-800 text-[#F5F5F0] rounded-lg p-3 text-sm focus-visible:ring-1 focus-visible:ring-amber-700"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
          />
          <button
            type="submit"
            className="w-full bg-amber-700 hover:bg-amber-800 text-[#F5F5F0] py-2.5 rounded-lg text-sm font-medium transition-colors mt-2"
          >
            Sign In
          </button>
        </form>
        <div className="flex items-center gap-2 my-2">
          <div className="flex-1 h-px bg-stone-800" />
          <span className="text-stone-500 text-xs">or continue with</span>
          <div className="flex-1 h-px bg-stone-800" />
        </div>
        <button
          type="button"
          className="w-full bg-[#1A1614] hover:bg-stone-800 border border-stone-800 text-stone-300 rounded-lg py-2.5 text-xs transition-colors flex items-center justify-center gap-2"
        >
          {/* Replace with icon if desired */}
          <svg width="18" height="18" fill="none" viewBox="0 0 18 18"><path fill="#F5F5F0" d="M9 1.5a7.5 7.5 0 1 0 7.5 7.5A7.508 7.508 0 0 0 9 1.5Zm0 13.5a6 6 0 1 1 6-6 6.007 6.007 0 0 1-6 6Zm2.25-6.75h-1.5v-1.5a.75.75 0 0 0-1.5 0v1.5h-1.5a.75.75 0 0 0 0 1.5h1.5v1.5a.75.75 0 0 0 1.5 0v-1.5h1.5a.75.75 0 0 0 0-1.5Z"/></svg>
          Continue with Google
        </button>
      </div>
    </div>
  );
}
