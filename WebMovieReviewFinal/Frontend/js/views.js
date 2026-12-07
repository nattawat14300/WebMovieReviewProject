/* views.js – หน้าจอทั้ง 9 หน้า */

/* ===== ส่วนประกอบหน้าจอ ===== */
//ทำหน้าที่สร้าง Navigation Bar หรือแถบเมนูด้านบน
// สร้างเมนูหลัก และเลือกแสดงโปรไฟล์/ออกจากระบบหรือปุ่ม login ตาม D.me
const nav = () => `
<header class="wrap nav">
    <a class="logo" href="#home"><span class="dot"></span>คนรัก review</a>
    <a class="l" href="#home">หน้าแรก</a>
    <a class="l" href="#explore">หนัง</a>
    <a class="l" href="#community">ชุมชน</a>
    <a class="l" href="#clips">คลิปตัวอย่างหนัง</a>
    <span class="sp"></span>
    ${
        D.me
        ? `<a class="l" href="#profile">@${esc(D.me)}</a>
           <button class="btn gh" data-a="out">ออกจากระบบ</button>`
        : `<a class="btn gh" href="#login">เข้าสู่ระบบ</a>`
        //ถ้ามีผู้ใช้ Login ระบบจะแสดงเมนูโปรไฟล์และออกจากระบบ ถ้ายังไม่ Login จะแสดงปุ่มเข้าสู่ระบบ
    }
    <a class="btn" href="#write">เขียนรีวิว</a>
</header>`;
// //รับข้อมูลหนัง 1 เรื่อง แล้วสร้างการ์ดหนังที่มี:
// - โปสเตอร์
// - ชื่อหนัง
// - ปีที่ฉาย
// - คะแนนเฉลี่ย
// สร้างการ์ดหนังที่มีลิงก์ โปสเตอร์ ชื่อ ปีฉาย และคะแนน
const pc = m => `
<a href="#movie-${m[0]}">
    <div class="ph">${posterImage(m)}</div>
    <div class="t">${esc(m[1])}</div>
    <div class="mu s">${m[2]} · <span class="gd">★</span> ${AV(m[0])}</div>
</a>`;
//ฟังก์ชัน rc(r) เป็นส่วนสำคัญของระบบรีวิว
// ขั้นตอนการทำงาน:
// 1. รับข้อมูลรีวิวเข้ามา
// 2. ค้นหาหนังที่รีวิวนั้นเกี่ยวข้อง
// 3. ตรวจสอบว่าเจ้าของเว็บเคยกด Like หรือยัง
// 4. สร้าง HTML แสดงรีวิว
// 5. สร้างปุ่ม Like, Comment และ Share
// 6. ถ้าเป็นรีวิวของเจ้าของบัญชี จะแสดงปุ่มแก้ไขและลบ
// เลือกแสดงรูปโปสเตอร์ หรือใช้ชื่อหนังแทนเมื่อไม่มี URL
const posterImage = m => m[6]
    ? `<img class="movie-poster" src="${esc(m[6])}"
        alt="โปสเตอร์ ${esc(m[1])}" loading="lazy" referrerpolicy="no-referrer">`
    : esc(m[1]);

const rc = r => {
    // หา movie ของรีวิว แล้วสร้างการ์ดพร้อมคะแนน เนื้อหา ปุ่ม like/comment/share และปุ่มเจ้าของ
    // ค้นหนังที่รีวิวกล่าวถึง; หากไม่มีหนังตรงกันจะไม่สร้างการ์ดที่ลิงก์เสีย
    const m = MV(r.m);
    if (!m) return "";

    // แปลงสถานะ like เป็น boolean สำหรับหัวใจและ aria-pressed
    const on = !!r.liked_by_me;

    return `
<article class="card">
    <div class="row">
        <a class="av" href="#profile-${encodeURIComponent(r.u)}">${ini(r.u)}</a>
        <div>
            <a href="#profile-${encodeURIComponent(r.u)}"><b>@${esc(r.u)}</b></a>
            ${bdg(r.u)}
            <div class="mu s">${date(r.at)}</div>
        </div>
    </div>

    <div class="rt">
        <a href="#movie-${m[0]}"><b>${esc(m[1])}</b></a>
        <b><span class="gd">★</span> ${r.s}/10</b>
    </div>

    <b>${esc(r.t)}</b>
    <p class="mu">${esc(r.b)}</p>

    <div class="row">
        <button class="btn gh"
            data-a="like"
            data-id="${r.id}"
            aria-pressed="${on}">
            ${on ? "♥" : "♡"} ถูกใจ ${Number(r.like_count) || 0}
        </button>

        <button class="btn gh"
            data-a="cm"
            data-id="${r.id}"
            aria-expanded="${oc.has(String(r.id))}">
            ความคิดเห็น ${Number(r.comment_count) || (r.c || []).length}
        </button>

        <button class="btn gh" data-a="sh" data-id="${r.id}">
            แชร์
        </button>

        ${r.is_mine ? `
            <button class="btn gh" data-a="edit-review" data-id="${r.id}">
                แก้ไขรีวิว
            </button>
            <button class="btn gh" data-a="delete-review" data-id="${r.id}">
                ลบรีวิว
            </button>
        ` : ""}
    </div>

    ${oc.has(String(r.id)) ? cmts(r) : ""}
</article>`;
};

