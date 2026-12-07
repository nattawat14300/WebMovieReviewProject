const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const express = require("express");
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const { Server } = require("socket.io");

// โหลดการตั้งค่าจาก server/.env ซึ่งเก็บแยกจากโค้ด เช่น PORT และ DB_*
// อ่านทีละบรรทัดในรูป KEY=VALUE ตัด quote รอบค่า และไม่เขียนทับ environment ที่ระบบกำหนดไว้ก่อน
// หากไม่มี .env ฟังก์ชันจะจบโดยไม่ error และโค้ดส่วนอื่นจะใช้ค่าตั้งต้น
function loadEnvFile() {
    const envPath = path.join(__dirname, ".env");
    if (!fs.existsSync(envPath)) return;
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
        if (match && !(match[1] in process.env)) {
            process.env[match[1]] = match[2].replace(/^("|')(.*)\1$/, "$2");
        }
    }
}

// โหลดค่าฐานข้อมูลและพอร์ตจากไฟล์ .env ก่อนสร้าง server และ connection pool
loadEnvFile();

const port = Number(process.env.PORT || 3000);
let activePort = port;
const host = process.env.HOST || "127.0.0.1";
const appRoot = path.resolve(__dirname, "..");
const frontendRoot = path.join(appRoot, "Frontend");
// สร้าง MySQL connection pool สำหรับทุก API ที่อ่านหรือเขียนข้อมูล
// host/port/database/user/password อ่านจาก .env; ค่าเริ่มต้นชี้ไป MySQL ในเครื่อง
// pool จะรอคิวเมื่อ connection เต็ม จำกัดไว้ 10 เส้น และใช้ utf8mb4 สำหรับภาษาไทย
const pool = mysql.createPool({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME || "movie_review_test",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    waitForConnections: true,
    connectionLimit: 10,
    charset: "utf8mb4"
});

// สร้าง Express app และตั้ง middleware สำหรับรับ JSON และ form โดยจำกัดขนาดคำขอ
const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));
app.use(express.urlencoded({ extended: false, limit: "32kb" }));

// รับ async handler ที่มี req, res, next แล้วแปลงผลให้เป็น Promise
// ถ้า handler โยน error หรือ Promise ปฏิเสธ จะเรียก next(error) ให้ Express จัดการต่อ
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
// รับ response, HTTP status และข้อความ error
// ส่ง JSON รูปแบบ { success: false, error } เพื่อให้ frontend ตรวจข้อผิดพลาดได้เหมือนกัน
const fail = (res, status, error) => res.status(status).json({ success: false, error });
// แปลง session token เป็น SHA-256 ก่อนเก็บในฐานข้อมูล เพื่อไม่เก็บ token จริง
const digestToken = token => crypto.createHash("sha256").update(token).digest("hex");

// ตรวจ session token ที่ได้รับจาก browser
// ปฏิเสธ token ที่ชนิดหรือความยาวไม่ถูกต้อง จากนั้น hash token แล้วค้น user_sessions
// JOIN กับ users และคืนข้อมูลบัญชีเมื่อ expires_at ยังเป็นอนาคต; หากไม่พบคืน null
async function getUserByToken(token) {
    if (typeof token !== "string" || token.length < 32 || token.length > 256) return null;
    const [rows] = await pool.execute(
        `SELECT u.id, u.username, u.email, u.display_name, u.profile_picture, u.bio, u.role
         FROM user_sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > CURRENT_TIMESTAMP LIMIT 1`, [digestToken(token)]
    );
    return rows[0] || null;
}

// Middleware สำหรับ route ที่ผู้เยี่ยมชมเข้าได้ เช่น อ่านรีวิว
// อ่าน Bearer token จาก Authorization header และแนบข้อมูลบัญชีใน req.user เมื่อ token ถูกต้อง
// หากไม่มี token จะกำหนด req.user เป็น null แล้วให้ route ทำงานต่อ
const optionalUser = asyncRoute(async(req, _res, next) => {
    const match = String(req.get("authorization") || "").match(/^Bearer ([A-Za-z0-9_-]{32,256})$/);
    req.user = match ? await getUserByToken(match[1]) : null;
    next();
});

