import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { api } from "../lib/apiClient";
import toast from "react-hot-toast";
import { Zap } from "lucide-react";

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [form, setForm] = useState({ username: "", email: "", password: "", password2: "" });
  const [loading, setLoading] = useState(false);
  const { setTokens, setUser } = useAuthStore();
  const navigate = useNavigate();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "register") {
        await api.post("/api/auth/register/", form);
        toast.success("Account created! Please log in.");
        setMode("login");
      } else {
        const { data } = await api.post("/api/auth/login/", {
          username: form.username,
          password: form.password,
        });
        setTokens(data.access, data.refresh);
        const { data: user } = await api.get("/api/auth/profile/");
        setUser(user);
        if (!user.onboarding_complete) {
          navigate("/onboarding");
        } else {
          navigate("/dashboard");
        }
      }
    } catch (err: any) {
      toast.error(err.response?.data?.detail ?? "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2 justify-center mb-8">
          <Zap size={28} className="text-indigo-400" />
          <span className="text-2xl font-bold text-white">Mochlos</span>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-8">
          <h1 className="text-xl font-semibold text-white mb-6 text-center">
            {mode === "login" ? "Sign in to your account" : "Create an account"}
          </h1>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input label="Username" type="text" value={form.username}
              onChange={(v) => setForm((f) => ({ ...f, username: v }))} />
            {mode === "register" && (
              <Input label="Email" type="email" value={form.email}
                onChange={(v) => setForm((f) => ({ ...f, email: v }))} />
            )}
            <Input label="Password" type="password" value={form.password}
              onChange={(v) => setForm((f) => ({ ...f, password: v }))} />
            {mode === "register" && (
              <Input label="Confirm Password" type="password" value={form.password2}
                onChange={(v) => setForm((f) => ({ ...f, password2: v }))} />
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium rounded-lg transition-colors"
            >
              {loading ? "Loading…" : mode === "login" ? "Sign In" : "Register"}
            </button>
          </form>
          <p className="text-center text-sm text-gray-400 mt-5">
            {mode === "login" ? "Don't have an account?" : "Already have an account?"}{" "}
            <button
              className="text-indigo-400 hover:text-indigo-300"
              onClick={() => setMode(mode === "login" ? "register" : "login")}
            >
              {mode === "login" ? "Register" : "Sign in"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

function Input({
  label, type, value, onChange,
}: { label: string; type: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="block text-sm text-gray-300 mb-1">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
        className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-indigo-500"
      />
    </div>
  );
}
