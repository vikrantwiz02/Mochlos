import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/apiClient";
import { useAuthStore } from "../store/authStore";
import toast from "react-hot-toast";

const PROGRAMS = ["gsoc", "bsoc", "esoc", "c4gt"];
const STACKS = ["react", "node", "django", "golang", "rust", "java", "cpp", "ml"];

export default function OnboardingPage() {
  const [programs, setPrograms] = useState<string[]>([]);
  const [stacks, setStacks] = useState<string[]>([]);
  const [github, setGithub] = useState("");
  const [loading, setLoading] = useState(false);
  const { setUser } = useAuthStore();
  const navigate = useNavigate();

  function toggle(list: string[], item: string, setter: (v: string[]) => void) {
    setter(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  }

  async function handleSubmit() {
    if (programs.length === 0) return toast.error("Select at least one program.");
    if (stacks.length === 0) return toast.error("Select at least one tech stack.");
    setLoading(true);
    try {
      const { data } = await api.patch("/api/auth/onboarding/", {
        target_programs: programs,
        preferred_stacks: stacks,
        github_username: github,
      });
      setUser(data);
      toast.success("Onboarding complete!");
      navigate("/discovery");
    } catch {
      toast.error("Failed to save. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-6">
      <div className="w-full max-w-xl bg-gray-900 border border-gray-800 rounded-2xl p-8">
        <h1 className="text-2xl font-bold text-white mb-2">Welcome to Mochlos 🚀</h1>
        <p className="text-gray-400 text-sm mb-8">
          Tell us your goal and stack so we can find the best orgs for you.
        </p>

        <Section title="Target Programs">
          <div className="flex flex-wrap gap-2">
            {PROGRAMS.map((p) => (
              <Chip key={p} label={p.toUpperCase()} selected={programs.includes(p)}
                onClick={() => toggle(programs, p, setPrograms)} />
            ))}
          </div>
        </Section>

        <Section title="Your Tech Stack">
          <div className="flex flex-wrap gap-2">
            {STACKS.map((s) => (
              <Chip key={s} label={s} selected={stacks.includes(s)}
                onClick={() => toggle(stacks, s, setStacks)} />
            ))}
          </div>
        </Section>

        <Section title="GitHub Username (optional)">
          <input
            type="text"
            placeholder="e.g. octocat"
            value={github}
            onChange={(e) => setGithub(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-indigo-500"
          />
        </Section>

        <button
          onClick={handleSubmit}
          disabled={loading}
          className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold rounded-xl transition-colors mt-4"
        >
          {loading ? "Saving…" : "Let's Go →"}
        </button>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-6">
      <h2 className="text-sm font-semibold text-gray-300 mb-3">{title}</h2>
      {children}
    </div>
  );
}

function Chip({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
        selected
          ? "bg-indigo-600 text-white"
          : "bg-gray-800 text-gray-400 hover:bg-gray-700"
      }`}
    >
      {label}
    </button>
  );
}
