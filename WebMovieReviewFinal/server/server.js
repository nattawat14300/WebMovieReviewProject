const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const express = require("express");
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const { Server } = require("socket.io");

// อ่านค่าตั้งค่ารูปแบบ KEY=VALUE จากไฟล์ server/.env เข้า process.env โดยไม่เขียนทับค่าที่กำหนดจากระบบ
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
// สร้าง pool การเชื่อมต่อ MySQL เพื่อให้คำขอหลายรายการใช้การเชื่อมต่อร่วมกันได้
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

// ครอบ route แบบ async เพื่อส่ง error ที่เกิดขึ้นต่อไปยัง error middleware ของ Express
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
// ส่งคำตอบ error เป็น JSON รูปแบบเดียวกันให้ทุก API
const fail = (res, status, error) => res.status(status).json({ success: false, error });
// แปลง session token เป็น SHA-256 ก่อนเก็บในฐานข้อมูล เพื่อไม่เก็บ token จริง
const digestToken = token => crypto.createHash("sha256").update(token).digest("hex");

// ตรวจ token กับตาราง user_sessions และคืนข้อมูลผู้ใช้เมื่อ token ยังไม่หมดอายุ
async function getUserByToken(token) {
    if (typeof token !== "string" || token.length < 32 || token.length > 256) return null;
    const [rows] = await pool.execute(
        `SELECT u.id, u.username, u.email, u.display_name, u.profile_picture, u.bio, u.role
         FROM user_sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > CURRENT_TIMESTAMP LIMIT 1`, [digestToken(token)]
    );
    return rows[0] || null;
}

// Middleware สำหรับ route ที่เปิดให้ผู้ใช้ทั่วไปเข้าได้ แต่แนบ req.user หากมี token ที่ถูกต้อง
const optionalUser = asyncRoute(async(req, _res, next) => {
    const match = String(req.get("authorization") || "").match(/^Bearer ([A-Za-z0-9_-]{32,256})$/);
    req.user = match ? await getUserByToken(match[1]) : null;
    next();
});

// Middleware ป้องกัน route ที่ต้องเข้าสู่ระบบ หากไม่มี session ที่ถูกต้องจะตอบ HTTP 401
const requireUser = asyncRoute(async(req, res, next) => {
    const match = String(req.get("authorization") || "").match(/^Bearer ([A-Za-z0-9_-]{32,256})$/);
    req.user = match ? await getUserByToken(match[1]) : null;
    if (!req.user) return fail(res, 401, "กรุณาเข้าสู่ระบบก่อน");
    next();
});

// สุ่ม token สำหรับ session ใหม่ โดยส่ง token จริงให้ browser เพียงครั้งเดียว
function issueToken() {
    return crypto.randomBytes(32).toString("base64url");
}

// บันทึก hash ของ token พร้อมวันหมดอายุ 30 วัน แล้วคืน token จริงให้ผู้ใช้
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

