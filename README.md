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
