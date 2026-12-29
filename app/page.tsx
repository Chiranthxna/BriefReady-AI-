"use client";

import { useEffect, useState } from "react";

type Item = { category: string; text: string; source_quote?: string };
type Question = { priority: string; question: string; options: string[] };
type Analysis = {
  domain: string; readiness_score: number; confirmed: Item[]; missing: Item[];
  questions: Question[]; contradictions: Item[]; warning?: string;
};

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export default function Home() {
  const [text, setText] = useState("");
  const [domain, setDomain] = useState("auto");
  const [reply, setReply] = useState("");
  const [result, setResult] = useState<Analysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState("");
  const [currentUser, setCurrentUser] = useState<{name:string;email:string} | null>(null);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    const savedTheme = localStorage.getItem("briefready-theme");
    const preferredDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    setTheme(savedTheme === "dark" || (!savedTheme && preferredDark) ? "dark" : "light");
    const savedUser = localStorage.getItem("briefready-current-user");
    if (savedUser) setCurrentUser(JSON.parse(savedUser));
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("briefready-theme", theme);
  }, [theme]);

  async function hashPassword(value: string) {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    return Array.from(new Uint8Array(bytes)).map(b => b.toString(16).padStart(2,"0")).join("");
  }

  function recommendPassword() {
    const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    const lower = "abcdefghijkmnopqrstuvwxyz";
    const numbers = "23456789";
    const special = "!@#$%&*?";
    const all = upper + lower + numbers + special;
    const random = crypto.getRandomValues(new Uint8Array(12));
    const chars = [upper[random[0] % upper.length], lower[random[1] % lower.length],
      numbers[random[2] % numbers.length], special[random[3] % special.length]];
    for (let i = 4; i < 12; i++) chars.push(all[random[i] % all.length]);
    for (let i = chars.length - 1; i > 0; i--) {
      const j = random[i % random.length] % (i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    setPassword(chars.join(""));
    setShowPassword(true);
  }

  async function submitAuth(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) return setAuthError("Email and password are required.");
    if (authMode === "signup" && !/(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9])/.test(password))
      return setAuthError("Password must contain one capital letter, one number, and one special character.");
    if (authMode === "signup" && password.length < 8)
      return setAuthError("Password must be at least 8 characters.");
    if (authMode === "signup" && !name.trim()) return setAuthError("Name is required.");
    const users = JSON.parse(localStorage.getItem("briefready-users") || "{}");
    const passwordHash = await hashPassword(password);
    if (authMode === "signup") {
      if (users[normalizedEmail]) return setAuthError("An account with this email already exists.");
      users[normalizedEmail] = { name: name.trim(), passwordHash };
      localStorage.setItem("briefready-users", JSON.stringify(users));
    } else {
      if (!users[normalizedEmail] || users[normalizedEmail].passwordHash !== passwordHash)
        return setAuthError("Incorrect email or password.");
    }
    const user = { name: authMode === "signup" ? name.trim() : users[normalizedEmail].name, email: normalizedEmail };
    localStorage.setItem("briefready-current-user", JSON.stringify(user));
    setCurrentUser(user); setAuthOpen(false); setPassword("");
  }

  function logout() {
    localStorage.removeItem("briefready-current-user");
    setCurrentUser(null);
  }

  async function analyze(reclientReply = false) {
    if (!text.trim()) return setError("Paste a client request first.");
    setLoading(true); setError("");
    try {
      const res = await fetch(`${API}/api/${reclientReply ? "reanalyze" : "analyze"}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reclientReply ? { original: text, reply, previous: result } : { text, domain })
      });
      if (!res.ok) throw new Error(await res.text());
      setResult(await res.json());
    } catch (e) { setError(e instanceof Error ? e.message : "Analysis failed."); }
    finally { setLoading(false); }
  }

  function download(kind: "json" | "md") {
    if (!result) return;
    const content = kind === "json" ? JSON.stringify(result, null, 2) :
      `# BriefReady AI Brief\n\nReadiness: ${result.readiness_score}%\n\n` +
      `## Confirmed\n${result.confirmed.map(x => `- ${x.text}`).join("\n")}\n\n` +
      `## Missing\n${result.missing.map(x => `- ${x.text}`).join("\n")}\n\n` +
      `## Client Questions\n${result.questions.map(x => `${x.priority}: ${x.question}`).join("\n")}`;
    const blob = new Blob([content], { type: kind === "json" ? "application/json" : "text/markdown" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `briefready.${kind}`; a.click(); URL.revokeObjectURL(a.href);
  }

  function copyEmail() {
    if (!result) return;
    navigator.clipboard.writeText(`Hi,\n\nTo prepare an accurate proposal, could you clarify:\n\n${result.questions.map((q,i) => `${i+1}. ${q.question}${q.options.length ? ` (${q.options.join(" / ")})` : ""}`).join("\n")}\n\nThanks!`);
  }

  return <main>
    <header><div className="brand">BRIEFREADY <b>AI</b></div>
      <div className="header-actions">
        <button className="theme-button" onClick={() => setTheme(theme==="light"?"dark":"light")} aria-label="Toggle theme">
          {theme==="light" ? "☾ Dark" : "☀ Light"}
        </button>
        {currentUser ? <><span className="user-name">Hi, {currentUser.name}</span><button className="auth-button" onClick={logout}>Sign out</button></> :
          <button className="auth-button" onClick={() => {setAuthMode("signin");setAuthOpen(true);}}>Sign in</button>}
      </div>
    </header>
    <section className="hero"><p className="eyebrow">FROM VAGUE REQUEST TO CLEAR SCOPE</p>
      <h1>Turn messy client messages into <span>ready-to-send briefs.</span></h1>
      <p>Extract confirmed requirements, expose missing details, and generate prioritized client questions.</p>
    </section>
    <section className="workspace">
      <div className="panel input-panel"><div className="panel-title"><b>01</b> CLIENT INPUT</div>
        <label>Project type</label><select value={domain} onChange={e => setDomain(e.target.value)}>
          <option value="auto">Auto-detect</option><option value="web">Web app</option>
          <option value="mobile">Mobile app</option><option value="ecommerce">E-commerce</option>
          <option value="saas">SaaS / API</option>
        </select>
        <label>Raw email, chat, or call notes</label>
        <textarea value={text} onChange={e => setText(e.target.value)} placeholder={"Hi, we need an e-commerce app for our bakery by next month. Customers should order cakes online and pay easily. Keep it modern like Zomato."}/>
        <button onClick={() => analyze()} disabled={loading}>{loading ? "Analyzing..." : "Analyze request →"}</button>
        {error && <p className="error">{error}</p>}
      </div>
      <div className="panel output-panel"><div className="panel-title"><b>02</b> STRUCTURED BRIEF</div>
        {!result ? <div className="empty">Your confirmed facts, missing details, and client questions will appear here.</div> :
          <div>
            <div className="score-row"><div><small>READINESS SCORE</small><strong>{result.readiness_score}%</strong></div><div className="score-bar"><i style={{width:`${result.readiness_score}%`}}/></div></div>
            {result.warning && <p className="warning">{result.warning}</p>}
            <h3>Confirmed requirements</h3>{result.confirmed.map((x,i)=><div className="item" key={i}><b>{x.category}</b>{x.text}<small>“{x.source_quote}”</small></div>)}
            <h3>Missing details</h3>{result.missing.map((x,i)=><div className="item missing" key={i}><b>{x.category}</b>{x.text}</div>)}
            <h3>Client questions</h3>{result.questions.map((q,i)=><div className="question" key={i}><b>{q.priority}</b>{q.question}{q.options.length>0&&<small>{q.options.join(" · ")}</small>}</div>)}
            {result.contradictions.length>0&&<><h3>Contradictions / ambiguity</h3>{result.contradictions.map((x,i)=><div className="item conflict" key={i}>{x.text}</div>)}</>}
            <div className="actions"><button onClick={()=>download("md")}>Download Markdown</button><button onClick={()=>download("json")}>Download JSON</button><button onClick={copyEmail}>Copy Client Email</button><button onClick={()=>window.print()}>Print / Save PDF</button></div>
            <div className="reply"><h3>Client replied?</h3><textarea value={reply} onChange={e=>setReply(e.target.value)} placeholder="Paste the client's reply here..."/><button onClick={()=>analyze(true)}>Re-evaluate brief</button></div>
          </div>}
      </div>
    </section>
    {authOpen && <div className="modal-backdrop" onMouseDown={() => setAuthOpen(false)}>
      <div className="auth-modal" onMouseDown={e => e.stopPropagation()}>
        <button className="modal-close" onClick={() => setAuthOpen(false)}>×</button>
        <p className="eyebrow">BRIEFREADY ACCOUNT</p>
        <h2>{authMode==="signin" ? "Welcome back" : "Create your account"}</h2>
        <p>{authMode==="signin" ? "Sign in to continue to your workspace." : "Create an account to save your local demo session."}</p>
        <form onSubmit={submitAuth}>
          {authMode==="signup" && <><label>Name</label><input value={name} onChange={e=>setName(e.target.value)} placeholder="Your name"/></>}
          <label>Email</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/>
          <label>Password</label>
          <div className="password-field">
            <input type={showPassword ? "text" : "password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder={authMode==="signup"?"8+ characters with capital, number & symbol":"Your password"} />
            <button type="button" className="password-eye" onClick={()=>setShowPassword(!showPassword)} aria-label={showPassword?"Hide password":"Show password"}>{showPassword?"🙈":"👁"}</button>
          </div>
          {authMode==="signup" && <button type="button" className="recommend-password" onClick={recommendPassword}>✨ Recommend a strong password</button>}
          {authError && <p className="error">{authError}</p>}
          <button type="submit">{authMode==="signin" ? "Sign in" : "Create account"}</button>
        </form>
        <p className="auth-switch">{authMode==="signin" ? "New to BriefReady?" : "Already have an account?"} <button onClick={() => {setAuthMode(authMode==="signin"?"signup":"signin");setAuthError("");}}>{authMode==="signin"?"Create account":"Sign in"}</button></p>
        <small className="demo-note">Demo account data is stored only in this browser. This is not production authentication.</small>
      </div>
    </div>}
  </main>;
}
