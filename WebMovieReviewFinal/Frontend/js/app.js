
/* app.js – Router และเชื่อม action กับ PHP API */

function draw() {
    const h = location.hash.slice(1) || "home";
    const i = h.indexOf("-");
    const p = i < 0 ? h : h.slice(0, i);
    const a = i < 0 ? "" : h.slice(i + 1);

    $("#app").innerHTML =
        (p === "login" || p === "register"
            ? '<header class="wrap nav"><a class="logo" href="#home"><span class="dot"></span>SOCIAL MEDIA</a></header>'
            : nav()) +
        (V[p] ? V[p](a || undefined) : nf());

    const ch = $("#chat");

    if (ch) {
        ch.scrollTop = ch.scrollHeight;
    }
}


async function route() {
    sc = 0;

    try {
        if (!dataReady) {
            await loadInitialData();
        }

        const h = location.hash.slice(1) || "home";

        if (h.startsWith("movie-")) {
            const id = h.slice(6);

            try {
                const detail = await API.movie(id);
                const old = MV(id);

                if (old) {
                    const full = normalizeMovie(detail.movie, old);
                    const index = M.findIndex(
                        m => String(m[0]) === String(id)
                    );

                    if (index >= 0) {
                        M[index] = full;
                    }
                }
            } catch (e) {
                // ใช้ข้อมูลรายการหนังที่โหลดไว้แทนเมื่อไม่มีรายละเอียด
            }
        }

        draw();
        if (location.hash.startsWith("#community")) {
    await openCommunityChat();
} else {
    stopChatPolling();
}

    } catch (err) {
        const page = location.hash.slice(1).split("-")[0];
        if (page === "login" || page === "register") {
            draw();
            return;
        }

        $("#app").innerHTML = `
            <section class="wrap" style="padding:48px 0">
                <h2>เชื่อมต่อ Backend ไม่สำเร็จ</h2>
                <p class="mu">${esc(err.message)}</p>
                <p class="mu">
                    ตรวจว่า MySQL ทำงานแล้ว และนำเข้า schema.sql ใน phpMyAdmin
                </p>
            </section>
        `;
    }
}


addEventListener("hashchange", () => {
    route();
    window.scrollTo(0, 0);
});

route();


function showError(form, message) {
    const el = form.querySelector("#err") ||
               form.querySelector(".err");

    if (el) {
        el.textContent = message;
    } else {
        alert(message);
    }
}


/* โหลดรีวิวใหม่จาก Backend */

async function refreshReviews() {
    const results = await Promise.all(
        M.map(m =>
            API.reviews(m[0]).catch(() => ({
                reviews: []
            }))
        )
    );

    D.reviews = results.flatMap(x =>
        (x.reviews || []).map(normalizeReview)
    );

    D.users = {};

    D.reviews.forEach(r => {
        D.users[r.u] = D.users[r.u] || {
            bio: ""
        };
    });
}


/* จัดการปุ่มต่าง ๆ */

