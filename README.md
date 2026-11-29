# Social Media Movie Review Platform

โค้ดเวอร์ชันที่ใช้งานอยู่เก็บใน `WebMovieReviewFinal/` โดยแบ่งเป็น `Frontend` และ `Backend`

## เปิดเว็บในเครื่องด้วย PHP และ XAMPP

1. เปิด MySQL ใน XAMPP Control Panel
2. เปิด phpMyAdmin แล้ว Import ไฟล์ `WebMovieReviewFinal/Backend/database/schema.sql`
3. ถ้าตาราง `movies` ยังว่าง ให้ Import `WebMovieReviewFinal/Backend/database/seed_movies.sql` เพื่อเพิ่มหนังตัวอย่าง 9 เรื่อง
4. ตรวจค่าฐานข้อมูลใน `WebMovieReviewFinal/Backend/database/connect.php` ให้ตรงกับเครื่อง
5. เปิด PowerShell ที่โฟลเดอร์โปรเจกต์ แล้วสั่ง:

   ```powershell
   C:\xampp\php\php.exe -S 127.0.0.1:8000 -t WebMovieReviewFinal
   ```

6. เปิด `http://127.0.0.1:8000/Frontend/`

อย่าเปิดด้วย Live Server เพราะระบบสมาชิกและ API ต้องทำงานผ่าน PHP และใช้ session cookie

## โฟลเดอร์หลัก

| โฟลเดอร์ | หน้าที่ |
|---|---|
| `WebMovieReviewFinal/Frontend` | หน้าเว็บ CSS และ JavaScript |
| `WebMovieReviewFinal/Backend` | PHP API สำหรับหนัง รีวิว ความคิดเห็น แชต และสมาชิก |
| `WebMovieReviewFinal/Backend/database` | schema, PDO connection และ helper สำหรับ session |
