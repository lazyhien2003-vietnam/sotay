-- =====================================================================
--  03_dat_mat_khau.sql : đặt (hoặc đặt lại) mật khẩu đăng nhập app
--  Dùng khi chưa đăng nhập được bằng link email trên thiết bị nào.
--  Supabase → SQL Editor → New query → dán → sửa 2 dòng có dấu ← → Run.
--  Sau khi chạy: mở app → nhập email + mật khẩu → Đăng nhập.
--  Lưu ý: câu lệnh nằm trong lịch sử SQL Editor – đăng nhập xong nên
--  vào app → Cài đặt → Mật khẩu đăng nhập để đổi sang mật khẩu khác.
-- =====================================================================
do $$
declare
  owner_email text := 'email-cua-anh@gmail.com';   -- ← EMAIL ĐĂNG NHẬP APP
  new_pass    text := 'Mat-khau-tam-thoi-2027';    -- ← MẬT KHẨU (ít nhất 8 ký tự)
  n int;
begin
  if length(new_pass) < 8 then raise exception 'Mật khẩu cần ít nhất 8 ký tự.'; end if;
  update auth.users
     set encrypted_password = extensions.crypt(new_pass, extensions.gen_salt('bf')),
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         updated_at = now()
   where lower(email) = lower(trim(owner_email));
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'Chưa có tài khoản %. Tạo ở Authentication → Users → Add user → Create new user (tích Auto Confirm User).', owner_email;
  end if;
  raise notice 'Đã đặt mật khẩu cho %', owner_email;
end $$;
