/* store.js – เก็บข้อมูลที่โหลดจาก Node.js API ไว้ให้ Views ใช้แสดงผล */

let D = {
    me: null, //ชื่อผู้ใช้งานที่ Login อยู่
    userId: null, //id ผู้ใช้งานที่ Login อยู่
    user: null, //ข้อมูลบัญชีปัจจุบัน
    users: {}, //ข้อมูลผู้ใช้ที่ระบบนำมาใช้งาน
    reviews: [], //รายการรีวิวทั้งหมดที่โหลดมา
    chat: [] //ประวัติข้อความแชต
};

let dataReady = false; //const เป็น let เพราะข้อมูลเหล่านี้เปลี่ยนแปลงได้ เช่น เมื่อ Login ระบบต้องเปลี่ยน D.me จาก null เป็นชื่อผู้ใช้
//ใช้ตรวจสอบว่าระบบโหลดข้อมูลเริ่มต้นเสร็จหรือยัง
const save = () => {}; // ข้อมูลจริงบันทึกผ่าน Node.js API เท่านั้น

const $ = s => document.querySelector(s);
//คำสั่ง ?? เรียกว่า Nullish Coalescing ใช้กำหนดค่าเริ่มต้นเมื่อข้อมูลเป็น null หรือ undefinedส่วน .replace() คือคำสั่งค้นหาและแทนที่ข้อความ
const esc = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
}[c]));

const date = t => new Date(t).toLocaleDateString("th-TH");

const ini = n => esc(String(n || "สมาชิก").slice(0, 1).toUpperCase());

const OFFICIAL = {
    reviews: 3,
    likes: 10
};

const userKey = n => String(n == null ? "" : n);

const U = n => D.reviews.filter(
    r => userKey(r.u) === userKey(n)
    //ใช้ค้นหารีวิวทั้งหมดของสมาชิกคนหนึ่ง .filter() คือการกรองข้อมูลให้เหลือเฉพาะรายการที่ตรงกับเงื่อนไข
);

const LK = n => U(n).reduce(
    (a, r) => a + (Number(r.like_count) || 0),
    0
    //     //ใช้รวมจำนวน Like ทั้งหมดที่ผู้ใช้ได้รับ

    // คำสั่ง .reduce() ทำหน้าที่รวมข้อมูลหลายรายการให้กลายเป็นค่าเดียว

    // ตัวอย่าง:

    // ผู้ใช้มีรีวิว 3 รายการ ได้ Like 2, 5 และ 4 ครั้ง

    // ผลรวมจะเท่ากับ 11 ครั้ง
);

const OF = n => (
    U(n).length >= OFFICIAL.reviews &&
    LK(n) >= OFFICIAL.likes
    //     ใช้ตรวจสอบว่าผู้ใช้ผ่านเกณฑ์ Official หรือไม่
    // - && หมายถึง AND ต้องเป็นจริงทั้งสองเงื่อนไข
    // - .length ใช้นับจำนวนรายการ
);

const LV = n => (
    OF(n) ? "Official" :
    U(n).length ? "Reviewer" :
    "Newbie"
    //นี่คือตัวอย่างการใช้ Ternary Operator หรือการเขียนเงื่อนไขแบบย่อ

    // ระบบจะแสดงระดับดังนี้:
    // - ผ่านเกณฑ์ Official = Official
    // - มีรีวิวแล้วแต่ยังไม่ผ่าน = Reviewer
    // - ยังไม่มีรีวิว = Newbie
);
const bdg = n => OF(n) ?
    '<span class="badge">Official</span>' :
    "";

const AV = m => {
    const r = D.reviews.filter(x => String(x.m) === String(m));

    return r.length ?
        (
            r.reduce((a, x) => a + Number(x.s), 0) / r.length
        ).toFixed(1) :
        "–";
};

const PU = (n, p) => U(n).filter(
    r => p === "all" || Date.now() - r.at < 2592e6
);

const PL = (n, p) => PU(n, p).reduce(
    (a, r) => a + (Number(r.like_count) || 0),
    0
);

const ranked = (p = "all") => Object.keys(D.users)
    .filter(n => PU(n, p).length)
    .sort((a, b) =>
        PL(b, p) - PL(a, p) ||
        PU(b, p).length - PU(a, p).length
    );

const CK = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';


/* แปลงข้อมูลหนังจาก Node.js API ให้เป็นรูปแบบที่ Frontend ใช้ */

function normalizeMovie(x, old) {
    return [
        String(x.id),
        x.title,
        Number(x.release_year) || "",
        x.genre || "",
        (old && old[4]) || "",
        x.description || (old && old[5]) || "",
        x.poster_url || (old && old[6]) || moviePoster(x.id)
    ];
}

/* โหลดความคิดเห็นของรีวิวจาก Backend */
async function loadComments(reviewId) {
    // ขอข้อมูลความคิดเห็นจาก API
    const data = await API.comments(reviewId);

    // ค้นหารีวิวที่ต้องการแสดงความคิดเห็น
    const review = D.reviews.find(
        r => String(r.id) === String(reviewId)
    );

    if (!review) return [];

    // แปลงข้อมูลจาก API ให้ตรงกับรูปแบบที่ views.js ใช้
    review.c = (data.comments || []).map(c => ({
        u: c.username || `สมาชิก ${c.user_id}`,
        t: c.content,
        at: Date.parse(c.created_at) || Date.now()
    }));

    // อัปเดตจำนวนความคิดเห็น
    review.comment_count = review.c.length;

    return review.c;
}