// Middleware สำหรับ route ที่ต้องยืนยันตัวตน เช่น สร้างรีวิวหรือแก้โปรไฟล์
// ตรวจ Bearer token แล้วแนบผู้ใช้ใน req.user; หากไม่พบหรือหมดอายุ ตอบ 401 และหยุด request
// route ถัดไปจะทำงานเฉพาะเมื่อ req.user มีข้อมูลบัญชีแล้ว
const requireUser = asyncRoute(async(req, res, next) => {
    const match = String(req.get("authorization") || "").match(/^Bearer ([A-Za-z0-9_-]{32,256})$/);
    req.user = match ? await getUserByToken(match[1]) : null;
    if (!req.user) return fail(res, 401, "กรุณาเข้าสู่ระบบก่อน");
    next();
});

// สร้าง session token แบบสุ่มจากข้อมูล 32 bytes
// เข้ารหัสเป็น base64url เพื่อส่งผ่าน header ได้สะดวก; token จริงไม่ถูกบันทึกลงฐานข้อมูล
function issueToken() {
    return crypto.randomBytes(32).toString("base64url");
}

// สร้าง session ให้ userId ที่ระบุ โดยสร้าง token ใหม่และเก็บเฉพาะ SHA-256 hash ลง user_sessions
// กำหนดวันหมดอายุ 30 วัน ตั้ง Cache-Control: no-store แล้วคืน token จริงให้ route ส่ง browser
async function createSession(userId, res) {
    const token = issueToken();
    await pool.execute(
        "INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES (?, ?, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 30 DAY))", [digestToken(token), userId]
    );
    res.set("Cache-Control", "no-store");
    return token;
}

// ตรวจว่า Node.js server ตอบสนองอยู่ โดยไม่ต้องโหลดข้อมูลจากฐานข้อมูล
app.get("/health", (_req, res) => res.json({ success: true, service: "movie-review-platform" }));

// Authentication: each browser tab keeps its own bearer token in sessionStorage.
// คืนสถานะการเข้าสู่ระบบและข้อมูลบัญชีจาก token ของ browser tab ปัจจุบัน
app.get("/api/auth/session", optionalUser, (req, res) => res.json({
    success: true,
    logged_in: Boolean(req.user),
    user_id: req.user ? Number(req.user.id) : null,
    user: req.user || null
}));

// รับ username, email, password และ confirm_password จาก JSON body
// ตรวจรูปแบบ/ความยาวและการยืนยันรหัสผ่าน แล้วค้น users เพื่อป้องกัน username หรือ email ซ้ำ
// hash รหัสผ่านด้วย bcrypt ก่อน INSERT, อ่านข้อมูลบัญชีที่สร้าง และเปิด session ให้ทันที
// สำเร็จตอบ 201 พร้อม user และ session_token; ข้อมูลซ้ำตอบ 409
app.post("/api/auth/register", asyncRoute(async(req, res) => {
    const username = String(req.body.username || "").trim();
    const email = String(req.body.email || "").trim();
    const password = String(req.body.password || "");
    const confirm = String(req.body.confirm_password || "");
    // username ต้องยาว 3–20 ตัว และใช้ได้เฉพาะอักษรอังกฤษ ตัวเลข หรือ underscore
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return fail(res, 422, "ชื่อผู้ใช้ต้องยาว 3–20 ตัว และใช้ได้เฉพาะ a-z, 0-9 หรือ _");
    // email ต้องไม่เกิน 254 ตัวและผ่านรูปแบบอีเมลเบื้องต้น
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(res, 422, "กรุณากรอกอีเมลให้ถูกต้อง");
    // รหัสผ่านต้องมีอย่างน้อย 6 ตัว และมีขนาดไม่เกิน 4 KB
    if (password.length < 6 || Buffer.byteLength(password) > 4096) return fail(res, 422, "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร");
    // ต้องยืนยันรหัสผ่านให้ตรงกันก่อนสร้างบัญชี
    if (password !== confirm) return fail(res, 422, "รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน");
    const [exists] = await pool.execute("SELECT username, email FROM users WHERE username = ? OR email = ? LIMIT 1", [username, email]);
    // หากพบ username/email ซ้ำ ให้ตอบ 409 Conflict และไม่สร้างบัญชี
    if (exists[0]) return fail(res, 409, exists[0].username.toLowerCase() === username.toLowerCase() ? "ชื่อผู้ใช้นี้ถูกใช้แล้ว" : "อีเมลนี้ถูกใช้แล้ว");
    const hash = await bcrypt.hash(password, 12);
    try {
        const [result] = await pool.execute(
            "INSERT INTO users (username, email, password_hash, display_name) VALUES (?, ?, ?, ?)", [username, email, hash, username]
        );
        const [users] = await pool.execute("SELECT id, username, email, display_name, profile_picture, bio, role FROM users WHERE id = ?", [result.insertId]);
        const token = await createSession(result.insertId, res);
        res.status(201).json({ success: true, user: users[0], session_token: token });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") return fail(res, 409, "ชื่อผู้ใช้หรืออีเมลนี้ถูกใช้แล้ว");
        throw error;
    }
}));

