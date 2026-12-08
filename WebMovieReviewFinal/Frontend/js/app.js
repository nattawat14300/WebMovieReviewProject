/* app.js – Router และเชื่อม action กับ Node.js API */

function draw() {
    // อ่าน hash เพื่อเลือกหน้า/argument แล้วสร้างเมนูและเนื้อหาลงใน #app
    // hash หลังเครื่องหมาย # ระบุหน้า; ถ้าไม่มีให้เปิด home
    const h = location.hash.slice(1) || "home";
    // เครื่องหมาย - ใช้แยกชื่อหน้าและ argument เช่น movie-12
    const i = h.indexOf("-");
    // p เป็นชื่อหน้าเพื่อค้น renderer ใน object V
    const p = i < 0 ? h : h.slice(0, i);
    // a คือ argument หลังชื่อหน้า เช่น ID หนังหรือชื่อผู้ใช้
    const a = i < 0 ? "" : h.slice(i + 1);

    // แทน HTML หลักด้วยเมนูและ view ที่ตรงกับ route ปัจจุบัน
    $("#app").innerHTML =
        (p === "login" || p === "register" ?
            '<header class="wrap nav"><a class="logo" href="#home"><span class="dot"></span>คนรัก review</a></header>' :
            nav()) +
        (V[p] ? V[p](a || undefined) : nf());

    // ตรวจว่าหน้าปัจจุบันมี container แชตหรือไม่
    const ch = $("#chat");

    if (ch) {
        ch.scrollTop = ch.scrollHeight;
    }
}


/* แปลงรีวิวจากรูปแบบ API ให้ตรงกับข้อมูลที่หน้าเว็บใช้งาน */
function normalizeReview(review) {
    // แปลงชื่อ field จาก API เป็นรูปแบบย่อของหน้าเว็บ และแยกหัวข้อกับเนื้อหารีวิว
    const content = String(review.content || "");
    // แยกข้อความตรงบรรทัดว่าง โดยถือส่วนแรกเป็นหัวข้อและส่วนหลังเป็นเนื้อหา
    const parts = content.split(/\r?\n\r?\n/);
    // นำหัวข้อออกจาก array แล้วตัดช่องว่างหัวท้าย
    const title = parts.shift().trim();
    // แปลง like count เป็นตัวเลข และใช้ 0 หาก API ส่งค่าว่าง
    const likeCount = Number(review.like_count) || 0;

    // สร้าง object รูปแบบย่อที่ views.js ใช้ render การ์ดและคำนวณสถิติ
    return {
        id: Number(review.id),
        m: String(review.movie_id),
        u: review.username || `สมาชิก ${review.user_id}`,
        s: Number(review.rating) || 0,
        t: title || "รีวิว",
        b: parts.join("\n\n").trim() || content,
        at: Date.parse(review.created_at) || Date.now(),
        like_count: likeCount,
        comment_count: Number(review.comment_count) || 0,
        liked_by_me: Boolean(review.liked_by_me),
        is_mine: Boolean(review.is_mine),
        c: [],
        l: Array(likeCount).fill("")
    };
}

