/* ZHUR demo: вместо сервера отвечает записанными данными. Ничего не отправляется и не сохраняется. */
(()=>{"use strict";
const DEMO={login:"demo",password:"demo"},KEY="zhur.demo.auth",SITE="../index.html";
const of=window.fetch.bind(window);let FX=null;
const ready=of("demo-fixtures.json").then(r=>r.json()).then(j=>{FX=j});
const authed=()=>{try{return sessionStorage.getItem(KEY)==="1"}catch(e){return false}};
const setAuth=v=>{try{v?sessionStorage.setItem(KEY,"1"):sessionStorage.removeItem(KEY)}catch(e){}};
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{"Content-Type":"application/json; charset=utf-8"}});
const T=t=>new Response(t,{status:200,headers:{"Content-Type":"text/markdown; charset=utf-8"}});
// сдвиг времени: записанные метки становятся «только что»
const isoRe=/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(\.\d+)?Z?$/;
function shift(v,d,rec){
 if(typeof v==="number"){return(v>rec-2592e6&&v<rec+864e5&&v>1e12)?v+d:v}
 if(typeof v==="string"){const m=isoRe.exec(v);if(m){const t=Date.parse(v.endsWith("Z")?v:v.replace(" ","T")+"Z");if(t>rec-2592e6&&t<rec+864e5){const n=new Date(t+d);return v.endsWith("Z")?n.toISOString():n.toISOString().replace("T"," ").slice(0,19)}}
  if(/^\d{4}-\d{2}-\d{2}$/.test(v)&&v===new Date(rec).toISOString().slice(0,10))return new Date(rec+d).toISOString().slice(0,10);return v}
 if(Array.isArray(v))return v.map(x=>shift(x,d,rec));
 if(v&&typeof v==="object"){const o={};for(const k in v)o[k]=shift(v[k],d,rec);return o}
 return v}
function norm(u){const x=new URL(u,location.href);return{p:decodeURIComponent(x.pathname.replace(/^.*?(\/api\/)/,"/api/")),q:decodeURIComponent(x.search).replace(/([?&])_=\d+&?/,"$1").replace(/[?&]$/,"")}}
function lookup(p,q){const D=FX.data;if(D[p+q]!==undefined)return D[p+q];if(D[p]!==undefined)return D[p];
 const k=Object.keys(D).find(k=>k.split("?")[0]===p);if(k)return D[k];
 if(/\/entries$/.test(p))return[];if(/\/history$/.test(p))return[];return{}}
let tt=0;function toast(m){const n=Date.now();if(n-tt<2500)return;tt=n;const e=document.createElement("div");e.textContent=m;e.style.cssText="position:fixed;left:50%;top:14px;transform:translateX(-50%);background:#0b2a52;color:#fff;padding:10px 16px;border-radius:12px;z-index:100000;font:600 14px system-ui;box-shadow:0 8px 24px rgba(0,0,0,.3)";document.body.appendChild(e);setTimeout(()=>e.remove(),2800)}
window.fetch=async function(input,init){
 const url=typeof input==="string"?input:input.url;
 if(!/\/api\//.test(url))return of(input,init);
 await ready;const m=((init&&init.method)||(typeof input!=="string"&&input.method)||"GET").toUpperCase();const{p,q}=norm(url);
 if(p==="/api/auth/login"&&m==="POST"){let b={};try{b=JSON.parse(init.body)}catch(e){}
  if(b.login===DEMO.login&&b.password===DEMO.password){setAuth(true);return J({ok:true,user:FX.data["/api/auth/session"].user})}
  return J({error:"Неверный логин или пароль. Демо-доступ: demo / demo"},401)}
 if(p==="/api/auth/logout"){setAuth(false);return J({ok:true})}
 if(p==="/api/auth/session"){return authed()?J(FX.data["/api/auth/session"]):J({error:"Не авторизован"},401)}
 if(!authed())return J({error:"Требуется вход"},401);
 if(m!=="GET"){setTimeout(()=>toast("Демо: изменения не сохраняются"),50);return J({ok:true,demo:true,id:"demo"})}
 if(/export|\.xlsx|\.pdf|download/.test(p)){setTimeout(()=>toast("Демо: выгрузка файлов доступна в полной версии"),50);return J({ok:true,demo:true})}
 const r=lookup(p,q);if(typeof r==="string")return T(r);
 return J(shift(r,Date.now()-FX.rec,FX.rec))};
// потоки и сервис-воркер не нужны
window.EventSource=class{constructor(u){this.url=u;this.readyState=1;this.h={};this.live=/live\/stream/.test(u);this.n=0;if(this.live)ready.then(()=>{this.fire("snap");this.t=setInterval(()=>this.fire(this.n%3===2?"pulse":"snap"),3000)})}
 fire(t){if(!FX||!authed())return;this.n++;let d;if(t==="pulse")d={now:Date.now()};else{d=shift(FX.snap,Date.now()-FX.rec,FX.rec);(d.sensors||[]).forEach(s=>{s.online=true;(s.values||[]).forEach(v=>{if(typeof v.v==="number"&&v.key!=="presence"){v.v=Math.round((v.v+(Math.random()-.5)*Math.abs(v.v||1)*.012)*100)/100}})})}
  const e={data:JSON.stringify(d),type:t};(this.h[t]||[]).forEach(f=>f(e));if(t==="snap"&&this.onmessage)this.onmessage(e)}
 addEventListener(t,f){(this.h[t]=this.h[t]||[]).push(f)}removeEventListener(){}close(){clearInterval(this.t);this.readyState=2}};
if(navigator.serviceWorker){try{navigator.serviceWorker.register=()=>Promise.resolve()}catch(e){}}
// подсказка и плашка
function ui(){
 const css=document.createElement("style");css.textContent=".zdemo-pill{position:fixed;right:12px;bottom:12px;z-index:99999;background:#0b2a52;color:#fff;border:1px solid #2ec4b6;border-radius:99px;padding:8px 14px;font:600 12px system-ui;box-shadow:0 8px 24px rgba(0,0,0,.25);display:flex;gap:10px;align-items:center}.zdemo-pill a{color:#47d6c9;text-decoration:none}.zdemo-hint{margin:0 0 12px;padding:10px 12px;border-radius:10px;background:#e8fbf8;border:1px dashed #2ec4b6;color:#0b2a52;font:600 13px/1.4 system-ui}@media(max-width:760px){.zdemo-pill{bottom:74px}}";document.head.appendChild(css);
 const p=document.createElement("div");p.className="zdemo-pill";p.innerHTML='ДЕМО · данные учебные · <a href="'+SITE+'">← на сайт</a>';document.body.appendChild(p);
 const fill=()=>{const l=document.querySelector("#loginInput,#l"),w=document.querySelector("#passInput,#p");
  if(l&&w&&!l.dataset.d){l.dataset.d=1;l.value=DEMO.login;w.value=DEMO.password;const f=l.closest("form")||l.parentElement;const h=document.createElement("div");h.className="zdemo-hint";h.textContent="Демо-вход: логин demo, пароль demo. Поля уже заполнены, нажмите «Войти».";f.parentElement.insertBefore(h,f)}};
 fill();new MutationObserver(fill).observe(document.body,{childList:true,subtree:true})}
document.addEventListener("DOMContentLoaded",ui);
})();
