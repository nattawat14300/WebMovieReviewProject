<?php
// POST /reviews/edit_review.php   body: {review_id, rating, content}
require_once __DIR__ . '/../database/connect.php';
require_once __DIR__ . '/../database/helpers.php';

require_method('POST', 'PUT');
$userId = require_login();

$in       = get_input();
$reviewId = (int) ($in['review_id'] ?? 0);
$rating   = (int) ($in['rating'] ?? 0);
$content  = trim((string) ($in['content'] ?? ''));

if ($reviewId <= 0)                json_error('Invalid review_id', 400);
if ($rating < 1 || $rating > 10)    json_error('Rating must be 1-10', 400);
if ($content === '')               json_error('Review content is required', 400);
if (mb_strlen($content) > 5000)    json_error('Review too long (max 5000)', 400);

try {
    $stmt = $pdo->prepare('SELECT user_id FROM reviews WHERE id = :id');
    $stmt->execute([':id' => $reviewId]);
    $owner = $stmt->fetchColumn();

    if ($owner === false)           json_error('Review not found', 404);
    if ((int) $owner !== $userId)   json_error('Forbidden: not your review', 403);

    $stmt = $pdo->prepare(
        'UPDATE reviews SET rating = :r, content = :c WHERE id = :id AND user_id = :u'
    );
    $stmt->execute([':r' => $rating, ':c' => $content, ':id' => $reviewId, ':u' => $userId]);

    json_response(['success' => true]);
} catch (PDOException $e) {
    json_error('Server error', 500);
}
