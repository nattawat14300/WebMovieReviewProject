
/* api.js – รวมการสื่อสารระหว่างหน้าเว็บกับ Node.js REST API */

// ใช้ relative path เพื่อให้หน้าเว็บและ API ติดต่อกันผ่าน origin เดียวกัน.
const API_BASE = "/api";
// Socket.IO ใช้ origin เดียวกับเว็บ ไม่ต้องกำหนด host แยก.
const CHAT_SOCKET_URL = location.origin;

// ส่ง HTTP request, แนบ token ถ้ามี, อ่าน JSON และแปลง HTTP error เป็น JavaScript Error.
async function apiRequest(path, options = {}) {
    const token = sessionStorage.getItem("auth_token");
    const response = await fetch(`${API_BASE}/${path}`, {
        // Auth is carried in sessionStorage per tab, not the shared browser cookie.
        credentials: "omit",
        headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(options.headers || {})
        },
        ...options
    });

    const data = await response.json().catch(() => ({
        success: false,
        error: "Invalid server response"
    }));

    if (!response.ok || data.success === false) {
        const error = new Error(data.error || `HTTP ${response.status}`);
        error.status = response.status;
        throw error;
    }

    return data;
}

// เรียก endpoint สมัคร/ล็อกอิน และเก็บ token ที่ server ส่งกลับในแท็บนี้.
async function authRequest(path, body) {
    const result = await apiRequest(path, {
        method: "POST",
        body: JSON.stringify(body)
    });
    if (result.session_token) {
        sessionStorage.setItem("auth_token", result.session_token);
    }
    return result;
}

const API = {
    // เรียก API ตาม method ที่ระบุ โดยผู้เรียกกำหนด path เอง.
    get: (path) => apiRequest(path),

    // ส่งข้อมูล JSON แบบ POST ไปยัง path ที่กำหนด.
    post: (path, body) => apiRequest(path, {
        method: "POST",
        body: JSON.stringify(body)
    }),

    // โหลดรายการหนังสูงสุด 50 เรื่องสำหรับหน้าเว็บ.
    movies: () => apiRequest("movies?limit=50"),

    // โหลดรายละเอียดหนังหนึ่งเรื่องตาม ID.
    movie: (id) => apiRequest(`movies/${encodeURIComponent(id)}`),

    // โหลดรีวิวของหนังหนึ่งเรื่องพร้อมแบ่งหน้า.
    reviews: (movieId) => apiRequest(
        `reviews?movie_id=${encodeURIComponent(movieId)}&page=1&limit=50`
    ),

    // สร้างรีวิวใหม่จาก object ที่มี movie_id, rating และ content.
    createReview: (body) => apiRequest("reviews", {
        method: "POST",
        body: JSON.stringify(body)
    }),

    // แก้คะแนนและเนื้อหารีวิวที่ผู้ใช้เป็นเจ้าของ.
    editReview: (body) => apiRequest(`reviews/${encodeURIComponent(body.review_id)}`, {
        method: "PATCH",
        body: JSON.stringify({ rating: body.rating, content: body.content })
    }),

    // ลบรีวิวตาม ID; server เป็นผู้ตรวจสิทธิ์เจ้าของรีวิว.
    deleteReview: (reviewId) => apiRequest(`reviews/${encodeURIComponent(reviewId)}`, { method: "DELETE" }),

    // สลับสถานะถูกใจของรีวิว (กดซ้ำเพื่อนำ like ออก).
    toggleLike: (reviewId) => apiRequest(`reviews/${encodeURIComponent(reviewId)}/like`, {
        method: "POST",
        body: JSON.stringify({})
    }),

    // โหลดความคิดเห็นของรีวิวที่ระบุ.
    comments: (reviewId) => apiRequest(
        `comments?review_id=${encodeURIComponent(reviewId)}&page=1&limit=100`
    ),

    // เพิ่มความคิดเห็นใหม่ใต้รีวิวที่ระบุ.
    addComment: (reviewId, content) => apiRequest("comments", {
        method: "POST",
        body: JSON.stringify({
            review_id: Number(reviewId),
            content
        })
    }),

    // ตรวจว่าตอนนี้แท็บนี้มี session ผู้ใช้ที่ยังใช้งานได้หรือไม่.
    session: () => apiRequest("auth/session"),
    // สมัครบัญชีใหม่และเก็บ token เมื่อสมัครสำเร็จ.
    register: (body) => authRequest("auth/register", body),
    // เข้าสู่ระบบด้วยชื่อผู้ใช้/อีเมลและรหัสผ่าน.
    login: (body) => authRequest("auth/login", body),
    // ลบ session ฝั่ง server แล้วลบ token ออกจาก sessionStorage ของแท็บ.
    logout: async () => {
        const result = await apiRequest("auth/logout", {
            method: "POST",
            body: JSON.stringify({})
        });
        sessionStorage.removeItem("auth_token");
        return result;
    },
    // บันทึกข้อมูลโปรไฟล์ของผู้ใช้ที่เข้าสู่ระบบ.
    updateProfile: (body) => apiRequest("auth/profile", {
        method: "POST",
        body: JSON.stringify(body)
    })
};
