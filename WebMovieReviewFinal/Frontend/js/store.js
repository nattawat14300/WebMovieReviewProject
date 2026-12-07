/* store.js – เก็บข้อมูลที่โหลดจาก Node.js API ไว้ให้ Views ใช้แสดงผล */

// State ชั่วคราวของหน้าเว็บ; ข้อมูลถาวรต้องบันทึกผ่าน Node.js API.
let D = {
    me: null,
    userId: null,
    user: null,
    users: {},
    reviews: [],
    chat: []
};

// ระบุว่าโหลด session, หนัง และรีวิวชุดแรกเสร็จแล้วหรือยัง.
let dataReady = false;

// คงชื่อ save ไว้ให้ส่วน UI เดิมเรียกได้; ไม่บันทึกลง browser เพราะ server เป็นแหล่งข้อมูลจริง.
const save = () => {}; // ข้อมูลจริงบันทึกผ่าน Node.js API เท่านั้น

// ค้น element แรกที่ตรงกับ CSS selector.
const $ = s => document.querySelector(s);

// แปลงอักขระพิเศษเป็น HTML entities ก่อนนำข้อความผู้ใช้ไปใส่ใน HTML.
const esc = t => String(t ? ? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
}[c]));

// แสดงวันที่ตาม locale ภาษาไทย.
const date = t => new Date(t).toLocaleDateString("th-TH");

// สร้างตัวอักษรย่อสำหรับ avatar จากชื่อผู้ใช้.
const ini = n => esc(String(n || "สมาชิก").slice(0, 1).toUpperCase());

// จำนวนรีวิวและ likes ที่ต้องสะสมเพื่อแสดงสถานะ Official ใน UI.
const OFFICIAL = {
    reviews: 3,
    likes: 10
};

// ทำให้ค่า user key อยู่ในรูป string เพื่อเปรียบเทียบได้สม่ำเสมอ.
const userKey = n => String(n ? ? "");

// คืนรีวิวทั้งหมดที่เขียนโดยผู้ใช้ชื่อ n.
const U = n => D.reviews.filter(
    r => userKey(r.u) === userKey(n)
);

// รวมจำนวน likes ที่รีวิวทั้งหมดของผู้ใช้ได้รับ.
const LK = n => U(n).reduce(
    (a, r) => a + (Number(r.like_count) || 0),
    0
);

// ตรวจว่าได้เกณฑ์ Official จากจำนวนรีวิวและยอด like แล้วหรือไม่.
const OF = n => (
    U(n).length >= OFFICIAL.reviews &&
    LK(n) >= OFFICIAL.likes
);

// คืนชื่อระดับผู้รีวิวตามกิจกรรมที่พบในข้อมูลปัจจุบัน.
const LV = n => (
    OF(n) ? "Official" :
    U(n).length ? "Reviewer" :
    "Newbie"
);

// สร้าง badge เฉพาะผู้ที่ผ่านเกณฑ์ Official.
const bdg = n => OF(n) ?
    '<span class="badge">Official</span>' :
    "";

// คำนวณคะแนนเฉลี่ยของหนังจากรีวิวที่โหลดอยู่.
const AV = m => {
    const r = D.reviews.filter(x => String(x.m) === String(m));

    return r.length ?
        (
            r.reduce((a, x) => a + Number(x.s), 0) / r.length
        ).toFixed(1) :
        "–";
};

// เลือกรีวิวของผู้ใช้ทั้งหมดหรือตามช่วงเดือนที่ผ่านมา.
const PU = (n, p) => U(n).filter(
    r => p === "all" || Date.now() - r.at < 2592e6
);

// รวมยอด reputation (likes) ของรีวิวในช่วงเวลาที่เลือก.
const PL = (n, p) => PU(n, p).reduce(
    (a, r) => a + (Number(r.like_count) || 0),
    0
);

