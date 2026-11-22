/* store.js – ฐานข้อมูลจำลอง (localStorage), เข้ารหัสรหัสผ่าน, คำนวณคะแนน/Reputation/Official */
/* ===== 2) ฐานข้อมูลจำลองใน localStorage (ถ้าใช้ไม่ได้จะเก็บในหน่วยความจำแทน) ===== */
const KEY="sm_db";
const likes=n=>Array.from({length:n},(_,i)=>"z"+i);
const sr=(u,m,s,t,n,d)=>({id:"r"+Math.random().toString(36).slice(2,8),u,m,s,t,b:"รีวิวตัวอย่างสำหรับทดสอบระบบ",at:Date.now()-d*864e5,l:likes(n)});
let D=null;
try{D=JSON.parse(localStorage.getItem(KEY))}catch(e){}
if(!D){const bio="บัญชีตัวอย่างสำหรับทดสอบระบบ";
D={me:null,users:{demoa:{bio},demob:{bio},democ:{bio}},reviews:[
sr("demoa","m1",9,"ตื่นเต้นตั้งแต่ต้นจนจบ",8,1),sr("demoa","m2",8,"ซับซ้อนแต่สนุก",3,2),sr("demoa","m5",9,"โจ๊กเกอร์คือที่สุด",4,3),
sr("demob","m3",10,"ดูแล้วคิดตามนานมาก",6,2),sr("democ","m6",7,"ภาพสวย เพลงดี",1,4)]}}
D.chat=D.chat||[];
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(D))}catch(e){}};
const sha=async s=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))].map(b=>b.toString(16).padStart(2,"0")).join("");


/* ===== 3) ตัวช่วย: คะแนน / Reputation / Official ===== */
const OFFICIAL={reviews:3,likes:10}; // เกณฑ์ได้ไอคอน Official (ปรับได้)
const $=s=>document.querySelector(s);
const esc=t=>String(t).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const U=n=>D.reviews.filter(r=>r.u===n);
const LK=n=>U(n).reduce((a,r)=>a+r.l.length,0);          // Reputation = จำนวนไลก์ที่ได้รับ
const OF=n=>U(n).length>=OFFICIAL.reviews&&LK(n)>=OFFICIAL.likes;
const LV=n=>OF(n)?"Official":U(n).length?"Reviewer":"Newbie";
const AV=m=>{const r=D.reviews.filter(x=>x.m===m);return r.length?(r.reduce((a,x)=>a+x.s,0)/r.length).toFixed(1):"–"};
const CK='<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
const bdg=n=>OF(n)?`<span class="badge">${CK}Official</span>`:"";
const date=t=>new Date(t).toLocaleDateString("th-TH");
const ini=n=>esc(n[0].toUpperCase());


const PU=(n,p)=>D.reviews.filter(r=>r.u===n&&(p==="all"||Date.now()-r.at<2592e6)),PL=(n,p)=>PU(n,p).reduce((a,r)=>a+r.l.length,0);
const ranked=(p="all")=>Object.keys(D.users).filter(n=>PU(n,p).length).sort((a,b)=>PL(b,p)-PL(a,p)||PU(b,p).length-PU(a,p).length);