document.addEventListener("click", async e => {
    const t = e.target.closest("[data-a]");

    if (!t) return;

    const a = t.dataset.a;
    const v = t.dataset.v;

    try {
        if (a === "out") {
            await API.logout();
            D.me = null;
            D.userId = null;
            D.user = null;
            D.users = {};
            await loadInitialData();
            location.hash = "home";
            draw();
        }

        else if (a === "edit-review") {
            const review = D.reviews.find(
                x => String(x.id) === String(t.dataset.id)
            );

            if (!review || !review.is_mine) {
                alert("คุณสามารถแก้ไขได้เฉพาะรีวิวของตัวเอง");
                return;
            }

            const title = prompt("แก้ไขหัวข้อรีวิว:", review.t);
            if (title === null) return;

            const body = prompt("แก้ไขเนื้อหารีวิว:", review.b);
            if (body === null) return;

            const ratingText = prompt(
                "ให้คะแนน 1–10:",
                String(review.s)
            );
            if (ratingText === null) return;

            const rating = Number(ratingText);

            if (!Number.isInteger(rating) || rating < 1 || rating > 10) {
                alert("กรุณาให้คะแนนเป็นจำนวนเต็ม 1–10");
                return;
            }

            if (!title.trim() || !body.trim()) {
                alert("กรุณากรอกหัวข้อและเนื้อหารีวิว");
                return;
            }

            await API.editReview({
                review_id: Number(review.id),
                rating,
                content: `${title.trim()}\n\n${body.trim()}`
            });

            await refreshReviews();
            draw();
        }

        else if (a === "delete-review") {
            const review = D.reviews.find(
                x => String(x.id) === String(t.dataset.id)
            );

            if (!review || !review.is_mine) {
                alert("คุณสามารถลบได้เฉพาะรีวิวของตัวเอง");
                return;
            }

            if (!confirm("ยืนยันลบรีวิวนี้หรือไม่? การลบไม่สามารถย้อนกลับได้")) {
                return;
            }

            await API.deleteReview(review.id);
            await refreshReviews();
            draw();
        }

        else if (a === "like") {
            if (!D.me) {
                location.hash = "login";
                return;
            }

            const result = await API.toggleLike(t.dataset.id);

            const r = D.reviews.find(
                x => String(x.id) === String(t.dataset.id)
            );

            if (r) {
                r.liked_by_me = result.liked;
                r.like_count = result.like_count;
                r.l = Array(r.like_count).fill("");
            }

            draw();
        }

        else if (a === "g") {
            gen = v;
            draw();
        }

        else if (a === "ct") {
            ct = v;
            draw();
        }

        else if (a === "per") {
            per = v;
            draw();
        }

        else if (a === "cm") {
            const id = t.dataset.id;

            if (!oc.has(id)) {
                await loadComments(id);
                oc.add(id);
            } else {
                oc.delete(id);
            }

            draw();
        }

        else if (a === "sh") {
            const r = D.reviews.find(
                x => String(x.id) === String(t.dataset.id)
            );

            if (r) {
                await navigator.clipboard.writeText(
                    location.href.split("#")[0] +
                    "#movie-" + r.m
                );

                t.textContent = "คัดลอกลิงก์แล้ว";
            }
        }

        else if (a === "sc") {
            sc = +v;

            document.querySelectorAll('[data-a="sc"]')
                .forEach(b => {
                    b.classList.toggle("on", b === t);
                });
        }

    } catch (err) {
        alert(err.message);
    }
});


/* จัดการช่องค้นหา */

document.addEventListener("input", e => {
    const i = e.target.id;

    if (i === "q" || i === "so") {
        if (i === "q") {
            q = e.target.value;
        } else {
            so = e.target.value;
        }

        $("#list").innerHTML = lst();
        $("#cnt").textContent = cnt();
    }

    if (i === "bd") {
        $("#cc").textContent =
            e.target.value.length + "/2000";
    }
});


/* จัดการการส่งฟอร์ม */