// สร้างรายชื่อผู้รีวิวและเรียงตาม likes ก่อน แล้วจึงตามจำนวนรีวิว.
const ranked = (p = "all") => Object.keys(D.users)
    .filter(n => PU(n, p).length)
    .sort((a, b) =>
        PL(b, p) - PL(a, p) ||
        PU(b, p).length - PU(a, p).length
    );

// ไอคอน checkmark ที่ใช้ซ้ำในส่วนแสดงผล.
const CK = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';


/* แปลงข้อมูลหนังจาก Node.js API ให้เป็น array รูปแบบเดิมที่หน้าเว็บใช้อยู่ */

function normalizeMovie(x, old) {
    return [
        String(x.id),
        x.title,
        Number(x.release_year) || "",
        x.genre || "",
        old ? .[4] || "",
        x.description || old ? .[5] || "",
        x.poster_url || old ? .[6] || moviePoster(x.id)
    ];
}


/* แปลง review JSON จาก server เป็น object ที่ views.js ใช้ พร้อมสถานะเจ้าของ/like */

function normalizeReview(x) {
    const raw = String(x.content || "");
    const split = raw.indexOf("\n");

    const title = split >= 0 ?
        raw.slice(0, split).trim() :
        "รีวิวจากสมาชิก";

    const body = split >= 0 ?
        raw.slice(split).trim() :
        raw;

    const name = x.username ||
        (x.is_mine ? String(D.me) : `สมาชิก ${x.user_id}`);

    const count = Number(x.like_count) || 0;

    return {
        id: String(x.id),
        u: String(name),
        user_id: Number(x.user_id),
        m: String(x.movie_id),
        s: Number(x.rating),
        t: title,
        b: body,
        at: Date.parse(x.created_at) || Date.now(),
        like_count: count,
        l: Array(count).fill(""),
        liked_by_me: !!x.liked_by_me,
        is_mine: !!x.is_mine,
        c: [],
        comment_count: Number(x.comment_count) || 0
    };
}


/* โหลด session, หนัง และรีวิวทั้งหมด แล้วเติม state D ให้หน้าเว็บพร้อม render */

async function loadInitialData() {
    const [session, movieData] = await Promise.all([
        API.session(),
        API.movies()
    ]);

    D.user = session.logged_in ? session.user : null;
    D.userId = D.user ? Number(D.user.id) : null;
    D.me = D.user ? D.user.username : null;

    const oldMovies = typeof M !== "undefined" ? M : [];

    M.splice(
        0,
        M.length,
        ...(movieData.movies || []).map(x =>
            normalizeMovie(
                x,
                oldMovies.find(m => String(m[0]) === String(x.id))
            )
        )
    );

    const reviewResults = await Promise.all(
        M.map(m =>
            API.reviews(m[0]).catch(() => ({
                reviews: []
            }))
        )
    );

    D.reviews = reviewResults.flatMap(x =>
        (x.reviews || []).map(normalizeReview)
    );

    D.users = {};

    if (D.user) {
        D.users[D.user.username] = {
            bio: D.user.bio || "",
            display_name: D.user.display_name,
            role: D.user.role,
            profile_picture: D.user.profile_picture
        };
    }

    D.reviews.forEach(r => {
        D.users[r.u] = D.users[r.u] || {
            bio: ""
        };
    });

    dataReady = true;
}


/* โหลดความคิดเห็นจาก API แล้วอัปเดต comment list และจำนวนในรีวิวที่ตรงกัน */

async function loadComments(reviewId) {
    const data = await API.comments(reviewId);

    const r = D.reviews.find(
        x => String(x.id) === String(reviewId)
    );

    if (r) {
        r.c = (data.comments || []).map(c => ({
            u: c.username || `สมาชิก ${c.user_id}`,
            t: c.content,
            at: Date.parse(c.created_at) || Date.now()
        }));

        r.comment_count = r.c.length;
    }

    return r ? .c || [];
}