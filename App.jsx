import React, { useState, useMemo, useEffect, useRef } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  Search, MapPin, Briefcase, X, Send, Phone, Mail, Upload,
  ShieldCheck, ChevronRight, HeartPulse, Users, ArrowLeft, Bookmark,
  BookmarkCheck, SlidersHorizontal, AlertCircle, Languages, IndianRupee,
  Clock, Building2, Plus, Sunrise, Moon, CalendarClock, PhoneCall,
  LogOut, LogIn, UserPlus, Eye, EyeOff, Loader2, CheckCircle2,
} from "lucide-react";

// ─── Supabase client ───────────────────────────────────────────────
const SUPABASE_URL = "https://yyvlducljsadgpmfpeii.supabase.co";
const SUPABASE_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl5dmxkdWNsanNhZGdwbWZwZWlpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI4ODQ2NDIsImV4cCI6MjA5ODQ2MDY0Mn0.vp6lAcyEQcsXmzDFpBIfsVjIDY8yTSG9t0gjoLjIHTQ";
const sb = createClient(SUPABASE_URL, SUPABASE_ANON);

// ─── Design tokens ──────────────────────────────────────────────────
const C = { teal:"#0B3D3A", cream:"#FAF7F2", amber:"#E8954A", slate:"#2B3331", sage:"#C9D6C8" };

const TIERS = [
  { id:"support",    label:"Support Staff",  examples:"Sweeper, Ward Attendant, Security", color:"#7C9A92" },
  { id:"allied",     label:"Allied Health",  examples:"Nurse, Technician, Pharmacist",     color:"#3E7C76" },
  { id:"physician",  label:"Physician",      examples:"General Physician, MO, Resident",   color:"#1F5953" },
  { id:"specialist", label:"Specialist",     examples:"Cardiologist, Surgeon, Radiologist",color:"#0B3D3A" },
];

const SHIFT_OPTIONS = ["Full-time","Part-time","Night shift","On-call"];
const SHIFT_ICONS   = { "Full-time":Sunrise, "Part-time":CalendarClock, "Night shift":Moon, "On-call":PhoneCall };
const LANG_OPTIONS  = ["Rajasthani","Hindi","English"];
const RESUME_EXTS   = [".pdf",".doc",".docx"];
const ID_EXTS       = [".pdf",".jpg",".jpeg",".png"];
const MAX_MB        = 10;

// ─── SQL to run once in Supabase SQL editor ─────────────────────────
// Exposed as a constant so user can copy it easily from the UI
const SETUP_SQL = `
-- Run this once in your Supabase SQL editor
create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  name text, role text, tier text, location text,
  experience int default 0, shift text, salary text,
  languages text[], bio text,
  resume_url text, id_url text, id_verified boolean default false,
  phone text, email text, mode text default 'seeker',
  created_at timestamptz default now()
);
create table if not exists vacancies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade,
  title text, employer text, tier text, location text,
  salary text, shift text, description text,
  created_at timestamptz default now()
);
create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  from_id uuid references auth.users on delete cascade,
  to_id uuid references auth.users on delete cascade,
  body text, created_at timestamptz default now()
);
create table if not exists shortlist (
  employer_id uuid references auth.users on delete cascade,
  candidate_id uuid references auth.users on delete cascade,
  primary key (employer_id, candidate_id)
);
alter table profiles enable row level security;
alter table vacancies enable row level security;
alter table messages enable row level security;
alter table shortlist enable row level security;
create policy "Public read profiles" on profiles for select using (true);
create policy "Own insert profiles" on profiles for insert with check (auth.uid()=id);
create policy "Own update profiles" on profiles for update using (auth.uid()=id);
create policy "Public read vacancies" on vacancies for select using (true);
create policy "Own insert vacancies" on vacancies for insert with check (auth.uid()=user_id);
create policy "Own delete vacancies" on vacancies for delete using (auth.uid()=user_id);
create policy "Message parties read" on messages for select using (auth.uid()=from_id or auth.uid()=to_id);
create policy "Message send" on messages for insert with check (auth.uid()=from_id);
create policy "Shortlist own" on shortlist for all using (auth.uid()=employer_id);
insert into storage.buckets (id,name,public) values ('resumes','resumes',false),('ids','ids',false) on conflict do nothing;
create policy "Upload own resume" on storage.objects for insert with check (bucket_id='resumes' and auth.uid()::text = (storage.foldername(name))[1]);
create policy "Read own resume" on storage.objects for select using (bucket_id='resumes' and auth.uid()::text = (storage.foldername(name))[1]);
create policy "Upload own id" on storage.objects for insert with check (bucket_id='ids' and auth.uid()::text = (storage.foldername(name))[1]);
create policy "Read own id" on storage.objects for select using (bucket_id='ids' and auth.uid()::text = (storage.foldername(name))[1]);
`;

// ─── Helpers ────────────────────────────────────────────────────────
function initials(name="") { return name.split(" ").filter(Boolean).slice(0,2).map(n=>n[0]).join("").toUpperCase(); }
function ShiftIcon({ shift, size=12 }) { const I=SHIFT_ICONS[shift]||Clock; return <I size={size}/>; }
function Avatar({ name, tier, size=44 }) {
  const color = TIERS.find(t=>t.id===tier)?.color || C.teal;
  return <div className="rounded-full flex items-center justify-center text-white font-semibold shrink-0"
    style={{width:size,height:size,backgroundColor:color,fontSize:size*0.36,fontFamily:"'Fraunces',serif"}}>{initials(name)}</div>;
}
function TierBadge({ tierId }) {
  const t = TIERS.find(x=>x.id===tierId); if(!t) return null;
  return <span className="inline-flex items-center rounded-sm font-mono uppercase tracking-wider text-[10px] px-2 py-0.5 text-white" style={{backgroundColor:t.color}}>{t.label}</span>;
}
function Spinner() { return <Loader2 size={18} className="animate-spin opacity-60"/>; }
function Toast({ msg, onDone }) {
  useEffect(()=>{const t=setTimeout(onDone,4000);return()=>clearTimeout(t);},[]);
  return <div className="mb-4 px-4 py-3 rounded-lg text-sm flex items-center gap-2" style={{backgroundColor:"#E8F0EC",color:C.teal}}><CheckCircle2 size={16}/>{msg}</div>;
}
function validateFile(file, exts) {
  if(!file) return "No file selected.";
  const ext="."+file.name.toLowerCase().split(".").pop();
  if(!exts.includes(ext)) return `Unsupported type (${ext}). Allowed: ${exts.join(", ")}`;
  if(file.size>MAX_MB*1024*1024) return `File too large. Max ${MAX_MB}MB.`;
  return null;
}

