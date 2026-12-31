from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import os, re, json, urllib.request

app = FastAPI(title="BriefReady AI API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

class AnalyzeRequest(BaseModel):
    text: str
    domain: str = "auto"
class ReAnalyzeRequest(BaseModel):
    original: str
    reply: str
    previous: dict
class Item(BaseModel):
    category: str
    text: str
    source_quote: str | None = None
class Question(BaseModel):
    priority: str
    question: str
    options: list[str] = []
class Analysis(BaseModel):
    domain: str
    readiness_score: int
    confirmed: list[Item]
    missing: list[Item]
    questions: list[Question]
    contradictions: list[Item]
    warning: str | None = None

BLUEPRINTS = {
 "web": ["platform","authentication","user roles","hosting","timeline","budget","design"],
 "mobile": ["platform","authentication","notifications","offline mode","app store","timeline","budget"],
 "ecommerce": ["platform","payments","delivery","inventory","authentication","timeline","budget","returns"],
 "saas": ["platform","authentication","roles","billing","api","security","timeline","budget","hosting"]
}
LABELS = {"platform":"Platform","authentication":"Authentication","user roles":"User roles","hosting":"Hosting",
"timeline":"Timeline","budget":"Budget","design":"Design","notifications":"Notifications","offline mode":"Offline mode",
"app store":"App store","payments":"Payments","delivery":"Delivery","inventory":"Inventory","returns":"Returns",
"billing":"Billing","api":"API","security":"Security","roles":"Roles"}

def detect_domain(text):
    t=text.lower()
    if any(x in t for x in ["e-commerce","ecommerce","bakery","shop","checkout","payment"]): return "ecommerce"
    if any(x in t for x in ["android","ios","mobile app","app store"]): return "mobile"
    if any(x in t for x in ["saas","api","subscription","dashboard"]): return "saas"
    return "web"

def sentence(text, pattern):
    m=re.search(pattern,text,re.I)
    if not m:return None
    start=max(text.rfind(".",0,m.start())+1,text.rfind("\n",0,m.start())+1)
    end=text.find(".",m.end())
    if end<0:end=len(text)
    return text[start:end].strip()

def deterministic(text, domain):
    domain=domain if domain!="auto" else detect_domain(text)
    facts=[]; missing=[]; questions=[]; contradictions=[]
    patterns=[
      ("domain",r"(e-commerce|ecommerce|bakery|mobile app|saas|web app|website)", "Project domain"),
      ("timeline",r"(by|within|in)\s+(next\s+\w+|\d+\s+(day|week|month)s?|[a-z]+\s+\d{1,2})", "Timeline"),
      ("budget",r"(budget\s+(is\s+)?[\w$€£,\s]+|₹[\d,]+|\$\d[\d,]*)", "Budget"),
      ("platform",r"(android|ios|web|website|browser|cross-platform)", "Platform"),
      ("payments",r"(upi|cards?|cod|cash on delivery|payment gateway|stripe|razorpay)", "Payments"),
      ("authentication",r"(login|sign up|signup|auth|account)", "Authentication"),
      ("delivery",r"(delivery|shipping|rider|courier|zones?)", "Delivery"),
      ("roles",r"(admin|customer|vendor|manager|role)", "User roles")
    ]
    for key,patt,label in patterns:
        quote=sentence(text,patt)
        if quote:facts.append(Item(category=label,text=quote.strip(),source_quote=quote.strip()))
    for key in BLUEPRINTS.get(domain,BLUEPRINTS["web"]):
        found=any(key in x.category.lower() or key in (x.text.lower()) for x in facts)
        if not found:
            missing.append(Item(category=LABELS[key],text=f"Clarify {LABELS[key].lower()} requirements."))
            questions.append(Question(priority="Must answer before quote",question=f"Which {LABELS[key].lower()} approach do you want?",options=[]))
    for buzz in ["modern","fast","scalable","easy","simple","beautiful"]:
        if re.search(r"\b"+buzz+r"\b",text,re.I):
            contradictions.append(Item(category="Ambiguous term",text=f"“{buzz}” is subjective; clarify measurable expectations.",source_quote=buzz))
    if re.search(r"(1 week|7 days|next week)",text,re.I) and re.search(r"(custom ai|erp|complex|enterprise)",text,re.I):
        contradictions.append(Item(category="Contradiction risk",text="A very short timeline conflicts with complex custom scope.",source_quote="short timeline + complex scope"))
    coverage=len(facts)/(len(facts)+len(missing)) if facts or missing else 0
    score=max(0,min(100,round(coverage*100)))
    return Analysis(domain=domain,readiness_score=score,confirmed=facts,missing=missing,questions=questions,contradictions=contradictions)

def optional_llm(text, base):
    key=os.getenv("OPENAI_API_KEY")
    if not key:return base
    prompt=f"""Improve this requirement analysis. Preserve exact source quotes from input.
Return JSON with confirmed [{category,text,source_quote}], missing [{category,text}], questions [{priority,question,options}], contradictions [{category,text,source_quote}], readiness_score.
Input: {text}
Current: {base.model_dump_json()}"""
    data=json.dumps({"model":os.getenv("OPENAI_MODEL","gpt-4o-mini"),"messages":[{"role":"user","content":prompt}],"response_format":{"type":"json_object"}}).encode()
    req=urllib.request.Request("https://api.openai.com/v1/chat/completions",data=data,headers={"Authorization":f"Bearer {key}","Content-Type":"application/json"})
    try:
        with urllib.request.urlopen(req,timeout=20) as r: out=json.loads(r.read())
        obj=json.loads(out["choices"][0]["message"]["content"])
        return Analysis(domain=base.domain,readiness_score=obj.get("readiness_score",base.readiness_score),
          confirmed=[Item(**x) for x in obj.get("confirmed",[])],missing=[Item(**x) for x in obj.get("missing",[])],
          questions=[Question(**x) for x in obj.get("questions",[])],contradictions=[Item(**x) for x in obj.get("contradictions",[])])
    except Exception as e:
        base.warning=f"LLM unavailable; deterministic analysis shown. ({e})"
        return base

@app.post("/api/analyze",response_model=Analysis)
def analyze(req:AnalyzeRequest):
    if len(req.text.strip())<5:raise HTTPException(400,"Request text is too short.")
    base=deterministic(req.text,req.domain)
    return optional_llm(req.text,base)

@app.post("/api/reanalyze",response_model=Analysis)
def reanalyze(req:ReAnalyzeRequest):
    if not req.reply.strip():raise HTTPException(400,"Paste a client reply first.")
    combined=req.original+"\n\nCLIENT REPLY:\n"+req.reply
    base=deterministic(combined,"auto")
    previous=req.previous
    if previous:
        new_confirmed=base.confirmed
        prior_confirmed=[Item(**x) for x in previous.get("confirmed",[])]
        base.confirmed=prior_confirmed+new_confirmed
        base.confirmed=list({(x.category,x.text,x.source_quote):x for x in base.confirmed}.values())
        base.missing=[x for x in base.missing if not any(x.category.lower() in y.text.lower() or x.category.lower() in y.category.lower() for y in base.confirmed)]
        base.questions=[q for q in base.questions if not any(
            q.question.lower() in y.text.lower()
            or y.category.lower() in q.question.lower()
            or y.text.lower() in q.question.lower()
            for y in base.confirmed
        )]
    base.readiness_score=min(100,base.readiness_score+30)
    return optional_llm(combined,base)
