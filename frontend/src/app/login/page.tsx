"use client";

import {
  useEffect,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import Link from "next/link";
import { Inter } from "next/font/google";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FolderKanban,
  Eye,
  EyeOff,
  Lock,
  User,
  ArrowRight,
  Loader2,
  AlertCircle,
  TriangleAlert,
  FileText,
  BarChart3,
  Users,
  ShieldCheck,
} from "lucide-react";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

// Image ko /public/login-bg.jpg naam se rakho
const BG_IMAGE = "/login-bg.jpg";

// true = login card left mein, false = right mein
const CARD_LEFT = true;

// "image"    = sirf photo
// "animated" = sirf soft aurora + grid (photo ki zarurat nahi)
// "both"     = photo ke upar aurora + grid
const BG_MODE: "image" | "animated" | "both" = "animated";

// Dashboard wali palette
const ACCENT = "#4f5ce0";
const INK = "#1e2433";
const MUTED = "#6b7385";
const BASE = "#e5e8f0";

const fieldClass =
  "pl-11 h-12 rounded-xl border-0 bg-transparent text-[#1e2433] placeholder:text-[#6b7385] text-sm focus-visible:ring-2 focus-visible:ring-[#5b6af0]/60 focus-visible:ring-offset-0";

// Apne asli modules ke hisaab se text yahan edit karo
const FEATURES = [
  { icon: FolderKanban, title: "Projects", text: "Track status & milestones" },
  { icon: FileText, title: "Documents", text: "One place for every file" },
  { icon: BarChart3, title: "Reports", text: "Live progress insights" },
  { icon: Users, title: "Teams", text: "Role-based access" },
];