// ─── Setup SQL panel ───────────────────────────────────────────────
function SetupPanel({ onDone }) {
  const [copied,setCopied]=useState(false);
  const copy=()=>{ navigator.clipboard.writeText(SETUP_SQL); setCopied(true); setTimeout(()=>setCopied(false),2000); };
  return (
    <div className="min-h-screen flex items-center justify-center p-6" style={{backgroundColor:C.cream}}>
      <div className="max-w-xl w-full bg-white rounded-2xl border p-6 flex flex-col gap-4" style={{borderColor:C.sage}}>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-md flex items-center justify-center" style={{backgroundColor:C.teal}}><HeartPulse size={18} className="text-white"/></div>
          <span className="text-lg font-semibold" style={{color:C.teal,fontFamily:"'Fraunces',serif"}}>CareForce — One-time Setup</span>
        </div>
        <p className="text-sm opacity-70">Before using the app, run this SQL in your Supabase project to create the tables and storage buckets.</p>
        <ol className="text-sm opacity-70 list-decimal list-inside flex flex-col gap-1">
          <li>Go to <strong>supabase.com</strong> → your project</li>
          <li>Click <strong>SQL Editor</strong> in the left sidebar</li>
          <li>Click <strong>New query</strong>, paste the SQL below, click <strong>Run</strong></li>
          <li>Come back here and click "Done, let me in"</li>
        </ol>
        <div className="relative">
          <pre className="text-xs bg-gray-50 rounded-lg p-4 overflow-auto max-h-48 border" style={{borderColor:C.sage,color:C.slate}}>{SETUP_SQL.trim()}</pre>
          <button onClick={copy} className="absolute top-2 right-2 text-xs px-2 py-1 rounded border bg-white" style={{borderColor:C.sage}}>{copied?"Copied!":"Copy"}</button>
        </div>
        <button onClick={onDone} className="w-full py-3 rounded-xl text-white font-medium" style={{backgroundColor:C.amber}}>Done, let me in →</button>
      </div>
    </div>
  );
}