// คืนสำเนารีวิวเรียงใหม่ไปเก่า โดยไม่เปลี่ยนลำดับใน D.reviews
const byNew = () =>
    [...D.reviews].sort((a, b) => b.at - a.at);

const cl = c => {
    // ตรวจ YouTube ID แล้วสร้าง thumbnail กับลิงก์คลิปที่เชื่อมกับหนัง
    // ใช้ movie ID ของคลิปค้นชื่อเรื่องที่จะนำมาแสดง
    const m = MV(c[0]);
    if (!m) return "";

    // รับเฉพาะ YouTube ID 11 ตัวที่มีอักขระอนุญาต
    const id = /^[A-Za-z0-9_-]{11}$/.test(c[2]) ? c[2] : "";
    // สร้างลิงก์ YouTube เมื่อ ID ผ่านการตรวจ; ถ้าไม่ผ่านกลับหน้า clips
    const url = id ? `https://www.youtube.com/watch?v=${encodeURIComponent(id)}` : "#clips";
    // สร้างภาพ thumbnail เมื่อมี video ID ที่ถูกต้อง
    const thumbnail = id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : "";

    return `
<a href="${url}" target="_blank" rel="noopener noreferrer">
    <div class="ph" style="aspect-ratio:16/9">
        ${thumbnail ? `<img class="video-thumb" src="${thumbnail}"
            alt="ภาพตัวอย่างวิดีโอ ${esc(m[1])}" loading="lazy" referrerpolicy="no-referrer">` : ""}
        <span class="pl" aria-hidden="true">▶</span>
    </div>
    <div class="t">${esc(c[1])} · ${esc(m[1])}</div>
</a>`;
};

// ห่อหัวข้อและเนื้อหาไว้ใน markup section มาตรฐาน
const section = (t, body) =>
    `<h2 class="h2">${t}</h2>${body}`;


/* ===== ตัวแปรหน้าจอ ===== */

let gen = "ทั้งหมด";
let q = "";
let so = "pop";
let ct = "new";
let sc = 0;
let per = "month";

const oc = new Set();


/* ===== Comments ===== */

// แสดงความคิดเห็นใต้รีวิว และฟอร์มส่งหรือปุ่ม login ตามสถานะผู้ใช้
const cmts = r => `
<div style="margin-top:14px;border-top:1px solid var(--bd);padding-top:14px;display:grid;gap:10px">

    ${(r.c || []).map(c => `
        <div class="s">
            <b>@${esc(c.u)}</b>
            ${bdg(c.u)}
            <span class="mu">${date(c.at)}</span>
            <div>${esc(c.t)}</div>
        </div>
    `).join("") || '<div class="mu s">ยังไม่มีความคิดเห็น</div>'}

    ${
        D.me
        ? `<form id="fc" class="row" style="flex-wrap:nowrap">
            <input type="hidden" name="rid" value="${r.id}">
            <input name="ct"
                class="in"
                maxlength="1000"
                placeholder="เขียนความคิดเห็น"
                aria-label="ความคิดเห็น"
                required
                style="margin:0">
            <button class="btn">ส่ง</button>
        </form>`
        : `<a href="#login" style="color:var(--ac);font-weight:600">
            เข้าสู่ระบบเพื่อแสดงความคิดเห็น
           </a>`
    }
</div>`;


