<?php
// GET /movies/search_movie.php?q=incep&genre=Sci-Fi&page=1&limit=20
require_once __DIR__ . '/../database/connect.php';
require_once __DIR__ . '/../database/helpers.php';

require_method('GET');

$q     = trim($_GET['q'] ?? '');
$genre = trim($_GET['genre'] ?? '');
$page  = max(1, (int) ($_GET['page'] ?? 1));
$limit = min(50, max(1, (int) ($_GET['limit'] ?? 20)));
$offset = ($page - 1) * $limit;

if ($q === '' && $genre === '') {
    json_error('Provide q or genre', 400);
}

$conds  = [];
$params = [];
if ($q !== '') {
    // escape ตัวอักษรพิเศษของ LIKE เพื่อไม่ให้ % และ _ ที่ผู้ใช้พิมพ์ทำงานเป็น wildcard
    $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $q);
    $conds[] = '(m.title LIKE :q1 OR m.description LIKE :q2)';
$params[':q1'] = '%' . $escaped . '%';
$params[':q2'] = '%' . $escaped . '%';

}
if ($genre !== '') {
    $conds[] = 'm.genre = :genre';
    $params[':genre'] = $genre;
}
$where = 'WHERE ' . implode(' AND ', $conds);

try {
    $sql = "SELECT m.id, m.title, m.genre, m.release_year, m.poster_url,
                   ROUND(AVG(r.rating), 1) AS avg_rating,
                   COUNT(r.id)             AS review_count
            FROM movies m
            LEFT JOIN reviews r ON r.movie_id = m.id
            $where
            GROUP BY m.id
            ORDER BY m.title ASC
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
        'movies'  => $stmt->fetchAll(),
    ]);
} catch (PDOException $e) {
    json_error('Server error', 500);
}
