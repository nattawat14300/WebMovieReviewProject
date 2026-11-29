<?php
// POST /reviews/create_review.php   body: {movie_id, rating, content}
require_once __DIR__ . '/../database/connect.php';
require_once __DIR__ . '/../database/helpers.php';

require_method('POST');
$userId = require_login();

$in      = get_input();
$movieId = (int) ($in['movie_id'] ?? 0);
$rating  = (int) ($in['rating'] ?? 0);
$content = trim((string) ($in['content'] ?? ''));

if ($movieId <= 0)                       json_error('Invalid movie_id', 400);
if ($rating < 1 || $rating > 10)          json_error('Rating must be 1-10', 400);
if ($content === '')                     json_error('Review content is required', 400);
if (mb_strlen($content) > 5000)          json_error('Review too long (max 5000)', 400);

try {
    $stmt = $pdo->prepare('SELECT 1 FROM movies WHERE id = :id');
    $stmt->execute([':id' => $movieId]);
    if (!$stmt->fetchColumn()) {
        json_error('Movie not found', 404);
    }

    $stmt = $pdo->prepare(
        'INSERT INTO reviews (user_id, movie_id, rating, content)
         VALUES (:u, :m, :r, :c)'
    );
    $stmt->execute([':u' => $userId, ':m' => $movieId, ':r' => $rating, ':c' => $content]);

    json_response(['success' => true, 'review_id' => (int) $pdo->lastInsertId()], 201);
} catch (PDOException $e) {
    // 23000 = ละเมิด UNIQUE(user_id, movie_id) คือรีวิวหนังเรื่องนี้ไปแล้ว
    if ($e->getCode() === '23000') {
        json_error('You already reviewed this movie', 409);
    }
    json_error('Server error', 500);
}
