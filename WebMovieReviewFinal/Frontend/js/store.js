/* store.js – เก็บข้อมูลที่โหลดจาก Node.js API ไว้ให้ Views ใช้แสดงผล */

let D = {
    me: null,
    userId: null,
    user: null,
    users: {},
    reviews: [],
    chat: []
};

let dataReady = false;

const save = () => {}; // ข้อมูลจริงบันทึกผ่าน Node.js API เท่านั้น

const $ = s => document.querySelector(s);

<<<<<<< HEAD
// แปลงอักขระพิเศษเป็น HTML entities ก่อนนำข้อความผู้ใช้ไปใส่ใน HTML.
const esc = t => String(t ? ? "").replace(/[&<>"']/g, c => ({
=======
const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({
>>>>>>> parent of 2395677 (comment1)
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

<<<<<<< HEAD
// ทำให้ค่า user key อยู่ในรูป string เพื่อเปรียบเทียบได้สม่ำเสมอ.
const userKey = n => String(n ? ? "");
=======
const userKey = n => String(n ?? "");
>>>>>>> parent of 2395677 (comment1)

const U = n => D.reviews.filter(
    r => userKey(r.u) === userKey(n)
);

const LK = n => U(n).reduce(
    (a, r) => a + (Number(r.like_count) || 0),
    0
);

const OF = n => (
    U(n).length >= OFFICIAL.reviews &&
    LK(n) >= OFFICIAL.likes
);

const LV = n => (
    OF(n) ? "Official" :
    U(n).length ? "Reviewer" :
    "Newbie"
);

<<<<<<< HEAD
// สร้าง badge เฉพาะผู้ที่ผ่านเกณฑ์ Official.
const bdg = n => OF(n) ?
    '<span class="badge">Official</span>' :
    "";
=======
const bdg = n => OF(n)
    ? '<span class="badge">Official</span>'
    : "";
>>>>>>> parent of 2395677 (comment1)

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
        old ? .[4] || "",
        x.description || old ? .[5] || "",
        x.poster_url || old ? .[6] || moviePoster(x.id)
    ];
}


/* แปลงข้อมูลรีวิวจาก Node.js API */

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


/* โหลดข้อมูลเริ่มต้นจาก Node.js API */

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


/* โหลดความคิดเห็นของรีวิวแต่ละรายการ */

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