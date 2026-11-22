/* app.js – Router (#home, #explore ...) และตัวรับคลิก/ฟอร์ม */
/* ===== 6) Router (#home, #explore, #movie-m1, #write, #profile-ชื่อ ...) ===== */
function draw(){const h=location.hash.slice(1)||"home",i=h.indexOf("-"),p=i<0?h:h.slice(0,i),a=i<0?"":h.slice(i+1);
$("#app").innerHTML=(p==="login"||p==="register"?'<header class="wrap nav"><a class="logo" href="#home"><span class="dot"></span>SOCIAL MEDIA</a></header>':nav())+(V[p]?V[p](a||undefined):nf());const ch=$("#chat");if(ch)ch.scrollTop=ch.scrollHeight}
function route(){sc=0;draw();window.scrollTo(0,0)}
addEventListener("hashchange",route);route();


/* ===== 7) Events: ปุ่มต่าง ๆ และฟอร์ม ===== */
document.addEventListener("click",e=>{const t=e.target.closest("[data-a]");if(!t)return;const a=t.dataset.a,v=t.dataset.v;
if(a==="out"){D.me=null;save();location.hash==="#home"?draw():location.hash="home"}
else if(a==="like"){if(!D.me){location.hash="login";return}const r=D.reviews.find(x=>x.id===t.dataset.id),i=r.l.indexOf(D.me);i<0?r.l.push(D.me):r.l.splice(i,1);save();draw()}
else if(a==="g"){gen=v;draw()}
else if(a==="ct"){ct=v;draw()}
else if(a==="per"){per=v;draw()}
else if(a==="cm"){const i=t.dataset.id;oc.has(i)?oc.delete(i):oc.add(i);draw()}
else if(a==="sh"){const r=D.reviews.find(x=>x.id===t.dataset.id);try{navigator.clipboard.writeText(location.href.split("#")[0]+"#movie-"+r.m)}catch(e){}t.textContent="คัดลอกลิงก์แล้ว";setTimeout(()=>{t.textContent="แชร์"},1500)}
else if(a==="sc"){sc=+v;document.querySelectorAll('[data-a="sc"]').forEach(b=>b.classList.toggle("on",b===t))}});
document.addEventListener("input",e=>{const i=e.target.id;if(i==="q"||i==="so"){if(i==="q")q=e.target.value;else so=e.target.value;$("#list").innerHTML=lst();$("#cnt").textContent=cnt()}if(i==="bd")$("#cc").textContent=e.target.value.length+"/2000"});
document.addEventListener("submit",async e=>{e.preventDefault();const f=e.target,v=Object.fromEntries(new FormData(f)),bad=m=>{const x=$("#err");if(x)x.textContent=m};
if(f.id==="fl"){const h=await sha(v.pw),n=Object.keys(D.users).find(k=>D.users[k].email===v.em.trim().toLowerCase()&&D.users[k].h===h);
if(!n)return bad("อีเมลหรือรหัสผ่านไม่ถูกต้อง");D.me=n;save();location.hash="home"}
else if(f.id==="fr"){const un=v.un.trim(),em=v.em.trim().toLowerCase();
if(!/^[A-Za-z0-9]{3,20}$/.test(un))return bad("ชื่อผู้ใช้ต้องเป็นตัวอักษรอังกฤษหรือตัวเลข 3–20 ตัว");
if(Object.keys(D.users).some(k=>k.toLowerCase()===un.toLowerCase()))return bad("ชื่อผู้ใช้นี้ถูกใช้แล้ว");
if(Object.values(D.users).some(x=>x.email===em))return bad("อีเมลนี้สมัครแล้ว");
if(v.pw.length<6)return bad("รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร");
if(v.pw!==v.cp)return bad("รหัสผ่านไม่ตรงกัน");
D.users[un]={email:em,h:await sha(v.pw),bio:""};D.me=un;save();location.hash="home"}
else if(f.id==="fw"){if(!sc)return bad("กรุณาให้คะแนน 1–10");
D.reviews.push({id:"r"+Date.now().toString(36),u:D.me,m:v.mv,s:sc,t:v.tt.trim(),b:v.bd.trim(),at:Date.now(),l:[]});save();location.hash="movie-"+v.mv}
else if(f.id==="fc"){if(!D.me){location.hash="login";return}const r=D.reviews.find(x=>x.id===v.rid);(r.c=r.c||[]).push({u:D.me,t:v.ct.trim(),at:Date.now()});save();draw()}
else if(f.id==="fm"){if(!D.me){location.hash="login";return}D.chat.push({u:D.me,t:v.ct.trim(),at:Date.now()});D.chat=D.chat.slice(-200);save();draw()}
else if(f.id==="fb"){D.users[D.me].bio=v.bio.trim().slice(0,200);save();draw()}});

/* Live chat: อัปเดตข้อความเมื่อเปิดหลายแท็บในเบราว์เซอร์เดียวกัน (หลายเครื่องต้องใช้ PHP + MySQL) */
addEventListener("storage",e=>{if(e.key===KEY&&e.newValue&&$("#chat")){D=JSON.parse(e.newValue);D.chat=D.chat||[];const c=$("#chat");c.innerHTML=chatHtml();c.scrollTop=c.scrollHeight}});
