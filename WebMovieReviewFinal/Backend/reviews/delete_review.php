<?php
// POST /reviews/delete_review.php   body: {review_id}   (หรือใช้ method DELETE)
require_once __DIR__ . '/../database/connect.php';
require_once __DIR__ . '/../database/helpers.php';

require_method('POST', 'DELETE');
$userId = require_login();

$in       = get_input();
$reviewId = (int) ($in['review_id'] ?? $_GET['review_id'] ?? 0);

if ($reviewId <= 0) {
    json_error('Invalid review_id', 400);
}

try {
    $stmt = $pdo->prepare('SELECT user_id FROM reviews WHERE id = :id');
    $stmt->execute([':id' => $reviewId]);
    $owner = $stmt->fetchColumn();

    if ($owner === false)           json_error('Review not found', 404);
    if ((int) $owner !== $userId)   json_error('Forbidden: not your review', 403);

    // likes และ comments ที่ผูกกับรีวิวจะถูกลบตาม (ON DELETE CASCADE)
    $stmt = $pdo->prepare('DELETE FROM reviews WHERE id = :id AND user_id = :u');
    $stmt->execute([':id' => $reviewId, ':u' => $userId]);

    json_response(['success' => true]);
} catch (PDOException $e) {
    json_error('Server error', 500);
}