// สมัครบัญชีใหม่: ตรวจข้อมูล ป้องกันบัญชีซ้ำ เข้ารหัสรหัสผ่าน และสร้าง session
app.post("/api/auth/register", asyncRoute(async(req, res) => {
    const username = String(req.body.username || "").trim();
    const email = String(req.body.email || "").trim();
    const password = String(req.body.password || "");
    const confirm = String(req.body.confirm_password || "");
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return fail(res, 422, "ชื่อผู้ใช้ต้องยาว 3–20 ตัว และใช้ได้เฉพาะ a-z, 0-9 หรือ _");
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(res, 422, "กรุณากรอกอีเมลให้ถูกต้อง");
    if (password.length < 6 || Buffer.byteLength(password) > 4096) return fail(res, 422, "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร");
    if (password !== confirm) return fail(res, 422, "รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน");
    const [exists] = await pool.execute("SELECT username, email FROM users WHERE username = ? OR email = ? LIMIT 1", [username, email]);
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

// เข้าสู่ระบบด้วย username หรือ email และตรวจรหัสผ่านที่เข้ารหัสไว้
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

// ออกจากระบบโดยลบ session token ปัจจุบันออกจากฐานข้อมูล
app.post("/api/auth/logout", optionalUser, asyncRoute(async(req, res) => {
    const match = String(req.get("authorization") || "").match(/^Bearer ([A-Za-z0-9_-]{32,256})$/);
    if (match) await pool.execute("DELETE FROM user_sessions WHERE token_hash = ?", [digestToken(match[1])]);
    res.json({ success: true });
}));

// GET คืนโปรไฟล์ของผู้ใช้ที่เข้าสู่ระบบ และ POST ใช้ปรับชื่อ Bio และรูปโปรไฟล์
app.route("/api/auth/profile")
    .get(requireUser, (_req, res) => res.json({ success: true, user: _req.user }))
    .post(requireUser, asyncRoute(async(req, res) => {
        const displayName = String(req.body.display_name || "").trim();
        const bio = String(req.body.bio || "").trim();
        const picture = String(req.body.profile_picture || "").trim();
        if (!displayName || [...displayName].length > 80) return fail(res, 422, "ชื่อที่แสดงต้องมีความยาว 1–80 ตัวอักษร");
        if ([...bio].length > 1000) return fail(res, 422, "Bio ต้องไม่เกิน 1,000 ตัวอักษร");
        if (picture && (picture.length > 500 || !/^https?:\/\//i.test(picture))) return fail(res, 422, "ลิงก์รูปโปรไฟล์ไม่ถูกต้อง");
        await pool.execute("UPDATE users SET display_name = ?, bio = ?, profile_picture = ? WHERE id = ?", [displayName, bio || null, picture || null, req.user.id]);
        const [users] = await pool.execute("SELECT id, username, email, display_name, profile_picture, bio, role FROM users WHERE id = ?", [req.user.id]);
        res.json({ success: true, user: users[0] });
    }));

// Movies
// ดึงรายการหนังแบบแบ่งหน้า พร้อมค้นหาตามแนวหนังหรือคำค้น และสรุปคะแนนรีวิว
app.get("/api/movies", asyncRoute(async(req, res) => {
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const genre = String(req.query.genre || "").trim();
    const q = String(req.query.q || "").trim();
    const where = [];
    const args = [];
    if (genre) {
        where.push("m.genre = ?");
        args.push(genre);
    }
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

// ดึงรายละเอียดหนังหนึ่งเรื่อง พร้อมคะแนนเฉลี่ยและจำนวนรีวิว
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
// ดึงรีวิวของหนังเรื่องหนึ่ง พร้อมจำนวน like/comment และสถานะของผู้ใช้ปัจจุบัน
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

// เพิ่มรีวิวใหม่โดยผู้ใช้ที่เข้าสู่ระบบ และตรวจว่าหนังกับคะแนนถูกต้อง
app.post("/api/reviews", requireUser, asyncRoute(async(req, res) => {
    const movieId = Number(req.body.movie_id),
        rating = Number(req.body.rating),
        content = String(req.body.content || "").trim();
    if (!Number.isInteger(movieId) || movieId <= 0) return fail(res, 400, "Invalid movie_id");
    if (!Number.isInteger(rating) || rating < 1 || rating > 10) return fail(res, 400, "Rating must be 1-10");
    if (!content) return fail(res, 400, "Review content is required");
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

// แก้ไขคะแนนและเนื้อหารีวิว โดยอนุญาตเฉพาะเจ้าของรีวิว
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

// ลบรีวิวของผู้ใช้ปัจจุบันเท่านั้น
app.delete("/api/reviews/:id", requireUser, asyncRoute(async(req, res) => {
    const id = Number(req.params.id);
    const [result] = await pool.execute("DELETE FROM reviews WHERE id = ? AND user_id = ?", [id, req.user.id]);
    if (!result.affectedRows) {
        const [rows] = await pool.execute("SELECT id FROM reviews WHERE id = ?", [id]);
        return fail(res, rows[0] ? 403 : 404, rows[0] ? "Forbidden: not your review" : "Review not found");
    }
    res.json({ success: true });
}));

// GET อ่านสถานะ like; POST สลับสถานะ like ของผู้ใช้สำหรับรีวิวที่ระบุ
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

// ดึงความคิดเห็นของรีวิวตามลำดับเวลา พร้อมแบ่งหน้า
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

// เพิ่มความคิดเห็นใหม่ในรีวิว โดยผู้ใช้ต้องเข้าสู่ระบบ
app.post("/api/comments", requireUser, asyncRoute(async(req, res) => {
    const reviewId = Number(req.body.review_id),
        content = String(req.body.content || "").trim();
    if (!Number.isInteger(reviewId) || reviewId <= 0) return fail(res, 400, "Invalid review_id");
    if (!content) return fail(res, 400, "Comment is empty");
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
// ตรวจ session token ตอนเชื่อมต่อ Socket.IO และเก็บข้อมูลผู้ใช้ไว้ใน socket.data
 io.use(async(socket, next) => {
    try {
        const user = await getUserByToken(socket.handshake.auth?.token);
        if (!user) return next(new Error("กรุณาเข้าสู่ระบบก่อนใช้แชต"));
        socket.data.user = { id: Number(user.id), username: user.username };
        socket.data.sentAt = [];
        next();
    } catch (error) { next(new Error("ตรวจสอบบัญชีไม่สำเร็จ")); }
});

// โหลดข้อความล่าสุดไม่เกิน 50 ข้อความของห้อง global เพื่อส่งให้ผู้ใช้ที่เพิ่งเชื่อมต่อ
async function recentMessages() {
    const [rows] = await pool.execute(
        `SELECT m.id, m.room_id, m.sender_id, m.content, m.created_at,
                COALESCE(u.username, 'สมาชิกที่ลบบัญชี') AS username
         FROM (SELECT id, room_id, sender_id, content, created_at FROM messages WHERE room_id = 'global' ORDER BY id DESC LIMIT 50) m
         LEFT JOIN users u ON u.id = m.sender_id ORDER BY m.id ASC`
    );
    return rows;
}

// จัดการการเชื่อมต่อแชตใหม่: เข้าห้อง global และส่งประวัติข้อความ
io.on("connection", socket => {
    socket.join("global");
    recentMessages().then(messages => socket.emit("chat:history", messages)).catch(error => console.error("โหลดประวัติแชตไม่สำเร็จ:", error.message));
    // รับข้อความแชต ตรวจความยาวและ rate limit ตรวจ session ซ้ำ บันทึก MySQL แล้วกระจายให้สมาชิกห้อง
    socket.on("chat:send", async(payload, acknowledge) => {
        const reply = typeof acknowledge === "function" ? acknowledge : () => {};
        const content = typeof payload?.content === "string" ? payload.content.trim() : "";
        if (!content) return reply({ success: false, error: "กรุณาพิมพ์ข้อความก่อนส่ง" });
        if ([...content].length > 2000) return reply({ success: false, error: "ข้อความยาวเกิน 2,000 ตัวอักษร" });
        const now = Date.now();
        socket.data.sentAt = socket.data.sentAt.filter(time => now - time < 10000);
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
// จัดการ error ที่หลุดมาจาก middleware หรือ route แล้วตอบข้อความปลอดภัยให้ client
app.use((error, _req, res, _next) => {
    console.error("Request failed:", error.message);
    if (res.headersSent) return;
    if (error instanceof SyntaxError && "body" in error) return fail(res, 400, "ข้อมูล JSON ไม่ถูกต้อง");
    fail(res, 500, "ระบบขัดข้อง กรุณาลองใหม่อีกครั้ง");
});

// ตรวจการเชื่อมต่อ MySQL สร้างตาราง session หากยังไม่มี แล้วเริ่มรับคำขอ HTTP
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

// จัดการกรณีเริ่ม server ไม่สำเร็จ เช่น เชื่อม MySQL ไม่ได้
start().catch(error => {
    console.error("เริ่มเว็บไม่สำเร็จ:", error.code === "ECONNREFUSED" ? "เชื่อมต่อ MySQL ไม่ได้ กรุณาเปิด MySQL ใน XAMPP" : error.message);
    process.exitCode = 1;
    pool.end().catch(() => {});
});

// ปิด Socket.IO และ MySQL pool อย่างเรียบร้อยเมื่อผู้ใช้หยุดโปรแกรมหรือระบบส่งสัญญาณปิด
for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
        io.close();
        pool.end().finally(() => process.exit(0));
    });
}