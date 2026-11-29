<?php
// index.php — หน้ารวม endpoint ของคนที่ 3 (ใช้เช็กว่า server ทำงานอยู่)
require_once __DIR__ . '/database/helpers.php';

json_response([
    'success' => true,
    'name'    => 'Movie Review API (Movie & Social Backend)',
    'endpoints' => [
        'GET  /movies/get_movies.php?page=&limit=&genre=',
        'GET  /movies/get_movie_detail.php?id=',
        'GET  /movies/search_movie.php?q=&genre=',
        'POST /reviews/create_review.php {movie_id, rating, content}',
        'GET  /reviews/get_reviews.php?movie_id=',
        'POST /reviews/edit_review.php {review_id, rating, content}',
        'POST /reviews/delete_review.php {review_id}',
        'POST /api/like.php {review_id}  (toggle)',
        'GET  /api/like.php?review_id=',
        'POST /api/comment.php {review_id, content}',
        'GET  /api/comment.php?review_id=',
        'POST /api/send_message.php {room_id, content}',
        'GET  /api/get_messages.php?room_id=&after_id=',
    ],
]);
