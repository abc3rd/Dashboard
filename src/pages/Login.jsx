
import React,{useState} from 'react';
import {db} from '@/api/sovereignClient';
// Sovereign sign-in: Supabase Auth magic link or password. Mobile-first.
export default function Login(){
  const [email,setEmail]=useState(''); const [password,setPassword]=useState('');
  const [status,setStatus]=useState('idle'); const [err,setErr]=useState('');
  const next=new URLSearchParams(window.location.search).get('next')||'/';
  const magic=async(e)=>{e.preventDefault();setStatus('sending');setErr('');
    try{await db.auth.signInWithMagicLink(email.trim());setStatus('sent');}
    catch(x){setStatus('error');setErr(x.message||'Could not send the sign-in link.');}};
  const pw=async(e)=>{e.preventDefault();setStatus('sending');setErr('');
    try{await db.auth.loginViaEmailPassword(email.trim(),password);window.location.href=next;}
    catch(x){setStatus('error');setErr(x.message||'Sign-in failed.');}};
  const inp="w-full rounded-lg bg-black/40 border border-white/15 px-3 py-3 text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-fuchsia-500/60";
  return <div className="min-h-screen bg-[#0A1F44] flex items-center justify-center px-4 py-10">
    <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/5 p-6 sm:p-8">
      <div className="h-1.5 w-16 rounded bg-fuchsia-500 mb-5" aria-hidden="true"></div>
      <h1 className="text-2xl font-semibold text-white mb-2">Sign in to Deterministic Dashboard</h1>
      <p className="text-sm text-slate-300 mb-6">Email yourself a one-time sign-in link, or use your password.</p>
      {status==='sent'
        ?<div className="rounded-lg border border-emerald-400/30 bg-emerald-400/10 p-4 text-emerald-200 text-sm">
           Sign-in link sent to <span className="font-medium">{email}</span>. Open it on this device.</div>
        :<><form onSubmit={magic} className="space-y-4">
          <input type="email" required value={email} onChange={e=>setEmail(e.target.value)}
            placeholder="you@example.com" className={inp} autoComplete="email"/>
          <button disabled={status==='sending'} className="w-full rounded-lg bg-fuchsia-600 px-4 py-3 font-medium text-white disabled:opacity-60">
            {status==='sending'?'Sending link…':'Email me a sign-in link'}</button></form>
          <form onSubmit={pw} className="space-y-4 mt-6">
          <input type="password" value={password} onChange={e=>setPassword(e.target.value)}
            placeholder="Password" className={inp} autoComplete="current-password"/>
          <button disabled={status==='sending'||!password} className="w-full rounded-lg border border-white/20 px-4 py-3 font-medium text-white disabled:opacity-60">
            Sign in with password</button></form>
          {err&&<div className="rounded-lg border border-red-400/30 bg-red-400/10 p-3 text-red-200 text-sm mt-4">{err}</div>}</>}
    </div></div>; }