// รับ identifier (username หรือ email) และ password จาก JSON body แล้วค้นบัญชีใน users
// รองรับตรวจ hash ทั้ง bcrypt และ scrypt สำหรับบัญชีเดิม โดยไม่ส่ง hash กลับ client
// หากข้อมูลไม่ถูกต้องตอบ 401 ด้วยข้อความกลาง; หากผ่านจะสร้าง session และคืน user/token
app.post("/api/auth/login", asyncRoute(async(req, res) => {
    const identifier = String(req.body.identifier || "").trim();
    const password = String(req.body.password || "");
    if (!identifier || identifier.length > 254 || !password) return fail(res, 422, "กรุณากรอกชื่อผู้ใช้หรืออีเมล และรหัสผ่าน");
    const [rows] = await pool.execute("SELECT id, password_hash FROM users WHERE username = ? OR email = ? LIMIT 1", [identifier, identifier]);
    const user = rows[0];
    let valid = false;
    if (user?.password_hash) {
        if (/^\$2[aby]\$/.test(user.password_hash)) valid = await bcrypt.compare(password, user.password_hash);
        else if (/^scrypt\$/.test(user.password_hash)) {
            const [, salt, expected] = user.password_hash.split("$");
            const actual = await new Promise((resolve, reject) => crypto.scrypt(password, Buffer.from(salt, "hex"), 64, (error, key) => error ? reject(error) : resolve(key.toString("hex"))));
            valid = actual.length === expected.length && crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
        }
    }
    if (!valid) return fail(res, 401, "ชื่อผู้ใช้/อีเมล หรือรหัสผ่านไม่ถูกต้อง");
    const [users] = await pool.execute("SELECT id, username, email, display_name, profile_picture, bio, role FROM users WHERE id = ?", [user.id]);
    res.json({ success: true, user: users[0], session_token: await createSession(user.id, res) });
}));

// อ่าน Bearer token ของ tab ปัจจุบันและลบ hash ที่ตรงกันออกจาก user_sessions
// ตอบ success แม้ไม่มี token เพื่อให้การออกจากระบบเรียกซ้ำได้อย่างปลอดภัย
app.post("/api/auth/logout", optionalUser, asyncRoute(async(req, res) => {
    const match = String(req.get("authorization") || "").match(/^Bearer ([A-Za-z0-9_-]{32,256})$/);
    if (match) await pool.execute("DELETE FROM user_sessions WHERE token_hash = ?", [digestToken(match[1])]);
    res.json({ success: true });
}));

