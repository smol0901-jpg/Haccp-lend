/* ZHUR landing: тема, меню, прогресс, симуляция дашборда, проверка нормы, заявка */
(()=>{"use strict";
const $=s=>document.querySelector(s);
// тема
const root=document.documentElement,tb=$("#themeBtn");
tb&&tb.addEventListener("click",()=>{const d=root.dataset.theme==="dark"?"light":"dark";root.dataset.theme=d;try{localStorage.setItem("zhur.site.theme",d)}catch(e){}});
// меню
const bg=$("#burger"),mn=$("#mobileNav");
if(bg&&mn){bg.addEventListener("click",()=>{mn.hidden=!mn.hidden;bg.setAttribute("aria-expanded",String(!mn.hidden))});mn.addEventListener("click",e=>{if(e.target.closest("a")){mn.hidden=true;bg.setAttribute("aria-expanded","false")}})}
// прогресс
const pr=$("#progress");addEventListener("scroll",()=>{const h=document.documentElement.scrollHeight-innerHeight;pr&&(pr.style.width=(h>0?Math.min(100,scrollY/h*100):0)+"%")},{passive:true});
// toast для PWA
window.siteToast=m=>{const t=document.createElement("div");t.textContent=m;t.style.cssText="position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#0b2a52;color:#fff;padding:12px 18px;border-radius:12px;z-index:99;font-weight:700";document.body.appendChild(t);setTimeout(()=>t.remove(),3500)};
// симуляция дашборда
const S=[{n:"Холодильник №1",u:"°C",b:3.2,lo:0,hi:6},{n:"Морозильник",u:"°C",b:-18.4,lo:-25,hi:-16},{n:"Котёл соуса",u:"°C",b:82,lo:80,hi:95},{n:"pH соуса",u:"",b:4.1,lo:3.8,hi:4.6},{n:"УФ-лампа, ресурс",u:"%",b:72,lo:15,hi:100}];
let broken=false;const box=$("#zSensors"),st=$("#zStatus"),bd=$("#zBadge"),btn=$("#zBreak");
const fmt=v=>(Math.round(v*10)/10).toFixed(1);
function tick(){if(!box)return;let bad=0;box.innerHTML=S.map((s,i)=>{let v=s.b+(Math.random()-.5)*(s.hi-s.lo)*.04;if(broken&&i===0)v=s.hi+2.4+Math.random()*.6;const o=v<s.lo||v>s.hi;if(o)bad++;return`<div class="zs-row${o?" bad":""}"><div><b>${s.n}</b><small>норма ${s.lo}…${s.hi} ${s.u}</small></div><span class="mono">${fmt(v)} ${s.u}</span></div>`}).join("");
st.textContent=bad?"Отклонение!":"Всё в норме";bd.textContent=bad+" "+(bad===1?"отклонение":"отклонений");bd.className="app-badge "+(bad?"warn":"ok")}
btn&&btn.addEventListener("click",()=>{broken=!broken;btn.textContent=broken?"Вернуть норму":"Спровоцировать сбой холодильника";tick()});
tick();setInterval(tick,1500);
const clk=$("#heroClock");setInterval(()=>{clk&&(clk.textContent=new Date().toLocaleTimeString("ru-RU"))},1000);
// проверка нормы: норма 0…+6 °C; тяжёлое — +50% / −30% от нормы (как у агента)
const r=$("#nRange"),nv=$("#nVal"),nr=$("#nRes");
function norm(){const v=+r.value;nv.textContent=(v>0?"+":"")+v.toFixed(1);let c,t,s;
if(v>=0&&v<=6){c="ok";t="В норме";s="Запись идёт в журнал как соответствующая.";if(v>=5||v<=0.5){c="warn";t="На грани нормы";s="Пока без тревоги, но агент отметит тренд."}}
else if(v>9||v<-3){c="bad";t="Тревога";s="Тяжёлое отклонение: сразу запись в журнал отклонений и уведомление.";}
else{c="warn";t="Превышает норму";s="Мягкое отклонение: тревога после серии повторов или по истечении часа.";}
nr.className="norm-res "+c;nr.innerHTML=t+"<small>"+s+"</small>"}
r&&(r.addEventListener("input",norm),norm());
// заявка
const CONTACT={endpoint:"",to:"smol0901@gmail.com"};
const f=$("#contactForm"),msg=$("#formMsg");
f&&f.addEventListener("submit",async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(f));if(d.website)return;
if(!d.name||!d.contact||!f.consent.checked){msg.textContent="Заполните имя, контакт и отметьте согласие.";return}
const text=`Заявка ZHUR\nИмя: ${d.name}\nКомпания: ${d.company||"-"}\nКонтакт: ${d.contact}\nЗадача: ${d.task||"-"}`;
if(CONTACT.endpoint){try{const x=await fetch(CONTACT.endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)});if(x.ok){msg.textContent="Заявка отправлена. Спасибо!";f.reset();return}}catch(_){}}
try{await navigator.clipboard.writeText(text)}catch(_){}
msg.textContent="Открываем письмо. Текст заявки скопирован, можно отправить и в Telegram @ASV_PROD.";
location.href=`mailto:${CONTACT.to}?subject=${encodeURIComponent("Заявка ZHUR")}&body=${encodeURIComponent(text)}`});
// управление демо-окном и сценариями
document.addEventListener("click",e=>{const b=e.target.closest("[data-run]");if(!b)return;const fr=$("#demoFrame");try{fr.contentWindow.zhurDemo.run(b.dataset.run);$("#demo").scrollIntoView({behavior:"smooth"})}catch(_){window.open("demo/index.html#scenarios","_blank")}});
// помощник с пресетами
const A={"Что такое ZHUR?":"ZHUR — локальный сервер электронных журналов ХАССП: датчики пишут значения в журналы, агент следит за нормой, а отчёты для проверки формируются по кнопке.","Нужен ли интернет?":"Нет. Всё работает в вашей сети Wi-Fi. Интернет нужен лишь необязательным коннекторам: Telegram, Netlify, Supabase.","Какие датчики поддерживаются?":"Термопара K, PT100/PT1000, термистор, ИК, влажность, pH, весы, сканер, присутствие, реле и контроллеры.","Как работает тревога?":"Выход за норму попадает в журнал отклонений. Уровни: на грани, превышает норму, тревога. Пороги настраиваются на каждый датчик. Посмотрите сценарий «Дверь камеры открыта» в демо.","Чем заказ лучше коробки?":"Коробка запускается быстро, но под заказ мы настраиваем ваши журналы, датчики, техкарты, пороги и обучаем персонал. Подробнее в разделе «Под заказ».","Подойдёт для кафе или ресторана?":"Да: журналы температуры, бракеража и УФ-ламп работают в планшете, а холодильные камеры контролируются датчиками.","Что с нейросетью?":"Агент работает без нейросети по правилам и статистике. Если подключить вашу модель по API, он понимает речь и выполняет команды.","Как заказать пилот?":"Оставьте заявку внизу страницы или напишите в Telegram @ASV_PROD. Пилот длится 30 дней."};
const fab=$("#agFab"),abox=$("#agBox"),ach=$("#agChat"),acp=$("#agChips");
if(fab){acp.innerHTML=Object.keys(A).map(q=>`<button type="button">${q}</button>`).join("");
fab.addEventListener("click",()=>{abox.hidden=!abox.hidden});$("#agClose").addEventListener("click",()=>{abox.hidden=true});
acp.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;const q=b.textContent;ach.insertAdjacentHTML("beforeend",`<div class="m u"></div><div class="m a"></div>`);const m=ach.querySelectorAll(".m");m[m.length-2].textContent=q;m[m.length-1].textContent=A[q];ach.scrollTop=1e9})}
})();
