
<?php
// GET  /api/comment.php?review_id=1&page=1&limit=50
// POST /api/comment.php body: {review_id, content}

require_once __DIR__ . '/../database/connect.php';
require_once __DIR__ . '/../database/helpers.php';

require_method('GET', 'POST');

try {

    // GET: ดึงความคิดเห็น
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {

        $reviewId = (int) ($_GET['review_id'] ?? 0);

        if ($reviewId <= 0) {
            json_error('Invalid review_id', 400);
        }

        $page = max(1, (int) ($_GET['page'] ?? 1));
        $limit = min(100, max(1, (int) ($_GET['limit'] ?? 50)));
        $offset = ($page - 1) * $limit;

        $sql = "
            SELECT
                c.id,
                c.review_id,
                c.user_id,
                c.content,
                c.created_at,
                COALESCE(u.username, CONCAT('สมาชิก ', c.user_id)) AS username,
                NULL AS avatar_url
            FROM comments c
            LEFT JOIN users u ON u.id = c.user_id
            WHERE c.review_id = :review_id
            ORDER BY c.created_at ASC, c.id ASC
            LIMIT :limit OFFSET :offset
        ";

        $stmt = $pdo->prepare($sql);

        $stmt->bindValue(':review_id', $reviewId, PDO::PARAM_INT);
        $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);

        $stmt->execute();

        json_response([
            'success' => true,
            'page' => $page,
            'comments' => $stmt->fetchAll()
        ]);
    }

    // POST: เพิ่มความคิดเห็น
    $userId = require_login();

    $in = get_input();

    $reviewId = (int) ($in['review_id'] ?? 0);
    $content = trim((string) ($in['content'] ?? ''));

    if ($reviewId <= 0) {
        json_error('Invalid review_id', 400);
    }

    if ($content === '') {
        json_error('Comment is empty', 400);
    }

    if (mb_strlen($content) > 1000) {
        json_error('Comment too long (max 1000)', 400);
    }

    $stmt = $pdo->prepare(
        'SELECT 1 FROM reviews WHERE id = :id'
    );

    $stmt->execute([':id' => $reviewId]);

    if (!$stmt->fetchColumn()) {
        json_error('Review not found', 404);
    }

    $stmt = $pdo->prepare("
        INSERT INTO comments (user_id, review_id, content)
        VALUES (:user_id, :review_id, :content)
    ");

    $stmt->execute([
        ':user_id' => $userId,
        ':review_id' => $reviewId,
        ':content' => $content
    ]);

    json_response([
        'success' => true,
        'comment_id' => (int) $pdo->lastInsertId()
    ], 201);

} catch (PDOException $e) {
    json_error('Server error', 500);
}
