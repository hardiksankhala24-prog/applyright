 "use client";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";
import Link from "next/link";
const initial={title:"",department:"",category:"Government Jobs",location:"Rajasthan",posts:"",qualification:"",last_date:"",status:"Open",official_url:"",notification_url:"",description:""};
export default function Admin(){
 const [form,setForm]=useState(initial);const [msg,setMsg]=useState("Checking administrator access…");const [allowed,setAllowed]=useState(false);const [user,setUser]=useState("");
 useEffect(()=>{(async()=>{if(!supabase){setMsg("Configure Supabase first.");return;}const {data}=await supabase.auth.getUser();if(!data.user){setMsg("Please sign in first.");return;}setUser(data.user.email||"");const {data:profile,error:profileError}=await supabase
  .from("profiles")
  .select("role")
  .eq("id",data.user.id)
  .single();

if(profileError){
  setMsg("Profile Error: " + profileError.message);
  return;
}if(profile?.role==="admin"){setAllowed(true);setMsg("Administrator access granted.");}else setMsg("This account is not an admin. Set role='admin' in the profiles table.");})();},[]);
 async function publish(e:React.FormEvent){e.preventDefault();if(!supabase)return;const {data}=await supabase.auth.getUser();const {error}=await supabase.from("opportunities").insert({...form,posts:form.posts?Number(form.posts):null,created_by:data.user?.id,verified_at:new Date().toISOString().slice(0,10)});setMsg(error?.message||"Opportunity published.");if(!error)setForm(initial);}
 const update=(key:string,value:string)=>setForm(old=>({...old,[key]:value}));
 return <main className="admin-page"><div className="admin-wrap"><Link href="/">← Back to APPLYRIGHT</Link><h1>Opportunity Admin</h1><p>{user}</p><nav className="admin-tools"><Link href="/admin/discoveries">Review discoveries</Link><Link href="/admin/monitoring">Automation monitoring</Link></nav><div className="admin-status">{msg}</div>{allowed&&<form className="admin-form" onSubmit={publish}><h2>Publish verified opportunity</h2><div className="admin-grid">
 {([["title","Opportunity title"],["department","Department / authority"],["location","Location"],["posts","Number of posts"],["qualification","Qualification"],["last_date","Last date"]] as const).map(([k,label])=><label key={k}>{label}<input required={k!=="posts"} type={k==="last_date"?"date":"text"} value={form[k]} onChange={e=>update(k,e.target.value)}/></label>)}
 <label>Category<select value={form.category} onChange={e=>update("category",e.target.value)}>{["Government Jobs","Scholarships","Admissions","Internships","Skill Programs"].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Status<select value={form.status} onChange={e=>update("status",e.target.value)}>{["Open","Upcoming","Closed"].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Official details URL<input required type="url" value={form.official_url} onChange={e=>update("official_url",e.target.value)}/></label>
 <label>Notification PDF URL<input type="url" value={form.notification_url} onChange={e=>update("notification_url",e.target.value)}/></label>
 </div><label>Description<textarea value={form.description} onChange={e=>update("description",e.target.value)}/></label><button className="auth-submit">Publish opportunity</button><p className="admin-hint">Publish only after checking the original official notification. The system records today as the last verification date.</p></form>}</div></main>
}