// GET ผ่าน requireUser แล้วคืนโปรไฟล์ของบัญชีปัจจุบัน
// POST รับ display_name, bio และ profile_picture; ตรวจความยาวและรูปแบบ URL ก่อน UPDATE users
// ใช้ req.user.id เป็นเจ้าของแถวเสมอ แล้วอ่านข้อมูลล่าสุดกลับไปตอบ frontend
app.route("/api/auth/profile")
    .get(requireUser, (_req, res) => res.json({ success: true, user: _req.user }))
    .post(requireUser, asyncRoute(async(req, res) => {
        const displayName = String(req.body.display_name || "").trim();
        const bio = String(req.body.bio || "").trim();
        const picture = String(req.body.profile_picture || "").trim();
        // ชื่อที่แสดงต้องไม่ว่างและยาวไม่เกิน 80 ตัวอักษร
    if (!displayName || [...displayName].length > 80) return fail(res, 422, "ชื่อที่แสดงต้องมีความยาว 1–80 ตัวอักษร");
        // จำกัด Bio ไว้ไม่เกิน 1,000 ตัวอักษร
    if ([...bio].length > 1000) return fail(res, 422, "Bio ต้องไม่เกิน 1,000 ตัวอักษร");
        if (picture && (picture.length > 500 || !/^https?:\/\//i.test(picture))) return fail(res, 422, "ลิงก์รูปโปรไฟล์ไม่ถูกต้อง");
        await pool.execute("UPDATE users SET display_name = ?, bio = ?, profile_picture = ? WHERE id = ?", [displayName, bio || null, picture || null, req.user.id]);
        const [users] = await pool.execute("SELECT id, username, email, display_name, profile_picture, bio, role FROM users WHERE id = ?", [req.user.id]);
        res.json({ success: true, user: users[0] });
    }));

// Movies
// รับ page, limit, genre และ q จาก query string; จำกัด limit สูงสุด 50
// สร้างเงื่อนไขค้นหาด้วย placeholder เพื่อค้นชื่อ/คำอธิบายและกรอง genre อย่างปลอดภัย
// query หนึ่งนับจำนวนทั้งหมด อีก query ดึงหน้าปัจจุบันพร้อมคะแนนเฉลี่ยและจำนวนรีวิว
// ตอบ movies พร้อม page, limit และ total
app.get("/api/movies", asyncRoute(async(req, res) => {
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const genre = String(req.query.genre || "").trim();
    const q = String(req.query.q || "").trim();
    const where = [];
    const args = [];
    // ใส่เงื่อนไข genre เฉพาะเมื่อผู้ใช้เลือกแนวหนัง
    if (genre) {
        where.push("m.genre = ?");
        args.push(genre);
    }
    // ค้นคำเดียวกันใน title และ description
    if (q) {
        where.push("(m.title LIKE ? OR m.description LIKE ?)");
        args.push(`%${q}%`, `%${q}%`);
    }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM movies m ${clause}`, args);
    const [movies] = await pool.execute(
        `SELECT m.id, m.title, m.genre, m.release_year, m.poster_url,
                ROUND(AVG(r.rating), 1) AS avg_rating, COUNT(r.id) AS review_count
         FROM movies m LEFT JOIN reviews r ON r.movie_id = m.id ${clause}
         GROUP BY m.id ORDER BY m.created_at DESC, m.id DESC LIMIT ? OFFSET ?`, [...args, limit, (page - 1) * limit]
    );
    res.json({ success: true, page, limit, total: Number(countRows[0].total), movies });
}));

// รับ movie ID จาก URL แล้วค้นตาราง movies พร้อมสรุปคะแนนรีวิว
// ถ้าไม่พบแถวตอบ 404; ถ้าพบคืน object movie ใน JSON
app.get("/api/movies/:id", asyncRoute(async(req, res) => {
    const [rows] = await pool.execute(
        `SELECT m.id, m.title, m.description, m.genre, m.release_year, m.poster_url,
                ROUND(AVG(r.rating), 1) AS avg_rating, COUNT(r.id) AS review_count
         FROM movies m LEFT JOIN reviews r ON r.movie_id = m.id WHERE m.id = ? GROUP BY m.id`, [Number(req.params.id)]
    );
    if (!rows[0]) return fail(res, 404, "Movie not found");
    res.json({ success: true, movie: rows[0] });
}));

// Reviews and their reaction/comment counts
// รับ movie_id, page และ limit; ตรวจว่า movie_id เป็นจำนวนเต็มบวก
// query reviews พร้อมชื่อผู้เขียน จำนวน like/comment และสถานะ liked_by_me
// หลัง query เติม is_mine และแปลง flag เป็น boolean ก่อนส่งรายการกลับ
app.get("/api/reviews", optionalUser, asyncRoute(async(req, res) => {
    const movieId = Number(req.query.movie_id);
    if (!Number.isInteger(movieId) || movieId <= 0) return fail(res, 400, "Invalid movie_id");
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const me = req.user?.id || 0;
    const [reviews] = await pool.execute(
        `SELECT r.id, r.movie_id, r.user_id, r.rating, r.content, r.created_at, r.updated_at,
                COALESCE(u.username, CONCAT('สมาชิก ', r.user_id)) AS username, NULL AS avatar_url,
                (SELECT COUNT(*) FROM likes l WHERE l.review_id = r.id) AS like_count,
                (SELECT COUNT(*) FROM comments c WHERE c.review_id = r.id) AS comment_count,
                EXISTS(SELECT 1 FROM likes l2 WHERE l2.review_id = r.id AND l2.user_id = ?) AS liked_by_me
         FROM reviews r LEFT JOIN users u ON u.id = r.user_id WHERE r.movie_id = ?
         ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?`, [me, movieId, limit, (page - 1) * limit]
    );
    for (const review of reviews) {
        review.is_mine = Boolean(me && Number(review.user_id) === Number(me));
        review.liked_by_me = Boolean(review.liked_by_me);
    }
    res.json({ success: true, page, limit, reviews });
}));

// รับ movie_id, rating และ content; ต้องเป็นหนังที่มีอยู่ คะแนน 1–10 และเนื้อหาไม่ว่าง/ไม่เกิน 5,000 ตัว
// INSERT โดยใช้ user ID จาก session ไม่เชื่อ ID ผู้เขียนจาก client
// ตอบ 201 พร้อม review_id; unique violation ตอบ 409 และ foreign key ผิดตอบ 404
app.post("/api/reviews", requireUser, asyncRoute(async(req, res) => {
    const movieId = Number(req.body.movie_id),
        rating = Number(req.body.rating),
        content = String(req.body.content || "").trim();
    if (!Number.isInteger(movieId) || movieId <= 0) return fail(res, 400, "Invalid movie_id");
    // คะแนนรีวิวต้องเป็นจำนวนเต็มตั้งแต่ 1 ถึง 10
    if (!Number.isInteger(rating) || rating < 1 || rating > 10) return fail(res, 400, "Rating must be 1-10");
    // ไม่บันทึกรีวิวที่ไม่มีเนื้อหา
    if (!content) return fail(res, 400, "Review content is required");
    // จำกัดเนื้อหารีวิวไม่เกิน 5,000 ตัวอักษร
    if ([...content].length > 5000) return fail(res, 400, "Review too long (max 5000)");
    try {
        const [result] = await pool.execute("INSERT INTO reviews (user_id, movie_id, rating, content) VALUES (?, ?, ?, ?)", [req.user.id, movieId, rating, content]);
        res.status(201).json({ success: true, review_id: Number(result.insertId) });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") return fail(res, 409, "You already reviewed this movie");
        if (error.code === "ER_NO_REFERENCED_ROW_2") return fail(res, 404, "Movie not found");
        throw error;
    }
}));

// รับ review ID จาก URL และ rating/content ใหม่จาก body แล้วตรวจรูปแบบทั้งหมด
// UPDATE มีทั้ง id และ user_id จาก session ในเงื่อนไข จึงแก้รีวิวของผู้อื่นไม่ได้
// ถ้าไม่พบแถวที่แก้ ให้ค้นเพิ่มเพื่อแยก 404 (ไม่มีรีวิว) กับ 403 (ไม่ใช่เจ้าของ)
app.patch("/api/reviews/:id", requireUser, asyncRoute(async(req, res) => {
    const id = Number(req.params.id),
        rating = Number(req.body.rating),
        content = String(req.body.content || "").trim();
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(rating) || rating < 1 || rating > 10 || !content || [...content].length > 5000) return fail(res, 400, "ข้อมูลรีวิวไม่ถูกต้อง");
    const [result] = await pool.execute("UPDATE reviews SET rating = ?, content = ? WHERE id = ? AND user_id = ?", [rating, content, id, req.user.id]);
    if (!result.affectedRows) {
        const [rows] = await pool.execute("SELECT user_id FROM reviews WHERE id = ?", [id]);
        if (!rows[0]) return fail(res, 404, "Review not found");
        return fail(res, 403, "Forbidden: not your review");
    }
    res.json({ success: true });
}));

// รับ review ID จาก URL และลบด้วยเงื่อนไข id พร้อม user_id จาก session
// หากลบไม่ได้ ตรวจว่ารายการไม่มีอยู่ (404) หรือเป็นของคนอื่น (403)
app.delete("/api/reviews/:id", requireUser, asyncRoute(async(req, res) => {
    const id = Number(req.params.id);
    const [result] = await pool.execute("DELETE FROM reviews WHERE id = ? AND user_id = ?", [id, req.user.id]);
    if (!result.affectedRows) {
        const [rows] = await pool.execute("SELECT id FROM reviews WHERE id = ?", [id]);
        return fail(res, rows[0] ? 403 : 404, rows[0] ? "Forbidden: not your review" : "Review not found");
    }
    res.json({ success: true });
}));

// GET อ่านจำนวน like และตรวจว่าผู้ใช้ปัจจุบันกดไว้หรือยัง; ผู้เยี่ยมชมอ่านจำนวนได้
// POST ต้อง login ตรวจว่ารีวิวมีอยู่ แล้วลบ like เดิมหรือเพิ่มรายการใหม่
// ทั้งสอง method ตอบจำนวนล่าสุดและสถานะ liked กลับไป
app.route("/api/reviews/:id/like")
    .get(optionalUser, asyncRoute(async(req, res) => {
        const reviewId = Number(req.params.id);
        const [
            [countRows],
            [likedRows]
        ] = await Promise.all([
            pool.execute("SELECT COUNT(*) AS n FROM likes WHERE review_id = ?", [reviewId]),
            req.user ? pool.execute("SELECT 1 AS liked FROM likes WHERE review_id = ? AND user_id = ? LIMIT 1", [reviewId, req.user.id]) : Promise.resolve([
                []
            ])
        ]);
        res.json({ success: true, like_count: Number(countRows[0].n), liked: Boolean(likedRows[0]) });
    }))
    .post(requireUser, asyncRoute(async(req, res) => {
        const reviewId = Number(req.params.id);
        const [reviews] = await pool.execute("SELECT id FROM reviews WHERE id = ?", [reviewId]);
        if (!reviews[0]) return fail(res, 404, "Review not found");
        const [existing] = await pool.execute("SELECT id FROM likes WHERE user_id = ? AND review_id = ?", [req.user.id, reviewId]);
        if (existing[0]) await pool.execute("DELETE FROM likes WHERE id = ?", [existing[0].id]);
        else await pool.execute("INSERT IGNORE INTO likes (user_id, review_id) VALUES (?, ?)", [req.user.id, reviewId]);
        const [
            [countRows],
            [likedRows]
        ] = await Promise.all([
            pool.execute("SELECT COUNT(*) AS n FROM likes WHERE review_id = ?", [reviewId]),
            pool.execute("SELECT id FROM likes WHERE user_id = ? AND review_id = ?", [req.user.id, reviewId])
        ]);
        res.json({ success: true, like_count: Number(countRows[0].n), liked: Boolean(likedRows[0]) });
    }));

// รับ review_id, page และ limit; ตรวจ review_id ก่อน query
// JOIN users เพื่อแนบ username เรียง created_at จากเก่าไปใหม่ และตอบรายการ comments
app.get("/api/comments", asyncRoute(async(req, res) => {
    const reviewId = Number(req.query.review_id);
    if (!Number.isInteger(reviewId) || reviewId <= 0) return fail(res, 400, "Invalid review_id");
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const [comments] = await pool.execute(
        `SELECT c.id, c.review_id, c.user_id, c.content, c.created_at,
                COALESCE(u.username, CONCAT('สมาชิก ', c.user_id)) AS username, NULL AS avatar_url
         FROM comments c LEFT JOIN users u ON u.id = c.user_id WHERE c.review_id = ?
         ORDER BY c.created_at ASC, c.id ASC LIMIT ? OFFSET ?`, [reviewId, limit, (page - 1) * limit]
    );
    res.json({ success: true, page, comments });
}));

// รับ review_id และ content จาก body; ตรวจ ID, ข้อความว่าง และความยาวไม่เกิน 1,000 ตัว
// INSERT โดยใช้ user ID จาก session; ถ้า foreign key ไม่พบรีวิวตอบ 404
// สำเร็จตอบ 201 พร้อม comment_id
app.post("/api/comments", requireUser, asyncRoute(async(req, res) => {
    const reviewId = Number(req.body.review_id),
        content = String(req.body.content || "").trim();
    if (!Number.isInteger(reviewId) || reviewId <= 0) return fail(res, 400, "Invalid review_id");
    // ปฏิเสธความคิดเห็นที่ว่างหลังตัดช่องว่างหัวท้าย
    if (!content) return fail(res, 400, "Comment is empty");
    // จำกัดความคิดเห็นไม่เกิน 1,000 ตัวอักษร
    if ([...content].length > 1000) return fail(res, 400, "Comment too long (max 1000)");
    try {
        const [result] = await pool.execute("INSERT INTO comments (user_id, review_id, content) VALUES (?, ?, ?)", [req.user.id, reviewId, content]);
        res.status(201).json({ success: true, comment_id: Number(result.insertId) });
    } catch (error) {
        if (error.code === "ER_NO_REFERENCED_ROW_2") return fail(res, 404, "Review not found");
        throw error;
    }
}));

// Socket.IO live chat uses the same Node.js account sessions as the HTTP API.
// ผูก Express เข้ากับ HTTP server เดียวกับที่ Socket.IO ใช้
const httpServer = require("node:http").createServer(app);
// เปิด Socket.IO สำหรับ Live Chat และจำกัด origin ให้เป็น localhost ของโปรเจกต์
const io = new Server(httpServer, {
    cors: {
        origin: (origin, callback) => callback(null, !origin || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)),
        methods: ["GET", "POST"]
    }
});
// หากพอร์ตถูกใช้ ให้ลองพอร์ตถัดไป; หากเปิด server ไม่ได้ให้ปิด pool และจบโปรแกรม
httpServer.on("error", error => {
    if (error.code === "EADDRINUSE" && activePort < port + 10) {
        const previousPort = activePort;
        activePort += 1;
        console.log(`พอร์ต ${previousPort} ถูกใช้งานอยู่ กำลังลองพอร์ต ${activePort}...`);
        setTimeout(() => httpServer.listen(activePort, host), 100);
        return;
    }
    console.error("เปิดเว็บไม่สำเร็จ:", error.message);
    pool.end().finally(() => process.exit(1));
});
// Middleware ยืนยันตัวตนของ Socket.IO ตอน handshake โดยอ่าน token จาก socket.handshake.auth
// หาก token ใช้ไม่ได้จะปฏิเสธการเชื่อมต่อ; หากผ่านจะเก็บ user ID/username และตัวนับ rate limit ใน socket.data
io.use(async(socket, next) => {
    try {
        const user = await getUserByToken(socket.handshake.auth?.token);
        if (!user) return next(new Error("กรุณาเข้าสู่ระบบก่อนใช้แชต"));
        socket.data.user = { id: Number(user.id), username: user.username };
        socket.data.sentAt = [];
        next();
    } catch (error) { next(new Error("ตรวจสอบบัญชีไม่สำเร็จ")); }
});

// query ตาราง messages ของห้อง global โดยเลือก 50 ข้อความล่าสุด
// JOIN users เพื่อแนบชื่อผู้ส่ง แล้วเรียงผลจากเก่าไปใหม่ก่อนคืนให้ผู้เรียก
async function recentMessages() {
    const [rows] = await pool.execute(
        `SELECT m.id, m.room_id, m.sender_id, m.content, m.created_at,
                COALESCE(u.username, 'สมาชิกที่ลบบัญชี') AS username
         FROM (SELECT id, room_id, sender_id, content, created_at FROM messages WHERE room_id = 'global' ORDER BY id DESC LIMIT 50) m
         LEFT JOIN users u ON u.id = m.sender_id ORDER BY m.id ASC`
    );
    return rows;
}

// เมื่อ client เชื่อมต่อ ให้เข้าห้อง global แล้วส่งประวัติผ่าน event chat:history
// handler chat:send ตรวจข้อความและ rate limit, ตรวจ session ซ้ำ, บันทึก MySQL และ broadcast chat:message
io.on("connection", socket => {
    socket.join("global");
    recentMessages().then(messages => socket.emit("chat:history", messages)).catch(error => console.error("โหลดประวัติแชตไม่สำเร็จ:", error.message));
    // รับข้อความแชต ตรวจความยาวและ rate limit ตรวจ session ซ้ำ บันทึก MySQL แล้วกระจายให้สมาชิกห้อง
    socket.on("chat:send", async(payload, acknowledge) => {
        const reply = typeof acknowledge === "function" ? acknowledge : () => {};
        const content = typeof payload?.content === "string" ? payload.content.trim() : "";
        // ไม่ส่งหรือบันทึกข้อความแชตที่ว่าง
        if (!content) return reply({ success: false, error: "กรุณาพิมพ์ข้อความก่อนส่ง" });
        // จำกัดข้อความแชตไม่เกิน 2,000 ตัวอักษร
        if ([...content].length > 2000) return reply({ success: false, error: "ข้อความยาวเกิน 2,000 ตัวอักษร" });
        const now = Date.now();
        socket.data.sentAt = socket.data.sentAt.filter(time => now - time < 10000);
        // จำกัดไม่เกิน 8 ข้อความต่อ 10 วินาทีใน socket นี้
        if (socket.data.sentAt.length >= 8) return reply({ success: false, error: "ส่งข้อความเร็วเกินไป กรุณารอสักครู่" });
        try {
            if (!(await getUserByToken(socket.handshake.auth?.token))) { reply({ success: false, error: "Session หมดอายุ กรุณาเข้าสู่ระบบใหม่" }); return socket.disconnect(true); }
            socket.data.sentAt.push(now);
            const [result] = await pool.execute("INSERT INTO messages (room_id, sender_id, content) VALUES ('global', ?, ?)", [socket.data.user.id, content]);
            const [rows] = await pool.execute(
                `SELECT m.id, m.room_id, m.sender_id, m.content, m.created_at, u.username
                 FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.id = ?`, [result.insertId]
            );
            io.to("global").emit("chat:message", rows[0]);
            reply({ success: true, id: Number(result.insertId) });
        } catch (error) {
            console.error("ส่งข้อความแชตไม่สำเร็จ:", error.message);
            reply({ success: false, error: "ส่งข้อความไม่สำเร็จ กรุณาลองอีกครั้ง" });
        }
    });
});

// ให้ Express ส่งไฟล์ HTML, CSS และ JavaScript ของ Frontend
app.use(express.static(frontendRoot));
// ตอบ 404 แบบ JSON เมื่อเรียก API path ที่ไม่มีในระบบ
app.use("/api", (_req, res) => fail(res, 404, "ไม่พบ API ที่เรียก"));
// error middleware รับ error จาก route/middleware และบันทึกรายละเอียดใน terminal
// ถ้าส่ง response ไปแล้วจะหยุด; JSON ผิดรูปแบบตอบ 400; error อื่นตอบ 500 โดยไม่เปิดเผยรายละเอียดภายใน
app.use((error, _req, res, _next) => {
    console.error("Request failed:", error.message);
    if (res.headersSent) return;
    if (error instanceof SyntaxError && "body" in error) return fail(res, 400, "ข้อมูล JSON ไม่ถูกต้อง");
    fail(res, 500, "ระบบขัดข้อง กรุณาลองใหม่อีกครั้ง");
});

// ลำดับเริ่มระบบ: query SELECT 1 เพื่อเช็ก MySQL, สร้าง user_sessions หากยังไม่มี แล้วเรียก listen
// เมื่อเปิดสำเร็จแสดง URL จริง และเปิด browser บน Windows เว้นแต่ตั้ง OPEN_BROWSER=false
async function start() {
    await pool.query("SELECT 1");
    await pool.query(`CREATE TABLE IF NOT EXISTS user_sessions (
        token_hash CHAR(64) NOT NULL PRIMARY KEY,
        user_id INT NOT NULL,
        expires_at DATETIME NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_user_sessions_user (user_id),
        KEY idx_user_sessions_expiry (expires_at),
        CONSTRAINT fk_user_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    httpServer.listen(port, host, () => {
        const url = `http://${host}:${activePort}/`;
        console.log(`เว็บ คนรัก Review หนัง พร้อมใช้งาน: ${url}`);
        console.log("API, บัญชีผู้ใช้ และ Live Chat ทำงานผ่าน Node.js แล้ว");
        if (process.env.OPEN_BROWSER !== "false" && process.platform === "win32") {
            const browser = spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore", windowsHide: true });
            browser.unref();
        }
    });
}

// หากขั้นตอนเริ่มต้นล้มเหลว ให้แสดงสาเหตุ กำหนด exit code เป็น 1 และปิด pool
// กรณี ECONNREFUSED แสดงคำแนะนำให้เปิด MySQL ก่อน
start().catch(error => {
    console.error("เริ่มเว็บไม่สำเร็จ:", error.code === "ECONNREFUSED" ? "เชื่อมต่อ MySQL ไม่ได้ กรุณาเปิด MySQL ใน XAMPP" : error.message);
    process.exitCode = 1;
    pool.end().catch(() => {});
});

// ฟัง SIGINT (Ctrl+C) และ SIGTERM; ปิด socket ก่อน แล้วปิด MySQL pool
// เมื่อปิด pool เสร็จจึงจบ process ด้วย exit code 0
for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
        io.close();
        pool.end().finally(() => process.exit(0));
    });
}