function getGreeting(h: number) {
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

async function readJson(res: Response) {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [capsOn, setCapsOn] = useState(false);
  const [error, setError] = useState("");
  const [greeting, setGreeting] = useState("Welcome back");
  const [today, setToday] = useState("");

  // Client par hi set hota hai, taaki hydration mismatch na ho
  useEffect(() => {
    const now = new Date();
    setGreeting(getGreeting(now.getHours()));
    setToday(
      now.toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    );
  }, []);

  function spotlight(e: MouseEvent<HTMLFormElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  }

  async function getCsrfToken() {
    const res = await fetch(`${API_BASE_URL}/auth/csrf/`, {
      credentials: "include",
    });
    const data = await readJson(res);
    return data.csrfToken as string;
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setError("");

    if (!username.trim() || !password) {
      setError("Please enter both your username and password.");
      return;
    }

    setLoading(true);

    try {
      const csrfToken = await getCsrfToken();

      const res = await fetch(`${API_BASE_URL}/auth/login/?format=json`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": csrfToken,
        },
        credentials: "include",
        body: JSON.stringify({
          username: username.trim(),
          password,
          remember,
        }),
      });

      const data = await readJson(res);

      if (!res.ok) {
        setError(
          data.detail ||
            data.message ||
            "Incorrect username or password. Please try again."
        );
        setLoading(false);
        return;
      }

      window.location.href = "/dashboard";
    } catch {
      setError(
        "Cannot reach the server. Check your connection and try again."
      );
      setLoading(false);
    }
  }

  function trackCaps(e: KeyboardEvent<HTMLInputElement>) {
    setCapsOn(e.getModifierState("CapsLock"));
  }

  const cardOrder = CARD_LEFT ? "md:order-1" : "md:order-2";
  const brandOrder = CARD_LEFT ? "md:order-2" : "md:order-1";

  return (
    <div
      className={`${inter.className} relative min-h-screen w-full flex items-center justify-center p-3 sm:p-8 overflow-hidden`}
      style={{ backgroundColor: BASE, color: INK }}
    >
      <style>{`
        .neu { background:${BASE}; box-shadow: 10px 10px 22px rgba(163,170,190,.55), -10px -10px 22px rgba(255,255,255,.95); }
        .neu-sm { background:${BASE}; box-shadow: 5px 5px 11px rgba(163,170,190,.5), -5px -5px 11px rgba(255,255,255,.95); }
        .neu-in { background:${BASE}; box-shadow: inset 4px 4px 9px rgba(163,170,190,.55), inset -4px -4px 9px rgba(255,255,255,.95); }
        @keyframes cardIn { from { opacity: 0; transform: translateY(14px) } to { opacity: 1; transform: none } }
        .card-in { animation: cardIn .6s ease-out both; }
        .aurora { position: absolute; border-radius: 9999px; filter: blur(80px); will-change: transform; }
        .aurora-gold { width: 46vmax; height: 46vmax; top: -18%; left: -10%; background: radial-gradient(circle, rgba(99,102,241,.30), transparent 65%); animation: driftA 22s ease-in-out infinite; }
        .aurora-teal { width: 52vmax; height: 52vmax; bottom: -25%; right: -12%; background: radial-gradient(circle, rgba(168,85,247,.22), transparent 65%); animation: driftB 26s ease-in-out infinite; }
        .aurora-mint { width: 30vmax; height: 30vmax; top: 35%; left: 40%; background: radial-gradient(circle, rgba(56,189,248,.20), transparent 65%); animation: driftA 30s ease-in-out infinite reverse; }
        @keyframes driftA { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(6vmax,4vmax) scale(1.12) } }
        @keyframes driftB { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(-5vmax,-6vmax) scale(1.1) } }
        .blueprint { background-image: linear-gradient(rgba(79,92,224,.10) 1px, transparent 1px), linear-gradient(90deg, rgba(79,92,224,.10) 1px, transparent 1px); background-size: 48px 48px; -webkit-mask-image: radial-gradient(ellipse at center, #000 25%, transparent 78%); mask-image: radial-gradient(ellipse at center, #000 25%, transparent 78%); }
        @keyframes nodePulse { 0%,100% { opacity: .35 } 50% { opacity: 1 } }
        .node-dot { animation: nodePulse 4s ease-in-out infinite; }
        .info-card { position: absolute; border-radius: 16px; padding: 12px 14px; color: ${INK}; animation: cardFloat 9s ease-in-out infinite; }
        @keyframes cardFloat { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-12px) } }
        .ticker { display: flex; width: max-content; white-space: nowrap; animation: tick 60s linear infinite; }
        @keyframes tick { to { transform: translateX(-50%) } }
        .spotlight { background: radial-gradient(260px circle at var(--mx, 50%) var(--my, 0%), rgba(99,102,241,.12), transparent 70%); opacity: 0; transition: opacity .3s ease; }
        form:hover .spotlight { opacity: 1; }
        @keyframes ping2 { 75%, 100% { transform: scale(2.2); opacity: 0 } }
        .pulse-dot { animation: ping2 2s cubic-bezier(0,0,.2,1) infinite; }
        .key-btn { background: linear-gradient(135deg,#6a78f5,#4f5ce0); color:#fff; box-shadow: 0 6px 0 #3a45b0, 0 14px 22px rgba(79,92,224,.35); transition: transform .12s ease, box-shadow .12s ease, filter .12s ease; }
        .key-btn:hover:not(:disabled) { transform: translateY(-2px); filter: brightness(1.06); box-shadow: 0 8px 0 #3a45b0, 0 18px 28px rgba(79,92,224,.4); }
        .key-btn:active:not(:disabled) { transform: translateY(5px); box-shadow: 0 1px 0 #3a45b0, 0 4px 8px rgba(79,92,224,.3); }
        .key-btn:focus-visible { outline: 2px solid ${INK}; outline-offset: 3px; }
        @media (prefers-reduced-motion: reduce) {
          .card-in, .pulse-dot, .aurora, .node-dot, .info-card, .ticker { animation: none; }
          .key-btn { transition: none; }
        }
      `}</style>

      {/* BACKGROUND */}
      {BG_MODE !== "animated" && (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `url(${BG_IMAGE})`,
            backgroundSize: "cover",
            backgroundPosition: "center center",
            backgroundRepeat: "no-repeat",
          }}
        />
      )}

      {/* Light wash: dashboard jaisa base colour */}
      <div
        className="absolute inset-0"
        style={{
          background:
            BG_MODE === "animated"
              ? BASE
              : "linear-gradient(180deg, rgba(229,232,240,0.78) 0%, rgba(229,232,240,0.92) 100%)",
        }}
      />

      {BG_MODE !== "image" && (
        <>
          {/* Aurora blobs */}
          <div aria-hidden className="absolute inset-0 overflow-hidden">
            <div className="aurora aurora-gold" />
            <div className="aurora aurora-teal" />
            <div className="aurora aurora-mint" />
          </div>

          {/* Blueprint grid, fades towards the edges */}
          <div aria-hidden className="absolute inset-0 blueprint" />

          {/* Floating project nodes */}
          <svg
            aria-hidden
            className="absolute inset-0 h-full w-full node-net"
            preserveAspectRatio="xMidYMid slice"
            viewBox="0 0 1000 700"
          >
            <g stroke={ACCENT} strokeOpacity="0.25" strokeWidth="1" fill="none">
              <path d="M80 120 L230 210 L380 140 L520 250" />
              <path d="M700 90 L820 200 L930 130" />
              <path d="M120 560 L280 480 L430 590 L600 520" />
              <path d="M760 600 L880 520 L960 610" />
            </g>
            <g fill={ACCENT}>
              {[
                [80, 120], [230, 210], [380, 140], [520, 250],
                [700, 90], [820, 200], [930, 130],
                [120, 560], [280, 480], [430, 590], [600, 520],
                [760, 600], [880, 520], [960, 610],
              ].map(([cx, cy], i) => (
                <circle
                  key={i}
                  cx={cx}
                  cy={cy}
                  r={i % 3 === 0 ? 3.5 : 2.5}
                  fillOpacity="0.55"
                  className="node-dot"
                  style={{ animationDelay: `${(i % 7) * 0.6}s` }}
                />
              ))}
            </g>
          </svg>

          {/* PIMS info cards (sirf bade screen par, sample data) */}
          <div aria-hidden className="hidden lg:block absolute inset-0 pointer-events-none select-none">
            {/* Progress */}
            <div className="info-card neu-sm w-52 left-[2%] top-[9%]" style={{ animationDelay: "0s" }}>
              <div className="flex items-center justify-between text-[11px] mb-2" style={{ color: MUTED }}>
                <span>Project Alpha</span>
                <span className="font-semibold" style={{ color: ACCENT }}>72%</span>
              </div>
              <div className="neu-in h-2 rounded-full overflow-hidden">
                <div className="h-full rounded-full" style={{ width: "72%", background: "linear-gradient(90deg,#6a78f5,#4f5ce0)" }} />
              </div>
              <p className="text-[10px] mt-2" style={{ color: MUTED }}>Phase 3 of 4 &middot; On track</p>
            </div>

            {/* Gantt */}
            <div className="info-card neu-sm w-56 left-[1%] bottom-[10%]" style={{ animationDelay: "-3s" }}>
              <p className="text-[11px] mb-2" style={{ color: MUTED }}>Timeline</p>
              {[
                ["6%", "52%"],
                ["24%", "60%"],
                ["44%", "48%"],
              ].map(([ml, w], i) => (
                <div key={i} className="neu-in h-2 rounded-full mb-1.5 relative">
                  <div className="absolute h-full rounded-full" style={{ marginLeft: ml, width: w, background: i === 1 ? "#a855f7" : "#6366f1" }} />
                </div>
              ))}
            </div>

            {/* Stat */}
            <div className="info-card neu-sm w-44 right-[2%] top-[8%]" style={{ animationDelay: "-5s" }}>
              <p className="text-3xl font-extrabold leading-none" style={{ color: "#ea580c" }}>24</p>
              <p className="text-[11px] mt-1.5" style={{ color: MUTED }}>Active projects</p>
              <p className="text-[10px] mt-1 font-medium" style={{ color: "#16a34a" }}>+3 this month</p>
            </div>

            {/* Document */}
            <div className="info-card neu-sm w-52 right-[1%] top-[40%]" style={{ animationDelay: "-2s" }}>
              <div className="flex items-center gap-2.5">
                <span className="neu-sm h-8 w-8 rounded-lg flex items-center justify-center">
                  <FileText className="h-4 w-4" style={{ color: "#ea580c" }} />
                </span>
                <span>
                  <span className="block text-[11px] font-medium">Site_Report_Q3.pdf</span>
                  <span className="block text-[10px]" style={{ color: MUTED }}>Updated 2 hours ago</span>
                </span>
              </div>
            </div>

            {/* Team */}
            <div className="info-card neu-sm w-48 right-[3%] bottom-[9%]" style={{ animationDelay: "-4s" }}>
              <div className="flex items-center">
                {["#6366f1", "#14b8a6", "#f59e0b", "#a855f7"].map((c, i) => (
                  <span key={i} className="h-7 w-7 rounded-full border-2 -ml-2 first:ml-0" style={{ background: c, borderColor: BASE }} />
                ))}
                <span className="ml-2 text-[11px]" style={{ color: MUTED }}>+4</span>
              </div>
              <p className="text-[11px] mt-2" style={{ color: MUTED }}>8 team members online</p>
            </div>
          </div>

          {/* Bottom ticker */}
          <div aria-hidden className="absolute bottom-3 left-0 right-0 overflow-hidden pointer-events-none select-none">
            <div className="ticker text-[11px] tracking-[0.3em] uppercase" style={{ color: "#9aa1b5" }}>
              {Array.from({ length: 2 }).map((_, k) => (
                <span key={k} className="px-6">
                  Projects &nbsp;/&nbsp; Milestones &nbsp;/&nbsp; Documents &nbsp;/&nbsp; Reports &nbsp;/&nbsp; Approvals &nbsp;/&nbsp; Teams &nbsp;/&nbsp; Budgets &nbsp;/&nbsp; Timelines &nbsp;/&nbsp;
                  Projects &nbsp;/&nbsp; Milestones &nbsp;/&nbsp; Documents &nbsp;/&nbsp; Reports &nbsp;/&nbsp; Approvals &nbsp;/&nbsp; Teams &nbsp;/&nbsp; Budgets &nbsp;/&nbsp; Timelines &nbsp;/&nbsp;
                </span>
              ))}
            </div>
          </div>
        </>
      )}

      {/* FRAME */}
      <div className="neu relative w-full max-w-5xl min-h-[620px] flex flex-col rounded-[32px]">
        <div className="relative flex-1 flex flex-col p-4 sm:p-7">
          {/* NAVBAR: brand mark left, contact right */}
          <nav className="neu-sm flex items-center justify-between rounded-full px-4 py-2">
            <div className="flex items-center gap-2.5">
              <span className="neu-sm h-8 w-8 rounded-lg flex items-center justify-center">
                <FolderKanban className="h-4 w-4" style={{ color: ACCENT }} />
              </span>
              <span className="text-lg font-extrabold tracking-wide" style={{ color: INK }}>
                PIMS
              </span>
            </div>
            <Link
              href="/contact"
              className="neu-sm rounded-full px-5 py-1.5 text-sm font-medium transition-colors hover:text-[#4f5ce0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4f5ce0]"
              style={{ color: "#3b4256" }}
            >
              Contact us
            </Link>
          </nav>

          {/* BODY */}
          <div className="flex-1 grid md:grid-cols-2 gap-8 md:gap-6 items-center mt-6">
            {/* BRANDING: the one big moment */}
            <div
              className={`order-1 ${brandOrder} px-2 sm:px-6 md:px-10 flex flex-col items-center text-center`}
            >
              <h1
                className="text-6xl sm:text-8xl font-extrabold leading-none mb-6 inline-block"
                style={{
                  letterSpacing: "0.06em",
                  color: INK,
                  textShadow: "3px 3px 6px rgba(163,170,190,.7), -3px -3px 6px rgba(255,255,255,.95)",
                  borderBottom: `4px solid ${ACCENT}`,
                  paddingBottom: "10px",
                }}
              >
                PIMS
              </h1>
              <p
                className="text-xl sm:text-2xl font-semibold leading-snug max-w-md"
                style={{ color: "#3b4256" }}
              >
                Project Information Management System
              </p>

              {/* Status pill */}
              <div className="neu-sm mt-6 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium" style={{ color: "#3b4256" }}>
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 pulse-dot" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                All systems operational
              </div>

              {/* Feature tiles */}
              <ul className="mt-6 grid grid-cols-2 gap-3 w-full max-w-md text-left">
                {FEATURES.map(({ icon: Icon, title, text }) => (
                  <li key={title} className="neu-sm rounded-2xl p-3 flex items-start gap-3">
                    <span className="neu-sm h-9 w-9 shrink-0 rounded-xl flex items-center justify-center">
                      <Icon className="h-4 w-4" style={{ color: ACCENT }} />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold" style={{ color: INK }}>
                        {title}
                      </span>
                      <span className="block text-xs leading-snug" style={{ color: MUTED }}>
                        {text}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* LOGIN CARD */}
            <div className={`order-2 ${cardOrder}`}>
              <form
                onSubmit={handleSubmit}
                onMouseMove={spotlight}
                noValidate
                className="neu card-in relative rounded-[28px] p-6 sm:p-8 overflow-hidden"
              >
                {/* Cursor spotlight */}
                <div aria-hidden className="spotlight pointer-events-none absolute inset-0" />
                <div className="relative">
                  <div className="text-center mb-6">
                    <h2 className="text-3xl font-extrabold mb-1.5" style={{ color: INK }}>
                      {greeting}
                    </h2>
                    <p className="text-sm" style={{ color: MUTED }}>
                      Sign in to open your projects
                    </p>
                    {today && (
                      <p className="text-xs mt-1" style={{ color: "#8a91a5" }}>{today}</p>
                    )}
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="px-3 py-2.5 rounded-xl text-sm flex items-start gap-2 mb-4 border border-red-200"
                      style={{ background: "#fee2e2", color: "#b91c1c" }}
                    >
                      <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                      <p className="font-medium">{error}</p>
                    </div>
                  )}

                  {/* Username */}
                  <div className="space-y-1.5 mb-4">
                    <Label htmlFor="username" className="font-medium text-sm pl-1" style={{ color: "#3b4256" }}>
                      Username or email
                    </Label>
                    <div className="neu-in rounded-xl relative">
                      <User className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 z-10" style={{ color: MUTED }} />
                      <Input
                        id="username"
                        name="username"
                        type="text"
                        autoComplete="username"
                        autoFocus
                        placeholder="Enter your username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className={`${fieldClass} pr-4`}
                      />
                    </div>
                  </div>

                  {/* Password */}
                  <div className="space-y-1.5 mb-4">
                    <Label htmlFor="password" className="font-medium text-sm pl-1" style={{ color: "#3b4256" }}>
                      Password
                    </Label>
                    <div className="neu-in rounded-xl relative">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 z-10" style={{ color: MUTED }} />
                      <Input
                        id="password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        onKeyUp={trackCaps}
                        onKeyDown={trackCaps}
                        className={`${fieldClass} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-4 top-1/2 -translate-y-1/2 hover:text-[#4f5ce0] z-10 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4f5ce0]"
                        style={{ color: MUTED }}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {capsOn && (
                      <p className="flex items-center gap-1.5 text-xs pl-1" style={{ color: "#d97706" }}>
                        <TriangleAlert className="h-3.5 w-3.5" />
                        Caps Lock is on
                      </p>
                    )}
                  </div>

                  {/* Remember + Forgot */}
                  <div className="flex items-center justify-between mb-6 text-sm">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="remember"
                        checked={remember}
                        onChange={(e) => setRemember(e.target.checked)}
                        className="h-4 w-4 rounded"
                        style={{ accentColor: ACCENT }}
                      />
                      <Label htmlFor="remember" className="font-normal cursor-pointer" style={{ color: "#3b4256" }}>
                        Remember me
                      </Label>
                    </div>
                    <Link
                      href="/forgot-password"
                      className="font-medium hover:underline underline-offset-4"
                      style={{ color: ACCENT }}
                    >
                      Forgot password?
                    </Link>
                  </div>

                  {/* Sign in (3D key button) */}
                  <button
                    type="submit"
                    disabled={loading}
                    className="key-btn w-full h-12 rounded-full font-semibold text-sm tracking-[0.2em] flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                    style={loading ? { background: "linear-gradient(135deg,#64748b,#475569)" } : undefined}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Signing in...
                      </>
                    ) : (
                      <>
                        SIGN IN
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>

                  {/* Register */}
                  <p className="text-center text-sm pt-6" style={{ color: MUTED }}>
                    New to PIMS?{" "}
                    <Link
                      href="/register"
                      className="font-semibold underline underline-offset-4"
                      style={{ color: ACCENT }}
                    >
                      Create an account
                    </Link>
                  </p>

                  {/* Trust line */}
                  <p className="flex items-center justify-center gap-1.5 text-xs pt-4" style={{ color: "#8a91a5" }}>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Encrypted connection &middot; Secure session
                  </p>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}