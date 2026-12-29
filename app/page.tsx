"use client";

import { useState } from "react";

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
    <header><div className="brand">BRIEFREADY <b>AI</b></div><div className="tag">Requirement triage copilot</div></header>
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
  </main>;
}