document.addEventListener("submit", async e => {
    e.preventDefault();

    const f = e.target;
    const v = Object.fromEntries(new FormData(f));

    try {
        // สร้างรีวิว
        if (f.id === "fw") {
            if (!D.me) {
                location.hash = "login";
                return;
            }

            if (!sc) {
                showError(f, "กรุณาให้คะแนน 1–10");
                return;
            }

            await API.createReview({
                movie_id: Number(v.mv),
                rating: Number(sc),
                content: `${v.tt.trim()}\n\n${v.bd.trim()}`
            });

            await refreshReviews();

            location.hash = "movie-" + v.mv;
            draw();
        }

        // แสดงความคิดเห็น
        else if (f.id === "fc") {
            if (!D.me) {
                location.hash = "login";
                return;
            }

            await API.addComment(
                v.rid,
                v.ct.trim()
            );

            await loadComments(v.rid);
            draw();
        }

        // ส่งข้อความแชต
else if (f.id === "fm") {
    if (!D.me) {
        location.hash = "login";
        return;
    }

    const content = v.ct.trim();

    if (!content) return;

    await API.sendMessage(content);

    f.reset();

    await refreshChat();
}

        // สมัครสมาชิก
        else if (f.id === "fr") {
            if (v.pw !== v.cp) {
                showError(f, "รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน");
                return;
            }

            await API.register({
                username: v.un,
                email: v.em,
                password: v.pw,
                confirm_password: v.cp
            });
            await loadInitialData();
            location.hash = "home";
            draw();
        }

        // เข้าสู่ระบบด้วยชื่อผู้ใช้หรืออีเมล
        else if (f.id === "fl") {
            await API.login({
                identifier: v.identifier,
                password: v.pw
            });
            await loadInitialData();
            location.hash = "home";
            draw();
        }

        // แก้ไข Bio ของโปรไฟล์ปัจจุบัน
        else if (f.id === "fb") {
            const result = await API.updateProfile({
                display_name: D.user?.display_name || D.me,
                bio: v.bio
            });
            D.user = result.user;
            D.users[D.me] = {
                ...(D.users[D.me] || {}),
                bio: result.user.bio || "",
                display_name: result.user.display_name,
                role: result.user.role
            };
            draw();
        }

    } catch (err) {
        showError(f, err.message);
    }
});



/* =====================================================
   LIVE CHAT
   โหลดประวัติและอัปเดตข้อความใหม่จาก Backend
===================================================== */

let chatAfterId = 0;
let chatTimer = null;
let isRefreshingChat = false;

/* แปลงข้อมูลจาก Backend */
function normalizeChatMessage(m) {
    return {
        id: Number(m.id),
        u: m.username || `สมาชิก ${m.sender_id}`,
        t: m.content,
        at: Date.parse(m.created_at) || Date.now()
    };
}

/* โหลดประวัติแชตครั้งแรก */
async function loadInitialChat() {
    const box = $("#chat");

    if (!box || !D.me) return;

    try {
        const data = await API.messages(0);

        D.chat = (data.messages || []).map(normalizeChatMessage);

        chatAfterId = Number(data.last_id) || 0;

        box.innerHTML = chatHtml();
        box.scrollTop = box.scrollHeight;

    } catch (err) {
        console.error("Load chat error:", err);
    }
}

/* ดึงเฉพาะข้อความใหม่ */
async function refreshChat() {
    const box = $("#chat");

    if (!box || !D.me || isRefreshingChat) return;

    isRefreshingChat = true;

    try {
        const data = await API.messages(chatAfterId);
        const messages = (data.messages || []).map(normalizeChatMessage);

        if (messages.length > 0) {
            const existingIds = new Set(
                D.chat.map(m => Number(m.id))
            );

            const newMessages = messages.filter(
                m => m.id && !existingIds.has(m.id)
            );

            if (newMessages.length > 0) {
                const nearBottom =
                    box.scrollHeight - box.scrollTop - box.clientHeight < 100;

                D.chat.push(...newMessages);

                // เก็บเฉพาะ 100 ข้อความล่าสุด
                D.chat = D.chat.slice(-100);

                box.innerHTML = chatHtml();

                if (nearBottom) {
                    box.scrollTop = box.scrollHeight;
                }
            }
        }

        chatAfterId = Math.max(
            chatAfterId,
            Number(data.last_id) || 0
        );

    } catch (err) {
        console.error("Refresh chat error:", err);
    } finally {
        isRefreshingChat = false;
    }
}

/* เริ่มอัปเดตทุก 5 วินาที */
function startChatPolling() {
    stopChatPolling();

    chatTimer = setInterval(refreshChat, 5000);
}

/* หยุดอัปเดต */
function stopChatPolling() {
    if (chatTimer !== null) {
        clearInterval(chatTimer);
        chatTimer = null;
    }
}

/* เปิดแชตเมื่อเข้าหน้า community */
async function openCommunityChat() {
    await loadInitialChat();
    startChatPolling();
}

/* หยุด polling เมื่อปิดหน้าเว็บ */
window.addEventListener("beforeunload", stopChatPolling);
