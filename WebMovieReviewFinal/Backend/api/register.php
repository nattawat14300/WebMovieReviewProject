<?php
require_once __DIR__ . '/../database/helpers.php';
require_once __DIR__ . '/../database/connect.php';

require_method('POST');
$input = get_input();
$username = trim((string) ($input['username'] ?? ''));
$email = trim((string) ($input['email'] ?? ''));
$password = (string) ($input['password'] ?? '');
$confirm = (string) ($input['confirm_password'] ?? '');

if (!preg_match('/^[A-Za-z0-9_]{3,20}$/', $username)) {
    json_error('ชื่อผู้ใช้ต้องยาว 3–20 ตัว และใช้ได้เฉพาะ a-z, 0-9 หรือ _', 422);
}
if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    json_error('กรุณากรอกอีเมลให้ถูกต้อง', 422);
}
if (strlen($password) < 6 || strlen($password) > 4096) {
    json_error('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร', 422);
}
if (!hash_equals($password, $confirm)) {
    json_error('รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน', 422);
}

try {
    $check = $pdo->prepare(
        'SELECT username, email FROM users
         WHERE username = :username OR email = :email LIMIT 1'
    );
    $check->execute([':username' => $username, ':email' => $email]);
    $existing = $check->fetch();
    if ($existing) {
        json_error(
            strcasecmp($existing['username'], $username) === 0
                ? 'ชื่อผู้ใช้นี้ถูกใช้แล้ว'
                : 'อีเมลนี้ถูกใช้แล้ว',
            409
        );
    }

    $stmt = $pdo->prepare(
        'INSERT INTO users (username, email, password_hash, display_name)
         VALUES (:username, :email, :password_hash, :display_name)'
    );
    $stmt->execute([
        ':username' => $username,
        ':email' => $email,
        ':password_hash' => password_hash($password, PASSWORD_DEFAULT),
        ':display_name' => $username,
    ]);

    // Keep any session used by another tab alive; this tab receives a new ID.
    session_regenerate_id(false);
    $_SESSION['user_id'] = (int) $pdo->lastInsertId();
    json_response([
        'success' => true,
        'user' => current_user($pdo),
        'session_token' => session_id(),
    ], 201);
} catch (PDOException $e) {
    if ($e->getCode() === '23000') {
        json_error('ชื่อผู้ใช้หรืออีเมลนี้ถูกใช้แล้ว', 409);
    }
    error_log('Registration failed: ' . $e->getMessage());
    json_error('ไม่สามารถสมัครสมาชิกได้ในขณะนี้', 500);
}
