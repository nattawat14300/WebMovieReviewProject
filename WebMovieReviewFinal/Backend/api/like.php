<?php
// POST /api/like.php   body: {review_id}   -> toggle Like/Unlike
// GET  /api/like.php?review_id=1           -> ดูจำนวน Like และสถานะของผู้ใช้
require_once __DIR__ . '/../database/connect.php';
require_once __DIR__ . '/../database/helpers.php';

require_method('GET', 'POST');

function like_count(PDO $pdo, int $reviewId): int
{
    $s = $pdo->prepare('SELECT COUNT(*) FROM likes WHERE review_id = :r');
    $s->execute([':r' => $reviewId]);
    return (int) $s->fetchColumn();
}

try {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $reviewId = (int) ($_GET['review_id'] ?? 0);
        if ($reviewId <= 0) json_error('Invalid review_id', 400);

        $me = (int) ($_SESSION['user_id'] ?? 0);
        $liked = false;
        if ($me > 0) {
            $s = $pdo->prepare('SELECT 1 FROM likes WHERE user_id = :u AND review_id = :r');
            $s->execute([':u' => $me, ':r' => $reviewId]);
            $liked = (bool) $s->fetchColumn();
        }
        json_response([
            'success'    => true,
            'liked'      => $liked,
            'like_count' => like_count($pdo, $reviewId),
        ]);
    }

    // POST: toggle
    $userId   = require_login();
    $in       = get_input();
    $reviewId = (int) ($in['review_id'] ?? 0);
    if ($reviewId <= 0) json_error('Invalid review_id', 400);

    $s = $pdo->prepare('SELECT 1 FROM reviews WHERE id = :id');
    $s->execute([':id' => $reviewId]);
    if (!$s->fetchColumn()) json_error('Review not found', 404);

    $s = $pdo->prepare('SELECT id FROM likes WHERE user_id = :u AND review_id = :r');
    $s->execute([':u' => $userId, ':r' => $reviewId]);
    $existing = $s->fetchColumn();

    if ($existing) {
        $pdo->prepare('DELETE FROM likes WHERE id = :id')->execute([':id' => $existing]);
        $liked = false;
    } else {
        // INSERT IGNORE กันกรณีกดซ้ำพร้อมกัน (UNIQUE user_id+review_id)
        $pdo->prepare('INSERT IGNORE INTO likes (user_id, review_id) VALUES (:u, :r)')
            ->execute([':u' => $userId, ':r' => $reviewId]);
        $liked = true;
    }

    json_response([
        'success'    => true,
        'liked'      => $liked,
        'like_count' => like_count($pdo, $reviewId),
    ]);
} catch (PDOException $e) {
    json_error('Server error', 500);
}
