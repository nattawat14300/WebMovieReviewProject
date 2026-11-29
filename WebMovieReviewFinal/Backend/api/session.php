
<?php
// GET /api/session.php
require_once __DIR__ . '/../database/helpers.php';

require_method('GET');

$userId = (int) ($_SESSION['user_id'] ?? 0);

json_response([
    'success' => true,
    'logged_in' => $userId > 0,
    'user_id' => $userId > 0 ? $userId : null
]);