/* โหลดข้อมูลตั้งต้นจาก Node.js API ก่อนแสดงหน้าเว็บ */
async function loadInitialData() {
    // โหลดหนังและ session พร้อมกัน จากนั้นปรับ state กลางก่อนแสดงหน้า
    // ระบุว่าเริ่มโหลดข้อมูล เพื่อให้ router รอข้อมูลก่อนวาดหน้า
    dataReady = false;

    // เรียก endpoint หนังและ session พร้อมกันเพื่อลดเวลารอ
    const [movieData, sessionData] = await Promise.all([
        API.movies(),
        API.session()
    ]);

    // ตรวจ response ก่อน map; ถ้ารูปแบบไม่ถูกต้องให้แจ้ง error ไปยัง route
    if (!Array.isArray(movieData.movies)) {
        throw new Error("รูปแบบรายการหนังจาก API ไม่ถูกต้อง");
    }

    // แปลงแต่ละแถวจาก API เป็น array ที่ view ใช้ โดยรับ metadata เดิมเป็น fallback
    const movies = movieData.movies.map(movie =>
        normalizeMovie(movie, MV(movie.id))
    );
    // แทนสมาชิกใน array M เดิม เพื่อให้ฟังก์ชันที่เก็บ reference ของ M เห็นข้อมูลชุดใหม่
    M.splice(0, M.length, ...movies);

    // กำหนด username เฉพาะเมื่อ API ยืนยันว่า login อยู่; ไม่เช่นนั้นเป็น null
    D.me = sessionData.logged_in && sessionData.user ?
        sessionData.user.username :
        null;
    // เก็บเลข ID บัญชีปัจจุบันไว้ใช้ตรวจและอ้างอิงผู้ใช้
    D.userId = sessionData.logged_in ? sessionData.user_id : null;
    // เก็บรายละเอียดโปรไฟล์เต็มจาก session API
    D.user = sessionData.logged_in ? sessionData.user : null;

    if (!D.me) {
        // ล้าง token ที่ใช้ไม่ได้เพื่อไม่ให้ส่งซ้ำใน request ถัดไป
        sessionStorage.removeItem("auth_token");
    }

    // โหลดรีวิวแยกตาม movie ID หลังอัปเดตรายการหนังแล้ว
    await refreshReviews();

    if (D.me && D.user) {
        D.users[D.me] = {
            ...(D.users[D.me] || {}),
            bio: D.user.bio || "",
            display_name: D.user.display_name || D.me,
            role: D.user.role || "user"
        };
    }

    // แจ้ง router ว่าข้อมูลตั้งต้นพร้อมใช้งาน
    dataReady = true;
}
async function route() {
    // จัดการการเปลี่ยนหน้า โหลดข้อมูลที่จำเป็น วาด view และเริ่ม/หยุดแชต
    // ล้างคะแนนที่เลือกไว้จากหน้า/ฟอร์มก่อนหน้า
    sc = 0;

    try {
        // รอ initialization ครั้งแรกก่อนใช้ข้อมูล M และ D สร้างหน้า
        if (!dataReady) {
            await loadInitialData();
        }

        const h = location.hash.slice(1) || "home";

        // เรียก API รายละเอียดเพิ่มเฉพาะหน้า movie เพราะรายการหนังทั่วไปมีข้อมูลไม่ครบ
        if (h.startsWith("movie-")) {
            const id = h.slice(6);

            try {
                // ขอรายละเอียดหนังจาก endpoint /api/movies/:id
                const detail = await API.movie(id);
                const old = MV(id);

                if (old) {
                    // รวมข้อมูลจาก API กับข้อมูลเดิม เช่น ผู้กำกับและเรื่องย่อ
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

        // เรนเดอร์ view หลังข้อมูลของ route นี้พร้อมแล้ว
        draw();
        // เชื่อม Socket.IO เมื่อเปิดหน้าชุมชน; หน้าอื่นต้องปิด socket
        if (location.hash.startsWith("#community")) {
            await openCommunityChat();
        } else {
            stopChatSocket();
        }

    } catch (err) {
        // แยกชื่อหน้าเพื่อให้ฟอร์ม login/register ยัง render ได้เมื่อโหลดข้อมูลตั้งต้นผิดพลาด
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


addEventListener("hashchange", () => {
    // เปลี่ยนหน้าเมื่อ hash เปลี่ยน แล้วเลื่อนหน้ากลับไปด้านบน
    route();
    window.scrollTo(0, 0);
});

route();


function showError(form, message) {
    // แสดง error ในช่องของฟอร์ม หรือใช้ alert เมื่อไม่มีช่องแสดงผล
    // เลือก element สำหรับข้อความ error จากในฟอร์มก่อน แล้วลอง class สำรอง
    const el = form.querySelector("#err") ||
        form.querySelector(".err");

    if (el) {
        el.textContent = message;
    } else if (message) {
        alert(message);
    }
}


/* โหลดรีวิวใหม่จาก Node.js API */

async function refreshReviews() {
    // โหลดรีวิวของทุกเรื่องพร้อมกัน แปลงข้อมูล แล้วสร้างดัชนีผู้เขียน
    // โหลด reviews ต่อหนังพร้อมกัน; ถ้าคำขอเรื่องใดล้มเหลวใช้ reviews ว่างสำหรับเรื่องนั้น
    const results = await Promise.all(
        M.map(m =>
            API.reviews(m[0]).catch(() => ({
                reviews: []
            }))
        )
    );

    // รวมผลทุกเรื่องเป็น array เดียวและแปลงแต่ละ row ด้วย normalizeReview
    D.reviews = results.flatMap(x =>
        (x.reviews || []).map(normalizeReview)
    );

    // เริ่ม user index ใหม่จากข้อมูลรีวิวล่าสุด
    D.users = {};

    D.reviews.forEach(r => {
        D.users[r.u] = D.users[r.u] || {
            bio: ""
        };
    });
}


/* จัดการปุ่มต่าง ๆ */

document.addEventListener("click", async e => {
    // รับคลิกจากปุ่ม data-a ด้วย event delegation ซึ่งรองรับ HTML ที่วาดใหม่
    // หา element ที่กำหนด action แม้ target ที่คลิกเป็นลูก element ภายในปุ่ม
    const t = e.target.closest("[data-a]");

    if (!t) return;

    // อ่านชนิดการทำงาน เช่น like, share, logout เพื่อเลือก branch
    const a = t.dataset.a;
    const v = t.dataset.v;

    try {
        // ออกจากระบบ ล้างข้อมูลผู้ใช้ โหลดสถานะใหม่ และกลับหน้าแรก
        if (a === "out") {
            await API.logout();
            D.me = null;
            D.userId = null;
            D.user = null;
            D.users = {};
            await loadInitialData();
            location.hash = "home";
            draw();
            // ตรวจเจ้าของรีวิวก่อนรับข้อมูลใหม่และส่งคำขอแก้ไข
        } else if (a === "edit-review") {
            const review = D.reviews.find(
                x => String(x.id) === String(t.dataset.id)
            );

            if (!review || !review.is_mine) {
                alert("คุณสามารถแก้ไขได้เฉพาะรีวิวของตัวเอง");
                return;
            }

            // เปิด prompt พร้อมค่าเดิม; Cancel จะยกเลิกการแก้ไขทันที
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

            // ตรวจคะแนนหลังแปลงจากข้อความก่อนส่งไป backend
            if (!Number.isInteger(rating) || rating < 1 || rating > 10) {
                alert("กรุณาให้คะแนนเป็นจำนวนเต็ม 1–10");
                return;
            }

            if (!title.trim() || !body.trim()) {
                alert("กรุณากรอกหัวข้อและเนื้อหารีวิว");
                return;
            }

            // ส่ง ID คะแนน และเนื้อหาที่คั่นหัวข้อกับ body ด้วยบรรทัดว่าง
            await API.editReview({
                review_id: Number(review.id),
                rating,
                content: `${title.trim()}\n\n${body.trim()}`
            });

            await refreshReviews();
            draw();
            // ตรวจเจ้าของและถามยืนยันก่อนส่งคำขอลบ
        } else if (a === "delete-review") {
            const review = D.reviews.find(
                x => String(x.id) === String(t.dataset.id)
            );

            if (!review || !review.is_mine) {
                alert("คุณสามารถลบได้เฉพาะรีวิวของตัวเอง");
                return;
            }

            // หยุดการลบหากผู้ใช้ไม่ยืนยัน
            if (!confirm("ยืนยันลบรีวิวนี้หรือไม่? การลบไม่สามารถย้อนกลับได้")) {
                return;
            }

            await API.deleteReview(review.id);
            await refreshReviews();
            draw();
            // บังคับ login ก่อนสลับ like และอัปเดตจำนวน/สถานะจาก API
        } else if (a === "like") {
            if (!D.me) {
                location.hash = "login";
                return;
            }

            // ขอให้ backend สลับ like และคืนสถานะล่าสุดแทนการคาดเดาใน browser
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
        } else if (a === "g") {
            gen = v;
            draw();
        } else if (a === "ct") {
            ct = v;
            draw();
        } else if (a === "per") {
            per = v;
            draw();
            // เปิดหรือปิดความคิดเห็น และโหลดจาก API เมื่อเปิดครั้งแรก
        } else if (a === "cm") {
            const id = t.dataset.id;

            // โหลดความคิดเห็นเมื่อเปิดครั้งแรก; การเปิด/ปิดครั้งถัดไปใช้ Set oc
            if (!oc.has(id)) {
                await loadComments(id);
                oc.add(id);
            } else {
                oc.delete(id);
            }

            draw();
            // คัดลอกลิงก์หนังที่รีวิวอ้างถึงลง clipboard
        } else if (a === "sh") {
            const r = D.reviews.find(
                x => String(x.id) === String(t.dataset.id)
            );

            if (r) {
                // คัดลอก URL ของหน้าหนังเป้าหมายไปยัง clipboard
                await navigator.clipboard.writeText(
                    location.href.split("#")[0] +
                    "#movie-" + r.m
                );

                t.textContent = "คัดลอกลิงก์แล้ว";
            }
            // บันทึกคะแนนที่เลือกและทำเครื่องหมายปุ่มคะแนนนั้น
        } else if (a === "sc") {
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
    // ตอบสนองการพิมพ์ในช่องค้นหาและช่องเนื้อหารีวิว
    // แยก handler ตาม id ของ input ที่กำลังพิมพ์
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
    // จัดการ submit ของทุกฟอร์ม ป้องกัน reload และแปลง FormData เป็น object
    // หยุดการ submit แบบปกติซึ่งจะ reload หน้าเว็บ
    e.preventDefault();

    const f = e.target;
    // เก็บค่าฟอร์มเป็น object โดยใช้ name ของ input เป็น key
    const v = Object.fromEntries(new FormData(f));

    try {
        // สร้างรีวิว
        // ส่งรีวิวหลังตรวจ login/คะแนน แล้วโหลดข้อมูลใหม่และไปหน้าหนัง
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
        // ส่งความคิดเห็น แล้วโหลดรายการล่าสุดกลับมาแสดง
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
        // ส่งข้อความผ่าน Socket.IO พร้อม callback แจ้งผลลัพธ์
        else if (f.id === "fm") {
            if (!D.me) {
                location.hash = "login";
                return;
            }

            // ตัดช่องว่างหัวท้ายก่อนตรวจข้อความแชต
            const content = v.ct.trim();

            if (!content) return;

            if (!chatSocket || !chatSocket.connected) {
                showError(f, "กำลังเชื่อมต่อ Live Chat กรุณารอสักครู่แล้วลองใหม่");
                return;
            }

            // ส่ง event แชตพร้อม timeout 7 วินาทีและ callback รับผลจาก server
            chatSocket.timeout(7000).emit("chat:send", { content }, (timeoutError, result) => {
                if (timeoutError || !result?.success) {
                    showError(
                        f,
                        result?.error || "ส่งข้อความไม่สำเร็จ กรุณาลองอีกครั้ง"
                    );
                    return;
                }
                f.reset();
                showError(f, "");
            });
        }

        // สมัครสมาชิก
        // สมัครสมาชิกแล้วโหลด session ใหม่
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
        // เข้าสู่ระบบแล้วโหลดข้อมูลบัญชี/รีวิวใหม่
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
        // บันทึก Bio แล้วอัปเดตข้อมูลโปรไฟล์ใน state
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

/* แปลงข้อมูลจาก Node.js API */
function normalizeChatMessage(m) {
    // แปลง field ข้อความจาก API ให้ตรงกับรูปแบบที่หน้าแชตใช้
    return {
        id: Number(m.id),
        u: m.username || `สมาชิก ${m.sender_id}`,
        t: m.content,
        at: Date.parse(m.created_at) || Date.now()
    };
}

function renderChatMessages() {
    // วาดข้อความใหม่ และเลื่อนตามข้อความล่าสุดเมื่อผู้ใช้อยู่ใกล้ท้ายรายการ
    const box = $("#chat");
    if (!box) return;

    // ตรวจว่าผู้ใช้อยู่ใกล้ท้ายกล่องหรือไม่ก่อน render เพื่อคงตำแหน่งอ่าน
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 100;
    box.innerHTML = chatHtml();
    if (nearBottom) box.scrollTop = box.scrollHeight;
}

function mergeChatMessages(messages) {
    // รวมข้อความโดยใช้ ID กันซ้ำ เรียงลำดับ และจำกัด state ไว้ 100 รายการ
    // สร้าง Map จากข้อความเดิมโดยใช้ ID เป็น key เพื่อแทนข้อมูลซ้ำได้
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

function stopChatSocket() {
    // ตัด socket ปัจจุบันและล้างตัวแปรเพื่อไม่ให้เชื่อมต่อซ้อน
    if (chatSocket) {
        chatSocket.disconnect();
        chatSocket = null;
    }
}

/* เปิดแชตเมื่อเข้าหน้า community; Socket.IO ส่งข้อความทันทีโดยไม่ polling */
function openCommunityChat() {
    // ตรวจหน้า/สถานะ login ส่ง token เปิด Socket.IO และตั้งตัวรับ event แชต
    const box = $("#chat");
    if (!box || !D.me) return;

    stopChatSocket();

    // อ่าน token ของ tab นี้เพื่อใช้ยืนยันตัวตนใน Socket.IO handshake
    const token = sessionStorage.getItem("auth_token");
    if (!token || typeof window.io !== "function") {
        box.innerHTML = '<div class="mu s">เปิด Live Chat ไม่สำเร็จ กรุณาตรวจว่า Node.js Server ทำงานอยู่</div>';
        return;
    }

    box.innerHTML = '<div class="mu s">กำลังเชื่อมต่อ Live Chat…</div>';
    // เปิด socket ไปยัง origin เดียวกับเว็บ และส่ง token ใน auth payload
    chatSocket = window.io(CHAT_SOCKET_URL, {
        autoConnect: false,
        auth: { token }
    });

    // รับประวัติแชตตอนเชื่อมต่อและรวมกับรายการเดิม
    chatSocket.on("chat:history", messages => mergeChatMessages(messages));
    // รับข้อความใหม่แบบเรียลไทม์แล้วรวมเข้า state
    chatSocket.on("chat:message", message => mergeChatMessages([message]));
    chatSocket.on("chat:error", data => {
        box.innerHTML = `<div class="mu s">${esc(data.error || "เกิดข้อผิดพลาดในแชต")}</div>`;
    });
    chatSocket.on("connect_error", error => {
        box.innerHTML = `<div class="mu s">${esc(error.message || "เชื่อมต่อ Live Chat ไม่สำเร็จ")}</div>`;
    });
    chatSocket.connect();
}


window.addEventListener("beforeunload", stopChatSocket);