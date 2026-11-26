const $=(s,r=document)=>r.querySelector(s),root=$("#root");
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const api=async(u,o={})=>{const r=await fetch(u,{credentials:"same-origin",headers:{"Content-Type":"application/json"},...o});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||"Ошибка "+r.status),{status:r.status});return d};
const ago=t=>{const s=(Date.now()-new Date(t))/1000;return s<60?"только что":s<3600?Math.floor(s/60)+" мин назад":s<86400?Math.floor(s/3600)+" ч назад":new Date(t).toLocaleDateString("ru-RU")+" "+new Date(t).toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"})};
const ICON={dash:'<path d="M3 12h4v8H3zM10 4h4v16h-4zM17 9h4v11h-4z"/>',jr:'<path d="M5 3h11l3 3v15H5zM8 9h8M8 13h8M8 17h5"/>',wall:'<path d="M4 5h16v11H8l-4 4z"/>',sensors:'<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/>',people:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',shops:'<path d="M3 21V9l9-6 9 6v12M9 21v-6h6v6"/>',visitors:'<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',setup:'<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/><circle cx="12" cy="12" r="3"/>'};
let me=null,tab=(location.hash||"#dash").slice(1),timers=[],sse=null,badge={};
const isAdmin=()=>me&&["superadmin","admin"].includes(me.role);
const clear=()=>{timers.forEach(clearInterval);timers=[]};

async function boot(){try{const s=await api("/api/auth/session");me=s.user;}catch(e){}me&&me.id>0?shell():login()}
function login(msg=""){root.innerHTML=`<div class="login"><img class="logo" src="logo.svg" alt="ZHUR"><p class="mut" style="text-align:center">Электронные журналы ХАССП · вход в локальный сервер</p><form class="card" id="f"><label>Логин</label><input id="l" autocapitalize="none" autocomplete="username"><label>Пароль</label><input id="p" type="password" autocomplete="current-password"><div class="err" id="e">${esc(msg)}</div><div class="sp"></div><button class="btn" style="width:100%">Войти</button></form><p class="mut" style="text-align:center"><a href="" style="color:inherit">Журналы →</a></p></div>`;
$("#f").onsubmit=async e=>{e.preventDefault();try{const d=await api("/api/auth/login",{method:"POST",body:JSON.stringify({login:$("#l").value.trim(),password:$("#p").value})});me=d.user;shell()}catch(x){$("#e").textContent=x.message}}}

function shell(){
  const tabs=[["dash","Дашборд"],["proc","Процессы"],["agent","Агент"],["sensors","Датчики"],["wall","Стена"],["visitors","Посетители"],...(isAdmin()?[["wiz","Мастер"],["links","Подключения"],["shops","Цеха"],["people","Люди"],["guide","Руководство"]]:[]),["setup","Настройка"]];
  root.innerHTML=`<div id="shell"><nav id="rail"><div class="brand"><img src="logo-light.svg" alt="ZHUR"><small>Электронные журналы ХАССП</small></div>${tabs.map(([k,t])=>`<button data-t="${k}" class="${["dash","proc","agent","sensors"].includes(k)?"":"more-item"}"><svg viewBox="0 0 24 24">${ICON[k]}</svg>${t}<span class="dot" id="dot-${k}" hidden></span></button>`).join("")}<button id="moreBtn" aria-label="Ещё разделы"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>Ещё<span class="dot" id="dot-more" hidden></span></button><a class="jl" href=""><svg viewBox="0 0 24 24">${ICON.jr}</svg>Журналы</a><div class="foot">${esc(me.name)}<br><a href="#" id="out">Выйти</a></div></nav><main id="main"></main></div>`;
  const sheet=document.createElement("div");sheet.id="sheet";sheet.hidden=true;document.body.appendChild(sheet);
  const closeSheet=()=>{sheet.hidden=true};
  $("#moreBtn").onclick=e=>{e.stopPropagation();if(!sheet.hidden){closeSheet();return}sheet.innerHTML=[...document.querySelectorAll("#rail .more-item")].map(b=>`<button data-t="${b.dataset.t}"><svg viewBox="0 0 24 24">${ICON[b.dataset.t]}</svg>${b.textContent.trim().replace(/\d+$/,"")}${(document.getElementById("dot-"+b.dataset.t)||{}).hidden===false?'<span class="dot2">'+document.getElementById("dot-"+b.dataset.t).textContent+'</span>':""}</button>`).join("");sheet.hidden=false};
  sheet.onclick=e=>{const b=e.target.closest("button[data-t]");if(b){closeSheet();go(b.dataset.t)}};
  document.addEventListener("click",e=>{if(!sheet.hidden&&!e.target.closest("#sheet"))closeSheet()});
  $("#rail").onclick=e=>{const b=e.target.closest("button[data-t]");if(b)go(b.dataset.t)};
  $("#out").onclick=async e=>{e.preventDefault();await api("/api/auth/logout",{method:"POST"});location.reload()};
  connectSSE();go(tabs.some(t=>t[0]===tab)?tab:"dash");pollAlerts();timers=[];timers.push(setInterval(pollAlerts,20000));
}
function go(t){if(window.__leave)window.__leave();tab=t;history.replaceState(null,"","#"+t);document.querySelectorAll("#rail button[data-t]").forEach(b=>b.classList.toggle("on",b.dataset.t===t));const mb=$("#moreBtn");if(mb)mb.classList.toggle("on",!!document.querySelector(`#rail .more-item[data-t="${t}"]`));const keep=timers.slice(0,1);timers.slice(1).forEach(clearInterval);timers=keep;({dash,wall,sensors,people,setup,shops,visitors,...(window.EXTRA||{})})[t]()}
async function pollAlerts(){try{const d=await api("/api/sensors/live");const n=d.alerts.filter(a=>!a.ack_at).length;const el=$("#dot-sensors");if(el){el.hidden=!n;el.textContent=n}let pend=0;if(isAdmin()){const p=await api("/api/wall/pending");pend+=p.length;const e2=$("#dot-people");if(e2){e2.hidden=!p.length;e2.textContent=p.length}}
  const vp=await api("/api/visitors/pending").catch(()=>[]);const dv=$("#dot-visitors");if(dv){dv.hidden=!vp.length;dv.textContent=vp.length}pend+=vp.length;
  const dm=$("#dot-more");if(dm){dm.hidden=!pend;dm.textContent=pend}}catch(e){if(e.status===401)login("Сессия истекла")}}
function connectSSE(){if(sse)sse.close();sse=new EventSource("/api/wall/stream");sse.onmessage=m=>{const d=JSON.parse(m.data);if(tab==="wall"&&window.__wallRefresh)window.__wallRefresh(d);if(d.type==="checkin"&&window.__visitorsRefresh)window.__visitorsRefresh()}}

/* ---------- СТЕНА ---------- */
let feedEnd=false;
function wall(){
  $("#main").innerHTML=`<header class="top"><div><small>Общение сотрудников</small><h1>Стена</h1></div>${isAdmin()?`<a class="btn sec sm" style="text-decoration:none" href="print/wall-daily" target="_blank">Сводка за день</a>`:""}</header>
  <div class="card" id="comp"><textarea id="txt" placeholder="Что нового в цехе? Можно прикрепить сколько угодно фото, видео, аудио и PDF. #тег и @логин работают"></textarea><div class="thumbs" id="th"></div><div class="prog" id="pg" hidden><i></i></div>
  <div class="row" style="margin-top:10px"><label class="btn sec sm" style="margin:0;text-transform:none;font-size:13px;letter-spacing:0;color:var(--ink)">📎 Файлы<input type="file" id="fl" multiple accept="image/*,video/*,audio/*,application/pdf" hidden></label><label class="btn sec sm" style="margin:0;text-transform:none;font-size:13px;letter-spacing:0;color:var(--ink)">📷 Снять<input type="file" id="cam" accept="image/*,video/*" capture="environment" hidden></label><button class="btn sec sm" id="rec">🎙 Голос</button>${isAdmin()?`<label class="row" style="margin:0;width:auto;text-transform:none;font-size:13px;color:var(--ink)"><input type="checkbox" id="ann" style="width:auto;margin:0">📌 Важное объявление</label>`:""}<span class="grow"></span><button class="btn" id="send">Опубликовать</button></div><div class="err" id="ce"></div></div>
  <div class="card" id="tagbar"><input id="fq" style="margin:0" placeholder="Поиск по стене…"><div class="row" style="margin-top:10px;align-items:flex-start"><span class="mut" style="font-size:12px;white-space:nowrap;padding-top:5px">теги:</span><span class="chips grow" id="tagchips"></span></div></div>
  <div id="feed"></div><button class="btn sec" id="more" style="width:100%" hidden>Показать ещё</button>`;
  api("/api/wall/seen",{method:"POST"});const dot=$("#dot-wall");if(dot)dot.hidden=true;
  api("/api/wall/tags").then(ts=>$("#tagchips").innerHTML=ts.map(t=>`<a href="#" class="chip" data-tag="${esc(t.tag)}" style="text-decoration:none;color:inherit">#${esc(t.tag)} · ${t.n}</a>`).join("")||'<span class="mut">пока нет</span>');
  let activeTag=null,searchQ="";
  $("#tagchips").onclick=e=>{const a=e.target.closest("[data-tag]");if(!a)return;e.preventDefault();activeTag=activeTag===a.dataset.tag?null:a.dataset.tag;$("#tagchips").querySelectorAll("a").forEach(x=>x.style.fontWeight=x.dataset.tag===activeTag?"700":"400");loadFeed(true)};
  let sT;$("#fq").oninput=e=>{clearTimeout(sT);sT=setTimeout(()=>{searchQ=e.target.value.trim();loadFeed(true)},300)};
  window.__feedQuery=()=>({q:searchQ,tag:activeTag});
  let files=[];const th=()=>$("#th").innerHTML=files.map((f,i)=>`<span>${esc(f.name)} · ${(f.size/1048576).toFixed(1)} МБ <a href="#" data-x="${i}">✕</a></span>`).join("");
  const add=fl=>{files.push(...fl);th()};$("#fl").onchange=e=>{add(e.target.files);e.target.value=""};$("#cam").onchange=e=>{add(e.target.files);e.target.value=""};
  $("#th").onclick=e=>{const a=e.target.closest("[data-x]");if(a){e.preventDefault();files.splice(+a.dataset.x,1);th()}};
  {const r=$("#rec");
    if(!(navigator.mediaDevices&&window.MediaRecorder&&window.isSecureContext)){
      r.title="Запись голоса работает только по https:// — откройте через адрес с вкладки «Настройка» или используйте кнопку «Файлы», чтобы прикрепить готовую аудиозапись";
      r.onclick=()=>$("#ce").textContent="Запись голоса недоступна: браузер разрешает доступ к микрофону только по https://. Зайдите по защищённому адресу (см. «Настройка» → «Установка как приложения») или прикрепите готовый аудиофайл через «📎 Файлы».";
    } else {
      let mr,ch=[];r.onclick=async()=>{if(mr&&mr.state==="recording"){mr.stop();return}try{const s=await navigator.mediaDevices.getUserMedia({audio:true});mr=new MediaRecorder(s);ch=[];mr.ondataavailable=e=>ch.push(e.data);mr.onstop=()=>{s.getTracks().forEach(t=>t.stop());const ty=(mr.mimeType||"audio/webm").split(";")[0];add([new File(ch,"голос."+(ty.includes("mp4")?"m4a":"weba"),{type:ty})]);r.textContent="🎙 Голос"};mr.start();r.textContent="⏹ Стоп"}catch(e){$("#ce").textContent="Нет доступа к микрофону — разрешите доступ в браузере"}}
    }}
  $("#send").onclick=async()=>{const body=$("#txt").value.trim();if(!body&&!files.length)return;$("#send").disabled=true;$("#ce").textContent="";
    try{const p=await api("/api/wall/posts",{method:"POST",body:JSON.stringify({body,willAttach:files.length>0,announcement:$("#ann")&&$("#ann").checked})});
      for(let i=0;i<files.length;i++){await upload(p.id,files[i],i,files.length)}
      if(files.length)await api(`/api/wall/posts/${p.id}/publish`,{method:"POST"});
      files=[];th();$("#txt").value="";$("#pg").hidden=true;loadFeed(true)}catch(e){$("#ce").textContent=e.message}$("#send").disabled=false};
  const upload=(id,f,i,n)=>new Promise((ok,no)=>{const x=new XMLHttpRequest();x.open("POST",`/api/wall/posts/${id}/media`);x.setRequestHeader("Content-Type",f.type||"application/octet-stream");x.setRequestHeader("X-File-Name",encodeURIComponent(f.name));$("#pg").hidden=false;
    x.upload.onprogress=e=>{if(e.lengthComputable)$("#pg i").style.width=((i+e.loaded/e.total)/n*100)+"%"};x.onload=()=>x.status<300?ok():no(new Error((JSON.parse(x.responseText||"{}").error)||"Не удалось загрузить "+f.name));x.onerror=()=>no(new Error("Обрыв связи при загрузке"));x.send(f)});
  window.__wallRefresh=d=>{if(d.type==="post"||d.type==="delete"||d.type==="comment")loadFeed(true)};
  $("#more").onclick=()=>loadFeed(false);loadFeed(true);
}
let feedItems=[];
async function loadFeed(reset){const f=$("#feed");if(!f)return;if(reset){feedItems=[];feedEnd=false}
  const extra=window.__feedQuery?window.__feedQuery():{};const qs=new URLSearchParams({limit:15});if(extra.q)qs.set("q",extra.q);if(extra.tag)qs.set("tag",extra.tag);
  const last=feedItems[feedItems.length-1];if(!reset&&last)qs.set("before",last.createdAt);
  const rows=await api("/api/wall/posts?"+qs).catch(()=>[]);
  if(reset)feedItems=rows;else feedItems=feedItems.concat(rows);feedEnd=rows.length<15;$("#more").hidden=feedEnd;
  f.innerHTML=feedItems.map(postHtml).join("")||`<div class="card mut">Ничего не найдено.</div>`}
const REACTS=["👍","❤️","😂","😮","😢"];
function linkifyBody(t){return esc(t).replace(/#([\p{L}\p{N}_-]{2,24})/gu,'<a href="#" data-tag="$1" style="color:var(--acc);text-decoration:none">#$1</a>').replace(/@([\w.-]{3,32})/g,'<b style="color:var(--steel)">@$1</b>').replace(/\n/g,"<br>")}
function postHtml(p){
  const m=p.media.map(x=>x.kind==="image"?`<img loading="lazy" src="/api/wall/media/${x.id}" alt="${esc(x.name)}" data-lb>`:x.kind==="video"?`<video controls preload="metadata" playsinline src="/api/wall/media/${x.id}#t=0.1"></video>`:x.kind==="doc"?`<a class="chip" style="text-decoration:none" href="/api/wall/media/${x.id}" target="_blank">📄 ${esc(x.name||"документ.pdf")}</a>`:`<audio controls preload="none" src="/api/wall/media/${x.id}"></audio>`).join("");
  const can=isAdmin()||p.userId===me.id,isAnn=p.kind==="announcement";
  const reacts=REACTS.map(e=>{const r=p.reactions.find(x=>x.emoji===e);return `<button data-react="${e}" class="${r&&r.mine?"on":""}">${e}${r?" "+r.n:""}</button>`}).join("");
  const ackBar=isAnn&&p.ack?`<div class="row" style="margin-top:8px;gap:8px"><div class="prog grow"><i style="width:${p.ack.total?Math.round(p.ack.count/p.ack.total*100):0}%"></i></div><span class="mut" style="font-size:12px">ознакомлено ${p.ack.count}/${p.ack.total}</span>${p.ack.mine?"":`<button class="btn sm" data-a="ack">Ознакомлен</button>`}${isAdmin()?`<button class="btn sec sm" data-a="acklist">Кто?</button>`:""}</div>`:"";
  return `<article class="card post ${isAnn?"alert":""} ${p.pinned?"pin":""}" data-id="${p.id}"><div class="who"><div class="av ${p.userId===0?"sys":""}">${esc((p.author||"?")[0])}</div><div class="grow"><b>${esc(p.author)}</b><div class="mut" style="font-size:12px">${ago(p.createdAt)}${p.editedAt?" · изменено":""}${p.pinned?" · 📌 закреплено":""}${isAnn?" · объявление":""}</div></div><div class="row" style="gap:4px">${p.canEdit?`<button class="btn sec sm" data-a="edit">✎</button>`:""}${can?`<button class="btn sec sm" data-a="del">Удалить</button>`:!isAdmin()?`<button class="btn sec sm" data-a="report">⚑</button><button class="btn sec sm" data-a="hide">Скрыть</button>`:""}</div></div>${p.body?`<div class="body" data-body>${linkifyBody(p.body)}</div>`:""}${m?`<div class="media">${m}</div>`:""}
  ${ackBar}<div class="acts">${reacts}<button data-a="cm">💬 ${p.comments||""}</button>${isAdmin()?`<button data-a="pin">📌</button>`:""}</div><div class="cms"></div></article>`}
document.addEventListener("click",async e=>{
  const im=e.target.closest("[data-lb]");if(im){$("#lb img").src=im.src;$("#lb").style.display="grid";return}
  const tg=e.target.closest("[data-tag]");if(tg&&tg.closest("[data-body]")){e.preventDefault();if(tab==="wall"){$("#fq")&&($("#fq").value="");const chip=document.querySelector(`#tagchips [data-tag="${CSS.escape(tg.dataset.tag)}"]`);chip&&chip.click();return}}
  const rc=e.target.closest("[data-react]");if(rc){const card=rc.closest(".post");await api(`/api/wall/posts/${card.dataset.id}/react`,{method:"POST",body:JSON.stringify({emoji:rc.dataset.react})}).catch(()=>{});loadFeed(true);return}
  const b=e.target.closest("[data-a]");if(!b)return;const card=b.closest(".post"),id=card.dataset.id;
  try{
  if(b.dataset.a==="del"){if(confirm("Удалить пост?")){await api("/api/wall/posts/"+id,{method:"DELETE"});loadFeed(true)}}
  else if(b.dataset.a==="pin"){await api(`/api/wall/posts/${id}/pin`,{method:"POST"});loadFeed(true)}
  else if(b.dataset.a==="ack"){await api(`/api/wall/posts/${id}/ack`,{method:"POST"});loadFeed(true)}
  else if(b.dataset.a==="acklist"){const l=await api(`/api/wall/posts/${id}/ack-list`);alert(l.length?l.map(x=>x.name+" — "+ago(x.ts)).join("\n"):"Пока никто")}
  else if(b.dataset.a==="report"){const reason=prompt("Что не так с постом?")||"";await api(`/api/wall/posts/${id}/report`,{method:"POST",body:JSON.stringify({reason})});alert("Жалоба отправлена администратору")}
  else if(b.dataset.a==="hide"){await api(`/api/wall/posts/${id}/hide`,{method:"POST"});loadFeed(true)}
  else if(b.dataset.a==="edit"){const body=card.querySelector("[data-body]");const cur=feedItems.find(x=>x.id===id).body;
    if(card.querySelector(".edbox")){return}
    const box=document.createElement("div");box.className="edbox";box.innerHTML=`<textarea style="margin-top:8px">${esc(cur)}</textarea><div class="row" style="margin-top:6px"><button class="btn sm" data-a="edsave">Сохранить</button><button class="btn sec sm" data-a="edcancel">Отмена</button></div>`;
    body.style.display="none";body.after(box)}
  else if(b.dataset.a==="edcancel"){loadFeed(true)}
  else if(b.dataset.a==="edsave"){const ta=card.querySelector(".edbox textarea");await api(`/api/wall/posts/${id}`,{method:"PUT",body:JSON.stringify({body:ta.value})});loadFeed(true)}
  else if(b.dataset.a==="cm"){const box=card.querySelector(".cms");if(box.innerHTML){box.innerHTML="";return}const cs=await api(`/api/wall/posts/${id}/comments`);
    box.innerHTML=cs.map(c=>`<div class="cm"><b>${esc(c.author)}</b> <span class="mut" style="font-size:12px">${ago(c.createdAt)}</span><div>${esc(c.body)}</div></div>`).join("")+`<div class="row" style="margin-top:8px"><input placeholder="Комментарий…" class="grow" style="margin:0"><button class="btn sm" data-a="cmsend">➤</button></div>`}
  else if(b.dataset.a==="cmsend"){const inp=b.previousElementSibling;if(!inp.value.trim())return;await api(`/api/wall/posts/${id}/comments`,{method:"POST",body:JSON.stringify({body:inp.value})});card.querySelector(".cms").innerHTML="";b.dataset.a="cm";card.querySelector('[data-a="cm"]').click()}
  }catch(x){alert(x.message)}});

/* ---------- ДАШБОРД (главный экран) ---------- */
const TIER_COLOR={critical:"var(--bad)",exceed:"#d2691e",warn:"var(--warn)"};
const TIER_RU={critical:"Тревога",exceed:"Превышает норму",warn:"На грани нормы"};
async function dash(){
  $("#main").innerHTML=`<header class="top"><div><small>Что сейчас требует внимания</small><h1>Дашборд</h1></div></header><div id="dashBody"><p class="mut">Загрузка…</p></div>`;
  const draw=async()=>{if(tab!=="dash")return;
    const [d,live,brief]=await Promise.all([api("/api/dashboard/live").catch(()=>null),api("/api/sensors/live").catch(()=>null),api("/api/v35/briefing").catch(()=>null)]);
    if(!d||!live)return;
    const hist=await Promise.all(live.devices.filter(v=>v.channels.length).map(v=>api(`/api/sensors/${v.tokenId}/history?key=${v.channels[0].key}&hours=24`).catch(()=>[])));
    const briefHtml=brief?`<div class="card" style="margin-bottom:12px;border-left:4px solid ${brief.level==="stable"?"var(--ok,#10b981)":brief.level==="attention"?"#d2691e":"var(--bad)"}"><div class="mut" style="font-size:12px">Брифинг · 10 минут</div><b>${esc(brief.headline||"")}</b><div class="mut" style="font-size:13px;margin-top:6px">Индекс ${brief.score!=null?brief.score:"—"} · ${(brief.top_risks||[]).slice(0,3).map(r=>esc(r.title)).join(" · ")||"без критичных рисков"}</div></div>`:"";
    $("#dashBody").innerHTML=briefHtml+`
    <div class="grid">
      <div class="card" style="border-left:4px solid var(--bad)"><div class="mut" style="font-size:12px">Тревога</div><div class="val ${d.tally.critical?"bad":""}">${d.tally.critical}</div></div>
      <div class="card" style="border-left:4px solid #d2691e"><div class="mut" style="font-size:12px">Превышает норму</div><div class="val">${d.tally.exceed}</div></div>
      <div class="card" style="border-left:4px solid var(--warn)"><div class="mut" style="font-size:12px">На грани нормы</div><div class="val">${d.tally.warn}</div></div>
      <div class="card" style="border-left:4px solid var(--steel)"><div class="mut" style="font-size:12px">Ресурс оборудования на исходе</div><div class="val">${d.tally.equipment}</div></div>
    </div>
    ${d.alerts.length?`<div class="card"><h3>Открытые отклонения</h3>${d.alerts.map(a=>`<div class="row cm" style="align-items:flex-start;cursor:pointer" data-goto-sensor="${a.token}"><span class="lamp ${a.tier==="critical"?"bad":""}" style="margin-top:4px;background:${TIER_COLOR[a.tier]||"var(--mut)"}"></span><div class="grow"><b>${esc(a.label)}</b> — ${esc(TIER_RU[a.tier]||a.tier)}<div class="mut" style="font-size:12px">${esc(a.text)} · ${ago(a.since)}${a.streak>1?` · подряд: ${a.streak}`:""}</div></div><a href="#" class="chip" style="text-decoration:none" data-goto-journal="ОТКЛ-01">журнал отклонений →</a></div>`).join("")}</div>`:`<div class="card mut">Открытых отклонений нет — всё в норме.</div>`}
    ${d.equipment.length?`<div class="card"><h3>Ресурс оборудования на исходе</h3>${d.equipment.map(e=>`<div class="row cm"><span class="lamp bad"></span><div class="grow"><b>${esc(e.label)}</b></div><b style="color:var(--bad)">${e.remainPct}% осталось</b></div>`).join("")}</div>`:""}
    <div class="card row"><h3 class="grow" style="margin:0">Датчики — живая динамика</h3><a href="#sensors" class="chip" style="text-decoration:none" onclick="go('sensors');return false">все датчики →</a></div>
    <div class="grid">${live.devices.map((v,i)=>{const c=v.channels[0];if(!c)return"";const bad=c.limit&&((c.limit.min!=null&&c.value<c.limit.min)||(c.limit.max!=null&&c.value>c.limit.max));
      return `<div class="card"><div class="row"><span class="lamp ${v.online?"ok":"bad"}"></span><b class="grow">${esc(v.label||v.tokenId)}</b></div><div class="ch"><div class="mut" style="font-size:12px">${esc(c.limit&&c.limit.title||c.key)}</div><div class="val ${bad?"bad":""}">${c.value}<small> ${esc(c.limit&&c.limit.unit||"")}</small></div>${spark(hist[i]||[],c.limit)}</div></div>`}).join("")||'<div class="card mut">Датчиков пока нет.</div>'}</div>`;
  };
  await draw();timers.push(setInterval(draw,15000));
  $("#main").onclick=e=>{const j=e.target.closest("[data-goto-journal]");if(j){e.preventDefault();location.href="#journal="+encodeURIComponent(j.dataset.gotoJournal);return}const g=e.target.closest("[data-goto-sensor]");if(g){go("sensors")}};
}

/* ---------- ДАТЧИКИ ---------- */
function spark(pts,lim){if(pts.length<2)return'<div class="mut" style="font-size:12px">история копится…</div>';const W=260,H=54,xs=pts.map(p=>p.ts),ys=pts.map(p=>p.value);let lo=Math.min(...ys),hi=Math.max(...ys);if(lim){if(lim.min!=null)lo=Math.min(lo,lim.min);if(lim.max!=null)hi=Math.max(hi,lim.max)}if(hi===lo){hi+=1;lo-=1}const x=t=>(t-xs[0])/(xs[xs.length-1]-xs[0]||1)*W,y=v=>H-4-(v-lo)/(hi-lo)*(H-8);
  const band=lim?`<rect x="0" y="${lim.max!=null?y(lim.max):0}" width="${W}" height="${(lim.min!=null?y(lim.min):H)-(lim.max!=null?y(lim.max):0)}" fill="#2c8a3e" opacity=".12"/>`:"";
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" preserveAspectRatio="none">${band}<polyline fill="none" stroke="var(--acc)" stroke-width="2" points="${pts.map(p=>x(p.ts).toFixed(1)+","+y(p.value).toFixed(1)).join(" ")}"/></svg>`}
async function sensors(){
  $("#main").innerHTML=`<header class="top"><div><small>Контроллеры и оборудование</small><h1>Датчики</h1></div>${isAdmin()?'<button class="btn" id="add">+ Датчик</button>':""}</header><div id="sf"></div><div id="al"></div><div class="grid" id="dv"></div>`;
  if(isAdmin())$("#add").onclick=sensorForm;const draw=async()=>{if(tab!=="sensors")return;const d=await api("/api/sensors/live").catch(()=>null);if(!d)return;
    $("#al").innerHTML=d.alerts.map(a=>`<div class="alertbar"><b>⚠ ${esc(a.label||a.token)}</b> — ${esc(a.text)}<div class="row mut" style="font-size:12px">${ago(a.ts)}${a.ack_at?" · принято: "+esc(a.ack_by):""}<span class="grow"></span>${a.ack_at?"":`<button class="btn sm" data-ack="${a.id}">Принято</button>`}</div></div>`).join("");
    const hist=await Promise.all(d.devices.map(v=>Promise.all(v.channels.filter(c=>!c.key.startsWith("rssi")).map(c=>api(`/api/sensors/${v.tokenId}/history?key=${c.key}&hours=24`).catch(()=>[])))));
    $("#dv").innerHTML=d.devices.map((v,i)=>`<div class="card"><div class="row"><span class="lamp ${v.online?"ok":"bad"}"></span><b class="grow">${esc(v.label||v.tokenId)}</b><span class="mut" style="font-size:12px">${v.last_seen_at?ago(v.last_seen_at):"нет данных"}</span></div>
    <div class="chips" style="margin-top:6px"><span class="chip">${esc(v.typeTitle||"DS18B20")}</span>${v.journal_id?`<span class="chip">${esc(v.journal_id)}</span><span class="chip">датчик сегодня: ${v.todaySensor}</span><span class="chip">вручную сегодня: ${v.todayHuman}</span>`:'<span class="chip">только мониторинг</span>'}${v.schedule&&v.schedule.length?`<span class="chip">по расписанию: ${v.schedule.join(", ")}</span>`:""}</div>
    ${v.channels.filter(c=>!c.key.startsWith("rssi")).map((c,j)=>{const l=c.limit,bad=l&&((l.min!=null&&c.value<l.min)||(l.max!=null&&c.value>l.max));return `<div class="ch"><div class="mut" style="font-size:12px">${esc(l&&l.title||c.key)}${l?` · норма ${l.min??"−∞"}…${l.max??"+∞"}`:""}</div><div class="val ${bad?"bad":""}">${c.value}<small> ${esc(l&&l.unit||"")}</small></div>${spark(hist[i][j]||[],l)}</div>`}).join("")||'<p class="mut">Ждём первых показаний…</p>'}
    ${isAdmin()?`<div class="row" style="margin-top:12px"><button class="btn sec sm" data-set="${v.token}">Настроить</button>${["scale","scanner","controller"].includes(v.kind)?`<a class="btn sec sm" style="text-decoration:none" href="/api/admin/sensor-tokens/${v.token}/token.txt">Скачать токен</a>`:`<a class="btn sec sm" style="text-decoration:none" href="/api/admin/sensor-tokens/${v.token}/firmware.ino">Прошивка ESP32</a>`}</div>`:""}</div>`).join("")||'<div class="card mut">Датчиков пока нет. Нажмите «+ Датчик» — сервер сам подготовит адрес, токен и готовую прошивку (или инструкцию для весов/сканера).</div>'};
  await draw();timers.push(setInterval(draw,10000));
  $("#main").onclick=async e=>{const a=e.target.closest("[data-ack]");if(a){await api(`/api/sensors/alerts/${a.dataset.ack}/ack`,{method:"POST"});draw()}const s=e.target.closest("[data-set]");if(s)limitsForm(s.dataset.set)}}
let SENSOR_TYPES_CACHE=null;
async function sensorTypes(){if(!SENSOR_TYPES_CACHE)SENSOR_TYPES_CACHE=await api("/api/sensor-types");return SENSOR_TYPES_CACHE}
const CHANNEL_META={temp:{label:"Температура",unit:"°C"},hum:{label:"Влажность",unit:"%"}};
function guessChannel(col){return /влажност|humid/i.test(col.name)?"hum":"temp"}
const ROLE_LABELS={"":"— игнорировать —",value:"Значение (авто)",time:"Время замера (авто)",norm:"Норма (авто, текстом)",compliance:"Соответствие норме (авто, да/нет)",constant:"Постоянное значение"};
function guessRole(col){const n=col.name.toLowerCase();
  if(col.type==="status"&&/соответств/.test(n))return "compliance";
  if(col.type==="text"&&/^норма/.test(n))return "norm";
  if(col.type==="time"&&/врем/.test(n))return "time";
  if(col.type==="number"&&/(темпер|влажн|показан|вес|значен)/.test(n))return "value";
  if(col.type==="text"&&/(тип|номер|фио|ответствен|камер)/.test(n))return "constant";
  return ""}
function guessSlot(col,slotOptions){
  if(slotOptions.length<2)return slotOptions[0];
  if(/вечер|веч\.|pm\b/i.test(col.name))return slotOptions[slotOptions.length-1];
  if(/утро|утр\.|am\b|дня\b/i.test(col.name))return slotOptions[0];
  return slotOptions[0];
}
function roleRow(col,slotOptions,channelOptions,pre){
  const role=pre&&pre.role!==undefined?pre.role:guessRole(col);
  const defSlot=(pre&&pre.slot)||guessSlot(col,slotOptions);
  const defChan=(pre&&pre.channel)||guessChannel(col);
  return `<div class="row rr" data-col="${esc(col.name)}" style="padding:6px 0;border-bottom:1px dashed var(--line)">
    <span class="grow" style="font-size:13px">${esc(col.name)}<span class="mut" style="font-size:11px"> (${col.type})</span></span>
    <select class="rr-role" style="width:auto;margin:0">${Object.entries(ROLE_LABELS).map(([k,l])=>`<option value="${k}" ${role===k?"selected":""}>${l}</option>`).join("")}</select>
    ${channelOptions.length>1&&(role==="value"||role==="time")?`<select class="rr-chan" style="width:auto;margin:0">${channelOptions.map(c=>`<option value="${c}" ${defChan===c?"selected":""}>${esc((CHANNEL_META[c]&&CHANNEL_META[c].label)||c)}</option>`).join("")}</select>`:""}
    ${slotOptions.length>1&&(role==="value"||role==="time")?`<select class="rr-slot" style="width:auto;margin:0">${slotOptions.map(s=>`<option value="${s}" ${defSlot===s?"selected":""}>${s==="*"?"любое время":s}</option>`).join("")}</select>`:""}
    <input class="rr-const" placeholder="значение" style="width:auto;margin:0;display:${role==="constant"?"inline-block":"none"}" value="${esc((pre&&pre.constVal)||"")}">
  </div>`;
}
function bindRoleRows(wrap){wrap.querySelectorAll(".rr").forEach(r=>{const sel=r.querySelector(".rr-role"),ci=r.querySelector(".rr-const");sel.onchange=()=>{ci.style.display=sel.value==="constant"?"inline-block":"none"}})}
function collectRoles(wrap,j){const channels={},constants={};let normColumn=null,complianceColumn=null;
  wrap.querySelectorAll(".rr").forEach(r=>{const col=r.dataset.col,role=r.querySelector(".rr-role").value;if(!role)return;
    const slotSel=r.querySelector(".rr-slot"),slot=slotSel?slotSel.value:"*";
    const chanSel=r.querySelector(".rr-chan"),chan=chanSel?chanSel.value:guessChannel({name:col});
    if(role==="value"||role==="time"){channels[chan]=channels[chan]||{valueColumn:{},timeColumn:{}};(role==="value"?channels[chan].valueColumn:channels[chan].timeColumn)[slot]=col}
    else if(role==="norm")normColumn=col;
    else if(role==="compliance")complianceColumn=col;
    else if(role==="constant"){const v=r.querySelector(".rr-const").value.trim();if(v)constants[col]=v}
  });
  return {mode:"roles",channels,normColumn,complianceColumn,constants};
}
async function sensorForm(){const [js,types]=await Promise.all([api("/api/admin/journals-all").then(a=>a.filter(j=>!j.archived)),sensorTypes()]);const box=$("#sf");
  box.innerHTML=`<div class="card"><h3>Новый датчик / оборудование</h3>
  <label>Тип</label><select id="sk">${types.map(t=>`<option value="${esc(t.key)}" ${t.key==="ds18b20"?"selected":""}>${esc(t.title)}</option>`).join("")}</select>
  <div class="mut" id="wiring" style="font-size:12px;margin-top:6px;padding:8px;background:var(--chip);border-radius:8px"></div>
  <label>Название</label><input id="sn" placeholder="Холодильная камера №1">
  <label>Журнал, куда писать</label><select id="sj"><option value="">— только мониторинг, без журнала —</option>${js.map(j=>`<option value="${esc(j.id)}">${esc(j.id)} — ${esc(j.title)}</option>`).join("")}</select>
  <div id="rangeRow"></div>
  <div id="intervalRow0"><label>Писать в журнал раз в (минут)</label><input id="sInterval" type="number" min="1" value="15"></div>
  <label class="row" style="text-transform:none;font-size:14px;color:var(--ink)"><input type="checkbox" id="useSched" style="width:auto;margin:0"> Писать в журнал не по интервалу, а по расписанию (например, только утром и вечером)</label>
  <div id="schedRow" style="display:none"><label>Время замеров (можно несколько)</label><div class="row"><input id="schedInput" type="time" value="08:00"><button class="btn sec sm" id="schedAdd" type="button">Добавить</button></div><div class="chips" id="schedChips" style="margin-top:8px"></div><p class="mut" style="font-size:12px" id="schedHint"></p></div>
  <div id="cols"></div>
  <label class="row" id="hybridRow" style="text-transform:none;font-size:14px;color:var(--ink);display:none"><input type="checkbox" id="useHybrid" style="width:auto;margin:0"> Требовать подтверждения человеком, прежде чем запись станет финальной</label>
  <div class="row" style="margin-top:12px"><button class="btn" id="ok">Создать</button><button class="btn sec" id="no">Отмена</button></div><div class="err" id="er"></div></div>`;
  let schedTimes=[],curJournal=null;
  const renderSched=()=>{$("#schedChips").innerHTML=schedTimes.map((t,i)=>`<span class="chip">${t} <a href="#" data-rmt="${i}" style="color:var(--bad);text-decoration:none">✕</a></span>`).join("")||'<span class="mut">не задано — тогда по интервалу</span>'};
  $("#useSched").onchange=e=>{$("#schedRow").style.display=e.target.checked?"block":"none";$("#intervalRow0").style.display=e.target.checked?"none":"block";renderSched()};
  $("#schedAdd").onclick=()=>{const v=$("#schedInput").value;if(v&&!schedTimes.includes(v)){schedTimes.push(v);schedTimes.sort();renderSched();renderCols()}};
  $("#schedChips").onclick=e=>{const a=e.target.closest("[data-rmt]");if(a){e.preventDefault();schedTimes.splice(+a.dataset.rmt,1);renderSched();renderCols()}};
  const defaultRange=(ch,t)=>{if(ch==="hum")return[0,85];const lo=t.range[0]===0?0:Math.round(t.range[0]*0.1),hi=Math.round(t.range[1]*0.05)||6;return[lo,hi]};
  const selectedJournalIds=()=>[...document.querySelectorAll(".sjcb:checked")].map(c=>c.value);
  const renderCols=()=>{const j=js.find(x=>x.id===(selectedJournalIds()[0]||""));curJournal=j;
    if(!j){$("#cols").innerHTML="";$("#hybridRow").style.display="none";return}
    const slots=$("#useSched").checked&&schedTimes.length?schedTimes:["*"];
    const t=types.find(x=>x.key===$("#sk").value),chans=(t&&t.channels||["temp"]).filter(c=>c!=="value");
    $("#cols").innerHTML=`<label>Куда записывать значения в этом журнале</label><div id="rrWrap">${j.columns.map(c=>roleRow(c,slots,chans)).join("")}</div><p class="mut" style="font-size:12px">Роли подобраны по названию колонок — проверьте и поправьте вручную.${chans.length>1?" Для датчика с несколькими показателями (например, температура и влажность) у каждой колонки есть выбор, к какому из них она относится.":""}</p>`;
    bindRoleRows($("#rrWrap")); $("#hybridRow").style.display="flex";
  };
  const updateType=()=>{const t=types.find(x=>x.key===$("#sk").value);if(!t)return;
    $("#wiring").textContent=t.wiring;
    const chans=(t.channels||["temp"]).filter(c=>c!=="value");
    $("#rangeRow").innerHTML=chans.length?chans.map(ch=>{const [lo,hi]=defaultRange(ch,t),meta=CHANNEL_META[ch]||{label:ch,unit:t.unit};
      return `<div class="row" data-chan-range="${ch}"><div class="grow"><label>${esc(meta.label)}: норма от</label><input class="rr-mn" type="number" step="0.1" value="${lo}"></div><div class="grow"><label>${esc(meta.label)}: норма до</label><input class="rr-mx" type="number" step="0.1" value="${hi}"></div></div>`}).join(""):"";
    $("#useSched").closest("label").style.display=t.method==="esp32"?"flex":"none"; if(t.method!=="esp32"){$("#useSched").checked=false;$("#schedRow").style.display="none"}
    renderCols();
  };
  $("#sk").onchange=updateType; updateType();
  $("#no").onclick=()=>box.innerHTML="";
  $("#sjList").onchange=()=>{
    const j=js.find(x=>x.id===(selectedJournalIds()[0]||""));
    if(j&&!$("#useSched").checked&&j.columns.some(c=>/утро/i.test(c.name))&&j.columns.some(c=>/вечер/i.test(c.name))&&$("#sk").selectedOptions[0]&&types.find(t=>t.key===$("#sk").value).method==="esp32"){
      schedTimes=["08:00","20:00"];$("#useSched").checked=true;$("#schedRow").style.display="block";
      $("#schedHint").textContent="В этом журнале есть колонки «утро» и «вечер» — включил расписание на 08:00 и 20:00, проверьте ниже, что колонки распределены верно.";
      renderSched();
    }
    renderCols();
  };
  $("#ok").onclick=async()=>{try{
    const kind=$("#sk").value;
    let fieldMapping={};
    if(curJournal){
      const seen={};
      for(const r of $("#rrWrap").querySelectorAll(".rr")){
        const role=r.querySelector(".rr-role").value; if(role!=="value"&&role!=="time")continue;
        const slotSel=r.querySelector(".rr-slot"),slot=slotSel?slotSel.value:"*";
        const chanSel=r.querySelector(".rr-chan"),chan=chanSel?chanSel.value:guessChannel({name:r.dataset.col});
        const k=chan+":"+role+":"+slot;
        if(seen[k]){$("#er").textContent=`Колонки «${seen[k]}» и «${r.dataset.col}» назначены на одно и то же (${CHANNEL_META[chan]?CHANNEL_META[chan].label+", ":""}${slot==="*"?"без расписания — включите расписание с утром и вечером":slot}) — выберите им разные слоты или каналы.`;return}
        seen[k]=r.dataset.col;
      }
      fieldMapping={...collectRoles($("#rrWrap"),curJournal),hybridConfirm:$("#useHybrid").checked};
    }
    const jIds=selectedJournalIds();
    const r=await api("/api/admin/sensor-tokens",{method:"POST",body:JSON.stringify({label:$("#sn").value||"Датчик",journalId:jIds[0]||null,fieldMapping,kind})});
    if(jIds.length>1){try{await api(`/api/v39/sensors/${r.token}/journals`,{method:"PUT",body:JSON.stringify({journal_ids:jIds})})}catch(x){console.warn(x)}}
    const settings={intervalMin:Math.max(1,+$("#sInterval").value||15)};
    const rangeRows=[...$("#rangeRow").querySelectorAll("[data-chan-range]")];
    if(rangeRows.length)settings.limits=rangeRows.map(rr=>{const ch=rr.dataset.chanRange,meta=CHANNEL_META[ch]||{label:ch,unit:types.find(x=>x.key===kind).unit};
      return {key:ch,title:meta.label,unit:meta.unit,min:rr.querySelector(".rr-mn").value,max:rr.querySelector(".rr-mx").value}});
    if($("#useSched").checked&&schedTimes.length)settings.scheduleTimes=schedTimes;
    await api(`/api/admin/sensor-tokens/${r.token}/settings`,{method:"PUT",body:JSON.stringify(settings)});
    const t=types.find(x=>x.key===kind);
    box.innerHTML=t.method==="esp32"?`<div class="card"><h3>Датчик создан</h3><ol class="steps"><li>Скачайте прошивку: <a href="/api/admin/sensor-tokens/${r.token}/firmware.ino"><b>sensor.ino</b></a> (адрес сервера, токен и тип датчика уже внутри).</li><li>${esc(t.wiring)}</li><li>Впишите имя и пароль вашего Wi-Fi в начале файла, загрузите в ESP32 через Arduino IDE (библиотеки указаны в комментарии в начале файла).</li><li>Через минуту здесь появятся показания.</li></ol><p class="mut">Свой контроллер: POST на <code>/api/sensors/${r.token}/reading</code> с телом <code>{"temp": 4.2}</code>, либо для множества устройств сразу — <code>/api/sensors/batch</code> (см. «Настройка»).</p><button class="btn sec" onclick="go('sensors')">Готово</button></div>`
      :`<div class="card"><h3>Добавлено</h3><p>${esc(t.wiring)}</p><p class="mut">Токен устройства (если нужен для своего скрипта): <a href="/api/admin/sensor-tokens/${r.token}/token.txt">скачать</a></p><button class="btn sec" onclick="go('sensors')">Готово</button></div>`;
  }catch(e){$("#er").textContent=e.message}}}
function limitBlock(l,i){return `<div class="card" data-lim="${i}" style="background:var(--paper);margin:10px 0">
  <div class="row"><div class="grow"><label>Ключ канала</label><input class="li-key" value="${esc(l.key)}"></div><div class="grow"><label>Название</label><input class="li-title" value="${esc(l.title||"")}"></div><div class="grow"><label>Ед.</label><input class="li-unit" value="${esc(l.unit||"")}"></div></div>
  <div class="row"><div class="grow"><label>Норма от</label><input class="li-mn" type="number" step="0.1" value="${l.min??""}"></div><div class="grow"><label>Норма до</label><input class="li-mx" type="number" step="0.1" value="${l.max??""}"></div></div>
  <div class="row"><div class="grow"><label>«На грани», % от нормы</label><input class="li-warn" type="number" step="1" value="${l.warn_pct??15}"></div><div class="grow"><label>«Тревога» сверху, %</label><input class="li-ch" type="number" step="1" value="${l.crit_pct_hi??50}"></div><div class="grow"><label>«Тревога» снизу, %</label><input class="li-cl" type="number" step="1" value="${l.crit_pct_lo??30}"></div></div>
  </div>`}
async function limitsForm(token){const [d,types]=await Promise.all([api("/api/sensors/live"),sensorTypes()]);const v=d.devices.find(x=>x.token===token);if(!v)return;
  const lims=v.limits.length?v.limits:[{key:"temp",title:"Показание",unit:""}];
  let schedTimes=(v.schedule||[]).slice();
  const renderSched=()=>{const el=$("#schedChips2");if(el)el.innerHTML=schedTimes.map((t,i)=>`<span class="chip">${t} <a href="#" data-rmt="${i}" style="color:var(--bad);text-decoration:none">✕</a></span>`).join("")||'<span class="mut">не задано — пишет по интервалу</span>'};
  $("#sf").innerHTML=`<div class="card"><h3>Настройка: ${esc(v.label)}</h3><label>Тип</label><select id="lki">${types.map(t=>`<option value="${esc(t.key)}" ${t.key===v.kind?"selected":""}>${esc(t.title)}</option>`).join("")}</select>
  <p class="mut" style="font-size:12px;margin:10px 0 0">Пороги по каждому показателю (проценты посчитаны по умолчанию — поменяйте, если нужно):</p>
  <div id="limBlocks">${lims.map((l,i)=>limitBlock(l,i)).join("")}</div>
  <label class="row" style="text-transform:none;font-size:14px;color:var(--ink)"><input type="checkbox" id="useSched2" ${schedTimes.length?"checked":""} style="width:auto;margin:0"> Писать в журнал по расписанию (не по интервалу)</label>
  <div id="schedRow2" style="display:${schedTimes.length?"block":"none"}"><div class="row"><input id="schedInput2" type="time" value="08:00"><button class="btn sec sm" id="schedAdd2" type="button">Добавить</button></div><div class="chips" id="schedChips2" style="margin-top:8px"></div></div>
  <div class="row" id="intervalRow" style="display:${schedTimes.length?"none":"flex"}"><div class="grow"><label>Писать в журнал раз в (мин)</label><input id="li" type="number" value="${v.interval_min||15}"></div><div class="grow"><label>Тревога «нет связи» через (мин)</label><input id="lo" type="number" value="${v.offline_after_min||20}"></div></div>
  <div class="row" style="margin-top:12px"><button class="btn" id="sv">Сохранить</button><button class="btn sec" id="cn">Отмена</button><span class="grow"></span><button class="btn bad sm" id="rm">Удалить датчик</button></div></div>`;
  renderSched();
  $("#useSched2").onchange=e=>{$("#schedRow2").style.display=e.target.checked?"block":"none";$("#intervalRow").style.display=e.target.checked?"none":"flex"};
  $("#schedAdd2").onclick=()=>{const val=$("#schedInput2").value;if(val&&!schedTimes.includes(val)){schedTimes.push(val);schedTimes.sort();renderSched()}};
  $("#schedChips2").onclick=e=>{const a=e.target.closest("[data-rmt]");if(a){e.preventDefault();schedTimes.splice(+a.dataset.rmt,1);renderSched()}};
  $("#cn").onclick=()=>$("#sf").innerHTML="";
  $("#sv").onclick=async()=>{
    const limits=[...$("#limBlocks").querySelectorAll("[data-lim]")].map(b=>({key:b.querySelector(".li-key").value,title:b.querySelector(".li-title").value,unit:b.querySelector(".li-unit").value,min:b.querySelector(".li-mn").value,max:b.querySelector(".li-mx").value,warnPct:b.querySelector(".li-warn").value,critPctHi:b.querySelector(".li-ch").value,critPctLo:b.querySelector(".li-cl").value}));
    await api(`/api/admin/sensor-tokens/${token}/settings`,{method:"PUT",body:JSON.stringify({kind:$("#lki").value,intervalMin:$("#li").value,offlineAfterMin:$("#lo").value,scheduleTimes:$("#useSched2").checked?schedTimes:[],limits})});$("#sf").innerHTML=""};
  $("#rm").onclick=async()=>{if(confirm("Удалить датчик? История показаний останется в журналах.")){await api("/api/admin/sensor-tokens/"+token,{method:"DELETE"});go("sensors")}}}

/* ---------- ЛЮДИ (QR) ---------- */
async function people(){
  const shopsList=await api("/api/shops");
  $("#main").innerHTML=`<header class="top"><div><small>Регистрация по QR</small><h1>Люди</h1></div></header><div id="pn"></div>
  <div class="card"><h3>Новое приглашение</h3><p class="mut">Сотрудник наводит камеру на QR, вводит имя, логин и пароль — аккаунт создаётся на этом сервере.</p><label>Кто регистрируется</label><select id="ir"><option value="">Без цеха (только стена)</option>${shopsList.map(x=>`<option value="${esc(x.code)}">${esc(x.name)}</option>`).join("")}</select>
  <div class="row"><div class="grow"><label>Название (для вас)</label><input id="il" placeholder="Смена 1, сентябрь"></div><div class="grow"><label>Действует, дней</label><input id="id" type="number" value="7"></div></div><label class="row" style="text-transform:none;font-size:14px;color:var(--ink)"><input type="checkbox" id="ia" style="width:auto;margin:0"> Подтверждать автоматически (без проверки админом)</label><div class="sp"></div><button class="btn" id="ic">Создать QR</button></div><div id="iv"></div>`;
  $("#ic").onclick=async()=>{const shop=$("#ir").value;await api("/api/invites",{method:"POST",body:JSON.stringify({role:"employee",shop:shop||null,label:$("#il").value,days:$("#id").value,autoApprove:$("#ia").checked})});draw()};
  const draw=async()=>{const [pd,iv]=await Promise.all([api("/api/wall/pending"),api("/api/invites")]);
    $("#pn").innerHTML=pd.length?`<div class="card"><h3>Ждут подтверждения (${pd.length})</h3>${pd.map(u=>`<div class="row cm"><div class="grow"><b>${esc(u.name)}</b> <span class="mut">${esc(u.login)} · ${esc(u.shop||u.role)}</span></div><button class="btn sm" data-ap="approve|${u.id}">Принять</button><button class="btn sec sm" data-ap="reject|${u.id}">Отклонить</button></div>`).join("")}</div>`:"";
    $("#iv").innerHTML=iv.map(i=>`<div class="card row" style="align-items:flex-start"><div class="qr"><img src="/api/invites/${i.code}/qr.svg" alt="QR"></div><div class="grow"><b>${esc(i.label||"Приглашение")}</b><div class="chips" style="margin:6px 0"><span class="chip">${esc(i.shop||"без цеха")}</span><span class="chip">до ${new Date(i.expires_at).toLocaleDateString("ru-RU")}</span><span class="chip">${i.uses} рег.</span>${i.auto_approve?'<span class="chip">авто</span>':""}</div><code>${esc(location.origin)}/join/${esc(i.code)}</code><div class="sp"></div><button class="btn sec sm" data-rv="${i.code}">Отозвать</button> <button class="btn sec sm" data-pr="${i.code}">Печать</button></div></div>`).join("")};
  $("#main").onclick=async e=>{const a=e.target.closest("[data-ap]");if(a){const[x,id]=a.dataset.ap.split("|");await api(`/api/wall/pending/${id}/${x}`,{method:"POST"});draw();pollAlerts()}const r=e.target.closest("[data-rv]");if(r&&confirm("Отозвать QR?")){await api("/api/invites/"+r.dataset.rv,{method:"DELETE"});draw()}const p=e.target.closest("[data-pr]");if(p){const w=window.open("");w.document.write(`<body style="font-family:sans-serif;text-align:center"><h1>Регистрация сотрудника</h1><p>Наведите камеру телефона на QR (телефон должен быть в Wi-Fi предприятия)</p><img src="/api/invites/${p.dataset.pr}/qr.svg" width="420"><script>setTimeout(()=>print(),400)<\/script>`);w.document.close()}};
  draw()}

/* ---------- ПОСЕТИТЕЛИ (аналитика: кто приходил и для чего) ---------- */
function bars(series,keys,colors){const W=320,H=90,bw=W/series.length;const max=Math.max(1,...series.map(p=>keys.reduce((a,k)=>a+p[k],0)));
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" preserveAspectRatio="none">${series.map((p,i)=>{let y=H;return keys.map(k=>{const h=p[k]/max*(H-14);y-=h;return h>0?`<rect x="${(i*bw+1).toFixed(1)}" y="${y.toFixed(1)}" width="${(bw-2).toFixed(1)}" height="${h.toFixed(1)}" fill="${colors[k]}"/>`:""}).join("")}).join("")}</svg>`}
async function visitorsPending(){
  const rows=await api("/api/visitors/pending").catch(()=>[]);
  if(!rows.length)return"";
  return `<div class="card" id="vpending" style="border-left:4px solid var(--acc)"><h3>Ждут решения: допуск / не допуск (${rows.length})</h3>${rows.map(r=>`<div class="cm" data-vp="${r.id}"><div class="row"><b class="grow">${esc(r.values["ФИО"])}</b><span class="mut" style="font-size:12px">${ago(r.submittedAt)}</span></div><div class="mut" style="font-size:13px">${esc(r.values["Компания"])} · ${esc(r.values["Цель визита"])}${r.values["Сопровождающий"]?` · к ${esc(r.values["Сопровождающий"])}`:" · сопровождающий не выбран"}</div>
    <div class="row" style="margin-top:8px"><input class="vp-comment" placeholder="Комментарий (необязательно)" style="margin:0"></div>
    <div class="row" style="margin-top:8px"><button class="btn sm" data-vdecide="${r.id}|допуск">Допустить</button><button class="btn bad sm" data-vdecide="${r.id}|не допуск">Не допускать</button></div></div>`).join("")}</div>`;
}
async function visitors(){
  $("#main").innerHTML=`<header class="top"><div><small>Кто приходил и для чего</small><h1>Посетители</h1></div></header><div id="vp"></div><div id="vk"></div>`;
  const drawPending=async()=>{if(tab==="visitors")$("#vp").innerHTML=await visitorsPending()};
  $("#main").addEventListener("click",async e=>{
    const b=e.target.closest("[data-vdecide]");if(!b)return;
    const [id,access]=b.dataset.vdecide.split("|"),card=b.closest("[data-vp]"),comment=card.querySelector(".vp-comment").value;
    try{await api(`/api/visitors/${id}/decide`,{method:"POST",body:JSON.stringify({access,comments:comment})});drawPending()}catch(x){alert(x.message)}
  });
  const canSeeStats=isAdmin()||me.role==="sanvrach";
  window.__visitorsRefresh=()=>{if(canSeeStats)draw();drawPending()};
  await drawPending();timers.push(setInterval(drawPending,20000));
  if(!canSeeStats){$("#vk").innerHTML=`<p class="mut">Полная статистика по посетителям доступна администратору и санврачу. Здесь вы видите и подтверждаете только тех посетителей, к которым вас назначили сопровождающим.</p>`;return}
  const draw=async()=>{if(tab!=="visitors")return;const d=await api("/api/checkins/live").catch(()=>null);if(!d)return;
    const dayLbl=d.daily.map(p=>new Date(p.d).toLocaleDateString("ru-RU",{day:"2-digit",month:"2-digit"}));
    $("#vk").innerHTML=`<div class="grid">
      <div class="card"><div class="mut" style="font-size:12px">Сегодня всего</div><div class="val">${d.todayCount}</div></div>
      <div class="card"><div class="mut" style="font-size:12px">Внешних посетителей сегодня</div><div class="val">${d.onSiteVisitors}</div></div>
    </div>
    <div class="card"><h3>Живой график — визиты по часам (48 ч)</h3><div class="row" style="font-size:12px;gap:14px;margin-bottom:4px"><span><span class="chip" style="background:#c1622b22;color:#9c4c1f">■</span> посетители</span><span><span class="chip" style="background:#2b4a6322;color:#2b4a63">■</span> вход в цех без пароля</span></div>${bars(d.hourly,["visitor","anon"],{visitor:"#c1622b",anon:"#2b4a63"})}<div class="row mut" style="font-size:10px;justify-content:space-between"><span>48 ч назад</span><span>24 ч</span><span>сейчас</span></div></div>
    <div class="card"><h3>По дням (30 дней)</h3>${bars(d.daily,["visitor","anon"],{visitor:"#c1622b",anon:"#2b4a63"})}<div class="row mut" style="font-size:10px;justify-content:space-between">${dayLbl[0]?`<span>${dayLbl[0]}</span><span>${dayLbl[dayLbl.length-1]}</span>`:""}</div></div>
    <div class="grid">
      <div class="card"><h3>Цели визитов (90 дней)</h3>${d.byPurpose.length?d.byPurpose.map(p=>`<div class="row" style="justify-content:space-between;padding:4px 0;border-bottom:1px dashed var(--line)"><span>${esc(p.purpose)}</span><b>${p.n}</b></div>`).join(""):'<p class="mut">Пока нет данных</p>'}</div>
      <div class="card"><h3>Вход без пароля по цехам (90 дней)</h3>${d.byShop.length?d.byShop.map(p=>`<div class="row" style="justify-content:space-between;padding:4px 0;border-bottom:1px dashed var(--line)"><span>${esc(p.shop)}</span><b>${p.n}</b></div>`).join(""):'<p class="mut">Пока нет данных</p>'}</div>
    </div>
    <div class="card"><div class="row"><h3 class="grow">Журнал посещений</h3><input id="vq" placeholder="Поиск: имя, организация, цель, цех" style="max-width:260px;margin:0"></div><div id="vlist"></div></div>`;
    const list=(rows)=>rows.map(r=>`<div class="cm row" style="align-items:flex-start"><div class="av ${r.kind==="visitor"?"":"sys"}" style="width:30px;height:30px;font-size:13px">${r.kind==="visitor"?"П":"Ц"}</div><div class="grow"><b>${esc(r.name||"—")}</b> ${r.org?`· ${esc(r.org)}`:""}${r.shop?` · цех «${esc(r.shop)}»`:""}<div class="mut" style="font-size:12px">${esc(r.purpose||"")}</div></div><span class="mut" style="font-size:12px;white-space:nowrap">${ago(r.ts)}</span></div>`).join("")||'<p class="mut">Ничего не найдено</p>';
    $("#vlist").innerHTML=list(d.recent);
    let t;$("#vq").oninput=e=>{clearTimeout(t);t=setTimeout(async()=>{const q=e.target.value.trim();$("#vlist").innerHTML=list(q?await api("/api/checkins?q="+encodeURIComponent(q)):d.recent)},300)}};
  await draw();timers.push(setInterval(draw,20000))}

/* ---------- ЦЕХА ---------- */
async function shops(){
  const d=await api("/api/admin/shops"),J=Object.fromEntries(d.journals.map(j=>[j.id,j]));
  $("#main").innerHTML=`<header class="top"><div><small>Какие журналы ведёт каждый цех</small><h1>Цеха</h1></div></header>
  <div class="card"><p class="mut" style="margin:0 0 8px">Сотрудник видит и заполняет только журналы своего цеха — у каждого цеха свой набор. Датчики пишут в те же журналы параллельно; записи сотрудников и датчиков помечены. Удалять записи может только главный администратор.</p><div class="row"><input id="ns" class="grow" style="margin:0" placeholder="Новый цех, например: Выпечка"><button class="btn" id="nb">Добавить цех</button></div><div class="err" id="ne"></div></div>
  ${d.unassigned.length?`<div class="card"><h3>Без цеха (${d.unassigned.length})</h3><p class="mut">Эти сотрудники пока не видят журналов.</p>${d.unassigned.map(u=>userRow(u,d.shops)).join("")}</div>`:""}
  ${d.shops.map(s=>`<div class="card" data-shop="${esc(s.code)}"><div class="row"><h3 class="grow">${esc(s.name)}</h3><span class="chip">${s.journalIds.length} журн.</span><span class="chip">${s.users.length} сотр.</span><button class="btn sec sm" data-open>Настроить</button></div><div class="det" hidden></div></div>`).join("")}`;
  $("#nb").onclick=async()=>{try{await api("/api/admin/shops",{method:"POST",body:JSON.stringify({name:$("#ns").value})});shops()}catch(e){$("#ne").textContent=e.message}};
  $("#main").onchange=async ev=>{const m=ev.target.closest("[data-mv]");if(m){await api(`/api/admin/users/${m.dataset.mv}/shop`,{method:"PUT",body:JSON.stringify({shop:m.value||null})});shops()}};
  $("#main").onclick=async e=>{
    const o=e.target.closest("[data-open]");if(!o)return;const card=o.closest("[data-shop]"),det=card.querySelector(".det"),s=d.shops.find(x=>x.code===card.dataset.shop);
    if(!det.hidden){det.hidden=true;return}det.hidden=false;
    det.innerHTML=`<div class="sp"></div><label>Журналы цеха</label><input class="flt" placeholder="Поиск по номеру или названию">
    <div class="row" style="margin:8px 0"><button class="btn sec sm" data-all>Отметить все</button><button class="btn sec sm" data-none>Снять все</button><span class="grow"></span><span class="mut cnt"></span></div>
    <div class="jl-list" style="max-height:340px;overflow:auto;border:1px solid var(--line);border-radius:10px">${d.journals.map(j=>`<label class="row jr" style="text-transform:none;font-size:14px;color:var(--ink);margin:0;padding:8px 10px;border-bottom:1px solid var(--line);font-weight:400;letter-spacing:0"><input type="checkbox" style="width:auto;margin:0" value="${esc(j.id)}" ${s.journalIds.includes(j.id)?"checked":""}><span class="grow"><b>${esc(j.id)}</b> ${esc(j.title)}</span>${j.sensors?'<span class="chip">датчик</span>':""}</label>`).join("")}</div>
    <div class="row" style="margin-top:10px"><button class="btn" data-save>Сохранить журналы цеха</button><span class="grow"></span><button class="btn sec sm" data-ren>Переименовать</button><button class="btn bad sm" data-del>Удалить цех</button></div><div class="err"></div>
    <label style="margin-top:16px">Сотрудники цеха</label>${s.users.map(u=>userRow(u,d.shops)).join("")||'<p class="mut">Пока никого. Пригласите по QR (вкладка «Люди») и выберите этот цех.</p>'}`;
    const cbs=()=>[...det.querySelectorAll('.jl-list input')],cnt=()=>det.querySelector(".cnt").textContent="выбрано: "+cbs().filter(c=>c.checked).length;cnt();
    det.onchange=ev=>{if(ev.target.matches(".jl-list input"))cnt()};
    det.querySelector(".flt").oninput=ev=>{const q=ev.target.value.toLowerCase();det.querySelectorAll(".jr").forEach(r=>r.style.display=r.textContent.toLowerCase().includes(q)?"":"none")};
    det.onclick=async ev=>{const t=ev.target,er=det.querySelector(".err");ev.stopPropagation();
      if(t.matches("[data-all]")){det.querySelectorAll(".jr").forEach(r=>{if(r.style.display!=="none")r.querySelector("input").checked=true});cnt()}
      else if(t.matches("[data-none]")){det.querySelectorAll(".jr").forEach(r=>{if(r.style.display!=="none")r.querySelector("input").checked=false});cnt()}
      else if(t.matches("[data-save]")){try{await api(`/api/admin/shops/${encodeURIComponent(s.code)}/journals`,{method:"PUT",body:JSON.stringify({journalIds:cbs().filter(c=>c.checked).map(c=>c.value)})});shops()}catch(x){er.textContent=x.message}}
      else if(t.matches("[data-ren]")){const n=prompt("Новое название цеха",s.name);if(n){await api("/api/admin/shops/"+encodeURIComponent(s.code),{method:"PUT",body:JSON.stringify({name:n})});shops()}}
      else if(t.matches("[data-del]")){if(confirm("Удалить цех «"+s.name+"»? Журналы и записи не пострадают.")){try{await api("/api/admin/shops/"+encodeURIComponent(s.code),{method:"DELETE"});shops()}catch(x){er.textContent=x.message}}}}}}
const userRow=(u,list)=>`<div class="row cm"><div class="grow"><b>${esc(u.name)}</b> <span class="mut">${esc(u.login)}</span></div><select data-mv="${u.id}" style="width:auto;margin:0"><option value="">без цеха</option>${list.map(x=>`<option value="${esc(x.code)}" ${u.shop===x.code||(x.users&&x.users.some(y=>y.id===u.id))?"selected":""}>${esc(x.name)}</option>`).join("")}</select></div>`;

/* ---------- НАСТРОЙКА ---------- */

async function renderLicenseBlock(){
  let st;
  try{st=await api("/api/license")}catch(e){return}
  let box=document.getElementById("licenseBox");
  if(!box){
    const host=document.getElementById("setupCompany")||document.querySelector("#main .card")||document.getElementById("main");
    box=document.createElement("div");
    box.id="licenseBox";
    box.className="card";
    box.style.marginTop="16px";
    if(host&&host.parentNode) host.parentNode.insertBefore(box, host.nextSibling);
    else if(document.getElementById("main")) document.getElementById("main").appendChild(box);
    else return;
  }
  const color=st.status==="licensed"?"var(--ok)":st.status==="trial"?"var(--warn)":"var(--bad)";
  const title=st.status==="licensed"?"Лицензия активна":st.status==="trial"?`Пробный период · ${st.daysLeft} дн.`:"Лицензия не активна";
  box.innerHTML=`<h3>Лицензия ZHUR</h3>
    <p style="margin:0 0 10px;font-size:14px"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:8px"></span><b>${esc(title)}</b>
    ${st.org?` · ${esc(st.org)}`:""}
    ${st.expires?` · до ${esc(String(st.expires).slice(0,10))}`:""}</p>
    ${st.reason&&st.status!=="licensed"?`<p class="mut" style="margin:0 0 10px">${esc(st.reason)}</p>`:""}
    <label>Ключ лицензии</label>
    <textarea id="licKey" rows="3" placeholder="Вставьте ключ, полученный при покупке" style="width:100%;font-family:monospace;font-size:12px"></textarea>
    <div class="row" style="margin-top:10px;gap:8px;flex-wrap:wrap">
      <button class="btn" id="licAct">Активировать</button>
      <span class="mut" id="licMsg" style="font-size:13px"></span>
    </div>
    <p class="mut" style="margin-top:10px;font-size:12px">ID машины: <code style="user-select:all">${esc(st.machine||"")}</code></p>`;
  const btn=box.querySelector("#licAct");
  if(btn)btn.onclick=async()=>{
    const key=(box.querySelector("#licKey").value||"").trim();
    if(!key){box.querySelector("#licMsg").textContent="Вставьте ключ";return}
    try{
      const r=await api("/api/license/activate",{method:"POST",body:JSON.stringify({key})});
      box.querySelector("#licMsg").textContent="Активировано";
      renderLicenseBlock();
    }catch(e){box.querySelector("#licMsg").textContent=e.message||"Ошибка"}
  };
}

async function renderCompanyBlock(need){
  const box=document.createElement("div");box.id="cbx";$("#main").appendChild(box);
  const c=await api("/api/settings/company");
  box.innerHTML=`<div class="card" style="${need.configured?"":"border-color:var(--warn)"}"><h3>Организация (для этой установки)</h3>${need.configured?"":'<p class="mut">Не заполнено — название и адрес подставляются в печать журналов и на вход. Заполните один раз при установке на новом предприятии.</p>'}
  <label>Название организации</label><input id="cn" value="${esc(c.companyName)}" placeholder="ООО «Название»">
  <label>Юридический адрес</label><input id="ca" value="${esc(c.companyAddress)}">
  <div class="row"><div class="grow"><label>Руководитель, ФИО</label><input id="cd" value="${esc(c.directorName)}"></div><div class="grow"><label>Должность</label><input id="ct" value="${esc(c.directorTitle)}"></div></div>
  <label>Логотип (PNG/JPG/SVG, до 3 МБ) — используется на входе и в PWA</label><div class="row"><label class="btn sec sm" style="margin:0;text-transform:none;font-size:13px;letter-spacing:0;color:var(--ink)">Выбрать файл<input type="file" id="clogo" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden></label>${need.hasLogo?`<img src="branding/logo?${Date.now()}" style="height:32px;border-radius:6px" alt=""><button class="btn sec sm" id="crmlogo">Убрать</button>`:""}</div>
  <div class="sp"></div><button class="btn" id="csave">Сохранить</button><span class="err" id="cerr"></span></div>
  ${need.defaultPassword?`<div class="alertbar"><b>⚠ Пароль admin000 не изменён</b><div class="mut" style="font-size:13px;margin-top:4px">Смените его в электронных журналах: профиль → «Сменить пароль», прежде чем передавать доступ сотрудникам.</div></div>`:""}`;
  box.querySelector("#csave").onclick=async()=>{try{await api("/api/settings/company",{method:"PUT",body:JSON.stringify({companyName:box.querySelector("#cn").value,companyAddress:box.querySelector("#ca").value,directorName:box.querySelector("#cd").value,directorTitle:box.querySelector("#ct").value})});box.querySelector("#cerr").textContent="Сохранено";setTimeout(()=>go("setup"),400)}catch(e){box.querySelector("#cerr").textContent=e.message}};
  box.querySelector("#clogo").onchange=async e=>{const f=e.target.files[0];if(!f)return;await fetch("/api/admin/branding/logo",{method:"POST",headers:{"Content-Type":f.type},body:f,credentials:"same-origin"});go("setup")};
  const rm=box.querySelector("#crmlogo");if(rm)rm.onclick=async()=>{await api("/api/admin/branding/logo",{method:"DELETE"});go("setup")}}
async function setup(){
  $("#main").innerHTML=`<header class="top"><div><small>Подключение устройств</small><h1>Настройка</h1></div></header>`;
  if(isAdmin()){const need=await api("/api/setup/needed").catch(()=>null);if(need)renderCompanyBlock(need);renderLicenseBlock()}
  const i=await api("/api/setup/info");const urls=i.ips.map(ip=>`http://${ip}:${i.port}/hub.html`);const hs=i.https?i.ips.map(ip=>`https://${ip}:${i.httpsPort}/hub.html`):[];
  $("#main").insertAdjacentHTML("beforeend",`<div class="card"><h3>Адрес сервера</h3><p class="mut">Телефоны и планшеты должны быть в Wi-Fi предприятия. Наведите камеру:</p><div class="row">${(hs.length?hs:urls).map(u=>`<div><div class="qr"><img src="/api/qr.svg?text=${encodeURIComponent(u)}" alt=""></div><code>${esc(u)}</code></div>`).join("")||'<span class="mut">Нет сети</span>'}</div></div>
  <div class="card"><h3>Установка как приложения (PWA)</h3><p class="mut">Браузеры разрешают установку и офлайн-режим только по HTTPS. Статус: ${i.https?'<b style="color:var(--ok)">HTTPS включён</b>':'<b style="color:var(--warn)">HTTPS не настроен</b> — доступна обычная закладка/ярлык'}</p>
  <ol class="steps"><li>На сервере один раз: <code>npm run cert</code>, затем перезапустить сервер.</li><li>Закрепите за ПК постоянный IP в роутере (DHCP-резерв).</li><li>На каждом устройстве откройте <a href="setup/cert.crt">сертификат</a> и установите: <b>Android</b> — Настройки → Безопасность → Шифрование и учётные данные → Установить сертификат → Сертификат ЦС. <b>iPhone</b> — установить профиль, затем Настройки → Основные → Об этом устройстве → Доверие сертификатам. <b>Windows</b> — двойной клик → «Доверенные корневые центры сертификации».</li><li>Откройте адрес <b>https://…:${i.httpsPort}</b>: Android/Chrome — меню ⋮ → «Установить приложение»; iPhone/Safari — «Поделиться» → «На экран Домой»; ПК Chrome/Edge — значок установки в адресной строке.</li></ol><p class="mut">Индивидуальное использование: на каждом устройстве входите под своим логином — приложение помнит вход 12 часов. Общий планшет цеха: заведите отдельный аккаунт цеха и закрепите приложение на экране.</p></div>
  <div class="card"><h3>Подключение датчика за 5 минут</h3><ol class="steps"><li>Вкладка «Датчики» → «+ Датчик»: выберите тип (температура DS18B20/термопара/PT100-PT1000/термистор/ИК, влажность, весы, сканер), журнал и норму.</li><li>Для ESP32-датчиков скачайте прошивку — адрес, токен и тип уже вписаны; схема подключения показывается прямо в форме создания под выбранным типом.</li><li>Весы и сканер подключаются к ПК/планшету напрямую (USB/RS232) — без прошивки, см. ниже.</li><li>Свой контроллер (не ESP32): POST JSON на адрес датчика или GET <code>/push?temp=4.2</code>.</li></ol><p class="mut">Показания идут в журнал раз в N минут (или по расписанию, если задано — например, только утром и вечером), а при выходе за норму — по правилам ниже. Внутренняя тревога видна на вкладке «Датчики» сразу; на стену выносится только критичное отклонение (сверх нормы больше чем на 50% или ниже нормы больше чем на 30%) или обычное отклонение, которое не устранилось за 5 проверок подряд либо за час — так холодильник, который на минуту открыли для загрузки, не поднимает лишний шум.</p></div>
  <div class="card"><h3>Весы (весовая платформа) и сканер штрихкодов</h3><p class="mut">Оба варианта подключаются к тому компьютеру/планшету, где открыт браузер — по USB, без прошивки и без Wi-Fi-модуля.</p><ul class="steps"><li><b>Весы:</b> на вкладке заполнения журнала (там, где есть числовая колонка) появится кнопка «⚖ Подключить весы» — выбираете последовательный порт один раз, дальше вес подставляется в поле сам. Работает в Chrome/Edge на компьютере; на iPhone/iPad браузеры такое пока не поддерживают — там придётся вводить вес вручную.</li><li><b>Сканер:</b> обычный USB-сканер штрихкодов работает как клавиатура. На вкладке заполнения журнала есть кнопка «📷 Сканирование» — курсор встаёт в невидимое поле, каждый скан добавляет +1 к счётчику годной продукции (штук). Годится для приёмки/подсчёта коробок.</li></ul></div>
  <div class="card"><h3>Контроллеры и много датчиков (от десятков до сотен)</h3><p class="mut">Отдельный контроллер (Modbus-шлюз, ПЛК) не обязателен: один ESP32 «весит» на сети как обычный Wi-Fi-клиент, и 50–100 таких модулей роутер потянет без проблем — как 100 телефонов. Контроллер имеет смысл, если у вас уже есть промышленные датчики на Modbus/4-20 мА и их дорого менять на ESP32-модули — тогда шлюз сам опрашивает их и шлёт данные на сервер.</p><p class="mut">Чтобы не открывать сотни отдельных запросов одновременно, для контроллера/шлюза есть пакетный приём — один запрос сразу за много каналов:</p><pre style="background:var(--chip);padding:10px;border-radius:8px;overflow-x:auto;font-size:12px">POST /api/sensors/batch
[{"token":"токен1","readings":{"temp":4.2}},
 {"token":"токен2","readings":{"temp":-18.1}}]</pre><p class="mut">Сервер обрабатывает такие пакеты синхронно и очень быстро (доли миллисекунды на запись) — обычной работе журналов это не мешает даже при сотнях устройств.</p></div>
  <div class="card" id="studioBox"><h3>Конструктор журналов</h3>
  <p class="mut">Примеры, импорт Excel/JSON, создание из текста (нейросеть если подключена).</p>
  <div class="row" style="flex-wrap:wrap;gap:8px">
    <button class="btn sm" id="studioEx">Примеры</button>
    <a class="btn sec sm" style="text-decoration:none" href="/api/v38/journal-studio/template.xlsx">Шаблон Excel</a>
    <button class="btn sec sm" id="studioText">Из описания</button>
    <a class="btn sec sm" style="text-decoration:none" href="kiosk.html">Киоск</a>
  </div>
  <div id="studioOut" class="mut" style="margin-top:10px;font-size:13px"></div>
  </div>
  <div id="storageBox" class="card"><h3>Место на диске: сколько нужно и на сколько лет хватит</h3><div class="mut">считаю…</div></div>`);
  if(isAdmin()){
    const so=$("#studioOut");
    $("#studioEx").onclick=async()=>{try{const d=await api("/api/v38/journal-studio/examples");so.innerHTML=(d.examples||[]).map(e=>`<div class="row" style="margin:6px 0"><span class="grow"><b>${esc(e.title)}</b><br><span class="mut">${esc(e.purpose||"")}</span></span><button class="btn sm" data-ex="${esc(e.id)}">Создать</button></div>`).join("")||"нет";
      so.onclick=async ev=>{const b=ev.target.closest("[data-ex]");if(!b)return;try{const r=await api("/api/v38/journal-studio/from-example",{method:"POST",body:JSON.stringify({example_id:b.dataset.ex})});so.innerHTML=`Создан журнал <b>${esc(r.journal.id)}</b> — ${esc(r.journal.title)}`;}catch(x){so.textContent=x.message}}
    }catch(x){so.textContent=x.message}};
    $("#studioText").onclick=async()=>{const text=prompt("Опишите журнал своими словами:");if(!text)return;try{const r=await api("/api/v38/journal-studio/from-text",{method:"POST",body:JSON.stringify({text,create:true})});so.innerHTML=`Источник: ${esc(r.source)}. Создан <b>${esc(r.journal&&r.journal.id||"")}</b> — ${esc(r.journal&&r.journal.title||"")}`;}catch(x){so.textContent=x.message}};
  }

  if(isAdmin())api("/api/admin/storage-forecast").then(f=>{$("#storageBox").innerHTML=`<h3>Место на диске: сколько нужно и на сколько лет хватит</h3>
    <div class="grid"><div><div class="mut" style="font-size:12px">База данных сейчас</div><div class="val">${f.dbSizeMB}<small> МБ</small></div></div>
    <div><div class="mut" style="font-size:12px">Записей в журналах</div><div class="val">${f.entriesTotal}</div></div>
    <div><div class="mut" style="font-size:12px">Датчиков</div><div class="val">${f.sensorsCount}</div></div></div>
    <table style="width:100%;border-collapse:collapse;margin-top:10px;font-size:13px"><tr><td class="mut">Прогноз за 1 год</td><td style="text-align:right"><b>${f.forecastMB.y1}</b> МБ</td></tr><tr><td class="mut">Прогноз за 7 лет</td><td style="text-align:right"><b>${(f.forecastMB.y7/1024).toFixed(1)}</b> ГБ</td></tr><tr><td class="mut">Прогноз за 15 лет</td><td style="text-align:right"><b>${(f.forecastMB.y15/1024).toFixed(1)}</b> ГБ</td></tr></table>
    <p class="mut" style="margin-top:8px">${esc(f.note)} Для сравнения: даже 500 ГБ — это в сотни раз больше прогноза на 15 лет при текущем числе датчиков.</p>`}).catch(()=>{});
}
boot();
