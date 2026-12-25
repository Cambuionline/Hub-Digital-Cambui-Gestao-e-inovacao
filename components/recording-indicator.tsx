'use client';
import {useEffect,useState} from 'react';
import type {User} from 'firebase/auth';
export default function RecordingIndicator({user,room,sessionId}:{user:User;room:string;sessionId:string}){
 const [active,setActive]=useState(false);
 useEffect(()=>{
  let mounted=true;
  const poll=async()=>{try{
   const token=await user.getIdToken(),res=await fetch('/api/live-recordings?live=1&room='+encodeURIComponent(room)+'&sessionId='+encodeURIComponent(sessionId),{headers:{Authorization:'Bearer '+token},cache:'no-store'});
   const data=await res.json();if(mounted)setActive(res.ok&&data.active===true);
  }catch{if(mounted)setActive(false);}};
  void poll();const timer=setInterval(()=>void poll(),15000);
  return()=>{mounted=false;clearInterval(timer);};
 },[user,room,sessionId]);
 return active?<p role="status" style={{color:'#a32a3b',fontWeight:700}}>● Esta transmissão está sendo gravada.</p>:null;
}
