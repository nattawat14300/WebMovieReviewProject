-- Seed data for the nine sample movies shown by the original Final frontend.
-- INSERT IGNORE makes repeated imports safe and preserves already-used movie IDs.
-- In phpMyAdmin, select `movie_review_test` before importing this file.

-- Add sample catalog records with movie details and poster URLs.
INSERT IGNORE INTO `movies`
  (`id`, `title`, `release_year`, `genre`, `director`, `description`, `poster_url`, `created_at`)
VALUES
  (1, 'Project Hail Mary', 2026, 'Sci-Fi', 'Phil Lord, Christopher Miller', 'ครูวิทยาศาสตร์ตื่นขึ้นมาในยานอวกาศเพียงลำพัง และต้องช่วยโลกให้รอด', 'https://upload.wikimedia.org/wikipedia/en/3/3b/Project_Hail_Mary_poster.jpg', '2026-11-29 04:23:55'),
  (2, 'Inception', 2010, 'Sci-Fi', 'Christopher Nolan', 'ทีมโจรขโมยความลับผ่านความฝันของคนอื่น', 'https://upload.wikimedia.org/wikipedia/en/2/2e/Inception_%282010%29_theatrical_poster.jpg', '2026-11-29 04:23:55'),
  (3, 'Parasite', 2019, 'Drama', 'Bong Joon-ho', 'ครอบครัวยากจนแทรกซึมเข้าไปในบ้านของเศรษฐี', 'https://upload.wikimedia.org/wikipedia/en/5/53/Parasite_%282019_film%29.png', '2026-11-29 04:23:55'),
  (4, 'Spirited Away', 2001, 'Animation', 'Hayao Miyazaki', 'เด็กหญิงหลงเข้าไปในโลกวิญญาณและต้องช่วยพ่อแม่', 'https://upload.wikimedia.org/wikipedia/en/d/db/Spirited_Away_Japanese_poster.png', '2026-11-29 04:23:55'),
  (5, 'The Dark Knight', 2008, 'Action', 'Christopher Nolan', 'แบทแมนเผชิญหน้ากับโจ๊กเกอร์ที่ปั่นป่วนเมืองก็อตแธม', 'https://upload.wikimedia.org/wikipedia/en/1/1c/The_Dark_Knight_%282008_film%29.jpg', '2026-11-29 04:23:55'),
  (6, 'Interstellar', 2014, 'Sci-Fi', 'Christopher Nolan', 'นักบินอวกาศเดินทางผ่านรูหนอนเพื่อหาโลกใบใหม่', 'https://upload.wikimedia.org/wikipedia/en/b/bc/Interstellar_film_poster.jpg', '2026-11-29 04:23:55'),
  (7, 'La La Land', 2016, 'Romance', 'Damien Chazelle', 'นักดนตรีกับนักแสดงสาวไล่ตามความฝันในลอสแอนเจลิส', 'https://upload.wikimedia.org/wikipedia/en/a/ab/La_La_Land_%28film%29.png', '2026-11-29 04:23:55'),
  (8, 'Whiplash', 2014, 'Drama', 'Damien Chazelle', 'มือกลองหนุ่มถูกอาจารย์สุดโหดผลักดันจนถึงขีดสุด', 'https://upload.wikimedia.org/wikipedia/en/0/01/Whiplash_poster.jpg', '2026-11-29 04:23:55'),
  (9, 'Coco', 2017, 'Animation', 'Lee Unkrich', 'เด็กชายผู้รักดนตรีเดินทางไปยังดินแดนของผู้ล่วงลับ', 'https://upload.wikimedia.org/wikipedia/en/9/98/Coco_%282017_film%29_poster.jpg', '2026-11-29 04:23:55');

-- Backfill only missing poster URLs for sample movie IDs without overwriting existing URLs.
UPDATE `movies`
SET `poster_url` = CASE `id`
  WHEN 1 THEN 'https://upload.wikimedia.org/wikipedia/en/3/3b/Project_Hail_Mary_poster.jpg'
  WHEN 2 THEN 'https://upload.wikimedia.org/wikipedia/en/2/2e/Inception_%282010%29_theatrical_poster.jpg'
  WHEN 3 THEN 'https://upload.wikimedia.org/wikipedia/en/5/53/Parasite_%282019_film%29.png'
  WHEN 4 THEN 'https://upload.wikimedia.org/wikipedia/en/d/db/Spirited_Away_Japanese_poster.png'
  WHEN 5 THEN 'https://upload.wikimedia.org/wikipedia/en/1/1c/The_Dark_Knight_%282008_film%29.jpg'
  WHEN 6 THEN 'https://upload.wikimedia.org/wikipedia/en/b/bc/Interstellar_film_poster.jpg'
  WHEN 7 THEN 'https://upload.wikimedia.org/wikipedia/en/a/ab/La_La_Land_%28film%29.png'
  WHEN 8 THEN 'https://upload.wikimedia.org/wikipedia/en/0/01/Whiplash_poster.jpg'
  WHEN 9 THEN 'https://upload.wikimedia.org/wikipedia/en/9/98/Coco_%282017_film%29_poster.jpg'
  ELSE `poster_url`
END
WHERE `id` BETWEEN 1 AND 9 AND (`poster_url` IS NULL OR `poster_url` = '');
