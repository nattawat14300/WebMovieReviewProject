
/* app.js – ควบคุมการเปลี่ยนหน้า จัดการ input/action และประสาน API/Live Chat */

// เลือก view จาก hash ปัจจุบันและใส่ HTML ลงจุด mount #app.
function draw() {
    const h = location.hash.slice(1) || "home";
    const i = h.indexOf("-");
    const p = i < 0 ? h : h.slice(0, i);
    const a = i < 0 ? "" : h.slice(i + 1);

    $("#app").innerHTML =
        (p === "login" || p === "register"
            ? '<header class="wrap nav"><a class="logo" href="#home"><span class="dot"></span>คนรัก review</a></header>'
            : nav()) +
        (V[p] ? V[p](a || undefined) : nf());

    const ch = $("#chat");

    if (ch) {
        ch.scrollTop = ch.scrollHeight;
    }
}
// เตรียมข้อมูลที่จำเป็น, โหลดรายละเอียดเมื่อเปิดหน้าหนัง และเปิด/ปิดแชตตาม route.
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
    stopChatSocket();
}

    } catch (err) {
        const page = location.hash.slice(1).split("-")[0];
        if (page === "login" || page === "register") {
            draw();
            return;
        }

        $("#app").innerHTML = `
            <section class="wrap" style="padding:48px 0">
                <h2>เชื่อมต่อ Node.js หรือฐานข้อมูลไม่สำเร็จ</h2>
                <p class="mu">${esc(err.message)}</p>
                <p class="mu">
                    ตรวจว่า MySQL ทำงานแล้ว และนำเข้า Database/schema.sql ใน phpMyAdmin
                </p>
            </section>
        `;
    }
}


// เมื่อ hash เปลี่ยนให้เปลี่ยนหน้าและเลื่อนกลับไปด้านบน.
addEventListener("hashchange", () => {
    route();
    window.scrollTo(0, 0);
});

// โหลด route แรกทันทีเมื่อ browser เปิดไฟล์ app.js.
route();


// แสดงข้อความผิดพลาดในฟอร์มที่เกี่ยวข้อง หรือใช้ alert หากไม่มีช่อง error.
function showError(form, message) {
    const el = form.querySelector("#err") ||
               form.querySelector(".err");

    if (el) {
        el.textContent = message;
    } else {
        alert(message);
    }
}


/* ดึงรีวิวของหนังทุกเรื่องใหม่หลัง create/edit/delete แล้วสร้าง state ที่เกี่ยวข้องใหม่. */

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


/* Event delegation สำหรับปุ่ม data-a: logout, review actions, like, filter, comment และ share. */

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


/* ติดตามค่าค้นหา/เรียงหนังและอัปเดตตัวนับตัวอักษรของรีวิวแบบทันที. */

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


/* ตรวจ form ID แล้วเรียก API สำหรับรีวิว, comment, chat, register, login หรือ profile. */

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

    if (!chatSocket || !chatSocket.connected) {
        showError(f, "กำลังเชื่อมต่อ Live Chat กรุณารอสักครู่แล้วลองใหม่");
        return;
    }

    chatSocket.timeout(7000).emit("chat:send", { content }, (timeoutError, result) => {
        if (timeoutError || !result?.success) {
            showError(f, result?.error || "ส่งข้อความไม่สำเร็จ กรุณาลองอีกครั้ง");
            return;
        }
        f.reset();
        showError(f, "");
    });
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
   LIVE CHAT ผ่าน Socket.IO
===================================================== */

let chatSocket = null;

/* แปลงรูปแบบข้อความจาก server ให้ตรงกับ model ที่หน้าแชตใช้. */
function normalizeChatMessage(m) {
    return {
        id: Number(m.id),
        u: m.username || `สมาชิก ${m.sender_id}`,
        t: m.content,
        at: Date.parse(m.created_at) || Date.now()
    };
}

// วาดข้อความแชตใหม่และรักษาตำแหน่ง scroll หากผู้ใช้อยู่ใกล้ข้อความล่าสุด.
function renderChatMessages() {
    const box = $("#chat");
    if (!box) return;

    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 100;
    box.innerHTML = chatHtml();
    if (nearBottom) box.scrollTop = box.scrollHeight;
}

// รวมข้อความตาม ID เพื่อป้องกันรายการซ้ำ เรียงตามเวลา และจำกัด state ล่าสุด 100 ข้อความ.
function mergeChatMessages(messages) {
    const byId = new Map(D.chat.map(message => [Number(message.id), message]));
    for (const message of messages) {
        const normalized = normalizeChatMessage(message);
        byId.set(normalized.id, normalized);
    }
    D.chat = [...byId.values()]
        .sort((a, b) => a.id - b.id)
        .slice(-100);
    renderChatMessages();
}

// ปิด socket เดิมเมื่อออกจาก Community หรือกำลังจะเชื่อมใหม่.
function stopChatSocket() {
    if (chatSocket) {
        chatSocket.disconnect();
        chatSocket = null;
    }
}

/* เปิดแชตเฉพาะเมื่ออยู่หน้า Community และล็อกอิน; รับประวัติ/ข้อความสดผ่าน Socket.IO. */
function openCommunityChat() {
    const box = $("#chat");
    if (!box || !D.me) return;

    stopChatSocket();

    const token = sessionStorage.getItem("auth_token");
    if (!token || typeof window.io !== "function") {
        box.innerHTML = '<div class="mu s">เปิด Live Chat ไม่สำเร็จ กรุณาตรวจว่า Node.js Server ทำงานอยู่</div>';
        return;
    }

    box.innerHTML = '<div class="mu s">กำลังเชื่อมต่อ Live Chat…</div>';
    chatSocket = window.io(CHAT_SOCKET_URL, {
        autoConnect: false,
        auth: { token }
    });

    // รับประวัติจาก server แล้วรวมกับรายการข้อความใน state.
    chatSocket.on("chat:history", messages => mergeChatMessages(messages));
    // รับข้อความสดหนึ่งรายการแล้วรวมเข้ารายการโดยไม่ทำซ้ำ.
    chatSocket.on("chat:message", message => mergeChatMessages([message]));
    // แสดงข้อความผิดพลาดที่ server ส่งมาในกล่องแชต.
    chatSocket.on("chat:error", data => {
        box.innerHTML = `<div class="mu s">${esc(data.error || "เกิดข้อผิดพลาดในแชต")}</div>`;
    });
    // แจ้งข้อผิดพลาดเมื่อ token ใช้ไม่ได้หรือเชื่อมต่อ socket ไม่สำเร็จ.
    chatSocket.on("connect_error", error => {
        box.innerHTML = `<div class="mu s">${esc(error.message || "เชื่อมต่อ Live Chat ไม่สำเร็จ")}</div>`;
    });
    chatSocket.connect();
}

// ปิด connection เมื่อผู้ใช้ออกจากหรือปิดหน้าเว็บ.
window.addEventListener("beforeunload", stopChatSocket);
