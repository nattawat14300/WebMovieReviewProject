<?php
require_once __DIR__ . '/../database/helpers.php';
require_once __DIR__ . '/../database/connect.php';

require_method('POST');
$input = get_input();
$identifier = trim((string) ($input['identifier'] ?? ''));
$password = (string) ($input['password'] ?? '');

if ($identifier === '' || strlen($identifier) > 254 || $password === '') {
    json_error('กรุณากรอกชื่อผู้ใช้หรืออีเมล และรหัสผ่าน', 422);
}

try {
    $stmt = $pdo->prepare(
        'SELECT id, password_hash FROM users
         WHERE username = :username OR email = :email LIMIT 1'
    );
    $stmt->execute([':username' => $identifier, ':email' => $identifier]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, $user['password_hash'])) {
        json_error('ชื่อผู้ใช้/อีเมล หรือรหัสผ่านไม่ถูกต้อง', 401);
    }

    // Keep any session used by another tab alive; this tab receives a new ID.
    session_regenerate_id(false);
    $_SESSION['user_id'] = (int) $user['id'];

    if (password_needs_rehash($user['password_hash'], PASSWORD_DEFAULT)) {
        $rehash = $pdo->prepare('UPDATE users SET password_hash = :hash WHERE id = :id');
        $rehash->execute([
            ':hash' => password_hash($password, PASSWORD_DEFAULT),
            ':id' => $user['id'],
        ]);
    }

    json_response([
        'success' => true,
        'user' => current_user($pdo),
        'session_token' => session_id(),
    ]);
} catch (PDOException $e) {
    error_log('Login failed: ' . $e->getMessage());
    json_error('ไม่สามารถเข้าสู่ระบบได้ในขณะนี้', 500);
}
