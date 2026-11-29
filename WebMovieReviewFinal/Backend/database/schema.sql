
CREATE DATABASE IF NOT EXISTS movie_review_test
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE movie_review_test;

-- =========================
-- MOVIES
-- =========================
CREATE TABLE IF NOT EXISTS movies (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    release_year INT NULL,
    genre VARCHAR(100) NULL,
    director VARCHAR(255) NULL,
    description TEXT NULL,
    poster_url VARCHAR(255) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_movies_title (title),
    INDEX idx_movies_genre (genre)
) ENGINE=InnoDB;

-- =========================
-- REVIEWS
-- =========================
CREATE TABLE IF NOT EXISTS reviews (
    id INT AUTO_INCREMENT PRIMARY KEY,
    movie_id INT NOT NULL,
    user_id INT NULL,
    rating TINYINT UNSIGNED NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uq_user_movie (user_id, movie_id),
    INDEX idx_reviews_movie (movie_id),

    CONSTRAINT chk_rating
        CHECK (rating BETWEEN 1 AND 10),

    CONSTRAINT fk_reviews_movie
        FOREIGN KEY (movie_id)
        REFERENCES movies(id)
        ON DELETE CASCADE
) ENGINE=InnoDB;

-- =========================
-- LIKES
-- =========================
CREATE TABLE IF NOT EXISTS likes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NULL,
    review_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY unique_user_review (user_id, review_id),
    INDEX idx_likes_review (review_id),

    CONSTRAINT fk_likes_review
        FOREIGN KEY (review_id)
        REFERENCES reviews(id)
        ON DELETE CASCADE
) ENGINE=InnoDB;

-- =========================
-- COMMENTS
-- =========================
CREATE TABLE IF NOT EXISTS comments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NULL,
    review_id INT NOT NULL,
    content VARCHAR(1000) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_comments_review (review_id),

    CONSTRAINT fk_comments_review
        FOREIGN KEY (review_id)
        REFERENCES reviews(id)
        ON DELETE CASCADE
) ENGINE=InnoDB;

-- =========================
-- MESSAGES
-- =========================
CREATE TABLE IF NOT EXISTS messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    room_id VARCHAR(50) NOT NULL DEFAULT 'global',
    sender_id INT NULL,
    content VARCHAR(2000) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_messages_room (room_id, id)
) ENGINE=InnoDB;
