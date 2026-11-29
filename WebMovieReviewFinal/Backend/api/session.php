
<?php
// GET /api/session.php
require_once __DIR__ . '/../database/helpers.php';
require_once __DIR__ . '/../database/connect.php';

require_method('GET');

$user = current_user($pdo);

json_response([
    'success' => true,
    'logged_in' => $user !== null,
    'user_id' => $user ? (int) $user['id'] : null,
    'user' => $user,
]);
