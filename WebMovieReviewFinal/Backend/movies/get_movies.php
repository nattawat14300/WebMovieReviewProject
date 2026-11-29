<?php
// GET /movies/get_movies.php?page=1&limit=20&genre=Sci-Fi
require_once __DIR__ . '/../database/connect.php';
require_once __DIR__ . '/../database/helpers.php';

require_method('GET');

$page  = max(1, (int) ($_GET['page'] ?? 1));
$limit = min(50, max(1, (int) ($_GET['limit'] ?? 20)));
$offset = ($page - 1) * $limit;
$genre = trim($_GET['genre'] ?? '');

$where = '';
$params = [];
if ($genre !== '') {
    $where = 'WHERE m.genre = :genre';
    $params[':genre'] = $genre;
}

try {
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM movies m $where");
    $stmt->execute($params);
    $total = (int) $stmt->fetchColumn();

    $sql = "SELECT m.id, m.title, m.genre, m.release_year, m.poster_url,
                   ROUND(AVG(r.rating), 1) AS avg_rating,
                   COUNT(r.id)             AS review_count
            FROM movies m
            LEFT JOIN reviews r ON r.movie_id = m.id
            $where
            GROUP BY m.id
            ORDER BY m.created_at DESC, m.id DESC
            LIMIT :limit OFFSET :offset";
    $stmt = $pdo->prepare($sql);
    foreach ($params as $k => $v) {
        $stmt->bindValue($k, $v);
    }
    $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
    $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
    $stmt->execute();

    json_response([
        'success' => true,
        'page'    => $page,
        'limit'   => $limit,
        'total'   => $total,
        'movies'  => $stmt->fetchAll(),
    ]);
} catch (PDOException $e) {
    json_error('Server error', 500);
}
