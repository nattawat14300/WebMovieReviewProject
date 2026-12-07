/* data.js – ข้อมูลหนังสำหรับแสดงผล, URL โปสเตอร์ และ ID ของ trailer */

// Metadata ของสื่อภายนอก แยกตาม movie ID เพื่อให้หน้าเว็บค้นหาได้ง่าย.
const MOVIE_MEDIA = {
    "1": {
        poster: "https://upload.wikimedia.org/wikipedia/en/3/3b/Project_Hail_Mary_poster.jpg",
        trailer: "m08TxIsFTRI",
        trailerTitle: "Project Hail Mary – Official Trailer"
    },
    "2": {
        poster: "https://upload.wikimedia.org/wikipedia/en/2/2e/Inception_%282010%29_theatrical_poster.jpg",
        trailer: "JE9z-gy4De4",
        trailerTitle: "Inception – Official Trailer"
    },
    "3": {
        poster: "https://upload.wikimedia.org/wikipedia/en/5/53/Parasite_%282019_film%29.png",
        trailer: "isOGD_7hNIY",
        trailerTitle: "Parasite – Official Trailer"
    },
    "4": {
        poster: "https://upload.wikimedia.org/wikipedia/en/d/db/Spirited_Away_Japanese_poster.png",
        trailer: "GAp2_0JJskk",
        trailerTitle: "Spirited Away – Official Trailer"
    },
    "5": {
        poster: "https://upload.wikimedia.org/wikipedia/en/1/1c/The_Dark_Knight_%282008_film%29.jpg",
        trailer: "kmJLuwP3MbY",
        trailerTitle: "The Dark Knight – Official Trailer"
    },
    "6": {
        poster: "https://upload.wikimedia.org/wikipedia/en/b/bc/Interstellar_film_poster.jpg",
        trailer: "zSWdZVtXT7E",
        trailerTitle: "Interstellar – Official Trailer"
    },
    "7": {
        poster: "https://upload.wikimedia.org/wikipedia/en/a/ab/La_La_Land_%28film%29.png",
        trailer: "0pdqf4P9MB8",
        trailerTitle: "La La Land – Official Trailer"
    },
    "8": {
        poster: "https://upload.wikimedia.org/wikipedia/en/0/01/Whiplash_poster.jpg",
        trailer: "Df1xkYYbYrY",
        trailerTitle: "Whiplash – Official Trailer"
    },
    "9": {
        poster: "https://upload.wikimedia.org/wikipedia/en/9/98/Coco_%282017_film%29_poster.jpg",
        trailer: "xlnPHQ3TLX8",
        trailerTitle: "Coco – Official Trailer"
    }
};

// คืน URL โปสเตอร์ของหนัง หรือ string ว่างเมื่อไม่มีข้อมูล.
const moviePoster = id => MOVIE_MEDIA[String(id)]?.poster || "";
// คืน YouTube video ID ของ trailer หรือ string ว่างเมื่อไม่มีข้อมูล.
const movieTrailer = id => MOVIE_MEDIA[String(id)]?.trailer || "";

/* รายการหนังเริ่มต้น/fallback; แต่ละแถวเรียงเป็น [id, title, year, genre, director, synopsis, poster URL]. */
const M = [
    ["1", "Project Hail Mary", 2026, "Sci-Fi", "Phil Lord, Christopher Miller", "ครูวิทยาศาสตร์ตื่นขึ้นมาบนยานอวกาศเพียงลำพัง และต้องช่วยโลกให้รอด", moviePoster("1")],
    ["2", "Inception", 2010, "Sci-Fi", "Christopher Nolan", "ทีมโจรขโมยความลับผ่านความฝันของคนอื่น", moviePoster("2")],
    ["3", "Parasite", 2019, "Drama", "Bong Joon-ho", "ครอบครัวยากจนแทรกซึมเข้าไปในบ้านของเศรษฐี", moviePoster("3")],
    ["4", "Spirited Away", 2001, "Animation", "Hayao Miyazaki", "เด็กหญิงหลงเข้าไปในโลกวิญญาณและต้องช่วยพ่อแม่", moviePoster("4")],
    ["5", "The Dark Knight", 2008, "Action", "Christopher Nolan", "แบทแมนเผชิญหน้ากับโจ๊กเกอร์ที่ปั่นป่วนเมืองก็อตแธม", moviePoster("5")],
    ["6", "Interstellar", 2014, "Sci-Fi", "Christopher Nolan", "นักบินอวกาศเดินทางผ่านรูหนอนเพื่อหาโลกใบใหม่", moviePoster("6")],
    ["7", "La La Land", 2016, "Romance", "Damien Chazelle", "นักดนตรีกับนักแสดงสาวไล่ตามความฝันในลอสแอนเจลิส", moviePoster("7")],
    ["8", "Whiplash", 2014, "Drama", "Damien Chazelle", "มือกลองหนุ่มถูกอาจารย์สุดโหดผลักดันจนถึงขีดสุด", moviePoster("8")],
    ["9", "Coco", 2017, "Animation", "Lee Unkrich", "เด็กชายผู้รักดนตรีเดินทางไปยังดินแดนของผู้ล่วงลับ", moviePoster("9")]
];

// ตัวเลือกแนวหนังที่ใช้ในตัวกรองหน้า Explore.
const GEN = ["ทั้งหมด", "Sci-Fi", "Drama", "Animation", "Action", "Romance"];

// ค้นหารายการหนังใน M ตาม ID และคืน undefined หากไม่พบ.
const MV = id => M.find(m => String(m[0]) === String(id));

/* สร้างรายการ trailer สำหรับหน้า Clips; แต่ละแถวคือ [movie id, ชื่อที่แสดง, YouTube video id]. */
const CL = M.map(m => [
    m[0],
    MOVIE_MEDIA[m[0]].trailerTitle,
    MOVIE_MEDIA[m[0]].trailer
]);