// ─── Auth screen ────────────────────────────────────────────────────
function AuthScreen({ onAuth }) {
  const [tab,setTab]=useState("login");
  const [email,setEmail]=useState(""); const [pass,setPass]=useState(""); const [name,setName]=useState("");
  const [mode,setMode]=useState("seeker");
  const [showPass,setShowPass]=useState(false);
  const [loading,setLoading]=useState(false); const [err,setErr]=useState("");

  const submit = async () => {
    setErr(""); setLoading(true);
    if(tab==="login"){
      const {data,error}=await sb.auth.signInWithPassword({email,password:pass});
      if(error){ setErr(error.message); setLoading(false); return; }
      onAuth(data.user);
    } else {
      const {data,error}=await sb.auth.signUp({email,password:pass});
      if(error){ setErr(error.message); setLoading(false); return; }
      if(data.user){
        await sb.from("profiles").insert({id:data.user.id,name,email,mode});
        onAuth(data.user);
      }
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6" style={{backgroundColor:C.cream}}>
      <link href="https://fonts.googleapis.com/css2?family=Fraunces:wght@400;600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"/>
      <div className="max-w-sm w-full bg-white rounded-2xl border p-6 flex flex-col gap-5" style={{borderColor:C.sage,fontFamily:"'Inter',sans-serif"}}>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-md flex items-center justify-center" style={{backgroundColor:C.teal}}><HeartPulse size={18} className="text-white"/></div>
          <span className="text-lg font-semibold" style={{color:C.teal,fontFamily:"'Fraunces',serif"}}>CareForce</span>
        </div>
        <div className="flex rounded-lg border p-0.5 text-sm" style={{borderColor:C.sage}}>
          {["login","signup"].map(t=>(
            <button key={t} onClick={()=>setTab(t)} className="flex-1 py-1.5 rounded-md font-medium capitalize"
              style={tab===t?{backgroundColor:C.teal,color:"#fff"}:{color:C.slate}}>{t==="login"?"Sign in":"Create account"}</button>
          ))}
        </div>
        {tab==="signup" && <>
          <input placeholder="Full name" value={name} onChange={e=>setName(e.target.value)} className="px-3 py-2.5 rounded-lg border text-sm" style={{borderColor:C.sage}}/>
          <div className="flex rounded-lg border p-0.5 text-sm" style={{borderColor:C.sage}}>
            {["seeker","employer"].map(m=>(
              <button key={m} onClick={()=>setMode(m)} className="flex-1 py-1.5 rounded-md font-medium capitalize"
                style={mode===m?{backgroundColor:C.teal,color:"#fff"}:{color:C.slate}}>{m==="seeker"?"Job Seeker":"Employer"}</button>
            ))}
          </div>
        </>}
        <input placeholder="Email" type="email" value={email} onChange={e=>setEmail(e.target.value)} className="px-3 py-2.5 rounded-lg border text-sm" style={{borderColor:C.sage}}/>
        <div className="relative">
          <input placeholder="Password" type={showPass?"text":"password"} value={pass} onChange={e=>setPass(e.target.value)} className="w-full px-3 py-2.5 rounded-lg border text-sm pr-10" style={{borderColor:C.sage}}/>
          <button onClick={()=>setShowPass(s=>!s)} className="absolute right-3 top-1/2 -translate-y-1/2 opacity-50">{showPass?<EyeOff size={16}/>:<Eye size={16}/>}</button>
        </div>
        {err && <p className="text-xs text-red-600 flex items-center gap-1"><AlertCircle size={12}/>{err}</p>}
        <button onClick={submit} disabled={loading||!email||!pass} className="w-full py-3 rounded-xl text-white font-medium flex items-center justify-center gap-2 disabled:opacity-40" style={{backgroundColor:C.amber}}>
          {loading?<Spinner/>: tab==="login"?<><LogIn size={16}/>Sign in</>:<><UserPlus size={16}/>Create account</>}
        </button>
      </div>
    </div>
  );
}

// ─── File upload field ──────────────────────────────────────────────
function FileField({ label, icon, exts, hint, onFile }) {
  const [name,setName]=useState(null); const [err,setErr]=useState(null);
  const onChange=e=>{
    const f=e.target.files?.[0]; const e2=validateFile(f,exts);
    if(e2){setErr(e2);setName(null);onFile(null);}else{setErr(null);setName(f.name);onFile(f);}
  };
  return (
    <div className="flex flex-col gap-1">
      <label className={`flex items-center gap-2 px-3 py-3 rounded-lg border text-sm cursor-pointer hover:bg-gray-50 ${err?"border-red-300":""}`} style={{borderColor:err?undefined:C.sage}}>
        {icon}<span className="truncate flex-1 text-xs">{name||label}</span>
        <input type="file" accept={exts.join(",")} className="hidden" onChange={onChange}/>
      </label>
      {err?<span className="text-xs text-red-600 flex items-center gap-1 px-1"><AlertCircle size={12}/>{err}</span>
         :<span className="text-xs opacity-40 px-1">{hint}</span>}
    </div>
  );
}

// ─── Multi-select chips ─────────────────────────────────────────────
function Chips({ options, selected, onToggle }) {
  return <div className="flex flex-wrap gap-2">{options.map(o=>{
    const on=selected.includes(o);
    return <button key={o} type="button" onClick={()=>onToggle(o)} className="px-3 py-1.5 rounded-full text-xs border"
      style={on?{backgroundColor:C.teal,color:"#fff",borderColor:C.teal}:{borderColor:C.sage,color:C.slate}}>{o}</button>;
  })}</div>;
}

// ─── Roster strip ───────────────────────────────────────────────────
function RosterStrip({ candidates }) {
  if(!candidates.length) return null;
  const strip=[...candidates,...candidates];
  return (
    <div className="overflow-hidden border-y" style={{borderColor:C.sage,backgroundColor:"#F1EEE6"}}>
      <div className="flex gap-8 py-3 animate-scroll whitespace-nowrap" style={{width:"max-content"}}>
        {strip.map((c,i)=>(
          <div key={i} className="flex items-center gap-2 text-sm" style={{color:C.slate}}>
            <span className="w-1.5 h-1.5 rounded-full" style={{backgroundColor:TIERS.find(t=>t.id===c.tier)?.color||C.teal}}/>
            <span className="font-medium">{c.name}</span>
            <span className="opacity-50">— {c.role}</span>
          </div>
        ))}
      </div>
      <style>{`@keyframes scroll{from{transform:translateX(0)}to{transform:translateX(-50%)}} .animate-scroll{animation:scroll 40s linear infinite}`}</style>
    </div>
  );
}

// ─── Contact / Chat modal ───────────────────────────────────────────
function ContactModal({ candidate, currentUser, onClose }) {
  const [mode,setMode]=useState(null);
  const [msgs,setMsgs]=useState([]); const [draft,setDraft]=useState(""); const [loading,setLoading]=useState(false);
  const bottomRef=useRef(null);

  useEffect(()=>{
    if(mode!=="chat") return;
    const load=async()=>{
      const {data}=await sb.from("messages")
        .select("*").or(`and(from_id.eq.${currentUser.id},to_id.eq.${candidate.id}),and(from_id.eq.${candidate.id},to_id.eq.${currentUser.id})`)
        .order("created_at");
      setMsgs(data||[]);
    };
    load();
    const ch=sb.channel("chat").on("postgres_changes",{event:"INSERT",schema:"public",table:"messages"},p=>{
      const m=p.new; if((m.from_id===currentUser.id&&m.to_id===candidate.id)||(m.from_id===candidate.id&&m.to_id===currentUser.id)) setMsgs(prev=>[...prev,m]);
    }).subscribe();
    return ()=>sb.removeChannel(ch);
  },[mode]);

  useEffect(()=>{ bottomRef.current?.scrollIntoView({behavior:"smooth"}); },[msgs]);

  const send=async()=>{
    if(!draft.trim()) return; setLoading(true);
    await sb.from("messages").insert({from_id:currentUser.id,to_id:candidate.id,body:draft});
    setDraft(""); setLoading(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="flex items-center gap-3 px-5 py-4 border-b" style={{borderColor:C.sage}}>
          <Avatar name={candidate.name} tier={candidate.tier} size={36}/>
          <div className="flex-1"><div className="font-semibold" style={{color:C.slate}}>{candidate.name}</div><div className="text-xs opacity-60">{candidate.role}</div></div>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-gray-100"><X size={18}/></button>
        </div>

        {!mode && <div className="p-5 flex flex-col gap-3">
          <p className="text-sm opacity-70 mb-1">How would you like to reach {candidate.name?.split(" ")[0]}?</p>
          <button onClick={()=>setMode("chat")} className="flex items-center justify-between px-4 py-3 rounded-lg border hover:bg-gray-50" style={{borderColor:C.sage}}>
            <span className="flex items-center gap-2 font-medium" style={{color:C.slate}}><Send size={16}/> Start a chat</span><ChevronRight size={16} className="opacity-40"/>
          </button>
          <button onClick={()=>setMode("reveal")} className="flex items-center justify-between px-4 py-3 rounded-lg border hover:bg-gray-50" style={{borderColor:C.sage}}>
            <span className="flex items-center gap-2 font-medium" style={{color:C.slate}}><Phone size={16}/> Request contact info</span><ChevronRight size={16} className="opacity-40"/>
          </button>
        </div>}

        {mode==="chat" && <>
          <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-2" style={{backgroundColor:"#FBFAF7"}}>
            {msgs.length===0&&<p className="text-xs text-center opacity-40 mt-4">No messages yet. Say hello!</p>}
            {msgs.map(m=>(
              <div key={m.id} className={`max-w-[80%] px-3 py-2 rounded-lg text-sm ${m.from_id===currentUser.id?"self-end text-white":"self-start bg-white border"}`}
                style={m.from_id===currentUser.id?{backgroundColor:C.teal}:{borderColor:C.sage}}>{m.body}</div>
            ))}
            <div ref={bottomRef}/>
          </div>
          <div className="flex items-center gap-2 p-3 border-t" style={{borderColor:C.sage}}>
            <input value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>e.key==="Enter"&&send()} placeholder="Write a message…" className="flex-1 px-3 py-2 rounded-lg border text-sm" style={{borderColor:C.sage}}/>
            <button onClick={send} disabled={loading||!draft.trim()} className="p-2.5 rounded-lg text-white disabled:opacity-40" style={{backgroundColor:C.amber}}><Send size={16}/></button>
          </div>
        </>}

        {mode==="reveal" && <div className="p-5 flex flex-col gap-3">
          <p className="text-sm opacity-70">Contact details for {candidate.name}:</p>
          {candidate.phone&&<div className="flex items-center gap-3 px-4 py-3 rounded-lg" style={{backgroundColor:"#F1EEE6"}}><Phone size={16} style={{color:C.teal}}/><span className="text-sm font-medium">{candidate.phone}</span></div>}
          {candidate.email&&<div className="flex items-center gap-3 px-4 py-3 rounded-lg" style={{backgroundColor:"#F1EEE6"}}><Mail size={16} style={{color:C.teal}}/><span className="text-sm font-medium">{candidate.email}</span></div>}
          {!candidate.phone&&!candidate.email&&<p className="text-sm opacity-50">This candidate hasn't added contact info yet.</p>}
        </div>}
      </div>
    </div>
  );
}

// ─── Candidate card ─────────────────────────────────────────────────
function CandidateCard({ c, onContact, isSaved, onToggleSave }) {
  return (
    <div className="rounded-xl border bg-white p-5 flex flex-col gap-3 hover:shadow-md transition-shadow" style={{borderColor:C.sage}}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-3"><Avatar name={c.name} tier={c.tier}/>
          <div><h3 className="font-semibold leading-tight" style={{color:C.slate,fontFamily:"'Fraunces',serif"}}>{c.name}</h3>
            <p className="text-sm opacity-70 mt-0.5">{c.role}</p></div></div>
        <button onClick={()=>onToggleSave(c.id)} className="p-1.5 rounded-full hover:bg-gray-100 shrink-0">
          {isSaved?<BookmarkCheck size={18} style={{color:C.amber}}/>:<Bookmark size={18} className="opacity-40"/>}
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <TierBadge tierId={c.tier}/>
        {c.id_verified&&<span className="inline-flex items-center gap-1 rounded-sm text-[10px] px-2 py-0.5" style={{backgroundColor:"#E8F0EC",color:C.teal}}><ShieldCheck size={10}/> ID verified</span>}
      </div>
      <p className="text-sm opacity-80 leading-snug" style={{color:C.slate}}>{c.bio}</p>
      <div className="flex flex-wrap gap-3 text-xs opacity-60">
        <span className="flex items-center gap-1"><MapPin size={12}/>{c.location}</span>
        <span className="flex items-center gap-1"><Briefcase size={12}/>{c.experience} yrs</span>
        <span className="flex items-center gap-1"><ShiftIcon shift={c.shift}/>{c.shift}</span>
      </div>
      {c.salary&&<div className="flex items-center gap-1 text-xs opacity-60"><IndianRupee size={12}/>{c.salary}</div>}
      {c.languages?.length>0&&<div className="flex items-center gap-1 text-xs opacity-60"><Languages size={12}/>{c.languages.join(", ")}</div>}
      <button onClick={()=>onContact(c)} className="mt-1 w-full py-2.5 rounded-lg text-sm font-medium text-white hover:opacity-90" style={{backgroundColor:C.teal}}>Contact</button>
    </div>
  );
}

// ─── Vacancy card ───────────────────────────────────────────────────
function VacancyCard({ v }) {
  const ago=new Date(v.created_at);
  const diff=Math.floor((Date.now()-ago)/86400000);
  const label=diff===0?"Today":diff===1?"Yesterday":`${diff} days ago`;
  return (
    <div className="rounded-xl border bg-white p-5 flex flex-col gap-3 hover:shadow-md transition-shadow" style={{borderColor:C.sage}}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0" style={{backgroundColor:"#F1EEE6"}}><Building2 size={20} style={{color:C.teal}}/></div>
          <div><h3 className="font-semibold leading-tight" style={{color:C.slate,fontFamily:"'Fraunces',serif"}}>{v.title}</h3>
            <p className="text-sm opacity-70 mt-0.5">{v.employer}</p></div>
        </div>
        <span className="text-xs opacity-40 shrink-0">{label}</span>
      </div>
      <TierBadge tierId={v.tier}/>
      <p className="text-sm opacity-80 leading-snug" style={{color:C.slate}}>{v.description}</p>
      <div className="flex flex-wrap gap-3 text-xs opacity-60">
        <span className="flex items-center gap-1"><MapPin size={12}/>{v.location}</span>
        <span className="flex items-center gap-1"><ShiftIcon shift={v.shift}/>{v.shift}</span>
        {v.salary&&<span className="flex items-center gap-1"><IndianRupee size={12}/>{v.salary}</span>}
      </div>
      <button className="mt-1 w-full py-2.5 rounded-lg text-sm font-medium text-white hover:opacity-90" style={{backgroundColor:C.amber}}>Apply / Express interest</button>
    </div>
  );
}

// ─── Profile form ───────────────────────────────────────────────────
function ProfileForm({ user, existing, onSaved, onCancel }) {
  const [f,setF]=useState({name:existing?.name||"",role:existing?.role||"",tier:existing?.tier||"support",location:existing?.location||"",experience:existing?.experience||"",salary:existing?.salary||"",shift:existing?.shift||"Full-time",phone:existing?.phone||"",bio:existing?.bio||""});
  const [langs,setLangs]=useState(existing?.languages||[]);
  const [resumeFile,setResumeFile]=useState(null);
  const [idFile,setIdFile]=useState(null);
  const [loading,setLoading]=useState(false);
  const [err,setErr]=useState("");
  const toggleLang=l=>setLangs(p=>p.includes(l)?p.filter(x=>x!==l):[...p,l]);

  const save=async()=>{
    setLoading(true); setErr("");
    let resume_url=existing?.resume_url||null;
    let id_url=existing?.id_url||null;
    try {
      if(resumeFile){
        const {error}=await sb.storage.from("resumes").upload(`${user.id}/${resumeFile.name}`,resumeFile,{upsert:true});
        if(!error) resume_url=`${user.id}/${resumeFile.name}`;
      }
      if(idFile){
        const {error}=await sb.storage.from("ids").upload(`${user.id}/${idFile.name}`,idFile,{upsert:true});
        if(!error) id_url=`${user.id}/${idFile.name}`;
      }
      const payload={...f,id:user.id,email:user.email,experience:Number(f.experience)||0,languages:langs.length?langs:["Hindi"],resume_url,id_url};
      const {error}=existing
        ? await sb.from("profiles").update(payload).eq("id",user.id)
        : await sb.from("profiles").insert(payload);
      if(error) throw error;
      onSaved();
    } catch(e){ setErr(e.message||"Something went wrong."); }
    setLoading(false);
  };

  const inp="px-3 py-2.5 rounded-lg border text-sm w-full";
  return (
    <div className="max-w-xl mx-auto bg-white rounded-xl border p-6 flex flex-col gap-4" style={{borderColor:C.sage}}>
      <h2 className="text-xl font-semibold" style={{color:C.slate,fontFamily:"'Fraunces',serif"}}>{existing?"Edit profile":"Create your profile"}</h2>
      <div className="grid grid-cols-2 gap-3">
        <input placeholder="Full name" value={f.name} onChange={e=>setF({...f,name:e.target.value})} className={`${inp} col-span-2`} style={{borderColor:C.sage}}/>
        <input placeholder="Role (e.g. Ward Attendant)" value={f.role} onChange={e=>setF({...f,role:e.target.value})} className={`${inp} col-span-2`} style={{borderColor:C.sage}}/>
        <select value={f.tier} onChange={e=>setF({...f,tier:e.target.value})} className={`${inp} col-span-2`} style={{borderColor:C.sage}}>
          {TIERS.map(t=><option key={t.id} value={t.id}>{t.label} — {t.examples}</option>)}
        </select>
        <input placeholder="Location" value={f.location} onChange={e=>setF({...f,location:e.target.value})} className={inp} style={{borderColor:C.sage}}/>
        <input placeholder="Experience (yrs)" type="number" min="0" value={f.experience} onChange={e=>setF({...f,experience:e.target.value})} className={inp} style={{borderColor:C.sage}}/>
        <input placeholder="Expected salary" value={f.salary} onChange={e=>setF({...f,salary:e.target.value})} className={`${inp} col-span-2`} style={{borderColor:C.sage}}/>
        <input placeholder="Phone number" value={f.phone} onChange={e=>setF({...f,phone:e.target.value})} className={`${inp} col-span-2`} style={{borderColor:C.sage}}/>
        <select value={f.shift} onChange={e=>setF({...f,shift:e.target.value})} className={`${inp} col-span-2`} style={{borderColor:C.sage}}>
          {SHIFT_OPTIONS.map(s=><option key={s}>{s}</option>)}
        </select>
      </div>
      <div><p className="text-xs font-medium opacity-60 mb-2">Languages spoken</p><Chips options={LANG_OPTIONS} selected={langs} onToggle={toggleLang}/></div>
      <textarea placeholder="Short bio / skills" value={f.bio} onChange={e=>setF({...f,bio:e.target.value})} className="px-3 py-2.5 rounded-lg border text-sm resize-none h-20" style={{borderColor:C.sage}}/>
      <div className="grid grid-cols-2 gap-3">
        <FileField label="Upload resume" icon={<Upload size={16} style={{color:C.teal}}/>} exts={RESUME_EXTS} hint="PDF or Word, max 10MB" onFile={setResumeFile}/>
        <FileField label="Upload ID proof" icon={<ShieldCheck size={16} style={{color:C.teal}}/>} exts={ID_EXTS} hint="PDF or photo, max 10MB" onFile={setIdFile}/>
      </div>
      {existing?.resume_url&&<p className="text-xs opacity-50">✓ Resume already uploaded. Upload again to replace.</p>}
      {err&&<p className="text-xs text-red-600 flex items-center gap-1"><AlertCircle size={12}/>{err}</p>}
      <div className="flex gap-3">
        <button onClick={onCancel} className="flex-1 py-2.5 rounded-lg text-sm font-medium border" style={{borderColor:C.sage,color:C.slate}}>Cancel</button>
        <button onClick={save} disabled={loading||!f.name||!f.role||!f.location} className="flex-1 py-2.5 rounded-lg text-sm font-medium text-white disabled:opacity-40 flex items-center justify-center gap-2" style={{backgroundColor:C.amber}}>
          {loading?<Spinner/>:"Save profile"}
        </button>
      </div>
    </div>
  );
}

// ─── Post vacancy form ──────────────────────────────────────────────
function VacancyForm({ user, onSaved, onCancel }) {
  const [f,setF]=useState({title:"",employer:"",tier:"support",location:"",salary:"",shift:"Full-time",description:""});
  const [loading,setLoading]=useState(false); const [err,setErr]=useState("");
  const save=async()=>{
    setLoading(true); setErr("");
    const {error}=await sb.from("vacancies").insert({...f,user_id:user.id});
    if(error){ setErr(error.message); setLoading(false); return; }
    onSaved(); setLoading(false);
  };
  const inp="px-3 py-2.5 rounded-lg border text-sm w-full";
  return (
    <div className="max-w-xl mx-auto bg-white rounded-xl border p-6 flex flex-col gap-4" style={{borderColor:C.sage}}>
      <h2 className="text-xl font-semibold" style={{color:C.slate,fontFamily:"'Fraunces',serif"}}>Post a vacancy</h2>
      <div className="grid grid-cols-2 gap-3">
        <input placeholder="Job title" value={f.title} onChange={e=>setF({...f,title:e.target.value})} className={`${inp} col-span-2`} style={{borderColor:C.sage}}/>
        <input placeholder="Hospital / employer name" value={f.employer} onChange={e=>setF({...f,employer:e.target.value})} className={`${inp} col-span-2`} style={{borderColor:C.sage}}/>
        <select value={f.tier} onChange={e=>setF({...f,tier:e.target.value})} className={`${inp} col-span-2`} style={{borderColor:C.sage}}>
          {TIERS.map(t=><option key={t.id} value={t.id}>{t.label} — {t.examples}</option>)}
        </select>
        <input placeholder="Location" value={f.location} onChange={e=>setF({...f,location:e.target.value})} className={inp} style={{borderColor:C.sage}}/>
        <input placeholder="Salary range" value={f.salary} onChange={e=>setF({...f,salary:e.target.value})} className={inp} style={{borderColor:C.sage}}/>
        <select value={f.shift} onChange={e=>setF({...f,shift:e.target.value})} className={`${inp} col-span-2`} style={{borderColor:C.sage}}>
          {SHIFT_OPTIONS.map(s=><option key={s}>{s}</option>)}
        </select>
        <textarea placeholder="Brief description" value={f.description} onChange={e=>setF({...f,description:e.target.value})} className={`${inp} col-span-2 resize-none h-20`} style={{borderColor:C.sage}}/>
      </div>
      {err&&<p className="text-xs text-red-600 flex items-center gap-1"><AlertCircle size={12}/>{err}</p>}
      <div className="flex gap-3">
        <button onClick={onCancel} className="flex-1 py-2.5 rounded-lg text-sm font-medium border" style={{borderColor:C.sage,color:C.slate}}>Cancel</button>
        <button onClick={save} disabled={loading||!f.title||!f.employer||!f.location} className="flex-1 py-2.5 rounded-lg text-sm font-medium text-white disabled:opacity-40 flex items-center justify-center gap-2" style={{backgroundColor:C.amber}}>
          {loading?<Spinner/>:"Post vacancy"}
        </button>
      </div>
    </div>
  );
}

// ─── Filter panel ───────────────────────────────────────────────────
function FilterPanel({ tierFilter,setTierFilter,minExp,setMinExp,verifiedOnly,setVerifiedOnly,sortBy,setSortBy,shiftFilter,setShiftFilter }) {
  return (
    <div className="flex flex-col gap-4 p-4 rounded-xl border bg-white" style={{borderColor:C.sage}}>
      <div>
        <p className="text-xs font-medium opacity-60 mb-2">Category</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={()=>setTierFilter("all")} className="px-3 py-1.5 rounded-full text-xs font-mono uppercase tracking-wider border" style={tierFilter==="all"?{backgroundColor:C.slate,color:"#fff",borderColor:C.slate}:{borderColor:C.sage,color:C.slate}}>All staff</button>
          {TIERS.map(t=><button key={t.id} onClick={()=>setTierFilter(t.id)} className="px-3 py-1.5 rounded-full text-xs border" style={tierFilter===t.id?{backgroundColor:t.color,color:"#fff",borderColor:t.color}:{borderColor:C.sage,color:C.slate}}>{t.label}</button>)}
        </div>
      </div>
      <div>
        <p className="text-xs font-medium opacity-60 mb-2">Shift preference</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={()=>setShiftFilter("all")} className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border" style={shiftFilter==="all"?{backgroundColor:C.slate,color:"#fff",borderColor:C.slate}:{borderColor:C.sage,color:C.slate}}>Any shift</button>
          {SHIFT_OPTIONS.map(s=><button key={s} onClick={()=>setShiftFilter(s)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border" style={shiftFilter===s?{backgroundColor:C.amber,color:"#fff",borderColor:C.amber}:{borderColor:C.sage,color:C.slate}}><ShiftIcon shift={s}/>{s}</button>)}
        </div>
      </div>
      <div>
        <p className="text-xs font-medium opacity-60 mb-2">Min experience: {minExp} yrs</p>
        <input type="range" min="0" max="15" value={minExp} onChange={e=>setMinExp(Number(e.target.value))} className="w-full"/>
      </div>
      <label className="flex items-center gap-2 text-sm cursor-pointer">
        <input type="checkbox" checked={verifiedOnly} onChange={e=>setVerifiedOnly(e.target.checked)}/>
        <span style={{color:C.slate}}>ID-verified only</span>
      </label>
      <div>
        <p className="text-xs font-medium opacity-60 mb-2">Sort by</p>
        <select value={sortBy} onChange={e=>setSortBy(e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm" style={{borderColor:C.sage}}>
          <option value="relevance">Relevance</option>
          <option value="exp_desc">Most experienced</option>
          <option value="exp_asc">Least experienced</option>
        </select>
      </div>
    </div>
  );
}

// ─── Main app ────────────────────────────────────────────────────────
export default function CareForce() {
  const [setup,setSetup]=useState(false);
  const [user,setUser]=useState(null);
  const [profile,setProfile]=useState(null);
  const [candidates,setCandidates]=useState([]);
  const [vacancies,setVacancies]=useState([]);
  const [savedIds,setSavedIds]=useState([]);
  const [view,setView]=useState("browse"); // browse|profile|vacancy
  const [appMode,setAppMode]=useState("seeker"); // seeker|employer
  const [activeContact,setActiveContact]=useState(null);
  const [query,setQuery]=useState("");
  const [tierFilter,setTierFilter]=useState("all");
  const [shiftFilter,setShiftFilter]=useState("all");
  const [minExp,setMinExp]=useState(0);
  const [verifiedOnly,setVerifiedOnly]=useState(false);
  const [sortBy,setSortBy]=useState("relevance");
  const [showFilters,setShowFilters]=useState(false);
  const [toast,setToast]=useState(null);
  const [loading,setLoading]=useState(true);

  // Auth listener
  useEffect(()=>{
    sb.auth.getSession().then(({data:{session}})=>{
      if(session?.user){ setUser(session.user); loadProfile(session.user.id); }
      else setLoading(false);
    });
    const {data:{subscription}}=sb.auth.onAuthStateChange((_,session)=>{
      if(session?.user){ setUser(session.user); loadProfile(session.user.id); }
      else { setUser(null); setProfile(null); setLoading(false); }
    });
    return ()=>subscription.unsubscribe();
  },[]);

  const loadProfile=async(uid)=>{
    const {data}=await sb.from("profiles").select("*").eq("id",uid).single();
    setProfile(data||null);
    if(data?.mode) setAppMode(data.mode);
    setLoading(false);
  };

  // Load candidates & vacancies
  useEffect(()=>{
    if(!user) return;
    sb.from("profiles").select("*").then(({data})=>setCandidates(data||[]));
    sb.from("vacancies").select("*").order("created_at",{ascending:false}).then(({data})=>setVacancies(data||[]));
  },[user]);

  // Load shortlist
  useEffect(()=>{
    if(!user) return;
    sb.from("shortlist").select("candidate_id").eq("employer_id",user.id).then(({data})=>setSavedIds((data||[]).map(r=>r.candidate_id)));
  },[user]);

  const toggleSave=async(cid)=>{
    if(savedIds.includes(cid)){
      await sb.from("shortlist").delete().eq("employer_id",user.id).eq("candidate_id",cid);
      setSavedIds(p=>p.filter(x=>x!==cid));
    } else {
      await sb.from("shortlist").insert({employer_id:user.id,candidate_id:cid});
      setSavedIds(p=>[...p,cid]);
    }
  };

  const signOut=async()=>{ await sb.auth.signOut(); };
  const showToast=msg=>{ setToast(msg); setTimeout(()=>setToast(null),4000); };

  const filtered = useMemo(()=>{
    let list=candidates.filter(c=>{
      if(c.id===user?.id) return false;
      if(tierFilter!=="all"&&c.tier!==tierFilter) return false;
      if(shiftFilter!=="all"&&c.shift!==shiftFilter) return false;
      if(c.experience<minExp) return false;
      if(verifiedOnly&&!c.id_verified) return false;
      const q=query.toLowerCase();
      if(q&&!c.name?.toLowerCase().includes(q)&&!c.role?.toLowerCase().includes(q)&&!c.location?.toLowerCase().includes(q)) return false;
      return true;
    });
    if(sortBy==="exp_desc") list=[...list].sort((a,b)=>b.experience-a.experience);
    if(sortBy==="exp_asc") list=[...list].sort((a,b)=>a.experience-b.experience);
    return list;
  },[candidates,user,tierFilter,shiftFilter,minExp,verifiedOnly,sortBy,query]);

  const filteredVacancies=useMemo(()=>{
    return vacancies.filter(v=>{
      if(tierFilter!=="all"&&v.tier!==tierFilter) return false;
      const q=query.toLowerCase();
      if(q&&!v.title?.toLowerCase().includes(q)&&!v.employer?.toLowerCase().includes(q)&&!v.location?.toLowerCase().includes(q)) return false;
      return true;
    });
  },[vacancies,tierFilter,query]);

  const savedCandidates=candidates.filter(c=>savedIds.includes(c.id));

  if(setup) return <SetupPanel onDone={()=>setSetup(false)}/>;
  if(loading) return <div className="min-h-screen flex items-center justify-center" style={{backgroundColor:C.cream}}><Spinner/></div>;
  if(!user) return <AuthScreen onAuth={u=>{setUser(u);loadProfile(u.id);}}/>;

  return (
    <div className="min-h-screen" style={{backgroundColor:C.cream,fontFamily:"'Inter',sans-serif"}}>
      <link href="https://fonts.googleapis.com/css2?family=Fraunces:wght@400;600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet"/>

      {/* Header */}
      <header className="px-5 sm:px-8 py-4 flex items-center justify-between gap-3 border-b" style={{borderColor:C.sage}}>
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-md flex items-center justify-center" style={{backgroundColor:C.teal}}><HeartPulse size={18} className="text-white"/></div>
          <span className="text-lg font-semibold tracking-tight hidden sm:inline" style={{color:C.teal,fontFamily:"'Fraunces',serif"}}>CareForce</span>
        </div>

        <div className="flex items-center rounded-lg border p-0.5 text-xs font-medium" style={{borderColor:C.sage}}>
          {["seeker","employer"].map(m=>(
            <button key={m} onClick={()=>{setAppMode(m);setView("browse");}} className="px-3 py-1.5 rounded-md capitalize"
              style={appMode===m?{backgroundColor:C.teal,color:"#fff"}:{color:C.slate}}>{m==="seeker"?"Job Seeker":"Employer"}</button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {view==="browse"?(
            appMode==="seeker"?(
              <button onClick={()=>setView("profile")} className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-sm font-medium text-white" style={{backgroundColor:C.amber}}>
                <Upload size={15}/><span className="hidden sm:inline">{profile?"Edit profile":"Create profile"}</span>
              </button>
            ):(
              <button onClick={()=>setView("vacancy")} className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-sm font-medium text-white" style={{backgroundColor:C.amber}}>
                <Plus size={15}/><span className="hidden sm:inline">Post vacancy</span>
              </button>
            )
          ):(
            <button onClick={()=>setView("browse")} className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-sm font-medium border" style={{borderColor:C.sage,color:C.slate}}>
              <ArrowLeft size={15}/>Back
            </button>
          )}
          <button onClick={signOut} title="Sign out" className="p-2 rounded-lg border hover:bg-gray-50" style={{borderColor:C.sage}}><LogOut size={16} style={{color:C.slate}}/></button>
        </div>
      </header>

      {view==="browse"&&<RosterStrip candidates={candidates}/>}

      <main className="px-5 sm:px-8 py-8 max-w-6xl mx-auto">
        {view==="profile"&&<ProfileForm user={user} existing={profile} onSaved={()=>{loadProfile(user.id);setView("browse");showToast("Profile saved successfully.");}} onCancel={()=>setView("browse")}/>}
        {view==="vacancy"&&<VacancyForm user={user} onSaved={()=>{sb.from("vacancies").select("*").order("created_at",{ascending:false}).then(({data})=>setVacancies(data||[]));setView("browse");showToast("Vacancy posted.");}} onCancel={()=>setView("browse")}/>}

        {view==="browse"&&<>
          <div className="mb-6">
            <h1 className="text-2xl sm:text-3xl font-semibold" style={{color:C.slate,fontFamily:"'Fraunces',serif"}}>
              {appMode==="seeker"?"Every role keeps a hospital running.":"Find the right person for your team."}
            </h1>
            <p className="text-sm opacity-60 mt-1">
              {appMode==="seeker"?"From housekeeping to specialist care — one roster, one place to connect.":"Browse verified staff or post a vacancy."}
            </p>
          </div>

          {toast&&<Toast msg={toast} onDone={()=>setToast(null)}/>}

          {!profile&&appMode==="seeker"&&(
            <div className="mb-4 px-4 py-3 rounded-lg text-sm flex items-center justify-between gap-2" style={{backgroundColor:"#FFF3E8",color:C.amber}}>
              <span>Your profile isn't set up yet — employers can't find you.</span>
              <button onClick={()=>setView("profile")} className="font-medium underline text-xs">Set up now</button>
            </div>
          )}

          <div className="flex items-center gap-2 mb-4">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 opacity-40"/>
              <input value={query} onChange={e=>setQuery(e.target.value)} placeholder={appMode==="seeker"?"Search vacancies…":"Search candidates…"} className="w-full pl-9 pr-3 py-2.5 rounded-lg border text-sm" style={{borderColor:C.sage}}/>
            </div>
            {appMode==="employer"&&(
              <button onClick={()=>setShowFilters(s=>!s)} className="flex items-center gap-1.5 px-3 py-2.5 rounded-lg border text-sm font-medium shrink-0" style={{borderColor:C.sage,color:C.slate,backgroundColor:showFilters?"#F1EEE6":"white"}}>
                <SlidersHorizontal size={15}/><span className="hidden sm:inline">Filters</span>
              </button>
            )}
          </div>

          {appMode==="employer"&&showFilters&&(
            <div className="mb-6">
              <FilterPanel tierFilter={tierFilter} setTierFilter={setTierFilter} minExp={minExp} setMinExp={setMinExp} verifiedOnly={verifiedOnly} setVerifiedOnly={setVerifiedOnly} sortBy={sortBy} setSortBy={setSortBy} shiftFilter={shiftFilter} setShiftFilter={setShiftFilter}/>
            </div>
          )}

          {appMode==="employer"&&!showFilters&&(
            <div className="flex flex-wrap gap-2 mb-6">
              <button onClick={()=>setTierFilter("all")} className="px-3 py-1.5 rounded-full text-xs font-mono uppercase tracking-wider border" style={tierFilter==="all"?{backgroundColor:C.slate,color:"#fff",borderColor:C.slate}:{borderColor:C.sage,color:C.slate}}>All staff</button>
              {TIERS.map(t=><button key={t.id} onClick={()=>setTierFilter(t.id)} className="px-3 py-1.5 rounded-full text-xs border" style={tierFilter===t.id?{backgroundColor:t.color,color:"#fff",borderColor:t.color}:{borderColor:C.sage,color:C.slate}}>{t.label}</button>)}
            </div>
          )}

          {appMode==="employer"&&savedCandidates.length>0&&(
            <div className="mb-6">
              <p className="text-xs font-medium opacity-60 mb-2 flex items-center gap-1.5"><BookmarkCheck size={14}/>Shortlisted ({savedCandidates.length})</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {savedCandidates.map(c=><CandidateCard key={c.id} c={c} onContact={setActiveContact} isSaved={true} onToggleSave={toggleSave}/>)}
              </div>
              <div className="h-px my-6" style={{backgroundColor:C.sage}}/>
            </div>
          )}

          {appMode==="seeker"?(
            filteredVacancies.length===0?<div className="text-center py-16 opacity-50"><Users size={32} className="mx-auto mb-3"/><p className="text-sm">No vacancies yet. Check back soon.</p></div>:
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">{filteredVacancies.map(v=><VacancyCard key={v.id} v={v}/>)}</div>
          ):(
            filtered.length===0?<div className="text-center py-16 opacity-50"><Users size={32} className="mx-auto mb-3"/><p className="text-sm">No candidates match your filters yet.</p></div>:
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">{filtered.map(c=><CandidateCard key={c.id} c={c} onContact={setActiveContact} isSaved={savedIds.includes(c.id)} onToggleSave={toggleSave}/>)}</div>
          )}
        </>}
      </main>

      <footer className="px-5 sm:px-8 py-6 text-center text-xs opacity-40 flex items-center justify-center gap-4">
        <span>CareForce — Rajasthan Healthcare Staffing</span>
        <button onClick={()=>setSetup(true)} className="underline">Setup guide</button>
      </footer>

      {activeContact&&<ContactModal candidate={activeContact} currentUser={user} onClose={()=>setActiveContact(null)}/>}
    </div>
  );
}
