<?php
// GET /movies/get_movie_detail.php?id=1
require_once __DIR__ . '/../database/connect.php';
require_once __DIR__ . '/../database/helpers.php';

require_method('GET');

$id = (int) ($_GET['id'] ?? 0);
if ($id <= 0) {
    json_error('Invalid movie id', 400);
}

try {
    $stmt = $pdo->prepare(
        "SELECT m.id, m.title, m.description, m.genre, m.release_year, m.poster_url,
                ROUND(AVG(r.rating), 1) AS avg_rating,
                COUNT(r.id)             AS review_count
         FROM movies m
         LEFT JOIN reviews r ON r.movie_id = m.id
         WHERE m.id = :id
         GROUP BY m.id"
    );
    $stmt->execute([':id' => $id]);
    $movie = $stmt->fetch();

    if (!$movie) {
        json_error('Movie not found', 404);
    }

    json_response(['success' => true, 'movie' => $movie]);
} catch (PDOException $e) {
    json_error('Server error', 500);
}
