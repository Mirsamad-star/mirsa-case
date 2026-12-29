# Render ga joylash (qisqa qo'llanma)

## 1. Yuklash

1. Shu papkani (`MIRSA_CASE`) GitHub ga yuklang.
2. Render da **New -> Blueprint** ni bosing va reponi tanlang. `render.yaml` fayli sozlamalarni o'zi oladi.
3. `render.yaml` da admin emaili `sunnatmirzaliyev98@gmail.com` va paroli `sunnat2026` qilib belgilangan. Xohlasangiz, Render dashboardida o'zgartiring.
4. **Deploy** ni bosing. Build buyrug'i: `npm run install:all && npm run build`, start: `npm start`.

## 2. Admin panelga kirish

- Saytni oching -> **Kirish** (login).
- Login maydoniga admin emaili `sunnatmirzaliyev98@gmail.com` ni yozing.
- Parol: `sunnat2026` (yoki Render dashboardida kiritgan `ADMIN_PASSWORD`).
- Kirgandan keyin admin panel avtomatik ochiladi. **Admin** havolasi yon menyuda ham chiqadi.

Server har ishga tushganda administrator akkauntini tekshiradi va parolni `ADMIN_PASSWORD` bilan moslaydi.
Shuning uchun admin panelga kirish har doim ishlaydi. Sayt ichida parolni o'zgartirsangiz,
Render da `ADMIN_SYNC_PASSWORD=0` qiling.

## 3. Muhim eslatmalar

- `render.yaml` da `COOKIE_SECURE=1` turadi, chunki Render HTTPS beradi.
- Bepul rejada disk doimiy emas: har deploy da baza yangilanadi. Doimiy saqlash uchun Render **Disks** qo'shib,
  mount path ni `/opt/render/project/src/backend/data` qilib bering.
- Rasmlar paket ichida: `frontend/public/items` (500 ta buyum rasmi) va `frontend/public/cases` (10 ta keys rasmi).
  Sayt tashqi rasm serveriga murojaat qilmaydi.
- Biror narsa ishlamasa, Render **Logs** da `[seed]` yozuvlarini ko'ring: u yerda administrator yaratilgani yoziladi.
