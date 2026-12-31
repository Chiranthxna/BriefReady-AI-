"use client";

import { useEffect, useState } from "react";

type Item = { category: string; text: string; source_quote?: string };
type Question = { priority: string; question: string; options: string[] };
type Analysis = {
  domain: string; readiness_score: number; confirmed: Item[]; missing: Item[];
  questions: Question[]; contradictions: Item[]; warning?: string;
};
type ChatRecord = {
  id: string; title: string; createdAt: number; updatedAt: number;
  text: string; domain: string; reply: string; result: Analysis | null;   editedResponse: string; replyHistory: {id:string;text:string;createdAt:number}[];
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
  const [library, setLibrary] = useState<ChatRecord[]>([]);
  const [currentChatId, setCurrentChatId] = useState("");
  const [chatTitle, setChatTitle] = useState("New client notebook");
  const [search, setSearch] = useState("");
  const [editedResponse, setEditedResponse] = useState("");
  const [editingResponse, setEditingResponse] = useState(false);

  useEffect(() => {
    const savedTheme = localStorage.getItem("briefready-theme");
    const preferredDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    setTheme(savedTheme === "dark" || (!savedTheme && preferredDark) ? "dark" : "light");
    const savedUser = localStorage.getItem("briefready-current-user");
    if (savedUser) setCurrentUser(JSON.parse(savedUser));
    const savedLibrary = localStorage.getItem("briefready-library");
    if (savedLibrary) setLibrary(JSON.parse(savedLibrary));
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

  function markdownFrom(result: Analysis) {
    return `# ${chatTitle}\n\nReadiness: ${result.readiness_score}%\n\n## Confirmed\n${result.confirmed.map(x => `- ${x.text}`).join("\n")}\n\n## Missing\n${result.missing.map(x => `- ${x.text}`).join("\n")}\n\n## Client Questions\n${result.questions.map(x => `- ${x.question}`).join("\n")}`;
  }

  function persistChat(nextResult: Analysis | null, overrides: Partial<ChatRecord> = {}) {
    const now = Date.now();
    const id = currentChatId || crypto.randomUUID();
    const title = overrides.title || chatTitle || "New client notebook";
    const existing = library.find(x => x.id === id);
    const record: ChatRecord = {
      id, title, createdAt: overrides.createdAt || existing?.createdAt || now, updatedAt: now,
      text: overrides.text ?? text, domain: overrides.domain ?? domain,
      reply: overrides.reply ?? reply, result: nextResult,
      editedResponse: overrides.editedResponse ?? (nextResult ? markdownFrom(nextResult) : ""),
      replyHistory: overrides.replyHistory ?? []
    };
    setCurrentChatId(id); setChatTitle(title);
    setLibrary(prev => {
      const next = [record, ...prev.filter(x => x.id !== id)].sort((a,b) => b.updatedAt-a.updatedAt);
      localStorage.setItem("briefready-library", JSON.stringify(next));
      return next;
    });
  }

  function newChat() {
    setCurrentChatId(""); setChatTitle("New client notebook"); setText(""); setReply("");
    setDomain("auto"); setResult(null); setEditedResponse(""); setEditingResponse(false); setError("");
  }

  function loadChat(chat: ChatRecord) {
    setCurrentChatId(chat.id); setChatTitle(chat.title); setText(chat.text);
    setDomain(chat.domain); setReply(chat.reply); setResult(chat.result);
    setEditedResponse(chat.editedResponse); setEditingResponse(false); setError("");
  }

  function renameChat(title: string) {
    setChatTitle(title);
    if (!currentChatId) return;
    setLibrary(prev => {
      const next = prev.map(x => x.id === currentChatId ? {...x,title,updatedAt:Date.now()} : x);
      localStorage.setItem("briefready-library", JSON.stringify(next));
      return next;
    });
  }

  function saveEditedResponse() {
    setEditingResponse(false);
    if (!currentChatId) persistChat(result, {editedResponse});
    else setLibrary(prev => {
      const next = prev.map(x => x.id === currentChatId ? {...x,editedResponse,updatedAt:Date.now()} : x);
      localStorage.setItem("briefready-library", JSON.stringify(next));
      return next;
    });
  }

  function logout() {
    localStorage.removeItem("briefready-current-user");
    setCurrentUser(null);
  }

  async function analyze(reclientReply = false) {
    if (!text.trim()) return setError("Paste a client request first.");
    if (reclientReply && !reply.trim()) return setError("Paste the client's reply before re-briefing.");
    setLoading(true); setError("");
    try {
      const res = await fetch(`${API}/api/${reclientReply ? "reanalyze" : "analyze"}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reclientReply ? { original: text, reply, previous: result } : { text, domain })
      });
      if (!res.ok) throw new Error(await res.text());
      const analysis = await res.json();
      setResult(analysis);
      const markdown = markdownFrom(analysis);
      setEditedResponse(markdown);
      if (reclientReply) {
        const history = currentChatId
          ? library.find(x => x.id === currentChatId)?.replyHistory || []
          : [];
        const updatedHistory = [...history, {id:crypto.randomUUID(),text:reply,createdAt:Date.now()}];
        persistChat(analysis, {editedResponse: markdown, text, domain, reply:"", replyHistory:updatedHistory});
        setReply("");
      } else persistChat(analysis, {editedResponse: markdown, text, domain, reply});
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
      <aside className="library">
        <div className="library-head"><span>CLIENT LIBRARY</span><button onClick={newChat}>＋ New</button></div>
        <input className="library-search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search client notebooks..." />
        <div className="chat-list">
          {library.filter(x => x.title.toLowerCase().includes(search.toLowerCase())).map(chat =>
            <button key={chat.id} className={`chat-item ${chat.id===currentChatId?"active":""}`} onClick={()=>loadChat(chat)}>
              <b>{chat.title}</b><small>{new Date(chat.updatedAt).toLocaleDateString()} · {chat.result?.domain || "Draft"}</small>
            </button>)}
          {library.length===0 && <p className="library-empty">Your client notebooks will appear here after analysis.</p>}
        </div>
      </aside>
      <div className="panel input-panel"><div className="panel-title"><b>01</b> CLIENT INPUT</div>
        <label>Client notebook / chart name</label><input className="chat-name" value={chatTitle} onChange={e=>renameChat(e.target.value)} placeholder="Client name or project" />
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
        {!result ? <div className="empty"><div><b>Ready for your first analysis</b><br/>Paste a client request, choose a project type, and click Analyze request.</div></div> :
          <div>
            <div className="score-row"><div><small>READINESS SCORE</small><strong>{result.readiness_score}%</strong></div><div className="score-bar"><i style={{width:`${result.readiness_score}%`}}/></div></div>
            {result.warning && <p className="warning">{result.warning}</p>}
            <h3>Confirmed requirements</h3>{result.confirmed.map((x,i)=><div className="item" key={i}><b>{x.category}</b>{x.text}<small>“{x.source_quote}”</small></div>)}
            <h3>Missing details</h3>{result.missing.map((x,i)=><div className="item missing" key={i}><b>{x.category}</b>{x.text}</div>)}
            <h3>Client questions</h3>{result.questions.map((q,i)=><div className="question" key={i}><b>{q.priority}</b>{q.question}{q.options.length>0&&<small>{q.options.join(" · ")}</small>}</div>)}
            {result.contradictions.length>0&&<><h3>Contradictions / ambiguity</h3>{result.contradictions.map((x,i)=><div className="item conflict" key={i}>{x.text}</div>)}</>}
            <div className="response-editor">
              <div className="response-editor-head"><h3>Edit AI response</h3><button onClick={()=>setEditingResponse(!editingResponse)}>{editingResponse?"Cancel":"Edit response"}</button></div>
              {editingResponse ? <><textarea value={editedResponse} onChange={e=>setEditedResponse(e.target.value)} /><button className="save-response" onClick={saveEditedResponse}>Save edited response</button></> :
                <pre>{editedResponse || markdownFrom(result)}</pre>}
            </div>
            <div className="actions"><button onClick={()=>download("md")}>Download Markdown</button><button onClick={()=>download("json")}>Download JSON</button><button onClick={copyEmail}>Copy Client Email</button><button onClick={()=>window.print()}>Print / Save PDF</button></div>
            <div className="reply"><h3>Client replied?</h3><textarea value={reply} onChange={e=>setReply(e.target.value)} placeholder="Paste the client's reply here..."/><button onClick={()=>analyze(true)} disabled={loading || !reply.trim()}>{loading?"Re-briefing...":"Re-evaluate brief"}</button>
              {currentChatId && (library.find(x=>x.id===currentChatId)?.replyHistory || []).length>0 && <div className="reply-history"><h3>Client reply timeline</h3>{library.find(x=>x.id===currentChatId)?.replyHistory.map((item,index)=><div className="reply-record" key={item.id}><b>Reply {index+1} · {new Date(item.createdAt).toLocaleString()}</b><p>{item.text}</p></div>)}</div>}
            </div>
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
