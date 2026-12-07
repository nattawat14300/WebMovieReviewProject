// /เชื่อมต่อ Backend / Node.js API เพื่อรับส่งข้อมูล/

const API_BASE = "/api";
const CHAT_SOCKET_URL = location.origin;

async function apiRequest(path, options = {}) { //สามารถรอการตอบกลับจาก Server โดยไม่ต้องหยุดการทำงานของ JavaScript ทั้งเว็บไซต์ ส่วน await ใช้รอผลของคำสั่งที่ต้องใช้เวลา เช่น การส่ง Request ไปยัง Server
    const token = sessionStorage.getItem("auth_token");
    //ดึง Token ที่บันทึกไว้หลังจาก Login สำเร็จ Token ใช้ยืนยันว่าผู้ใช้งานเป็นใคร
    const response = await fetch(`${API_BASE}/${path}`, {
        // fetch() เป็นคำสั่งของ JavaScript ที่ใช้ติดต่อกับ URL หรือ Server
        credentials: "omit",
        headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(options.headers || {})
        },
        ...options
    });

    const data = await response.json().catch(() => ({ //เมื่อ Server ส่งข้อมูลกลับมา JavaScript จะแปลง JSON ให้เป็น JavaScript Object เพื่อนำไปใช้ต่อ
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
    get: (path) => apiRequest(path),

    post: (path, body) => apiRequest(path, {
        method: "POST",
        body: JSON.stringify(body)
    }),
    //ดึงรายระเอียดต่างๆใน database
    // Movies
    movies: () => apiRequest("movies?limit=50"),

    movie: (id) => apiRequest(`movies/${encodeURIComponent(id)}`),

    // Reviews
    reviews: (movieId) => apiRequest(
        `reviews?movie_id=${encodeURIComponent(movieId)}&page=1&limit=50`
    ),

    createReview: (body) => apiRequest("reviews", {
        method: "POST",
        body: JSON.stringify(body)
    }),

    editReview: (body) => apiRequest(`reviews/${encodeURIComponent(body.review_id)}`, {
        method: "PATCH",
        body: JSON.stringify({ rating: body.rating, content: body.content })
    }),

    deleteReview: (reviewId) => apiRequest(`reviews/${encodeURIComponent(reviewId)}`, { method: "DELETE" }),

    // Likes
    toggleLike: (reviewId) => apiRequest(`reviews/${encodeURIComponent(reviewId)}/like`, {
        method: "POST",
        body: JSON.stringify({})
    }),

    // Comments
    comments: (reviewId) => apiRequest(
        `comments?review_id=${encodeURIComponent(reviewId)}&page=1&limit=100`
    ),

    addComment: (reviewId, content) => apiRequest("comments", {
        method: "POST",
        body: JSON.stringify({
            review_id: Number(reviewId),
            content
        })
    }),

    // Session จากระบบสมาชิก
    session: () => apiRequest("auth/session"),
    register: (body) => authRequest("auth/register", body),
    login: (body) => authRequest("auth/login", body),
    logout: async() => {
        const result = await apiRequest("auth/logout", {
            method: "POST",
            body: JSON.stringify({})
        });
        sessionStorage.removeItem("auth_token");
        return result;
    },
    updateProfile: (body) => apiRequest("auth/profile", {
        method: "POST",
        body: JSON.stringify(body)
    })
};