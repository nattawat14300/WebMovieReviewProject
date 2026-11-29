
<?php
// GET /reviews/get_reviews.php?movie_id=1&page=1&limit=20

require_once __DIR__ . '/../database/connect.php';
require_once __DIR__ . '/../database/helpers.php';

require_method('GET');

$movieId = (int) ($_GET['movie_id'] ?? 0);

if ($movieId <= 0) {
    json_error('Invalid movie_id', 400);
}

$page = max(1, (int) ($_GET['page'] ?? 1));
$limit = min(50, max(1, (int) ($_GET['limit'] ?? 20)));
$offset = ($page - 1) * $limit;

$me = (int) ($_SESSION['user_id'] ?? 0);

try {
    $sql = "
        SELECT
            r.id,
            r.movie_id,
            r.user_id,
            r.rating,
            r.content,
            r.created_at,
            r.updated_at,
            COALESCE(u.username, CONCAT('สมาชิก ', r.user_id)) AS username,
            NULL AS avatar_url,

            (
                SELECT COUNT(*)
                FROM likes l
                WHERE l.review_id = r.id
            ) AS like_count,

            (
                SELECT COUNT(*)
                FROM comments c
                WHERE c.review_id = r.id
            ) AS comment_count,

            EXISTS (
                SELECT 1
                FROM likes l2
                WHERE l2.review_id = r.id
                AND l2.user_id = :me
            ) AS liked_by_me

        FROM reviews r
        LEFT JOIN users u ON u.id = r.user_id
        WHERE r.movie_id = :movie_id
        ORDER BY r.created_at DESC, r.id DESC
        LIMIT :limit OFFSET :offset
    ";

    $stmt = $pdo->prepare($sql);

    $stmt->bindValue(':me', $me, PDO::PARAM_INT);
    $stmt->bindValue(':movie_id', $movieId, PDO::PARAM_INT);
    $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
    $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);

    $stmt->execute();

    $reviews = $stmt->fetchAll();

    foreach ($reviews as &$review) {
        $review['liked_by_me'] = (bool) $review['liked_by_me'];

        $review['is_mine'] = (
            $me > 0 &&
            (int) $review['user_id'] === $me
        );
    }

    unset($review);

    json_response([
        'success' => true,
        'page' => $page,
        'limit' => $limit,
        'reviews' => $reviews
    ]);

} catch (PDOException $e) {
    json_error('Server error', 500);
}
