## setup backend (phải ở folder backend)
cd backend
npm install
## setup frontend (phải ở trong frontendSE)
cd frontend
cd frontendSE
npm install
## Setup backend (phải ở folder backend)

```powershell
cd backend
npm install
npm start
```

## Stop postgres database
Stop-Service postgresql-x64-18


## setup database (phải ở folder CO3101-Programming-Intergration-Project nha)
Chạy ở folder gốc của project:

```powershell
docker compose up -d
```

## set up cho migration (ở trong folder backend)(nếu file chạy docker mọi người làm y chang thì chạy những lệnh ở dưới)
nếu có khác thì phải sửa thành $env:DATABASE_URL="postgres://<password>:postgre@localhost:5432/english_platform"
## seed database
$env:DATABASE_URL="postgres://postgres:postgres@localhost:5432/english_platform"
npx node-pg-migrate up --migrations-dir .\database\seed (dùng để seed data cho database)
npx node-pg-migrate down --migrations-dir .\database\seed (xóa hết những data đã seed)

## IMPORTANT!!!!
### CHẠY CÁC LỆNH LIÊN QUAN TỚI MIGRATION DATABASE
chạy ở folder root
<<<<<<< HEAD
Get-Content database/migrations/20261124_add_lesson_content.sql | docker compose exec -T postgres psql -U postgres -d english_platform
=======
Get-Content database/migrations/20261127_attempt_question_skill.sql | docker compose exec -T postgres psql -U postgres -d english_platform
>>>>>>> quiz-on-temp
                                |
                                |
                                tên file cần chạy, chỗ này thì type ra hết những file nằm trong database/migrations luôn
Get-Content database/migrations/20261015_add_target_skill.sql | docker compose exec -T postgres psql -U postgres -d english_platform
Get-Content database/migrations/20261016_set_default_learner_role.sql | docker compose exec -T postgres psql -U postgres -d english_platform
Get-Content database/migrations/20261025_reset_and_seed_course.sql | docker compose exec -T postgres psql -U postgres -d english_platform
Get-Content database/migrations/20261026_seed_chapters_and_lesson.sql | docker compose exec -T postgres psql -U postgres -d english_platform
Get-Content database/migrations/20261115_modify_prerequisite.sql | docker compose exec -T postgres psql -U postgres -d english_platform
Get-Content database/migrations/20261810_add_user_data.sql | docker compose exec -T postgres psql -U postgres -d english_platform
Get-Content database/migrations/20261127_attempt_question_skill.sql | docker compose exec -T postgres psql -U postgres -d english_platform
Get-Content database/migrations/20261127_lesson_skill_id.sql | docker compose exec -T postgres psql -U postgres -d english_platform



## migrate database
Get-Content database/migrations/20261015_add_target_skill.sql | docker compose exec -T postgres psql -U postgres -d english_platform
## verify migration
docker exec -it english_platform_db psql -U postgres -d english_platform 
docker compose exec postgres psql -U postgres -d english_platform -c "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'accounts' AND column_name = 'target_skill';"

## API tài khoản

### test sql
docker exec -it english_platform_db psql -U postgres -d english_platform

## để send request -> phải tải VSCode extension REST client
## fix lỗi bị error do sai password của docker postgre
-> do postgresql của máy chạy song song với docker postgresql trên cùng port 5432, vào window powershell với quyền admin chạy lệnh
Get-Service *postgres* (check xem window postgresql có đang chạy không Stopped, Running)
Stop-Service postgresql-x64-18
docker ps (nếu ra kết quả thì docker còn đang chạy)

CREATE COURSE DATA: {
  "category_id": "1",
  "title": "demo 9",
  "slug": "demo-9-d7f61e05-9ca0-47b9-9249-cde6ed81bdaf",
  "description": "An intensive IELTS Academic course designed to help learners improve their IELTS performance.",
  "prerequisite_text": "• Minimum English level: Intermediate (B1) or above\n• Recommended prior score: IELTS 5.5–6.0 or equivalent\n• A working microphone for speaking practice sessions\n• Commitment of 6–8 hours/week (class + homework)",
  "thumbnail_url": null,
  "prerequisite_skills": [],
  "expected_output_skills": []
}

```http
POST http://localhost:3000/accounts/register
Content-Type: application/json

{
  "email": "learner@example.com",
  "password": "a-secure-password",
  "full_name": "Test Learner"
}
```

Mật khẩu phải có ít nhất 8 ký tự. Backend lưu mật khẩu dưới dạng hash,
không lưu mật khẩu gốc.

### Yêu cầu khôi phục mật khẩu

```http
POST http://localhost:3000/auth/forgot-password
Content-Type: application/json

{
  "email": "learner@example.com"
}
```

Response luôn dùng thông báo chung để không tiết lộ email có tồn tại hay không.
Khi chưa tích hợp email, đặt `RESET_TOKEN_DEBUG=true` trong `backend/.env` để
nhận token trong response khi kiểm thử cục bộ. Không bật setting này trên
production.

### Đặt lại mật khẩu

```http
POST http://localhost:3000/auth/reset-password
Content-Type: application/json

{
  "token": "reset-token-from-email",
  "password": "a-new-secure-password"
}
```

Token reset có hiệu lực trong 30 phút và chỉ được sử dụng một lần.
