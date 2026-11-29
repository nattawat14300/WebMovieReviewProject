
<?php
// GET /api/get_messages.php?room_id=global&after_id=0&limit=50

require_once __DIR__ . '/../database/connect.php';
require_once __DIR__ . '/../database/helpers.php';

require_method('GET');

$userId = require_login();

$roomId = trim((string) ($_GET['room_id'] ?? 'global'));
$afterId = max(0, (int) ($_GET['after_id'] ?? 0));
$limit = min(100, max(1, (int) ($_GET['limit'] ?? 50)));

if (!preg_match('/^[A-Za-z0-9_\-]{1,50}$/', $roomId)) {
    json_error('Invalid room_id', 400);
}

// ตรวจสอบสมาชิกของห้อง DM
if (preg_match('/^dm_(\d+)_(\d+)$/', $roomId, $m)) {

    if (
        $userId !== (int) $m[1] &&
        $userId !== (int) $m[2]
    ) {
        json_error('Forbidden: not a member of this room', 403);
    }
}

try {

    if ($afterId > 0) {

        // ดึงเฉพาะข้อความใหม่
        $sql = "
            SELECT
                m.id,
                m.room_id,
                m.sender_id,
                m.content,
                m.created_at,
                COALESCE(u.username, 'สมาชิกที่ลบบัญชี') AS username,
                NULL AS avatar_url
            FROM messages m
            LEFT JOIN users u ON u.id = m.sender_id
            WHERE m.room_id = :room
            AND m.id > :after
            ORDER BY m.id ASC
            LIMIT :limit
        ";

        $stmt = $pdo->prepare($sql);

        $stmt->bindValue(':after', $afterId, PDO::PARAM_INT);

    } else {

        // ดึงข้อความล่าสุด แล้วเรียงเก่าไปใหม่
        $sql = "
            SELECT *
            FROM (
                SELECT
                    m.id,
                    m.room_id,
                    m.sender_id,
                    m.content,
                    m.created_at,
                    COALESCE(u.username, 'สมาชิกที่ลบบัญชี') AS username,
                    NULL AS avatar_url
                FROM messages m
                LEFT JOIN users u ON u.id = m.sender_id
                WHERE m.room_id = :room
                ORDER BY m.id DESC
                LIMIT :limit
            ) AS recent_messages
            ORDER BY id ASC
        ";

        $stmt = $pdo->prepare($sql);
    }

    $stmt->bindValue(':room', $roomId);
    $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);

    $stmt->execute();

    $messages = $stmt->fetchAll();

    foreach ($messages as &$message) {
        $message['is_mine'] =
            (int) $message['sender_id'] === $userId;
    }

    unset($message);

    $lastId = $messages
        ? (int) end($messages)['id']
        : $afterId;

    json_response([
        'success' => true,
        'messages' => $messages,
        'last_id' => $lastId
    ]);

} catch (PDOException $e) {
    json_error('Server error', 500);
}
