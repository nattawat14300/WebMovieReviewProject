
/* api.js – เชื่อม Frontend กับ PHP Backend */

const API_BASE = "../Backend";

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

    // Movies
    movies: () => apiRequest("movies/get_movies.php?limit=50"),

    movie: (id) => apiRequest(
        `movies/get_movie_detail.php?id=${encodeURIComponent(id)}`
    ),

    // Reviews
    reviews: (movieId) => apiRequest(
        `reviews/get_reviews.php?movie_id=${encodeURIComponent(movieId)}&page=1&limit=50`
    ),

    createReview: (body) => apiRequest("reviews/create_review.php", {
        method: "POST",
        body: JSON.stringify(body)
    }),

    editReview: (body) => apiRequest("reviews/edit_review.php", {
        method: "POST",
        body: JSON.stringify(body)
    }),

    deleteReview: (reviewId) => apiRequest("reviews/delete_review.php", {
        method: "POST",
        body: JSON.stringify({
            review_id: Number(reviewId)
        })
    }),

    // Likes
    toggleLike: (reviewId) => apiRequest("api/like.php", {
        method: "POST",
        body: JSON.stringify({
            review_id: Number(reviewId)
        })
    }),

    // Comments
    comments: (reviewId) => apiRequest(
        `api/comment.php?review_id=${encodeURIComponent(reviewId)}&page=1&limit=100`
    ),

    addComment: (reviewId, content) => apiRequest("api/comment.php", {
        method: "POST",
        body: JSON.stringify({
            review_id: Number(reviewId),
            content
        })
    }),

    // Chat
    messages: (afterId = 0) => apiRequest(
        `api/get_messages.php?room_id=global&after_id=${afterId}&limit=50`
    ),

    sendMessage: (content) => apiRequest("api/send_message.php", {
        method: "POST",
        body: JSON.stringify({
            room_id: "global",
            content
        })
    }),

    // Session จากระบบสมาชิก
    session: () => apiRequest("api/session.php"),
    register: (body) => authRequest("api/register.php", body),
    login: (body) => authRequest("api/login.php", body),
    logout: async () => {
        const result = await apiRequest("api/logout.php", {
            method: "POST",
            body: JSON.stringify({})
        });
        sessionStorage.removeItem("auth_token");
        return result;
    },
    updateProfile: (body) => apiRequest("api/profile.php", {
        method: "POST",
        body: JSON.stringify(body)
    })
};
