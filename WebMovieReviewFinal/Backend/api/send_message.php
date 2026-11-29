
<?php
// POST /api/send_message.php
// body: {room_id, content}

require_once __DIR__ . '/../database/connect.php';
require_once __DIR__ . '/../database/helpers.php';

require_method('POST');

$userId = require_login();

$in = get_input();

$roomId = trim((string) ($in['room_id'] ?? 'global'));
$content = trim((string) ($in['content'] ?? ''));

if (
    $roomId === '' ||
    !preg_match('/^[A-Za-z0-9_\-]{1,50}$/', $roomId)
) {
    json_error('Invalid room_id', 400);
}

if ($content === '') {
    json_error('Message is empty', 400);
}

if (mb_strlen($content) > 2000) {
    json_error('Message too long (max 2000)', 400);
}

// ตรวจสอบสิทธิ์ห้อง DM
if (preg_match('/^dm_(\d+)_(\d+)$/', $roomId, $m)) {

    if (
        $userId !== (int) $m[1] &&
        $userId !== (int) $m[2]
    ) {
        json_error('Forbidden: not a member of this room', 403);
    }
}

try {

    $stmt = $pdo->prepare("
        INSERT INTO messages (
            room_id,
            sender_id,
            content
        )
        VALUES (
            :room,
            :sender,
            :content
        )
    ");

    $stmt->execute([
        ':room' => $roomId,
        ':sender' => $userId,
        ':content' => $content
    ]);

    $messageId = (int) $pdo->lastInsertId();

    json_response([
        'success' => true,
        'message_id' => $messageId
    ], 201);

} catch (PDOException $e) {
    json_error('Server error', 500);
}