/* ===== Live Chat ===== */

// แสดง 40 ข้อความแชตล่าสุดพร้อมชื่อ เวลา และข้อความที่ escape แล้ว
const chatHtml = () =>
    D.chat.slice(-40).map(c => `
        <div class="s" style="margin-bottom:8px">
            <b>@${esc(c.u)}</b>
            ${bdg(c.u)}
            <span class="mu">
                ${new Date(c.at).toLocaleTimeString("th-TH", {
                    hour: "2-digit",
                    minute: "2-digit"
                })}
            </span>
            <div>${esc(c.t)}</div>
        </div>
    `).join("") ||
    '<div class="mu s">ยังไม่มีข้อความ เริ่มคุยเป็นคนแรกได้เลย</div>';


/* ===== หน้าทั้งหมด ===== */

const V = {

    home() {
        // คำนวณหนังเด่น ยอดนิยม และมาแรง ก่อนประกอบส่วนต่าง ๆ ของหน้าแรก
        // เลือกหนังตัวแรกเป็นรายการเด่นในส่วน hero
        const f = M[0];

        // เรียงสำเนารายการหนังตามจำนวนรีวิว โดยไม่เปลี่ยนลำดับ array M ต้นฉบับ
        const pop = [...M].sort((a, b) =>
            D.reviews.filter(r => String(r.m) === String(b[0])).length -
            D.reviews.filter(r => String(r.m) === String(a[0])).length
        );

        // เรียงสำเนารายการหนังจากผลรวม like ของรีวิวแต่ละเรื่อง
        const hot = [...M].sort((a, b) =>
            D.reviews
                .filter(r => String(r.m) === String(b[0]))
                .reduce((x, r) => x + (Number(r.like_count) || 0), 0) -
            D.reviews
                .filter(r => String(r.m) === String(a[0]))
                .reduce((x, r) => x + (Number(r.like_count) || 0), 0)
        );

        return `
<section class="wrap" style="padding-top:48px">

    <div class="row" style="gap:40px;align-items:center">
        <div style="flex:1 1 420px">
            <span class="badge" style="margin-bottom:16px">ชุมชนคนรักหนัง</span>
            <h1 style="font-size:52px;line-height:1.2">
                คนรักหนังทุกคน<br>รีวิวได้ที่นี่
            </h1>
            <p class="mu" style="font-size:18px">
                ไม่ว่าคุณจะเป็นใครก็รีวิวได้ ถ้ารีวิวได้ดีและถูกใจคนอ่าน
                จะได้ไอคอน Official ว่าคุณคือนักรีวิวตัวจริง
            </p>
            <div class="row">
                <a class="btn" href="#write">เขียนรีวิวแรกของคุณ</a>
                <a class="btn gh" href="#explore">ดูหนังทั้งหมด</a>
            </div>
        </div>

        ${
            f ? `
            <a href="#movie-${f[0]}" class="card row"
                style="flex:1 1 380px;align-items:flex-start">
                <div class="ph" style="width:150px">${posterImage(f)}</div>
                <div>
                    <div class="mu s">หนังเด่นวันนี้</div>
                    <h2 style="margin:4px 0;font-size:26px">${esc(f[1])}</h2>
                    <div class="mu s">${f[2]} · ${esc(f[3])}</div>
                    <div style="font-size:22px;font-weight:700;margin-top:12px">
                        <span class="gd">★</span> ${AV(f[0])}
                        <span class="mu s">/10</span>
                    </div>
                </div>
            </a>` : ""
        }
    </div>

    ${section("หนังยอดนิยม",
        `<div class="pg">${pop.slice(0, 6).map(pc).join("")}</div>`
    )}

    ${section("กำลังเป็นกระแส",
        `<div class="pg">${hot.slice(0, 6).map(pc).join("")}</div>`
    )}

    ${section("รีวิวล่าสุด",
        `<div class="g">${byNew().slice(0, 3).map(rc).join("")}</div>`
    )}

    ${section("คลิปเบื้องหลัง",
        `<div class="g">${CL.slice(0, 3).map(cl).join("")}</div>`
    )}

</section>

<footer class="wrap mu s" style="padding:56px 24px 40px">
    SOCIAL MEDIA · แพลตฟอร์มรีวิวหนังสำหรับคนรักหนัง
</footer>`;
    },


    clips() {
        // แสดงรายการคลิปทั้งหมดจาก CL โดยใช้ตัวสร้างการ์ดคลิป
        return `
<section class="wrap" style="padding-top:36px">
    <h1>คลิปเบื้องหลัง</h1>
    <div class="g">${CL.map(cl).join("")}</div>
</section>`;
    },


    explore() {
        // แสดงตัวค้นหา ตัวเลือกเรียง แนวหนัง และรายการที่ได้จาก state ปัจจุบัน
        return `
<section class="wrap" style="padding-top:36px">
    <h1>ค้นหาหนัง</h1>

    <div class="row">
        <label for="q" class="mu s" hidden>ค้นหา</label>
        <input id="q" class="in" type="search"
            placeholder="ชื่อหนังหรือผู้กำกับ"
            value="${esc(q)}"
            style="flex:1 1 320px;margin:0">

        <label for="so" class="mu s">เรียงตาม</label>
        <select id="so" class="in" style="width:auto;margin:0">
            <option value="pop"${so === "pop" ? " selected" : ""}>ยอดนิยม</option>
            <option value="rate"${so === "rate" ? " selected" : ""}>คะแนนสูงสุด</option>
            <option value="new"${so === "new" ? " selected" : ""}>ใหม่ล่าสุด</option>
        </select>
    </div>

    <div class="row" style="margin-top:16px">
        ${GEN.map(g => `
            <button class="chip${g === gen ? " on" : ""}"
                data-a="g" data-v="${esc(g)}">${esc(g)}</button>
        `).join("")}
    </div>

    <div class="mu s" id="cnt" style="margin:24px 0 16px">${cnt()}</div>
    <div id="list" class="pg">${lst()}</div>
</section>`;
    },


    movie(id) {
        // ค้นหนังตาม ID; ถ้าไม่พบแสดง 404 มิฉะนั้นเตรียมรีวิวและคลิปของหนังนั้น
        // ค้นหนังตาม route ID เพื่อใช้ข้อมูลในหน้า; ถ้าไม่มีให้ส่งหน้า 404
        const m = MV(id);
        if (!m) return nf();

        // เลือกรีวิวของหนังนี้จากรายการที่เรียงใหม่ไปเก่าแล้ว
        const rs = byNew().filter(r => String(r.m) === String(id));
        // เลือกคลิปที่อ้างถึง movie ID เดียวกัน
        const cs = CL.filter(c => String(c[0]) === String(id));

        return `
<section class="wrap" style="padding-top:36px">

    <div class="row" style="justify-content:space-between;align-items:flex-end">
        <div>
            <h1 style="font-size:44px;margin:0 0 6px">${esc(m[1])}</h1>
            <div class="mu">${m[2]} · ${esc(m[3])}</div>
            <div class="mu s">ผู้กำกับ: ${esc(m[4])}</div>
        </div>

        <div class="row" style="gap:28px">
            <div>
                <div class="mu s">คะแนนรวม</div>
                <div style="font-size:24px;font-weight:700">
                    <span class="gd">★</span> ${AV(id)}
                    <span class="mu s">/10</span>
                </div>
                <div class="mu s">${rs.length} รีวิว</div>
            </div>
            <a class="btn" href="#write-${id}">เขียนรีวิว</a>
        </div>
    </div>

    <div class="row" style="align-items:stretch;gap:16px;margin-top:24px">
        <div class="ph movie-poster-large" style="flex:0 0 220px">${posterImage(m)}</div>
        ${movieTrailer(id) ? `
            <div class="movie-video" style="flex:1 1 400px;min-height:330px">
                <iframe
                    src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(movieTrailer(id))}?rel=0"
                    title="${esc(MOVIE_MEDIA[String(id)].trailerTitle)}"
                    loading="lazy"
                    referrerpolicy="strict-origin-when-cross-origin"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowfullscreen></iframe>
            </div>` : `<div class="ph" style="flex:1 1 400px;min-height:330px">ยังไม่มีตัวอย่างวิดีโอ</div>`}
    </div>

    <div class="row" style="margin-top:20px">
        <span class="chip" style="min-height:0;padding:4px 14px;font-size:13px;cursor:default">
            ${esc(m[3])}
        </span>
    </div>

    ${section("เรื่องย่อ",
        `<p class="mu" style="max-width:760px;margin:0">${esc(m[5])}</p>`
    )}

    <div class="row" style="align-items:flex-start;gap:32px">
        <div style="flex:2 1 520px">
            ${section("รีวิวจากสมาชิก",
                rs.length
                    ? `<div style="display:grid;gap:16px">${rs.map(rc).join("")}</div>`
                    : '<p class="mu">ยังไม่มีรีวิว</p>'
            )}
        </div>

        <aside style="flex:1 1 300px">
            ${section("คลิปเบื้องหลัง",
                `<div style="display:grid;gap:16px">${cs.map(cl).join("")}</div>`
            )}
        </aside>
    </div>

</section>`;
    },


    write(id) {
        // ส่งผู้ใช้ที่ยังไม่ login ไปหน้า login; มิฉะนั้นสร้างฟอร์มรีวิวพร้อมหนังที่เลือก
        if (!D.me) return V.login("กรุณาเข้าสู่ระบบก่อนเขียนรีวิว");

        return `
<section class="wrap" style="max-width:760px;padding-top:36px">
    <h1>เขียนรีวิว</h1>
    <p class="mu">
        รีวิวที่ถูกใจคนอ่านมีโอกาสได้รับไอคอน
        <span class="badge">${CK}Official</span>
    </p>

    <form id="fw" class="card f" style="padding:28px;max-width:none">

        <div>
            <label for="mv" class="mu s">1. เลือกหนัง</label>
            <select id="mv" name="mv" class="in">
                ${M.map(m => `
                    <option value="${m[0]}"${String(m[0]) === String(id) ? " selected" : ""}>
                        ${esc(m[1])} (${m[2]})
                    </option>
                `).join("")}
            </select>
        </div>

        <div>
            <div class="mu s" id="rt">2. ให้คะแนน (1–10)</div>
            <div class="row" style="gap:8px;margin-top:8px"
                role="group" aria-labelledby="rt">
                ${Array.from({ length: 10 }, (_, i) => `
                    <button type="button"
                        class="chip${sc === i + 1 ? " on" : ""}"
                        data-a="sc" data-v="${i + 1}"
                        aria-label="ให้ ${i + 1} คะแนน"
                        style="width:44px;padding:0">
                        ${i + 1}
                    </button>
                `).join("")}
            </div>
        </div>

        <div>
            <label for="tt" class="mu s">3. หัวข้อรีวิว</label>
            <input id="tt" name="tt" class="in" maxlength="80" required>
        </div>

        <div>
            <label for="bd" class="mu s">4. เนื้อหารีวิว</label>
            <textarea id="bd" name="bd" class="in"
                rows="7" maxlength="2000" required></textarea>
            <div class="mu s" id="cc" style="text-align:right;margin-top:6px">0/2000</div>
        </div>

        <p class="err" id="err" role="alert"></p>

        <div class="row" style="justify-content:flex-end">
            <a class="btn gh" href="#community">ยกเลิก</a>
            <button class="btn">Submit Review</button>
        </div>
    </form>
</section>`;
    },


    community() {
        // เลือกเรียงรีวิวล่าสุด/มาแรง คัด Official reviewers และแสดง Live Chat
        // เลือกชุดรีวิวตามตัวกรอง: ล่าสุดใช้เวลา; มาแรงเรียงตาม like
        const r = ct === "new"
            ? byNew()
            : [...D.reviews].sort(
                (a, b) => (Number(b.like_count) || 0) -
                         (Number(a.like_count) || 0)
            );

        // กรอง user index ให้เหลือผู้ใช้ที่ผ่านเงื่อนไข Official
        const top = Object.keys(D.users).filter(OF);

        return `
<section class="wrap" style="padding-top:36px">
    <h1>ชุมชนคนรักหนัง</h1>

    <div class="row" style="margin-bottom:20px">
        <button class="chip${ct === "new" ? " on" : ""}"
            data-a="ct" data-v="new">ล่าสุด</button>
        <button class="chip${ct === "hot" ? " on" : ""}"
            data-a="ct" data-v="hot">มาแรง</button>
    </div>

    <div class="row" style="align-items:flex-start;gap:32px">
        <div style="flex:2 1 520px;display:grid;gap:16px">
            ${r.map(rc).join("") || '<p class="mu">ยังไม่มีรีวิว</p>'}
        </div>

        <aside style="flex:1 1 280px;display:grid;gap:16px">

            <div class="card">
                <b style="font-size:18px">แบ่งปันความคิดเห็นของคุณ</b>
                <p class="mu s">รีวิวหนังที่เพิ่งดู แล้วให้ชุมชนมาร่วมคุย</p>
                <a class="btn" href="#write">เขียนรีวิว</a>
            </div>

            <div class="card">
                <b style="font-size:18px">Live Chat</b>
                <div id="chat" style="height:240px;overflow-y:auto;margin:12px 0"
                    aria-live="polite">
                    ${chatHtml()}
                </div>

                ${
                    D.me
                    ? `<form id="fm" class="row" style="flex-wrap:nowrap">
                        <input name="ct" class="in" maxlength="200"
                            placeholder="พิมพ์ข้อความ"
                            aria-label="ข้อความแชต"
                            required style="margin:0">
                        <button class="btn">ส่ง</button>
                    </form>`
                    : `<a href="#login" style="color:var(--ac);font-weight:600">
                        เข้าสู่ระบบเพื่อร่วมแชต
                       </a>`
                }
            </div>

            <div class="card">
                <b style="font-size:18px">นักรีวิว Official</b>
                ${top.map(n => `
                    <div class="row" style="margin-top:14px">
                        <a class="av" href="#profile-${encodeURIComponent(n)}">${ini(n)}</a>
                        <a href="#profile-${encodeURIComponent(n)}"><b>@${esc(n)}</b></a>
                    </div>
                `).join("") || '<p class="mu s">ยังไม่มี</p>'}

                <p>
                    <a href="#ranking" style="color:var(--ac);font-weight:600">
                        ดูอันดับผู้รีวิว
                    </a>
                </p>
            </div>

        </aside>
    </div>
</section>`;
    },


    profile(n) {
        // เลือกบัญชีเป้าหมาย คำนวณอันดับ/ความคืบหน้า Official และแสดงสถิติกับรีวิว
        // ใช้โปรไฟล์ที่ระบุ; หากไม่ได้ระบุให้ใช้บัญชีปัจจุบัน
        n = n || D.me;

        if (!n) return V.login("กรุณาเข้าสู่ระบบเพื่อดูโปรไฟล์");

        // ค้นข้อมูลผู้ใช้ใน state; ถ้าไม่พบจะแสดงหน้าไม่พบ
        const u = D.users[n];
        if (!u) return nf();

        const st = (l, v) => `
            <div>
                <div class="mu s">${l}</div>
                <div style="font-size:26px;font-weight:700">${v}</div>
            </div>`;

        // หาอันดับของ user ในรายการ sorted; บวกหนึ่งเพราะ index เริ่มที่ศูนย์
        const rk = ranked().indexOf(n) + 1;

        // คำนวณ progress 0–100 แบ่งน้ำหนักครึ่งหนึ่งให้จำนวนรีวิวและยอด like
        const pr = Math.round(
            50 * Math.min(U(n).length / OFFICIAL.reviews, 1) +
            50 * Math.min(LK(n) / OFFICIAL.likes, 1)
        );

        return `
<section class="wrap" style="padding-top:36px">

    <div class="card row" style="gap:28px;padding:28px">
        <div class="av" style="width:112px;height:112px;font-size:44px">
            ${ini(n)}
        </div>

        <div style="flex:1 1 300px">
            <div class="row">
                <h1 style="margin:0;font-size:32px">@${esc(n)}</h1>
                ${bdg(n)}
            </div>

            <p>${esc(u.bio || "ยังไม่มี Bio")}</p>

            ${
                String(n) === String(D.me)
                ? `<form id="fb" class="row">
                    <input name="bio" class="in" maxlength="200"
                        placeholder="แก้ไข Bio" aria-label="Bio"
                        style="flex:1;margin:0">
                    <button class="btn gh">บันทึก</button>
                   </form>`
                : ""
            }
        </div>
    </div>

    <div class="row" style="margin-top:20px;align-items:stretch">
        <div class="card row" style="flex:2 1 420px;justify-content:space-around;gap:24px">
            ${st("จำนวนรีวิว", U(n).length)}
            ${st("ถูกใจที่ได้รับ", LK(n))}
            ${st("อันดับ", rk ? "#" + rk : "–")}
        </div>

        <div class="card" style="flex:1 1 300px">
            <div class="row" style="justify-content:space-between">
                <b>ระดับผู้รีวิว: ${LV(n)}</b>
                <span class="mu s">
                    รีวิว ${U(n).length}/${OFFICIAL.reviews}
                    · ไลก์ ${LK(n)}/${OFFICIAL.likes}
                </span>
            </div>

            <div class="bar" role="img"
                aria-label="ความคืบหน้าสู่ Official"
                style="margin-top:12px">
                <div style="width:${pr}%"></div>
            </div>

            <div class="mu s" style="margin-top:10px">
                สะสมรีวิวและไลก์เพื่อรับไอคอน Official
            </div>
        </div>
    </div>

    ${section("รีวิวของ @" + esc(n),
        `<div class="g">${
            U(n).sort((a, b) => b.at - a.at).map(rc).join("") ||
            '<p class="mu">ยังไม่มีรีวิว</p>'
        }</div>`
    )}

</section>`;
    },


    ranking() {
        // จัดอันดับตามช่วงเวลาที่เลือก สร้าง podium และตารางรายชื่อผู้รีวิว
        // ดึงรายชื่อผู้รีวิวที่เรียงตามช่วงเวลาปัจจุบัน
        const r = ranked(per);

        // สร้างการ์ดผู้รีวิวหนึ่งอันดับ โดย i กำหนดเลขอันดับและการเน้นผู้ชนะ
        const pod = (n, i) => `
        <div class="card"
            style="flex:1 1 240px;text-align:center${i === 0 ? ";border:2px solid var(--gd)" : ""}">
            <div style="font-size:34px;font-weight:800"
                class="${i === 0 ? "gd" : ""}">#${i + 1}</div>
            <div class="av" style="width:72px;height:72px;font-size:28px;margin:12px auto">
                ${ini(n)}
            </div>
            <a href="#profile-${encodeURIComponent(n)}"><b>@${esc(n)}</b></a>
            ${bdg(n)}
            <div class="mu s" style="margin-top:10px">
                รีวิว ${PU(n, per).length} · Reputation ${PL(n, per)}
            </div>
        </div>`;

        return `
<section class="wrap" style="padding-top:36px">
    <h1>อันดับผู้รีวิว</h1>
    <p class="mu">นักรีวิวที่โดดเด่นของชุมชน จัดอันดับจากไลก์ที่ได้รับ</p>

    <div class="row" style="margin:20px 0">
        <button class="chip${per === "month" ? " on" : ""}"
            data-a="per" data-v="month">เดือนนี้</button>
        <button class="chip${per === "all" ? " on" : ""}"
            data-a="per" data-v="all">ตลอดกาล</button>
    </div>

    ${
        r.length
        ? `
        <div class="row" style="align-items:flex-end">
            ${[1, 0, 2].filter(k => r[k]).map(k => pod(r[k], k)).join("")}
        </div>

        <div class="card" style="margin-top:24px;padding:8px;overflow-x:auto">
            <table>
                <thead>
                    <tr>
                        <th scope="col">อันดับ</th>
                        <th scope="col">ผู้รีวิว</th>
                        <th scope="col">จำนวนรีวิว</th>
                        <th scope="col">Reputation</th>
                    </tr>
                </thead>
                <tbody>
                    ${r.slice(3, 10).map((n, i) => `
                        <tr>
                            <td><b>#${i + 4}</b></td>
                            <td>
                                <a href="#profile-${encodeURIComponent(n)}">@${esc(n)}</a>
                                ${bdg(n)}
                            </td>
                            <td>${PU(n, per).length}</td>
                            <td>${PL(n, per)}</td>
                        </tr>
                    `).join("")}
                </tbody>
            </table>
        </div>`
        : '<p class="mu">ยังไม่มีข้อมูลในช่วงนี้</p>'
    }
</section>`;
    },


    login(msg) {
        // สร้างฟอร์มรับ username/email กับ password และข้อความประกอบ
        return `
<section class="wrap" style="max-width:480px;padding-top:56px">
    <h1 style="font-size:36px">เข้าสู่ระบบ</h1>
    <p class="mu">${esc(msg || "กลับมารีวิวหนังกับชุมชนของเรา")}</p>

    <form id="fl" class="card f" style="padding:28px">
        <div>
            <label for="identifier" class="mu s">ชื่อผู้ใช้หรืออีเมล</label>
            <input id="identifier" name="identifier" type="text" class="in"
                autocomplete="username" maxlength="254" required>
        </div>

        <div>
            <label for="pw" class="mu s">รหัสผ่าน</label>
            <input id="pw" name="pw" type="password" class="in"
                autocomplete="current-password" required>
        </div>

        <p class="err" id="err" role="alert"></p>
        <button class="btn">เข้าสู่ระบบ</button>
    </form>

    <p class="mu" style="text-align:center">
        ยังไม่มีบัญชี?
        <a href="#register" style="color:var(--ac);font-weight:600">สมัครสมาชิก</a>
    </p>
</section>`;
    },


    register() {
        // สร้างฟอร์มสมัคร พร้อมข้อกำหนดชื่อผู้ใช้ อีเมล และรหัสผ่าน
        return `
<section class="wrap" style="max-width:480px;padding-top:56px">
    <h1 style="font-size:36px">สมัครสมาชิก</h1>
    <p class="mu">ใครก็รีวิวหนังได้ เริ่มต้นง่าย ๆ ในไม่กี่ขั้นตอน</p>

    <form id="fr" class="card f" style="padding:28px">
        <div>
            <label for="un" class="mu s">ชื่อผู้ใช้ (ตัวอักษรอังกฤษหรือตัวเลข 3–20 ตัว)</label>
            <input id="un" name="un" class="in" minlength="3" maxlength="20"
                pattern="[A-Za-z0-9_]{3,20}" autocomplete="username" required>
        </div>

        <div>
            <label for="em" class="mu s">อีเมล</label>
            <input id="em" name="em" type="email" class="in" maxlength="254"
                autocomplete="email" required>
        </div>

        <div>
            <label for="pw" class="mu s">รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)</label>
            <input id="pw" name="pw" type="password" class="in" minlength="6"
                autocomplete="new-password" required>
        </div>

        <div>
            <label for="cp" class="mu s">ยืนยันรหัสผ่าน</label>
            <input id="cp" name="cp" type="password" class="in" minlength="6"
                autocomplete="new-password" required>
        </div>

        <p class="err" id="err" role="alert"></p>
        <button class="btn">สมัครสมาชิก</button>
    </form>

    <p class="mu" style="text-align:center">
        มีบัญชีอยู่แล้ว?
        <a href="#login" style="color:var(--ac);font-weight:600">เข้าสู่ระบบ</a>
    </p>
</section>`;
    }

};


