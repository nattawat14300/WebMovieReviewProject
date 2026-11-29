<?php
// database/helpers.php
// ฟังก์ชันกลางที่ทุก endpoint ใช้ร่วมกัน

if (session_status() === PHP_SESSION_NONE) {
    ini_set('session.use_strict_mode', '1');
    // Use the session ID sent in Authorization so each browser tab can keep
    // its own login. Browser cookies are shared between tabs and cannot do this.
    ini_set('session.use_cookies', '0');
    ini_set('session.use_trans_sid', '0');

    $authorization = $_SERVER['HTTP_AUTHORIZATION']
        ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
        ?? '';
    if (preg_match('/^Bearer ([A-Za-z0-9,-]{16,256})$/', $authorization, $matches)) {
        session_id($matches[1]);
    }

    session_start();
}

header('Content-Type: application/json; charset=utf-8');

/** ส่ง JSON กลับแล้วจบการทำงาน */
function json_response($data, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

/** ส่ง error รูปแบบเดียวกันทุกที่ */
function json_error(string $message, int $status = 400): void
{
    json_response(['success' => false, 'error' => $message], $status);
}

/** บังคับ HTTP method (เช่น require_method('POST')) */
function require_method(string ...$methods): void
{
    if (!in_array($_SERVER['REQUEST_METHOD'], $methods, true)) {
        json_error('Method not allowed', 405);
    }
}

/**
 * ต้อง login ก่อน — คืนค่า user_id จาก session
 * ตกลงกับคนที่ 2 ว่าหลัง login ให้ตั้ง $_SESSION['user_id']
 */
function require_login(): int
{
    if (empty($_SESSION['user_id'])) {
        json_error('Unauthorized: please login', 401);
    }
    return (int) $_SESSION['user_id'];
}

/** อ่านข้อมูลขาเข้า: รองรับทั้ง JSON body และ form-data */
function get_input(): array
{
    $raw = file_get_contents('php://input');
    if ($raw !== '' && $raw !== false) {
        $decoded = json_decode($raw, true);
        if (is_array($decoded)) {
            return $decoded;
        }
    }
    return $_POST;
}

/** อ่านผู้ใช้ปัจจุบันจากฐานข้อมูลและ session */
function current_user(PDO $pdo): ?array
{
    $userId = (int) ($_SESSION['user_id'] ?? 0);
    if ($userId < 1) {
        return null;
    }

    $stmt = $pdo->prepare(
        'SELECT id, username, email, display_name, profile_picture, bio, role
         FROM users WHERE id = :id'
    );
    $stmt->execute([':id' => $userId]);
    $user = $stmt->fetch();

    if (!$user) {
        $_SESSION = [];
        session_destroy();
        return null;
    }

    return $user;
}
