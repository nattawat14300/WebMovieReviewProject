# คนรัก Review หนัง

เว็บรีวิวหนังที่ใช้ Node.js ดูแลหน้าเว็บ, API, Login/Register, รีวิว, Like, Comment และ Live Chat ทั้งหมด โดยใช้ MySQL เก็บข้อมูล

## เริ่มเว็บผ่าน Terminal

### เตรียมครั้งแรก

1. ติดตั้ง Node.js รุ่น 18 ขึ้นไป
2. เปิด MySQL ใน XAMPP Control Panel
3. ใช้ phpMyAdmin ที่มากับ XAMPP หรือโปรแกรมจัดการ MySQL อื่น แล้ว Import `WebMovieReviewFinal/Database/schema.sql` (ทำครั้งแรกครั้งเดียว)
4. หากฐานข้อมูลยังไม่มีหนังตัวอย่าง ให้ Import `WebMovieReviewFinal/Database/seed_movies.sql`
5. เปิด Terminal ที่โฟลเดอร์ `WebMovieReviewProject` แล้วสั่งคำสั่งนี้ครั้งแรกครั้งเดียว:

   ```powershell
   npm install
   ```

### เปิดเว็บครั้งต่อไป

เปิด Terminal ที่โฟลเดอร์ `WebMovieReviewProject` แล้วพิมพ์:

```powershell
npm start
```

- โดยปกติเข้าเว็บที่ <http://127.0.0.1:3000/> หากพอร์ตนี้ถูกใช้อยู่ Node.js จะลองพอร์ตถัดไปและแสดง URL ที่ใช้ได้ใน Terminal พร้อมเปิดเบราว์เซอร์ให้อัตโนมัติ
- เปิด MySQL ใน XAMPP ไว้ก่อนเริ่มเว็บ
- ตอนเปิดเว็บไม่ต้องเปิด Apache และไม่ต้องใช้ PHP
- หยุดเว็บโดยกด `Ctrl+C` ในหน้าต่าง Terminal

ถ้าค่าฐานข้อมูลต่างจากค่าเริ่มต้น ให้คัดลอก `WebMovieReviewFinal/server/.env.example` เป็น `.env` แล้วแก้ค่า DB ในไฟล์นั้น

## โครงสร้าง

| โฟลเดอร์/ไฟล์ | หน้าที่ |
|---|---|
| `WebMovieReviewFinal/Frontend` | หน้าเว็บ, CSS และ JavaScript |
| `WebMovieReviewFinal/server` | Node.js API, MySQL และ Socket.IO |
| `WebMovieReviewFinal/Database` | โครงสร้างฐานข้อมูลและข้อมูลหนังตัวอย่าง |

ระบบเดิมใช้รหัสผ่าน bcrypt จึงยังเข้าสู่ระบบด้วยบัญชีเดิมได้ ส่วน Node.js จะสร้างตาราง session สำหรับแยกบัญชีของแต่ละ Tab โดยอัตโนมัติเมื่อเริ่มระบบ

## อธิบายไฟล์สำคัญ

- `package.json` กำหนด workspace ของ server และคำสั่ง `npm start` ที่ใช้เปิดเว็บ
- `package-lock.json` ล็อกเวอร์ชัน dependency ที่ npm ติดตั้งเพื่อให้ติดตั้งซ้ำได้ใกล้เคียงกัน
- `WebMovieReviewFinal/server/package.json` ระบุไลบรารีของ Backend: Express, mysql2, bcryptjs และ Socket.IO
- `WebMovieReviewFinal/server/.env.example` เป็นแม่แบบการตั้งค่าพอร์ตและการเชื่อมต่อ MySQL ให้คัดลอกเป็น `.env`
- `WebMovieReviewFinal/Frontend/index.html` เป็นจุดเริ่มหน้าเว็บและกำหนดลำดับโหลดไฟล์ CSS/JavaScript
- `Frontend/css/style.css` กำหนดหน้าตาและ layout ของเว็บ
- `Frontend/js/data.js` เก็บ metadata หนัง โปสเตอร์ และ trailer ตัวอย่าง
- `Frontend/js/api.js` รวมฟังก์ชันที่เรียก REST API และแนบ session token
- `Frontend/js/store.js` เก็บ state ชั่วคราวและแปลงข้อมูลจาก API ให้หน้าเว็บใช้
- `Frontend/js/views.js` สร้าง HTML ของแต่ละหน้าและส่วนประกอบที่ใช้ซ้ำ
- `Frontend/js/app.js` ควบคุม route และเชื่อมการกระทำของผู้ใช้กับ API/Live Chat
- `WebMovieReviewFinal/server/server.js` รวม Express routes, session, MySQL, Socket.IO และการเริ่ม/ปิด server
- `WebMovieReviewFinal/Database/schema.sql` สร้างฐานข้อมูล ตาราง และความสัมพันธ์
- `WebMovieReviewFinal/Database/seed_movies.sql` เติมข้อมูลหนังตัวอย่างและ poster URL ที่ขาด
- `.gitignore` และ `server/.gitignore` กันไฟล์ติดตั้งและไฟล์ลับ `.env` ไม่ให้ถูก commit

> ไฟล์ `package.json` และ `package-lock.json` เป็น JSON มาตรฐาน ซึ่งไม่รองรับ comment ภายในไฟล์ การใส่ `//` หรือ `/* ... */` จะทำให้ npm อ่านไฟล์ไม่ได้ จึงอธิบายหน้าที่ไว้ใน README นี้แทน ส่วนไฟล์ใน `node_modules` เป็น dependency ที่ติดตั้งจาก npm ไม่ใช่ซอร์สโค้ดของโปรเจกต์