/* ===== หน้าที่ไม่พบ ===== */

const nf = () => `
<section class="wrap" style="padding-top:48px">
    <h1>ไม่พบหน้านี้</h1>
    <a class="btn" href="#home">กลับหน้าแรก</a>
</section>`;


/* ===== ค้นหาและเรียงลำดับหนัง ===== */

function flt() {
    // กรองหนังตามแนวและคำค้น แล้วเรียงตามยอดนิยม คะแนน หรือปีฉาย
    // กรองหนังตามแนวที่เลือกและข้อความค้นหาในชื่อ/ผู้กำกับ
    let r = M.filter(m =>
        (gen === "ทั้งหมด" || m[3] === gen) &&
        (m[1] + " " + m[4]).toLowerCase()
            .includes(q.trim().toLowerCase())
    );

    // นับรีวิวของหนังหนึ่งเรื่องเพื่อใช้จัดอันดับแบบยอดนิยม
    const n = m =>
        D.reviews.filter(x => String(x.m) === String(m[0])).length;

    // เรียงผลตาม so: rate ใช้คะแนน, new ใช้ปี, ค่าอื่นใช้จำนวนรีวิว
    r.sort((a, b) =>
        so === "rate"
            ? (parseFloat(AV(b[0])) || 0) - (parseFloat(AV(a[0])) || 0)
            : so === "new"
                ? b[2] - a[2]
                : n(b) - n(a)
    );

    return r;
}

// นับรายการหลังกรองเพื่อแสดงจำนวนหนัง
const cnt = () => "พบหนัง " + flt().length + " เรื่อง";

// สร้างการ์ดจากผลกรอง หรือข้อความเมื่อไม่พบหนัง
const lst = () =>
    flt().map(pc).join("") ||
    '<p class="mu">ไม่พบหนังที่ค้นหา</p>';
