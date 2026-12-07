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