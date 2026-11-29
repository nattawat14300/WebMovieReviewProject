<?php
require_once __DIR__ . '/../database/helpers.php';
require_once __DIR__ . '/../database/connect.php';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $user = current_user($pdo);
    if (!$user) {
        json_error('กรุณาเข้าสู่ระบบก่อน', 401);
    }
    json_response(['success' => true, 'user' => $user]);
}

require_method('POST');
$userId = require_login();
$input = get_input();
$displayName = trim((string) ($input['display_name'] ?? ''));
$bio = trim((string) ($input['bio'] ?? ''));
$picture = trim((string) ($input['profile_picture'] ?? ''));

if ($displayName === '' || mb_strlen($displayName) > 80) {
    json_error('ชื่อที่แสดงต้องมีความยาว 1–80 ตัวอักษร', 422);
}
if (mb_strlen($bio) > 1000) {
    json_error('Bio ต้องไม่เกิน 1,000 ตัวอักษร', 422);
}
if ($picture !== '' && (!filter_var($picture, FILTER_VALIDATE_URL) || strlen($picture) > 500)) {
    json_error('ลิงก์รูปโปรไฟล์ไม่ถูกต้อง', 422);
}

$stmt = $pdo->prepare(
    'UPDATE users SET display_name = :display_name, bio = :bio,
     profile_picture = :profile_picture WHERE id = :id'
);
$stmt->execute([
    ':display_name' => $displayName,
    ':bio' => $bio === '' ? null : $bio,
    ':profile_picture' => $picture === '' ? null : $picture,
    ':id' => $userId,
]);

json_response(['success' => true, 'user' => current_user($pdo)]);
