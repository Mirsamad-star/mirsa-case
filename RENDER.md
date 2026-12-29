# Render ga joylash (qisqa qo'llanma)

## 1. Yuklash

1. Shu papkani (`MIRSA_CASE`) GitHub ga yuklang.
2. Render da **New -> Blueprint** ni bosing va reponi tanlang. `render.yaml` fayli sozlamalarni o'zi oladi.
3. Render `ADMIN_PASSWORD` ni so'raydi. Kuchli parol yozing (masalan `MirsaAdmin2026!`). Bu parol repoda saqlanmaydi.
4. **Deploy** ni bosing. Build buyrug'i: `npm run install:all && npm run build`, start: `npm start`.

## 2. Admin panelga kirish

- Saytni oching -> **Kirish** (login).
- Login maydoniga administrator ID si `90053555858` (yoki `Mirsamad`) ni yozing.
- Parol: Render da kiritgan `ADMIN_PASSWORD`.
- Kirgandan keyin o'ng yuqorida **Admin** tugmasi chiqadi. Yoki to'g'ridan-to'g'ri `/admin` ga o'ting.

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
