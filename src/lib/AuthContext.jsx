
import React,{createContext,useState,useContext,useEffect} from 'react';
import {db,supabase} from '@/api/sovereignClient';
const AuthContext=createContext();
export const AuthProvider=({children})=>{
  const [user,setUser]=useState(null); const [isAuthenticated,setIsAuthenticated]=useState(false);
  const [isLoadingAuth,setIsLoadingAuth]=useState(true);
  const checkUserAuth=async()=>{ try{ const u=await db.auth.me(); setUser(u); setIsAuthenticated(true); }
    catch{ setUser(null); setIsAuthenticated(false); } setIsLoadingAuth(false); };
  useEffect(()=>{ checkUserAuth();
    const {data:sub}=supabase.auth.onAuthStateChange(()=>checkUserAuth());
    return ()=>sub.subscription.unsubscribe(); },[]);
  const logout=(shouldRedirect=true)=>{ setUser(null); setIsAuthenticated(false);
    db.auth.logout(shouldRedirect?window.location.href:undefined); };
  const navigateToLogin=()=>db.auth.redirectToLogin();
  return <AuthContext.Provider value={{user,isAuthenticated,isLoadingAuth,
    isLoadingPublicSettings:false,authError:null,appPublicSettings:null,logout,navigateToLogin,
    checkAppState:checkUserAuth}}>{children}</AuthContext.Provider>; };
export const useAuth=()=>{ const c=useContext(AuthContext);
  if(!c)throw new Error('useAuth must be used within an AuthProvider'); return c; };
