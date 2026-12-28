# Regression Prevention Registry (Muammolar va Tuzatishlar Reyestri)

Ushbu fayl loyihada yuz bergan va muvaffaqiyatli tuzatilgan har qanday xatolik (bug/error) ro'yxatini saqlaydi.
**Maqsad:** Loyihaga keyinchalik kiritiladigan o'zgarishlar ushbu xatolarni qaytadan yuzaga keltirmasligini (regression) ta'minlash.

> [!IMPORTANT]
> - Har qanday yangi xato yoki muammo yechilgandan so'ng, uni albatta ushbu reyestrga qo'shing!
> - Har qanday yangi kod yozish yoki tahrirlashdan oldin, ushbu reyestrni tekshirib chiqing!

---

## 📂 Ro'yxatga Olingan Muammolar

<!-- Yangi xatoliklarni ro'yxatning tepasiga (quyidagi qismga) qo'shing -->

### Mobil Bemorlar — qidiruv ikkinchi qatorga tushib kartalar katta qolishi
- **Sana:** 2026-12-28
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobilePatientsV2.jsx`](src/pages/MobilePatientsV2.jsx)
  - [`src/components/patients/PatientsDirectoryChrome.jsx`](src/components/patients/PatientsDirectoryChrome.jsx)
  - [`src/components/patients/PatientDirectoryCard.jsx`](src/components/patients/PatientDirectoryCard.jsx)
  - [`src/components/patients/patientsDirectory.css`](src/components/patients/patientsDirectory.css)
  - [`src/lib/patientsDirectoryUi.test.js`](src/lib/patientsDirectoryUi.test.js)
- **Muammo Tavsifi:** PR #178 dan keyin telefon Bemorlar sahifasida qidiruv to'liq kenglikda, Tezkor va `+ Yangi` esa yarim bo'sh ikkinchi qatorda turardi. Kartalar 48px avatar, ikki qatorli oxirgi tashrif va katta padding bilan 2–3 bemorni ko'rsatardi.
- **Sababi:** `@media (max-width: 430px)` qidiruv qatorini `flex-wrap` qilib, labelni `flex: 1 1 100%` qilgan. Karta meta bloki mobilida pastga tushib, tashrif yorlig'i va sana alohida qatorlarda chiqardi.
- **Qanday tuzatildi:** Qidiruv, Tezkor va `+ Yangi` bitta 38px qatorda. Filtr pillari 30px. Kartalar ~100px: 38px avatar, kesilgan ism, ixcham holat/qarz nishonlari, oxirgi tashrif bitta qatorda. Desktop `Patients.jsx` o'zgarmagan. Hero banner va `Jami bemor` qatori qaytarilmagan.
- **Qaytalamaslik choralari:** 430px da qidiruv qatorini wrap qilmang. Mobil kartaga 48px avatar yoki ikki qatorli oxirgi tashrifni qaytarmang. Desktop `Patients.jsx` ni o'zgartirmang. `node --test src/lib/patientsDirectoryUi.test.js src/lib/patientListDebt.test.js` o'tsin.

### Tish kartasi pastki tish rasmlari teskari
- **Sana:** 2026-12-28
- **Tuzatilgan Fayllar:**
  - [`src/lib/fdiNotation.js`](src/lib/fdiNotation.js)
  - [`src/lib/fdiNotation.test.js`](src/lib/fdiNotation.test.js)
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/components/patients/ProfessionalOdontogram.jsx`](src/components/patients/ProfessionalOdontogram.jsx)
  - [`src/components/patients/RealisticTooth.jsx`](src/components/patients/RealisticTooth.jsx)
- **Muammo Tavsifi:** PR #176 pastki FDI tartibini `48–41 | 31–38` ga qaytargach, pastki tish rasmlari eski tomonga qaragan holda qoldi. 48/47/46 ildizlari o'rta chiziqqa, 36/37/38 ildizlari ham o'rta chiziqqa qaragan edi.
- **Sababi:** Pastki Dizyner PNG lar Q3 chapda, Q4 o'ngda turgan eski swap tartibi uchun chizilgan. Tartib tiklangach `fdiChartImageFlip` o'chirilgan, shuning uchun rasmlar gorizontal teskari chiqqan.
- **Qanday tuzatildi:** `fdiChartImageFlip` pastki kvadrantlar (3/4/7/8) uchun yana `scaleX(-1)` beradi. FDI raqamlari, `O'ng`/`CHAP`, bosish va saqlangan tish id lari o'zgarmagan. Faqat tish rasmi oynalanadi. Telefon wizard pastki tishlari `rotate(180deg)` bilan allaqachon gorizontal oynalanadi, shuning uchun ularga qo'shimcha `scaleX` qo'yilmagan.
- **Qaytalamaslik choralari:** Pastki qatorni `38→31 | 41→48` ga qaytarmang. Pastki PNG larni oynasiz qoldirmang — 48/47/46 ildizi chapga, 36/37/38 ildizi o'ngga qarashi kerak. Yuqori PNG larni oynalamang. Telefon `rotate(180deg)` ustiga pastki `scaleX(-1)` qo'shmang. `node --test src/lib/fdiNotation.test.js src/lib/implantFdiChart.test.js` va `node scripts/assert-odontogram-fdi.mjs` o'tsin.

### Tezkor SUMMA — ramkasiz maydon va ajratilmagan nollar
- **Sana:** 2026-12-28
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/WalkInIntakeSections.jsx`](src/components/patients/WalkInIntakeSections.jsx)
  - [`src/lib/walkInBilling.js`](src/lib/walkInBilling.js)
  - [`src/lib/walkInBilling.test.js`](src/lib/walkInBilling.test.js)
  - [`scripts/assert-walkin-tezkor.mjs`](scripts/assert-walkin-tezkor.mjs)
- **Muammo Tavsifi:** TEZKOR «Yangi bemor qo'shish» oynasida `XIZMAT` ramkali input edi, `SUMMA` esa chegarasiz `100000` ko'rinardi. Mingliklar bo'sh joy bilan ajralmasdi.
- **Sababi:** Desktop Summa oddiy `<input>` edi va classda `border` yo'q edi. Katalog narxi ba'zan formatlansa ham, yozish paytida guruhlash yo'q edi.
- **Qanday tuzatildi:** Summa Xizmat bilan bir xil yumaloq ramkali input oldi. Qiymat katalogdan va yozishda `100 000` kabi bo'sh joy bilan chiqadi. Saqlanadigan summa butun sonligicha qoladi. Bo'sh/nol holatda placeholder `0` ko'rinadi.
- **Qaytalamaslik choralari:** Desktop Summa classidan `border border-slate-200` ni olib tashlamang. `formatWalkInAmountDisplay` / `nextWalkInAmountInput` ni chetlab o'tmang. `node --test src/lib/walkInBilling.test.js` o'tsin.

### Tezkor — REJA/YAKUN olib tashlandi, Xizmat + Summa bitta Saqlash
- **Sana:** 2026-12-28
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/components/patients/WalkInIntakeSections.jsx`](src/components/patients/WalkInIntakeSections.jsx)
  - [`src/lib/walkInBilling.js`](src/lib/walkInBilling.js)
  - [`src/components/patients/QuickPatientModal.jsx`](src/components/patients/QuickPatientModal.jsx)
- **Muammo Tavsifi:** TEZKOR «Yangi bemor qo'shish» oynasida BEMOR → REJA → YAKUN qadamlari turardi. Walk-in qabul uchun xizmat qidiruvi va summa birinchi oynada, bitta Saqlash bilan yopilishi kerak edi.
- **Sababi:** Tezkor oqim to'liq `NewPatientFlow` sehrgarini ochardi. Xizmat chiplari va alohida to'lov/qarz bloki bir bosishlik qabulni uzaytirardi.
- **Qanday tuzatildi:** Walk-in rejimida stepper yashirin. Ixtiyoriy Xizmat combobox va tahrirlanadigan Summa qo'shildi. Katalogdan tanlansa narx to'ldiriladi, qo'lda o'zgartirish mumkin. Saqlash bemorni yozadi; xizmat va summa bo'lsa yakunlangan reja, `Debt`, default `Cash` `Income` va `syncPatientBalance`. Bemorlar sahifasidagi sehrgar o'zgarmagan.
- **Qaytalamaslik choralari:** Bemorlar sahifasidagi `NewPatientFlow` ga `isWalkIn` bermang. Walk-in qarzini reja ustiga ikkinchi marta qo'shmang. Tezkor oynaga REJA/YAKUN stepperini qaytarmang. `node --test src/lib/walkInBilling.test.js` o'tsin.

### Implant rejasi Qarzdorlikka yozilmaydi va REJA SUMMASI ikki marta hisoblanadi
- **Sana:** 2026-12-27
- **Tuzatilgan Fayllar:**
  - [`src/lib/paymentDebt.js`](src/lib/paymentDebt.js)
  - [`src/lib/visitFlow.js`](src/lib/visitFlow.js)
  - [`src/lib/treatmentDelete.js`](src/lib/treatmentDelete.js)
  - [`src/lib/toothChartPlanSum.js`](src/lib/toothChartPlanSum.js)
  - [`src/components/patients/ToothChartCard.jsx`](src/components/patients/ToothChartCard.jsx)
  - [`src/lib/implantPlanDebt.test.js`](src/lib/implantPlanDebt.test.js)
  - [`src/lib/patientBalance.test.js`](src/lib/patientBalance.test.js)
  - [`src/lib/patientListDebt.test.js`](src/lib/patientListDebt.test.js)
  - [`src/lib/retest0712.test.js`](src/lib/retest0712.test.js)
- **Muammo Tavsifi:** Implant saqlangach `Implantlar` rejasi va Debt qatori yozilardi, lekin bemor kartasidagi `Qarzdorlik` planned implantni hisoblamasdi. `REJA SUMMASI` esa tishsiz implant xizmatlarini rejadagi har bir tishga qayta qo'shib 36 950 000 ko'rsatardi. Tashrif to'lovi `patients.total_debt` ni Debt qatorlari yig'indisiga yozib ledgerdan ajratardi.
- **Sababi:** `isAcceptedPlan` planned implant rejasini faqat biror qator boshlanganda qabul qilardi. `flattenPlanServices` bo'sh tishni `plan.tooth_number` (`18, 27`) ga meros qilib, case-level narxni ikki tishga yoyar edi. `visitFlow.currentPatientDebt` barcha Debt qatorlarini jamlar edi.
- **Qanday tuzatildi:** Planned implant rejasi boshqa planned davolash rejasi kabi darhol qarzga kiradi. Bekor/draft va boshlanmagan uchrashuv rejasi qoidalari saqlangan. Debt qatori reja ustiga qo'shilmaydi. Tishsiz implant xizmati `REJA SUMMASI` da bir marta hisoblanadi. Tashrif qarzi `ledgerForPatient` / `storedPatientBalance` bilan yoziladi.
- **Qaytalamaslik choralari:** Planned implantni yana `isAcceptedPlan` dan chiqarmang. Debt qatorini reja summasiga qo'shmang. Bo'sh tishli xizmatga `plan.tooth_number` ni qaytarmang. `visitFlow` da Debt qatorlari yig'indisiga qaytmang. `node --test src/lib/implantPlanDebt.test.js src/lib/patientBalance.test.js src/lib/patientListDebt.test.js src/lib/retest0712.test.js` o'tsin. Ko'rish effektida `Patient.update` qaytarmang.

### Tish kartasi pastki qator FDI tartibi teskari
- **Sana:** 2026-12-27
- **Tuzatilgan Fayllar:**
  - [`src/lib/fdiNotation.js`](src/lib/fdiNotation.js)
  - [`src/components/patients/ToothChartCard.jsx`](src/components/patients/ToothChartCard.jsx)
  - [`src/components/patients/ProfessionalOdontogram.jsx`](src/components/patients/ProfessionalOdontogram.jsx)
  - [`src/lib/treatmentPlanPdf.js`](src/lib/treatmentPlanPdf.js)
  - [`src/lib/fdiNotation.test.js`](src/lib/fdiNotation.test.js)
- **Muammo Tavsifi:** Tish kartasi pastki jag'ida bemorning o'ng tomoni chapda turishi kerak edi. PR #160 dan keyin pastki qator `38→31 | 41→48` bo'lib, 11 ostida 31, 21 ostida 41 chiqardi. `O'ng` / `CHAP` yorliqlari ham pastki jag'da almashgan edi.
- **Sababi:** Pastki kvadrantlar molyarlar chetda tursin deb almashtirilgan, lekin FDI "bemorga qaragan" tartib saqlanmagan. Pastki PNG lar `scaleX(-1)` qilingan.
- **Qanday tuzatildi:** Umumiy tartib `src/lib/fdiNotation.js` da: yuqori `18→11 | 21→28`, pastki `48→41 | 31→38`; sut tishlari `55→51 | 61→65` / `85→81 | 71→75`. Pastki `O'ng` chapda, `CHAP` o'ngda. Ichki id (`lr1`, `ll8`) va bazadagi FDI raqamlari o'zgarmagan. Pastki rasmlar yana oynasiz.
- **Qaytalamaslik choralari:** Pastki qatorni `38→31 | 41→48` ga qaytarmang. 11 ostida 41, 21 ostida 31 tursin. Pastki Dizyner PNG larni `fdiChartImageFlip` orqali oynalang; yuqori PNG larni oynalamang. `node --test src/lib/fdiNotation.test.js src/lib/implantFdiChart.test.js` va `node scripts/assert-odontogram-fdi.mjs` o'tsin. Yangi `api/` funksiya qo'shmang.

### Desktop Jadval — shifokor sarlavhasi vertikal skrollda yopishmaydi
- **Sana:** 2026-12-27
- **Tuzatilgan Fayllar:**
  - [`src/components/appointments/DoctorDayGrid.jsx`](src/components/appointments/DoctorDayGrid.jsx)
  - [`src/index.css`](src/index.css)
  - [`src/lib/dayGridStickyHeader.test.js`](src/lib/dayGridStickyHeader.test.js)
- **Muammo Tavsifi:** Desktop `/appointments` Jadvalda vertikal skrollda `VAQT` burchagi joyida qolardi, shifokor ustun sarlavhalari esa yuqoriga chiqib ketardi va yonida oq bo'shliq qolardi.
- **Sababi:** Sarlavha `className` ida `sticky` dan keyin `relative` bor edi. `cn()` `tailwind-merge` orqali `sticky` ni olib tashlardi, element `position: relative` bo'lib qolardi.
- **Qanday tuzatildi:** Shifokor sarlavhasidan `relative` olib tashlandi, `sticky top-0` qoldirildi. CSS ham `.doc-grid-sticky-doctor` uchun `position: sticky; top: 0` beradi.
- **Qaytalamaslik choralari:** `doc-grid-sticky-doctor` classiga `relative` qaytarmang. `cn()`/`twMerge` `sticky` ni saqlashi kerak. `node --test src/lib/dayGridStickyHeader.test.js` o'tsin.

### clinic-staff 405 va Jadval sticky shifokor sarlavhasi
- **Sana:** 2026-12-27
- **Tuzatilgan Fayllar:**
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`api/auth.js`](api/auth.js)
  - [`api/_lib/http.js`](api/_lib/http.js)
  - [`src/components/appointments/DoctorDayGrid.jsx`](src/components/appointments/DoctorDayGrid.jsx)
  - [`src/index.css`](src/index.css)
- **Muammo:** Non-admin/doctor hisobida `/appointments` shifokor ustunlari yo'qolardi: `POST /api/auth?action=clinic-staff` 405 qaytarardi. Desktop Jadvalda vertikal skrollda shifokor ismi/mutaxassisligi oqarib ketardi yoki kartalar ostida qolardi.
- **Sababi:** Backend `clinic-staff` ni faqat GET qilib qo'ygan, frontend `crmAuthApi` esa default POST yuborgan. Sticky sarlavha `z-30` edi, qabul kartalari ham `z-30`; `overflow-hidden` sticky paint ni kesardi.
- **Qanday tuzatildi:** Frontend GET yuboradi, body yo'q. Backend `clinic-staff` GET va POST ni qabul qiladi, DELETE/PUT 405. Auth, klinika scope va maydon proyeksiyasi o'zgarmagan. Sticky sarlavha opaque oq fon, `z-40`/`z-50`, kartalar `z-10`.
- **Qaytalamaslik choralari:** `clinic-staff` ni yana faqat POST qilmang. GET so'rovga body qo'shmang. Sticky sarlavhani karta `z-index` idan pastga tushirmang. `node --test src/lib/clinicStaffMethod.test.js src/lib/dayGridStickyHeader.test.js src/lib/staffDirectory.test.js` o'tsin. Yangi `api/` funksiya qo'shmang.

### save-staff — non-admin o'chirish va maxfiy maydonlar
- **Sana:** 2026-12-26
- **Tuzatilgan Fayllar:**
  - [`api/auth.js`](api/auth.js)
  - [`api/_lib/staffWriteGuard.js`](api/_lib/staffWriteGuard.js)
- **Muammo:** Staff-granted non-admin `save-staff` orqali owner/adminni o'chira olardi va service role #154 jadval triggerini chetlab o'tardi.
- **Sababi:** `deleteStaff` faqat `canManageStaff` ni tekshirardi. `supabaseAdmin()` yozuvida `jwt_user_id()` bo'sh.
- **Qanday tuzatildi:** Non-admin owner/admin va o'zini o'chira olmaydi. Non-admin faqat name, full_name, phone, specialty, color, username, is_active ni o'zgartiradi. workingHours, notes, pay, role, page_access, clinic_id 403. Create da rol non-admin, pay e'tiborsiz.
- **Qaytalamaslik choralari:** `save-staff` da non-admin uchun maxfiy maydon yozilmasin. `node --test src/lib/staffWriteGuard.test.js` o'tsin.

### Sozlamalar ish kunlari, jadval ko‘rinishi va assistent roli
- **Sana:** 2026-12-27
- **Tuzatilgan Fayllar:**
  - [`src/pages/Settings.jsx`](src/pages/Settings.jsx)
  - [`src/pages/MobileSettings.jsx`](src/pages/MobileSettings.jsx)
  - [`src/lib/clinicHours.js`](src/lib/clinicHours.js)
  - [`src/lib/bookingHours.js`](src/lib/bookingHours.js)
  - [`src/lib/scheduleDoctors.js`](src/lib/scheduleDoctors.js)
  - [`src/lib/roleNav.js`](src/lib/roleNav.js)
  - [`api/auth.js`](api/auth.js)
- **Muammo Tavsifi:** Klinika sozlamalarida faqat ish soatlari bor edi, hafta kunlari yo‘q edi. Egası/admin har doim jadval ustunida chiqardi. Assistent roli yo‘q edi.
- **Sababi:** Kalendar yakshanbani qattiq yopiq deb olardi. Shifokor ustuni `role === 'doctor' || role === 'admin'` edi. `save-staff` faqat admin/doctor/receptionist qabul qilardi.
- **Qanday tuzatildi:** Ish kunlari `clinics.working_hours` matnida saqlanadi, default Du–Sha. Jadval `show_on_schedule` ni `users.notes` `[TECH_DATA]` dan o‘qiydi. Assistent default faqat bemor va qabul sahifalarini ochadi.
- **Qaytalamaslik choralari:** `node --test src/lib/scheduleDoctors.test.js src/lib/settingsUiP2.test.js` o‘tsin. Yangi `api/` funksiya qo‘shmang. Prod DB migratsiya qilmang. Receptionistni shifokor ustuniga qo‘ymang. Assistentga to‘lov/xodim/hisobotni sukut bo‘yicha ochmang.

### Uchrashuvlar — kalendar tili, qisqa kartalar va dam olgan shifokor ustunlari
- **Sana:** 2026-12-27
- **Tuzatilgan Fayllar:**
  - [`src/components/ui/calendar.jsx`](src/components/ui/calendar.jsx)
  - [`src/lib/weekdayLabels.js`](src/lib/weekdayLabels.js)
  - [`src/components/appointments/DoctorDayGrid.jsx`](src/components/appointments/DoctorDayGrid.jsx)
  - [`src/lib/bookingHours.js`](src/lib/bookingHours.js)
  - [`src/lib/dayGridLayout.js`](src/lib/dayGridLayout.js)
  - [`src/pages/Appointments.jsx`](src/pages/Appointments.jsx)
- **Muammo Tavsifi:** `/appointments` sana tanlash oynasi inglizcha `December 2026` va `Su Mo Tu` ko'rsatardi. 30 daqiqalik kartada vaqt qatori kesilardi. Sidebar ochiq 1280px da oxirgi shifokor ustuni nishoni qirqilardi. Dam olgan shifokorlar kulrang ustun bo'lib turardi.
- **Sababi:** `Calendar` `react-day-picker` ning standart ingliz formatidan foydalanardi. Soat qatori 56px, 30 daqiqalik karta ~24px, ichida ikki qator matn bor edi. Ustun sarlavhasida ism, mutaxassislik va nishon bir qatorga sig'masdi. Setka `workingHours.active === false` shifokorlarni yashirmasdi.
- **Qanday tuzatildi:** Kalendar ilova tilidagi oy va dushanbadan boshlangan kunlarni chiqaradi. Qisqa kartalar ism va vaqtni bitta qatorda ko'rsatadi. Ustunlar 1280–1440 da 3–4 shifokorga sig'adi, ko'p shifokorda gorizontal skroll qoladi. Dam olgan shifokor yashirinadi; shu kuni qabuli bo'lsa ustun qoladi. Hech kim ishlamasa bo'sh holat chiqadi.
- **Qaytalamaslik choralari:** `node --test src/lib/calendarLocale.test.js src/lib/doctorsVisibleOnSchedule.test.js src/lib/dayGridLayout.test.js` o'tsin. Kalendarni ingliz `December` / `Su Mo` ga qaytarmang. 30 daqiqalik kartaga ikki qator matnni qaytarmang. Qabuli bor dam olgan shifokor ustunini yashirmang.

### Desktop haftalik: tashqari yorliq kesiladi, kartalar ustma-ust
- **Sana:** 2026-12-26
- **Tuzatilgan Fayllar:**
  - [`src/components/appointments/CalendarView.jsx`](src/components/appointments/CalendarView.jsx)
  - [`src/components/appointments/DoctorDayGrid.jsx`](src/components/appointments/DoctorDayGrid.jsx)
  - [`src/lib/calendarGridSlots.js`](src/lib/calendarGridSlots.js)
- **Muammo Tavsifi:** Desktop vaqt ustunida `Ish vaqtidan` kesilardi. Haftalikda Aliyev 15:00 kartasi barcha shifokorlar oynasi tufayli belgilanmasdi. Barchasida bir vaqtdagi ikki karta ustma-ust tushardi.
- **Sababi:** To'liq yorliq 56px ustunga sig'masdi. Qator soyasi `slotsForDoctors` birlashmasidan olinardi. Haftalik kartalar `inset-x` bilan bir katakda ustma-ust chizilardi.
- **Qanday tuzatildi:** Vaqt ustuni `Tashqari` / `Вне граф.` / `Off-hours`, to'liq matn `title`/`aria-label`. Karta o'z shifokori soatiga qarab belgilanadi. Bir katakdagi kartalar yonma-yon bo'linadi.
- **Qaytalamaslik choralari:** Haftalik kartani barcha shifokorlar oynasiga qarab belgilamang. Bir katakdagi kartalarni ustma-ust qo'ymang. `node --test src/lib/calendarGridSlots.test.js` o'tsin.

### Kalendar: ish vaqtidan tashqari uchrashuv setkada yo'qoladi
- **Sana:** 2026-12-26
- **Tuzatilgan Fayllar:**
  - [`src/lib/calendarGridSlots.js`](src/lib/calendarGridSlots.js)
  - [`src/pages/MobileAppointmentsV2.jsx`](src/pages/MobileAppointmentsV2.jsx)
  - [`src/components/appointments/CalendarView.jsx`](src/components/appointments/CalendarView.jsx)
  - [`src/components/appointments/DoctorDayGrid.jsx`](src/components/appointments/DoctorDayGrid.jsx)
  - [`src/components/appointments/DayStageCard.jsx`](src/components/appointments/DayStageCard.jsx)
- **Muammo Tavsifi:** Shanba ish vaqti 14:00 da tugasa, admin 15:00 ga yozgan uchrashuv qidiruvda bor edi, lekin mobil kun setkasida va desktop haftalik ko'rinishda chiqmasdi.
- **Sababi:** Qatorlar faqat `slotsForDoctors` ish oynasidan chizilardi. 15:00 sloti yo'qligi uchun karta hech qayerga tushmasdi. Desktop kun setkasi soat oralig'ini uchrashuvgacha cho'zardi, lekin tashqari yorlig'i yo'q edi.
- **Qanday tuzatildi:** Ish soatlari saqlanadi, so'ng kun/haftadagi eng erta va kech uchrashuv slotigacha qatorlar cho'ziladi. Tashqari qator va kartalar muted fon va `appointments.outsideWorkingHours` yorlig'ini oladi. Bo'sh tashqari slot yangidan band qilinmaydi.
- **Qaytalamaslik choralari:** `slotsForDoctors` natijasini uchrashuvsiz qoldirmang. Bo'sh tashqari qatorga `free-slot` tugmasini qaytarmang. `node --test src/lib/calendarGridSlots.test.js` o'tsin. Ish vaqti qoidalari va #154 triggerini o'zgartirmang.

### Shifokor clinic-staff xatosi va faktura summasi
- **Sana:** 2026-12-26
- **Tuzatilgan Fayllar:**
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/pages/Appointments.jsx`](src/pages/Appointments.jsx)
  - [`src/components/appointments/AppointmentModal.jsx`](src/components/appointments/AppointmentModal.jsx)
  - [`src/components/treatments/TreatmentPlanInvoice.jsx`](src/components/treatments/TreatmentPlanInvoice.jsx)
  - [`api/auth.js`](api/auth.js)
- **Muammo:** `clinic-staff` xatosi qabul sahifasida yutilardi va shifokor ro'yxati bo'sh qolardi. Uzun xizmat nomida summa `2 250 / 000 / so'm` bo'lib sinardi. `clinic-staff` `actorFrom` ni ikki marta chaqirardi.
- **Sababi:** `User.list` xato tashlardi, sahifa uni ko'rsatmasdi. Summa katagi `whitespace-nowrap` siz edi.
- **Qanday tuzatildi:** Shifokorga tarjima qilingan banner/toast. Fallback faqat o'z qatori (`user_data` yoki own-row SELECT), `workingHours` shu qatordan. Summalar `whitespace-nowrap`. `clinicStaff` tayyor `actor` oladi.
- **Qaytalamaslik choralari:** Shifokorga `clinic-staff` xatosidan keyin klinika `users` listingini qaytarmang. Faqat o'z qatori. Faktura summalarini qatorga bo'lmang.

### users SELECT — shifokor faqat o'z qatorini ko'radi
- **Sana:** 2026-12-26
- **Tuzatilgan Fayllar:**
  - [`supabase/migrations/20261226120000_users_select_self_or_admin.sql`](supabase/migrations/20261226120000_users_select_self_or_admin.sql)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`api/auth.js`](api/auth.js)
- **Muammo:** Klinika a'zosi barcha `users` qatorlarini o'qiy olardi. Staff-page grant SELECT ni kengaytirmasligi kerak, lekin xodimlar UI ishlashi kerak.
- **Sababi:** `crm_users_select` faqat `clinic_id` ni tekshirardi. UPDATE/DELETE staff grant ga ruxsat beradi, SELECT esa yo'q.
- **Qanday tuzatildi:** SELECT: platform admin, klinika admin/owner, yoki o'z qatori. Staff-granted listing `clinic-staff` orqali; `STAFF_GRANTED_SEES_PAY=false` pay maydonlarini yashiradi. Hamkasb yozuvlari `save-staff` orqali.
- **Qaytalamaslik choralari:** Migratsiyani agent `db push` qilmasin. SELECT policy ga `staff_page_granted` qo'shilmasin. Rollback `20261118120400` dagi `crm_users_select` ni tiklaydi. `node --test src/lib/usersSelectRls.test.js` o'tsin.

### Hisob-faktura to'lov jadvali va shifokor users fallback
- **Sana:** 2026-12-26
- **Tuzatilgan Fayllar:**
  - [`src/components/treatments/TreatmentPlanInvoice.jsx`](src/components/treatments/TreatmentPlanInvoice.jsx)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`api/auth.js`](api/auth.js)
- **Muammo:** 6–8 qatorli hisob-faktura 2 sahifa chiqardi, chunki to'lov bo'lmasa ham TO'LOVLAR jadvali chizilardi. `clinic-staff` xato yoki 429 bo'lsa shifokor `users` ni to'g'ridan-to'g'ri o'qib notes va maosh olardi.
- **Sababi:** `paid_amount === 0` da ham pending qator ko'rsatilardi. `fetchServerClinicStaff` null qaytarib supabase fallback ochardi. Rate limit IP bo'yicha edi.
- **Qanday tuzatildi:** To'lov yo'q bo'lsa jadval yashirinadi. Shifokor listing fallback olib tashlandi, tarjima qilingan xato. Rate limit user id bo'yicha, IP uchun keng shift.
- **Qaytalamaslik choralari:** Shifokorga `clinic-staff` xatosidan keyin `from('users')` listing qaytarmang. To'lovsiz fakturada TO'LOVLAR jadvalini qayta chiqarmang.

### Shifokor users.notes va hisob-faktura footer sahifasi
- **Sana:** 2026-12-26
- **Tuzatilgan Fayllar:**
  - [`src/lib/staffDirectory.js`](src/lib/staffDirectory.js)
  - [`api/auth.js`](api/auth.js)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/components/invoices/invoicePaper.css`](src/components/invoices/invoicePaper.css)
  - [`src/components/treatments/TreatmentPlanInvoice.jsx`](src/components/treatments/TreatmentPlanInvoice.jsx)
- **Muammo:** `getUsers` / `User.list` shifokorga `users.notes` ichidagi `[TECH_DATA]` ni qaytarardi. Hisob-faktura pastki izohi ba'zan yolg'iz 2-sahifaga tushardi. `applyDiscountOnly` chaqirilmasdi.
- **Sababi:** Klinika a'zosi `users` qatorini to'liq o'qiydi. Chop etishda `@page` chekkasi va konteyner paddingi ustma-ust, imzo `pt-14` va footer `mt-6` varaqni oshirardi.
- **Qanday tuzatildi:** `/api/auth?action=clinic-staff` rol bo'yicha javob beradi. Owner/admin avvalgidek. Shifokor `id`, `name`, `role`, `color`, `workingHours` oladi; o'z yozuvida `phone` va `page_access` ham bor. Xom `notes` yo'q. Chop etishda vertikal padding olib tashlandi, imzo+footer `break-inside: avoid`.
- **Qaytalamaslik choralari:** Shifokor ro'yxatiga `notes`, maosh yoki vault qaytarmang. `node --test src/lib/staffDirectory.test.js` o'tsin. Yangi `api/` funksiya qo'shmang. RLS/migratsiya yozmang. Faktura footerini imzodan ajratib yubormang.

### Tezkor — kichik modal o‘rniga to‘liq ro‘yxat va walk-in to‘lov
- **Sana:** 2026-12-27
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/QuickPatientModal.jsx`](src/components/patients/QuickPatientModal.jsx)
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/components/patients/WalkInIntakeSections.jsx`](src/components/patients/WalkInIntakeSections.jsx)
  - [`src/lib/walkInBilling.js`](src/lib/walkInBilling.js)
- **Muammo Tavsifi:** TEZKOR faqat ism, familiya va telefon so‘raydigan kichik oynani ochardi. Walk-in bemorga to‘liq karta, xizmat va qisman to‘lov kerak edi.
- **Sababi:** Tezkor oqim `QuickPatientModal` ichida alohida qisqa forma edi.
- **Qanday tuzatildi:** TEZKOR `NewPatientFlow` ni `isWalkIn` rejimida ochadi. Birinchi qadamda xizmat qidiruvi va to‘lov/qarz bo‘limi bor. Saqlashda reja, `Debt` va ixtiyoriy `Income` yoziladi, balans `syncPatientBalance` bilan yangilanadi. Bemorlar sahifasidagi oddiy `Yangi bemor` oqimi `isWalkIn` siz qoladi.
- **Qaytalamaslik choralari:** Bemorlar sahifasidagi `NewPatientFlow` ga `isWalkIn` bermang. Walk-in qarzini reja ustiga ikkinchi marta qo‘shmang. `node --test src/lib/walkInBilling.test.js` o‘tsin.

### Implant qo‘shimcha xizmat — standart toifalar qulflangan va qo‘shaloq plus
- **Sana:** 2026-12-27
- **Tuzatilgan Fayllar:**
  - [`src/lib/extraServiceCategories.js`](src/lib/extraServiceCategories.js)
  - [`src/lib/extraServiceCategories.test.js`](src/lib/extraServiceCategories.test.js)
  - [`src/components/implants/ExtraServiceCategoryControls.jsx`](src/components/implants/ExtraServiceCategoryControls.jsx)
  - [`src/components/implants/ExtraServicesManagerModal.jsx`](src/components/implants/ExtraServicesManagerModal.jsx)
  - [`src/components/implants/ExtraServicesSection.jsx`](src/components/implants/ExtraServicesSection.jsx)
- **Muammo Tavsifi:** `Ortopediya`, `Komponent`, `Jarrohlik`, `Regeneratsiya`, `Boshqa` toifalarini o‘zgartirib yoki o‘chirib bo‘lmasdi. Katalog tugmasi `+ + Yangi xizmat qo'shish` ko‘rinardi. `Ortopediya` filtri ba’zan 17 ta xizmat bo‘lsa ham bo‘sh chiqardi.
- **Sababi:** Rename/delete faqat maxsus toifalar uchun ochiq edi. Built-in ro‘yxat har yuklashda qayta qo‘shilardi. Tugma ikonkasidagi `Plus` va tarjimadagi `+` birga chiqardi. Filtr `s.category !== selectedCategory` bilan aniq solishtirardi, `Orthopedics` / `Ортопедия` kabi nomlar mos kelmasdi.
- **Qanday tuzatildi:** Klinika istalgan toifani rename/delete qiladi. v2 holat `{ version, categories, aliases }` `clinic_extra_service_categories_v1:<clinicId>` da saqlanadi, o‘chirilgan defaultlar qayta tiklanmaydi. Xizmatlar rename da yangi nomga o‘tadi, delete da qolgan fallback toifaga o‘tadi. Oxirgi toifa o‘chirilmaydi. uz/ru/en aliaslar normalizatsiya qilinadi. `addNew` tarjimasidan `+` olib tashlandi, tugmada bitta `Plus` ikonkasi qoldi.
- **Qaytalamaslik choralari:** Built-in toifani qulflamang. O‘chirilgan defaultni keyingi load da qayta qo‘shmang. Katalog kalitini clinicId siz o‘qimang. `addNew` ga `+` qaytarmang, chunki tugmada `Plus` ikonkasi bor. `node --test src/lib/extraServiceCategories.test.js` o‘tsin.

### Implant faktura — RU chop etishda «коронка» narxga tegadi
- **Sana:** 2026-12-26
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ImplantWizardFactura.jsx`](src/components/implants/ImplantWizardFactura.jsx)
  - [`src/components/implants/implantFactura.css`](src/components/implants/implantFactura.css)
  - [`scripts/assert-implant-factura.mjs`](scripts/assert-implant-factura.mjs)
- **Muammo Tavsifi:** RU chop etishda sirkoniy qatorida `коронка` narxga yopishardi: `коронка1 200 000`. `keep-all` uzun `Циркониевая` so‘zini tor nom ustunidan narx ustuniga chiqarardi.
- **Sababi:** Ichki yorliq `Циркониевая коронка` bir blokda edi va so‘z sig‘masa keyingi katakka oqib o‘tardi. Narx ustuni bilan oraliq 3px edi.
- **Qanday tuzatildi:** Chop etish varag‘i 375px da ham A4 kengligida qoladi. Sub-row `flex`: yorliq `flex: 1 1 0`, narx `flex: 0 0 auto`, `padding-left: 4px`. Nom `Циркониевая` va `коронка (стандарт)` so‘z chegarasida o‘raladi. Pul `ifc-money` nowrap qoladi.
- **Qaytalamaslik choralari:** Print sub-row ni yana tor gridga qaytarmang. 375px print da nom ustunini 0 qilmang. Yorliq va narx oralig‘ini 4px dan kam qilmang. `node scripts/assert-implant-factura.mjs` 6 ta PDF da `pdftotext -layout` va glyph oralig‘ini tekshiradi.

### Implant faktura — chop etishda so‘z o‘rtasidan sinishi
- **Sana:** 2026-12-26
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ImplantWizardFactura.jsx`](src/components/implants/ImplantWizardFactura.jsx)
  - [`src/components/implants/implantFactura.css`](src/components/implants/implantFactura.css)
  - [`scripts/assert-implant-factura.mjs`](scripts/assert-implant-factura.mjs)
- **Muammo Tavsifi:** Chop etishda `Sirkoniy koronka` ostidagi yorliqlar so‘z o‘rtasidan singan: `(standart` / `)`, `Цирконие` / `вая`, `(standar` / `d)`. Umumiy summa ham `4` / `900 000` bo‘lib ajralishi mumkin edi.
- **Sababi:** Print CSS barcha yorliqlarga `overflow-wrap: break-word` qo‘ygan. `.ifc-family` sarlavhasi 68px da qotirilgan, ichki yorliq 7.5px. Pul summasi oddiy bo‘shliq bilan yozilgani uchun qator oxirida bo‘linardi.
- **Qanday tuzatildi:** Print da so‘z ichida sindirish yo‘q. Faqat xizmat nomi bo‘sh joydan o‘raladi. Sirkoniy sarlavha `min-content` oladi. Qavs ichidagi daraja alohida qator. Pul summalari `ifc-money` va `nowrap`.
- **Qaytalamaslik choralari:** Print da `overflow-wrap: break-word` yoki `word-break: break-all` qaytarmang. `.ifc-family` ni yana 68px qilib qotirmang. Pul summasini `nowrap` siz qoldirmang. Chop etish 1 sahifada qolsin. `node scripts/assert-implant-factura.mjs` o‘tsin.

### Implant faktura — chop etishda PMMA yorlig‘i narxga yopishadi
- **Sana:** 2026-12-26
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/implantFactura.css`](src/components/implants/implantFactura.css)
  - [`scripts/assert-implant-factura.mjs`](scripts/assert-implant-factura.mjs)
- **Muammo Tavsifi:** Chop etishda o‘ng ustundagi `Vaqtinchalik koronka PMMA` / `Временная коронка PMMA` yorlig‘i o‘z narxi `265 000` ustiga chiqardi. Ekran va mobil kartalar to‘g‘ri edi.
- **Sababi:** Print CSS `.ifc-label-main` ni `white-space: nowrap` qilib qo‘ygan, nom ustuni esa tor qolgan. Uzun yorliq bir qatorda sig‘may, narx katagiga oqib o‘tgan.
- **Qanday tuzatildi:** Chop etishda nom ustuni `min-width: 0` va `overflow-wrap: break-word` bilan 2 qatorga o‘raladi. Narx, soni va jami kataklari `white-space: nowrap` va `flex-shrink: 0`.
- **Qaytalamaslik choralari:** Print da `.ifc-label-main` ni yana `nowrap` qilmang. Narx kataklarini qisqartirmang. Chop etish 1 sahifada qolsin. `node scripts/assert-implant-factura.mjs` o‘tsin.

### Implant faktura — o‘ng ustundagi bezak ikonkalari
- **Sana:** 2026-12-26
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ImplantWizardFactura.jsx`](src/components/implants/ImplantWizardFactura.jsx)
  - [`src/components/implants/implantFactura.css`](src/components/implants/implantFactura.css)
  - [`scripts/assert-implant-factura.mjs`](scripts/assert-implant-factura.mjs)
- **Muammo Tavsifi:** Implant hisob-fakturasining o‘ng xizmat ustunida Multi unit oldida oltin abutment belgisi, Sirkoniy koronka (standart / estetik / premium) qatorlarida esa kichik toj belgilari turardi. Chapdagi brend vintlari qolishi kerak edi.
- **Sababi:** `rightSlots` Multi unit ga `icon: 'unit'` bergan, `FamilyBox` esa har bir sirkoniy qatoriga `ImplantCrownIcon` chizgan.
- **Qanday tuzatildi:** O‘ng ustundagi bezak ikonkalar olib tashlandi. Chap ustundagi Megagen, Osstem, Dentium, Straumann, Nobel Biocare vint belgilari qoldi. Yorliq, narx, soni va jami ustunlari o‘z joyida.
- **Qaytalamaslik choralari:** Multi unit yoki sirkoniy qatorlariga `ifc-icon-unit` / `ifc-icon-mini` qaytarmang. Chap brend qatorlaridan `ifc-icon-screw` ni olib tashlamang. `Vaqtinchalik koronka PMMA` yorlig‘i narx yoki qo‘shni qator bilan ustma-ust tushmasin. Chop etish 1 sahifada qolsin. `node scripts/assert-implant-factura.mjs` o‘tsin.


### Mobil kalendar: boshqa kunga saqlangan uchrashuv reloadgacha chiqmaydi
- **Sana:** 2026-12-26
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobileAppointmentsV2.jsx`](src/pages/MobileAppointmentsV2.jsx)
  - [`src/lib/mobileAppointmentReload.js`](src/lib/mobileAppointmentReload.js)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
- **Muammo Tavsifi:** 28.12 11:00 ga saqlangan uchrashuvdan keyin sarlavha yangi sanaga o'tardi, lekin karta to'liq reloadgacha ko'rinmasdi.
- **Sababi:** Saqlash paytida boshlangan eski ro'yxat so'rovi keyinroq qaytib yangi natijani bosib ketishi yoki insert oldidan to'ldirilgan 3 daqiqalik kesh yangi qatorni yashirishi mumkin edi.
- **Qanday tuzatildi:** Saqlangan uchrashuv darhol ro'yxatga qo'shiladi. `loadData` sana va shifokorni aniq oladi, eski so'rov `request id` bilan tashlanadi, yozuvdan keyin Appointment keshi qayta tozalanadi.
- **Qaytalamaslik choralari:** Eski `loadData` javobi yangiroq so'rovdan keyin `setAppointments` qilmasin. Create/update dan keyin keshni insert oldidagi tozalash bilan cheklamang. `node --test src/lib/mobileAppointmentReload.test.js` o'tsin.

### Bemor saqlash toasti, eslatma ogohlantirishi va mobil sana o'tishi
- **Sana:** 2026-12-26
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/PatientModal.jsx`](src/components/patients/PatientModal.jsx)
  - [`src/components/appointments/AppointmentModal.jsx`](src/components/appointments/AppointmentModal.jsx)
  - [`src/pages/MobileAppointmentsV2.jsx`](src/pages/MobileAppointmentsV2.jsx)
  - [`src/lib/appointmentQaFollowup.test.js`](src/lib/appointmentQaFollowup.test.js)
- **Muammo Tavsifi:** PatientModal `{ silent: true }` dan keyin bemor qo'shilganda toast chiqmasdi. Eslatma va moliya xatosi faqat konsolda qolardi. Boshqa kunga saqlangan mobil uchrashuv joriy kun ro'yxatida ko'rinmasdi.
- **Sababi:** Entity toast o'chirilgan, chaqiruvchi success toast qo'ymagan. Silent follow-up catch faqat `console.error`. Mobil `onSaved` faqat `loadData` qilardi, sanani o'zgartirmasdi.
- **Qanday tuzatildi:** PatientModal bitta `Saqlandi` ko'rsatadi. Eslatma va moliya xatosi tarjima qilingan warning. Reja xatosi uchrashuv POST dan oldin saqlashni to'xtatadi. Mobil saqlashdan keyin uchrashuv sanasi va kerak bo'lsa shifokor chipiga o'tadi.
- **Qaytalamaslik choralari:** PatientModal success toastini olib tashlamang. Callerlar yana toast qo'shmasin. Silent follow-up xatosini toast siz yutmang. `node --test src/lib/appointmentQaFollowup.test.js` o'tsin.

### Uchrashuv saqlash toastlari, bemor 500 xabari va mobil shifokor filtri
- **Sana:** 2026-12-26
- **Tuzatilgan Fayllar:**
  - [`src/components/appointments/AppointmentModal.jsx`](src/components/appointments/AppointmentModal.jsx)
  - [`src/lib/appointmentPlan.js`](src/lib/appointmentPlan.js)
  - [`src/lib/patientSave.js`](src/lib/patientSave.js)
  - [`src/components/patients/PatientModal.jsx`](src/components/patients/PatientModal.jsx)
  - [`src/pages/MobileAppointmentsV2.jsx`](src/pages/MobileAppointmentsV2.jsx)
- **Muammo Tavsifi:** 2 xizmatli uchrashuv saqlanganda bir nechta success toast chiqardi. Bemor 500 da xom `mock write failure` ko'rinardi. Mobil kalendar reloadida `Barcha` yoki tanlangan shifokor birinchi shifokorga qaytishi mumkin edi.
- **Sababi:** Reja create, balans update va uchrashuv create har biri entity toast chiqarardi. `patientSaveErrorMessage` xom `error.message` qaytarardi. `loadData` har safar `selectedDoctorId` bo'sh bo'lsa birinchi shifokorni qo'yardi.
- **Qanday tuzatildi:** Ikkinchi yozuvlar `{ silent: true }`. Chaqiruvchi bitta `Saqlandi` ko'rsatadi. Xato `userFacingWriteError`. Mobil reload faol chipni saqlaydi.
- **Qaytalamaslik choralari:** Uchrashuv saqlashda ikkinchi yozuvdan entity toast chiqarmang. `patientSaveErrorMessage` xom server matnini qaytarmasin. `loadData` foydalanuvchi tanlagan `Barcha` ni birinchi shifokorga qaytarmasin.

### Uchrashuvdan yangi bemor saqlanganda oyna yopiladi
- **Sana:** 2026-12-26
- **Tuzatilgan Fayllar:**
  - [`src/components/appointments/AppointmentModal.jsx`](src/components/appointments/AppointmentModal.jsx)
  - [`src/pages/Appointments.jsx`](src/pages/Appointments.jsx)
  - [`src/lib/appointmentAddPatient.test.js`](src/lib/appointmentAddPatient.test.js)
- **Muammo Tavsifi:** Uchrashuvlar → Yangi uchrashuv → yashil «+» → Yangi bemor → Saqlash. Desktopda ikkala oyna yopilardi, yangi bemor uchrashuvda tanlanmasdi. Bemor bazaga yozilardi, lekin oqim uzilgani uchun yo'qolgandek ko'rinardi.
- **Sababi:** `PatientModal` saqlagach `handleNewPatientSaved` ota `onSaved()` ni chaqirardi. Desktop `Appointments.handleSaved` buni uchrashuv saqlangan deb hisoblab `closeModal()` qilardi. Mobil `onSaved={loadData}` oynani yopmasdi. Create `clinic_id` ni sessiyadan yozadi; yozuv muvaffaqiyatsiz emas edi. Desktop bemorlar keshi 5 daqiqa yangilanmasdi.
- **Qanday tuzatildi:** Bemor saqlanganda faqat uchrashuv formasiga tanlanadi, mahalliy ro'yxatga qo'shiladi va `['patients']` yangilanadi. Ota `onSaved` chaqirilmaydi. Ichki bemor oynasi yashirilganda appointment `onOpenChange` ota oynani yopmaydi.
- **Qaytalamaslik choralari:** `handleNewPatientSaved` ichida `onSaved()` chaqirmang. `Appointments.handleSaved` ni bemor yaratishga ulamang. `node --test src/lib/appointmentAddPatient.test.js` o'tsin. Ichki dialog yopilganda appointment `open` ni false qilmang.


### Implant qo‘shimcha xizmat katalogi klinikalar o‘rtasida aralashib ketishi
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/lib/extraServiceCategories.js`](src/lib/extraServiceCategories.js)
  - [`src/lib/extraServiceCategories.test.js`](src/lib/extraServiceCategories.test.js)
  - [`src/components/implants/ExtraServicesManagerModal.jsx`](src/components/implants/ExtraServicesManagerModal.jsx)
- **Muammo:** Bir brauzerda klinika B klinika A ning qo‘shimcha xizmat katalogi va maxsus toifalarini ko‘rardi va o‘chira olardi. `Ko'prik` va `Ko‘prik` alohida toifa deb qabul qilinardi.
- **Sababi:** Katalog `clinic_extra_services_catalog_v2` umumiy kalitda edi. `listCustomExtraCategories` shu kalitdagi xizmatlardan toifa yig‘ardi. Taqqoslash apostrof variantlarini bir xil qilmasdi.
- **Qanday tuzatildi:** Katalog `clinic_extra_services_catalog_v3:<clinicId>` ga o‘tdi. Eski v2 faqat joriy klinikaga bir marta ko‘chiriladi, marker qo‘yiladi, v2 o‘chirilmaydi. clinicId bo‘lmasa o‘qish/yozish yo‘q. Apostrof variantlari dublikat tekshiruvida bir xil.
- **Qaytalamaslik choralari:** Katalog va toifa kalitini clinicId siz o‘qimang. v2 ni boshqa klinikaga qayta ko‘chirmang. `node --test src/lib/extraServiceCategories.test.js` o‘tsin.

### Mobil to'lov, keys ogohlantirishi va tezkor bemor yorlig'i
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobilePaymentsV2.jsx`](src/pages/MobilePaymentsV2.jsx)
  - [`src/pages/MobilePatientsV2.jsx`](src/pages/MobilePatientsV2.jsx)
  - [`src/pages/Patients.jsx`](src/pages/Patients.jsx)
  - [`src/i18n/translations/uz.json`](src/i18n/translations/uz.json)
- **Muammo Tavsifi:** Mobil to'lov tarmoq xatosida umumiy saqlash xatosini ko'rsatardi. Keys ogohlantirishi ikki nuqta bilan tugardi. Tezkor bemor tugmasi `patients.quick` kalitini o'qirdi.
- **Sababi:** Mobil to'lov `common.errorSave` ishlatardi. `patients.quick` obyekt, shuning uchun `t()` xom kalitni qaytarardi.
- **Qanday tuzatildi:** Mobil to'lov `userFacingWriteError` orqali tarmoq xabarini ko'rsatadi. Ogohlantirish matnidan ikki nuqta olib tashlandi. Tugma `patients.quick.title` ni o'qiydi.
- **Qaytalamaslik choralari:** `aria-label` va `title` faqat satr kalitini olsin. `node --test src/i18n/i18nCoverage.test.js` o'tsin.

### Silent yozuv — ikkinchi saqlash xatosi ko'rinmay qolishi
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
  - [`src/pages/MobilePaymentsV2.jsx`](src/pages/MobilePaymentsV2.jsx)
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/components/patients/QuickPatientModal.jsx`](src/components/patients/QuickPatientModal.jsx)
  - [`src/api/entityWrite.js`](src/api/entityWrite.js)
- **Muammo Tavsifi:** `{ silent: true }` dan keyin bemor balansi, davolash rejasi yoki implant yozuvi yiqilsa, foydalanuvchi faqat muvaffaqiyat toastini ko'rardi.
- **Sababi:** Ikkinchi yozuv `.catch(() => {})` yoki faqat `console.error` bilan yutilardi. Entity qatlami jim edi.
- **Qanday tuzatildi:** Asosiy yozuv saqlangach, ikkinchi yozuv xatosi tarjima qilingan ogohlantirish toastini chiqaradi. Xato matni faqat konsolda qoladi.
- **Qaytalamaslik choralari:** `silent: true` yozuvining xatosini toast siz yutmang. `node --test src/api/entityWrite.test.js` o'tsin.

### Staff huquqlari — tarmoq xatosida ham «Права сохранены»
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/components/settings/StaffRolesPanel.jsx`](src/components/settings/StaffRolesPanel.jsx)
  - [`src/api/entityWrite.js`](src/api/entityWrite.js)
- **Muammo Tavsifi:** 375 RU da Staff huquqini saqlash PATCH tarmoq xatosi bilan yiqilsa, xato toast va `Права сохранены` birga chiqardi.
- **Sababi:** `auth.updateUser` yozuv xatosini yutib, lokal ma'lumotni qaytarardi. Panel buni muvaffaqiyat deb o'qirdi.
- **Qanday tuzatildi:** `updateUser` xatoni qayta tashlaydi. Panel yozuvni kutadi, `assertWriteSucceeded` dan keyingina success toast chiqadi. Xato bo'lsa bitta error toast.
- **Qaytalamaslik choralari:** `updateUser` xatosini yutmang. Success toastni `await` dan oldin qo'ymang. `node --test src/api/entityWrite.test.js` o'tsin.

### Sozlamalar — ish jadvali saqlanganda ikkita toast
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/api/entityWrite.js`](src/api/entityWrite.js)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/pages/Settings.jsx`](src/pages/Settings.jsx)
  - [`src/pages/MobileSettings.jsx`](src/pages/MobileSettings.jsx)
  - [`src/pages/Staff.jsx`](src/pages/Staff.jsx)
- **Muammo Tavsifi:** `Mening ish vaqtlarim` yoki rahbar xodim jadvalini saqlaganda muvaffaqiyat va xatoda ikkita toast chiqardi.
- **Sababi:** `User.update` `notifyEntityWrite` orqali toast chiqarardi, sahifa esa o'z `toast.success` / `toast.error` ini ham ko'rsatardi.
- **Qanday tuzatildi:** Chaqiruvchi o'zi toast ko'rsatsa `{ silent: true }` uzatiladi. Entity qatlami sukutda toast qiladi. Pre-read abort `Saqlanmadi: mavjud yozuv o'qilmadi` bir marta, yozuvsiz qoladi.
- **Qaytalamaslik choralari:** Jadval saqlashda `silent: true` ni olib tashlamang. Entity toastini o'chirmang, agar chaqiruvchi toast qilmasa. `node --test src/api/entityWrite.test.js` o'tsin. Yangi `api/` funksiya qo'shmang.


### Uchrashuv oynasidagi «Tanlangan» yorlig‘i
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/components/appointments/AppointmentModal.jsx`](src/components/appointments/AppointmentModal.jsx)
  - [`src/i18n/i18nCoverage.test.js`](src/i18n/i18nCoverage.test.js)
- **Muammo:** EN tilida tanlangan xizmatlar xulosasida `TANLANGAN` chiqardi.
- **Sababi:** Yorliq `t()` siz yozilgan, CSS esa uni katta harf qilgan. Skaner `tanlangan` so‘zini tekshirmasdi.
- **Qanday tuzatildi:** Yorliq `common.selected` dan olinadi: EN `Selected`, RU `Выбрано`. Soni `common.countUnit` bilan chiqadi.
- **Qaytalamaslik choralari:** `i18nCoverage.test.js` brend bo‘lmagan uz qiymati ru yoki en da aynan takrorlansa yiqiladi. `npm run assert:i18n` `tanlangan` ni ushlaydi.

### Shifokor tanlovidagi «dam» va mobil jadval izohi
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/components/appointments/AppointmentModal.jsx`](src/components/appointments/AppointmentModal.jsx)
  - [`src/pages/MobileSettings.jsx`](src/pages/MobileSettings.jsx)
  - [`scripts/assert-no-hardcoded-uzbek.mjs`](scripts/assert-no-hardcoded-uzbek.mjs)
- **Muammo:** RU tilida shifokor yonida `· dam` chiqardi. Mobil sozlamada shifokor uchun jadval izohi ikki marta ko‘rinardi.
- **Sababi:** Qisqa `dam` qo‘shimchasi tarjima kalitisiz yozilgan, skaner esa `dam` so‘zini ushlamasdi. Mobil kartada izoh sarlavhada va ochilgan jadvalda takrorlangan.
- **Qanday tuzatildi:** Qo‘shimcha `appointments.doctorDayOff` orqali chiqadi. Mobil izoh faqat sarlavhada qoldi. Skaner `dam` so‘zini ham tekshiradi.
- **Qaytalamaslik choralari:** `npm run assert:i18n` `dam` ni ushlashi shart. Mobil `settings.schedule.ownerSets` bir marta chaqiriladi.

### Main bilan birlashtirish: kirish ma'lumotlari va ish jadvali tarjimasi
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/pages/Settings.jsx`](src/pages/Settings.jsx)
  - [`src/pages/Staff.jsx`](src/pages/Staff.jsx)
  - [`src/lib/bookingHours.js`](src/lib/bookingHours.js)
  - [`src/i18n/translations/uz.json`](src/i18n/translations/uz.json)
- **Muammo:** `main` dagi #152, #153 va #154 o‘zgarishlari tarjima tarmog‘iga qo‘shilganda yangi UI matnlari o‘zbekcha qolishi yoki jadval tekshiruvi tilga bog‘lanib qolishi mumkin edi.
- **Sababi:** Yangi ekranlar `t()` zaxira matni yoki `tx()` ichidagi o‘zbekcha satrlardan foydalangan. Jadval holati esa ogohlantirish matnidagi `dam`/`yopiq` so‘ziga qaragan.
- **Qanday tuzatildi:** #152/#154 xatti-harakati saqlandi. Yangi kalitlar uchala tilga qo‘yildi. Jadval holati tarjima matnidan emas, `kind` qiymatidan olinadi.
- **Qaytalamaslik choralari:** `npm run assert:i18n` va `npm test` o‘tishi shart. Ish vaqti ogohlantirishi rus yoki ingliz tilida ham `off`/`outside` ni to‘g‘ri qaytarishi kerak.

### QA: mobil ekran, valyuta va bo‘sh tarjima birliklari
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/i18n/LanguageContext.jsx`](src/i18n/LanguageContext.jsx)
  - [`src/i18n/languageStorage.js`](src/i18n/languageStorage.js)
  - [`src/lib/currencyLabel.js`](src/lib/currencyLabel.js)
  - [`scripts/assert-rendered-i18n.mjs`](scripts/assert-rendered-i18n.mjs)
- **Muammo:** RU tanlanganda ba’zi mobil yozuvlar, `so'm`, bo‘sh `countUnit` va noto‘g‘ri ruscha SMS izohi qolgan edi. Manba skaneri `t()` orqali chiqadigan matnni ko‘rmasdi.
- **Sababi:** Til manbasi hujjatlasha, valyuta `uzs` ni `UZS` ga yig‘ardi, ba’zi UI satrlari esa tarjimasiz qolgan edi.
- **Qanday tuzatildi:** Tilning yagona manbasi `localStorage.app_language`. O‘zbekcha pul `so'm`, ruscha `сум`, inglizcha `UZS`. Qolgan UI satrlari tarjima qilindi.
- **Qaytalamaslik choralari:** `npm run assert:i18n` va `npm run assert:i18n-scan` o‘tishi shart. Render tekshiruvi `scripts/assert-rendered-i18n.mjs` faqat Playwright bor muhitda qo‘lda ishga tushadi. Placeholderlar uchala tilda bir xil bo‘lishi `i18nCoverage.test.js` da tekshiriladi.

### Valyuta qo‘shimchasi va sana xabari tilga bog‘lanishi
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/lib/currencyLabel.js`](src/lib/currencyLabel.js)
  - [`src/lib/utils.js`](src/lib/utils.js)
  - [`src/lib/clinicDate.js`](src/lib/clinicDate.js)
  - [`src/pages/Implants.jsx`](src/pages/Implants.jsx)
- **Muammo:** `collapseCurrencySuffix('uzs')` o‘zbekcha UI da `UZS` qaytarardi. `INVALID_CLINIC_DATE_MESSAGE` modul yuklanganda bir marta hisoblanardi.
- **Sababi:** Valyuta tokeni tilga qarab emas, doimiy `UZS` ga yig‘ilgan. Sana xabari esa import paytidagi tilni saqlab qolgan.
- **Qanday tuzatildi:** O‘zbekcha format avvalgidek `so'm`. Ruscha `сум`, inglizcha `UZS`. Sana xabari har chaqiriqda joriy tildan olinadi.
- **Qaytalamaslik choralari:** `src/lib/currencyLabel.test.js` uchala til va `uzs` → `so'm` ni tekshiradi. `src/lib/clinicDate.test.js` til almashganda xabar yangilanishini tekshiradi.

### Til almashtirilganda UI o‘zbekcha qolib ketishi
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/i18n/translations/uz.json`](src/i18n/translations/uz.json)
  - [`src/i18n/translations/ru.json`](src/i18n/translations/ru.json)
  - [`src/i18n/translations/en.json`](src/i18n/translations/en.json)
  - [`src/pages/Login.jsx`](src/pages/Login.jsx)
  - [`src/pages/Landing.jsx`](src/pages/Landing.jsx)
  - [`src/pages/MobileImplants.jsx`](src/pages/MobileImplants.jsx)
  - [`src/pages/Implants.jsx`](src/pages/Implants.jsx)
  - [`landing/components/header.tsx`](landing/components/header.tsx)
- **Muammo:** RU tanlanganda kalendar, sozlamalar va dockdagi ko‘p matn o‘zbekcha qolardi. EN almashtirgichda yo‘q edi. Keyin mobil implant filtr varag‘i `t` va `language` ni komponent tashqarisida chaqirib CI `assert-no-undef` ni yiqitdi.
- **Sababi:** Asosiy ekranlar `t()` o‘rniga qattiq o‘zbekcha matn yozgan, hafta kunlari va valyuta tili hisobga olinmagan. `FilterSheet` va `StatusUpdateSheet` ota komponentdagi `useTranslation` ni ko‘rmasdi.
- **Qanday tuzatildi:** Matnlar mavjud `LanguageContext` kalitlariga o‘tkazildi. UZ/RU/EN kalitlari sinxron. Landing UI ham tilga bog‘landi. Huquqiy hujjatlarning rasmiy tarjimasi bo‘lmasa, asl o‘zbek matni qoldirildi. Implant filtr va holat varaqlariga o‘z `useTranslation` i qo‘yildi. Desktop implant reestri ham `t()` ga o‘tdi.
- **Qaytalamaslik choralari:** `src/i18n/i18nCoverage.test.js` uchala tilda kalitlarni tekshiradi. Yangi UI matni `t()` orqali yoziladi. Ichki sheet komponentlari `t` ni o‘zi `useTranslation()` dan oladi. `npm run assert:undef` va `npm run assert:i18n` o‘tishi shart. `scripts/assert-no-hardcoded-uzbek.mjs` `src/` va `landing/` dagi qattiq o‘zbekcha UI matnini CI da ushlaydi. Huquqiy hujjat matni va saqlangan klinik qiymatlar faqat `i18n-allow` izohi bilan qoladi.

### Xodim paroli — admin owner/admin parolini ochardi, owner staff bo'limini ko'rmasdi
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/lib/credentialAccess.js`](src/lib/credentialAccess.js)
  - [`api/_lib/credentials.js`](api/_lib/credentials.js)
  - [`src/pages/Settings.jsx`](src/pages/Settings.jsx)
  - [`src/pages/MobileSettings.jsx`](src/pages/MobileSettings.jsx)
  - [`src/components/settings/StaffTableCredentialAccess.jsx`](src/components/settings/StaffTableCredentialAccess.jsx)
  - [`src/components/settings/StaffCredentialsPanel.jsx`](src/components/settings/StaffCredentialsPanel.jsx)
- **Muammo Tavsifi:** `canRevealTargetCredentials` har qanday adminга klinika owneri va boshqa admin parolini ochishga ruxsat berardi. `AuthContext.isAdmin` faqat `role === 'admin'` bo'lgani uchun `owner` hisobi Sozlamalarda `Mavjud shifokorlar` / `Xodimlar boshqaruvi` ni ko'rmasdi.
- **Sababi:** Reveal qoidasi parol o'zgartirish qoidasidan keng edi. Staff bo'limlari `isAdmin` ga bog'langan edi.
- **Qanday tuzatildi:** Owner o'z klinikasidagi har kimni ochadi. Admin faqat owner va admin bo'lmagan xodimni ochadi. Har kim o'zini ochadi. Boshqa klinika 404. `staff-credentials` `canReveal` belgisini qaytaradi; UI ochilmaydigan qatorda faqat niqob ko'rsatadi. Staff/credential bo'limlarida owner admin kabi ko'rinadi. `AuthContext.isAdmin` o'zgarmagan.
- **Qaytalamaslik choralari:** `node --test src/lib/credentialAccess.test.js src/lib/credentialsUi.test.js` o'tsin. Adminга owner yoki boshqa admin parolini ochmang. `isAdmin` ni owner uchun kengaytirmang. Staff bo'limlaridan tashqari gatingni kengaytirmang. Yangi `api/` funksiya qo'shmang.

### Sozlamalar — Mavjud shifokorlar jadvalida PAROL ochilmaydi
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/pages/Settings.jsx`](src/pages/Settings.jsx)
  - [`src/pages/MobileSettings.jsx`](src/pages/MobileSettings.jsx)
  - [`src/components/settings/StaffTableCredentialAccess.jsx`](src/components/settings/StaffTableCredentialAccess.jsx)
- **Muammo Tavsifi:** Desktop Sozlamalar → Xodimlar dagi `Mavjud shifokorlar` jadvalida PAROL ustuni faqat `••••••••` ko'rsatardi. Rahbar parolni ochib yoki nusxalay olmasdi. Klinika ID va kirish havolasi shu kartada yo'q edi.
- **Sababi:** Jadval xavfsizlik tuzatishidan keyin parolni umuman ko'rsatmasdi. Qayta tiklanadigan nusxa vault orqali faqat Profil kartasida ochilardi.
- **Qanday tuzatildi:** Owner/admin uchun PAROL katagiga ko'z va nusxa tugmasi qo'yildi. Ochish `reveal-credential` va 5 daqiqalik step-up orqali. Qayta tiklanmasa `Parolni yangilash`. Karta sarlavhasida Klinika ID nusxasi va `Kirish havolasi` nusxasi. Mobil xodimlar ro'yxati ham shu oqimda. `users.password` render qilinmaydi.
- **Qaytalamaslik choralari:** `node --test src/lib/credentialsUi.test.js src/lib/credentialAccess.test.js src/lib/credentialStepUp.test.js` o'tsin. Jadvalga `doctor.password` yoki `u.password` qaytarmang. Oddiy xodimga PAROL qiymatini ko'rsatmang. Yangi `api/` funksiya qo'shmang.

### Mobil sozlamalar — saqlash paneli header ostida qolmaydi
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobileSettings.jsx`](src/pages/MobileSettings.jsx)
  - [`src/components/settings/UnsavedChangesBar.jsx`](src/components/settings/UnsavedChangesBar.jsx)
  - [`src/index.css`](src/index.css)
- **Muammo Tavsifi:** 375×812 da saqlanmagan o‘zgarishlar paneli status bar va mobil header ustiga chiqardi. Jadvalga skroll qilganda panel ekrandan chiqib ketardi.
- **Sababi:** `overflow-x-hidden` sticky uchun yangi scroll konteyner yaratardi. Panel `top` faqat safe-area ni hisoblagan, fixed header balandligini emas.
- **Qanday tuzatildi:** O‘ramlar `overflow-x-clip`. `main` allaqachon header balandligicha padding oladi, shuning uchun mobil panel `top: 6px`. Header balandligini yana qo‘shmang. z-index 45. Desktop panel `top: 68px` da qoladi. Notes oldindan o‘qilmasa, `notes` yozilmaydi va saqlash xato beradi.
- **Qaytalamaslik choralari:** Mobil panel `top` iga header balandligini qayta qo‘shmang. Pre-read xato yoki `null` bo‘lsa `notes` ni yozmang. `node --test src/lib/staffSchedule.test.js src/api/techNotes.test.js` o‘tsin.

### Ish vaqti — xodim o'zi o'zgartiradi, kalendar 17:00 da tugaydi
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobileAppointmentsV2.jsx`](src/pages/MobileAppointmentsV2.jsx)
  - [`src/lib/bookingHours.js`](src/lib/bookingHours.js)
  - [`src/lib/staffSchedule.js`](src/lib/staffSchedule.js)
  - [`src/pages/Settings.jsx`](src/pages/Settings.jsx)
  - [`src/pages/MobileSettings.jsx`](src/pages/MobileSettings.jsx)
  - [`supabase/migrations/20261225140000_staff_schedule_owner_and_midnight.sql`](supabase/migrations/20261225140000_staff_schedule_owner_and_midnight.sql)
- **Muammo Tavsifi:** Sozlamalarda Dushanba 09:00–21:00 saqlansa ham mobil kalendar faqat 17:00 gacha bo'sh slot ko'rsatardi. Oxirgi yorliq 17:00 edi, bu 17:00–18:00 oralig'i. Xodim o'z jadvalini o'zgartira olardi. Vaqt ro'yxati 21:00 da tugardi.
- **Sababi:** Mobil kalendar `buildClinicTimeSlots(clinic 09–18)` ni chizardi va shifokor `workingHours` ni o'qimasdi. `slotsForDoctors` klinika oynasidan tashqaridagi soatlarni kesardi. `users` UPDATE siyosati xodimga o'z qatorini yozishga ruxsat berardi, jadval esa `notes` ichida. 00:00 tugash 0 daqiqa deb hisoblanardi.
- **Qanday tuzatildi:** Kalendar tanlangan shifokorning haftalik soatlarini, Barcha uchun birlashmani ko'rsatadi. Bo'sh kartada `17:00–18:00` oralig'i bor. Xodim jadvali faqat o'qiladi; yakka shifokor va rahbar tahrirlaydi. Trigger xodimning `workingHours` yozuvini rad etadi. Soatlar 00:00 dan 00:00 (yarim tun) gacha.
- **Qaytalamaslik choralari:** Mobil kalendarni faqat klinika soatlariga qaytarmang. `slotsForDoctors` ni klinika oynasi bilan kesmang, agar shifokor jadvali saqlangan bo'lsa. Xodimga o'z `workingHours` ini yozishga ruxsat bermang. `node --test src/lib/staffSchedule.test.js src/lib/mobilePart2.test.js` o'tsin. Migratsiyani prodga `db push` qilmang. Yangi `api/` funksiya qo'shmang.

### Mobil toast dock ustiga chiqib ketadi
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/index.css`](src/index.css)
  - [`src/App.jsx`](src/App.jsx)
  - [`src/pages/MobileSettings.jsx`](src/pages/MobileSettings.jsx)
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/components/notifications/AppointmentAlerter.jsx`](src/components/notifications/AppointmentAlerter.jsx)
  - [`src/lib/toastDockClearance.test.js`](src/lib/toastDockClearance.test.js)
- **Muammo Tavsifi:** 375×812 da Test toast dock bilan ~36px ustma-ust tushardi. Keyin top toastlarni pastga mixlash error/success bilan Testni bir joyga qo'ydi: 375 da Test errorni to'liq yopdi, 768/1023 da yonma-yon qisman ustma-ust tushdi.
- **Sababi:** Sonner har bir `position` uchun alohida ro'yxat ochadi. `top-center` va `bottom-right` bitta stack emas. Top ro'yxatni CSS bilan pastga tushirish ikkala toastni bir koordinataga qo'yadi.
- **Qanday tuzatildi:** Mobil Toaster `bottom-center`. Mobil Test va boshqa `top-center` chaqiriqlari default pozitsiyani meros qiladi, shunda success/error/Test bitta stackda. Top ro'yxatni pastga majburlaydigan CSS olib tashlandi. Mobil stack `expand`. Dock clearance 1023px gacha, 20px bo'shliq. Desktop `bottom-right` qoldi. Qatlamlar: dock 40, overlay 100, sheet 110.
- **Qaytalamaslik choralari:** Mobil toastga `top-center` yoki alohida `position` bermang — Sonner balandlik offseti `toast.position` bo'yicha filtrlanadi. Top ro'yxatni pastki toastlar ustiga CSS bilan yopishtirmang. `node --test src/lib/toastDockClearance.test.js` o'tsin. Dock `z-40`, overlay `100`, sheet `110` tartibini buzmang.


### Kalendar — Yangi bemor oynasida Shifokor tanlanmaydi
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/PatientModal.jsx`](src/components/patients/PatientModal.jsx)
  - [`src/lib/patientDoctorSelect.test.js`](src/lib/patientDoctorSelect.test.js)
  - [`scripts/assert-patient-doctor-required.mjs`](scripts/assert-patient-doctor-required.mjs)
- **Muammo Tavsifi:** Kalendar → Yangi uchrashuv → «Yangi bemor qo'shish» oynasida majburiy «Shifokor *» (placeholder «Tanlang») ochilardi, lekin shifokor tanlanmasdi. Saqlash «Shifokorni tanlash majburiy» bilan to'xtardi. Bemorlar sahifasidagi oqim ishlardi.
- **Sababi:** Kalendar `PatientModal` ni ochadi. Uning Shifokor `SelectContent` i `z-[110]` edi. Dialog kartasi `z-[120]`. Portal menyu kartaning ostida qolardi: DOM da optionlar bor, lekin bosish dialogga tushardi. Bemorlar sahifasi `NewPatientFlow` da Shifokor allaqachon `z-[220]`. Shifokorlar ro'yxati bo'sh emas edi. Jinsi/Holati default `z-[220]` da ishlardi.
- **Qanday tuzatildi:** `PatientModal` Shifokor menyusi `z-[220]` + popper. Default Select `z-[220]` saqlanadi. Shifokor majburiy, auto-assign yo'q, rol filtri kengaytirilmagan.
- **Qaytalamaslik choralari:** Dialog ichidagi Shifokor Select ni `z-[110]` ga qaytarmang. `node --test src/lib/patientDoctorSelect.test.js` va `node scripts/assert-patient-doctor-required.mjs` o'tsin. Overlay `app-overlay-fill` ni olib tashlamang.

### Bemor profili: tish varag'i ustiga tablar, dock va orqa sahifa chiqadi
- **Sana:** 2026-12-25
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/ToothChartCard.jsx`](src/components/patients/ToothChartCard.jsx)
  - [`src/pages/MobilePatientProfile.jsx`](src/pages/MobilePatientProfile.jsx)
  - [`src/index.css`](src/index.css)
  - [`src/pages/MobileImplants.jsx`](src/pages/MobileImplants.jsx)
  - [`src/lib/toothSheetStacking.test.js`](src/lib/toothSheetStacking.test.js)
- **Muammo Tavsifi:** iPhone da tish bosilganda xizmat varag'i ochilardi, lekin profil tablari (`Tish kartasi / Reja / …`) varaq o'rtasida, Liquid Glass dock esa pastki tugmalar ustida chizilardi. Dock ostida `Rejadagi ish yo'q` va statistika ko'rinardi. Varaq fon qoplamasiz edi.
- **Sababi:** Varaq `ToothChartCard` ichida, `position:fixed; z-60` bilan qolgan. Mobil qobiq `main` skroll konteyneri va sahifa transformi stacking context yaratadi, shuning uchun ichki z-60 dock `z-40` va sticky tablardan pastga tushadi. `sheetOffset={84}` varaqni dock ustida to'xtatib, pastki bo'shliqni ochiq qoldirgan. Overlay yo'q edi.
- **Qanday tuzatildi:** Varaq va overlay `document.body` ga portal qilindi. Qatlam tartibi: sahifa < sticky tablar (`--z-sticky: 30`) < dock (`--z-dock: 40`) < overlay (`100`) < varaq (`110`). Modal ochiqda dock yashiriladi. Boshqa tutilgan bottom sheetlar ham portal qilindi. PR #148 safe-area: varaq `safe-top` ostida, footer `safe-bottom` ustida.
- **Qaytalamaslik choralari:** Tish varag'ini `ToothChartCard` ichida portalsiz qoldirmang. `sheetOffset={84}` ni qaytarmang. Dock ni overlay ustiga chiqarmang. `node --test src/lib/toothSheetStacking.test.js src/lib/iphoneWalkthroughFixes.test.js src/lib/modalSafeArea.test.js src/lib/mobileDock.test.js` o'tsin. Tish varag'iga `88dvh` qaytarmang. Yangi `api/` funksiya qo'shmang.

### Davolash rejalari kartasi telefonda baland, JARAYONDA KPI dan chiqadi
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobileTreatmentPlansV2.jsx`](src/pages/MobileTreatmentPlansV2.jsx)
  - [`src/lib/treatmentPlansLayout.test.js`](src/lib/treatmentPlansLayout.test.js)
  - [`src/lib/iphoneWalkthroughFixes.test.js`](src/lib/iphoneWalkthroughFixes.test.js)
- **Muammo Tavsifi:** 375×812 da har bir reja kartasi juda baland edi. Ism to'liq qatorda turgach, telefon ostida `REJALANGAN` va sana alohida o'ng qatorlarga tushib, chapda bo'sh joy qolardi. 3 KPI kartadan o'rtadagi `JARAYONDA` 375px da o'ng chegaradan chiqardi.
- **Sababi:** Status nishoni `h-7` va sana uning ostida alohida blok edi. Avatar `w-12 h-12`, karta ichki qatorlari bo'sh edi. KPI ikonka `w-8 h-8` va yorliq `text-[11px]` 3 ustunli tor kartaga sig'masdi.
- **Qanday tuzatildi:** Karta `p-3`, avatar `w-9 h-9`. 1-qator: avatar, to'liq kenglikdagi ism (`wrap-words`, `line-clamp-2`), chevron. 2-qator: telefon chapda, status va sana o'ngda bitta qatorda. Reja nomi, xizmat/tish va narx ixcham. Progress `h-1.5`. KPI kartalar ustma-ust: qiymat `whitespace-nowrap`, yorliq to'liq kenglikda `text-[10px] leading-tight tracking-tight`, `min-w-0`.
- **Qaytalamaslik choralari:** Reja kartasida ismni status nishoni yonidagi tor ustunga qaytarmang. Status va sanani telefon ostida alohida o'ng qatorlarga tushirmang. Familiyani `break-all` bilan o'rtadan kesmang. KPI yorlig'ini ikonka yonidagi tor ustunga va `text-[11px]` ga qaytarmang. `node --test src/lib/treatmentPlansLayout.test.js src/lib/iphoneWalkthroughFixes.test.js` o'tsin. Yangi `api/` funksiya qo'shmang.

### iPhone: tish varag'i status bar ostida, Staff da kirish havolasi yo'q
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/ToothChartCard.jsx`](src/components/patients/ToothChartCard.jsx)
  - [`src/index.css`](src/index.css)
  - [`src/pages/Staff.jsx`](src/pages/Staff.jsx)
  - [`src/components/appointments/AppointmentModal.jsx`](src/components/appointments/AppointmentModal.jsx)
  - [`src/pages/MobileTreatmentPlansV2.jsx`](src/pages/MobileTreatmentPlansV2.jsx)
  - [`src/components/treatments/TreatmentPlanInvoice.jsx`](src/components/treatments/TreatmentPlanInvoice.jsx)
- **Muammo Tavsifi:** 375×812 iPhone da bemor tish xizmati varag'i `top: 15.7px` dan ochilib, «Yopish» va «16-tish» status bar ostida qolardi. «Yangi xodim» oynasida CRM kirish havolasi va Klinika ID ko'rinmasdi. O'tgan vaqt tanlanganda bir xil ogohlantirish toast va ichki xabar bo'lib ikki marta chiqardi. Davolash rejalari kartasida uzun familiya status nishoni yonida o'rtadan sinardi. Appointment, faktura va Staff dialoglarida Radix `Missing Description` ogohlantirardi.
- **Sababi:** Tish varag'i `max-h-[88dvh]` va `sheetOffset` bilan deyarli to'liq ekranni egallardi, `--app-safe-top` hisobga olinmasdi. Staff oynasi Payroll dagi `clinicStaffLoginUrl` ni ulamagan edi. Slot bosilganda ham `toast.warning`, ham ichki banner chiqardi. Karta sarlavhasi ismni tor ustunga siqib `break-words` qilardi. Dialoglarda `DialogTitle` bor, `DialogDescription` yo'q edi.
- **Qanday tuzatildi:** Tish varag'i balandligi `100lvh - safe-top - sheetOffset - 8px` bilan cheklandi. Staff qo'shish, credentials va Kirish tabiga kirish havolasi va Klinika ID chiqdi, `+998` niqobi saqlandi. O'tgan vaqt tanlovida faqat ichki ogohlantirish qoldi. Familiya to'liq kenglikdagi qatorda `wrap-words` bilan yoziladi. Dialoglarga `DialogDescription` qo'shildi.
- **Qaytalamaslik choralari:** `node --test src/lib/iphoneWalkthroughFixes.test.js src/lib/modalSafeArea.test.js src/lib/clinicLoginUrl.test.js src/lib/appointmentBookingTime.test.js src/lib/treatmentPlansLayout.test.js` o'tsin. Tish varag'iga `88dvh` qaytarmang. Staff telefoniga xom `e.target.value` qo'ymang. O'tgan slot tanlovida ichki banner bilan birga toast chiqarmang. Reja kartasida ismni status nishoni yonidagi tor ustunga qaytarmang. Yangi `api/` funksiya qo'shmang.

### Hisob-faktura dialogi iPhone status bar ostida ochiladi
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/components/ui/dialog.jsx`](src/components/ui/dialog.jsx)
  - [`src/components/ui/alert-dialog.jsx`](src/components/ui/alert-dialog.jsx)
  - [`src/index.css`](src/index.css)
  - [`src/components/treatments/TreatmentPlanInvoice.jsx`](src/components/treatments/TreatmentPlanInvoice.jsx)
- **Muammo Tavsifi:** 375×812 telefonda `safe-area-inset-top: 59px` bo'lsa, Hisob-faktura oynasi `y=32.5` dan boshlanardi. Yopish, «Chop etish» va «Hisob-faktura (PDF)» status bar zonasiga kirardi.
- **Sababi:** `src/index.css` markazlashgan mobil dialogni `[data-radix-dialog-content]` orqali pastga surardi. O'rnatilgan Radix UI bu atributni DOM ga yozmaydi, qoida 0 ta elementga tushardi.
- **Qanday tuzatildi:** `DialogPrimitive.Content` ga `data-radix-dialog-content=""`, `AlertDialogPrimitive.Content` ga `data-radix-alert-dialog-content=""` qo'yildi. Hisob-faktura sarlavhasi `DialogTitle` bo'ldi.
- **Qaytalamaslik choralari:** Radix dialog/alert contentidan `data-radix-dialog-content` / `data-radix-alert-dialog-content` ni olib tashlamang. `node --test src/lib/modalSafeArea.test.js` o'tsin. Mobil markazlashgan dialog `y >= --app-safe-top + 8px` da qolsin.

### iPhone PWA modal: status bar ustma-ust va pastki oq tasma
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/index.css`](src/index.css)
  - [`src/components/ui/dialog.jsx`](src/components/ui/dialog.jsx)
  - [`src/components/implants/implantWizard.css`](src/components/implants/implantWizard.css)
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/components/payments/MobilePayView.jsx`](src/components/payments/MobilePayView.jsx)
- **Muammo Tavsifi:** iPhone Bosh ekran PWA da Yangi implant oynasi status bar ostida ochilardi. Sarlavha, yopish va nishon iOS soati/batareya bilan ustma-ust tushardi. Modal ostida oq tasma qolardi.
- **Sababi:** To'liq ekran oynalar `100dvh` va `top: 0` ishlatardi, sarlavhada `safe-area-inset-top` yo'q edi. Overlay `inset-0` qisqa layout viewportida pastni yopmasdi.
- **Qanday tuzatildi:** Overlay va fullscreen oynalar `--app-vvh` bilan to'ldiriladi. Sarlavhalar `--app-safe-top`, footerlar `--app-safe-bottom` oladi. Desktop markazlashgan dialoglar o'zgarmagan.
- **Qaytalamaslik choralari:** Mobil fullscreen modal sarlavhasini `top: 0` da safe-area siz qoldirmang. Overlay balandligini `100dvh` ga qaytarmang. `node --test src/lib/modalSafeArea.test.js` o'tsin. Desktop layoutga tegmang.

### iPhone pastida oq tasma va tekis pastki panel
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/index.css`](src/index.css)
  - [`src/lib/viewportFill.js`](src/lib/viewportFill.js)
  - [`src/main.jsx`](src/main.jsx)
  - [`src/components/layout/NativeMobileLayout.jsx`](src/components/layout/NativeMobileLayout.jsx)
  - [`src/components/layout/MobileLayout.jsx`](src/components/layout/MobileLayout.jsx)
  - [`public/manifest.json`](public/manifest.json)
- **Muammo Tavsifi:** iPhone Safari va Bosh ekran PWA da pastki navigatsiya ostida oq bo'sh tasma chiqardi. Panel to'liq enli oq chiziq edi.
- **Sababi:** Mobil qobiq `height: 100dvh` bilan qulflangan edi. iOS da `100dvh` ko'rinadigan ekrandan past qolishi mumkin: Safari pastki paneli yig'ilganda yoki `viewport-fit=cover` PWA da. `top/bottom: 0` bilan birga `height: 100dvh` pastki chetni e'tiborsiz qoldiradi. Qobiq yetmagan joyda PWA `background_color: #ffffff` oq tasma bo'lib ko'rinardi. Panel `fixed bottom-0` + `padding-bottom: env(safe-area-inset-bottom)` oq blokni home indicator ustida ushlab turardi.
- **Qanday tuzatildi:** Kanvas `--app-vvh`, `100lvh` va `-webkit-fill-available` bilan jismoniy pastgacha to'ldiriladi. Manifest foni `#F8FAFC`. Pastki panel suzuvchi Liquid Glass dock, kontent uning ostidan o'tadi, scroll `padding-bottom` dock balandligi va safe-area ni hisobga oladi.
- **Qaytalamaslik choralari:** Mobil qobiqqa qayta `height: 100dvh` qo'ymang. Dock ni `fixed bottom-0` to'liq enli oq chiziqqa qaytarmang. `node --test src/lib/mobileDock.test.js src/lib/viewportFill.test.js` o'tsin. Desktop Sidebar layoutiga tegmang. Yangi `api/` funksiya qo'shmang.

### 🦷 Bemor profili — 32 tish kartasi telefonda kesilgan
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobilePatientProfile.jsx`](src/pages/MobilePatientProfile.jsx)
  - [`src/pages/PatientProfile.jsx`](src/pages/PatientProfile.jsx)
  - [`src/components/patients/ToothChartCard.jsx`](src/components/patients/ToothChartCard.jsx)
  - [`src/index.css`](src/index.css)
  - [`src/lib/patientProfileTabs.js`](src/lib/patientProfileTabs.js)
- **Muammo Tavsifi:** Mobil bemor profilida qarz nishoni ism ostida alohida qator edi. Rentgen va Rozilik tablari qatorni ikkinchi qatorga tushirardi. Tish kartasida faqat 18 va 38 ko'rinib, qolgan FDI tishlar kesilardi.
- **Sababi:** To'liq jag' `width: max-content` va har tish `min-width: 44px` edi. 16×44px karta kengligidan oshib, `overflow-x: hidden` qolgan tishlarni yashirardi. Pastki jag' tartibi 38→31 | 41→48 bo'lib, 11 ostida 41 emas 31 turardi.
- **Qanday tuzatildi:** Qarz nishoni ism yoniga chiqdi. Tablar bitta qatorda. Rentgen/Rozilik olib tashlandi, eski `?tab=xray` va `?tab=consent` tish kartasiga qaytadi. Ko'p tanlash olib tashlandi. Doimiy/Sut ixcham tugma. 32 va 20 tish karta ichida 18→11 | 21→28 / 48→41 | 31→38 bo'lib sig'adi. Xizmatli tish yumshoq glow va toj chetidagi rangli chiziq bilan ko'rinadi, tish bosilganda xizmatlar varag'i ochiladi.
- **Qaytalamaslik choralari:** `tooth-chart-full` jag'iga `max-content` va 44px min-width qaytarmang. Pastki qatorni 38…48 ga qaytarmang. Tish tojiga katta rangli halqa yoki nuqta qaytarmang. `node --test src/lib/patientProfileTabs.test.js src/lib/mobileWordWrap.test.js` o'tsin. Yangi `api/` funksiya qo'shmang.

### Mobil Sozlamalar: qirqilgan tab, nishon va xodim jadvali
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobileSettings.jsx`](src/pages/MobileSettings.jsx)
  - [`src/components/settings/WebsiteIntegrationSettings.jsx`](src/components/settings/WebsiteIntegrationSettings.jsx)
  - [`src/components/settings/StaffRolesPanel.jsx`](src/components/settings/StaffRolesPanel.jsx)
  - [`src/components/settings/BranchSettings.jsx`](src/components/settings/BranchSettings.jsx)
- **Muammo Tavsifi:** 375–390px da Sozlamalar sahifasida `Professional sahifa` va `Klinika sahifasi` bir xil `/public-page` ni ochardi. SMS va klinika qatorlari izohi kesilardi. Integratsiya globus ikonkasi oval bo'lib qisilardi, `ULANISHGA TAYYOR` o'ralardi, 4-tab va `Vebsaytni Ochish` o'ng chetdan chiqardi. Lavozim jadvali telefonda siqilardi.
- **Sababi:** Qatorlarda `truncate` va tugma+chevron birga edi. Integratsiya sarlavhasi `shrink-0` siz flex edi, tablar `flex-1` bilan 4 ta uzun yorliqni siqardi, shablon qatori `justify-between` da wrap qilmasdi. Xodim huquqlari faqat 3 ustunli jadval edi.
- **Qanday tuzatildi:** Klinika sahifasi bitta qator. Izohlar o'raladi, Saqlash forma ichida. Globus `h-9 w-9 shrink-0`, nishon `whitespace-nowrap`, tablar `overflow-x-auto flex-nowrap`, ochish tugmasi telefonda pastga tushadi. Xodim huquqlari telefonda kartochka, desktopda jadval.
- **Qaytalamaslik choralari:** `node --test src/lib/settingsMobileLayout.test.js src/lib/settingsUiP2.test.js` o'tsin. Mobil Sozlamalarga ikkinchi `/public-page` kartasini qaytarmang. Integratsiya globusidan `shrink-0` ni olib tashlamang. Filiallar biznes mantiqiga va tarif darvozalariga tegmang. Yangi `api/` funksiya qo'shmang.

### Yangi davolash rejasi — tish kartasi legendasi va xizmatlar ro'yxati
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobileTreatmentPlansV2.jsx`](src/pages/MobileTreatmentPlansV2.jsx)
  - [`src/components/treatments/TreatmentPlanModal.jsx`](src/components/treatments/TreatmentPlanModal.jsx)
  - [`src/lib/treatmentPlanWizard.js`](src/lib/treatmentPlanWizard.js)
- **Muammo Tavsifi:** «Yangi davolash rejasi» oynasida tish kartasi ostida rangli holat belgilari (`Sog'lom`, `Davolangan`, `Kariyes` va h.k.) hamda `SOG'LOM 100%` paneli chiqib, xizmatlar ro'yxati pastga surilib ketardi. Modal dizayni «Bemor qo'shish» ketma-ketlik oynasidan farq qilardi.
- **Sababi:** Mobil reja oynasi `ProfessionalOdontogram` ni `hideLegend` / `hideStats` siz chaqirardi. Xizmatlar faqat tish tanlangandan keyin, lekin uzun legendadan keyin ko'rinardi.
- **Qanday tuzatildi:** Reja yaratish oynasida odontogramma legendasi va statistikasi yashirildi. Tish bosilganda xizmatlar katalogi darhol kartaning ostida chiqadi. Modal qobig'i «Bemor qo'shish» dagi yashil header, raqamli stepper va pastki tugmalar qatoriga moslandi. Bemor profilidagi tish kartasi legendasi o'zgarmadi.
- **Qaytalamaslik choralari:** `node --test src/lib/treatmentPlanWizard.test.js` o'tsin. Yangi davolash rejasi modalida `hideLegend` va `hideStats` ni olib tashlamang. Bemor profili tish kartasidagi legendani shu o'zgarish bilan yashirmang.

### Yangi uchrashuv: 10 daqiqalik qo'lda vaqt va o'tgan vaqt ogohlantirishi
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/components/appointments/AppointmentModal.jsx`](src/components/appointments/AppointmentModal.jsx)
  - [`src/lib/appointmentBookingTime.js`](src/lib/appointmentBookingTime.js)
  - [`src/lib/appointmentWrite.js`](src/lib/appointmentWrite.js)
- **Muammo Tavsifi:** Yangi uchrashuv oynasida VAQT faqat soatlik slotlarni qabul qilardi. 16:10 kabi 10 daqiqalik vaqt tanlab bo'lmasdi. O'tgan slotlar yashirilardi yoki bosilganda jim qolardi. Saqlash o'tgan sana/vaqtni to'smasdi.
- **Sababi:** VAQT `<select>` faqat `buildClinicTimeSlots` soatlik ro'yxatidan to'ldirilardi. O'tgan slotlar `filter` bilan olib tashlanardi. `handleSave` da o'tgan vaqt tekshiruvi yo'q edi.
- **Qanday tuzatildi:** Bo'sh vaqtlar soatlik setkada qoldi. Qo'lda VAQT `step=600` bilan 10 daqiqalik vaqtni oladi va yozuvda `16:10` saqlanadi. O'tgan slotlar xira ko'rinadi, bosilganda va saqlashda «Bu vaqt o'tib ketgan, boshqa vaqtni tanlang» chiqadi. Tarixiy tahrir asl o'tgan vaqtni saqlab qolishi mumkin.
- **Qaytalamaslik choralari:** `node --test src/lib/appointmentBookingTime.test.js` o'tsin. Qo'lda vaqtni soatga yaxlitlamang. Bo'sh vaqtlar setkasini 10 daqiqaga maydalamang. O'tgan slotni `disabled` qilib jim qoldirmang. Yangi uchrashuvni o'tgan vaqtga saqlamang. Bemor maydonini skrolldan tashqariga chiqarmang. Xizmat ro'yxatiga ichki `max-h` skroll qaytarmang.

### Davolash rejalari: Filtr alohida qator, status chiplari 2 qatorga tushadi
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobileTreatmentPlansV2.jsx`](src/pages/MobileTreatmentPlansV2.jsx)
  - [`src/pages/TreatmentPlans.jsx`](src/pages/TreatmentPlans.jsx)
  - [`src/lib/treatmentPlansLayout.test.js`](src/lib/treatmentPlansLayout.test.js)
- **Muammo Tavsifi:** Mobil «Davolash rejalari» da `Filtr` sarlavha ostida alohida qatorda turardi va statistikani pastga surardi. `Barchasi`, `Rejalangan`, `Jarayonda`, `Yakunlangan` chiplari 2 qatorga o'ralardi.
- **Sababi:** `Filtr` header qatoridan tashqarida edi. Status qatori `flex-wrap` ishlatardi.
- **Qanday tuzatildi:** `Filtr` `+ Yangi` oldiga, sarlavha qatoriga qo'yildi. Status chiplari `flex-nowrap overflow-x-auto` va `shrink-0` bilan bitta gorizontal qatorda qoldi. Desktop chiplari ham `shrink-0` va yashirin scrollbar oldi.
- **Qaytalamaslik choralari:** Mobil status chiplariga `flex-wrap` qaytarmang. `Filtr` ni sarlavha ostidagi alohida qatorga tushirmang. `node --test src/lib/treatmentPlansLayout.test.js` o'tsin. Yangi `api/` funksiya qo'shmang.

### Yangi shifokor: Klinika ID nusxada yo'q, 998 bilan yozilgan raqam buziladi
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobilePayroll.jsx`](src/pages/MobilePayroll.jsx)
  - [`src/pages/Payroll.jsx`](src/pages/Payroll.jsx)
  - [`src/lib/clinicLoginUrl.js`](src/lib/clinicLoginUrl.js)
  - [`src/lib/copyText.js`](src/lib/copyText.js)
  - [`src/lib/phoneInput.js`](src/lib/phoneInput.js)
- **Muammo Tavsifi:** Mobil credentials oynasida Klinika ID yo'q edi, nusxa matnida ham yo'q edi. `/login` esa Klinika ID + Login + Parol so'raydi. `navigator.clipboard.writeText` WebView da throw qilishi mumkin edi. `998901234567` ni bittalab yozish `+998 99 890 12 34` bo'lib qolardi.
- **Sababi:** Mobil oyna Klinika ID ni chizmasdi. Clipboard to'g'ridan-to'g'ri chaqirilardi. Niqob 9 mahalliy raqamdan keyin qo'shimcha raqamni tashlab yuborardi, shuning uchun qayta yozilgan `998` mamlakat kodi sifatida kesilmasdi.
- **Qanday tuzatildi:** Mobil oynada Klinika ID chiqadi. Nusxa matni havola, Klinika ID, login va parolni oladi. `copyTextSafe` clipboard xatosida textarea fallback ishlatadi va modal yopiladi. 9 raqamdan keyin `998` bilan boshlangan mahalliy qismga yana raqam yozilsa, boshidagi `998` mamlakat kodi deb olinadi. 9 xonali `998123456` esa `+998 99 812 34 56` bo'lib qoladi.
- **Qaytalamaslik choralari:** Credentials nusxasidan Klinika ID ni olib tashlamang. `navigator.clipboard.writeText` ni try/catch siz chaqirmang. 9 xonali `998...` ni kiritishda mamlakat kodi deb kesmang. `node --test src/lib/clinicLoginUrl.test.js src/lib/phoneInput.test.js src/lib/copyText.test.js` o'tsin.

### Yangi shifokor: telefon niqobi yo'q va kirish havolasi berilmagan
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobilePayroll.jsx`](src/pages/MobilePayroll.jsx)
  - [`src/pages/Payroll.jsx`](src/pages/Payroll.jsx)
  - [`src/lib/clinicLoginUrl.js`](src/lib/clinicLoginUrl.js)
- **Muammo Tavsifi:** «Yangi Shifokor Qo'shish» da `TELEFON RAQAM` xom yozilardi, `+998 XX XXX XX XX` niqobi yo'q edi. «Shifokor muvaffaqiyatli yaratildi!» oynasi faqat login va parolni ko'rsatardi. Klinika rahbari shifokorga qaysi saytdan kirishni yubora olmasdi.
- **Sababi:** Telefon maydoni `e.target.value` ni to'g'ridan-to'g'ri saqlardi. Muvaffaqiyat oynasi `window.location.origin/login` ni chiqarmasdi va clipboard matniga qo'shmasdi.
- **Qanday tuzatildi:** Telefon `applyPhoneMask` / `readPhoneMaskChange` orqali formatlanadi, Backspace bo'sh joyda qotmaydi. Muvaffaqiyat oynasida `KIRISH HAVOLASI (SAYT)` chiqadi. «Nusxalash va Yopish» havola, login va parolni birga nusxalaydi. Localhost da `https://evrodent.uz/login` ko'rsatiladi.
- **Qaytalamaslik choralari:** Shifokor telefoniga `formatPhone` yoki xom `e.target.value` qo'ymang. Credentials oynasidan kirish havolasini olib tashlamang. `node --test src/lib/clinicLoginUrl.test.js src/lib/phoneInput.test.js` o'tsin. Yangi `api/` funksiya qo'shmang.

### 🧾 Hisob-faktura — qirqilgan matn va pin logotip
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/NewPatientReceipt.jsx`](src/components/patients/NewPatientReceipt.jsx)
  - [`src/components/patients/newPatientReceipt.css`](src/components/patients/newPatientReceipt.css)
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/components/invoices/InvoiceBrandMark.jsx`](src/components/invoices/InvoiceBrandMark.jsx)
  - [`src/lib/invoiceBrand.js`](src/lib/invoiceBrand.js)
  - [`src/lib/invoiceCapture.js`](src/lib/invoiceCapture.js)
  - [`src/components/treatments/TreatmentPlanInvoice.jsx`](src/components/treatments/TreatmentPlanInvoice.jsx)
  - [`src/components/treatments/TreatmentPlanModal.jsx`](src/components/treatments/TreatmentPlanModal.jsx)
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
- **Muammo Tavsifi:** Hisob-fakturada klinika tavsifi, bemor ismi, shifokor va davolash turi pastki yarmi qirqilgan edi. Yuqori chapda rasmiy EvroDent logotipi o'rniga pin belgisi turardi. PNG yuklash qog'ozni 420px ga siqib, html2canvas matnni yanada kesardi.
- **Sababi:** `truncate` (`overflow: hidden` + `nowrap`), `leading-tight` / `leading-none`, `#new-patient-receipt { overflow: hidden/clip }` va yuklashda `windowWidth: 420`. Pin SVG joy belgisi sifatida chizilgan edi.
- **Qanday tuzatildi:** Maydonlar `wrap-words` + `leading-normal`/`leading-relaxed` ga o'tkazildi. Qog'oz `overflow: visible`. Logotip: klinika yuklagan rasm, aks holda inline EvroDent D mark. PNG `captureInvoicePng` tabiiy kenglikda, overflow ochiq holda olinadi.
- **Qaytalamaslik choralari:** Faktura qiymatlariga `truncate` / `overflow-hidden` / `leading-none` qaytarmang. Pin SVG ni qaytarmang. Yuklashda 420px `windowWidth` ishlatmang. Overlay portal, doctor-required va print `inset` taqiqi o'zgarmasin. `node --test src/lib/invoiceBrand.test.js` o'tsin.

### Implant Tish joyi (FDI) 32 tish tartibsiz va kesilgan
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ImplantToothChart.jsx`](src/components/implants/ImplantToothChart.jsx)
  - [`src/pages/ImplantDetail.jsx`](src/pages/ImplantDetail.jsx)
  - [`src/lib/implantFdiChart.js`](src/lib/implantFdiChart.js)
  - [`src/index.css`](src/index.css)
- **Muammo Tavsifi:** Implant tafsilotida `Tish joyi (FDI)` faqat bitta jagni ko'rsatardi, telefonda 22 dan keyingi tishlar kesilardi, `O'NG` yorlig'i ikki marta chiqardi.
- **Sababi:** Mobil ko'rinish `Yuqori jag' / Pastki jag'` tablari bilan bir jagni yashirardi. Pastki jag yashirilganda uning `O'NG` yorlig'i qolardi. Odontogramma telefonda `min-width: 640px` bo'lib, 32 tish kartaga sig'masdi.
- **Qanday tuzatildi:** Implant kartasi Bemor profili Tish kartasidagi FDI tartibini oladi: yuqori 18→11 | 21→28, pastki 38→31 | 41→48. Ikkala jag birga chiqadi, jag tablari olib tashlandi. Implant tishlari `#18` nishoni va bosib tanlash saqlanadi.
- **Qaytalamaslik choralari:** Implant `Tish joyi` da jag tabini qayta qo'ymang. 32 tishni gorizontal kesmang. `O'NG` / `CHAP` ni har jag'da bir marta qoldiring. `node --test src/lib/implantFdiChart.test.js` o'tsin. Yangi `api/` funksiya qo'shmang.

### Bemor to'lovida Click, Payme va bank o'tkazmasi
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/lib/patientPayMethods.js`](src/lib/patientPayMethods.js)
  - [`src/components/payments/MobilePayView.jsx`](src/components/payments/MobilePayView.jsx)
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
  - [`src/pages/MobileVisitFlow.jsx`](src/pages/MobileVisitFlow.jsx)
  - [`src/pages/PatientProfile.jsx`](src/pages/PatientProfile.jsx)
- **Muammo Tavsifi:** Bemor to'lov oynasida Click, Payme va Bank o'tkazmasi tanlanardi. Klinika faqat Karta va Naqd pulni xohlaydi.
- **Sababi:** Mobil `PAY_METHODS`, desktop «Yangi to'lov» va qabul to'lovi Click/Payme/Transfer ni alohida ro'yxatda saqlardi.
- **Qanday tuzatildi:** Tanlov `PATIENT_PAY_METHODS` orqali faqat Karta va Naqd pul. Eski click/payme/transfer yozuvlari tarix va chekda o'z yorlig'i bilan chiqadi. SaaS Click/Payme (`api/click/*`, `api/payme.js`, `api/card/*`) o'zgarmadi.
- **Qaytalamaslik choralari:** Bemor to'lov selektoriga Click, Payme yoki Transfer qaytarmang. Tarix yorliqlaridan click/payme/transfer ni o'chirmang. `node --test src/lib/patientPayMethods.test.js` o'tsin. Yangi `api/` funksiya va migratsiya qo'shmang.

### Bemorlar ro'yxatida qarz yaxlitlangan va kartadan farq qilgan
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/lib/patientListDebt.js`](src/lib/patientListDebt.js)
  - [`src/pages/MobilePatientsV2.jsx`](src/pages/MobilePatientsV2.jsx)
  - [`src/pages/Patients.jsx`](src/pages/Patients.jsx)
  - [`src/pages/MobilePatients.jsx`](src/pages/MobilePatients.jsx)
- **Muammo Tavsifi:** iPhone Bemorlar ro'yxatida `Zokirjonob Ismoil` telefoni yonida qizil `3,9 mln so'm` chiqdi. `Qarz:` yorlig'i yo'q edi, 3 920 000 so'm 3,9 mln ga yaxlitlangan edi. Desktop va mobil ro'yxat `patients.total_debt` ni o'qirdi. `default_clinic` da 12 bemorning saqlangan qarzi karta ledgeridan farq qilardi (masalan saqlangan 6 811 000, ledger 0).
- **Sababi:** `MobilePatientsV2.jsx` dagi `compactSom` millionni bir kasrga tushirardi va yorliqsiz telefon qatoriga qo'yardi. `Patients.jsx` statistikasi `debtById` ni bo'sh qoldirib, qatorni saqlangan `total_debt` dan chizardi. Qisman 2 000 qatorlik to'lov oynasi ilgari 150 000 ko'rsatgani uchun ro'yxat ledgerni umuman hisoblamay qo'ygan edi.
- **Qanday tuzatildi:** Ro'yxat to'lov va rejalarni sahifalab to'liq o'qiydi, qarzni `computePatientBalances` / `ledgerForPatient` bilan hisoblaydi. Mobil qatorda `Qarz: 3 920 000 so'm` chiqadi. 0 qarzda `Yangi` qoladi. Yozuvlar bazaga qayta yozilmaydi.
- **Qaytalamaslik choralari:** `node --test src/lib/patientListDebt.test.js` o'tsin. Bemorlar ro'yxatida `compactSom` yoki `mln so'm` qaytarmang. Qarzni qisman to'lov oynasidan hisoblamang. Ko'rishda `patients.total_debt` ni yozmang. Yangi `api/` funksiya qo'shmang.

### 💳 Yangi to'lov modal — uzun reja nomi telefonda harfma-harf sinadi
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
  - [`src/components/payments/PaymentPlanPayList.jsx`](src/components/payments/PaymentPlanPayList.jsx)
  - [`src/components/payments/paymentAddModal.css`](src/components/payments/paymentAddModal.css)
  - [`src/lib/paymentPlanListLayout.test.js`](src/lib/paymentPlanListLayout.test.js)
- **Muammo Tavsifi:** «Yangi to'lov qo'shish» oynasida `DAVOLASH REJALARI VA XIZMATLAR` jadvali 375–430px telefonda 5 ustunli qolardi. `FAKTURA` nishoni va 68px lik narx ustunlari reja nomini ~12px ga siqib, `Ismoil — Davolash...` harflari vertikal ustunga tushardi.
- **Sababi:** Qator `grid-cols-[20px_minmax(0,1fr)_68px_68px_68px]` edi. Nom katagi `min-w-0` + `wrap-words` (`overflow-wrap: anywhere`) bilan, `FAKTURA` esa `shrink-0` edi. Tor modalda nomga joy qolmasdi.
- **Qanday tuzatildi:** Ro'yxat `PaymentPlanPayList` ga chiqarildi. Tor modalda (<520px konteyner / <768px viewport) har bir reja kartochka: checkbox + to'liq nom (`line-clamp-2`, `title`) + Faktura birinchi qatorda, Narxi / To'langan / Qoldiq ikkinchi qatorda `whitespace-nowrap tabular-nums`. Keng modalda 5 ustunli jadval, nom ustuni `minmax(0,1fr)`, raqamlar `shrink`. Bemor kartasi, kalendar va mobil kalendar shu `Payments` modalini ishlatadi. Mobil `MobilePayView` allaqachon kartochka.
- **Qaytalamaslik choralari:** To'lov oynasidagi reja qatorini yana 5 ta qattiq ustunga, Faktura bilan bir qatorda tor `1fr` ga qaytarmang. `node --test src/lib/paymentPlanListLayout.test.js` o'tsin. Tanlash, faktura, shifokor, usul va saqlash oqimini o'zgartirmang. Yangi `api/` funksiya qo'shmang.

### iPhone PWA yopilgach Kirish oynasiga qaytish
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/lib/sessionPersist.js`](src/lib/sessionPersist.js)
  - [`src/api/supabaseClient.js`](src/api/supabaseClient.js)
  - [`src/signup-v3/SignupV3Flow.jsx`](src/signup-v3/SignupV3Flow.jsx)
  - [`src/pages/Login.jsx`](src/pages/Login.jsx)
  - [`src/lib/landingHandoff.js`](src/lib/landingHandoff.js)
  - [`src/lib/AuthContext.jsx`](src/lib/AuthContext.jsx)
  - [`src/App.jsx`](src/App.jsx)
- **Muammo Tavsifi:** EvroDent CRM ga bir marta kirgandan keyin oynani yoki iPhone Home Screen PWA ni yopib qayta ochsa, foydalanuvchi yana `/login` («Kirish») formasiga tushardi. «Meni eslab qolsin» odatiy holatda o‘chiq edi.
- **Sababi:** Production `/login` `SignupV3Flow` ni chizadi. `remember` faqat oldin saqlangan klinika ID bo‘lsa yoqilardi (`SignupV3Flow.jsx` 89-qator). Checkbox faqat klinika/loginni `myclinic-crm:remember-login` ga yozardi, `crm_remember` ni qo‘ymardi. `supabaseClient.js` `rememberOn()` esa `crm_remember === '1'` bo‘lmasa JWT ni `sessionStorage` ga yozardi. iOS Safari va standalone PWA `sessionStorage` ni ilova yopilishi bilan o‘chiradi. Landing `#handoff=` ham `crm_remember` ni `'0'` qilardi. Sessiya JWT si cookie emas, shuning uchun `Max-Age` ham yo‘q edi. PWA `start_url` `/`, kirmagan o‘rnatilgan ilova `/login` ga o‘tadi.
- **Qanday tuzatildi:** Sessiya odatiy holatda `localStorage` da saqlanadi. «Meni eslab qolsin» yoqilgan holda ochiladi. Foydalanuvchi belgini olib tashlasa, sessiya avvalgidek faqat shu tabda qoladi. Google, handoff va yangi klinika kirishi ham sessiyani saqlaydi. Cold start eski `sessionStorage` nusxasini `localStorage` ga ko‘chiradi. Kirgan foydalanuvchi `/login` yoki `/register` ochsa dashboardga o‘tadi. «Chiqish» `crm_remember` va JWT ni ikkala ombordan o‘chiradi.
- **Qaytalamaslik choralari:** `node --test src/lib/sessionPersist.test.js src/lib/logoutSession.test.js src/lib/landingHandoff.test.js` o‘tsin. `crm_remember` ni `'1'` qilmasdan JWT ni faqat `sessionStorage` ga yozmang. iOS PWA `sessionStorage` ni saqlaydi deb hisoblamang. SignupV3 login `crm_remember` ni `applyServerSession` dan oldin yozsin. «Chiqish» `endClinicSession` ni chetlab o‘tmasin. Yangi `api/` funksiya qo‘shmang.

### iPhone / iOS Safari da oq ekran: Notification yo'q
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/lib/browserNotification.js`](src/lib/browserNotification.js)
  - [`src/components/notifications/GlobalAlerter.jsx`](src/components/notifications/GlobalAlerter.jsx)
  - [`src/components/notifications/AppointmentAlerter.jsx`](src/components/notifications/AppointmentAlerter.jsx)
  - [`src/components/notifications/NativePushManager.jsx`](src/components/notifications/NativePushManager.jsx)
  - [`src/pages/MobileSettings.jsx`](src/pages/MobileSettings.jsx)
  - [`src/pages/Settings.jsx`](src/pages/Settings.jsx)
  - [`src/main.jsx`](src/main.jsx)
  - [`src/components/layout/RootErrorBoundary.jsx`](src/components/layout/RootErrorBoundary.jsx)
- **Muammo Tavsifi:** iPhone Safari, Telegram/Instagram ichki brauzeri va ba'zi PWA holatlarida EvroDent ochilishi bilan oq ekran. `#root` bo'sh qolardi. Android/Chrome da sahifa ochilardi.
- **Sababi:** iOS Safari oddiy tabda va in-app WebView da `Notification` globali yo'q. `GlobalAlerter` auth yuklangach `if (Notification && Notification.permission)` ni yalang'och identifikator bilan o'qirdi. JavaScriptCore `ReferenceError: Can't find variable: Notification` tashlardi, React ildizi uzilardi. Production WebKit iPhone testda `/login` 200 ms ichida `#root` ni bo'shatdi; `Notification` stub qo'yilganda Kirish formasi chiqdi. Storage getter `SecurityError` tashlasa, `api-base44` moduli `src/safeLocalStorage.js` dan oldin yiqilardi, chunki polyfill entry ichida vendor importdan keyin edi.
- **Qanday tuzatildi:** Bildirishnoma API `globalThis.Notification` orqali o'qiladi. Yo'q bo'lsa `unsupported` qaytadi, boot davom etadi. `index.html` moduliydan oldin `/storage-boot.js` ni yuklaydi. `main.jsx` ga ildiz ErrorBoundary qo'yildi, keyingi boot xatosi oq ekran o'rniga o'zbekcha qayta urinishni ko'rsatadi.
- **Qaytalamaslik choralari:** `node --test src/lib/browserNotification.test.js` o'tsin. Client kodida yalang'och `Notification` identifikatorini o'qimang. iOS tabda `Notification` bor deb hisoblamang. `/storage-boot.js` ni modul skriptdan keyinga qo'ymang. Yangi `api/` funksiya qo'shmang.

### Google tugmasi /register da jim, GSI 403 da qotadi, nonce qayta yoziladi
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/signup-v3/GoogleContinue.jsx`](src/signup-v3/GoogleContinue.jsx)
  - [`src/signup-v3/SignupV3Flow.jsx`](src/signup-v3/SignupV3Flow.jsx)
  - [`src/signup-v3/screens.jsx`](src/signup-v3/screens.jsx)
  - [`src/signup-v3/roleStep.js`](src/signup-v3/roleStep.js)
  - [`src/lib/googleGsi.js`](src/lib/googleGsi.js)
- **Muammo Tavsifi:** `/register` da rol tanlanmaguncha Google tugmasi izohsiz o'chiq edi. Brauzerda GSI iframe 403, adblock yoki tarmoq xatosida bosish hech narsa qilmasdi. Har remount `google.accounts.id.initialize()` ni qayta chaqirib `sessionStorage` nonce ni ustiga yozardi.
- **Sababi:** `googleDisabled` rol yo'qligida tugmani `disabled` qilardi. Oddiy oynada yuzadagi tugmada `onClick` yo'q edi, faqat shaffof GSI iframe kutilardi. Nonce har mount da yangidan yozilardi.
- **Qanday tuzatildi:** Rol yo'qida Google bosilsa «Avval rolingizni tanlang» chiqadi, rol kartalari yoritiladi va fokuslanadi. Google OAuth hali ham rolsiz boshlanmaydi. GSI yuklanmasa yoki iframe 0×0 bo'lsa, bosish `/login` redirectiga o'tadi yoki «Google orqali ulanib bo'lmadi. Qayta urinib ko'ring yoki telefon/parol bilan davom eting» chiqadi. GIS `initialize` bir marta ishlaydi, callback oxirgi handlerga yo'naltiriladi, faol nonce qayta ishlatiladi.
- **Qaytalamaslik choralari:** `node --test src/lib/googleGsi.test.js src/signup-v3/googleContinue.test.js src/signup-v3/roleStep.test.js src/lib/googleStart.test.js` o'tsin. Rolsiz Google OAuth ni ochmang. Shifokor Google orqali klinika ochmasin. GSI iframe yo'qligida tugmani `onClick` siz qoldirmang. Remountda `initialize()` va nonce ni qayta yozmang. `/login#handoff=` ni buzmang. Yangi `api/` funksiya qo'shmang.

### Landing `/login#handoff=` SignupV3 da avtomatik kirmaydi
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/lib/landingHandoff.js`](src/lib/landingHandoff.js)
  - [`src/signup-v3/SignupV3Flow.jsx`](src/signup-v3/SignupV3Flow.jsx)
  - [`src/pages/Login.jsx`](src/pages/Login.jsx)
- **Muammo Tavsifi:** Landing `POST /api/auth/register` 200 qaytarib ` /login#handoff=...&from=...` ga o'tkazardi. Production `/login` `SignupV3Flow` ni chizardi, foydalanuvchi kirish formasida qolardi, hash tozalanmasdi.
- **Sababi:** `#handoff=` faqat eski `Login.jsx` da o'qilardi. `App.jsx` productionda `/login` uchun `SignupV3Flow` ni ko'rsatadi, u hashni umuman o'qimasdi.
- **Qanday tuzatildi:** Handoff `src/lib/landingHandoff.js` ga chiqarildi. Token o'qilishi bilan `history.replaceState` hashni o'chiradi, `POST /api/auth?action=handoff` sessiya ochadi, rolga qarab `/admin/dashboard` yoki `/doctor/dashboard` ga o'tadi. Xato token login formasida xabar beradi. `Login.jsx` shu yordamchini ishlatadi.
- **Qaytalamaslik choralari:** `/login` dagi har qanday yangi oqim `#handoff=` ni o'qisin. Tokenni URL da qoldirmang. `node --test src/lib/landingHandoff.test.js` o'tsin. Yangi `api/` funksiya qo'shmang.

### Qabul «Tugallangan» da payments 400 va ochiq dialog
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/lib/paymentWrite.js`](src/lib/paymentWrite.js)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/components/appointments/AppointmentModal.jsx`](src/components/appointments/AppointmentModal.jsx)
- **Muammo Tavsifi:** Qabulni «Tugallangan» qilganda `POST /rest/v1/payments` `Could not find the 'appointment_id' column of 'payments'` bilan 400 qaytardi, dialog yopilmadi.
- **Sababi:** `AppointmentModal.createDebtRecord` `payments` ga `appointment_id` yuborardi. Jonli jadvalda bu ustun yo'q. Insert rad etilgach `handleSave` `onClose` ga yetmasdi.
- **Qanday tuzatildi:** `sanitizePaymentWrite` yozuvdan noma'lum ustunlarni, jumladan `appointment_id` ni olib tashlaydi. Qarz yozuvi faqat mavjud ustunlar bilan ketadi. Muvaffaqiyatli saqlash dialogni yopadi.
- **Qaytalamaslik choralari:** `payments` ga `appointment_id` yubormang. Migratsiya qo'shmang. `node --test src/lib/paymentWrite.test.js` o'tsin.

### Davolash rejasi ikki marta yozilishi mumkin
- **Sana:** 2026-12-24
- **Tuzatilgan Fayllar:**
  - [`src/lib/submitLock.js`](src/lib/submitLock.js)
  - [`src/components/treatments/TreatmentPlanModal.jsx`](src/components/treatments/TreatmentPlanModal.jsx)
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/pages/MobileTreatmentPlansV2.jsx`](src/pages/MobileTreatmentPlansV2.jsx)
  - [`src/components/patients/ToothChartCard.jsx`](src/components/patients/ToothChartCard.jsx)
- **Muammo Tavsifi:** Bitta saqlashni ikki marta bosish ikkita `treatment_plans` qatori yozishi mumkin edi. QA dagi «Reja 1 TEST Plomba» va «Reja 2 (#17) Terapiya» esa ikki xil reja: biri oldingi test, ikkinchisi 17-tish terapiyasi.
- **Sababi:** `setSaving(true)` qayta chizilishidan oldin ikkinchi bosish o'tib ketardi. Qulf yo'q edi.
- **Qanday tuzatildi:** Sinxron `createSubmitLock` reja yaratish yo'llariga qo'yildi. Ikkinchi chaqiriq yangi qator yozmaydi.
- **Qaytalamaslik choralari:** Reja `create` dan oldin qulfni oling. `node --test src/lib/submitLock.test.js` o'tsin. Ikki xil nomli rejani dublikat deb o'chirmang.

### Sozlamalar, klinika sahifasi va mobil kalendar (P2/P3, 23.12)
- **Sana:** 2026-12-23
- **Tuzatilgan Fayllar:**
  - [`src/pages/Settings.jsx`](src/pages/Settings.jsx)
  - [`src/pages/MobileSettings.jsx`](src/pages/MobileSettings.jsx)
  - [`src/lib/settingsTabs.js`](src/lib/settingsTabs.js)
  - [`src/components/settings/WebsiteIntegrationSettings.jsx`](src/components/settings/WebsiteIntegrationSettings.jsx)
  - [`src/components/settings/PublicPageSettings.jsx`](src/components/settings/PublicPageSettings.jsx)
  - [`src/pages/PublicClinicPage.jsx`](src/pages/PublicClinicPage.jsx)
  - [`src/pages/MobileAppointmentsV2.jsx`](src/pages/MobileAppointmentsV2.jsx)
  - [`src/pages/Services.jsx`](src/pages/Services.jsx)
- **Muammo Tavsifi:** Yangi klinika Sozlamalarni «Sayt bilan bog'lash» dan ochardi. Chiqish `/settings` da qolishi mumkin edi. Ulanmagan sayt `ULANDI (200 OK)` ko'rsatardi. Klinika sahifasi birinchi saqlashda ish kunlarini yo'qotishi va ochiq sahifada «Nofaol (Yopiq)» chiqishi mumkin edi. Mobil kalendar 09:00–23:00 da qotib qolgan, Payshanba `Pay` edi. `/services` jadvali 1440px da o'ngga chiqardi.
- **Sababi:** `firstSettingsTab(true)` `website-integration` qaytarardi. Integratsiya nishoni doim ulangan edi. `working_hours` obyekt bo'lsa `[object Object]` saqlanardi. `is_public` yo'qligi yopiq deb o'qilardi. Mobil soatlar klinika oynasini o'qimasdi.
- **Qanday tuzatildi:** Admin birinchi tabi klinika ma'lumotlari. Chiqish pastdagi tugma, tasdiq va `/login`. Ulanish faqat haqiqiy bron, URL yoki muvaffaqiyatli tekshiruvdan keyin. Birinchi saqlash Du–Ju / Du–Sha ni saqlaydi. Yo'q `is_public` ochiq. Mobil kalendar `buildClinicTimeSlots` ishlatadi. Payshanba `Pa`.
- **Qaytalamaslik choralari:** `node --test src/lib/settingsUiP2.test.js src/lib/publicWorkingHours.test.js` o'tsin. Admin default tabini `website-integration` ga qaytarmang. Yangi klinikaga `ULANDI (200 OK)` yozmang. `working_hours` obyektini `String()` qilmang. Mobil kalendarga 09–23 ni qaytarmang. Filiallar biznes mantiqiga tegmang.

### Landing ro'yxat HTTP 502: klinika CRM ga yozilmadi
- **Sana:** 2026-12-23
- **Tuzatilgan Fayllar:**
  - [`landing/lib/accounts.ts`](landing/lib/accounts.ts)
  - [`landing/lib/crmRegister.ts`](landing/lib/crmRegister.ts)
  - [`landing/app/api/auth/register/route.ts`](landing/app/api/auth/register/route.ts)
  - [`api/_lib/signupSession.js`](api/_lib/signupSession.js)
  - [`api/_lib/phoneTaken.js`](api/_lib/phoneTaken.js)
  - [`api/auth.js`](api/auth.js)
- **Muammo Tavsifi:** `https://shifo-crm-landing.vercel.app/royxatdan-otish` da `POST /api/auth/register` ikki marta `HTTP 502` va «Klinika CRM ga yozilmadi. Qayta urinib ko'ring.» qaytardi. Klinika ochilmadi, CRM ga o'tilmadi. CRM `/register` esa ishladi.
- **Sababi:** Landing `CRM_SUPABASE_KEY` siz `CRM_FALLBACK_KEY` (anon) bilan `clinics` ga yozardi. RLS va grantlar anon INSERT ni yopgan. Production log: `permission denied for table clinics` (`42501`). Keyin `persistAccess` buni 502 qildi.
- **Qanday tuzatildi:** Landing ro'yxati CRM `POST /api/auth?action=signup-session` va `register` orqali yoziladi. CRM service role ishlatadi. Javobdagi `clinic_id` va `user_id` handoff tokeniga tushadi. Takroriy telefon `409`. Landingda `CRM_SUPABASE_KEY` shart emas.
- **Qaytalamaslik choralari:** Landing ro'yxatini anon kalit bilan `clinics`/`users` ga yozmang. Handoff `user-${clinicId}` ga qaytmasin: CRM `user_id` ni saqlang. `cd landing && npm test` va `node --test src/lib/signupFoundation.test.js` o'tsin. Yangi `api/` funksiya qo'shmang.

### 23.12 QA — qabul holati, price_zero, sent-messages, reja soni
- **Sana:** 2026-12-23
- **Tuzatilgan Fayllar:**
  - [`src/components/ui/select.jsx`](src/components/ui/select.jsx)
  - [`src/components/appointments/AppointmentModal.jsx`](src/components/appointments/AppointmentModal.jsx)
  - [`src/lib/appointmentWrite.js`](src/lib/appointmentWrite.js)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/lib/jawServices.js`](src/lib/jawServices.js)
  - [`src/lib/serviceSeed.js`](src/lib/serviceSeed.js)
  - [`src/pages/Services.jsx`](src/pages/Services.jsx)
  - [`src/pages/MobileSentMessages.jsx`](src/pages/MobileSentMessages.jsx)
  - [`src/lib/messagingBackend.js`](src/lib/messagingBackend.js)
  - [`src/lib/planGroups.js`](src/lib/planGroups.js)
  - [`src/pages/PatientProfile.jsx`](src/pages/PatientProfile.jsx)
- **Muammo Tavsifi:** Tahrirlash oynasida HOLATI tanlanmasdi va PATCH dan keyin ham Rejalashtirilgan qolardi. Sahifa ochilganda Babochka price 0 bilan 400 chiqardi. `/sent-messages` productionda localhost:3000 ga urardi. Bemor kartasida 1 reja 2 bo'lib sanalardi.
- **Sababi:** Dialog `z-[120]`, Select `z-[110]`. Update xom forma yuborardi, notes dagi eski status qayta yozilardi. Default/jaw seed price 0 yuborardi, trigger `price_zero`. Backend URL `localhost:3000` edi. Sanoq dublikat va xizmat qatorlarini ham qo'shardi.
- **Qanday tuzatildi:** Select `z-[220]`. Update kanonik status yuboradi, notes dagi tech blok yangilanadi, ustun statusi o'qiladi. Price 0 seed qilinmaydi. Messaging nisbiy yo'l yoki sozlangan URL. Reja soni unique plan id.
- **Qaytalamaslik choralari:** `node --test src/lib/p1QaAudit2312.test.js` o'tsin. Select ni dialog ostiga tushirmang. Appointment update ga xom `...form` qaytarmang. Price 0 xizmatni avto-yaratmang. Productionda `localhost:3000` fallback qaytarmang. Reja sonini xizmat qatoridan hisoblamang.

### Klinika telefoni yozilgach Backspace bilan o'chmaydi
- **Sana:** 2026-12-23
- **Tuzatilgan Fayllar:**
  - [`src/lib/phoneInput.js`](src/lib/phoneInput.js)
  - [`src/lib/utils.js`](src/lib/utils.js)
  - [`src/lib/leadPhone.js`](src/lib/leadPhone.js)
  - [`src/pages/Settings.jsx`](src/pages/Settings.jsx)
- **Muammo Tavsifi:** Sozlamalar → Klinika sozlamalari dagi Telefon maydoniga `+998 99 899 89 98` yozilgach Backspace raqamni oxirigacha o'chira olmasdi. Maydon `+998 99 899 8` ga tushganda yana to'liq raqamga qaytardi.
- **Sababi:** Maydon qiymati `formatPhone(clinic.phone)` edi. `canonicalPhone` 9 ta raqamni mamlakat kodisiz mahalliy raqam deb `998` qo'shadi. Qisman `+998 99 899 8` ham 9 raqam bo'lgani uchun to'liq `+998 99 899 89 98` ga aylanardi. `applyPhoneMask` esa 9 xonali `998...` ni operator 99 o'rniga mamlakat kodi deb kesardi.
- **Qanday tuzatildi:** Telefon kiritish `src/lib/phoneInput.js` da. Maydon niqoblangan qiymatni ko'rsatadi. Backspace raqamni bittalab o'chiradi, bo'sh joyda qotib qolmaydi, Select-all maydonni tozalaydi. 9 xonali `998998998` mahalliy raqam, 12 xonali `998...` esa `+998` bilan formatlanadi.
- **Qaytalamaslik choralari:** Klinika telefoni inputiga `formatPhone` yoki `canonicalPhone` qo'ymang. `node --test src/lib/phoneInput.test.js` o'tsin. 9 xonali `998` bilan boshlangan qiymatni kiritishda mamlakat kodi deb kesmang.

### Yangi bemor saqlanmaydi: `date/time field value out of range: "23.12.2026"`
- **Sana:** 2026-12-23
- **Tuzatilgan Fayllar:**
  - [`src/lib/clinicDate.js`](src/lib/clinicDate.js)
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/components/patients/QuickPatientModal.jsx`](src/components/patients/QuickPatientModal.jsx)
  - [`src/components/patients/PatientModal.jsx`](src/components/patients/PatientModal.jsx)
  - [`src/components/ui/ClinicDateField.jsx`](src/components/ui/ClinicDateField.jsx)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
- **Muammo Tavsifi:** «YANGI BEMOR QO'SHISH» da Saqlash bosilganda qizil banner: `Bemor saqlashda xatolik: date/time field value out of range: "23.12.2026"`. Kun 12 dan katta bo'lsa Postgres rad etardi; 1–12 oralig'ida esa kun/oy almashib ketishi mumkin edi.
- **Sababi:** Ro'yxat sanasi formada `DD.MM.YYYY` (`todayDisplayDate`) saqlanib, `patients.registration_date` DATE ustuniga shu ko'rinishda yuborilardi. Tug'ilgan sana `ClinicDateField` orqali ISO edi, lekin yozish yo'lida umumiy konvertatsiya yo'q edi.
- **Qanday tuzatildi:** UI `kk.oo.yyyy` ko'rsatadi, forma va API esa `YYYY-MM-DD` yoki bo'sh ixtiyoriy sana uchun `null` yuboradi. `23.12.2026` → `2026-12-23`, `05.12.2026` → `2026-12-05`. `31.02.2026` o'zbekcha xabar beradi. Tezkor bemor va tahrirlash oynasi ham shu qoidaga o'tkazildi. `prepareEntityDateWrites` DATE ustunlaridagi display sanalarni yozishdan oldin ISO qiladi.
- **Qaytalamaslik choralari:** `node --test src/lib/clinicDate.test.js` o'tsin. `registration_date` ni `DD.MM.YYYY` qilib Postgresga yubormang. `ClinicDateField` qiymati doim `YYYY-MM-DD` bo'lsin. Bo'sh `birth_date` ni `''` emas, `null` qiling. `05.12.2026` ni 12-may deb o'qimang.

### Google va oddiy egasi ro'yxatida «Ro'yxatdan o'tish» yo'q, CRM ochilmaydi
- **Sana:** 2026-12-20
- **Tuzatilgan Fayllar:**
  - [`src/signup-v3/screens.jsx`](src/signup-v3/screens.jsx)
  - [`src/signup-v3/SignupV3Flow.jsx`](src/signup-v3/SignupV3Flow.jsx)
  - [`src/signup-v3/ev3-mockup.css`](src/signup-v3/ev3-mockup.css)
  - [`src/signup-v3/sessionErrors.js`](src/signup-v3/sessionErrors.js)
- **Muammo Tavsifi:** Google orqali kelgan klinika egasi formani to'ldirib, rozilikni belgilagach «Ro'yxatdan o'tish» tugmasini ko'rmadi. Pastda yana «yoki» va «Google bilan davom etish» chiqdi. Tugma bosilsa ham Google javobi sessiya qaytargani uchun forma xato deb o'qilardi va CRM ochilmasdi.
- **Sababi:** Egasi yuborish tugmasi `.ev3-dock` ichida `position: fixed` edi. `#root` va `.auth-screen-frame` `overflow: hidden`, iPhone da fixed dock kesiladi. `signupSessionFailure` faqat `signup_token` ni muvaffaqiyat deb bilardi. Google complete esa `session` qaytaradi. Muvaffaqiyatdan keyin oqim «Klinikangiz yaratildi» da to'xtardi.
- **Qanday tuzatildi:** Egasi formasida tugma oqim ichida «Ro'yxatdan o'tish». Google rejimida takroriy Google tugmasi yo'q. Mobil dock endi fixed emas. Google complete `city` yuboradi, sessiya ochiladi va CRM ga o'tadi. Oddiy egasi ro'yxati ham login qilib CRM ni ochadi. 14 kunlik kartasiz Pro sinov va `auto_charge_consent_at = null` saqlanadi.
- **Qaytalamaslik choralari:** `node --test src/signup-v3/ownerSubmit.test.js src/signup-v3/sessionErrors.test.js` o'tsin. Egasi yuborish tugmasini faqat fixed dockka qo'ymang. Google rejimida «Google bilan davom etish» ni qaytarmang. `signupSessionFailure` Google `session` javobini xato deb o'qimasin. Ro'yxatdan keyin foydalanuvchini Google oynasiga qaytarmang.

### Mobil to'lov chekda qarz 0, o'chirilgan klinika ochiq qoladi, admin yaratgan bemor yashirinadi
- **Sana:** 2026-12-18
- **Tuzatilgan Fayllar:**
  - [`mobile/src/api/crm.ts`](mobile/src/api/crm.ts)
  - [`mobile/src/api/session.ts`](mobile/src/api/session.ts)
  - [`mobile/src/lib/access.ts`](mobile/src/lib/access.ts)
  - [`mobile/src/lib/selfcheck.ts`](mobile/src/lib/selfcheck.ts)
- **Muammo Tavsifi:** Mobil tushum `debt_amount` yozmasdi, veb chek qolgan qarzni 0 ko'rsatardi. Sessiya qayta ochilganda klinika holati keshdan o'qilardi. Admin `created_by_id` yozgan bemor shifokordan yashirardi. Bo'sh status faol deb o'tardi.
- **Sababi:** To'lov qatori `debt_amount` siz ketardi. `restoreSession` serverdagi `clinics` qatorini qayta o'qimasdi. Bemor filtri `created_by_id` ni shifokor biriktiruvi deb olardi. `clinicSignInError` bo'sh statusni o'tkazib yuborardi.
- **Qanday tuzatildi:** Tushumdan keyingi qolgan qarz `debt_amount` ga yoziladi. Tiklashda klinika qatori o'qiladi; tarmoq uzilsa kesh qoladi, qator yo'q yoki status `Active` emas bo'lsa chiqiladi. Biriktirilmagan bemor `created_by_id` ga qaramay ko'rinadi.
- **Qaytalamaslik choralari:** `mobile/src/lib/selfcheck.ts` da `created_by_id` li biriktirilmagan bemor ko'rinishini tekshiring. `debt_amount` ni 0 ga tushirib qoldirmang. Statusni faqat `Active` ga teng deb oching. So'rov xatosida oflayn foydalanuvchini chiqarmang.

### Mobil ilova shifokorga klinika moliyasini ochadi va obuna kunini qurilma vaqtida yopadi
- **Sana:** 2026-12-18
- **Tuzatilgan Fayllar:**
  - [`mobile/src/lib/access.ts`](mobile/src/lib/access.ts)
  - [`mobile/src/lib/dates.ts`](mobile/src/lib/dates.ts)
  - [`mobile/src/api/crm.ts`](mobile/src/api/crm.ts)
  - [`mobile/src/api/session.ts`](mobile/src/api/session.ts)
- **Muammo Tavsifi:** Shifokor mobil ilovada to'lovlar yorlig'ini, bugungi tushumni va to'lov qo'shishni ko'rardi. Obuna tugash kuni qurilmaning mahalliy yarim tunida yopilardi. Yangi to'lov bemor qarzini barcha to'lov qatorlaridan qayta hisoblardi.
- **Sababi:** Mobil `page_access` ni login javobidan olmaydi va vebdagi `accessDecision` ni qo'llamaydi. `isExpired` qurilma vaqt mintaqasidagi `Date` bilan solishtiradi. Balans `Debt − Income` yig'indisi edi.
- **Qanday tuzatildi:** Sahifa ruxsati veb bilan bir xil: shifokor bemor va qabulni ko'radi, to'lov va qarz yopiq, aniq `true`/`false` ustun. Obuna `expires_at` ni Asia/Tashkent kuni bilan solishtiradi, bekor qilingan obuna shu kungacha ochiq. Tushum bemorning saqlangan qarzidan ayiriladi, butun daftar qayta yozilmaydi.
- **Qaytalamaslik choralari:** `mobile/src/lib/selfcheck.ts` dagi `canAccess` va `isExpired` tekshiruvlari o'tsin. Shifokorga to'lov yorlig'ini sukut bo'yicha qaytarmang. `page_access` ni `users` ustuni deb so'ramang. Qarzni `Debt − Income` dan qayta hisoblamang. Obunani tashqi to'lov havolasi bilan yangilamang. `app.myclinic.crm` ni almashtirmang.

### Obuna bekor qilingan bo'lsa ham kartadan yechish
- **Sana:** 2026-12-16
- **Tuzatilgan Fayllar:**
  - [`api/cron/charge-trials.js`](api/cron/charge-trials.js)
  - [`src/lib/subscriptionCancel.js`](src/lib/subscriptionCancel.js)
  - [`api/_lib/cancelSubscription.js`](api/_lib/cancelSubscription.js)
  - [`src/utils/superAdminBilling.js`](src/utils/superAdminBilling.js)
- **Muammo Tavsifi:** Qo'lda `canceled` / `cancelled` qilingan klinikaning saqlangan kartasidan cron baribir pul yechardi. Sinov yoki to'langan davr oxirida ham shunday bo'lardi.
- **Sababi:** `renewDue` faqat `trialing`, `past_due` va `expired` ni chiqarib tashlardi. Boshqa har qanday status, jumladan `canceled` va `Cancelled`, yangilanish hisoblanardi. Bo'sh status `active` ga aylanardi. `canceled_at` umuman o'qilmasdi.
- **Qanday tuzatildi:** `isCanceledSubscription` bitta tekshiruv. Cron yozishdan oldin uni chaqiradi. Bekor qilish EXT JSON ga yoziladi: `subscription_status=canceled`, `canceled_at`, `cancel_at_period_end`, kim bekor qilgani. Kirish `expires_at` gacha ochiq. MRR bekor qilingan obunani darhol hisoblamaydi.
- **Qaytalamaslik choralari:** `node --test src/lib/subscriptionCancel.test.js` va `node scripts/assert-card-charge-cron.mjs` o'tsin. Yechishni yana status ro'yxati bilan ochmang. `canceled_at` bor klinikani yechmang. Narx va ofertani o'zgartirmang. `patient-y2ii8ynf2` ga yozmang.

### Tasdiqlash tokeni bir marta, karta 320px da sig'adi
- **Sana:** 2026-12-14
- **Tuzatilgan Fayllar:**
  - [`src/lib/superadminSession.js`](src/lib/superadminSession.js)
  - [`api/admin.js`](api/admin.js)
  - [`src/components/superadmin/sa-cards.css`](src/components/superadmin/sa-cards.css)
  - [`src/pages/SuperAdmin.jsx`](src/pages/SuperAdmin.jsx)
- **Muammo Tavsifi:** Tasdiqlash tokeni 5 daqiqa oynasi yangilanganda ikkinchi marta qabul qilinardi. 320px da klinika kartasi o'z ramkasidan chiqardi. O'chirish oynasi parol matnini ko'rsatardi.
- **Sababi:** `consume_rate_limit` hitlarni `floor(now/window)` oynasida sanaydi. Kartochka grid ustuni `min-width: auto` edi.
- **Qanday tuzatildi:** Token `jti` si `p_limit` 1 va token umridan uzun `p_min_gap_seconds` bilan yoziladi. Kartochka `minmax(0, 1fr)`. O'chirish matni alohida.
- **Qaytalamaslik choralari:** `node --test src/lib/superadminSession.test.js` o'tsin. Tasdiqlashni faqat oyna hisobiga qoldirmang. `default_clinic` va `ava-dent` ni o'chirmang.

### Super-admin sahifa o'zi skroll qiladi
- **Sana:** 2026-12-14
- **Tuzatilgan Fayllar:**
  - [`src/pages/SuperAdmin.jsx`](src/pages/SuperAdmin.jsx)
  - [`src/components/superadmin/sa-cards.css`](src/components/superadmin/sa-cards.css)
  - [`api/admin.js`](api/admin.js)
- **Muammo Tavsifi:** Super-admin sahifasi g'ildirak va barmoq bilan pastga tushmasdi. Klinika o'chirish faqat tasdiq oynasi edi. Parol yozuvi klientdan Supabase ga ketardi.
- **Sababi:** `html`, `body`, `#root` da `overflow: hidden`. Super-admin o'z skroll konteyneriga ega emas edi. `confirm_token` keyingi yozuvda tekshirilmasdi.
- **Qanday tuzatildi:** Sahifa `data-superadmin-scroll` ichida `100dvh` va `overflow-y-auto`. Global overflow o'zgarmagan. O'chirish va parol yozuvlari serverda bir martalik token bilan. 360px klinika kartalari ixchamroq.
- **Qaytalamaslik choralari:** `html`/`body`/`#root` overflow ni super-admin uchun ochmang. Parol va o'chirishni klient `supabase.from` bilan yozmang. `default_clinic` va `ava-dent` ni o'chirmang. `monthly_fee` ni boshqa klinika qatorida yangilamang.

### Super-admin sessiya, MRR va to'lov daftari
- **Sana:** 2026-12-14
- **Tuzatilgan Fayllar:**
  - [`api/admin.js`](api/admin.js)
  - [`src/utils/superAdminBilling.js`](src/utils/superAdminBilling.js)
  - [`src/pages/SuperAdmin.jsx`](src/pages/SuperAdmin.jsx)
  - [`src/components/superadmin/BillingPanel.jsx`](src/components/superadmin/BillingPanel.jsx)
- **Muammo Tavsifi:** Har bir sahifa yangilanishida yangi super-admin sessiyasi yaratilardi. MRR uch xil raqam berardi. To'lov daftari brauzer xotirasidan o'qilardi. Yuklash paytida klinikalar qayta yozilardi.
- **Sababi:** `?action=session` har safar `mintSession` chaqirardi. Oylik summa ba'zan katalog narxiga, ba'zan xom `monthly_fee` ga tushardi. `loadClinics` o'qish paytida `saveAll` qilardi.
- **Qanday tuzatildi:** Sessiya faqat loginda yaratiladi va 12 soatlik token ichida qayta ishlatiladi. Chiqish `signOut` global. MRR bitta `summarizeMrr`: fee 0 nol, `demo_clinic` / `qa_review_0212` / `qa_test_1811` va sinov chiqadi. To'lovlar `subscription_payments`. Bitta tahrir bitta qatorni yozadi.
- **Qaytalamaslik choralari:** `node scripts/assert-superadmin-billing.mjs` va `node --test src/lib/superadminSession.test.js src/lib/totp.test.js src/lib/passwordCheck.test.js` o'tsin. `summarizeMrr` dan tashqari yig'indi yozmang. `monthly_fee` ni o'qishda yoki boshqa klinika qatorida qayta yozmang. `ZERO_FEE_POLICY` ni katalogga qaytarmang. `MRR_EXCLUDED_CLINIC_IDS` ro'yxatini ikkinchi joyga ko'chirmang. `default_clinic` va `ava-dent` narxini kodda o'zgartirmang. `ava7` ni qayta yozmang. `patient-y2ii8ynf2` ga yozmang.

### 🔐 Kirish aylanib qoladi va Google tugmasi ishlamaydi — 13.12
- **Sana:** 2026-12-13
- **Tuzatilgan Fayllar:**
  - [`src/lib/authGuard.js`](src/lib/authGuard.js)
  - [`src/lib/logoutSession.js`](src/lib/logoutSession.js)
  - [`src/api/supabaseClient.js`](src/api/supabaseClient.js)
  - [`src/lib/AuthContext.jsx`](src/lib/AuthContext.jsx)
  - [`src/signup-v3/SignupV3Flow.jsx`](src/signup-v3/SignupV3Flow.jsx)
  - [`src/lib/googleStart.js`](src/lib/googleStart.js)
- **Muammo Tavsifi:** Chiqib, qayta kirganda Kirish cheksiz aylanardi. Ro'yxatdagi «Google bilan davom etish» hech narsa qilmasdi.
- **Sababi:** Muddati o'tgan sessiya yangilanishi auth qulfini ushlab turardi va `getSession` / `signOut` / `setSession` tugamasdi. Yuklanish ekrani shu va'dani kutardi. SignupV3 Google tugmasiga `onGoogle` ulanmagan edi. Google bu yerda Supabase OAuth emas, ID token.
- **Qanday tuzatildi:** Auth so'rovi va o'qish vaqt bilan yopiladi. Chiqish sessiyani tozalaydi va osilgan `signOut` ni kutmaydi. Kechikkan yozuv sessiyani qayta yozmaydi. Kirish xato va «Qayta urinib ko'ring» bilan tugaydi. Google tugmasi ID token yuboradi. O'rnatilgan ilova oynani almashtirmaydi.
- **Qaytalamaslik choralari:** `node --test src/lib/authGuard.test.js src/lib/logoutSession.test.js src/lib/googleStart.test.js` o'tsin. `navigator.locks` ni qaytarmang. `signOut` ni cheksiz kutmang. SignupV3 Google tugmasini `onGoogle` siz qoldirmang. Shifokor Google orqali klinika ochmasin.

### 🕐 Kun vaqti kesilishi va Qabulda rangi — 13.12
- **Sana:** 2026-12-13
- **Tuzatilgan Fayllar:**
  - [`src/components/appointments/DayStageCard.jsx`](src/components/appointments/DayStageCard.jsx)
  - [`src/components/appointments/appointmentSheet.css`](src/components/appointments/appointmentSheet.css)
  - [`src/pages/MobileAppointmentsV2.jsx`](src/pages/MobileAppointmentsV2.jsx)
  - [`src/lib/appointmentStatus.js`](src/lib/appointmentStatus.js)
  - [`src/components/appointments/DoctorDayGrid.jsx`](src/components/appointments/DoctorDayGrid.jsx)
- **Muammo Tavsifi:** Qabuli bor qatorda `14:00` chapdan `.4:00` bo'lib ko'rinardi. 360px da ism va menyu siqilardi. Desktopdagi Qabulda kartasi och moviy edi.
- **Sababi:** Vaqt ustuni 52px edi, 15px yozuv va nuqta sig'masdi, `justify-end` chapga chiqardi, `content-visibility: auto` esa shu chiqishni kesardi. Desktop foni `APPOINTMENT_STATUS_CARD_CLASS` dagi `#E1F5FE` va shifokor rangidagi chap chekka edi.
- **Qanday tuzatildi:** Vaqt ustuni `3.25rem` va qisqarmaydi. Karta qolgan enni oladi, ism ellipsis. Menyu 44px. Desktop va mobil bitta palitra: Qabulda binafsha.
- **Qaytalamaslik choralari:** Vaqt ustunidan `min-width` ni olmang va kartani `content-visibility: auto` ga qaytarmang. Qabulda fonini `#E1F5FE` qilmang. Desktopga bosqich tugmalarini shu palitra o'zgarishi bilan qo'shmang.

### 📅 Mobil kun kartasi va yangi uchrashuv varag'i — 13.12
- **Sana:** 2026-12-13
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobileAppointmentsV2.jsx`](src/pages/MobileAppointmentsV2.jsx)
  - [`src/components/appointments/DayStageCard.jsx`](src/components/appointments/DayStageCard.jsx)
  - [`src/lib/appointmentQuickActions.js`](src/lib/appointmentQuickActions.js)
  - [`src/components/appointments/AppointmentModal.jsx`](src/components/appointments/AppointmentModal.jsx)
  - [`src/lib/appointmentServiceFilter.js`](src/lib/appointmentServiceFilter.js)
- **Muammo Tavsifi:** Kun kartasidagi Keldi / Qabulda / Kelmadi tugmalari bir xil oq edi. Keldi nishoni «Kutilmoqda» bo'lib qolardi, chunki Rejalashtirilgan va Keldi bir xil tarjimani olardi. Yangi uchrashuv oynasi telefonda markazda suzib turardi, bemor maydoni vaqtlar ustiga yopishardi, xizmatlar ichida ikkinchi skroll bor edi.
- **Sababi:** Kartochka foni faqat yakunlangan va kelmagan holatda o'zgarardi. Holat yozuvi `appointments.waiting` kalitidan o'qilardi. Bemor bloki skrolldan tashqarida `shrink-0` edi. Xizmat ro'yxati `max-h-[180px] overflow-y-auto` edi. Dialog `top/left 50%` bilan markazlashgan edi.
- **Qanday tuzatildi:** Har bosqich o'z keyingi tugmalarini ko'rsatadi. Nishon va chap chekka holat rangida. Bosish darhol chiziladi, xato bo'lsa qaytadi. Telefon varag'i pastga yopishadi, bitta skroll, tanlangan xizmatlar footer ustida turadi.
- **Qaytalamaslik choralari:** `node --test src/lib/appointmentQuickActions.test.js src/lib/appointmentServiceFilter.test.js` o'tsin. Shifokorga To'lovni `mayOfferPayment` siz ochmang. Xizmat ro'yxatiga ichki `max-h` skroll qaytarmang. Bemor maydonini skrolldan tashqariga chiqarmang. Yangi holat qiymati qo'shmang.

### 🔄 Deploy ochiq oynani ikki marta yangilaydi — 13.12
- **Sana:** 2026-12-13
- **Tuzatilgan Fayllar:**
  - [`public/sw-activate-reload.js`](public/sw-activate-reload.js)
  - [`src/lib/swUpdate.js`](src/lib/swUpdate.js)
  - [`src/lib/swUpdatePolicy.js`](src/lib/swUpdatePolicy.js)
  - [`src/lib/unsavedGuard.js`](src/lib/unsavedGuard.js)
  - [`src/components/pwa/AppUpdateNotice.jsx`](src/components/pwa/AppUpdateNotice.jsx)
  - [`src/components/ui/dialog.jsx`](src/components/ui/dialog.jsx)
  - [`src/components/ui/sheet.jsx`](src/components/ui/sheet.jsx)
  - [`src/components/ui/alert-dialog.jsx`](src/components/ui/alert-dialog.jsx)
  - [`vite.config.js`](vite.config.js)
- **Muammo Tavsifi:** Har bir production deploydan keyin ochiq tablar o'z-o'zidan, ko'pincha ikki marta, qayta yuklanardi. Yarim to'ldirilgan forma yoki ochiq oyna (masalan, «Yangi uchrashuv») o'chib ketardi.
- **Sababi:** Ikki yo'l bir-birini bilmasdi. `sw-activate-reload.js` faollashganda har bir oynani `client.navigate` qilardi. `swUpdate.js` esa `controllerchange` da darhol `location.reload()` qilardi. Ikkalasi ham ochiq dialog va kirizilgan formani tekshirmasdi.
- **Qanday tuzatildi:** Qayta yuklash faqat sahifa tomonida. Worker faqat klientlarni oladi va eskigan guard keshini tozalaydi, oynalarni navigate qilmaydi. Yangilanish tayyor bo'lsa «Yangi versiya tayyor» / «Yangilash» toasti chiqadi. Avtomatik yuklash dialog, varaq, ogohlantirish oynasi yoki kirizilgan forma ochiq bo'lsa kutadi; oyna yopilganda, marshrut o'zgaganda yoki tab 30 soniyadan ko'p yashiringanda qo'llanadi. 15 soniyalik qulf ikkinchi yuklashni to'xtatadi.
- **Qaytalamaslik choralari:** `node --test src/lib/swUpdatePolicy.test.js` o'tsin. `client.navigate` ni worker ga qaytarmang. `location.reload()` ni `swUpdate.js` ichida ikkinchi joyga qo'shmang. Ochiq `[role=dialog][data-state=open]` yoki `data-unsaved` formani e'tiborsiz qoldirib darhol reload qilmang. `navigateFallback: 'index.html'` va build tokeni (`VITE_BUILD_ID` / `SW_RELOAD_TOKEN`) qolsin — tokenni bitta doimiy satrga qaytarmang. Chunk reload (`chunk_reload:<build id>`) alohida, har buildda bir marta.

### 📦 Eski chunk «Sahifa xatosi» — 12.12
- **Sana:** 2026-12-12
- **Tuzatilgan Fayllar:**
  - [`src/lib/chunkReload.js`](src/lib/chunkReload.js)
  - [`src/utils/lazyWithRetry.js`](src/utils/lazyWithRetry.js)
  - [`src/components/layout/ErrorBoundary.jsx`](src/components/layout/ErrorBoundary.jsx)
  - [`src/main.jsx`](src/main.jsx)
- **Muammo Tavsifi:** 360px da Ombor va Xizmatlar birinchi ochilishda `SAHIFA XATOSI: Failed to fetch dynamically imported module` chiqardi. Qo'lda yangilagach ketdi.
- **Sababi:** `isChunkLoadError` uchala brauzer matnini taniydi. Ombor/Xizmatlar `lazyWithRetry` ichida. `vite:preloadError` tinglovchisi yo'q edi. Xato sahifasini `ErrorBoundary.jsx` chizadi (`Sahifa xatosi`, CSS `uppercase`). Uning bayrog'i `sessionStorage` da doimiy `chunk_eb_soft_reload=1` va muvaffaqiyatdan keyin o'chirilmaydi, shuning uchun shu tabdagi keyingi deploy qayta yuklamaydi va sahifa chiqadi.
- **Qanday tuzatildi:** Bayroq `chunk_reload:<build id>`. Har bir buildda aynan bitta avtomatik reload. Ikkinchi marta shu buildda xato sahifasi. `vite:preloadError` ham shu bayroqdan o'tadi.
- **Qaytalamaslik choralari:** `node --test src/lib/chunkReload.test.js` o'tsin. `chunk_eb_soft_reload` ni qaytarmang. Muvaffaqiyatli import bayroqni o'chirmasin.

### 📡 Bemor saqlashda Failed to fetch va kalit o'lchami — 12.12
- **Sana:** 2026-12-12
- **Tuzatilgan Fayllar:**
  - [`src/lib/patientSave.js`](src/lib/patientSave.js)
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/components/ui/switch.jsx`](src/components/ui/switch.jsx)
  - [`src/index.css`](src/index.css)
  - [`public/sw-activate-reload.js`](public/sw-activate-reload.js)
  - [`vite.config.js`](vite.config.js)
- **Muammo Tavsifi:** Yangi bemorning 1-bosqichida ba'zan toast `TypeError: Failed to fetch` va qatorda `Bemor saqlashda xatolik: TypeError: Failed to fetch` chiqardi, bemor saqlanmadi. Toza profilada POST 201. Telefonda Kirish huquqlari kalitlari baland kapsula bo'lib, tugmasi yo'ldan chiqib turardi. Xizmat oynasidagi Faollik va Tish Raqami kalitlari boshqa (moviy) uslubda edi.
- **Sababi:** So'rov to'g'ridan-to'g'ri `POST {VITE_SUPABASE_URL}/rest/v1/patients` (Supabase klient, `/api` emas). #106 va #107 API manzili, CSP, CORS yoki Supabase URL ni o'zgartirmagan. Joriy workbox marshrutlari `supabase.co` va POST ni ushlamaydi; `navigateFallback` faqat `mode=navigate`. Eski xizmat ishchisi yangilanishi zaif edi: qayta yuklash belgisi doimiy `lower-arch-unmirror-v1` bo'lib, keyingi deploylar ochiq oynani yangilamagan. 768px dan kichik ekranda `button { min-height: 44px }` kalitni cho'zgan, `flex-shrink` esa enini toraytirgan.
- **Qanday tuzatildi:** Tarmoq uzilishida aniq o'zbek matn va «Qayta urinish». Qayta urinish shu mijoz `id` sini yuboradi; qator bor bo'lsa ikkinchi bemor yozilmaydi. Har bir build uchun yangi SW token. Bitta yashil Switch, o'lchami inline, barcha kalitlar shu komponentda.
- **Qaytalamaslik choralari:** `node --test src/lib/patientSave.test.js src/lib/swRoutes.test.js src/components/ui/switch.test.js src/api/entityWrite.test.js` o'tsin. Bemor yaratishda yangi tasodifiy id ni har urinishda qayta tanlamang. `button { min-height: 44px }` dan `[role=switch]` ni chiqarmang. `sw-activate-reload.js` dagi tokenni yana bitta doimiy satrga qaytarmang. `runtimeCaching` ga `supabase.co` ni qo'shmang.

### 🚪 Chiqish sessiyani yopmaydi — 11.12
- **Sana:** 2026-12-11
- **Tuzatilgan Fayllar:**
  - [`src/lib/logoutSession.js`](src/lib/logoutSession.js)
  - [`src/lib/AuthContext.jsx`](src/lib/AuthContext.jsx)
- **Muammo Tavsifi:** Shifokor «Chiqish» bosganda `/doctor/dashboard` ochiq qoladi. Yon panel va foydalanuvchi menyusi bir xil.
- **Sababi:** `logout` `signOut` ni kutmaydi va `location.href` ni `/login?next=/doctor/dashboard` ga qo'yadi. Token `myclinic-crm-auth` da qolsa, login sahifasi `next` bo'yicha dashboardga qaytaradi. Bu `main` (6817737) da ham bor, #103 keltirmagan.
- **Qanday tuzatildi:** `myclinic-crm` va `sb-` kalitlari tozalanadi, Supabase `signOut` kutiladi, keyin `location.replace('/login')`.
- **Qaytalamaslik choralari:** `node --test src/lib/logoutSession.test.js`. Chiqishni `loginPathFor` ga qaytarmang.



### 👁 Bemor profilini ochish yozadi va implant backfill narxni ko'paytiradi — 10.12
- **Sana:** 2026-12-10
- **Tuzatilgan Fayllar:**
  - [`src/pages/PatientProfile.jsx`](src/pages/PatientProfile.jsx)
  - [`src/pages/MobilePatientProfile.jsx`](src/pages/MobilePatientProfile.jsx)
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
  - [`src/lib/treatmentDelete.js`](src/lib/treatmentDelete.js)
  - [`src/lib/paymentDebt.js`](src/lib/paymentDebt.js)
  - [`src/lib/implantBackfill.js`](src/lib/implantBackfill.js)
  - [`src/components/implants/implantFactura.js`](src/components/implants/implantFactura.js)
  - [`src/components/implants/ImplantBackfillPanel.jsx`](src/components/implants/ImplantBackfillPanel.jsx)
  - [`src/pages/MobilePayroll.jsx`](src/pages/MobilePayroll.jsx)
- **Muammo Tavsifi:** Implantlar ro'yxatidan bemor profiliga o'tish `patients` jadvaliga PATCH yubordi (`total_debt` / `total_paid`). Saqlangan 1 270 000 ledgerdagi 20 000 ga yozildi. Rejaga bog'lanmagan implantlar oynasi bitta tish yozuvini 4 tishga ko'paytirib 6 000 000 qildi. 360px da ish haqi yorliqlari, Pasport tugmasi va umumiy summa kesildi.
- **Sababi:** `PatientProfile` yuklangach `ledgerForPatient` ni saqlangan balans bilan solishtirib, farq bo'lsa `Patient.update` chaqirdi. `syncPatientBalance` esa barcha Debt qatorlarini, jumladan Planned implant qarzini, qo'shib hisoblardi. Legacy `tooth_numbers` (`ur5`, `lr6`, `ll5`, `ll6`) har tishga `price` ni qo'lladi.
- **Qanday tuzatildi:** Profilni ochish yozmaydi. Balans faqat saqlashdan keyin va faqat ledger formulasi bilan yoziladi. Legacy ro'yxat bitta `tooth_number` sifatida baholanadi va "Tekshirish kerak" da qoladi. Plandagi tish qayta qo'shilmaydi. Dialogda Bekor bor.
- **Qaytalamaslik choralari:** `node --test src/lib/profileViewWrite.test.js src/lib/patientBalance.test.js src/lib/implantBackfill.test.js` o'tsin. Ko'rish effektida `Patient.update` qaytarmang. `price` ni tish soniga faqat aniq FDI ro'yxatida ko'paytiring.

### 💳 To'lovni ko'rish yozadi va chiqarib yuboradi — 08.12
- **Sana:** 2026-12-08
- **Tuzatilgan Fayllar:**
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
  - [`src/pages/MobilePaymentsV2.jsx`](src/pages/MobilePaymentsV2.jsx)
  - [`src/lib/paymentDebt.js`](src/lib/paymentDebt.js)
  - [`src/lib/authSession.js`](src/lib/authSession.js)
  - [`src/api/supabaseClient.js`](src/api/supabaseClient.js)
- **Muammo Tavsifi:** Ko'z tugmasi "Jami to'langan"ni 0 ko'rsatadi, "To'liq yopilgan" deb miltillaydi, "O'zgarish saqlandi" deyadi va Yopishdan keyin /login?next=/payments ga chiqaradi.
- **Sababi:** Ochish `patients.total_paid` va `total_debt` ni yozardi. To'langan summa saqlangan `total_paid` dan, qarz esa boshqa ledgerdan olinardi. Qayta sessiyada 401 bo'lmagan javob ham sessiyani o'ldirardi.
- **Qanday tuzatildi:** Uchta raqam `paymentDetailFigures` dan. Yuklanmaguncha holat chiqmaydi. Ko'rish yozmaydi. Faqat 401 yoki muddati o'tgan JWT chiqaradi.
- **Qaytalamaslik choralari:** `node --test src/lib/paymentView.test.js src/lib/authSession.test.js` o'tsin. Ko'z tugmasidan `Patient.update` chaqirmang. 403 yoki 500 ni sessiya tugadi deb o'qimang.

### 🔐 Login tabi Klinika ID ni tozalaydi, push banneri kirishda
- **Sana:** 2026-12-08
- **Tuzatilgan Fayllar:**
  - [`src/pages/Login.jsx`](src/pages/Login.jsx)
  - [`src/lib/loginForm.js`](src/lib/loginForm.js)
  - [`src/components/notifications/NativePushManager.jsx`](src/components/notifications/NativePushManager.jsx)
  - [`src/lib/pushPrompt.js`](src/lib/pushPrompt.js)
- **Muammo Tavsifi:** Kirish jarayonida Shifokor tabiga o'tish Klinika ID ni bo'shatardi va "Iltimos, barcha maydonlarni to'ldiring" chiqardi. Mobilida "Eslatmalarni oling" banneri login va ro'yxat sahifasining ustini yopardi.
- **Sababi:** Maydonlar boshqariladi, brauzer to'ldirgan qiymat esa state da yo'q. Tab (yoki loading) qayta chizganda React `value=""` ni DOM ga yozadi. Push banneri har bir marshrutda, kirishdan oldin ham, 5 soniyadan keyin ochilardi.
- **Qanday tuzatildi:** Tab almashtirish va kirish DOM dagi qiymatni state ga oladi, bo'sh DOM yozilgan qiymatni o'chirmaydi. Banner faqat kirilgandan keyin va auth sahifasida emas.
- **Qaytalamaslik choralari:** `node --test src/lib/loginForm.test.js` o'tsin. Login maydonini `value=""` bilan qayta chizib, brauzer qiymatini tashlab yubormang. `NativePushManager` ni `/login` va `/register` da ochmang.



### 🕐 Sinov muddati 00:00–05:00 Toshkentda 13 kun
- **Sana:** 2026-12-08
- **Tuzatilgan Fayllar:**
  - [`api/_lib/dates.js`](api/_lib/dates.js)
  - [`api/auth.js`](api/auth.js)
  - [`api/cron/charge-trials.js`](api/cron/charge-trials.js)
- **Muammo Tavsifi:** 00:00 dan 05:00 gacha (Toshkent) ro'yxatdan o'tgan klinika 14 kun o'rniga 13 kun olardi.
- **Sababi:** `trial_ends_at` UTC sanasidan hisoblangan. Toshkent UTC+5, shu oyna hali oldingi UTC kuni.
- **Qanday tuzatildi:** Sinov tugashi `tashkentToday() + 14`. Cron `isTrialChargeDue` bilan o'sha Toshkent kunida solishtiradi.
- **Qaytalamaslik choralari:** `node --test src/lib/signupFoundation.test.js` o'tsin. `Date.UTC(...getUTCDate() + 14)` ni sinov oxiri deb qaytarmang. `20261208100000`–`20261208100200` ni prodga o'zi qo'llamang.

### 📱 Mobil implantlar bo'sh, filtr va kesilgan yozuvlar — 07.12
- **Sana:** 2026-12-07
- **Tuzatilgan Fayllar:**
  - [`src/lib/implantListFilters.js`](src/lib/implantListFilters.js)
  - [`src/pages/Implants.jsx`](src/pages/Implants.jsx)
  - [`src/pages/MobileImplants.jsx`](src/pages/MobileImplants.jsx)
  - [`src/pages/MobileLeadsV6.jsx`](src/pages/MobileLeadsV6.jsx)
  - [`src/pages/MobilePatientsV2.jsx`](src/pages/MobilePatientsV2.jsx)
  - [`src/pages/MobilePatientProfile.jsx`](src/pages/MobilePatientProfile.jsx)
- **Muammo Tavsifi:** Telefonda implantlar 0, kompyuterda 36. Kompyuterda KPI 36, jadval bo'sh, filtr tozalanguncha. Shifokor lidlarida "LIDLAR TOPILMADI" va JAMI 0. Ism, holat, Implant yorlig'i, filial va qarz summasi kesiladi.
- **Sababi:** Desktop va mobil bir xil `filterFirma` / `activeTab` kalitini baham ko'radi: mobil `null`, desktop `'all'`. `'all'` mobilni bo'shatadi, `null` desktop jadvalini bo'shatadi, KPI esa filtrlanmagan uzunlik. Lidlar: `doctor_sees_lead` tayinlanmagan lidni shifokorga bermaydi; default_clinic dagi 17 lidning hammasi tayinlanmagan.
- **Qanday tuzatildi:** Filtr kalitlari ajratildi va `null` / `'all'` ikkalasi ham "barchasi". KPI jadval bilan bir xil to'plam. Shifokor bo'sh holati tayinlangan lidlar haqida yozadi. Yorliqlar o'raladi, kesilmaydi.
- **Qaytalamaslik choralari:** `node --test src/lib/implantListFilters.test.js` o'tsin. Implant filtrini ikki ekran o'rtasida bir kalitga yozmang.



### 📒 Qarz, chek, ish haqi va shanba 19:00 — 07.12
- **Sana:** 2026-12-07
- **Tuzatilgan Fayllar:**
  - [`src/lib/paymentDebt.js`](src/lib/paymentDebt.js)
  - [`src/lib/paymentPlanServices.js`](src/lib/paymentPlanServices.js)
  - [`src/components/patients/ExcelTreatmentsView.jsx`](src/components/patients/ExcelTreatmentsView.jsx)
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
  - [`src/pages/Reports.jsx`](src/pages/Reports.jsx)
  - [`src/lib/bookingHours.js`](src/lib/bookingHours.js)
  - [`src/lib/clinicHours.js`](src/lib/clinicHours.js)
  - [`supabase/migrations/20261207700000_clinic_hours_guard.sql`](supabase/migrations/20261207700000_clinic_hours_guard.sql)
- **Muammo Tavsifi:** TEST DocAdded Patsient kartasi 35 000 / 115 000, reja yorlig'i 325 000 / 125 000. Chekda Qoldiq 0 va avans faqat oxirgi to'lov. Hisobot Demo Adminga 500 000 yozadi, ish haqi esa Biriktirilmagan. Shanba 19:00 ogohlantirmasdan saqlanadi. To'lov oynasi har rejani ikki marta ko'rsatadi.
- **Sababi:** Reja yorlig'i `paid_amount` (avans ichida) va qabuldan ochilgan, hali boshlanmagan rejalarni qo'shadi. Chek bo'sh embedded ro'yxatdan hisoblanadi. Hisobot adminlarni shifokor deb oladi. `user-giw33ls` da ish vaqti yo'q, trigger klinikani tekshirmaydi. Sozlamalar standarti 08:00–00:00, sahifa matni 09:00–18:00. Jadval TEST shifokorni yashiradi.
- **Qanday tuzatildi:** Karta, reja yorlig'i, chek va faktura `ledgerForPatient` / `receiptLedger` / `planLedgerRows`. Hisobot `earnsCommission`. Jadval va trigger shifokor soati va klinika oynasi (standart Du–Sha 09:00–18:00). Bitta xizmatli reja bitta qator.
- **Qaytalamaslik choralari:** `node --test src/lib/retest0712.test.js` o'tsin. Qarzni `paid_amount` yoki Debt−Income dan qayta hisoblamang. Chekni faqat yangi qatordan chiqarmang. `20261207700000` ni prodga o'zi qo'llamang.

### 🔐 Login 500 va klinika manzili — 07.12 hotfix
- **Sana:** 2026-12-07
- **Tuzatilgan Fayllar:**
  - [`api/_lib/loginLookup.js`](api/_lib/loginLookup.js)
  - [`api/auth.js`](api/auth.js)
  - [`src/api/supabaseClient.js`](src/api/supabaseClient.js)
  - [`src/api/missingColumn.js`](src/api/missingColumn.js)
  - [`src/lib/telegramReminderService.js`](src/lib/telegramReminderService.js)
  - [`supabase/migrations/20261207550000_clinic_address.sql`](supabase/migrations/20261207550000_clinic_address.sql)
- **Muammo Tavsifi:** Har bir parol bilan kirish `500 db_error` qaytardi. `test_mob_dr` kabi login topilmadi. Sozlamalarni saqlash va Telegram eslatmasidagi klinika qatori `address` ustuni yo'qligi uchun yiqildi.
- **Sababi:** Login `select` ro'yxati prod `users` da yo'q yetti ustunni so'radi (`avatar_url`, `photo_url`, `status`, `page_access`, `working_hours`, `email`, `is_active`) va PostgREST `42703` berdi. `safeName` `_` ni o'chirardi. `clinics.address` hech qachon yaratilmagan, lekin insert/update qaytuvchi `select` va telegram so'rovi shu ustunni so'radi. Body dan olib tashlash select ro'yxatini o'zgartirmasdi.
- **Qanday tuzatildi:** Serverdagi login `select('*')` va `_` / `%` / `\` ni qochiradi. Parol javobga `sanitizeUser` dan keyin chiqmaydi. Klinika yozuvi va telegram qidiruvi yo'q ustunni select dan ham tashlab qayta urinib ko'radi. `clinics.address` migratsiyasi `20261207550000` (qo'llanmagan).
- **Qaytalamaslik choralari:** `node --test src/lib/loginLookup.test.js src/api/missingColumn.test.js` o'tsin. Login qidiruvini yana aniq ustun ro'yxatiga almashtirmang — prod da yo'q ustun `42703` qaytaradi. Brauzer `users` dan `select('*')` qilmasin. `address` ni qaytuvchi select yoki telegram so'rovidan tushirib bo'lmaydigan qilib qaytarmang. `20261207550000` ni prodga o'zi qo'llamang.

### 📋 Eslatma/implant ro'yxati, bemor kartasi, bugungi kun
- **Sana:** 2026-12-07
- **Tuzatilgan Fayllar:**
  - [`src/lib/doctorScope.js`](src/lib/doctorScope.js)
  - [`src/pages/MobileRecall.jsx`](src/pages/MobileRecall.jsx)
  - [`src/pages/MobileImplants.jsx`](src/pages/MobileImplants.jsx)
  - [`src/pages/MobilePatientProfile.jsx`](src/pages/MobilePatientProfile.jsx)
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`src/components/appointments/CalendarView.jsx`](src/components/appointments/CalendarView.jsx)
  - [`src/utils/dashboardUtils.js`](src/utils/dashboardUtils.js)
- **Muammo Tavsifi:** Saqlangan eslatma va implant ro'yxatda yo'q, implant tugmasi «Saqlanmoqda...» da qoladi. Bemor kartasi skeletda turadi. Kalendar bugunni 8 dekabr, panel 7 dekabr ko'rsatadi. Shifokor implant formasida boshqa shifokorlarni ko'radi, faktura jami «— so'm», jadval 23:00 gacha ochiq va slotda «TEST !».
- **Sababi:** Yangi qatorlarda `doctor_id` bo'sh, ro'yxat esa faqat shu id bilan filtrlangan. Mobil karta bemor qatori bilan birga barcha bemorlar va xodimlar ro'yxatini kutadi. Kalendar buguni qurilma sanasidan oladi.
- **Qanday tuzatildi:** Shifokor o'z id si, ismi yoki biriktirilmagan bemori bo'yicha ko'radi. Saqlash `doctor_id` yozadi va tugma holatini yopilishda tozalaydi. Karta avval bemorning o'z qatorini chizadi. Bugun Asia/Tashkent. Test xodim jadvaldan chiqadi. Chiqish tasdiq so'raydi.
- **Qaytalamaslik choralari:** `node --test src/lib/doctorScope.test.js` o'tsin. Doktor ro'yxatini faqat `doctor_id` tengligiga qaytarmang. Bemor kartasida `Patient.list` ni skelet oldiga qo'ymang. `new Date().toISOString().slice(0, 10)` ni klinika buguni deb ishlatmang. TEST qatorlarini o'chirmang.



### 🔐 Klinik sir, xalqaro lid telefoni, Toshkent jadvali
- **Sana:** 2026-12-07
- **Tuzatilgan Fayllar:**
  - [`supabase/migrations/20261207600000_clinic_secret_redaction_v2.sql`](supabase/migrations/20261207600000_clinic_secret_redaction_v2.sql)
  - [`supabase/migrations/20261207610000_lead_phone_e164.sql`](supabase/migrations/20261207610000_lead_phone_e164.sql)
  - [`supabase/migrations/20261207620000_appointment_tashkent_wall.sql`](supabase/migrations/20261207620000_appointment_tashkent_wall.sql)
  - [`api/_lib/clinicSecrets.js`](api/_lib/clinicSecrets.js)
  - [`api/webhooks/leads.js`](api/webhooks/leads.js)
  - [`api/auth.js`](api/auth.js)
  - [`src/lib/leadPhone.js`](src/lib/leadPhone.js)
  - [`src/lib/appointmentWall.js`](src/lib/appointmentWall.js)
  - [`supabase/MIGRATION_HISTORY_REPAIR.md`](supabase/MIGRATION_HISTORY_REPAIR.md)
- **Muammo Tavsifi:** `20261207330000` logo ichidagi kalitni ko'chirsa sayt va Make.com lidlari 401 bo'lardi, chunki server kalitni faqat `clinics.logo` dan o'qirdi va `crm_private` PostgREST da yo'q. Siri yo'q klinikalar logosi qayta formatlanardi. Lid triggeri +998 dan boshqa raqamni rad etardi. Qabul triggeri `date` ni UTC deb o'qib, 00:00–05:00 Toshkentni oldingi kunga tushirardi.
- **Sababi:** Kalit `logo` matnida edi. `service_role` `crm_private.clinic_secrets` ni o'qiy olmasdi. Telefon tekshiruvi faqat `998` ni qabul qilardi. `appointments.date` timestamptz (YYYY-MM-DD → 00:00 UTC), tashrif vaqti esa `time` ustunida.
- **Qanday tuzatildi:** 330000 olib tashlandi. Yangi migratsiya faqat siri bor klinikani ko'chiradi. O'qish `get_clinic_secret` / `get_clinic_by_webhook_key` orqali, yo'q bo'lsa logo. Telefon E.164 (8–15), UI da +998 qoladi. Jadval Asia/Tashkent, yarim tun UTC 05:00 deb o'qilmaydi.
- **Qaytalamaslik choralari:** `node --test src/lib/clinicSecrets.test.js src/lib/migrationGuards.test.js src/lib/auditFixes.test.js` o'tsin. `20261207330000` ni qayta qo'shmang. `crm_private` ni Data API ga ochmang. Siri yo'q klinika logosini yozmang. `MIGRATION_HISTORY_REPAIR.md` dagi repair ni prodga o'zi ishga tushirmang. TEST qatorlarini o'zgartirmang. Login qidiruvini `findLoginCandidates` dan qaytarmang. `clinics.address` qayta urinishini olib tashlamang.

### 📱 Mobil 2 — rozilik tabi, shifokor lidlari, bitta xarajat, 400px
- **Sana:** 2026-12-07
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobilePatientProfile.jsx`](src/pages/MobilePatientProfile.jsx)
  - [`src/lib/leadAccess.js`](src/lib/leadAccess.js)
  - [`src/lib/clinicFinance.js`](src/lib/clinicFinance.js)
  - [`src/lib/paymentDebt.js`](src/lib/paymentDebt.js)
  - [`src/pages/Expenses.jsx`](src/pages/Expenses.jsx)
  - [`src/pages/Reports.jsx`](src/pages/Reports.jsx)
  - [`api/auth.js`](api/auth.js)
  - [`supabase/migrations/20261207500000_doctor_leads_and_list_indexes.sql`](supabase/migrations/20261207500000_doctor_leads_and_list_indexes.sql)
- **Muammo Tavsifi:** Rozilik tabi `?tab=consent` bo'lib tish kartasida qolardi. Shifokor barcha lid telefonlarini ko'rardi va yangi bemor formasida 8 ta shifokor chiqardi. Hisobot xarajati xarajat sahifasidan 491 800 ga farq qilardi. Ish haqi, hisobot va eslatma 0 ko'rsatib sekin ochilardi. Shifokor kirishi `/login` da qolardi. Jadval 08:00–00:00 edi.
- **Sababi:** Mobil tab ruxsat ro'yxatida `consent` yo'q edi. Lid filtri yo'q ustunlarga qarardi va tayinlanmagan lidni hammasiga ochardi. Xarajat oyi `slice(0, 7)` bilan `07.12.2026` ni tashlab yuboradi. Login barcha xodimlarni o'qib, noto'g'ri tabda to'xtatardi.
- **Qanday tuzatildi:** Rozilik tabi ochiladi. Qarz faqat qabul qilingan reja. Shifokor faqat o'ziga biriktirilgan lidni ko'radi (UI va restrictive RLS). Shifokor ro'yxatida faqat o'zi. Hisobot va xarajat bitta `financeExpenseTotal` / `recordInFinancePeriod`. Login username bo'yicha, jadval shifokor soatlari, skelet 0 o'rniga.
- **Qaytalamaslik choralari:** `node --test src/lib/mobilePart2.test.js` o'tsin. Qarzni barcha rejalar yig'indisidan qayta hisoblamang. Lidni `assigned_doctor_id` bo'shligi bilan hamma shifokorga ochmang. Xarajat oyini `String(date).slice(0, 7)` qilmang. `users` dan `select('*')` qilmang. `20261207500000` ni prodga o'zi qo'llamang. TEST qatorlarini o'zgartirmang.

### 📱 Mobil: bemor ustasi, bo‘sh sahifa, kalit, onboarding
- **Sana:** 2026-12-07
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/components/marketing/ClinicSecretField.jsx`](src/components/marketing/ClinicSecretField.jsx)
  - [`src/components/layout/NativeMobileLayout.jsx`](src/components/layout/NativeMobileLayout.jsx)
  - [`src/pages/Login.jsx`](src/pages/Login.jsx)
  - [`api/auth.js`](api/auth.js)
  - [`supabase/migrations/20261207600000_clinic_secret_redaction_v2.sql`](supabase/migrations/20261207600000_clinic_secret_redaction_v2.sql)
- **Muammo Tavsifi:** Saqlangach «Yakunlash» saqlanmagan deb so‘radi. «Keyingi bosqich» nimasi yetishmasligini aytmasdi va shifokor ro‘yxati ism ustiga ochilardi. Chizilgan sahifalar chapdan kesilardi. Menyudan o‘tish bo‘sh turardi. Marketing kalitining boshi ko‘rinardi. Chiqishdan keyin ruscha onboarding qayta chiqardi.
- **Sababi:** Yopish har doim formani kirlangan deb bildi. Tugma maydonlarsiz o‘chiq edi va select `side="top"` edi. Mobil qobiqda gorizontal joy yo‘q edi va `hold` `null` qoldi. `api_key` logo matnida bo‘lib, har bir xodimga kelardi. Onboarding matni ruscha edi va belgi faqat oxirida yozilardi.
- **Qanday tuzatildi:** Saqlangan bemor tasdiqsiz yopiladi. Yetishmayotgan maydon yoziladi va unga tushiladi. Sahifalar `px-4` ichida. Menyuda skelet. Kalit to‘liq yashirin, egasi parolni qayta kiritsa ochiladi, boshqalarga yuborilmaydi. Onboarding bir marta va o‘zbekcha.
- **Qaytalamaslik choralari:** `node --test src/lib/mobileAudit.test.js` o‘tsin. `api_key` ni bemor yoki shifokor javobiga qaytarmang. `clinics.logo` ichiga yangi sir yozmang. `has_completed_onboarding` ni chiqishda o‘chirmang.



### 🦷 07.12 audit — tish, jadval, lid, ro‘yxatdan o‘tish, bo‘sh sahifa
- **Sana:** 2026-12-07
- **Tuzatilgan Fayllar:**
  - [`src/lib/dentitionGuard.js`](src/lib/dentitionGuard.js)
  - [`src/lib/bookingHours.js`](src/lib/bookingHours.js)
  - [`src/lib/leadPhone.js`](src/lib/leadPhone.js)
  - [`src/lib/leadAccess.js`](src/lib/leadAccess.js)
  - [`src/components/patients/ToothChartCard.jsx`](src/components/patients/ToothChartCard.jsx)
  - [`src/components/appointments/AppointmentModal.jsx`](src/components/appointments/AppointmentModal.jsx)
  - [`src/components/appointments/DoctorDayGrid.jsx`](src/components/appointments/DoctorDayGrid.jsx)
  - [`supabase/migrations/20261207310000_lead_phone_and_delete.sql`](supabase/migrations/20261207310000_lead_phone_and_delete.sql)
  - [`supabase/migrations/20261207320000_appointment_schedule_guard.sql`](supabase/migrations/20261207320000_appointment_schedule_guard.sql)
- **Muammo Tavsifi:** Sut tishlariga o‘tganda 16-tish paneli qolardi va brauzer confirm chiqardi. Shanba va 19:00 slotlari bo‘sh ko‘rinib saqlanardi. Lid telefoni tekshirilmasdi, shifokor lidni o‘chira olardi. Ro‘yxat 1-qadamida band login o‘tardi. Parol tugmasi javob bermasdi. Rol almashganda bemor filtri qolardi. Og‘ir sahifalar bo‘sh turardi. Sozlamalar oxirgi tabda ochilardi.
- **Sababi:** Dentition almashinuvi tanlovni tozalamasdi. `workingHours` ba’zan JSON satr, kalendar esa klinika 08:00–00:00 kataklarini ishlatardi. Lid o‘chirish RLS da ham, tugmada ham cheklanmagan edi. Sozlamalar `profile` dan boshlanardi, adminning birinchi tabi emas. Har sahifa almashinuvida klinikani kutib `null` ko‘rsatilardi.
- **Qanday tuzatildi:** Dentition almashganda mos kelmagan tish tozalanadi, ogohlantirish ilova dialogida. Jadvaldan tashqari slot kulrang, saqlash to‘siladi, admin tasdiq bilan o‘tadi, trigger ham tekshiradi. Lid telefoni +998, o‘chirish faqat owner/admin. Ro‘yxat 1-qadamida login tekshiriladi. Parol tugmasi dialog ochadi. Rol o‘zgaganda filtr tushadi. Marshrut skeleti va bo‘sh kutish ajratiladi. jsPDF alohida yuklanadi.
- **Qaytalamaslik choralari:** `node --test src/lib/auditFixes.test.js` o‘tsin. `window.confirm(PLAN_LOCKED_ADD_PROMPT)` qaytarmang. Jadvalni faqat band qabullar bo‘yicha bo‘yashni qaytarmang. Lid DELETE ni shifokorga ochmang. `20261207310000` va `20261207320000` ni prodga o‘zi qo‘llamang. Mavjud TEST qatorlarini o‘zgartirmang.

### 🧪 Texnik, eslatma, qabul 401 va implant narxi
- **Sana:** 2026-12-07
- **Tuzatilgan Fayllar:**
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/api/entityWrite.js`](src/api/entityWrite.js)
  - [`src/lib/telegramReminderService.js`](src/lib/telegramReminderService.js)
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`supabase/migrations/20261207100000_technician_notes.sql`](supabase/migrations/20261207100000_technician_notes.sql)
  - [`supabase/migrations/20261207100100_recall_fields.sql`](supabase/migrations/20261207100100_recall_fields.sql)
  - [`supabase/migrations/20261207100200_implant_and_tooth_doctor.sql`](supabase/migrations/20261207100200_implant_and_tooth_doctor.sql)
- **Muammo Tavsifi:** Texnik saqlanmaydi (`technicians.notes` yo'q), eslatma ro'yxati va saqlash ustunlar yo'qligi uchun yiqiladi, qabullar har daqiqa 401/42501 beradi, implant narxi 1 200 000 o'rniga jami (1 600 000) ko'rinadi va FORMIKLAR 0 qoladi. Xato toast chiqmasdi.
- **Sababi:** Jadvalda forma yuboradigan ustunlar yo'q edi va klient ularni olib tashlab qayta yozardi. Eslatma ishchisi qabullarni anon kalit bilan so'rardi. Ro'yxat narxi implant birligi emas, faktura jami edi. Formik qatori alohida sanalmagan.
- **Qanday tuzatildi:** Yetishmayotgan ustunlar migratsiyada qo'shildi, anon ga ruxsat berilmadi. Qabul so'rovi sessiya tokeni bilan ketadi, sessiya yo'q bo'lsa so'rov yo'q. Saqlash xatosi yutilmaydi va o'zbekcha toast chiqadi. Implant qatori yozilgan birlik narxni ko'rsatadi, formik alohida yig'iladi.
- **Qaytalamaslik choralari:** `node scripts/assert-payload-columns.mjs` va `node --test src/api/entityWrite.test.js src/lib/supabaseUserHeaders.test.js src/lib/implantListPrice.test.js` o'tsin. PGRST204 da ustunni olib tashlab qayta yozmang. `appointments` ga anon GRANT bermang. `implants.narxi` ustunini qo'shmang. Narxni faktura `grandTotal` dan yozmang. Migratsiyalarni prodga o'zi qo'llamang.

### 💳 Qarz, avans, vaqt va pul formati
- **Sana:** 2026-12-07
- **Tuzatilgan Fayllar:**
  - [`src/lib/paymentDebt.js`](src/lib/paymentDebt.js)
  - [`src/lib/clinicTime.js`](src/lib/clinicTime.js)
  - [`src/lib/clinicFinance.js`](src/lib/clinicFinance.js)
  - [`src/lib/currencyLabel.js`](src/lib/currencyLabel.js)
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
  - [`src/pages/PatientProfile.jsx`](src/pages/PatientProfile.jsx)
  - [`src/pages/Payroll.jsx`](src/pages/Payroll.jsx)
  - [`src/pages/Reports.jsx`](src/pages/Reports.jsx)
  - [`supabase/migrations/20261207200000_payment_timestamptz.sql`](supabase/migrations/20261207200000_payment_timestamptz.sql)
- **Muammo Tavsifi:** To'lovdan keyin qarz yangilanmasdi va kvitansiyada qoldiq chiqmasdi. Avans oddiy to'lovdek qarzni kamaytirardi va sekin saqlanardi. 18:13 lik vaqt 23:13 ko'rinardi. Ish haqi hisoboti va qarzlar ustuni turlicha edi. Narxlarda vergul qolgan edi.
- **Sababi:** Har sahifa qarzni o'zi yig'ardi. Avans `Income` bo'lib, saqlash 5000 qatorni kutardi. Vaqt zonasiz yozuv UTC deb o'qilardi. Shifokor ulushi `To'lash` dan oldin xarajatga qo'shilardi. `shareCol` tarjimasi ham `To'langan` edi.
- **Qanday tuzatildi:** Qarz bitta `ledgerForPatient`. Avans depozit, qarzga faqat `[ALLOCATED]` dan keyin tushadi. Saqlash lokal hisob bilan yopiladi. Vaqt `DD.MM.YYYY HH:mm`, Asia/Tashkent. Pul `1 600 000 so'm`, 1 mlrd dan katta kiritish kesiladi. Ulush faqat yozilgan maosh xarajati.
- **Qaytalamaslik choralari:** `node --test src/lib/audit0712.test.js` o'tsin. Qarzni sahifada qayta yig'mang. Avansni `Income` qilib qarzdan ayirmang. Naiv vaqtga `Z` yopishtirmang. `20261207200000` mavjud qatorlarni ±5 soatga surmaydi. `users` dan `select('*')` qilmang.

### 07.12 audit — lid chip, eslatma, kelmaganlar, sozlama, statistika, 400px
- **Sana:** 2026-12-07
- **Tuzatilgan Fayllar:**
  - [`src/lib/leadStatus.js`](src/lib/leadStatus.js)
  - [`src/lib/recallList.js`](src/lib/recallList.js)
  - [`src/lib/testRecords.js`](src/lib/testRecords.js)
  - [`src/lib/auditDec07.test.js`](src/lib/auditDec07.test.js)
  - [`src/pages/MobilePatientProfile.jsx`](src/pages/MobilePatientProfile.jsx)
  - [`src/components/patients/ToothChartCard.jsx`](src/components/patients/ToothChartCard.jsx)
  - [`supabase/migrations/20261207410000_stats_is_test.sql`](supabase/migrations/20261207410000_stats_is_test.sql)
- **Muammo Tavsifi:** Lid status chiplari yig'indisi «Barchasi» dan kam edi. Eslatma bemorlari takrorlanardi va muddati o'tganlar belgilanmasdi. Kelmaganlar sanasi va telefoni xom edi. Klinika manzili nomi bilan aralashardi. TEST yozuvlar marketing statistikasini buzardi. 400px da tishlar 20px, tablar kesilardi, sarlavha va tugmalar ustma-ust tushardi.
- **Sababi:** «Rad etildi» chipi yo'q edi. Eslatma sanasi `DD.MM` o'qilmasdi va saqlangan prioritet sanani yengardi. To'liq tish yoyi `min-width: 0` va `overflow-x: hidden` bilan siqilardi. Tablar `flex-1 truncate` va bir xil `top: 0` da yopishardi.
- **Qanday tuzatildi:** Har bir status chipi qo'shildi. Eslatma bemorlari id bo'yicha, shifokor bo'yicha. Muddati o'tganlar birinchi. Sana va telefon umumiy formatda. `is_test` ustuni (NULL, backfill yo'q) va `TEST` prefiksi faqat statistikadan chiqariladi. 400px da har jag' 44px tish bilan gorizontal suriladi, tablar to'liq yozuv bilan sariqqa chiqadi, amallar 2x2.
- **Qaytalamaslik choralari:** `node --test src/lib/auditDec07.test.js` o'tsin. TEST qatorlarni o'chirmang. To'liq tish yoyida `min-width: 0` va `overflow-x: hidden` ni qaytarmang. Tab matnini `truncate` qilmang. `20261207410000` ni prodga o'zi qo'llamang.

### 📱 Telefonda Premium klinika PRO to'sig'ini ko'rsatishi
- **Sana:** 2026-12-05
- **Tuzatilgan Fayllar:**
  - [`src/lib/planAccess.js`](src/lib/planAccess.js)
  - [`src/lib/authSession.js`](src/lib/authSession.js)
  - [`src/api/supabaseClient.js`](src/api/supabaseClient.js)
  - [`src/lib/clinicPlan.js`](src/lib/clinicPlan.js)
  - [`api/auth.js`](api/auth.js)
  - [`src/pages/MobileImplants.jsx`](src/pages/MobileImplants.jsx)
  - [`supabase/migrations/20261205150000_jwt_clinic_claim.sql`](supabase/migrations/20261205150000_jwt_clinic_claim.sql)
- **Muammo Tavsifi:** `default_clinic` tarifi premium va muddati 2030 bo'lsa ham telefonda `/implants` PRO to'sig'ini va «Implantlarni yuklashda xatolik» ni chiqardi. Kompyuterda shu klinika ochilardi.
- **Sababi:** Telefon yorlig'i yashiringanda access token eskiradi va yangilanadi. Yangi token yoki ikkinchi omborda qolgan eski token `app_metadata.clinic_id` siz bo'lsa, `jwt_clinic_id()` bo'sh qoladi va `clinics` qatori qaytmaydi. Bo'sh javob `clinic_plan=basic` qilib yozilardi.
- **Qanday tuzatildi:** Clinic id siz token qayta chiqariladi (Auth yozuvidagi claim bilan). So'rov token dagi clinic id ni ishlatadi. Bo'sh yoki xato o'qish tarifni basic ga tushirmaydi. Sessiya haqiqatan yo'q bo'lsa login ochiladi. Server qatori o'qilmasa modul ochilmaydi.
- **Qaytalamaslik choralari:** `node --test src/lib/planAccess.test.js` o'tsin. `clinic_plan` ni bo'sh `clinics` javobidan basic qilib yozmang. Gated ma'lumotni localStorage tarifiga qarab ochmang. `20261205150000` ni prodga o'zi qo'llamang; hook ni Authentication → Hooks dan yoqing.

### 🏥 Filial ma'lumoti — ro'yxat 100 tadan keyin kesilishi va bemor filiali
- **Sana:** 2026-12-05
- **Tuzatilgan Fayllar:**
  - [`src/lib/branchScope.js`](src/lib/branchScope.js)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/pages/Marketing.jsx`](src/pages/Marketing.jsx)
  - [`src/pages/MobileMarketing.jsx`](src/pages/MobileMarketing.jsx)
  - [`src/components/marketing/LeadQuickView.jsx`](src/components/marketing/LeadQuickView.jsx)
  - [`supabase/migrations/20261205180000_branch_row_ownership.sql`](supabase/migrations/20261205180000_branch_row_ownership.sql)
- **Muammo Tavsifi:** Tanlangan filial ro'yxati avval 100 ta qatorni olib, keyin brauzerda filtrlar edi. Kichik filial ko'rinmasdi. `count()` filialni hisoblamasdi. Marketing lidlari to'g'ridan-to'g'ri so'ralardi. Lid bemorga o'tganda `branch_id` yozilmasdi. Yangi to'lov bemorning filiali o'rniga hozirgi filialni olardi. Implant, ombor, eslatma va texnik jadvallarida `branch_id` yo'q edi.
- **Sababi:** Filtr `limit` dan keyin qo'llanardi. Ba'zi sahifalar `base44` klientidan tashqari so'rov yuborardi.
- **Qanday tuzatildi:** Filial tanlanganda so'rov limitdan oldin `branch_id` bo'yicha cheklanadi. `branch_id` bo'sh qatorlar faqat asosiy filialda qoladi. «Barcha filiallar» va shifokor filtrlanmaydi. To'lov, qabul va davolash rejasi bemorning filialini oladi, agar bemorda filial bo'lsa. Implant, ombor, eslatma, texnik va texnik ishlar ham filialga yoziladi. Xodimlar, rentgen va tish yozuvi klinika bo'yicha qoladi.
- **Qaytalamaslik choralari:** `BRANCH_SCOPED_ENTITIES` dagi har bir jadval migratsiyada `branch_id` ga ega bo'lsin. `users`, `xrays`, `tooth_records` ga `branch_id` qo'shmang. Shifokorga filial filtrini qo'llamang. `count()` ni filtrsiz qoldirmang. `node --test src/lib/branchScope.test.js src/lib/p2Fixes.test.js` o'tsin. `20261205180000` migratsiyasini prodga o'zi qo'llamang.

### 🏥 Filial yaratish — placeholder, ghost, telefon va administrator
- **Sana:** 2026-12-05
- **Tuzatilgan Fayllar:**
  - [`src/lib/clinicBranches.js`](src/lib/clinicBranches.js)
  - [`src/hooks/useClinicBranches.js`](src/hooks/useClinicBranches.js)
  - [`src/components/layout/BranchSwitcher.jsx`](src/components/layout/BranchSwitcher.jsx)
  - [`src/components/layout/BranchCreateDialog.jsx`](src/components/layout/BranchCreateDialog.jsx)
  - [`src/components/settings/BranchSettings.jsx`](src/components/settings/BranchSettings.jsx)
  - [`supabase/migrations/20261205170000_branch_create_rules.sql`](supabase/migrations/20261205170000_branch_create_rules.sql)
- **Muammo Tavsifi:** Sarlavhadagi filial tanlovi oddiy ro'yxat edi va yangi filial qo'shmaydi. Birinchi haqiqiy filial asosiy bo'lmaydi, chunki `primary-` kartochka hisobga olinadi. `local-` arvoh filiallar server ro'yxatiga qo'shilib qoladi. Yaratish telefonni tekshirmaydi va yangi filialga o'tmaydi. Premiumdagi har qanday shifokor bo'lmagan xodim yaratishni ko'radi, RLS esa faqat admin/owner ga ruxsat beradi.
- **Sababi:** `addBranch` bo'sh emas, placeholder borligiga qaradi. `loadBranches` local va remote ni farqlamay birlashtiradi. `branchesAllowed` shifokorni chiqarib, qolganlarini qoldiradi.
- **Qanday tuzatildi:** Menyuning pastida «+ Filial qo'shish» faqat Premium admin/owner da. Nom va manzil majburiy, telefon bo'sh yoki +998 va 9 raqam. Muvaffaqiyatda aktiv filial yangilanadi. Placeholder birinchi haqiqiy filialni asosiy qiladi. Server jadvali bor bo'lsa `local-` va `primary-` arvohlar tushadi. Trigger xuddi shu qoidalarni bazada ushlaydi va mavjud harfli telefonni o'zgartirmaydi.
- **Qaytalamaslik choralari:** `branchesAllowed` ni yana «shifokor emas» qilib qo'ymang. `primary-` qatorni haqiqiy filial deb sanamang. `local-` ni server ro'yxatiga qaytarmang. Telefonni faqat harflar bo'yicha tekshirmang. `node --test src/lib/clinicBranches.test.js` o'tsin. `20261205170000` migratsiyasini prodga o'zi qo'llamang.

### 🚨 E'lon qilinmagan identifikatorlar — ReferenceError
- **Sana:** 2026-12-05
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/PatientTreatments.jsx`](src/components/patients/PatientTreatments.jsx)
  - [`src/components/patients/PatientXrays.jsx`](src/components/patients/PatientXrays.jsx)
  - [`src/pages/MobileAppointments.jsx`](src/pages/MobileAppointments.jsx)
  - [`src/pages/MobileImplants.jsx`](src/pages/MobileImplants.jsx)
  - [`src/pages/PatientProfile.jsx`](src/pages/PatientProfile.jsx)
  - [`src/pages/Patients.jsx`](src/pages/Patients.jsx)
  - [`src/pages/Payroll.jsx`](src/pages/Payroll.jsx)
  - [`src/pages/Services.jsx`](src/pages/Services.jsx)
  - [`scripts/assert-no-undef.mjs`](scripts/assert-no-undef.mjs)
- **Muammo Tavsifi:** Bir nechta sahifa `Dialog is not defined` bilan bir xil sinfda yiqilardi: `base44`, `toast`, `t`, `loadAppointments`, `formatCurrency`, `jsPDF`, `setIsNewPatientModalOpen`, `setSelectedDoctorForPayment`, `setPayModalOpen` e'lon qilinmagan.
- **Sababi:** Chaqiruv qolgan, import yoki mavjud holat o'zgaruvchisi olib tashlangan. Yangi nomdagi bo'sh funksiya qo'yilmagan.
- **Qanday tuzatildi:** `base44` loyihaning `@/api/base44Client` mijozidan import qilindi. `toast` `sonner` dan, `t` `useTranslation` dan, `jsPDF` `jspdf` dan, `formatCurrency` `@/lib/utils` dan. Navbat yangilanishi mavjud `loadData`. Yangi bemor mavjud `setFlowOpen(true)`. Ish haqi oynasi mavjud `setPayModalDoctor(doc)`.
- **Qaytalamaslik choralari:** `npm run assert:undef` (`node scripts/assert-no-undef.mjs`) pull request va `main` da o'tsin. Yo'qolgan nom o'rniga stub qo'ymang. `users` dan `select('*')` qilmang, `password` ni yozmang.

### 🚨 Jonli qayta test — Dialog, tarif, sessiya, qarz, vaqt, filial
- **Sana:** 2026-12-05
- **Tuzatilgan Fayllar:**
  - [`src/components/treatments/TreatmentPlanModal.jsx`](src/components/treatments/TreatmentPlanModal.jsx)
  - [`scripts/assert-jsx-defined.mjs`](scripts/assert-jsx-defined.mjs)
  - [`src/lib/implantRecord.js`](src/lib/implantRecord.js)
  - [`src/lib/paymentDebt.js`](src/lib/paymentDebt.js)
  - [`src/lib/clinicTime.js`](src/lib/clinicTime.js)
  - [`src/lib/bookingHours.js`](src/lib/bookingHours.js)
  - [`supabase/migrations/20261205130000_clinic_and_appointment_grants.sql`](supabase/migrations/20261205130000_clinic_and_appointment_grants.sql)
- **Muammo Tavsifi:** Bemor kartasi va davolash rejalari `Dialog is not defined` bilan yiqilardi. Implant yozuvi bazada yo'q ustunlarni yuborardi. Shifokor sozlamasida tarif kartasi chiqardi. Hisobot login formasini bir zum ko'rsatardi. Har yuklanishda klinika 401 va qabullar 42501 berardi. To'lov oynasi va bemorlar ro'yxati turli qarz ko'rsatardi. 17:15 lik to'lov 05:00 ko'rinardi. Filial manzili qayta yuklanganda yo'qolardi.
- **Sababi:** `TreatmentPlanModal` Dialog ni import qilmagan. `factura`, `extra_service_prices`, `hizmat_turi` va `tooth_records.doctor` jadvallarda yo'q. Tarif kartasi rol tekshirmasdan chizilgan. Sessiya tiklanishidan oldin `clinics` va `appointments` so'ralgan, anon da SELECT yo'q. To'lov oynasi reja summasini o'zi qayta hisoblagan. Sana ustuniga faqat kun yozilgan, yarim tun UTC Toshkentda 05:00. Filial ro'yxatida lokal kesh serverni yenggan.
- **Qanday tuzatildi:** Dialog import qilindi va butun `src` uchun JSX tekshiruvi qo'shildi. Yo'q ustunlar notes ichida qoladi. Tarif kartasi faqat admin. Klinika va ro'yxat so'rovlari sessiyani kutadi. Qarz bitta `debtForPatient`. To'lov vaqti to'liq saqlanadi, yarim tun esa soatsiz. Filialda server qatori yutadi va yangi filial darhol sarlavhaga tushadi.
- **Qaytalamaslik choralari:** `node scripts/assert-jsx-defined.mjs` va `node --test src/lib/liveRetest.test.js` o'tsin. `users` dan `select('*')` qilmang, `password` ni yozmang. Sessiyasiz `clinics` yoki `appointments` so'ramang. Qarzni sahifada qayta yig'mang. To'lov kunini `created_at` dan boshlamang.

### 🏥 P2 — filial, lavozim, rozilik matni, pul formati, tashxis, sahifa tezligi
- **Sana:** 2026-12-05
- **Tuzatilgan Fayllar:**
  - [`src/lib/branchScope.js`](src/lib/branchScope.js)
  - [`src/lib/listOrder.js`](src/lib/listOrder.js)
  - [`src/components/settings/BranchSettings.jsx`](src/components/settings/BranchSettings.jsx)
  - [`src/components/settings/StaffRolesPanel.jsx`](src/components/settings/StaffRolesPanel.jsx)
  - [`src/components/patients/ClinicalChartSection.jsx`](src/components/patients/ClinicalChartSection.jsx)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`supabase/migrations/20261205120000_branch_scope_and_list_indexes.sql`](supabase/migrations/20261205120000_branch_scope_and_list_indexes.sql)
- **Muammo Tavsifi:** Filialni tahrirlab bo'lmasdi va tanlangan filial boshqa sahifalardagi ro'yxatlarni filtrlamasdi. Sozlamalarda lavozim va sahifa huquqini tahrirlash yo'q edi. Rozilik va boshqa ekranlarda tarjima kaliti matn o'rnida chiqardi. Summalar turli ajratgich va «so'm» bilan yozilardi. Bemor kartasidagi tashxis varag'i bo'sh edi. Sahifalar bir nechta 5000 qatorlik ro'yxatni ketma-ket so'rar, to'lovlar esa indeksdagi `date` o'rniga `created_date` bo'yicha tartiblanardi.
- **Sababi:** Filial faqat localStorage da turardi, so'rovlar `branch_id` siz edi. Huquqlar xodimlar sahifasida qisman edi, sozlamada emas. `t()` massivni kalit sifatida qaytarardi va bir qancha kalitlar uch tilda ham yo'q edi. Ekranlar `toLocaleString` ni alohida chaqirardi. Tashxis varag'i `hideTabBar` da yashirin bo'sh blok edi. `date` texnik maydon deb hisoblanib, SQL tartibi import vaqtiga tushardi.
- **Qanday tuzatildi:** Administrator filialni tahrirlaydi. «Barcha filiallar» hammasi, tanlangan filial faqat o'z qatorlari va asosiy filialda branch_id si yo'q eski qatorlar. Shifokor filial almashmaydi. Sozlamada lavozim va sahifa huquqi saqlanadi, parol yozilmaydi, shifokor to'lov/qarz cheklovi o'zgarishsiz. Yetishmayotgan kalitlar uz/ru/en da qo'shildi, massiv kalitlar qaytadi. Summalar `formatCurrency` orqali «1 234 567 so'm». Tashxis va retsept bemor yozuvida saqlanadi. Ro'yxatlar 2000 chegarasida bir xil keshni ulashadi, to'lov/qabul/xarajat `date` bo'yicha indeksdan o'qiladi. Klinika va profil sessiyasi parallel yuklanadi.
- **Qaytalamaslik choralari:** `users` dan `select('*')` qilmang va `password` ni yozmang. Shifokorga filial filtrini qo'llamang. To'lov tartibini yana `created_date` ga qaytarmang. Pulni `toLocaleString(...) + so'm` qilib yozmang. `node --test src/lib/p2Fixes.test.js` o'tsin. `20261205120000` migratsiyasini prodga o'zi qo'llamang.

### 📊 P1 — sana, xarajat, ish haqi, kvitansiya, bemor, xodim, tish, avans, formalar
- **Sana:** 2026-12-05
- **Tuzatilgan Fayllar:**
  - [`src/lib/clinicTime.js`](src/lib/clinicTime.js)
  - [`src/lib/clinicFinance.js`](src/lib/clinicFinance.js)
  - [`src/lib/paymentDebt.js`](src/lib/paymentDebt.js)
  - [`src/lib/phoneNumber.js`](src/lib/phoneNumber.js)
  - [`src/lib/staffValidation.js`](src/lib/staffValidation.js)
  - [`src/lib/toothServiceMatch.js`](src/lib/toothServiceMatch.js)
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
  - [`src/pages/Expenses.jsx`](src/pages/Expenses.jsx)
  - [`src/pages/Reports.jsx`](src/pages/Reports.jsx)
  - [`src/pages/Payroll.jsx`](src/pages/Payroll.jsx)
  - [`src/pages/Staff.jsx`](src/pages/Staff.jsx)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/components/patients/QuickPatientModal.jsx`](src/components/patients/QuickPatientModal.jsx)
  - [`src/components/treatments/TreatmentPlanModal.jsx`](src/components/treatments/TreatmentPlanModal.jsx)
  - [`supabase/migrations/20261205110000_staff_field_checks.sql`](supabase/migrations/20261205110000_staff_field_checks.sql)
- **Muammo Tavsifi:** Dashboard va «Shu oy» 0, to'lovlar esa 02.12.2026 23:54 ko'rinardi. Hisobot va xarajat farqi sanasiz reklama qatori edi. Ish haqi klinikadan kam. Qisman to'lovdan keyin kvitansiya eski qarzni ko'rsatardi. Telefonlar turli formatda, dublikat ogohlantirilmasdi. Xodim saqlanmasa ham qator qolardi. Sut tishi xizmati doimiy tishga jim yozilardi. Qarzi yo'q bemorga oldindan to'lov bloklanardi. Forma tashqarisiga bosilsa ma'lumot yo'qolardi.
- **Sababi:** Ekran `created_at` (import vaqti) ni, hisob esa `payments.date` ni o'qigan. Hisobot sanasiz xarajatni va reklama taxminini tashlab yuborgan. Ish haqi faqat ro'yxatdagi shifokorlar tushumini qo'shgan. Kvitansiya yangi to'lovni ro'yxatga kiritmasdan qarzni hisoblagan. `addUser` serverdan oldin localStorage ga yozgan. Qarz 0 bo'lsa Income rad etilgan.
- **Qanday tuzatildi:** Barcha oynalar `date` ni asosiy kun deb oladi. Qidiruv klientda ham filtrlanadi, sana bo'yicha tartib shu kunga qarab. Hisobot va xarajat bir xil reklama qoidasini ishlatadi, sanasiz qator tahrirlanadi. Ish haqi biriktirilmagan va ro'yxatdan tashqari summani ko'rsatadi. Kvitansiya shu to'lovni qo'shib qolgan qarzni hisoblaydi. Telefon `+998 XX XXX XX XX`, dublikatda tasdiq, avtomatik birlashtirish yo'q. Xodim tekshiruvdan o'tmasa yozilmaydi. Sut/doimiy tish mos kelmasa ogohlantirish. Qarz 0 bo'lsa to'lov kredit bo'ladi. Yopish tasdiq so'raydi.
- **Qaytalamaslik choralari:** To'lov kunini `created_at` dan boshlamang. Hisobot va xarajat xarajat yig'indisini alohida yozmang. `node --test src/lib/p1Fixes.test.js src/lib/clinicFinance.test.js` o'tsin. Bemorlarni avtomatik birlashtirmang. `users.password` ni klientga qaytarmang.

### 🐞 Xizmatlar — `X is not defined` va xato keyingi sahifada qolishi
- **Sana:** 2026-12-05
- **Tuzatilgan Fayllar:**
  - [`src/pages/Services.jsx`](src/pages/Services.jsx)
  - [`src/components/layout/ErrorBoundary.jsx`](src/components/layout/ErrorBoundary.jsx)
- **Muammo Tavsifi:** `/services` «SAHIFA XATOSI – X is not defined» chiqardi. «Qayta urinish» sahifani qayta chizmasdi. Xato `/staff`, `/inventory`, `/expenses` ga o'tganda ham qolardi, to hard reload qilinmaguncha.
- **Sababi:** Qidiruvni tozalash tugmasi `lucide-react` dagi `X` ni chaqiradi, import yo'q edi. ErrorBoundary holati marshrut almashganda tozalanmasdi, shu sababli keyingi sahifa ham shu xato ekranida qolardi.
- **Qanday tuzatildi:** `X` import qilindi. Chegara `pathname` o'zgaganda xatoni yopadi va bolalarni yangi kalit bilan qayta chizadi. «Qayta urinish» ham shu qayta chizishni chaqiradi.
- **Qaytalamaslik choralari:** JSX da ishlatilgan har bir ikonka fayl boshida import qilingan bo'lsin. ErrorBoundary ni yo'l kalitisiz qoldirmang. `no-undef` ni yangi sahifada o'tkazing. `Payments.jsx` dagi `TreatmentPlanInvoice`, `InventoryEnhanced.jsx` dagi `Save` va `TelegramBot.jsx` dagi `Zap` ham import qilingan bo'lsin.

### 🔐 Shifokor — klinika moliyasi, filial va ruxsat sahifasi
- **Sana:** 2026-12-05
- **Tuzatilgan Fayllar:**
  - [`src/lib/roleNav.js`](src/lib/roleNav.js)
  - [`src/App.jsx`](src/App.jsx)
  - [`src/components/layout/Sidebar.jsx`](src/components/layout/Sidebar.jsx)
  - [`src/components/layout/NativeMobileLayout.jsx`](src/components/layout/NativeMobileLayout.jsx)
  - [`src/components/layout/NoAccess.jsx`](src/components/layout/NoAccess.jsx)
  - [`src/lib/clinicBranches.js`](src/lib/clinicBranches.js)
  - [`src/hooks/useClinicBranches.js`](src/hooks/useClinicBranches.js)
  - [`src/api/supabaseClient.js`](src/api/supabaseClient.js)
  - [`src/utils/clinicMetrics.js`](src/utils/clinicMetrics.js)
  - [`supabase/migrations/20261205100100_doctor_own_rows_and_clinic_select.sql`](supabase/migrations/20261205100100_doctor_own_rows_and_clinic_select.sql)
- **Muammo Tavsifi:** Shifokor To'lovlar, Qarzlar va filial almashtirgichni ochardi. `/payments` butun klinika ko'rinishida edi. `/expenses`, `/reports`, `/staff` shifokorni login sahifasiga qaytarardi. `/settings` `401 permission denied for table clinics` berardi.
- **Sababi:** Menyu shifokorga moliyani ochiq qilgan. To'lov RLS siyosatlari PERMISSIVE bo'lib, bir-biriga QO'SHILARDI, shuning uchun `qa_debts_no_doctor` hech narsani yopmagan. AdminRoute ruxsatsiz foydalanuvchini login ga yuborgan. `clinics` da `authenticated` jadval SELECT orqali `password` ni ham o'qiy olardi, shifokor so'rovi esa o'z klinikasi qatori bilan cheklanmagan holda rad etilishi mumkin edi.
- **Qanday tuzatildi:** Shifokor menyusida To'lovlar, Qarzlar va filial almashtirgich yo'q. Bu URL lar «Ruxsat yo'q» sahifasini ko'rsatadi, login ga emas. Administrator sahifani ochib qo'ysa, `crm_doctor_own_payments` RESTRICTIVE siyosati faqat shu shifokorning `doctor_id` yoki `doctor_name` qatorlarini qoldiradi. Klinika SELECT i `password` siz, faqat `crm_private.jwt_clinic_id()` qatori. Sessiyasiz keep-alive `clinics` ni so'ramaydi.
- **Qaytalamaslik choralari:** Shifokorni faqat menyudan yashirmang — `payments` va `debts` da RESTRICTIVE siyosat tursin. `crm_clinics_select` ni `jwt_clinic_id` siz qayta yozmang. `clinics.password` ga `authenticated` SELECT bermang. Ruxsatsiz sahifani `/login` ga yubormang.

### 📦 Ombor — `price_per_unit` ustuni yo'q, narx 0
- **Sana:** 2026-12-05
- **Tuzatilgan Fayllar:**
  - [`src/lib/inventoryPrice.js`](src/lib/inventoryPrice.js)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/api/missingColumn.js`](src/api/missingColumn.js)
- **Muammo Tavsifi:** Ombor `400 PGRST204 Could not find the 'price_per_unit' column of 'inventory'` qaytarardi. Material narxi va ombor qiymati 0 chiqardi.
- **Sababi:** Jadvalda narx `price` ustunida. Ekran `price_per_unit` yuboradi va o'qiydi. Ustun topilmasa klient uni olib tashlab qayta yozardi, shuning uchun narx saqlanmasdi.
- **Qanday tuzatildi:** Yozishda `price_per_unit` `price` ga ko'chiriladi va ustun nomi yuborilmaydi. O'qishda ikkala nom ham shu `price` ni ko'rsatadi. `price` yoki `price_per_unit` tushib qolsa, qator jim yozilmaydi — xato chiqadi.
- **Qaytalamaslik choralari:** `inventory` ga `price_per_unit` degan ikkinchi narx ustunini qo'shmang. Ekran narxini to'g'ridan-to'g'ri PostgREST ga shu nom bilan yubormang.

### 🦷 Implant pasporti — narx va xizmat ustunlari tushib ketishi
- **Sana:** 2026-12-05
- **Tuzatilgan Fayllar:**
  - [`src/lib/implantRecord.js`](src/lib/implantRecord.js)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/api/missingColumn.js`](src/api/missingColumn.js)
  - [`src/components/implants/implantFactura.js`](src/components/implants/implantFactura.js)
  - [`src/components/implants/linkedImplantServices.js`](src/components/implants/linkedImplantServices.js)
  - [`supabase/migrations/20261205100000_implant_passport_columns.sql`](supabase/migrations/20261205100000_implant_passport_columns.sql)
- **Muammo Tavsifi:** Implantni saqlash `400 PGRST204` bilan yiqilardi: `incomplete_data`, `narxi`, `needs_fill`, `price`, `service_custom`, `service_name`, `services_list`, `tooth_data_map` yo'q edi. Klient ularni olib tashlab qayta urinar, narx va xizmat yo'qolardi. Oynalar turli narx ko'rsatardi.
- **Sababi:** Jadvalda bu ustunlar yo'q edi. `narxi` va `price` bitta ma'no. `cost` da eski narx qolgan. Qayta urinish biznes maydonini jim tashlab yuborardi.
- **Qanday tuzatildi:** Kanonic ustun `price`. `narxi` alohida ustun emas, yozishda `price` ga tushadi. Qolgan maydonlar qo'shildi, bo'sh bo'lsa eslatma va `cost` dan ko'chiriladi, qatorlar o'chirilmaydi. Ro'yxat va faktura bitta `canonicalImplantPrice` ni o'qiydi. Shu maydonlar yo'q bo'lsa, saqlash xato qaytaradi.
- **Qaytalamaslik choralari:** `implants.narxi` ustunini qo'shmang. Implant yozuvini PGRST204 da `price`, `service_name`, `services_list`, `tooth_data_map` ni olib tashlamang. Narxni oynalar bo'yicha qayta hisoblamang — `canonicalImplantPrice`.

### Kelmaganlar — `so'muzs` va tarjima kaliti
- **Sana:** 2026-12-03
- **Tuzatilgan Fayllar:**
  - [`src/pages/NoShow.jsx`](src/pages/NoShow.jsx)
  - [`src/lib/currencyLabel.js`](src/lib/currencyLabel.js)
  - [`src/lib/utils.js`](src/lib/utils.js)
- **Muammo Tavsifi:** `/no-show` da `recall.makeCall` va `recall.sendSms` kalitlari chiqardi. Summa `so'm` dan keyin yana `uzs` qo'shilib `so'muzs` bo'lib ko'rindi.
- **Sababi:** Kalit lug'atda yo'q edi, `t()` esa kalit matnini qaytargani uchun `||` zaxirasi ishlamadi. Jadval katagida `formatCurrency` allaqachon `so'm` yozardi va yonida alohida `uzs` turardi.
- **Qanday tuzatildi:** Kalitlar qo'shildi va zaxira ikkinchi argumentga o'tkazildi. Valyuta yordamchisi takroriy qo'shimchani yig'adi. `uzs` yorlig'i olib tashlandi.
- **Qaytalamaslik choralari:** `formatCurrency` natijasiga `uzs` yoki `so'm` ni yana yopishtirmang. `t('kalit') || matn` o'rniga `t('kalit', matn)` yozing. `node --test src/lib/currencyLabel.test.js` o'tsin.

### Sozlamalar — bo'sh tab va til ro'yxati
- **Sana:** 2026-12-03
- **Tuzatilgan Fayllar:**
  - [`src/pages/Settings.jsx`](src/pages/Settings.jsx)
  - [`src/components/settings/PublicPageSettings.jsx`](src/components/settings/PublicPageSettings.jsx)
  - [`src/components/settings/WebsiteIntegrationSettings.jsx`](src/components/settings/WebsiteIntegrationSettings.jsx)
- **Muammo Tavsifi:** `Klinika sahifasi` va `Sayt bilan bog'lash` tablari bo'sh ko'rindi. Til sozlamasi faqat joriy o'zbekcha nomini ko'rsatardi.
- **Sababi:** Radix `TabsContent` bolalarni faqat Presence `present` bo'lganda chizadi va bu ikki panel butun tanasini yuklash aylanasiga almashtirardi. Til tanlovi yopiq menyuda edi.
- **Qanday tuzatildi:** Faol panel oddiy shart bilan chiziladi. Forma ma'lumot kelishini kutmasdan ochiladi. Til kartalari o'zbek, rus va ingliz tillarini ochiq ro'yxatda ko'rsatadi.
- **Qaytalamaslik choralari:** Bu ikki panelni yana `TabsContent` ichiga qaytarmang va butun panelni spinner bilan almashtirmang.

### Premium filial va bemor roziligi
- **Sana:** 2026-12-03
- **Tuzatilgan Fayllar:**
  - [`src/lib/clinicPlan.js`](src/lib/clinicPlan.js)
  - [`src/components/patients/PatientConsentPanel.jsx`](src/components/patients/PatientConsentPanel.jsx)
  - [`supabase/migrations/20261203190200_patient_consents_and_branches.sql`](supabase/migrations/20261203190200_patient_consents_and_branches.sql)
- **Muammo Tavsifi:** Bemor kartasida elektron rozilik tabi yo'q edi. Premium PRO bilan bir xil ko'rinardi, filial boshqaruvi yo'q edi.
- **Sababi:** Rozilik faqat chairside asbobida, bitta yozuv sifatida, notes ichida edi. `PLAN_FEATURES.premium` `PRO_FEATURES` ning o'zi edi.
- **Qanday tuzatildi:** Bemor kartasiga rozilik tabi, imzo maydoni va tarix qo'shildi. Premiumga `branches` qo'shildi. Jadval yo'q bo'lsa notes yoki shu qurilma saqlaydi.
- **Qaytalamaslik choralari:** `branches` ni PRO yoki BASIC ro'yxatiga qo'shmang. Rozilikni tish kartasidagi tezkor tugma orqali qarzga aylantirmang. Production bazasiga shu migratsiyani qo'lda yozmang. `patient-y2ii8ynf2` ga yozmang.

### 📊 P1 — sahifalar orasidagi raqamlar va yuklanish
- **Sana:** 2026-12-03
- **Tuzatilgan Fayllar:**
  - [`src/lib/clinicFinance.js`](src/lib/clinicFinance.js)
  - [`src/lib/clinicFinance.test.js`](src/lib/clinicFinance.test.js)
  - [`src/lib/paymentDebt.js`](src/lib/paymentDebt.js)
  - [`src/pages/Patients.jsx`](src/pages/Patients.jsx)
  - [`src/pages/Debts.jsx`](src/pages/Debts.jsx)
  - [`src/pages/Staff.jsx`](src/pages/Staff.jsx)
  - [`src/pages/Payroll.jsx`](src/pages/Payroll.jsx)
  - [`src/pages/Expenses.jsx`](src/pages/Expenses.jsx)
  - [`src/pages/Dashboard.jsx`](src/pages/Dashboard.jsx)
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
  - [`src/pages/Marketing.jsx`](src/pages/Marketing.jsx)
  - [`src/pages/Services.jsx`](src/pages/Services.jsx)
  - [`src/components/settings/TariffCard.jsx`](src/components/settings/TariffCard.jsx)
- **Muammo Tavsifi:** Bir xil klinika raqami turli sahifalarda turlicha chiqardi (qarz, ish haqi, qabullar, joriy oy, reklama, bo'limlar, obuna kunlari). Ma'lumot kelguncha KPI `0` yoki bo'sh holat ko'rsatardi.
- **Sababi:** Har sahifa o'z limitida, o'z sana maydonida va o'z status filtrida yig'ardi. Manfiy `total_debt`, admin komissiyasini tashlab yuborish, `p.date` ni `YYYY-MM` deb kesish, va `monotone` grafik shu nomuvofiqlikni berardi.
- **Qanday tuzatildi:** `clinicFinance.js` bitta hisob. Sahifalar shu funksiyani chaqiradi. Yuklanishda skeleton, nol tushum tekis chiziq, o'q `mln`.
- **Qaytalamaslik choralari:** Qarz, komissiya, oy kesimi, reklama va obuna kunini sahifa ichida qayta yig'mang. `node --test src/lib/clinicFinance.test.js` o'tsin. `patient-y2ii8ynf2` ga yozmang.

### 🔐 P0 — xodim paroli, webhook, appointments 401, login sessiyasi
- **Sana:** 2026-12-03
- **Tuzatilgan Fayllar:**
  - [`src/utils/password.js`](src/utils/password.js)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/api/supabaseClient.js`](src/api/supabaseClient.js)
  - [`src/lib/AuthContext.jsx`](src/lib/AuthContext.jsx)
  - [`src/pages/Login.jsx`](src/pages/Login.jsx)
  - [`src/pages/Marketing.jsx`](src/pages/Marketing.jsx)
  - [`src/pages/MobileMarketing.jsx`](src/pages/MobileMarketing.jsx)
  - [`api/auth.js`](api/auth.js)
  - [`api/webhooks/leads.js`](api/webhooks/leads.js)
  - [`supabase/migrations/20261203190000_staff_password_lock.sql`](supabase/migrations/20261203190000_staff_password_lock.sql)
  - [`supabase/migrations/20261203190100_appointments_authenticated_grant.sql`](supabase/migrations/20261203190100_appointments_authenticated_grant.sql)
- **Muammo Tavsifi:** Settings xodimlar jadvali parolni ochiq qaytaradigan so'rovga tayanardi (`users.notes` ichidagi parol va `users.password`). Marketing avtomatlashtirish Supabase REST manzili va anon kalitni ko'rsatardi. Dashboard, xodimlar va davolash kuzatuvi `appointments` ni 401 bilan o'qiy olmardi. Login 200 dan keyin tugma aylanib qolardi, to'g'ridan-to'g'ri sahifa esa `/login` ga qaytardi.
- **Sababi:** Parol yozuvlari ochiq jadvalda va eslatma blokida qolgan. Webhook to'g'ridan-to'g'ri PostgREST ga ulangan. `appointments` da `authenticated` uchun GRANT yo'q (anon olib tashlangan). Sessiya bitta omborda yozilib, ikkinchisidan o'qilardi; `navigator.locks` `setSession` ni ushlab turardi; `getUser()` tarmoq xatosi kirishni bekor qilardi.
- **Qanday tuzatildi:** Parol hash `crm_private` da, ochiq ustun yopiq, eslatmadan parol olib tashlanadi. Lid webhook `/api/webhooks/leads` orqali klinika kaliti bilan tekshiriladi. `appointments` uchun `authenticated` GRANT va RLS saqlanadi. Sessiya ikkala ombordan o'qiladi, qulf aylanmaydi, sahifa `getSession` bilan ochiladi.
- **Qaytalamaslik choralari:** `users.password` ni klientga qaytarmang va `select` ga qo'shmang. `notes` dagi `password` kalitini qayta yozmang. Marketingda `supabase.co/rest` yoki anon kalitni ko'rsatmang. `appointments` da RLS ni o'chirmang va anon ga GRANT bermang. `navigator.locks` ni qayta yoqmang. `getUser()` muvaffaqiyatsiz bo'lsa, mavjud sessiyani yo'qotmang. `/api/auth` javob shaklini (user, clinic, session) o'zgartirmang.

### 🔐 Phase 1 — parol va demo ma'lumot serverda
- **Sana:** 2026-11-18
- **Tuzatilgan Fayllar:**
  - [`supabase/ROLLOUT.md`](supabase/ROLLOUT.md)
  - [`supabase/migrations/20261118120000_p0_1_drop_execute_sql.sql`](supabase/migrations/20261118120000_p0_1_drop_execute_sql.sql)
  - [`supabase/migrations/20261118120100_p0_2_drop_crm_backup_passwords.sql`](supabase/migrations/20261118120100_p0_2_drop_crm_backup_passwords.sql)
  - [`supabase/migrations/20261118120200_p0_3_demo_lock_and_anonymize.sql`](supabase/migrations/20261118120200_p0_3_demo_lock_and_anonymize.sql)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/lib/AuthContext.jsx`](src/lib/AuthContext.jsx)
- **Muammo Tavsifi:** Brauzer parolni o'zi tekshirardi va imzosiz Base64 sessiya yozardi. `execute_query` / `execute_ddl` ochiq edi. Demo `default_clinic` kartalari haqiqiy odamga o'xshardi.
- **Sababi:** Login zaxira yo'li `users` ni brauzerga berardi. Tarif `localStorage` va klinika id dan olinardi.
- **Qanday tuzatildi:** Kirish faqat `/api/auth` va Supabase sessiyasi. Qaytarib bo'lmaydigan SQL alohida fayllarda, productionga yozilmagan.
- **Qaytalamaslik choralari:** `btoa` sessiya qaytarmang. `execute_query` ni qayta yaratmang. `clinics` qatorini parolsiz upsert qilmang. `default_clinic` ni ommaviy demo deb ko'rsatmang va bemor qatorlarini klinikani yoppasiga yozmang. `patient-y2ii8ynf2` ga yozmang.

### 💰 Implant narxi — katalogdagi tojlar yig'ilmasin
- **Sana:** 2026-10-05
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/implantFactura.js`](src/components/implants/implantFactura.js)
  - [`src/components/implants/linkedImplantServices.js`](src/components/implants/linkedImplantServices.js)
  - [`src/pages/Implants.jsx`](src/pages/Implants.jsx)
  - [`src/pages/ImplantDetail.jsx`](src/pages/ImplantDetail.jsx)
  - [`src/components/implants/ClinicalPassportCards.jsx`](src/components/implants/ClinicalPassportCards.jsx)
  - [`scripts/assert-implant-factura.mjs`](scripts/assert-implant-factura.mjs)
- **Muammo Tavsifi:** Implant tafsilotida bir tishga Metallokeramika, Zirkon va E-Max bir vaqtda yozilardi. Shu tish 6 350 000, Jami 13 200 000 chiqardi. Ro'yxatdagi Narxi esa faqat implant narxi (3 000 000) edi. #43 bosqichlari #26 tarixida ko'rinardi.
- **Sababi:** Uchala toj katalog narxida (800 000 / 1 500 000 / 1 800 000) tanlangandek saqlangan va hammasi qarzga qo'shilgan. Ro'yxat narxi bog'langan xizmatlarni hisoblamagan. Tishda o'z tarixi bo'lmasa, boshqa tishning bosqichlari tushardi.
- **Qanday tuzatildi:** Metallokeramika + Zirkon + E-Max uchalasi ham katalog narxida bo'lsa, ular tanlanmagan qator. Bitta yoki ikkita toj, yoki o'zgartirilgan narx, hisobda qoladi. Ro'yxat Narxi shu Jami bilan bir xil. Bosqich faqat o'z tishida.
- **Qaytalamaslik choralari:** Katalogdagi uchala tojni yana yig'mang. Bo'sh qatorni qty 0 qoldiring. `node scripts/assert-implant-factura.mjs` o'tsin. `patient-y2ii8ynf2` ga yozmang.

### 🧾 Implant hisob-fakturasi — qog'oz blanka va Chop etish
- **Sana:** 2026-10-05
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ImplantWizardFactura.jsx`](src/components/implants/ImplantWizardFactura.jsx)
  - [`src/components/implants/implantFactura.js`](src/components/implants/implantFactura.js)
  - [`src/components/implants/implantWizard.css`](src/components/implants/implantWizard.css)
  - [`src/pages/ImplantDetail.jsx`](src/pages/ImplantDetail.jsx)
  - [`src/components/implants/ClinicalPassportCards.jsx`](src/components/implants/ClinicalPassportCards.jsx)
  - [`scripts/assert-implant-factura.mjs`](scripts/assert-implant-factura.mjs)
- **Muammo Tavsifi:** Implant pasporti matnli PDF edi. Hisob-faktura faqat yangi implant ustasida ochilardi va qog'oz blankaga o'xshamasdi. Titan karkas va sirkoniy qatorlariga katalogda yo'q narx yozilardi.
- **Sababi:** Chop etish `jsPDF` matn kartasini chaqirardi. Faktura varaqasi ikki alohida yoy edi. `titan_frame` 250000 va sirkoniy darajalari 1.2/1.5/2.2 mln so'mga tushardi.
- **Qanday tuzatildi:** A4 portret, jigarrang «1. Bosqich» / «2. Bosqich», jag' silueti, klinika brendlari. Chop etish saqlangan faktura yoki yozuvdagi narxni ochadi. Narx yo'q bo'lsa qator bo'sh qoladi.
- **Qaytalamaslik choralari:** Titan va sirkoniy darajalariga qattiq narx qaytarmang. `data-factura-layout="implant-center-paper"` va print overlay qoidalarini buzmang. `node scripts/assert-implant-factura.mjs` o'tsin.

### 🔐 Tarif sotib olish — klinika paroli yo'qolmasin
- **Sana:** 2026-09-30
- **Tuzatilgan Fayllar:**
  - [`landing/lib/tenants.ts`](landing/lib/tenants.ts)
- **Muammo Tavsifi:** «Tarif sotib olish» 500 qaytarardi. Kutilayotgan buyurtma CRM ga yozilmasdi.
- **Sababi:** `writeClinicAccess` parolsiz upsert qilardi. `clinics.password` NOT NULL, Postgres esa ON CONFLICT dan oldin yangi qatorni tekshiradi.
- **Qanday tuzatildi:** Yangilash mavjud parolni o'qib, shu qiymat bilan yozadi. Parol o'zgarmaydi.
- **Qaytalamaslik choralari:** Klinika qatorini parolsiz upsert qilmang. Parolni logga yozmang. `pending_order` ni tashlab yubormang.

### 🔐 Landing kirish va ro'yxat — CRM ga bog'lanish
- **Sana:** 2026-09-30
- **Tuzatilgan Fayllar:**
  - [`landing/components/header.tsx`](landing/components/header.tsx)
  - [`landing/lib/accounts.ts`](landing/lib/accounts.ts)
  - [`landing/components/auth-forms.tsx`](landing/components/auth-forms.tsx)
  - [`src/pages/SuperAdmin.jsx`](src/pages/SuperAdmin.jsx)
- **Muammo Tavsifi:** Landingdagi Kirish CRM loginiga ochilmasdi. Ro'yxat darhol sinov ochardi, to'lov qadami va kutilayotgan buyurtma super-admindа ko'rinmasdi.
- **Sababi:** Kirish landing dialogini ochardi. `registerAccount` klinikani darhol `trialing` qilardi. Payme/Click kalitlari yo'q.
- **Qanday tuzatildi:** Kirish CRM `/login` ga boradi. Ro'yxat klinikani tanlangan tarifda yaratadi, so'ng 14 kunlik sinov yoki kutilayotgan buyurtma. Kalit yo'q bo'lsa Telegram `t.me/dentist_shaxin` va super-admin «Faollashtirish». Sinov yoki faollashtirishdan keyin qo'l silkitish bilan CRM ga kiriladi.
- **Qaytalamaslik choralari:** Kirishni yana landing dialogiga qaytarmang. Ro'yxatdan o'tishni to'lovsiz `Active` qilmang. `pending_order` ni klinikadan tashlab yubormang. `default_clinic` va `ava-dent` ni shu tugma bilan o'zgartirmang. `patient-y2ii8ynf2` ga yozmang.

### 💳 Tariflar — BASIC da PRO modullar ochiq qolmasin
- **Sana:** 2026-09-30
- **Tuzatilgan Fayllar:**
  - [`src/lib/clinicPlan.js`](src/lib/clinicPlan.js)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/App.jsx`](src/App.jsx)
  - [`landing/config/shifo-tariffs.json`](landing/config/shifo-tariffs.json)
- **Muammo Tavsifi:** Basic tarifda lid, xarajat, ish haqi, ombor, hisobot va shifokor hisobi ochiq edi. Narxlar Start/Pro/Klinika (990 000 / 1 990 000 / 3 490 000) edi. Premium yo'q edi.
- **Sababi:** `PLAN_FEATURES.basic` PRO modullarni o'z ichiga olardi. `enforceFeature` faqat `pro` ni tanirdi, `premium` ni basic deb olardi.
- **Qanday tuzatildi:** Basic faqat navbat, bemor, uchrashuv, reja, to'lov, qarz, xizmat, eslatma, sozlama. Pro qolgan modullar. Premium dasturiy jihatdan Pro. Narx 99 000 / 189 000 / 349 000. Yopiq menyu qulf bilan ko'rinadi.
- **Qaytalamaslik choralari:** Lid, implant, xodim, ombor, hisobot, marketing va shifokor hisobini BASIC ro'yxatiga qaytarmang. `readClinicPlan()` `premium` ni tashlab yubormasin. `patient-y2ii8ynf2` ga yozmang. Tarixiy to'lov summalarini qayta yozmang.

### 💳 To'lov tafsiloti — Hozirgi qarz o'rniga sana
- **Sana:** 2026-09-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobilePaymentsV2.jsx`](src/pages/MobilePaymentsV2.jsx)
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
  - [`scripts/assert-payment-remainder-line.mjs`](scripts/assert-payment-remainder-line.mjs)
- **Muammo Tavsifi:** To'lov tafsilotida sariq kartochka «Hozirgi qarz» bemorning joriy qarzini ko'rsatardi.
- **Sababi:** Kartochka `patientCurrentTotals.currentDebt` dan chizilardi, to'lov yozuvining sanasidan emas.
- **Qanday tuzatildi:** Shu kartochka «To'langan sana va vaqt» bo'ldi. Matn `paymentStamp` (klinika vaqti). Rang va o'lcham saqlangan. Summalar yozilmadi. Desktop tafsilotida ham shu yozuv chiqadi.
- **Qaytalamaslik choralari:** Tafsilot kartasiga «Hozirgi qarz» ni qaytarmang. Sanani `toLocaleTimeString` bilan qayta hisoblamang. `node scripts/assert-payment-remainder-line.mjs` o'tsin.

### 📐 Bemor profilida tish kartasi va reja orasida bo'sh joy
- **Sana:** 2026-09-30
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/ChairsidePatientProfile.jsx`](src/components/patients/ChairsidePatientProfile.jsx)
  - [`src/components/patients/ToothChartCard.jsx`](src/components/patients/ToothChartCard.jsx)
  - [`src/components/patients/TodayPlanBar.jsx`](src/components/patients/TodayPlanBar.jsx)
  - [`src/index.css`](src/index.css)
  - [`src/pages/MobilePatientProfile.jsx`](src/pages/MobilePatientProfile.jsx)
- **Muammo Tavsifi:** Tish kartasi va «Davolash rejasi» orasida katta bo'sh joy qolardi. Chap profil kartasi osti ham bo'sh edi. Varaqaytirganda yopishqoq sarlavha legendani yopardi.
- **Sababi:** Yon panel tish kartasi grid qatorini cho'zardi. Reja shu baland qatordan keyin chiqardi.
- **Qanday tuzatildi:** O'ng ustun panel va Tez to'lov. Markaziy ustun tish kartasi, so'ng reja. Panel o'z ichida aylanadi va qatorni cho'zmaydi. Chap karta o'z balandligida qoladi. Legenda sarlavha ostida yopishadi. Telefon sarlavhasi endi kontentni yopmaydi.
- **Qaytalamaslik choralari:** Davolash rejasini yon panelning tagiga tushirmang. `data-chairside-plan` tish kartasidan keyin, klinik asboblardan keyin qolsin. Sarlavha `z-index` legendani yopmasin.

### 💳 Telefon — to'lov oynasi pastki varaq
- **Sana:** 2026-09-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobilePatientProfile.jsx`](src/pages/MobilePatientProfile.jsx)
  - [`src/components/payments/paymentAddModal.css`](src/components/payments/paymentAddModal.css)
  - [`scripts/assert-payment-add-modal.mjs`](scripts/assert-payment-add-modal.mjs)
  - [`scripts/assert-payment-add-footer.mjs`](scripts/assert-payment-add-footer.mjs)
- **Muammo Tavsifi:** «To'lov qabul qilish» telefonda pastdan chiqadigan varaq edi. Uchrashuv qo'shish oynasi esa ekran o'rtasida kartochka.
- **Sababi:** Profil varaqi `fixed bottom-0` va `y: 100%`. To'lovlar/Qarzlar dialogi ≤767 da butun ekranga yopishib turardi.
- **Qanday tuzatildi:** Profil, To'lovlar va Qarzlar (shu dialog) o'rtada, yon chetlari, yumaloq burchak, xira fon. Forma ichi skrollanadi, saqlash tugmasi pastda qoladi. Hisob-kitob o'zgarmadi. Footer `position: relative`.
- **Qaytalamaslik choralari:** Telefon to'lov oynasini yana `bottom-0` varaq qilmang. Footerni `position: absolute` qilmang. `translate` ni `-50%` qilmang. `node scripts/assert-payment-add-modal.mjs` va `assert-payment-add-footer.mjs` o'tsin.

### 🦷 Tish kartasidagi tezkor belgi har bosishda yangi reja ochadi
- **Sana:** 2026-09-30
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/ToothChartCard.jsx`](src/components/patients/ToothChartCard.jsx)
  - [`src/components/patients/ChairsidePatientProfile.jsx`](src/components/patients/ChairsidePatientProfile.jsx)
  - [`src/pages/MobilePatientProfile.jsx`](src/pages/MobilePatientProfile.jsx)
  - [`src/pages/PatientProfile.jsx`](src/pages/PatientProfile.jsx)
  - [`src/utils/toothIllustration.js`](src/utils/toothIllustration.js)
- **Muammo Tavsifi:** Tish kartasidagi Karies, Plomba va boshqa tezkor tugmalar har bir tish uchun alohida TreatmentPlan va Debt to‘lov yaratardi. Zohidda shu sabab 7 ta alohida reja ko‘rindi.
- **Sababi:** `createPlan` va `createJawPlan` har doim `TreatmentPlan.create` chaqirardi.
- **Qanday tuzatildi:** Tezkor belgi faqat ToothRecord yozadi (`notes` ichida `[finding]`, `tooth_records` jadvalida `status` ustuni yo‘q), qarz ochmaydi. «Rejaga qo‘shish» bitta ochiq rejaga qator qo‘shadi; reja yo‘q yoki bir nechta bo‘lsa Yangi reja oynasini ochadi. Yangi bemor, TreatmentPlanModal va mobil rejalar sahifasi reja yaratishda qoladi. Eski rejalar va to‘lovlar o‘chirilmadi.
- **Qaytalamaslik choralari:** Tish kartasidan `TreatmentPlan.create` chaqirmang. Tezkor Karies/Plomba/Breket belgisini qarzli rejaga aylantirmang. `patient-y2ii8ynf2` ga yozmang.

### 💳 To'lovlar jadvali — Hozirgi qarz qatori
- **Sana:** 2026-09-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
  - [`scripts/assert-payment-remainder-line.mjs`](scripts/assert-payment-remainder-line.mjs)
- **Muammo Tavsifi:** «To'lovdan keyin qoldiq» ustunida qizil summa ostida kulrang «Hozirgi qarz … so'm» chiqardi.
- **Sababi:** Qator `currentDebt` hozirgi qarzdan farq qilsa, ikkinchi qatorni chizardi.
- **Qanday tuzatildi:** Ikkinchi qator olib tashlandi. Asosiy qoldiq va «✓ To'liq» qoldi. Summalar va `unionPayments` o'zgarmadi. Telefon kartasida bu qator yo'q edi.
- **Qaytalamaslik choralari:** Jadval katagiga «Hozirgi qarz» matnini qaytarmang. `node scripts/assert-payment-remainder-line.mjs` o'tsin.

### 🦷 Breket va protez bitta tishga yoziladi
- **Sana:** 2026-09-29
- **Tuzatilgan Fayllar:**
  - [`src/lib/jawServices.js`](src/lib/jawServices.js)
  - [`src/lib/toothPlanCharge.js`](src/lib/toothPlanCharge.js)
  - [`src/components/patients/JawChoice.jsx`](src/components/patients/JawChoice.jsx)
  - [`src/components/patients/ToothChartCard.jsx`](src/components/patients/ToothChartCard.jsx)
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/components/treatments/TreatmentPlanModal.jsx`](src/components/treatments/TreatmentPlanModal.jsx)
  - [`src/pages/MobileTreatmentPlansV2.jsx`](src/pages/MobileTreatmentPlansV2.jsx)
  - [`src/pages/Services.jsx`](src/pages/Services.jsx)
  - [`scripts/assert-tooth-group-charge.mjs`](scripts/assert-tooth-group-charge.mjs)
- **Muammo Tavsifi:** Breketni tanlash bitta tishga yozilardi (11 ni bosish faqat 11 ga breket). Breket va olinadigan protez butun jag' uchun.
- **Sababi:** Tezkor tugma `createPlan([active])` chaqirardi. Protez katalogi ham bitta tishning `toothData` siga narx qo'shardi.
- **Qanday tuzatildi:** Tepa jag' / Pastki jag' / Ikkalasi tanlovi chiqadi. Har bir jag' bitta qator va bitta narx. Ikkalasi — ikkita qator. Ko'prik tanlangan tishlarda qoladi. Eski «Breket tizimi» yozuvi (Zohid, 7 000 000) o'zgartirilmaydi. `patient-y2ii8ynf2` ga yozilmaydi.
- **Qaytalamaslik choralari:** Breket, protez va babochka protezni yana bitta tishga yozmang va narxni tishlar soniga ko'paytirmang. Ikki jag' qatorini `normalizeOncePricedPlan` bitta 7 000 000 ga yutib yubormasin. Ko'prikni jag' xizmatiga aylantirmang. `node scripts/assert-tooth-group-charge.mjs` o'tsin.

### 🦷 Breket qatori qayta 16 × 7 000 000 bo‘lib qoldi
- **Sana:** 2026-09-29
- **Tuzatilgan Fayllar:**
  - [`src/lib/toothPlanCharge.js`](src/lib/toothPlanCharge.js)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/lib/paymentDebt.js`](src/lib/paymentDebt.js)
  - [`src/pages/PatientProfile.jsx`](src/pages/PatientProfile.jsx)
  - [`src/pages/MobilePatientProfile.jsx`](src/pages/MobilePatientProfile.jsx)
  - [`src/components/patients/ToothChartCard.jsx`](src/components/patients/ToothChartCard.jsx)
  - [`scripts/assert-tooth-group-charge.mjs`](scripts/assert-tooth-group-charge.mjs)
- **Muammo Tavsifi:** Zokirjonov Zohid qarzi yana 113 814 820 ko‘rindi. To‘g‘ri qarz 8 814 820 (2 915 000 + 7 000 000 + 200 000 + 200 000 − 1 500 180).
- **Sababi:** Ustun `total_price` 7 000 000 ga tuzatilgan, lekin notes ichidagi 16 ta qatorning har biri 7 000 000 va notes `total_price` 112 000 000 bo‘lib qolgan. Qarz va Tez to‘lov shu yig‘indidan qayta hisoblanadi.
- **Qanday tuzatildi:** Breket va ko‘prik o‘qilganda bir marta hisoblanadi: birinchi qator narxni saqlaydi, qolganlari 0. Profil yozuvi shu tuzatilgan xizmatlar va `total_price` ni saqlaydi. 180 so‘mlik to‘lov o‘chirilmaydi. `patient-y2ii8ynf2` ga yozilmaydi.
- **Qaytalamaslik choralari:** Breket/ko‘prik `total_price` ni qatorlar yig‘indisiga tenglamang. `normalizeOncePricedPlan` ni TreatmentPlan o‘qishidan olib tashlamang. `node scripts/assert-tooth-group-charge.mjs` o‘tsin.

### 🦷 Tish kartasi — breket narxi har tishga ko‘paytiriladi
- **Sana:** 2026-09-29
- **Tuzatilgan Fayllar:**
  - [`src/lib/toothPlanCharge.js`](src/lib/toothPlanCharge.js)
  - [`src/components/patients/ToothChartCard.jsx`](src/components/patients/ToothChartCard.jsx)
  - [`scripts/assert-tooth-group-charge.mjs`](scripts/assert-tooth-group-charge.mjs)
- **Muammo Tavsifi:** Zokirjonov Zohid profilida qarz 1 414 820 dan 113 814 820 ga chiqdi. 16 ta tishga «Breket tizimi» 7 000 000 × 16 = 112 000 000 qilib yozildi.
- **Sababi:** `createPlan` katalog narxini tanlangan tishlar soniga ko‘paytirardi. Breket katalog narxi butun tizim uchun (keramik 7 000 000), bitta tish uchun emas.
- **Qanday tuzatildi:** Breket va ko‘prik bir marta hisoblanadi; plomba, implant va «bir xil davolash» har tishga qoladi. Zohidning reja `total_price` va bog‘langan Debt qatori 7 000 000 ga tuzatildi. To‘lovlar o‘chirilmadi. `patient-y2ii8ynf2` ga yozilmaydi.
- **Qaytalamaslik choralari:** `price * fdis.length` ni breket/ko‘prik uchun qaytarmang. `toothGroupBilling('breket')` `once` bo‘lib qolsin. `node scripts/assert-tooth-group-charge.mjs` o‘tsin.

### 💳 To'lovlar — Hozirgi qarz keshda qoladi
- **Sana:** 2026-09-29
- **Tuzatilgan Fayllar:**
  - [`src/lib/paymentDebt.js`](src/lib/paymentDebt.js)
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
  - [`src/pages/MobilePaymentsV2.jsx`](src/pages/MobilePaymentsV2.jsx)
  - [`src/pages/PatientProfile.jsx`](src/pages/PatientProfile.jsx)
  - [`src/pages/Debts.jsx`](src/pages/Debts.jsx)
  - [`scripts/assert-payment-debt-union.mjs`](scripts/assert-payment-debt-union.mjs)
- **Muammo Tavsifi:** Zokirjonov Zohid to'lovlarida «To'lovdan keyin qoldi» 2 914 820 / 2 614 820 / 1 414 820, lekin har qatorda «Hozirgi qarz 2 915 000» turardi. 180 so'mlik yozuv o'chirilmadi.
- **Sababi:** `payment-balance-source` keshi saqlangach yangilanmasdi va bo'sh bo'lmaganda ekrandagi yangi kirimlarni butunlay tashlab yuborardi. Reja bilan bog'langan Debt qatori qayta qo'shilmaydi, shuning uchun keshdagi qarz reja summasi (2 915 000) bo'lib qolardi.
- **Qanday tuzatildi:** Balans `unionPayments(balancePayments, payments)` dan hisoblanadi. Saqlash `payment-balance-source` va reja keshini invalidate qiladi hamda `total_debt` ni `computePatientBalances` (reja jami − to'lovlar) bilan yozadi. Profil sinxroni to'lovlar yuklanmaguncha `total_debt` ni qayta yozmaydi. `patient-y2ii8ynf2` ga tegilmaydi.
- **Qaytalamaslik choralari:** Balans manbasini yana `balancePayments.length ? balancePayments : payments` qilib qo'ymang. `invalidatePayments` dan `payment-balance-source` ni olib tashlamang. `patient-y2ii8ynf2` skipini saqlang. `node scripts/assert-payment-debt-union.mjs` o'tsin.

### 💳 To'lov modal (390) — footer overlap + 0 summada To'lash
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/components/payments/paymentAddModal.css`](src/components/payments/paymentAddModal.css)
  - [`src/pages/MobilePaymentsV2.jsx`](src/pages/MobilePaymentsV2.jsx)
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
  - [`scripts/assert-payment-add-modal.mjs`](scripts/assert-payment-add-modal.mjs)
  - [`scripts/assert-payment-add-footer.mjs`](scripts/assert-payment-add-footer.mjs)
- **Muammo Tavsifi:** Mobil YANGI TO'LOV oynasida absolute footer Click/Payme ustiga chiqardi; Sana/Izoh skrollsiz yashirin qolardi. «To'lash» 0 summada ham yoqilgan ko'rinardi.
- **Sababi:** Absolute footer body padding bilan ishonchsiz overlay qilardi; MobilePaymentsV2 CTA faqat qarz/block holatini tekshirardi, `amount <= 0` ni emas.
- **Qanday tuzatildi:** ≤767 da footer in-flow (`position: relative`) — body `flex:1; min-height:0; overflow-y:auto` footer ustida skrollaydi. CTA `amount > 0` (+ Income/Debt uchun bemor) bo'lmaguncha disabled. Marker `payment-add-teal-v5-single-center`, redesign YO'Q.
- **Qaytalamaslik choralari:** Mobil to'lov footerini yana `position: absolute` qilib body ustiga qo'ymang. CTA dan `parseAmountInput(...) <= 0` guardini olib tashlamang. `node scripts/assert-payment-add-modal.mjs` + `assert-payment-add-footer.mjs` o'tsin.

### 🦷 Implant reestr jadvali — 1280px overflow
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/pages/Implants.jsx`](src/pages/Implants.jsx)
  - [`src/index.css`](src/index.css)
  - [`scripts/assert-implant-registry-scroll.mjs`](scripts/assert-implant-registry-scroll.mjs)
- **Muammo Tavsifi:** Notebook (~1280) da jadval ~1209px panel (~1000px) dan chiqib Amallar ustunini kesib tashlardi; gorizontal skroll noaniq edi.
- **Sababi:** Parent `overflow-hidden` + keng `min-w` ustunlar; scroll wrapper `min-w-0` bilan cheklanmagan; Amallar sticky emas edi.
- **Qanday tuzatildi:** `implant-registry-scroll` + `min-w-[1080px]` table, aniq scrollbar, Amallar `position: sticky; right: 0`. Marker `implant-registry-notebook-scroll-v1`.
- **Qaytalamaslik choralari:** Scroll wrapperdan `min-w-0` / `overflow-x-auto` ni olib tashlamang. Amallar sticky klassini yo'qotmang. `node scripts/assert-implant-registry-scroll.mjs` o'tsin.

### 🏷 ImplantBrand — brands.list undefined
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/components/implants/ImplantBrandsModal.jsx`](src/components/implants/ImplantBrandsModal.jsx)
  - [`scripts/assert-implant-brand-entity.mjs`](scripts/assert-implant-brand-entity.mjs)
- **Muammo Tavsifi:** Konsolda `Error fetching implant brands … undefined (reading 'list')`. Default brendlar fallback orqali chiqardi.
- **Sababi:** `base44.entities` da `ImplantBrand` HybridEntityLoader ro'yxatga olinmagan edi (`_techFields`/`featureMap` bor edi, `entities` yo'q).
- **Qanday tuzatildi:** `ImplantBrand: new HybridEntityLoader(...)` + jadval `implant_brands`. `getOrSeedImplantBrands` entity/list mavjudligini tekshiradi; yo'q jadvalda localStore fallback.
- **Qaytalamaslik choralari:** `ImplantBrand` ni `entities` dan olib tashlamang. `base44.entities.ImplantBrand.list` ni guard'siz chaqirmang. `node scripts/assert-implant-brand-entity.mjs` o'tsin.

### 🖥 CRM notebook fluid — dialog / implant / to'lov / odontogram
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/components/ui/dialog.jsx`](src/components/ui/dialog.jsx)
  - [`src/components/implants/implantWizard.css`](src/components/implants/implantWizard.css)
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`src/components/implants/ImplantWizardArch.jsx`](src/components/implants/ImplantWizardArch.jsx)
  - [`src/components/implants/ImplantWizardStep2.jsx`](src/components/implants/ImplantWizardStep2.jsx)
  - [`src/components/payments/paymentAddModal.css`](src/components/payments/paymentAddModal.css)
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
  - [`src/components/patients/ExcelPaymentsView.jsx`](src/components/patients/ExcelPaymentsView.jsx)
  - [`src/index.css`](src/index.css)
  - [`src/components/patients/ChairsidePatientProfile.jsx`](src/components/patients/ChairsidePatientProfile.jsx)
  - [`src/components/patients/ExcelDentalChartView.jsx`](src/components/patients/ExcelDentalChartView.jsx)
  - [`src/components/appointments/AppointmentModal.jsx`](src/components/appointments/AppointmentModal.jsx)
  - [`src/components/appointments/AppointmentTreatmentModal.jsx`](src/components/appointments/AppointmentTreatmentModal.jsx)
  - [`scripts/assert-crm-notebook-responsive.mjs`](scripts/assert-crm-notebook-responsive.mjs)
- **Muammo Tavsifi:** Notebook (~1366×768) da zich modal/sahifalar hammasi mayda: dialog inline `maxHeight` Tailwind ni yutardi; implant/to'lov `820px` ceiling; odontogram lateral qisqa; appointment legend `7.5px`.
- **Qanday tuzatildi:** Fluid dialog shell (`notebook-fluid-v1`) — payment/implant/`max-h-*` o'z balandligini boshqaradi. Implant: `94dvh/900`, step1 `lg` rail, kattaroq tish, step2 2-col `lg+`. Payment: taller shell, `lg` form grid, fluid scroll caps (redesign YO'Q). Odontogram: `cqw` clamp + chart padding. Appointment: fluid shell + responsive tooth grid.
- **Qaytalamaslik choralari:** Dialogga yana majburiy inline `maxHeight` qo'ymang (fluid classlarni yutmasin). Implant faktura/print CSS va payment `payment-add-teal-v5-single-center` ni buzmang. Payments redesign mockupini kodlamang. `node scripts/assert-crm-notebook-responsive.mjs` + `assert-payment-add-modal.mjs` + `assert-implant-wizard-ux.mjs` o'tsin.

### 👤 Yangi bemor REJA — notebookda ixcham / mayda UI
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`scripts/assert-new-patient-reja-responsive.mjs`](scripts/assert-new-patient-reja-responsive.mjs)
- **Muammo Tavsifi:** «Yangi bemor qo'shish» → REJA qadamida notebook (~1366×768 / 1280) ekranda ikki ustun, 28px tish chiplari va 9–10px shriftlar hammasi mayda ko'rinardi; bosish qiyin.
- **Sababi:** Desktop ikki ustun `md` (768px) dan boshlanardi; `ToothBtn` fixed `w-7 h-7`; dialog `max-w-5xl` + `88dvh`; jadval/narxlar `text-[9px]`/`text-[10px]`.
- **Qanday tuzatildi:** Step 2 shell `max-w-6xl` + `min(92dvh,900px)`. Ikki ustun faqat `lg+`; undan past stacked (mobil) layout. Tishlar `sm/lg/xl` da 32–36px. Xizmat qatorlari va narxlar ro'yxati `text-xs` + `min-h-[40px]`; panel ichida scroll. Marker `notebook-fluid-v1`.
- **Qaytalamaslik choralari:** REJA ikki ustunni yana `md` ga tushirmang. `ToothBtn` ni faqat `w-7 h-7` qilib qoldirmang. To'lovlar redesign / boshqa modallarga kengaytirmang. `node scripts/assert-new-patient-reja-responsive.mjs` o'tsin. Shifokor Select `z-[110]` va hisob-faktura overlay o'zgarmasin.

### 👤 Yangi bemor — SHIFOKOR Select ro'yxati ko'rinmasligi
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/components/ui/select.jsx`](src/components/ui/select.jsx)
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/components/patients/PatientModal.jsx`](src/components/patients/PatientModal.jsx)
  - [`scripts/assert-patient-doctor-required.mjs`](scripts/assert-patient-doctor-required.mjs)
- **Muammo Tavsifi:** «Yangi bemor qo'shish» modalida SHIFOKOR maydoniga bosganda klinikadagi shifokorlar ro'yxati chiqmasdi (focus borderga qarab ochilgandek, lekin optionlar yo'q).
- **Sababi:** Dialog overlay/content `z-[100]`, Radix SelectContent esa `z-50` bilan `body` ga portal qilinardi — menyu dialog ostida qolardi. Overflow scroll ham kesish ehtimolini oshirardi.
- **Qanday tuzatildi:** Shared `SelectContent` va bemor formalaridagi doctor Select `position="popper"` + `z-[110]`. Shifokorlar `isTreatingClinician` / admin filtri + bo'sh bo'lsa `User.filter({ role: 'doctor' })`. Majburiy shifokor validatsiyasi saqlanadi.
- **Qaytalamaslik choralari:** Dialog ichidagi Select ni yana `z-50` yoki `z-[110]` ga tushirmang. Dialog kartasi `z-[120]` bo'lgani uchun menyu `z-[220]` da qolsin. Shifokorni ixtiyoriy qilmang / auto-assign qilmang. `node scripts/assert-patient-doctor-required.mjs` o'tsin. Implant wizard va invoice layoutlarga tegmang.

### 🦷 Yangi implant Step 2 — xizmatlar scrollbar kartalarga yopishib qolishi
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/implantWizard.css`](src/components/implants/implantWizard.css)
  - [`src/components/implants/implantWizardLabels.js`](src/components/implants/implantWizardLabels.js)
  - [`scripts/assert-implant-wizard-ux.mjs`](scripts/assert-implant-wizard-ux.mjs)
  - [`vite.config.js`](vite.config.js)
- **Muammo Tavsifi:** Step 2 «Qo'shimcha xizmatlar» ro'yxatida vertikal scrollbar ikkinchi ustun kartalariga juda yaqin turardi.
- **Sababi:** `.implant-wizard-service-list` da `padding-right: 2px` edi.
- **Qanday tuzatildi:** `padding-inline-end: 12px` + `scrollbar-gutter: stable`; ikki ustun grid saqlanadi. Marker `implant-step2-services-scroll-pad-v3`, SW cache `v14-step2-scroll-pad`.
- **Qaytalamaslik choralari:** Step 2 scroll paddingni 2px ga qaytarmang. Scrollbarni olib tashlamang. Step 1 tish paneliga Izoh/extras qaytarmang. `node scripts/assert-implant-wizard-ux.mjs` o'tsin.

### 🦷 Yangi implant Step 1 — tish panelidan Izoh / Qo'shimcha xizmatlar olib tashlandi
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ImplantWizardToothEntry.jsx`](src/components/implants/ImplantWizardToothEntry.jsx)
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`scripts/assert-implant-wizard-ux.mjs`](scripts/assert-implant-wizard-ux.mjs)
  - [`vite.config.js`](vite.config.js)
- **Muammo Tavsifi:** 1-qadamdagi tish detal panelida «Izoh» va «Qo'shimcha xizmatlar» (qidiruv + teglar) keraksiz edi; foydalanuvchi faqat Brend, Narx, Diametr, Uzunlikni xohlaydi.
- **Sababi:** `ImplantWizardToothEntry` notes maydoni va `extraServices` teglarini step 1 da ko'rsatardi (xizmatlar allaqachon step 2 da).
- **Qanday tuzatildi:** Panel faqat Brend / Narx / Ø / L. Extra services `ImplantWizardStep2` da qoldi. Form `notes` va `extra_services` saqlash oqimi o'zgarmadi. SW asset cache `v13-tooth-panel-slim`.
- **Qaytalamaslik choralari:** Step 1 tish paneliga Izoh yoki Qo'shimcha xizmatlar UI ni qaytarmang. Ø/L `implant-tooth-diameter` / `implant-tooth-length` da qolsin. Step 3 faktura overlay va NewPatientFlow o'zgarmasin. `node scripts/assert-implant-wizard-ux.mjs` o'tsin.

### 🦷 Bemor profili — tish charti karta ichida
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/ProfessionalOdontogram.jsx`](src/components/patients/ProfessionalOdontogram.jsx)
  - [`src/components/patients/MobileCompactOdontogram.jsx`](src/components/patients/MobileCompactOdontogram.jsx)
  - [`src/components/patients/ChairsidePatientProfile.jsx`](src/components/patients/ChairsidePatientProfile.jsx)
  - [`src/components/patients/ExcelDentalChartView.jsx`](src/components/patients/ExcelDentalChartView.jsx)
  - [`src/pages/MobilePatientProfile.jsx`](src/pages/MobilePatientProfile.jsx)
  - [`src/index.css`](src/index.css)
- **Muammo Tavsifi:** Odontogramma karta ichida sig'masdi: `max-content` + `zoom` va 34px minimal kenglik ~390px da gorizontal tortuvchi ochardi. Telefon 8+8 qatori 11 va 21 ni yonma-yon qo'ymagan. Implant rasmi kulrang xira bo'lib ketardi. Telefonda implant jadvalidagi tishlar chartga tushmasdi.
- **Sababi:** Tish ustunlari `minWidth` bilan qisqarmasdi. `overflow-x: hidden` + `overflow-y: visible` brauzerda `overflow-x: auto` bo'lib slider beradi. Mobil qatorlar to'liq yoy emas edi.
- **Qanday tuzatildi:** Chart karta kengligining 100% i: yuqori 18→11 | 21→28, pastki 48→41 | 31→38. Tor kartada har kvadrant 8 tishli qator. Holat PNG lari (`endo`, `caries`, `plomba`, `implant`, `missing`, `healthy`) o'z joyida. Sog'lom tish `/teeth/healthy/{fdi}.png` (ivory). Implant xira filtrsiz. Telefon charti `implantRecordFdis` dan implantlarni oladi.
- **Qaytalamaslik choralari:** `width: max-content`, `zoom` va `minWidth: 900` qaytarmang. `.odontogram-tooth` ga 34px min-width ni fit-tooth ustida qayta qo'ymang. FDI ni qo'lda yozmang. Yuqori Dizyner PNG ga `scaleX(-1)` qo'ymang; pastki rasmlar `fdiChartImageFlip` bilan oynalanadi. Implant rasmini grayscale qilmang. `node scripts/assert-odontogram-fdi.mjs` o'tsin.

### 👤 Bemor qo'shish — hisob-faktura butun oynani egallashi
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/components/patients/NewPatientReceipt.jsx`](src/components/patients/NewPatientReceipt.jsx)
  - [`src/components/patients/newPatientReceipt.css`](src/components/patients/newPatientReceipt.css)
  - [`scripts/assert-new-patient-receipt.mjs`](scripts/assert-new-patient-receipt.mjs)
- **Muammo Tavsifi:** Yangi bemor ketma-ketligining 4-qadamida hisob-faktura to'liq qog'oz bo'lib dialogni (88dvh) egallardi: katta padding, imzo, Telegram bloki va qora jami qator birga ekranni to'ldirardi.
- **Sababi:** `#new-patient-receipt` to'g'ridan-to'g'ri wizard tanasi ichida, cheklanmagan balandlikda chizilardi.
- **Qanday tuzatildi:** 4-qadamda ixcham kartochka (bemor, sana, 3 qator, jami). To'liq qog'oz `createPortal` overlayda (`z-index: 400`, `pointer-events: auto`), balandligi `86dvh` ichida skroll. Chop etish alohida bosiladi; chop etishda boshqa `body` bolalari yashirinadi, overlay `position: static`. Summa chop etishda qora fon o'rniga qora matn.
- **Qaytalamaslik choralari:** `#new-patient-receipt` ni yana wizard scroll tanasiga qaytarmang. Overlay ochilishida `printNewPatientReceipt` yoki `scrollIntoView` chaqirmang. Chop etish CSS da `inset` shorthand ishlatmang. Shifokor majburiy, jins saqlash va implant faktura overlay (`implant-wizard-factura-overlay`) o'zgarmasin. `node scripts/assert-new-patient-receipt.mjs` o'tsin.

### 🧾 Faktura shifokori — admin fallback
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/components/patients/NewPatientReceipt.jsx`](src/components/patients/NewPatientReceipt.jsx)
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`src/lib/treatingDoctor.js`](src/lib/treatingDoctor.js)
- **Muammo Tavsifi:** Yangi bemor fakturasi «Demo Admin» (kirgan admin) ni ko'rsatardi, davolash rejasida esa biriktirilgan shifokor («Dr kamron») turardi.
- **Sababi:** Faktura `localStorage.user_name` dan o'qilardi. Implant formasidagi bo'sh shifokor ham joriy foydalanuvchi yoki ro'yxatdagi birinchi admin bilan to'ldirilardi.
- **Qanday tuzatildi:** Overlay qog'ozi `doctorName` propini oladi (`createdPlan.doctor_name` yoki bemorning `main_treatment_provider`). Implant yozuvi ham biriktirilgan shifokor bor bo'lsa admin muhrini almashtiradi.
- **Qaytalamaslik choralari:** Fakturada `localStorage.getItem('user_name')` yoki «Demo Admin» qaytarmang. Biriktirilgan shifokor borida admin nomini yozmang. Shifokor-majburiy bemor oqimi (`getPatientDoctorRequiredError`) o'zgarmasin. `node scripts/assert-audit-clinical.mjs` o'tsin.

### 🦷 Bemor profili Implantlar — ko'p tish va takroriy FDI
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/lib/fdiNotation.js`](src/lib/fdiNotation.js)
  - [`src/components/patients/ExcelImplantsView.jsx`](src/components/patients/ExcelImplantsView.jsx)
  - [`src/pages/PatientProfile.jsx`](src/pages/PatientProfile.jsx)
  - [`src/pages/Implants.jsx`](src/pages/Implants.jsx)
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
- **Muammo Tavsifi:** Bitta yozuv #16 va #17 ni qamrab olsa, reestr ikkalasini ko'rsatardi, profil Implantlar esa faqat #16 va hisob 1. Ba'zi qatorlarda bir xil FDI ikki marta chiqardi (`ur6` va `16`).
- **Sababi:** Profil faqat `tooth_number` (birinchi tish) ni o'qidi. Chip lar xom id bo'yicha `Set` qilardi, FDI ga aylantirgandan keyin takror yig'ilmasdi. Saqlash `tooth_numbers` ni yagona qilmasdi.
- **Qanday tuzatildi:** `implantRecordFdis` barcha manbalarni yagona FDI ga yig'adi. Profil, reestr va detal shu ro'yxatni chiqaradi. Tab hisobi tishlar soni. Saqlash va tahrirlash `uniqueFdis` bilan yozadi.
- **Qaytalamaslik choralari:** Profil jadvalida faqat `imp.tooth_number` ni chip qilmang. `ur6` va `16` ni alohida tish deb chiqarmang. `node scripts/assert-audit-clinical.mjs` o'tsin.

### ♿ Dialog sarlavhasi va tavsifi
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/components/patients/PatientModal.jsx`](src/components/patients/PatientModal.jsx)
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
  - [`src/pages/PatientProfile.jsx`](src/pages/PatientProfile.jsx)
- **Muammo Tavsifi:** Konsol implant, to'lov va bemor dialoglarida `DialogTitle` yoki description yo'qligi haqida ogohlantirdi.
- **Sababi:** Radix `aria-describedby` id sini qo'yadi, lekin `DialogDescription` elementi yo'q edi. Ba'zi oynalarda sarlavha oddiy `h2`/`h3` edi. `aria-describedby={undefined}` ogohlantirishni yashiradi, lekin tavsifni ulamaydi.
- **Qanday tuzatildi:** Implant, to'lov va bemor dialoglariga `DialogTitle` va `DialogDescription` qo'shildi. Ko'rinishi o'zgarmasligi kerak bo'lgan joyda tavsif `sr-only`.
- **Qaytalamaslik choralari:** Yangi dialogga `DialogTitle` siz ochilmang. To'lov qo'shish oynasida `payment-add-header-sub` klassi va markazlash CSS i qolsin. `aria-describedby={undefined}` bilan description ni o'chirmang.

### 📅 Uchrashuvlar — Bo'sh yorlig'i va begona implant toast
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/i18n/translations/uz.json`](src/i18n/translations/uz.json)
  - [`src/i18n/translations/ru.json`](src/i18n/translations/ru.json)
  - [`src/i18n/translations/en.json`](src/i18n/translations/en.json)
  - [`src/components/notifications/ImplantAlerter.jsx`](src/components/notifications/ImplantAlerter.jsx)
  - [`src/lib/alertRoutes.js`](src/lib/alertRoutes.js)
- **Muammo Tavsifi:** Vaqt grafigida `appointments.legendAvailable` kaliti chiqardi. Kalendar/uchrashuvlarda boshqa bemorlarning to'liqsiz implant ogohlantirishlari chiqardi.
- **Sababi:** Kalit tarjima fayllarida yo'q edi, `t()` kalitning o'zini qaytaradi va `|| "Bo'sh"` ishlamaydi. `ImplantAlerter` 10 soniyadan keyin har qanday sahifada birinchi to'liqsiz implantni toast qiladi.
- **Qanday tuzatildi:** uz «Bo'sh», ru «Свободно», en «Available». `/appointments` va `/calendar` da implant toast chiqmaydi va ochiq toast yopiladi.
- **Qaytalamaslik choralari:** `legendAvailable` ni bo'sh qoldirmang. Implant to'liqsiz toastni uchrashuvlar sahifasiga qaytarmang. PWA activate-reload va faktura overlay o'zgarmasin.

### 🦷 Yangi implant Step 3 — Chop etish bo'sh sahifa
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/implantWizard.css`](src/components/implants/implantWizard.css)
  - [`scripts/assert-implant-factura.mjs`](scripts/assert-implant-factura.mjs)
- **Muammo Tavsifi:** Faktura ekranda ko'rinadi, Yopish va Chop etish bosiladi, lekin chop etish oynasi bo'sh oq sahifa.
- **Sababi:** Chop etish qoidasi `top: 0` dan keyin `inset: auto` qo'ygan — shorthand `top`/`left` ni `auto` ga qaytaradi. `position: absolute` + `top: auto` qog'ozni statik joyida, ya'ni `height: 100dvh` bo'lgan `#root` dan keyin qoldiradi. `html, body { overflow: hidden }` shu qog'ozni sahifadan kesib tashlaydi.
- **Qanday tuzatildi:** `html.printing-implant-factura-overlay` da boshqa `body` bolalari `display: none`, overlay `position: static` (oqimdagi yagona hujjat, sahifa boshida). `html`/`body` balandligi `auto`, `overflow: visible`. Toolbar chop etilmaydi. Ekrandagi `pointer-events: auto` o'zgarmaydi.
- **Qaytalamaslik choralari:** Overlay chop etishda `inset: auto` ni `top: 0` dan keyin qo'ymang. Boshqa body bolalarini oqimda qoldirib `position: static` qilmang (qog'oz pastga tushadi) va siblinglarni `display: none` qilgan holda overlayni `position: absolute` qilmang (sahifa balandligi 0 bo'lib yana bo'sh chiqadi). Ekrandagi markazlash va `pointer-events: auto` qolsin. `node scripts/assert-implant-factura.mjs` o'tsin.

### 🦷 Yangi implant Step 3 — faktura Yopish / Chop etish bosilmaydi
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/implantWizard.css`](src/components/implants/implantWizard.css)
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`scripts/assert-implant-factura.mjs`](scripts/assert-implant-factura.mjs)
- **Muammo Tavsifi:** Step 3 faktura overlay markazda ko'rinadi, lekin Yopish va Chop etish bosilmaydi. Bosish pastdagi wizard sarlavhasiga tushadi. Escape overlayni yopadi.
- **Sababi:** Radix modal `document.body` ga `pointer-events: none` qo'yadi va `auto` ni faqat dialog qatlamiga qaytaradi. Overlay `createPortal(..., document.body)` shu `none` ni meros qiladi. `z-index: 400` chizadi, lekin hit-test wizard headeriga o'tadi.
- **Qanday tuzatildi:** Overlay, sheet va toolbar `pointer-events: auto` (CSS + inline). Overlay `isolation: isolate` va `z-index: 400`. Toolbar `z-index: 30`.
- **Qaytalamaslik choralari:** Overlayni dialog ichiga qaytarmang (`overflow`/`transform` kesadi). `pointer-events: auto` ni overlaydan olib tashlamang — body lock qaytadi. Markaz (`margin-top/bottom: auto`) va Ø×L tish panelida qolsin. `node scripts/assert-implant-factura.mjs` o'tsin.

### 🦷 Yangi implant — Ø va L tish panelida, aniq mm yorliqlari
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ImplantWizardToothEntry.jsx`](src/components/implants/ImplantWizardToothEntry.jsx)
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`src/components/implants/implantSize.js`](src/components/implants/implantSize.js)
- **Muammo Tavsifi:** Diametr va uzunlik tish panelida qisqa Ø / L yorlig'i bilan bor edi. Foydalanuvchi uzunlik va diametrni bir joyda, mm bilan, aniq ko'rmoqchi.
- **Qanday tuzatildi:** Panelda «Diametr (Ø)» va «Uzunlik (L)», ikkalasi mm. Keyingi qadamdan oldin ikkalasi ham kiritiladi (diametr 1.5–8, uzunlik 4–30). Chipda `Ø4.0×10`. `tooth_data_map` va faktura `toothLines` shu qiymatlarni oladi.
- **Qaytalamaslik choralari:** Ø/L ni 3-qadamga qaytarmang. Ncm va Lot ni wizardga qo'shmang. Test id `implant-tooth-diameter` va `implant-tooth-length` tish panelida qolsin. Faktura ochilishida avtomatik chop etmang. `node scripts/assert-implant-size.mjs`, `assert-implant-wizard-ux.mjs`, `assert-implant-factura.mjs` o'tsin.

### 👤 Bemor profili — jins, pasport 404, tablar
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/lib/patientGender.js`](src/lib/patientGender.js)
  - [`src/pages/PatientProfile.jsx`](src/pages/PatientProfile.jsx)
  - [`src/pages/MobilePatientProfile.jsx`](src/pages/MobilePatientProfile.jsx)
  - [`src/components/patients/PatientModal.jsx`](src/components/patients/PatientModal.jsx)
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/App.jsx`](src/App.jsx)
  - [`src/components/patients/ExcelImplantsView.jsx`](src/components/patients/ExcelImplantsView.jsx)
- **Muammo Tavsifi:** Jins `female` bo'lsa ham «Erkak» chiqardi yoki kartada umuman yo'q edi. Yangi bemor «Unspecified» yuborardi (CHECK buzilishi). Pasport tugmasi `/implant-passport/:id` ga olib borardi — bunday route yo'q, 404. Tablar kesilardi.
- **Sababi:** DB `male|female|other`, UI faqat `Female`/`Male` solishtirardi. Select qiymati `male`, boshlang'ich holat `Male`. Pasport havolasi mavjud bo'lmagan path.
- **Qanday tuzatildi:** `patientGenderLabel` hamma ko'rinishda. Saqlash `male|female|other`. `/implant-passport/:id` → `/implants/:id`. Tablar sm+ da o'raladi, telefonda qisqa yorliq.
- **Qaytalamaslik choralari:** Jinsni faqat `=== 'Female'` bilan chiqarmang. `Unspecified` yubormang. Pasportni `/implants/:id` dan boshqa pathga qaytarmang. Shifokor majburiy va to'lov modal markazi o'zgarmasin. `node scripts/assert-patient-gender.mjs` o'tsin.

### 🦷 Implant profili — toast va overflow
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/App.jsx`](src/App.jsx)
  - [`src/pages/ImplantDetail.jsx`](src/pages/ImplantDetail.jsx)
  - [`src/components/implants/DentalArchFdi.jsx`](src/components/implants/DentalArchFdi.jsx)
  - [`src/components/notifications/ImplantAlerter.jsx`](src/components/notifications/ImplantAlerter.jsx)
- **Muammo Tavsifi:** Toastlar o'ng yuqorida PDF / Tahrirlash ni yopardi. Tish bosilganda qo'shimcha toast. Legend 390px da chiqib ketardi.
- **Qanday tuzatildi:** Toaster pastki markaz, mobil nav ustida, ko'pi bilan 2 ta. Dialog ochiq bo'lsa z-index 40 (to'lov modali ortida). `/implants` da to'liqsiz-implant toasti chiqmaydi. Legend o'raladi.
- **Qaytalamaslik choralari:** Toaster z-index ni dialog `z-[100]` dan yuqoriga ko'tarmang. `position="top-right"` qaytarmang. Step 3 faktura overlay va `#0d9488` o'zgarmasin.

### 🦷 Odontogramma — 390px sig'im va tish PNG kesh
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/ProfessionalOdontogram.jsx`](src/components/patients/ProfessionalOdontogram.jsx)
  - [`src/components/patients/MobileCompactOdontogram.jsx`](src/components/patients/MobileCompactOdontogram.jsx)
  - [`src/utils/toothIllustration.js`](src/utils/toothIllustration.js)
  - [`src/index.css`](src/index.css)
  - [`vite.config.js`](vite.config.js)
- **Muammo Tavsifi:** 900px chart `scale` + `marginBottom` manfiy edi: 390px da kesilardi va keyingi blok ustiga chiqardi. Mobil qator 16 ta tishni yashirin scroll qilardi. PNG lar 30 kun CacheFirst.
- **Qanday tuzatildi:** `zoom` layout o'lchamini kichraytiradi, manfiy margin yo'q. Mobil 8+8 qator. PNG URL `?v=20260922a`, SW `/teeth/` uchun StaleWhileRevalidate.
- **Qaytalamaslik choralari:** `minWidth: 900` va manfiy `marginBottom` qaytarmang. FDI ni qo'lda yozmang. Yuqori Dizyner PNG ga `scaleX(-1)` qo'ymang; pastki rasmlar `fdiChartImageFlip` bilan oynalanadi. `node scripts/assert-odontogram-fdi.mjs` o'tsin. `navigateFallback: 'index.html'` va activate-reload qolsin.

### 📦 PWA — yangi deploy ochiq oynani yangilaydi
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`vite.config.js`](vite.config.js)
  - [`public/sw-activate-reload.js`](public/sw-activate-reload.js)
  - [`src/lib/swUpdate.js`](src/lib/swUpdate.js)
  - [`vercel.json`](vercel.json)
- **Muammo Tavsifi:** Precache qilingan `index.html` yangi deploydan keyin ham ochiq oynada qolardi. Tish PNG lari 30 kun CacheFirst edi.
- **Qanday tuzatildi:** Offline shell precache saqlanadi. Yangi worker tokeni `profile-shell-v1` ochiq oynalarni bir marta navigate qiladi. Sahifa `controllerchange` da reload. `sw.js` / `index.html` HTTP `no-cache`. `/teeth/*.png` StaleWhileRevalidate va `?v=` bilan.
- **Qaytalamaslik choralari:** `navigateFallback: 'index.html'` ni olib tashlamang (offline). `importScripts: ['sw-activate-reload.js']` va `listenForAppUpdates` qolsin. Tokenni yangi deployda yangilang, aks holda bir martalik navigate qayta ishlamaydi. `node scripts/assert-implant-wizard-ux.mjs` o'tsin.

### 🦷 Yangi implant — faktura pastga tushishi va saqlash bazaga yozilmasligi
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`src/api/missingColumn.js`](src/api/missingColumn.js)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`src/components/implants/ImplantWizardFactura.jsx`](src/components/implants/ImplantWizardFactura.jsx)
  - [`src/components/implants/implantFactura.js`](src/components/implants/implantFactura.js)
  - [`src/components/implants/implantWizard.css`](src/components/implants/implantWizard.css)
  - [`src/components/implants/ImplantWizardToothEntry.jsx`](src/components/implants/ImplantWizardToothEntry.jsx)
- **Muammo Tavsifi:** «Faktura olish» ochilishi bilan desktopda chop etish rejimi yoqilgan, faktura sahifa pastiga yopishib qolgan. Wizard saqlash muvaffaqiyatli yopilgan, lekin implant bemor va implant ro'yxatlarida chiqmagan.
- **Sababi:** `openFactura` 60 ms dan keyin `printImplantFactura()` chaqirgan. Chop etish CSS overlay ni `position: static` qilgan, yashirin sahifa balandligi fakturani pastga surgan. Saqlash payloadida `factura` ustuni yo'q (`column implants.factura does not exist`, kod 42703). Eski regex faqat `column "name"` ni taniydi, `implants.factura` ni emas. Xato localStorage ga yutilgan, Supabase ga yozilmagan, ro'yxat esa bazadan o'qiladi.
- **Qanday tuzatildi:** Faktura markaziy overlayda qoladi; Yopish yopadi; Chop etish alohida bosiladi va chop etishda karta sahifa boshida. `missingColumnFromError` sxema-qualified ustunni olib tashlab qayta yozadi (`created_date` ↔ `created_at`). Implant yaratish/yangilash xatosi localStorage ga yashirilmaydi — o'zbekcha `saveFailed` chiqadi. Brend va Ø×L tish panelidan fakturaga tushadi.
- **Qaytalamaslik choralari:** Faktura ochilishida `printImplantFactura` ni avtomatik chaqirmang. Chop etishda `top: 0` dan keyin `inset: auto` qo'ymang — qog'oz `100dvh` dan keyin qolib bo'sh sahifa beradi. Faqat fakturani chop etish: `body > *:not(.implant-wizard-factura-overlay) { display: none }` va overlay `position: static`, `html/body` `overflow: visible`. Siblinglar oqimda turgan holatda `position: static` qog'ozni pastga suradi. `column implants.<name> does not exist` ni yutib localStorage ga qaytarmang. Implant `create` xatosini jim yutmang. Step 3 ga Ø/L/Ncm/Lot qaytarmang — o'lchov tish panelida (`implant-tooth-diameter` / `implant-tooth-length`). `node scripts/assert-implant-factura.mjs` o'tsin.

### 🦷 Yangi implant wizard — productionda eski ark va tish paneli yo'q
- **Sana:** 2026-09-22
- **Tuzatilgan Fayllar:**
  - [`vite.config.js`](vite.config.js)
  - [`public/sw-activate-reload.js`](public/sw-activate-reload.js)
  - [`src/lib/swUpdate.js`](src/lib/swUpdate.js)
  - [`src/main.jsx`](src/main.jsx)
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`src/components/implants/ImplantWizardArch.jsx`](src/components/implants/ImplantWizardArch.jsx)
- **Muammo Tavsifi:** `main` (`ffc1529`) va production JS allaqachon to'g'ri ikki qator, chip va tish paneli kodini o'z ichiga olgan. Jonli brauzer esa eski «Implant parametrlari» + egri arkni ko'rsatgan: tish bosilsa faqat son oshgan, ma'lumot paneli ochilmagan.
- **Sababi:** Workbox `index.html` ni precache qilib, navigatsiyani cache-first bergan. Ochiq PWA yangi SHA ni yuklamagan — xotiradagi eski `ImplantForm` (toggle-only `toggleFdi`) qolgan. `/assets` uchun NetworkFirst precache marshrutidan keyin ishlamaydi.
- **Qanday tuzatildi:** Yangi service worker faollashganda ochiq oynalarni bir marta yangilaydi (`sw-activate-reload.js`). Sahifa `controllerchange` da qayta yuklanadi. Offline precache (`navigateFallback: index.html`) saqlanadi. Tish paneli `activeFdi` bo'yicha ochiladi. Tanlangan tishlar `data-stack="down"` ustunida, bosish tartibida, «+ Yangi bemor» ostida va chart pastida yig'iladi. Qatorlar inline `transform: none`.
- **Qaytalamaslik choralari:** Activate-reload skriptini olib tashlamang, aks holda ochiq PWA yana eski wizardda qoladi. Tanlangan tishlar ro'yxati `flex-direction: column` va `data-stack="down"` bo'lib qolsin — gorizontal pill yoki faqat «N ta tish» hisobiga qaytarmang. Wizard chartga `rotate` / `archT` qaytarmang. `onToggle` ni `focusTooth` dan uzmang. Step 3 overlay va shifokor-majburiy bemor oqimi o'zgarmasin. `node scripts/assert-implant-wizard-ux.mjs` o'tsin.

### 🦷 Yangi implant wizard — tanlangan tishlar jonli chip
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`src/components/implants/implantWizard.css`](src/components/implants/implantWizard.css)
- **Muammo Tavsifi:** Bemor panelida faqat «Tanlangan: N» soni bor edi. Bosilgan tishlar #18 #17 #16 ketma-ket chiqishi kerak.
- **Qanday tuzatildi:** «+ Yangi bemor» ostida `data-testid="implant-wizard-selected-teeth"` chip ro'yxati. Har bosish qo‘shadi, tartib saqlanadi.
- **Qaytalamaslik choralari:** Tanlovni faqat songa qisqartirmang. Chip lar bemor panelida qolsin. Linear chart, bemor implantlari va step 3 o‘lchovsiz faktura o‘zgarmasin. Faktura overlay (`implant-step3-factura-overlay-v2-0d9488`) va `scrollIntoView` siz `openFactura` qolsin.

### 🦷 Yangi implant Step 3 — faktura pastda chiqishi (overlay)
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`src/components/implants/implantWizard.css`](src/components/implants/implantWizard.css)
  - [`src/components/implants/implantFactura.js`](src/components/implants/implantFactura.js)
  - [`scripts/assert-implant-factura.mjs`](scripts/assert-implant-factura.mjs)
- **Muammo Tavsifi:** Step 3 da to'liq faktura kartasi wizard body oxiriga tushib qolgan / `Faktura olish` `scrollIntoView` bilan pastga surgan. Foydalanuvchi fakturani footer ostidan skroll qilib topgan; overlay o'rniga uzun blok.
- **Sababi:** `data-implant-factura-slot` ichida to'liq `ImplantWizardFactura` mount + `openFactura` `scrollIntoView`. Overlay bor edi, lekin in-page dump asosiy ko'rinishni buzgan.
- **Qanday tuzatildi:** To'liq qog'oz faktura faqat `createPortal` overlayda. Step 3 slot tepada ixcham teaser. `Faktura olish` overlay ochadi, skroll qilmaydi. Desktop overlay + print, mobil o'qiladigan overlay. Dialog overlay ochiq bo'lganda `interactOutside` yopilmaydi.
- **Qaytalamaslik choralari:** `openFactura` ichida `scrollIntoView` qaytarmang. To'liq `.implant-factura` ni Step 3 scroll body / footerga tashlamang — faqat `.implant-wizard-factura-overlay` (body portal, z-index ≥ 400). Slot `data-implant-factura-slot` Step 3 **yuqorisida** ixcham teaser bo'lishi mumkin. Footer `[Orqaga] [Faktura olish] [Saqlash]` twin qoidalari, `#0d9488`, 390px Orqaga `display:none` qilmang. `alert()` qaytarmang. Marker `implant-step3-factura-overlay-v2-0d9488`. `node scripts/assert-implant-factura.mjs` o'tsin. Step 3 ga Ø/L/Ncm/Lot qaytarmang.

### 🦷 Yangi implant wizard — to'g'ri ikki qator tish chizig'i
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ImplantWizardArch.jsx`](src/components/implants/ImplantWizardArch.jsx)
  - [`src/components/implants/implantWizard.css`](src/components/implants/implantWizard.css)
- **Muammo Tavsifi:** Wizard tish tanlash egri/oval arkada edi. Foydalanuvchi to'g'ri ikki qator (18→28 yuqori, 48→38 past) so'radi.
- **Qanday tuzatildi:** `data-layout="linear"`. Slotlarda `translateY`/`rotate` yo'q. Dizyner PNG o'z orientatsiyasida (yuqori ildiz yuqorida, pastki ildiz pastda) — `scaleX`/`scaleY` qo'yilmagan. FDI yorliq har tish ostida.
- **Qaytalamaslik choralari:** Wizard chartga egri `transform` yoki `rounded-t-full` ark qaytarmang. Chairside `ProfessionalOdontogram` ni bu o'zgarish bilan burmang. FDI tartibi 18→11, 21→28 va 48→41, 31→38. `#0d9488` va step 3 faktura overlay qolsin.

### 🦷 Yangi implant wizard — bemor implantlari, tish paneli, o'lchovlarsiz
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`src/components/implants/ImplantWizardToothEntry.jsx`](src/components/implants/ImplantWizardToothEntry.jsx)
  - [`src/components/implants/ImplantWizardArch.jsx`](src/components/implants/ImplantWizardArch.jsx)
  - [`src/components/implants/implantWizard.css`](src/components/implants/implantWizard.css)
- **Muammo Tavsifi:** 1-qadamda bemor tanlangach uning implantlari chiqmasdi. Tish bosilganda ma'lumot shu zahoti kiritilmasdi. 3-qadamda Ø / L / Ncm / Lot maydonlari keraksiz edi.
- **Sababi:** Chart faqat tanlashni almashtirardi; o'lchovlar alohida qadamda edi; bemor implantlari so'ralmasdi.
- **Qanday tuzatildi:** Bemor tanlangach ro'yxat yoki bo'sh holat «+ Yangi bemor» ostida. Tish bosilganda brend, narx, izoh va qo'shimcha xizmatlar inline ochiladi va keyingi tishlar qabul qilinadi. 3-qadam faktura, eslatma va hujjatlar. Bo'sh o'lchov maydonlari saqlash payloadidan tushiriladi, mavjud qiymatlar qoladi.
- **Qaytalamaslik choralari:** Step 3 ga Ø/L/Ncm/Lot qaytarmang. Faktura slot Step 3 **yuqorisida** ixcham teaser; to'liq karta overlayda. Footer `[Orqaga] [Faktura olish] [Saqlash]`. Desktop Step 2 `.implant-wizard-teeth { width: 240px }` va marker `implant-step2-services-scroll-pad-v3 (yoki joriy IMPLANT_WIZARD_STEP2_MARKER)` qolsin. CTA `#0d9488`. Mobil arkda `transform` qaytarmang. `alert()` qaytarmang. Tishni ikkinchi marta bosish tanlovni o'chirmasin — ma'lumot paneli ochiq qolsin.

### 👤 Bemor qo'shish — shifokor majburiy
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/NewPatientFlow.jsx`](src/components/patients/NewPatientFlow.jsx)
  - [`src/components/patients/PatientModal.jsx`](src/components/patients/PatientModal.jsx)
  - [`src/lib/patientDoctorValidation.js`](src/lib/patientDoctorValidation.js)
- **Muammo Tavsifi:** Yangi bemor formasida shifokor tanlanmasa saqlash yo'li aniq to'silmasdi yoki birinchi shifokor avtomatik yozilardi. Saqlash shifokorsiz o'tib ketmasligi kerak; bo'sh bo'lsa maydon ostida o'zbekcha xato chiqishi kerak.
- **Sababi:** `NewPatientFlow` saqlash tugmasini shifokorsiz o'chirib qo'yardi, shuning uchun inline xato ko'rinmasdi. `PatientModal` bo'sh `main_treatment_provider` ni birinchi shifokor yoki joriy foydalanuvchi bilan to'ldirardi.
- **Qanday tuzatildi:** Shifokor maydoni qoldirildi va majburiy (`*`). Saqlash `getPatientDoctorRequiredError` bo'sh qaytarmaguncha `Patient.create` chaqirilmaydi. Xato: «Shifokorni tanlash majburiy». Tahrirlashda shifokor biriktirish maydoni saqlanadi.
- **Qaytalamaslik choralari:** Yangi bemor formasidan shifokor maydonini olib tashlamang va ixtiyoriy qilmang. Bo'sh `main_treatment_provider` ni avtomatik to'ldirmang. `node scripts/assert-patient-doctor-required.mjs` o'tsin.

### 💳 Yangi to'lov modal — desktop double-offset off-screen
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/components/payments/paymentAddModal.css`](src/components/payments/paymentAddModal.css)
  - [`src/components/ui/dialog.jsx`](src/components/ui/dialog.jsx)
- **Muammo Tavsifi:** 1280×800 da modal markazda emas, deyarli ekrandan tashqarida (`x≈-32, y≈-336`).
- **Sababi:** `transform: translate(-50%,-50%)` VA independent `translate: -50% -50%` birga ishlagan (Tailwind `translate-x/y-[-50%]` + CSS transform). Offset ikki marta qo'llanadi.
- **Qanday tuzatildi:** Desktopda faqat `transform: translate(-50%,-50%)`. `translate: none !important`. Payment-add DialogContent dan Tailwind translate/zoom/slide olib tashlandi. Mobile inset-pin o'zgarmadi.
- **Qaytalamaslik choralari:** Desktopda `translate: -50%` yozmang. Fixture ikkala channelni ham qo'yib, `translate` none va dialog `left>0` ekanini tekshiradi. Marker `payment-add-teal-v5-single-center`.

### 💳 Yangi to'lov modal — desktop centering drift
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/components/payments/paymentAddModal.css`](src/components/payments/paymentAddModal.css)
  - [`src/components/ui/dialog.jsx`](src/components/ui/dialog.jsx)
  - [`src/pages/MobilePaymentsV2.jsx`](src/pages/MobilePaymentsV2.jsx)
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
- **Muammo Tavsifi:** `54653dd` dan keyin desktopda YANGI TO'LOV oynasi joyida turmasdi (siljiydi / unstable).
- **Sababi:** `transform: none` + `translate: -50% -50%` + DialogContent `translate-x-0` hammasi ham desktopga tushgan. Independent `translate` va `transform: translate(-50%,-50%)` ikkalasi birga offset qiladi; Radix centering o'chadi.
- **Qanday tuzatildi:** Inset-pin / `transform:none` / absolute footer faqat `@media (max-width: 767px)`. Desktop (≥768) Radix `left/top 50%` + `translate-x/y -50%`, in-flow footer, `height: auto` + `max-height`. Marker `payment-add-teal-v4-desktop-stable`.
- **Qaytalamaslik choralari:** Desktopda `transform: none`, `translate: -50%` yoki `translate-x-0` qaytarmang. Absolute footer faqat mobile. `node scripts/assert-payment-add-footer.mjs` 390 pin + 1280 center/scroll-stable ni tekshiradi.

### 💳 Yangi to'lov modal — footer 390×844 da skrolldan tashqari
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/components/payments/paymentAddModal.css`](src/components/payments/paymentAddModal.css)
  - [`src/components/ui/dialog.jsx`](src/components/ui/dialog.jsx)
  - [`src/pages/MobilePaymentsV2.jsx`](src/pages/MobilePaymentsV2.jsx)
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
- **Muammo Tavsifi:** Toast overlay tuzatildi, lekin Bekor qilish / To'lash 390×844 da pastga skrollsiz ko'rinmasdi (production `5b5fa8c`).
- **Sababi:** Dialog faqat `max-height` (height yo'q) + Radix `grid` + `translate(-50%,-50%)` + `overflow:hidden`. Flex body `1 1 auto` qisqarmadi; `min-height:auto` sheetni viewportdan oshirdi; sticky transform da ishlamaydi. Foydalanuvchi sahifani skrollab footer topdi.
- **Qanday tuzatildi:** Mobil sheet `inset` bilan viewportga mixlandi (`transform: none`). Body `flex: 1 1 0%` + `min-height: 0` + `overflow-y: auto`. Footer `position: absolute; bottom: 0` dialog ichida. DialogContent payment-add uchun flex (grid/zoom-translate emas).
- **Qaytalamaslik choralari:** To'lov footerini scroll body ichiga qaytarmang. Faqat `max-height` yetarli emas. Mobil centering `transform` qaytarmang — sticky/absolute ni buzadi. Marker `payment-add-teal-v3-footer-pin`. `node scripts/assert-payment-add-footer.mjs` 390×844 da footer viewport ichida qolishini (uzun forma skrolldan keyin ham) tekshiradi.

### 💳 Yangi to'lov modal — toast overlay + sticky footer (390px)
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/components/payments/paymentAddModal.css`](src/components/payments/paymentAddModal.css)
  - [`src/pages/MobilePaymentsV2.jsx`](src/pages/MobilePaymentsV2.jsx)
  - [`src/pages/Payments.jsx`](src/pages/Payments.jsx)
  - [`src/index.css`](src/index.css)
  - [`src/App.jsx`](src/App.jsx)
  - [`src/components/notifications/ImplantAlerter.jsx`](src/components/notifications/ImplantAlerter.jsx)
- **Muammo Tavsifi:** Mobil YANGI TO'LOV oynasida sariq "Implant ma'lumotlarini kiritish kerak" toast modal ustiga chiqib +50 000 chip-larini bosib qolgan. Bekor qilish / To'lash footer skroll ichida edi — telefonda pastga tushmasdan to'lab bo'lmasdi.
- **Sababi:** Sonner toaster default z-index (~999999999) dialog overlay (`z-[100]`) dan yuqori; action tugmalari `overflow-y-auto` body ichida edi.
- **Qanday tuzatildi:** Toaster dialog ochiq bo'lganda `z-index: 40` (overlay orqasida). ImplantAlerter modal ochiq bo'lsa toast chiqarmaydi. Validatsiya inline banner (header ostida). Sticky footer 44px teng Bekor qilish / To'lash. Teal `#0d9488`, chip-lar har doim skrollda.
- **Qaytalamaslik choralari:** Sonner toaster ni dialog `z-[100]` dan yuqoriga ko'tarmang. To'lov CTA ni `overflow-y-auto` body ichiga qaytarmang — `.payment-add-footer` `flex-shrink: 0`. Marker `payment-add-teal-v1-0d9488`. Validatsiyada `alert()` va modal-ustidagi toast qaytarmang. Indigo/purple CTA yo'q. `node scripts/assert-payment-add-modal.mjs` o'tsin.

### 🦷 Yangi implant wizard — clinic-grade mobile polish
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/implantWizard.css`](src/components/implants/implantWizard.css)
  - [`src/components/implants/ImplantWizardArch.jsx`](src/components/implants/ImplantWizardArch.jsx)
  - [`src/components/implants/ImplantWizardStep2.jsx`](src/components/implants/ImplantWizardStep2.jsx)
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`vite.config.js`](vite.config.js)
- **Muammo Tavsifi:** 390px wizard ishlagan, lekin klinik ilova darajasida emas: FDI 11px, header `BEMOR TANLANMAGAN` baqirgan, Step 3 Jami kichik kulrang qator, chip/tab silliqlik yetishmagan.
- **Qanday tuzatildi:** Mobil tish tanlash 12px tabular FDI + snap-scroll + midline; toza chip; Step 3 tibbiy footer (katta teal Jami, 44px teng Faktura/Saqlash, teal border); inline xato `alert()` o'rniga; header title-case; ixcham Step 1 bemor qatori.
- **Qaytalamaslik choralari:** Desktop Step 2 `.implant-wizard-teeth { width: 240px }` va marker `implant-step2-services-scroll-pad-v3 (yoki joriy IMPLANT_WIZARD_STEP2_MARKER)` qolsin. CTA `#0d9488`. Mobil arkda `transform` qaytarmang. Step 3 **content tepasida** `data-implant-factura-slot` (ixcham teaser); to'liq faktura overlayda. Footer faqat Jami + `Faktura olish` + `Saqlash` — kartani footerga ko‘chirmang. `alert()` qaytarmang. Overlayda `data-implant-factura-card` qolsin.

### 🦷 Yangi implant Step 3 — IMPLANT CENTER faktura
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`src/components/implants/ImplantWizardFactura.jsx`](src/components/implants/ImplantWizardFactura.jsx)
  - [`src/components/implants/implantFactura.js`](src/components/implants/implantFactura.js)
  - [`src/components/implants/implantWizard.css`](src/components/implants/implantWizard.css)
- **Muammo Tavsifi:** 3-qadamda faqat Ø/L/Ncm/Lot bor edi; qog'ozdagi Implant Center faktura / davolash rejasi (1-bosqich hozir, 2-bosqich 2–3 oy) chiqmasdi.
- **Qanday tuzatildi:** Step 3 ga teal faktura kartasi qo'shildi: bemor, sana, FDI formula, brend × soni, step 2 extralar, sirkoniy/metallokeramika placeholderlar, 3 oylik eslatma. Snapshot `factura` + `notes` ichidagi `[FAKTURA_JSON]` da saqlanadi.
- **Qaytalamaslik choralari:** Faktura UI ni alohida sahifaga chiqarmang — `ImplantForm` step 3 overlay. Indigo/purple ishlatmang (`#0d9488`). Xizmat ID/i18n kalitini chiqarmang. `body * { visibility: hidden }` ni global print CSS qilib qo'ymang (faqat `html.printing-implant-factura`). `node scripts/assert-implant-factura.mjs` o'tsin. 390px da `.implant-factura-cols` 1 ustun. Desktop Step 2 `240px` va mobil sticky footer/390px qoidalarini buzmang. Step 3 footer: `[Orqaga] [Faktura olish] [Saqlash]` — Faktura va Saqlash `.implant-wizard-twin` teng o'lcham; 390px da Orqaga `display:none` qilmang. Faktura preview saqlashsiz overlayda ochilsin (`printImplantFactura`). `scrollIntoView` bilan wizard body ni pastga tashlamang.

### 🦷 Odontogramma — protez-syomniy / protez-implant / protez-babochka
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/utils/toothIllustration.js`](src/utils/toothIllustration.js)
  - [`public/teeth/protez-syomniy/`](public/teeth/protez-syomniy/)
  - [`public/teeth/protez-implant/`](public/teeth/protez-implant/)
  - [`public/teeth/protez-babochka/`](public/teeth/protez-babochka/)
- **Muammo Tavsifi:** Olinadigan protez, implant ustidagi protez va babochka uchun alohida Dizyner rasmlari yo‘q edi.
- **Qaytalamaslik choralari:** `implant o'rnatish` ni `protez-implant` ga o‘tkazmang — faqat implant + protez/karonka. ENDODONTIYA, healthy va missing mappingni buzmang. Generic `protez` (karonka/sirkon/metal yo‘q) → `protez-syomniy`.

### 🦷 Yangi implant wizard — mobile 390px horizontal scroll + footer
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/implantWizard.css`](src/components/implants/implantWizard.css)
  - [`src/components/implants/ImplantWizardArch.jsx`](src/components/implants/ImplantWizardArch.jsx)
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`src/components/implants/ImplantWizardFactura.jsx`](src/components/implants/ImplantWizardFactura.jsx)
- **Muammo Tavsifi:** 390px da tish tanlash 8+8 grid edi; mockup gorizontal scroll + hint, Step 2 chip, Step 3 full-width Saqlash / Faktura olish ni ko'rsatadi.
- **Qaytalamaslik choralari:** Mobil odontogrammada egri `transform` qoldirmang — har ark `overflow-x: auto`. Desktop 240px chap kolonka va `#0d9488` CTA saqlansin. Step 3 footer da `Saqlash` + `Faktura olish` teng kenglikda. `data-implant-factura-slot` Step 3 **body yuqorisida** (ixcham teaser), footer emas; to'liq karta overlayda. `alert()` qaytarmang.

### 🦷 Yangi implant wizard — mobile 390px unusable
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/implantWizard.css`](src/components/implants/implantWizard.css)
  - [`src/components/implants/ImplantWizardArch.jsx`](src/components/implants/ImplantWizardArch.jsx)
  - [`src/components/implants/ImplantWizardStep2.jsx`](src/components/implants/ImplantWizardStep2.jsx)
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`src/i18n/translations/uz.json`](src/i18n/translations/uz.json)
  - [`src/i18n/translations/ru.json`](src/i18n/translations/ru.json)
  - [`src/i18n/translations/en.json`](src/i18n/translations/en.json)
  - [`vite.config.js`](vite.config.js)
- **Muammo Tavsifi:** YANGI IMPLANT wizard ~390px da yaroqsiz: tish charti kartadan chiqib ketgan, FDI yorliqlar ustma-ust, qadamlar "3 Implant" kesilgan, Step 2 footer "Tanlangan/Jami" tugmalar ostida, Step 3 "Jami so'm" ko'p qatorga o'ralib modal tashqarisiga chiqqan; validatsiya `alert()`.
- **Sababi:** Desktop egri 16-tish ark va 240px chap kolonka mobilga moslanmagan; footer bir qatorda summary+tugmalar; stepper `last:flex-none` + uzun yorliq overflow-hidden dialogda kesilgan.
- **Qanday tuzatildi:** ≤767px da 8+8 to'r odontogramma (egri transform o'chiriladi), stepper qisqa yorliqlar, Step 2 tish chip-lari gorizontal, sticky footer (summary bir qator / Step 3 Saqlash full-width teal), Step 3 tish kartalari gorizontal scroll, inline xato `alert()` o'rniga.
- **Qaytalamaslik choralari:** Desktop Step 2 da `.implant-wizard-teeth { width: 240px }` + inline style saqlansin; CTA `#0d9488`, shadcn `Button`/`indigo` yo'q. Mobil qoidalar `@media (max-width: 767px)` ichida bo'lsin — desktop ark/240px ni buzmang. Marker `implant-step2-services-scroll-pad-v3 (yoki joriy IMPLANT_WIZARD_STEP2_MARKER)` qolsin. Validatsiyada `alert()` qaytarilmasin.

### 🦷 Odontogramma — kattalar FDI yorliqlari takrorlanishi (12/22)
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/lib/fdiNotation.js`](src/lib/fdiNotation.js)
  - [`src/components/patients/ProfessionalOdontogram.jsx`](src/components/patients/ProfessionalOdontogram.jsx)
  - [`src/index.css`](src/index.css)
  - [`scripts/assert-odontogram-fdi.mjs`](scripts/assert-odontogram-fdi.mjs)
- **Muammo Tavsifi:** Chairside odontogrammada kattalar yorliqlari takrorlangan: yuqori o'ng 17,16,15,14,12,12,11 (13 yo'q); yuqori chap 21,22,22,24 (23 yo'q). Har bir FDI bir marta chiqishi kerak: 18→11 | 21→28 / 48→41 | 31→38.
- **Sababi:** Lateral ustun `w: 36` + `flex-shrink` + oq fonli `px-1.5` yorliq qo'shni tishni yopib qo'ygan; hover `scale(1.06)` ham ustunlarni ustma-ust tushirgan. `fdi` maydoni parallel array edi (id dan mustaqil).
- **Qanday tuzatildi:** FDI yorliq `internalIdToFdiNumber(id)` dan olinadi. Lateral min-width 42px, `flex-shrink: 0`, yorliq `overflow: hidden`. Hover scale o'rniga yengil translate. Unique 32/20 FDI `assertUniqueFdis` bilan tekshiriladi.
- **Qaytalamaslik choralari:** Odontogramma yorlig'ida `fdi` ni qo'lda yozmang — faqat internal id (`ur3` → 13). Lateral/incisor ustunini 36px dan tor qilmang. `whileHover={{ scale }}` ni qo'shnilar ustiga chiqadigan qilib qo'ymang. `node scripts/assert-odontogram-fdi.mjs` unique arc larni saqlasin. Yuqori Dizyner PNG larni `scaleX(-1)` qilmang; pastki rasmlar `fdiChartImageFlip` bilan oynalanadi. Tish tanlash API (`ur1`, `tooth_number`) ni o'zgartirmang.

### 🦷 Odontogramma — missing / Yo‘q Dizyner PNG
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/utils/toothIllustration.js`](src/utils/toothIllustration.js)
  - [`src/components/patients/ProfessionalOdontogram.jsx`](src/components/patients/ProfessionalOdontogram.jsx)
  - [`public/teeth/missing/`](public/teeth/missing/)
- **Muammo Tavsifi:** extracted/missing holatidagi tishlar healthy PNG ni grayscale qilardi, Dizyner missing to‘plami ishlatilmasdi.
- **Qaytalamaslik choralari:** `status === 'extracted'|'missing'` yoki `isExtracted` da `teeth/missing/{fdi}.png` ko‘rsatilsin. Implant bo‘lsa missing emas, implant rasmi qolsin. ENDO/healthy mappingni o‘zgartirmang.

### 🦷 Odontogramma — Dizyner Tish PNG va ENDO mapping
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/utils/toothIllustration.js`](src/utils/toothIllustration.js)
  - [`src/components/patients/ProfessionalOdontogram.jsx`](src/components/patients/ProfessionalOdontogram.jsx)
  - [`src/components/treatments/TreatmentPlanModal.jsx`](src/components/treatments/TreatmentPlanModal.jsx)
  - [`public/teeth/`](public/teeth/)
- **Muammo Tavsifi:** Chairside/odontogramma cliniccards PNG yo'llariga qaram edi, fayllar repo da yo'q edi. ENDO xizmati tanlanganda tish rasmi o'zgarmasdi.
- **Sababi:** `/teeth/cliniccards/*_root.png` assetlari yo'q; holat faqat SVG overlay bilan ko'rsatilgan.
- **Qanday tuzatildi:** Dizyner Tish to'plamlari `public/teeth/{endo,caries,implant,plomba,shtift,breket,metal-keramika,sirkon}/{fdi}.png` ga qo'yildi. ENDO (kanal davolash / ENDODONTIYA) tanlanganda shu FDI uchun `endo` rasmi chiqadi. `TERAPIYA (ENDO + PLOMBA)` kategoriyasi yolg'iz endo deb olinmaydi.
- **Qaytalamaslik choralari:** Yuqori FDI-nomli Dizyner PNG larni `scaleX(-1)` qilmang. Pastki 31–48 / 71–85 rasmlar `fdiChartImageFlip` bilan oynalanadi. `TERAPIYA (ENDO + PLOMBA)` ni `ENDODONTIYA` bilan adashtirmang. PWA precache ga `public/teeth/**` ni qo'shmang (≈27MB). Tish tanlash/saqlash API (`tooth_number`, internal `ur1` id) ni o'zgartirmang.

### 🦷 Yangi implant Step 2 — live bundle eski UI ni ko'rsatgan
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ImplantWizardStep2.jsx`](src/components/implants/ImplantWizardStep2.jsx)
  - [`src/components/implants/implantWizard.css`](src/components/implants/implantWizard.css)
  - [`src/components/implants/implantWizardLabels.js`](src/components/implants/implantWizardLabels.js)
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`src/components/ui/dialog.jsx`](src/components/ui/dialog.jsx)
- **Muammo Tavsifi:** Production `index-DEXdFwpD.js` i18n JSON ni olib kelgan, lekin Step 2 layout classlari (`240px`, `920px`) JS bundle da yo'q edi. Live UI eski compact radio-chip + binafsha Keyingisi + `implants.services.*` kalitlari bilan qolgan.
- **Sababi:** DialogContent default `grid` + `max-w-lg` Tailwind classlari wizard `flex`/`max-w-[920px]` ni yengishi mumkin; shadcn Button `bg-primary` CTA ni yopishi mumkin; catalog `id`/`name` ba'zan to'liq i18n kaliti; production deploy ushbu GitHub main dagi ImplantForm JSX ni to'liq build qilmagan.
- **Qanday tuzatildi:** Step 2 alohida komponent + Tailwind-ga bog'liq bo'lmagan CSS (`width: 240px`, `#0d9488 !important`); native teal CTA (shadcn Button emas); Dialog style merge; xizmat ID normalizatsiyasi va leak-proof label helper; PWA asset cache nomi yangilandi.
- **Qaytalamaslik choralari:** YANGI IMPLANT Step 2 da `md:w-[240px]` ga ishonmang — `.implant-wizard-teeth { width: 240px }` va inline style majburiy. CTA da `Button`/`bg-indigo-600` ishlatmang. `t('implants.services.'+id)` natijasini tekshirmasdan chiqarmang. Production bundle da `implant-step2-services-scroll-pad-v3 (yoki joriy IMPLANT_WIZARD_STEP2_MARKER)` marker bo'lishi shart.

### 🦷 Yangi implant wizard — teal dizayn va xizmat nomlari
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ImplantForm.jsx`](src/components/implants/ImplantForm.jsx)
  - [`src/components/implants/ImplantWizardArch.jsx`](src/components/implants/ImplantWizardArch.jsx)
  - [`src/i18n/translations/uz.json`](src/i18n/translations/uz.json)
  - [`src/i18n/translations/ru.json`](src/i18n/translations/ru.json)
  - [`src/i18n/translations/en.json`](src/i18n/translations/en.json)
- **Muammo Tavsifi:** YANGI IMPLANT 3-qadamli oynada asosiy CTA tugmalari binafsha/indigo edi; 2-qadamda `implants.services.zirkon_crown` kabi i18n kalitlari ochiq chiqib qolardi.
- **Sababi:** Wizard indigo primary ishlatgan; tarjima fayllarida karonka/abutment ID-lari yo'q edi va `t()` kalitni qaytargan.
- **Qanday tuzatildi:** Wizard teal tizimga (`#0d9488`) o'tkazildi, 3 qadam mockup layoutiga moslandi, xizmat nomlari uchun uz/ru/en tarjimalar qo'shildi, fallback label qoldirildi.
- **Qaytalamaslik choralari:** Implant wizard CTA-larida indigo/purple ishlatmang. Xizmat ID-sini hech qachon to'g'ridan-to'g'ri UI ga chiqarmang — `t('implants.services.'+id)` + insoniy fallback.

### 🔐 Xodim parollari — plaintext UI va saqlash
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/utils/password.js`](src/utils/password.js)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
  - [`src/api/supabaseClient.js`](src/api/supabaseClient.js)
  - [`src/pages/Settings.jsx`](src/pages/Settings.jsx)
  - [`src/pages/Staff.jsx`](src/pages/Staff.jsx)
  - [`src/pages/MobileSettings.jsx`](src/pages/MobileSettings.jsx)
  - [`src/pages/SuperAdmin.jsx`](src/pages/SuperAdmin.jsx)
  - [`src/lib/AuthContext.jsx`](src/lib/AuthContext.jsx)
  - [`backend/src/users/users.service.ts`](backend/src/users/users.service.ts)
  - [`backend/src/users/schemas/user.schema.ts`](backend/src/users/schemas/user.schema.ts)
- **Muammo Tavsifi:** Settings → Xodimlar jadvalida shifokor parollari ochiq matn (plaintext) ko'rinardi. Tahrirlash formasi ham haqiqiy parol bilan to'ldirilar edi. `users.password` ustuni ochiq saqlanardi va `select('*')` orqali frontendga qaytarilardi.
- **Sababi:** Staff/Settings sahifalari `doctor.password` ni to'g'ridan-to'g'ri render qilgan; login solishtirish `===` bilan ochiq parolga qilingan; API qatlamida parol maydoni olib tashlanmagan.
- **Qanday tuzatildi:** Yangi/yangilangan parollar bcryptjs bilan hash qilinadi. Login hash va (o'tish davri uchun) eski plaintext ni tekshiradi; muvaffaqiyatli kirishda plaintext avtomatik hash qilinadi. Barcha user API javoblaridan `password` olib tashlanadi. UI da parol hech qachon ko'rsatilmaydi yoki formaga to'ldirilmaydi; bo'sh parol maydoni "o'zgartirmaslik" degani.
- **Qaytalamaslik choralari:** `users` yoki staff jadvallarida `password` ni hech qachon render qilmang. `select('*')` dan keyin user obyektini sanitizatsiya qiling. Tahrirlashda parol maydonini prefill qilmang. `console.log` ga parol yozmang. Yangi yozuvlarda faqat hash saqlang.

### 🦷 Implantlar ro'yxati — `created_at` ustuni yo'q
- **Sana:** 2026-09-21
- **Tuzatilgan Fayllar:**
  - [`src/pages/Implants.jsx`](src/pages/Implants.jsx)
  - [`src/components/notifications/ImplantAlerter.jsx`](src/components/notifications/ImplantAlerter.jsx)
  - [`src/api/base44Client.jsx`](src/api/base44Client.jsx)
- **Muammo Tavsifi:** Implantlar sahifasi `implants.created_at` bo'yicha ORDER BY qilgan, lekin production jadvalida faqat `created_date` bor. So'rov 400 qaytargan, jadval bo'sh ko'rinardi.
- **Sababi:** Kod `created_at` (users/clinics standarti) ni implantlar jadvaliga ham qo'llagan. Generic fallback ham yana `created_at` ga qayta urinardi, `created_date` ga emas.
- **Qanday tuzatildi:** Implant list/order `created_date` ga o'tkazildi. Generic entity loader yo'q ustun bo'lsa avval `created_date`, keyin `created_at`, keyin ordersiz qayta urinadi (query qayta quriladi).
- **Qaytalamaslik choralari:** Implant so'rovlarida `created_at` ishlatmang — schema `created_date`. Boshqa jadvallar uchun ham mavjud bo'lmagan timestamp ustuniga qattiq bog'lanmang; fallback `created_date` ↔ `created_at` bo'lishi kerak.

### 📱 Mobil bemor profili — Chairside desktopni buzmaslik
- **Sana:** 2026-09-08
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobilePatientProfile.jsx`](src/pages/MobilePatientProfile.jsx)
  - [`src/components/patients/MobileCompactOdontogram.jsx`](src/components/patients/MobileCompactOdontogram.jsx)
  - [`src/components/layout/NativeMobileLayout.jsx`](src/components/layout/NativeMobileLayout.jsx)
- **Muammo Tavsifi:** Mobil profilni premium mockupga moslashda desktop Chairside odontogrammasi (`ProfessionalOdontogram`) yoki `ChairsidePatientProfile` o'zgarsa, kreslo ko'rinishi buziladi.
- **Sababi:** Desktop va mobil `/patients/:id` marshrutlari turli komponentlardan foydalanadi, lekin umumiy odontogramma komponenti o'zgarsa ikkalasi ham ta'sirlanadi.
- **Qanday tuzatildi:** Mobil uchun alohida `MobileCompactOdontogram` (kapsula FDI panjarasi, aql tishlari 18/28/38/48 bilan) yaratildi. `ChairsidePatientProfile.jsx` va `ProfessionalOdontogram.jsx` o'zgartirilmadi. Hook tartibi saqlanib, to'lov/uchrashuv/reja/bemor modallari avvalgi kabi ulandi.
- **Qaytalamaslik choralari:** Mobil profilni qayta dizayn qilganda `ChairsidePatientProfile` yoki `ProfessionalOdontogram` ni o'zgartirmang; hooklarni early return dan keyin qo'shmang; modal props (`AppointmentModal`, `PatientModal`, `TreatmentPlanModal`, pay sheet) ni buzmang.

### 🧾 Hisob-Faktura: "Jami xarajat" o'rniga Chegirmasiz narx, Chegirmali narx va Jami to'langan kiritildi
- **Sana:** 2026-09-03
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/ExcelPaymentsView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/ExcelPaymentsView.jsx)
  - [`src/pages/Payments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Payments.jsx)
  - [`src/components/treatments/TreatmentPlanModal.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/treatments/TreatmentPlanModal.jsx)
- **Muammo Tavsifi:** 
  - Hisob-faktura chop etilganda (kvitansiya yoki hisob-faktura PDF/print oynasida) "DAVOLASHLAR RO'YXATI" jadvalining ostida faqat bitta "Jami xarajat" qatori chiqib, chegirmasiz summa, chegirma va to'langan summalar ketma-ketligi aniq ko'rsatilmagan edi.
- **Sababi:** 
  - `ExcelPaymentsView.jsx` va `Payments.jsx` dagi `handlePrintReceipt` funksiyalarida faqat `totalExpense` hisoblanib, jadval ostida bitta `total-expense-row` render qilinayotgan edi.
- **Qanday tuzatildi:** 
  - `rawTotal` (Davolash rejasining chegirmasiz narxi), `totalDiscountAmount`, `discountedTotal` (Chegirmali narxi), `totalPaidSum` (Jami to'langan) va `finalDebt` (Qoldiq qarzdorlik) to'liq hisoblandi.
  - "DAVOLASHLAR RO'YXATI" jadvali ostidagi qatorlar so'ralgan tartibda 4 qatorli professional moliyaviy blok qilib yangilandi:
    1. Davolash rejasining chegirmasiz narxi
    2. Chegirmali narxi (agar chegirma bo'lsa nishoni bilan)
    3. Jami to'langan
    4. Qoldiq qarzdorlik
- **Qaytalamaslik choralari:** Hisob-fakturalarni chop etishda har doim barcha 4 ta moliyaviy bosqich (chegirmasiz, chegirmali, to'langan va qarz) to'liq ko'rsatilishini ta'minlang.


### 🦷 Bemor Profili (Implantlar): Jadval Ustunlari Ixchamlashtirildi, Jarroh, Holati va Pasport Ustunlari Bitta Ekranga Sig'dirildi
- **Sana:** 2026-09-03
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/ExcelImplantsView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/ExcelImplantsView.jsx)
- **Muammo Tavsifi:** 
  - Bemor profilidagi "Implantlar" jadvalida katakchalar paddinglari (`px-4`) va ustun kengliklari katta bo'lgani sababli oxirgi ustunlar («Jarroh», «Holati», «Pasport») ekrandan tashqariga chiqib ketayotgan va gorizontal skroll paydo bo'layotgan edi.
- **Sababi:** 
  - `min-w-[160px]`, `min-w-[120px]` kabi katta o'lchamlar va `px-4` paddinglar 9 ta ustunli jadvalni 1200px dan ortiqqa cho'zib yuborgan edi.
- **Qanday tuzatildi:** 
  - Jadval ustunlari va paddinglari ixchamlashtirildi (`№`: w-8, `Tish FDI`: w-14 [#36 nishoni bilan], `Brend / Tizim`: max-w-[145px], `O'lchami`: w-24, `Lot #`: w-20, `Sana`: w-20, `Jarroh`: max-w-[120px], `Holati`: w-24, `Pasport`: w-20).
  - `getStatusBadge` nishonlari ixcham va `whitespace-nowrap` qilib sozlandi.
  - Barcha 9 ta ustun bitta ekranga to'liq sig'di va gorizontal skroll yo'qotildi.
- **Qaytalamaslik choralari:** CRM ma'lumotlar jadvallarida doimo ixcham paddinglar va moslashuvchan ustun o'lchamlaridan foydalaning.


### 📅 Bemor Profili (Uchrashuvlar): Jadval Ustunlari Ixchamlashtirildi, Davomiyligi, Holati va Eslatma Ustunlari Bitta Ekranga Sig'dirildi
- **Sana:** 2026-09-03
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/ExcelAppointmentsView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/ExcelAppointmentsView.jsx)
- **Muammo Tavsifi:** 
  - Bemor profilidagi "Uchrashuvlar" jadvalida katakchalarning kengligi va paddinglari katta bo'lgani sababli oxirgi 3 ta ustun («Davomiyligi», «Holati», «Eslatma») ekranga sig'masdan o'ngga surilib ketayotgan va gorizontal skroll talab qilayotgan edi.
- **Sababi:** 
  - `py-3 px-4` paddinglar va katta `min-w-[180px]`, `min-w-[140px]` o'lchamlari 9 ta ustunli jadval kengligini 1050px dan oshirib yuborgan edi (mavjud joy esa ~740px).
- **Qanday tuzatildi:** 
  - Jadval ustunlari va paddinglari ixchamlashtirildi (`№`: w-8, `Sana & Vaqt`: w-28 [sana va vaqt vertikal joylashuvi bilan], `Shifokor`: max-w-[120px], `Kreslo`: w-14 [#1 nishoni bilan], `Tish #`: w-12, `Muolaja`: max-w-[160px], `Davom.`: w-16, `Holati`: w-24, `Eslatma`: max-w-[120px]).
  - `getStatusBadge` nishonlari ixcham va `whitespace-nowrap` qilib sozlandi.
  - Barcha 9 ta ustun 100% bitta ekranga to'liq sig'di va hech qanday gorizontal skroll talab etilmaydi.
- **Qaytalamaslik choralari:** Ko'p ustunli jadvallarda (7+ ustun) `px-4` o'rniga doimo `px-1.5` / `px-2` ixcham paddinglardan foydalaning, sana va vaqtni ixcham stack qiling.


### 📊 Bemor Profili (Davolash Rejalari): Jadval Ustunlari Ixchamlashtirildi, Sana va Faktura Ko'rinishi hamda Jami Hisob-Kitobning Yonga Surilmasdan Ko'rinishi Ta'minlandi
- **Sana:** 2026-09-03
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/ExcelTreatmentsView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/ExcelTreatmentsView.jsx)
- **Muammo Tavsifi:** 
  - Bemor profilidagi "Davolash rejalari" jadvalida haddan tashqari keng `min-w` va `px-4` paddinglar sababli o'ng tomondagi "Sana" va "Faktura" ustunlari ekrandan chiqib ketayotgan edi.
  - "JAMI HISOB-KITOB" ma'lumotlari esa jadvalning `tfoot` qismidagi oxirgi 3 ustunga siqib qo'yilganligi sababli, gorizontal skroll bo'lganda jami summa o'ng tomonga surilib, ko'rinmay qolayotgan edi. Shuningdek chegirma bo'lmagan taqdirda ham "Asosiy" va "Jami" degan ikkita bir xil summa takroran chiqarilib joyni ortiqcha band qilayotgan edi.
- **Sababi:** 
  - Ustunlar kengliklari va hujayra paddinglari juda katta bo'lgan, shuningdek `tfoot`dagi keng elementlar jadvalning o'zini ham sun'iy kengaytirib yuborgan.
- **Qanday tuzatildi:** 
  - Jadval ustunlari va hujayra paddinglari ixcham Excel Spreadsheet standartiga keltirildi (`№`: w-8, `Tish`: w-14, `Muolaja`: min-w-[130px], `Reja`: max-w-[135px], `Shifokor`: max-w-[120px], `Narxi`: w-24, `Sana`: w-20, `Faktura`: w-20). Natijada barcha 8 ta ustun 100% ekranga to'liq sig'di va hech qanday gorizontal skroll talab etilmaydi.
  - "Faktura" tugmasi ixcham, zamonaviy va chiroyli dizaynga keltirildi.
  - "JAMI HISOB-KITOB" bloki `tfoot` ichidan chiqarilib, kartochkaning butun kengligini egallaydigan, doimiy ko'rinib turuvchi (persistent full-width footer) zamonaviy status-bar ko'rinishiga o'tkazildi.
  - Agar chegirma bo'lmasa, takrorlanuvchi "Asosiy" summasi yashirilib, faqat yakuniy "Jami Summa" ko'rsatiladi; chegirma mavjud bo'lsa, asl summa, chegirma va yakuniy summa chiroyli ko'rsatiladi.
- **Qaytalamaslik choralari:** Jadvallarda jami hisob-kitoblar uchun `tfoot` ichiga sig'dira olmaslik va jadvalni kengaytirib yuborishdan saqlaning; jami ko'rsatkichlarni jadval konteynerining to'liq eniga mos pastki panelda joylashtiring.


### 💾 Davolash Rejalari (Treatment Plans): Tafsilot Modalida "Rejani Tahrirlash" O'rniga "Saqlash" Tugmasi O'rnatildi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/pages/TreatmentPlans.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/TreatmentPlans.jsx)
- **Muammo Tavsifi:** 
  - Davolash rejalari tafsilot modalining pastki qismida "Rejani tahrirlash" tugmasi turgan edi, lekin foydalanuvchiga bajarilgan xizmatlar va holatni to'g'ridan-to'g'ri o'zgartirib saqlash uchun qulay "Saqlash" tugmasi kerak bo'lgan.
- **Qanday tuzatildi:** 
  - Pastki o'ng burchakdagi "Rejani tahrirlash" tugmasi olib tashlandi.
  - O'rniga to'g'ridan-to'g'ri rejadagi barcha o'zgarishlarni bazaga saqlovchi va muvaffaqiyatli saqlanganligi haqida xabar beruvchi **"Saqlash"** (`Check` belgisi va chiroyli gradient bilan) tugmasi joylashtirildi.
  - Loyiha `npm run build` orqali to'liq tekshirildi va muvaffaqiyatli o'tdi.

### 🦷 Davolash Rejasi (Treatment Plans & New Patient Flow): Xizmatlarga Belgilangan Tishlar Bo'yicha Qat'iy Filtrlash va Tekshiruv O'rnatildi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/components/treatments/TreatmentPlanModal.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/treatments/TreatmentPlanModal.jsx)
  - [`src/components/patients/NewPatientFlow.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/patients/NewPatientFlow.jsx)
  - [`src/components/patients/DentalChartV2.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/patients/DentalChartV2.jsx)
  - [`src/pages/MobileTreatmentPlansV2.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/MobileTreatmentPlansV2.jsx)
- **Muammo Tavsifi:** 
  - Xizmatlar bo'limida muayyan tishlar uchun mo'ljallangan xizmat yaratilganda (masalan, `requires_tooth: true` va faqat 11-18 tishlar tanlanganda), davolash rejasi tuzishda boshqa belgilanmagan tishlar (masalan, 29, 36, 48 va h.k.) bosilganda ham shu xizmat ro'yxatda chiqib, biriktirilib qolayotgan edi.
- **Qanday tuzatildi:** 
  - `isServiceCompatibleWithTooth` yordamchi funksiyasi joriy qilindi.
  - Odontogrammadan muayyan tish tanlanganda, faqat:
    1. Umumiy (barcha tishlarga to'g'ri keladigan) xizmatlar, VA
    2. Aynan shu tanlangan tish raqami biriktirilgan xizmatlargina ro'yxatda ko'rinadigan qilindi.
  - Xizmatni qo'shish funksiyasida (`toggleService` / `toggleToothService`) boshqa tishga noto'g'ri xizmat biriktirilishini bloklovchi xavfsizlik tekshiruvi va ogohlantirish o'rnatildi.
  - Desktop va mobil davolash rejasi modal oynalari to'liq moslashtirildi.
  - Loyiha `npm run build` orqali to'liq tekshirildi va muvaffaqiyatli o'tdi.

### ➕ Xizmatlar Bo'limi (Services): "Yangi Xizmat Qo'shish" Tugmalari Kattaroq, Ko'rinarli va Qulay Qilindi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/pages/Services.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Services.jsx)
- **Muammo Tavsifi:** 
  - Xizmatlar bo'limida "Yangi xizmat" tugmasi kichik va noqulay bo'lib, tezkor xizmat qo'shishda e'tiborni yaxshi tortmayotgan edi.
- **Qanday tuzatildi:** 
  - Jadval sarlavhasidagi va sahifa tepasidagi **"+ YANGI XIZMAT QO'SHISH"** tugmalari kattalashtirildi (`h-10` / `h-11`, `px-5` / `px-6`, qalin shrift va kattaroq plyus belgisi bilan).
  - Tugmaga feruza gradient, yorqin soya va qulay bosish animatsiyalari berildi.
  - Loyiha `npm run build` orqali to'liq tekshirildi va muvaffaqiyatli o'tdi.

### 🏷️ Xizmatlar Bo'limi (Services): Kategoriyalar Ro'yxatidagi Ikonkalar Olib Tashlandi (Minimalist va Toza Ko'rinish)
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/pages/Services.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Services.jsx)
- **Muammo Tavsifi:** 
  - Chap paneldagi kategoriyalar ro'yxatida va jadval guruh sarlavhasida har bir kategoriya oldida rangli ikonkalar ko'rsatilib, ortiqcha yuklama hosil qilayotgan edi.
- **Qanday tuzatildi:** 
  - Kategoriyalar tugmalari va "Barchasi" bo'limidagi barcha rangli ikonkalar to'liq olib tashlandi.
  - Kategoriya nomlari chap tomondan tekislangan, aniq, ixcham va toza minimalist matn formatiga keltirildi.
  - Loyiha `npm run build` orqali to'liq tekshirildi va muvaffaqiyatli o'tdi.

### 💎 Xizmatlar Bo'limi (Services): Zamonaviy, Premium va Yuqori Sifatli Excel Data Grid Dizayniga Takomillashtirildi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/pages/Services.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Services.jsx)
- **Muammo Tavsifi:** 
  - Xizmatlar bo'limi jadval dizayni juda oddiy va tekis ko'rinishga ega bo'lib, shriftlar, har bir bo'lim belgilari va interaktiv amallar zamonaviy premium klinika darajasiga to'liq javob bermayotgan edi.
- **Qanday tuzatildi:** 
  - **Yuqori Statistika Kartochkalari:** Chiroyli rang-barang gradient belgilar, ochiq chegaralar, sonlar va ostki izohlar bilan boyitildi.
  - **Chap Kategoriya Paneli:** Har bir bo'lim (Terapiya, Ortopediya, Xirurgiya, Ortodontiya, Gigiena, Estetika va b.) uchun maxsus rangli ikonka, faol holatda boy slate-900 gradient fon, aniq hisoblagich nishoni (`badge`) va qidiruv tozalash tugmasi qo'shildi.
  - **Excel Jadval Tizimi (Data Grid):**
    - Sarlavha qatorlari, o'sish/kamayish strelkalari, qulay qator oraliqlari va yorqin ranglar palitrasi o'rnatildi.
    - Narxlar tiniq, qalin va yuqori kontrastli UZS formatida o'ng tomonga tekislandi.
    - Kategoriya belgilari bo'lim rangiga mos chiroyli nishonlar (`pill badge`) bilan berildi.
    - Faol/Nofaol holati yorqin rangli doira va interaktiv hover animatsiyasi bilan boyitildi.
    - Amallar qatoriga har biri o'z rangiga ega (Ko'rish - moviy, Tahrirlash - feruza, O'chirish - qizil) zamonaviy tugmalar o'rnatildi.
    - Pastki Excel formula barida jami, faol, nofaol va o'rtacha narx statistikasi professional chiqarildi.
  - Loyiha `npm run build` orqali to'liq tekshirildi va muvaffaqiyatli o'tdi.

### 🦷 Xizmatlar Bo'limi (Services): Kategoriya Nomlari Mosligi va Terapiya Xizmatlari To'liq Tiklandi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/pages/Services.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Services.jsx)
  - [`src/pages/MobileServicesV2.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/MobileServicesV2.jsx)
  - [`src/api/base44Client.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/api/base44Client.jsx)
- **Muammo Tavsifi:** 
  - Xizmatlar bo'limida "TERAPIYA (ENDO + PLOMBA)" kategoriyasi tanlanganda 0 ta xizmat deb ko'rsatilib, "Ma'lumot yo'q" holatiga tushib qolayotgan edi. Buning sababi bazadagi xizmat kategoriyalari (`TERAPIYA( ENDO +PLOMBA)`, `Terapiya`, `TERAPIYA`, `Endodontiya`) qat'iy matn tengligi (`===`) tufayli mos kelmay qolgan va standart shablon yuklashda xatolik yuz bergan.
- **Qanday tuzatildi:** 
  - `normalizeCategory`, `autoCategorize` va `getServiceCategory` funksiyalari to'liq kiritildi.
  - Barcha kategoriya variantlari va harf/probel farqlari xatosiz `TERAPIYA (ENDO + PLOMBA)` ga tenglashtirildi.
  - Baza yuklanayotganda Terapiya xizmatlari avtomatik to'ldirilishi va default shablonlar barcha 10 ta bo'lim uchun kengaytirildi.
  - Desktop va Mobil sahifalari yangilanib, `npm run build` orqali muvaffaqiyatli tekshirildi.

### 📊 Xizmatlar Bo'limi (Services): Katta Kartochkalardan Professional Excel Spreadsheet (Jadval) Dizayniga O'tkazildi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/pages/Services.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Services.jsx)
- **Muammo Tavsifi:** 
  - Xizmatlar bo'limi katta hajmdagi kartochkalarda ko'rsatilib, sahifada ko'p joy egallayotgan va boshqa bo'limlardagi (Bemorlar, Maosh, Xarajatlar) yagona Excel Spreadsheet uslubidan farq qilayotgan edi.
- **Qanday tuzatildi:** 
  - Hech qanday ortiqcha element yoki noqulay tugmalar qo'shilmagan holda, xizmatlar to'liq **Excel Spreadsheet Jadval tizimi**ga o'tkazildi.
  - Ustunlar: `№`, `Xizmat Nomi` (🦷 tish belgisi bilan), `Bo'lim / Kategoriya`, `Asosiy Narx (UZS)`, `Davomiyligi (min)`, `Holati` (Faol/Nofaol interaktiv o'zgartirish tugmasi) va `Amallar` (Ko'rish, Tahrirlash, O'chirish).
  - Barcha kategoriyalar bo'yicha chiroyli guruhlangan qatorlar, ustunlar bo'yicha tartiblash (sortlash) va pastki qismda Excel formula statistikasi (`Jami`, `Faol`, `Nofaol`, `O'rtacha narx`) joylashtirildi.
  - Barcha mavjud funksiyalar (shablonlar, kategoriya qo'shish/tahrirlash/o'chirish, tish diagrammasi) to'liq saqlab qolindi va `npm run build` orqali muvaffaqiyatli sinovdan o'tkazildi.

### 📅 Shifokor Maoshi Modali: Davrni Tanlash (Custom Date Range) va Sana Formatlari Mosligi To'liq Tuzatildi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/pages/Payroll.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Payroll.jsx)
  - [`src/pages/MobilePayroll.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/MobilePayroll.jsx)
- **Muammo Tavsifi:** 
  - Shifokor maoshi tafsilotlari modalida "Davrni tanlash" (Custom Date Range) sanalar kiritilganda yoki o'zgartirilganda to'lovlar va hisob-kitoblar to'g'ri filtrlanmayotgan yoki faqat joriy kun sanasini ko'rsatib qolayotgan edi. Buning sababi `parsePaymentDate` turli formatdagi (`DD.MM.YYYY` va `YYYY-MM-DD`) sanalarni noto'g'ri o'qigan va `mode: 'custom'` filtrlari to'liq bog'lanmagan edi.
- **Qanday tuzatildi:** 
  - `parseDateBoundary` va kengaytirilgan `parsePaymentDate` funksiyalari kiritildi, barcha sana formatlari (`YYYY-MM-DD`, `DD.MM.YYYY`, ISO) xatosiz mahalliy vaqtda tahlil qilinishi ta'minlandi.
  - Davr tugmalari qatoriga 5-chi **"Maxsus Davr"** tugmasi qo'shildi.
  - Sanalar oralig'i (Dan — Gacha) kiritilganda darhol avtomatik hisoblash va qo'shimcha **"Qo'llash"** hamda **"Tozalash"** tugmalari joylashtirildi.
  - Desktop va Mobil sahifalari sinxron yangilandi va `npm run build` orqali to'liq tekshirildi.

### 🧾 To'lov Kvitansiyasi Modali: "Davolash Rejasi" va "Bemorning To'lovlar Tarixi" Yonma-yon (2 Ustunli) Ixcham va Professional Holatga Keltirildi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/pages/Payments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Payments.jsx)
  - [`src/components/patients/ExcelPaymentsView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/ExcelPaymentsView.jsx)
- **Muammo Tavsifi:** 
  - To'lov kvitansiyasida "Bemorning to'lovlar tarixi" pastki qismda accordion tugma ostida alohida turganligi sababli, foydalanuvchi doim pastga tushib ochishi kerak edi va o'ng tomonda bo'shliqlar yuzaga kelayotgan edi.
- **Qanday tuzatildi:** 
  - Modal kengligi qulay (`max-w-4xl lg:max-w-5xl`) kengaytirilib, **"Davolash rejasi & hisob-kitob"** (chap ustun) va **"Bemorning to'lovlar tarixi"** (o'ng ustun) yonma-yon 2 ustunli ixcham va zamonaviy gridga joylashtirildi.
  - To'lovlar tarixi doimiy ko'rinadigan, skrollanadigan va joriy to'lov yashil rang bilan ajratilib turadigan professional ko'rinishga keltirildi.

### 💵 Shifokor Maoshi Modali: "Joriy Hafta" o'rniga "Bugun" Qo'yildi va Ixtiyoriy Davrni Tanlash ("Shu kundan — Shu kungacha") Qo'shildi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/pages/Payroll.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Payroll.jsx)
  - [`src/pages/MobilePayroll.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/MobilePayroll.jsx)
- **Muammo Tavsifi:** 
  - Shifokor maoshi va bemorlar tafsiloti modalida davrlar bo'limida "Joriy Hafta" turgan edi. Shuningdek, sanalarni o'zi xohlagan davr bo'yicha ("Shu kundan — Shu kungacha") kiritib hisoblash imkoniyati yo'q edi.
- **Qanday tuzatildi:** 
  - "Joriy Hafta" tugmasi o'rniga **"Bugun"** davri joylashtirildi.
  - Tugmalar ostiga **"Davrni tanlash: [ Boshlanish sanasi ] — [ Tugash sanasi ]"** (Date range picker) komponenti qo'shildi. Foydalanuvchi ixtiyoriy sanalar oralig'ini tanlaganda, shifokorning bemorlari, klinikaga tushumi va hisoblangan maoshi avtomatik qayta hisoblab ko'rsatiladi.

### ⏱ To'lovlar Tarixi: Aniq Xronologik Tartib (Eng Yangi To'lov 1-O'rinda) To'liq To'g'rilandi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/pages/Payments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Payments.jsx)
  - [`src/components/patients/ExcelPaymentsView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/ExcelPaymentsView.jsx)
- **Muammo Tavsifi:** 
  - To'lov kvitansiyasidagi "Bemorning to'lovlar tarixi" ro'yxatida to'lovlar vaqti aralashib (masalan, 13:36:03 birinchi, 16:45:19 ikkinchi, 16:32:23 uchinchi bo'lib) tartibsiz ko'rsatilayotgan edi.
- **Qanday tuzatildi:** 
  - To'lovlar ro'yxati `created_at` / `created_date` vaqt aniqligi bilan (millisekundigacha) saralanib, eng so'nggi amalga oshirilgan to'lov 1-o'ringa, oldingilari esa ketma-ket pastga tushadigan qat'iy xronologik tartibga solindi.

### 🧾 To'lov Kvitansiyasi: "Holat / Formula" Ustuni Olib Tashlandi va Jadval Ixchamlashtirildi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/pages/Payments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Payments.jsx)
  - [`src/components/patients/ExcelPaymentsView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/ExcelPaymentsView.jsx)
- **Muammo Tavsifi:** 
  - To'lov kvitansiyasi / hisob-kitob modalidagi jadvalda "Holat / Formula" degan ortiqcha 4-ustun ko'rsatilayotgan edi.
- **Qanday tuzatildi:** 
  - Jadvaldan "Holat / Formula" ustuni to'liq olib tashlandi. Endi jadval faqat 3 ta aniq ustundan iborat: `№`, `Moliyaviy Ko'rsatkich`, `Summa (UZS)`.

### 🌙 23:30 va 00:00 (Yarim Kechasi) Uchrashuv Yozish va Setkaga Avtomatik Chiqishi To'liq Sozlandi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/components/appointments/DoctorDayGrid.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/appointments/DoctorDayGrid.jsx)
  - [`src/components/appointments/AppointmentModal.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/appointments/AppointmentModal.jsx)
- **Muammo Tavsifi:** 
  - Shifokorlar setkasida 23:00 dan keyin `23:30` va `00:00` vaqtlari bo'lmagani uchun bu vaqtlarga uchrashuv yozib bo'lmayotgan yoki modalda `00:00` tanlanganda u o'tgan vaqt deb qabul qilinib yozilmay qolayotgan edi. Shuningdek, `00:00` qo'shilganda u alfavit tartibida sahifaning eng tepasiga (08:00 dan oldinga) chiqib ketish xavfi bor edi.
- **Qanday tuzatildi:** 
  - `DoctorDayGrid.jsx` da `BASE_TIME_SLOTS` ga `23:30` va `00:00` qo'shildi. `getClinicTimeWeight` orqali 08:00 dan boshlanib, 23:00 -> 23:30 -> 00:00 tartibida kunning oxiriga to'g'ri joylashtirildi.
  - `AppointmentModal.jsx` da `getEffectiveMinutes` joriy qilinib, `00:00` kunning oxiri (24:00) sifatida to'g'ri hisoblandi, o'tgan vaqt xatosi va to'qnashuvlar (conflict) to'g'ri ishlashi ta'minlandi.

### 🔄 Uchrashuv Modali: Xizmat va Davomiyligi Bloklarining O'rni Almashtirildi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/components/appointments/AppointmentModal.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/appointments/AppointmentModal.jsx)
- **Muammo Tavsifi:** 
  - Uchrashuv yaratish modalida `Davomiyligi (min)` yuqorida, `Xizmat` esa pastda joylashgan edi. Foydalanuvchi qulayligi uchun avval xizmat tanlanib, keyin davomiylik va holat belgilanishi so'ralgan.
- **Qanday tuzatildi:** 
  - `Xizmat` va `Narxi` bloki yuqoriga, `Davomiyligi (min)` va `Holati` bloki esa uning pastki qatoriga o'tkazildi.

### 📋 Uchrashuvlar Ro'yxati (List View) Ixcham, Tartibli va 2-Ustunli Qilib Qayta Ishlandi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/pages/Appointments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Appointments.jsx)
- **Muammo Tavsifi:** 
  - Uchrashuvlar sahifasining `RO'YXAT` ko'rinishi butun 1920px ekran bo'yicha juda yoyilib, katta bo'sh oq oraliqlar bilan qatorlar haddan tashqari baland va noqulay turgan edi.
- **Qanday tuzatildi:** 
  - Katta ekranlarda 2-ustunli (`grid-cols-1 xl:grid-cols-2`) zamonaviy ixcham kartochka ko'rinishiga o'tkazildi.
  - Har bir kartada vaqt nishoni (`13:00 / 30m`), bemor ismi, shifokor nishoni, xizmat va holat belgilari ixcham va qulay joylashtirildi.

### 📏 Shifokorlar Setkasi: Sarlavha va Kataklar Yagona CSS Grid Orqali 100% To'g'ri Chiziqqa Keltirildi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/components/appointments/DoctorDayGrid.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/appointments/DoctorDayGrid.jsx)
- **Muammo Tavsifi:** 
  - Shifokorlar setkasida yuqori sarlavha (shifokorlar nomlari) alohida `grid` konteynerda, pastki qabullar jadvali esa boshqa skroll konteynerda bo'lgani sababli, katta ekranlarda shifokorlar sarlavhasi kengayib, pastki qabullar kataklari torayib siljigan. Natijada vertikal chiziqlar to'g'ri tushmay, bir shifokorning qabullari vizual ravishda boshqa shifokor sarlavhasi tagiga tushib qolgan edi.
- **Qanday tuzatildi:** 
  - Sarlavha (Header) va barcha qabullar kataklari (Body) **yagona umumiy CSS Grid konteyneriga** birlashtirildi. CSS Grid `contents` yordamida har bir ustun sarlavhasidan boshlab eng pastki soatgacha bitta to'g'ri vertikal chiziqda bir xil piksel kengligida qat'iy tekislandi.

### 🩺 Uchrashuv Yaratishda Shifokorning Bemor Tanlanganda O'zgarib Ketishi va Setka Mosligi Tuzatildi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/components/appointments/AppointmentModal.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/appointments/AppointmentModal.jsx)
  - [`src/components/appointments/DoctorDayGrid.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/appointments/DoctorDayGrid.jsx)
- **Muammo Tavsifi:** 
  - Shifokorlar setkasida (masalan, Dr. Zafar katagida) uchrashuv yaratish uchun bosilganda modal ochilib, bemor tanlangan paytda bemorning asosiy shifokori (`main_treatment_provider`) tanlangan shifokor ustiga yozilib (override bo'lib), uchrashuv Dr. Zafarga emas, boshqa shifokorga (Dr. Kamron) saqlanib qolayotgan edi.
- **Qanday tuzatildi:** 
  - `AppointmentModal.jsx` da foydalanuvchi tanlagan yoki katakdan bosilgan `doctor_id` bemor tanlanganda ustiga yozilmaydigan (`currentDocId` saqlanib qoladigan) qilindi.
  - `DoctorDayGrid.jsx` da uchrashuvlar shifokorga ID va Name bo'yicha mustahkam bog'lanib, soatlar dinamik ravishda to'liq ro'yxatga olindi.

### 🩺 Uchrashuvlar: Shifokorlar Setkasi (DoctorDayGrid) Kataklari va Ustunlari Aniq Ajratildi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/components/appointments/DoctorDayGrid.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/appointments/DoctorDayGrid.jsx)
- **Muammo Tavsifi:** 
  - Uchrashuvlar sahifasidagi `SETKA` rejimida har bir shifokorning ustunlari va vaqt kataklari bir-biridan yetarlicha farqlanmas, pastki soatlarga tushganda qaysi katak qaysi shifokorga tegishli ekanligi noaniq bo'lib qolayotgan edi.
- **Qanday tuzatildi:** 
  - Har bir shifokor ustuniga alohida professional rangli aksent (`DOCTOR_PALETTES`), yuqori fiksatsiyalangan (sticky) shifokor paneli, kunlik qabullar soni hisoblagichi, qalin va aniq vertikal ajratuvchi chiziqlar (`border-r-2 border-slate-300`) qo'shildi.
  - Bo'sh katak ustiga borganda `+ [Shifokor Ismi] (Vaqt)` ko'rsatgichi chiqishi joriy etildi.
  - Qabul kartalariga ham shifokor nomi ko'rsatuvchi belgi va rangli ramka berildi.

### ⏱ Uchrashuv Modali: O'tib Ketgan Vaqt Bosilganda "O'tib ketgan" Bildirishnomasi Chiqishi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/components/appointments/AppointmentModal.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/appointments/AppointmentModal.jsx)
  - [`src/i18n/translations/uz.json`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/i18n/translations/uz.json)
  - [`src/i18n/translations/ru.json`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/i18n/translations/ru.json)
  - [`src/i18n/translations/en.json`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/i18n/translations/en.json)
- **Muammo Tavsifi:** 
  - Uchrashuv yaratish modalida (`AppointmentModal.jsx`) o'tib ketgan vaqt tugmalari (`08:00`, `09:00` va h.k.) `disabled` bo'lgani sababli bosilganda hech qanday javob qaytarmasdi va foydalanuvchiga nima uchun tanlab bo'lmayotgani haqida bildirishnoma chiqmas edi.
- **Qanday tuzatildi:** 
  - Tugmadan `disabled` olib tashlandi va klik hodisasida (`onClick`) o'tgan vaqt bosilganda `toast.warning("Ushbu vaqt o'tib ketgan!")` bildirishnomasi va vaqt grafigi tepasida sariq/amber xabarnoma ko'rsatiladi.
- **Qaytalamaslik choralari:** Foydalanuvchi interfeysida cheklangan yoki o'tgan slotlarni bosganda doimo nima sababdan tanlab bo'lmasligini tushuntiruvchi interaktiv xabar/toast chiqishini ta'minlang.

### 🧾 Davolash Rejasi Hisob-fakturasida Jami Qarzdorlik va To'langan Jami Hisob-kitobi Tuzatildi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/components/treatments/TreatmentPlanInvoice.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/treatments/TreatmentPlanInvoice.jsx)
  - [`src/components/treatments/TreatmentPlanModal.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/treatments/TreatmentPlanModal.jsx)
  - [`src/pages/Payments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Payments.jsx)
  - [`src/components/patients/ExcelPaymentsView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/ExcelPaymentsView.jsx)
- **Muammo Tavsifi:** 
  - Davolash rejasi kvitansiyasi / hisob-fakturasida to'lov qilinmagan yoki 0 so'm to'langan holatlarda `totalPaidSum` noto'g'ri `totalExpense` qiymatiga teng bo'lib qolib, "To'langan jami" qatorida to'liq xarajat summasi chiqib turar edi. Natijada qoldiq qarz 0 bo'lib, "Jami qarzdorlik" satri umuman ko'rinmay qolgan edi.
- **Sababi:** 
  - `TreatmentPlanInvoice.jsx` da `paymentRows.reduce(...) || totalExpense` mantiqiy sharti yozilgan edi. To'lov summasi 0 bo'lganda `0 || totalExpense` xarajat summasiga teng bo'lib, hisob-kitobni buzayotgan edi.
- **Qanday tuzatildi:** 
  - `totalPaidSum` haqiqiy to'langan summaga qarab aniq hisoblanadigan qilindi (agar to'lov bo'lmasa 0).
  - "To'langan jami" yashil fonda haqiqiy to'langan summani ko'rsatadi.
  - "Jami qarzdorlik" (`finalDebt`) alohida satrda qizil/pushti fonda aniq ko'rsatiladi.
  - O'zbek, rus va ingliz tillari uchun lokalizatsiya qilindi.
- **Qaytalamaslik choralari:** Hisob-kitob kvitansiyalarida 0 so'mlik to'lovlar uchun hech qachon `|| totalExpense` kabi noto'g'ri fallback qiymatlardan foydalanmang; 0 to'lov har doim 0 bo'lishi va qarz to'liq ko'rsatilishi shart.

### 👤 Bemorlar Ro'yxati: Manzil Ustuni Dinamik Qilindi (Faqat Manzil Mavjud Bo'lsa Ko'rinadi)
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/pages/Patients.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Patients.jsx)
- **Muammo Tavsifi:** 
  - Bemorlar ro'yxatida "Manzil" ustuni barcha bemorlar uchun ko'rinib turar edi. Lekin aksariyat bemorlarning manzili kiritilmagani sababli, ustun butunlay bo'sh (`—`) bo'lib, juda katta ekran maydonini band qilardi. Bu esa tish/ism ustunlarini siqib, ismlarning qirqilib (truncation) ketishiga olib kelardi.
- **Qanday tuzatildi:** 
  - `Patients.jsx` dagi bemorlar jadvali dinamik qilindi: endi faqat ro'yxatdagi kamida bitta bemorning manzili kiritilgan bo'lsagina "Manzil" ustuni ko'rinadi (`showAddressColumn`). Agar birorta ham bemorda manzil kiritilmagan bo'lsa, ustun butunlay yashirinib, ism va telefon ustunlariga kengroq joy ochiladi.
- **Qaytalamaslik choralari:** Ekran o'lchamlari va jadval ustunlarini boshqarishda ma'lumot mavjud bo'lmagan ustunlarni dinamik yashirish orqali UX unumdorligini oshiring.

### 📊 Bemor Profili Jadvallari: Katakchalar O'lchami Standartlashtirildi va Ixchamroq Qilindi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/ExcelTreatmentsView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/ExcelTreatmentsView.jsx)
  - [`src/components/patients/ExcelPaymentsView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/ExcelPaymentsView.jsx)
  - [`src/components/patients/ExcelNotesView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/ExcelNotesView.jsx)
  - [`src/components/patients/ExcelImplantsView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/ExcelImplantsView.jsx)
  - [`src/components/patients/ExcelAppointmentsView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/ExcelAppointmentsView.jsx)
  - [`src/components/patients/PatientExcelView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/PatientExcelView.jsx)
- **Muammo Tavsifi:** 
  - Bemor profilidagi Excel-simon moliya, muolaja va uchrashuv jadvallaridagi kataklar (cells) juda katta (paddinglari `py-3.5` va `py-4.5` bo'lib) haddan tashqari baland edi. Bu ekran maydonini samarasiz sarflab, foydalanuvchiga noqulaylik tug'dirardi.
- **Qanday tuzatildi:** 
  - Barcha jadvallarning paddinglari 30-40% ixchamlashtirildi:
    - Boshliq (Header) paddinglari `py-1.5 px-3` ga qisqartirildi.
    - Zich (Compact) holat uchun `py-1.5 px-2.5` / `py-1.5 px-3` qilib belgilandi.
    - Oddiy (Comfort/Standard) holat uchun esa `py-2.5 px-3` / `py-2.5 px-3.5` qilib standartlashtirildi.
- **Qaytalamaslik choralari:** CRM tizimidagi Excel-simon ma'lumotlar jadvallarida doimo foydalanuvchi yuqori unumdorlik bilan ishlashi uchun ixcham o'lchamlardan foydalaning.

### 📝 Bemor Eslatmalari: Barcha Bemorlarda Bir Xil Demo Eslatmalar Chiqishi Bartaraf Etildi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/ExcelNotesView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/ExcelNotesView.jsx)
- **Muammo Tavsifi:** 
  - Bemor profili "Eslatmalar" tabida, agar bemor bo'yicha hali hech qanday eslatma yozilmagan bo'lsa (ya'ni localStorage bo'sh bo'lsa), barcha bemorlarda bir xil "Penitsillinga allergiya" va "Dr. Shahobiddinning klinik tashxisi" degan test/demo eslatmalar ko'rinib qolar edi. Bu tibbiy maxfiylik va ma'lumotlar yaxlitligiga zid keladi.
- **Qanday tuzatildi:** 
  - `ExcelNotesView.jsx` dagi `notesList` boshlang'ich holatida, agar localStorage bo'sh bo'lsa, demo ma'lumotlar o'rniga bo'sh massiv (`[]`) qaytariladigan qilindi.
- **Qaytalamaslik choralari:** Hech qachon shaxsiy tibbiy ma'lumotlar yoki eslatmalar bo'limida default/fallback holatda demo ma'lumotlarni qoldirmang, bo'sh holatlar uchun `EmptyState` ko'rsating.

### 🦷 Implant Modali: Diametr, Uzunlik va Lot Raqamini Kiritish Majburiy Qilindi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ToothImplantModal.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/implants/ToothImplantModal.jsx)
- **Muammo Tavsifi:** 
  - Individual tish implant ma'lumotlarini kiritishda diametr, uzunlik va lot raqami kabi muhim pasport ma'lumotlarini kiritmasdan ham saqlash imkoniyati mavjud edi. Bu tibbiy hisobga olish standartlariga to'g'ri kelmas edi.
- **Qanday tuzatildi:** 
  - `ToothImplantModal.jsx` dagi `isValid` validatsiya o'zgaruvchisiga `diameter`, `length` va `lot_number` to'ldirilganligini tekshirish sharti qo'shildi.
  - Ushbu maydonlar to'ldirilmaguncha "Saqlash" tugmasi bloklanadi (disabled).
  - Foydalanuvchiga qulaylik uchun interfeysdagi ushbu uchta maydon yorlig'iga qizil yulduzcha `*` qo'shildi (`Diametr *`, `Uzunlik *`, `Lot # *`).
- **Qaytalamaslik choralari:** Implant pasportining asosiy xususiyatlari (firma, diametr, uzunlik va lot raqami) doimo majburiy maydonlar bo'lib qolishini ta'minlang.

### 🦷 Implant Modali: Individual Tish Bo'yicha Xizmat va Narx Tanlovi Olib Tashlandi
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ToothImplantModal.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/implants/ToothImplantModal.jsx)
- **Muammo Tavsifi:** 
  - Implantatsiya shaklida har bir tish uchun ochiladigan "XIZMAT VA IMPLANT MA'LUMOTLARI" modalida xizmat turi (amaliyot) va narx tanlash majburiydek ko'rinib turgan edi. Lekin jarayon faqatgina implantatsiya bilan bog'liq bo'lgani sababli individual tish uchun xizmat va narx tanlash ortiqcha bo'lib, foydalanuvchini chalg'itar edi.
- **Qanday tuzatildi:** 
  - Modal interfeysidan xizmat turini tanlash ("1. Hizmat turi (Amaliyot) *") va narx kiritish ("2. Xizmat Narxi (so'm) *") qismlari butunlay olib tashlandi.
  - Sarlavha ostidagi ma'lumot matni `Implant ma'lumotlari` deb o'zgartirildi.
  - Foydalanuvchi faqatgina implant tafsilotlarini (firmasi, brendi, diametr, uzunlik, lot #, suyak turi, torque, ISQ va izoh) kiritishi ta'minlandi.
  - Ma'lumotlarni saqlashda orqa fon mosligi uchun default `service_name: 'Implant'` va `price` default qiymatlari saqlab qolindi.
- **Qaytalamaslik choralari:** Tish odontogrammasi implant modallarini sodda va faqat implantatsiya texnik ma'lumotlariga yo'naltirilgan holda saqlang.

### 🎨 Qarzdorliklar Tafsiloti: Davolash Rejasi Xizmatlari Jami Summasida Chegirma Hisobga Olinishi va Tafsilotlari
- **Sana:** 2026-08-31
- **Tuzatilgan Fayllar:**
  - [`src/pages/Debts.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Debts.jsx)
- **Muammo Tavsifi:** 
  - Qarzdorliklar bo'limida har bir davolash rejasi ostidagi xizmatlar jadvalining "JAMI XIZMATLAR SUMMASI" qismida har doim chegirmasiz asl summa ko'rsatilar edi. Bemorda chegirma bo'lsa ham jami xizmatlar summasi chegirmasiz qiymatda turgani sababli foydalanuvchida chalkashlik yuzaga kelayotgan edi.
- **Qanday tuzatildi:** 
  - Davolash rejasida chegirma mavjudligini tekshiruvchi va hisoblovchi mantiq qo'shildi (`effectiveDiscountAmt > 0`).
  - Agar chegirma bo'lsa, footer qismida uchta alohida satr ko'rsatiladi:
    - **Chegirmasiz summa** (asl qiymat chizilgan holda, `line-through`)
    - **Chegirma** (foizi va summasi bilan qizil rangda)
    - **Jami (chegirma bilan)** (yakuniy to'lanadigan qiymat yashil rangda)
  - Agar chegirma bo'lmassa, faqat bitta standart "Jami xizmatlar summasi" satri ko'rsatiladi.
  - Barcha yozuvlar Uzbek, Rus va Ingliz tillarida lokalizatsiya qilindi.
- **Qaytalamaslik choralari:** Hisob-kitob jadvallari va kvitansiyalarda bemorga berilgan chegirmalarni doimo hisobga oling va alohida satrda ko'rsating.

### 🔒 Klinik Keyslar: Tibbiy Maxfiylik (KVKK/GDPR) Rozilik Checkboxi va Anonim Keys Tanlovi Joriy Etildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Cases.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Cases.jsx)
- **Muammo Tavsifi:** 
  - Yangi keys qo'shishda "Bemorni tanlash" majburiy bo'lsa-da interfeysda yulduzcha `*` yo'q edi va anonim keys yuklash imkoni berilmagan edi. Shuningdek, bemorning fotosuratlardan foydalanishga roziligi (KVKK/GDPR) bo'yicha huquqiy-tibbiy belgi yo'q edi.
- **Qanday tuzatildi:** 
  - "Bemorni tanlash" sarlavhasiga majburiy `*` indikatori va yoniga `+ anonim keys` tezkor tanlovi qo'shildi.
  - Formaning pastki qismiga maxsus **KVKK / GDPR foto-rozilik checkboxi** (`Bemorning foto-roziligi olindi (KVKK / GDPR)`) joylashtirildi.
  - Keys tafsiloti ko'rinishida `KVKK Rozilik` status nishoni ko'rsatildi.
- **Qaytalamaslik choralari:** Tibbiy fotosuratlar va media-kontentlarni boshqarishda maxfiylik qonunchiligi (KVKK/GDPR) va rozilik tekshiruvlarini doimo shaklga kiriting.

### 🛡️ Klinik Keyslar: Qaytarib Bo'lmaydigan Keys O'chirish Uchun Xavfsiz Tasdiqlash (Confirmation Dialog) Joriy Etildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Cases.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Cases.jsx)
- **Muammo Tavsifi:** 
  - Qizil "KEYSNI O'CHIRISH" tugmasi juda ko'zga tashlanadigan bo'lib, tasodifan bosilganda qimmatli klinik foto-materiallar va keyslar xavfsiz tasdiqlash dialogisiz yo'qotilishi xavfi mavjud edi.
- **Qanday tuzatildi:** 
  - Tugma neytral, xavfsiz ko'rinishga keltirildi. Bosilganda esa maxsus ogohlantiruvchi **Tasdiqlash oynasi** (`"Haqiqatan ham o'chirilsinmi? Ushbu foto-material va keys butunlay o'chiriladi"`) va `Bekor qilish` / `Ha, o'chirilsin` amallari bilan himoyalandi.
- **Qaytalamaslik choralari:** Barcha qaytarib bo'lmaydigan (destructive) media va klinik yozuvlarni o'chirishda doimo 2 bosqichli aniq tasdiqlash mexanizmidan foydalaning.

### 📝 Klinik Keyslar: Tavsif va Izoh Maydonlarida Marketing & Portfolio Foydali Ko'rsatmalari Qo'shildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Cases.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Cases.jsx)
- **Muammo Tavsifi:** 
  - Keys tafsilotida izoh bo'sh qolganda shunchaki "Izoh kiritilmagan" so'zi chiqib, klinika marketingi va ijtimoiy tarmoqlar uchun ushbu maydonning ahamiyati tushuntirilmagan edi.
- **Qanday tuzatildi:** 
  - Keys ko'rish oynasida agar izoh bo'sh bo'lsa, "💡 Tavsiya: Ijtimoiy tarmoqlar va marketingda foydalanish uchun davolash tafsilotlarini kiritish tavsiya etiladi" yo'riqnomasi ko'rsatildi.
  - Yangi keys qo'shish modalida izoh kiritish maydoniga "💡 SMM & Portfolio uchun tavsiya" va "Batafsil izoh bemorlarga ko'rsatish va ijtimoiy tarmoqlarda sifatli taqdimot qilishda yordam beradi" tushuntirishlari kiritildi.
- **Qaytalamaslik choralari:** Bo'sh qoldiriladigan ixtiyoriy maydonlarda foydalanuvchiga uning amaliy foydasini tushuntiruvchi yo'l-yo'riqlar bering.

### 📷 Klinik Keyslar: "Davolash Natijasi" Belgisi va AI Chalkashligi Bartaraf Etildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Cases.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Cases.jsx)
- **Muammo Tavsifi:** 
  - Keys kartalaridagi `✨ NATIJA` yulduzcha ikonkasi sun'iy intellekt (AI) orqali yaratilgan yoki o'zgartirilgan rasmdek noto'g'ri taassurot uyg'otar edi.
- **Qanday tuzatildi:** 
  - `Sparkles` (AI) yulduzcha belgisi olib tashlanib, klinik yakunlangan natijani bildiruvchi yashil indikator va **`Davolash Natijasi`** nishoni qo'yildi hamda `title="Davolashdan keyingi yakuniy klinik natija (Before/After)"` tushuntiruvchi tooltiplar bilan boyitildi.
  - Yangi keys qo'shish modalidagi "Keyin" rasmi yuklash maydoniga `CheckCircle2` yakunlangan natija belgisi o'rnatildi.
- **Qaytalamaslik choralari:** AI bo'lmagan joylarda `Sparkles` ikonkalarini ishlatmang, foydalanuvchida noto'g'ri tushuncha uyg'otmaslik uchun klinik natija belgilaridan foydalaning.

### ⏱️ Bildirishnomalar (Toaster): Toast Xabarlari Ko'rinish Davomiyligi va Animatsiyasi Optimallashtirildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/App.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/App.jsx)
  - [`src/pages/ImplantDetail.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/ImplantDetail.jsx)
- **Muammo Tavsifi:** 
  - Amaliyot qo'shilganda ("Xizmat muvaffaqiyatli qo'shildi!") va boshqa amallarda toast bildirishnomalari ekranda haddan tashqari uzoq vaqt qolib ketishi yoki modal yopilishi bilan sinxron bo'lmasligi kuzatilayotgan edi.
- **Qanday tuzatildi:** 
  - Global `Toaster` konteyneri `duration={3000}` va `expand={false}` parametrlari bilan optimal 3 soniyalik vaqtga sozlandi.
  - `ImplantDetail.jsx` da modal yopilishi va toast chaqirilishi sinxronlashtirilib, `duration: 2500` bilan tezkor, yengil ko'p tilli xabarnomalar berildi.
- **Qaytalamaslik choralari:** Toast bildirishnomalarining standart davomiyligini 2.5-3 soniya oralig'ida saqlang, foydalanuvchi interfeysini to'sib qolishiga yo'l qo'ymang.

### 🔤 Implant Pasporti: Sarlavha Uslubi (Title Case / Upper Case) Yagona Tizim Standartiga Keltirildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/ImplantDetail.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/ImplantDetail.jsx)
- **Muammo Tavsifi:** 
  - Bitta sahifaning o'zida ba'zi sarlavhalar to'liq katta harflarda (`IMPLANT PASPORTI — TEXNIK PARAMETRLAR`), boshqalari esa Title Case (`Yangi Xizmat & Amaliyot Qo'shish`) formatida chiqib, dizayn tizimi izchilligini buzayotgan edi.
- **Qanday tuzatildi:** 
  - Barcha sarlavhalardan noo'rin `uppercase` sinflari olib tashlanib, CRM standartidagi zamonaviy va xushbichim **Title Case** (`Implant Pasporti — Texnik Parametrlar`, `Xizmatlar & Amaliyotlar Reyestri`, `Amaliyot Tarixi & Audit Log`) uslubiga birxillashtirildi.
- **Qaytalamaslik choralari:** UI bloklari va modallar sarlavhalarini umumiy CRM shrift registri qoidalariga rioya qilgan holda bir xil formatlang.

### 🦷 Implant Pasporti: O'lchanmagan Diagnostik Parametrlar (Torque, ISQ, Diametr) Va Majburiy/Ixtiyoriy Qoidalar Standartlashtirildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/ImplantDetail.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/ImplantDetail.jsx)
- **Muammo Tavsifi:** 
  - Implant pasportida va barqarorlik kartalarida torque, ISQ, o'lchamlar o'lchanmagan hollarda shunchaki quruq `—` belgisi chiqib, xuddi tizimda ma'lumot yo'qolgan yoki xato yuz bergan kabi ko'rinar edi.
- **Qanday tuzatildi:** 
  - Quruq `—` nishonlari o'rniga aniq holat matnlari (`O'lchanmagan`, `Kiritilmagan`, `(Ixtiyoriy/Qo'shimcha)`) o'rnatildi.
  - Tab 2 dagi barqarorlik kartalarida `O'lchanmagan` ko'rsatkichlar uchun shifokor 1 bosish bilan qiymat kiritishi mumkin bo'lgan **`+ Kiritish`** tezkor amali qo'shildi.
  - Asosiy pasport parametrlari (Majburiy) va Jarrohlik/Diagnostik o'lchovlari (Ixtiyoriy) vizual aniq ajratildi.
- **Qaytalamaslik choralari:** Tibbiy-klinik o'lchovlarda bo'sh `—` o'rniga o'lchanmaganligini ifodalovchi semantik nishon va tezkor to'ldirish CTA tugmasidan foydalaning.

### 🎨 Qarzdorliklar Tafsiloti: Modal Sarlavhasi Tizim Standartiga Keltirildi va "Rejalashtirilgan" Terminologiyasi Birxillashtirildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Debts.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Debts.jsx)
- **Muammo Tavsifi:** 
  - 1. Qarz tafsilotlari modali sarlavhasi qora/qorong'i (`bg-slate-900`) bo'lib, butun tizimdagi oq/yorug' modal dizayn qoidalaridan ajralib qolgan edi.
  - 2. Xizmatlar ro'yxatidagi bajarilmagan xizmatlar holati qisqartirilgan `"REJADA"` shaklida va sariq rangda chiqib, tizimdagi standart `"REJALASHTIRILGAN"` (ko'k nishon) atamasiga mos kelmas edi.
- **Qanday tuzatildi:** 
  - Modal sarlavhasi oq, zamonaviy firuza aksentli va aniq nishonli (`bg-white border-b`) standart uslubga o'tkazildi.
  - Xizmatlar holatidagi `"REJADA"` so'zi to'liq standart **`REJALASHTIRILGAN`** (rus tilida `Запланировано`, ko'k fon va ko'k matn `bg-blue-50 text-blue-700 border-blue-200`) ga almashtirildi.
- **Qaytalamaslik choralari:** Modallar dizayni va holat nomlarini CRM bo'ylab yagona terminologiya va ranglar palitasida saqlang.

### 📊 Qarzdorliklar Paneli: 0% To'lov Ulushi Uchun Nozik Qizil Ogohlantiruvchi Ko'rsatkich Joriy Etildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Debts.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Debts.jsx)
- **Muammo Tavsifi:** 
  - Qarz olib, lekin hali hech qanday to'lov qilmagan bemorlarda (To'langan: 0 UZS, Yopildi: 0%) progress bar butunlay bo'sh ko'rinib, boshqa yashil progress barlar bilan solishtirganda "nosozlik/render xatosi" taassurotini uyg'otar edi.
- **Qanday tuzatildi:** 
  - `share === 0` (0% to'lov) holati uchun progress bar konteyneri nozik qizil fon (`bg-rose-100 border-rose-200`) va boshlang'ich qizil nuqta/chiziq (`bg-rose-500`) bilan ta'minlandi.
  - Foiz matni ham to'lanmagan qarz ekanligini bildirish uchun to'q qizil rangda (`text-rose-600 font-black`) ajratildi.
- **Qaytalamaslik choralari:** 0% ko'rsatkichlarda element butunlay g'oyib bo'lib qolmasligi uchun semantik ogohlantiruvchi vizual indikatorlardan foydalaning.

### ⏱️ Recall Modallari: Tezkor Muolaja Chiplari, Moslashuvchan Oraliqlar va SMS Fallback Joriy Etildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/RecallSystem.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/RecallSystem.jsx)
- **Muammo Tavsifi:** 
  - 1. "Davolash turi" maydoni bo'sh qolganda xabar matni noaniq edi.
  - 2. "Saqlash va Yopish" tugmasi nomuvofiq edi.
  - 3. Eslatma oraliqlari faqat 2 ta bilan cheklangan edi.
  - 4. Telegram ulanmagan bemorlar uchun SMS zaxiraga (fallback) o'tish sozlamasi interfeysda ko'rinmas edi.
- **Qanday tuzatildi:** 
  - "Davolash turi" maydoni ostiga tezkor tanlash chiplari (`Profilaktik ko'rik`, `Tish tozalash`, `Plomba nazorati`, `Breket tekshiruvi`, `Implant nazorati`) qo'shildi va bo'sh qolganda avtomatik default ko'rsatilishi belgilandi.
  - Eslatma oraliqlari 4 ta moslashuvchan variantga kengaytirildi (`3 kun oldin`, `1 kun oldin`, `2 soat oldin`, `Qabul kuni ertalab 08:00`).
  - Telegram yo'q bo'lsa avtomatik SMS zaxiraga o'tuvchi **`SMS Fallback`** sozlamasi va smart xabar kanali selektori o'rnatildi.
  - Tugma nomi standart **`Saqlash`** ga keltirildi va "Bekor qilish" tugmasi qo'shildi.
- **Qaytalamaslik choralari:** Xabar yuborish kanallarida doimo fallback variantlarni taqdim eting va modal tugmalarini standartlashtiring.

### 🔔 Eslatmalar & Recall: Holat Dropdown Render Xatosi, Muhimlik Ranglari va Avto-Qoidalar Tugmasi Mukammallashtirildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/RecallSystem.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/RecallSystem.jsx)
  - [`src/i18n/translations/uz.json`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/i18n/translations/uz.json)
- **Muammo Tavsifi:** 
  - 1. "HOLAT" ustunidagi dropdown selektorda bosh harf/kichik harf (`Pending` vs `pending`) nomuvofiqligi sababli 1-qator bo'sh sariq ramka bo'lib qolgan edi.
  - 2. "DAVOLASH TURI / IZOH" ustunida `fdsfds`, `sdfsdfsdf` kabi demo/test matnlari to'g'ridan-to'g'ri chiqib qolayotgan edi.
  - 3. "MUHIMLIK" ustunidagi darajalar bir xil va rang bilan ajratilmagan edi.
  - 4. Filtr chiplaridagi `0` qiymatlar faol yozuvlar kabi yorqin edi.
  - 5. Muhim bo'lgan "Sozlamalar" (Avtomatik recall qoidalari) tugmasi kam e'tibor tortadigan ko'rinishda edi.
- **Qanday tuzatildi:** 
  - `normalizeRecallStatus` funksiyasi kiritildi, SelectValue ga doimo to'g'ri nishon matni ulandi (bo'sh holat yo'qotildi).
  - Test matnlari filtrlanib, toza tibbiy ko'rik matnlariga almashtirildi.
  - Muhimlik darajalariga aniq ranglar berildi: `Dolzarb / Muddati o'tgan` (Qizil/Pushti), `Yuqori` (Sariq/To'q sariq), `O'rta` (Ko'k), `Past` (Neytral kulrang).
  - 0 ta qiymatli filtr chiplari xiralashtirildi, faol chiplar ajratildi.
  - Sarlavhadagi "Sozlamalar" tugmasi **`Avto-qoidalar & Sozlamalar`** (`Auto Rules & Settings`) deb nomlanib, firuza rangli sozlamalar belgisi bilan ko'zga tashlanadigan qilindi.
- **Qaytalamaslik choralari:** Radix UI Select qiymatlarini har doim normalizatsiya qiling va fallback matn berishni unutmang.

### 🎯 Davolash Rejalari Modal Tugmalari Ierarxiyasi, Tishlar Ustuni va Bo'lim Nishoni Standartlashtirildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/TreatmentPlans.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/TreatmentPlans.jsx)
  - [`src/i18n/translations/uz.json`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/i18n/translations/uz.json)
- **Muammo Tavsifi:** 
  - 1. Tafsilotlar modalida "Yopish" va "Rejani tahrirlash" tugmalari teng vizual og'irlikda edi.
  - 2. Jadvalda tishga bog'liq bo'lmagan rejalar qatorida "TISHLAR" ustunida noaniq bo'sh joy qolib ketgan edi.
  - 3. Sarlavhadagi "TIBBIY REJALAR & TAHLILLAR" nishoni hisobotlar bo'limi bilan chegarani noaniq qilib qo'ygan edi.
- **Qanday tuzatildi:** 
  - **Tugmalar Ierarxiyasi:** "Rejani tahrirlash" tugmasi asosiy faol CTA (yashil-firuza rang, soya, yorqin oq matn) sifatida ajratildi, "Yopish" esa ikkilamchi oq/kulrang konturli tugmaga o'tkazildi.
  - **Tishlar Ustuni:** Tishga bog'liq bo'lmagan umumiy rejalar uchun chiroyli **`Umumiy`** nishoni qo'yildi.
  - **Bo'lim Nishoni:** Sarlavhadagi tushunarsiz "tahlillar" so'zi olib tashlanib, aniq **`• DAVOLASH REJALARI: {count} TA REJA`** ko'rinishiga o'tkazildi.
- **Qaytalamaslik choralari:** Doimo asosiy amal (CTA) va passiv amallar orasida vizual ierarxiyani saqlang, bo'sh kataklar uchun semantik nishonlar bering.

### 🔄 Davolash Rejasi Xizmatlari Bajarilishi va Holat Avto-Sinxronizatsiyasi Vizual Aniqlandi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/TreatmentPlans.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/TreatmentPlans.jsx)
- **Muammo Tavsifi:** 
  - Davolash rejasida xizmatlar bajarilishi (checkbox) bilan yuqoridagi "REJA HOLATI" o'rtasidagi avtomatik bog'liqlik foydalanuvchiga interfeysda aniq ko'rinmas edi.
- **Qanday tuzatildi:** 
  - Reja tafsilotlari oynasida "Avto-sinxron" yashil nishoni va progress-bar ostida dinamik tushuntirish xabarlari joylashtirildi:
    - 0% bo'lganda: `Quyidagi xizmatlarni bajarganingiz sari reja holati avtomatik sinxronlashadi`
    - >0% bo'lganda: `Reja jarayonda — barcha xizmatlar belgilanganda avtomatik «Yakunlangan»ga o'tadi`
    - 100% bo'lganda: `✓ Barcha xizmatlar bajarildi — reja avtomatik «Yakunlangan» holatiga o'tkazildi`
  - Barcha xizmatlar bajarilgan paytda toast orqali ham darhol holat yangilanganligi haqida xabar beriladi.
- **Qaytalamaslik choralari:** Avtomatik o'zgaradigan mantiqiy jarayonlar haqida foydalanuvchiga doimo interfeysda yaqqol vizual izoh va ko'rsatmalar taqdim eting.

### 🛡️ Davolash Rejalari Holatini Tasodifiy O'zgarishlardan Himoyalovchi Tasdiqlash Dialogi Joriy Etildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/TreatmentPlans.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/TreatmentPlans.jsx)
- **Muammo Tavsifi:** 
  - Davolash rejalari jadvalidagi "HOLAT" ustunida har bir qatorda to'g'ridan-to'g'ri dropdown selektor joylashgan edi. Tasodifan yoki noto'g'ri bosilganda status hech qanday ogohlantirishsiz darhol bazada o'zgarib ketish xavfi bor edi.
- **Qanday tuzatildi:** 
  - Holat o'zgartirilganda ochiladigan maxsus xavfsizlik dialogi (`Status Change Confirmation Dialog`) joriy etildi.
  - Dialogda bemor ismi, reja nomi va holatning qaysi statusdan qaysi yangi statusga o'tayotgani (masalan: `Rejalashtirilgan` $\rightarrow$ `Yakunlangan`) rangli nishonlar bilan ko'rsatiladi.
  - Foydalanuvchi "Tasdiqlash" tugmasini bosmaguncha status o'zgarmaydi, "Bekor qilish" bosilganda oldingi holat o'zgarishsiz saqlanadi.
  - Shuningdek, ichki texnik kalit so'z bo'lgan `(Wizard)` matni foydalanuvchi interfeysidan to'liq olib tashlandi (`Rejani tahrirlash`).
- **Qaytalamaslik choralari:** Muhim operatsiyalarda (holat o'zgartirish, o'chirish) tasodifiy xatoliklarni oldini olish uchun doimo tasdiqlash dialogidan foydalaning.

### 👨‍⚕️ Shifokorlar Reytingi Jadvalida Birliklar Izchilligi ("ta") va Nol Qiymatlarning Vizual Ajratilishi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Reports.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Reports.jsx)
- **Muammo Tavsifi:** 
  - Hisobotlar jadvalida bemorlar soni uchun "nafar" (masalan "8 nafar"), qabullar uchun "ta" ("10 ta") ishlatilib, bir jadvalda aralash birliklar uchragan. Shuningdek, faoliyati 0 bo'lgan shifokorlarning 0 qiymatlari faol shifokorlar kabi yorqin fon va ranglarda chiqib, vizual ravshanlikni pasaytirgan edi.
- **Qanday tuzatildi:** 
  - Barcha hisob-kitob ustunlarida yagona standart **`ta`** birligi o'rnatildi (`8 ta`, `10 ta`, `4 ta`).
  - Nol qiymatli kataklar (`0 ta`, `0 (0%)`, `0 UZS`, `0%`) nozik xira kulrang rangda ko'rsatilib, faol shifokorlar natijalari darhol ko'zga tashlanadigan qilindi.
  - Saralash algoritmidagi tie-breaker mantiqi takomillashtirilib, teng ko'rsatkichlarda faol shifokorlar avtomatik yuqori o'ringa qo'yildi.
- **Qaytalamaslik choralari:** Jadvallarda bitta hisob birligini (ta) izchil qo'llang va 0 qiymatli ma'lumotlarni faol ma'lumotlardan vizual ajrating.

### 📈 Hisobotlar Sahifasida Moliyaviy Diagramma Y-O'qi ("0000000") va Tooltip Formatlanishi To'g'rilandi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Reports.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Reports.jsx)
  - [`src/pages/MobileReports.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/MobileReports.jsx)
- **Muammo Tavsifi:** 
  - Hisobotlar sahifasida "Oylik Kirim va Chiqim Dinamikasi" diagrammasida Y-o'qi qiymatlari "0000000" deb ko'rinib qolgan edi. Bu `margin.left: -10` va `tickFormatter` mavjud emasligi sababli 60,000,000 kabi katta sonlarning boshidagi raqami qirqilib ketgani va `CustomTooltip` chaqiruvida xatolik bo'lgani tufayli yuzaga kelgan.
- **Qanday tuzatildi:** 
  - `formatChartYAxis` funksiyasi qo'shilib, Y-o'qi sonlari ixcham va tushunarli formatga o'tkazildi (masalan: `60 mln`, `40 mln`, `20 mln`, `0`).
  - Y-o'qi uchun yetarli en (`width={65}`) va xavfsiz chetki oraliq (`margin.left: 10`) berildi.
  - Diagrammaga ustunlar ustiga borganda summalarni to'liq ko'rsatuvchi stilga ega interaktiv `Tooltip` o'rnatildi (`Kirim: 61 720 000 UZS`, `Chiqim: 2 100 000 UZS`).
- **Qaytalamaslik choralari:** Recharts diagrammalarida doimo `YAxis` ga `tickFormatter` va `width` bering, margin left ni manfiy qilmang.

### 🏷️ Ombor Sahifasida "Sklad" So'zi Toza O'zbekcha "Ombor" So'ziga Almashtirildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Inventory.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Inventory.jsx)
  - [`src/i18n/translations/uz.json`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/i18n/translations/uz.json)
- **Muammo Tavsifi:** 
  - Ombor sahifasida sarlavha yonidagi nishonda ruscha "Sklad" so'zi aralashib "SKLAD VA MATERIALLAR 3 YOZUVLAR" shaklida chiqayotgan edi.
- **Qanday tuzatildi:** 
  - `uz.json` va `Inventory.jsx` dagi barcha joylarda toza o'zbek adabiy tiliga mos ravishda **`OMBOR VA MATERIALLAR: {count} TA MAHSULOT`** ko'rinishiga o'tkazildi.
- **Qaytalamaslik choralari:** O'zbek tili interfeysida ruscha "Sklad" so'zi o'rniga doimo o'zbekcha "Ombor" so'zini qo'llang.

### 🔤 Modal Sarlavhalari Uslubiy Izchilligi (Title Case Standarti) Ta'minlandi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Inventory.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Inventory.jsx)
  - [`src/pages/Services.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Services.jsx)
- **Muammo Tavsifi:** 
  - Ombor bo'limidagi yangi kategoriya modali sarlavhasi to'liq katta harflar bilan ("YANGI BO'LIM (KATEGORIYA) YARATISH"), Xizmatlar bo'limida esa kichik/Title Case formatida yozilgan bo'lib, dizayn tizimida uslubiy nomuvofiqlik bor edi.
- **Qanday tuzatildi:** 
  - Ikkala bo'limda ham `uppercase` klasslari olib tashlanib, yagona toza Title Case formatiga o'tkazildi:
    - **Yangi bo'lim qo'shish**
    - **Yangi mahsulot / Mahsulotni tahrirlash**
    - **Yangi xizmat qo'shish / Xizmatni tahrirlash**
- **Qaytalamaslik choralari:** Butun ilova bo'ylab modal sarlavhalarini bitta izchil uslubda (Title Case) saqlang va agressiv uppercase transformatsiyalardan saqlaning.

### 🏷️ Ombor Bo'limida Kategoriya Chiplari Saralanishi va Bo'sh Kategoriyalar Vizual Ajratilishi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Inventory.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Inventory.jsx)
- **Muammo Tavsifi:** 
  - Ombor sahifasida 10 dan ortiq kategoriyaning aksariyati bo'sh ("0") bo'lib, ular material mavjud bo'lgan faol kategoriyalar bilan bir xil to'q/ajralib turuvchi ko'rinishda edi va foydalanuvchiga chalkashlik tug'dirardi.
- **Qanday tuzatildi:** 
  - Materiali bor faol bo'limlar avtomatik birinchi o'ringa (`count > 0` birinchi) saralanadi.
  - Faol kategoriyalar yorqin oq/firuza nishon bilan, bo'sh kategoriyalar (`0`) esa xiralashtirilgan, nozik uzuq-chiziqli (`border-dashed opacity-60`) holatda ko'rsatiladi.
  - Shuningdek, bo'sh bo'limlarni bir bosishda butunlay yashirish/ochish imkonini beruvchi `Bo'shlarni yashirish (0)` tugmasi qo'shildi.
- **Qaytalamaslik choralari:** Ko'p sonli filtr chiplari mavjud bo'lganda ma'lumoti borlarini oldinga chiqaring va bo'shlarini xira yoki guruhlangan holda ko'rsating.

### 📦 Ombor (Inventory) da "Miqdor / Birlik" Ustuni va O'lchov Birligi Standartlashtirildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Inventory.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Inventory.jsx)
  - [`src/pages/MobileInventoryV2.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/MobileInventoryV2.jsx)
- **Muammo Tavsifi:** 
  - "Yangi mahsulot" modalida "Birlik turi" ixtiyoriy matnli input bo'lgani sababli foydalanuvchilar tasodifan "gdfgdf" yoki "1" kabi raqam/harflarni kiritgan va bu jadvalda "9 gdfgdf" yoki "9 1" shaklida miqdor bilan aralashib noo'rin chiqayotgan edi.
- **Qanday tuzatildi:** 
  - Modal formadagi erkin matnli maydon o'rniga stomatologiya va tibbiyot standart o'lchov birliklari dropdown selektori (`dona`, `quti`, `flakon`, `ampula`, `to'plam`, `gramm`, `ml`, `pachka`, `rulon`, `dastak`) o'rnatildi.
  - `formatItemUnit` yordamida har qanday son yoki noto'g'ri stringlar avtomatik `dona` ga tozalanadi.
  - Jadvaldagi "MIQDOR / BIRLIK" va "MIN. ZAXIRA" kataklarida son va birlik chiroyli ajratilgan kartochka ko'rinishiga keltirildi.
- **Qaytalamaslik choralari:** O'lchov birliklarini erkin matn sifatida qoldirmasdan, aniq tipdagi tanlov selektorlari orqali kiritishni ta'minlang.

### ✍️ Xizmat Kategoriyasi Tipografiyasi Standartlashtirildi ("TERAPIYA (ENDO + PLOMBA)")
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Services.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Services.jsx)
  - [`src/api/base44Client.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/api/base44Client.jsx)
  - [`src/utils/seedData.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/utils/seedData.jsx)
  - [`src/components/treatments/TreatmentPlanModal.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/treatments/TreatmentPlanModal.jsx)
  - [`src/components/patients/NewPatientFlow.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/patients/NewPatientFlow.jsx)
  - [`src/pages/MobileServicesV2.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/MobileServicesV2.jsx)
  - [`src/pages/MobileTreatmentPlansV2.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/MobileTreatmentPlansV2.jsx)
  - [`src/i18n/translations/uz.json`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/i18n/translations/uz.json), [`ru.json`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/i18n/translations/ru.json), [`en.json`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/i18n/translations/en.json)
- **Muammo Tavsifi:** 
  - `TERAPIYA( ENDO +PLOMBA)` kabi kategoriya nomida qavs ochilishida bo'shliq yetishmasligi va `+` belgisi atrofida oraliqlar noto'g'ri bo'lgan.
- **Qanday tuzatildi:** 
  - Barcha joylarda yagona toza tipografik ko'rinishga (`TERAPIYA (ENDO + PLOMBA)`) o'tkazildi.
  - Eski ma'lumotlar bilan to'liq orqaga moslik (backward compatibility) uchun normalizatorlar va xaritalar qo'llab-quvvatlandi.
- **Qaytalamaslik choralari:** Kategoriya va xizmat nomlarida tipografik bo'shliqlarni standart qoidalarga mos tuting.

### 📑 Xizmatlar Bo'limida Chap Kategoriya Paneli Kengaytirildi va Nomlar Kesilishi Tuzatildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Services.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Services.jsx)
- **Muammo Tavsifi:** 
  - Xizmatlar sahifasidagi chap kategoriyalar paneli tor bo'lgani (`w-64`) sababli "ESTETIK STOMATOLOGI...", "BOLALAR STOMATOLOG..." kabi uzun nomlar qisqarib/kesilib (truncated) qolayotgan edi.
- **Qanday tuzatildi:** 
  - Chap panel eni `w-full lg:w-72 xl:w-80` gacha kengaytirildi.
  - `truncate` o'rniga tabiiy to'liq matn (`break-words leading-snug text-xs`) o'rnatildi va `title={cat}` tooltip qo'shildi.
  - Har bir kategoriya tugmachasi yoniga o'sha bo'limdagi xizmatlar soni nishoni (masalan `12`, `4`) qo'shildi.
- **Qaytalamaslik choralari:** Katalog va filtr panellarida uzun nomlar kesilmasligi uchun yetarli en va so'zlarning to'liq ko'rinishini ta'minlang.

### 🦷 "Yangi Xizmat Qo'shish" Modalida Ortiqcha "Minimal Narx" Maydoni Olib Tashlandi va Tezkor Shablonlar Qo'shildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Services.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Services.jsx)
- **Muammo Tavsifi:** 
  - Yangi xizmat qo'shish modalida "Minimal narx (chegirma chegarasi)" ortiqcha maydoni bor edi.
  - "Davomiyligi (min) (min)" yorlig'ida takroriy `(min)` yozuvi chiqib qolgan edi.
  - Yangi xizmat ochilganda barcha maydonlar bo'sh bo'lib, saqlash tugmasi noaniq o'chirilgan (disabled) holatda turardi.
- **Qanday tuzatildi:** 
  - "Minimal narx" maydoni butunlay olib tashlandi, uning o'rniga "Asosiy narx" va "Davomiyligi" ixcham yonma-yon qilib joylashtirildi.
  - `DAVOMIYLIGI (MIN)` yorlig'idagi takrorlanish to'g'rilandi.
  - Xizmat nomi ostiga stomatologiyada eng ko'p ishlatiladigan xizmatlarning tezkor 1-bosish shablonlari (`Tish tozalash`, `Fotopolimer plomba`, `Tish sug'urish`, `Metallokeramika`, `Rentgen`) qo'shildi.
  - Saqlash tugmasi ostiga to'ldirish holatini ko'rsatuvchi yorliq va faol bo'lganda yorqin firuza rangli indikator ulandi.
- **Qaytalamaslik choralari:** Ishlatilmaydigan keraksiz maydonlarni formadan olib tashlang va foydalanuvchiga 1-click tezkor shablonlar bering.

### 📑 Moliyaviy Hujjatlarda (Maosh Vedomosti, Kvitansiya) Sana va Davr Formatlari Standartlashtirildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Payroll.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Payroll.jsx)
- **Muammo Tavsifi:** 
  - Maosh to'lov vedomosti chop etishda "Davr: Avgust 2026" deb noaniq formatda, chop etish sanasi esa "2026-08-30" ISO formatida chiqib, tizimdagi "01.08.2026 — 31.08.2026" raqamli standarti bilan nomuvofiq edi.
- **Qanday tuzatildi:** 
  - Vedomost bosh qismidagi Davr va Sana formati yagona toza standartga keltirildi:
    - **Davr:** `01.08.2026 — 31.08.2026 (Avgust 2026)`
    - **Chop etilgan:** `30.08.2026, 22:43` (aniq vaqt bilan)
  - Oy tanlagichida ham oylar raqamli kodlari bilan birga ko'rinadigan qilindi: `Avgust 2026 (08.2026)`.
- **Qaytalamaslik choralari:** Rasmiy chop etiladigan hujjatlarda oraliq muddatlarni boshlanish va tugash sanasi (`DD.MM.YYYY — DD.MM.YYYY`) bilan bitta standart formatda ko'rsating.

### 📊 Maoshlar Jadvalida "Komissiya %" Alohida Ustun Sifatida Ajratildi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Payroll.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Payroll.jsx)
  - [`src/i18n/translations/uz.json`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/i18n/translations/uz.json)
- **Muammo Tavsifi:** 
  - `/payroll` sahifasida shifokorlarning foiz stavkalari ("40%", "50%") alohida ustun sarlavhasisiz to'g'ridan-to'g'ri ism yoniga tiqilib joylashtirilgan edi.
- **Qanday tuzatildi:** 
  - Shifokor F.I.SH katagi tozalanib (faqat rasm, ism va mutaxassislik qoldirildi), uning yoniga alohida **"KOMISSIYA %"** ustuni ochildi.
  - Ustunda foiz stavkalari yashil stilistik nishonda (`40%`, `50%`) yoki qat'iy oyliklar binafsha nishonda (`Oylik`) chiroyli markazlashtirilib chiqarildi.
  - Ustun bo'yicha saralash (sort) imkoniyati ham to'liq ulandi.
- **Qaytalamaslik choralari:** Asosiy hisob ko'rsatkichlarini boshqa matnlar yoniga tiqmasdan, doimo aniq sarlavhali jadval ustuniga ajrating.

### 🏷️ Xarajatlar Sahifasida "Arxiv" Tugmasiga Tushuntirish Tooltipi va Sana Formati Muvofiqlashtirilishi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Expenses.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Expenses.jsx)
- **Muammo Tavsifi:** 
  - "Arxiv (1)" tugmasi nima vazifa bajarishi va nima uchun bo'limlar arxivlanganini bilish uchun alohida modal ochish kerak edi, joyida tushuntirish yo'q edi.
  - Oy tanlash filtridagi nomlanish (`Avgust 2026`) va jadvaldagi raqamli sana (`30.08.2026`) orasida format nomuvofiqligi mavjud edi.
- **Qanday tuzatildi:** 
  - "Arxiv (X)" tugmasiga zamonaviy suzuvchi tushuntirish kartasi (Tooltip) qo'shildi: *"Ushbu X ta kategoriya xarajatlar ro'yxatidan vaqtincha yashirilgan. Bosish orqali ularni ko'rishingiz yoki qayta faollashtirishingiz mumkin."*
  - Oy tanlagichida sana formati raqamli format bilan uyg'unlashtirildi: `Avgust 2026 (08.2026)` (ruscha va inglizcha lokalizatsiya bilan birga).
- **Qaytalamaslik choralari:** Foydalanuvchi tushunishi qiyin bo'lgan yordamchi funksiyalar (arxiv, konfiguratsiya) ustiga har doim tushunarli hover tooltip qo'shing.

### 📊 Xarajatlar Sahifasida Bo'sh (0 Xarajatli) Kategoriyalar Vizual Ajratilishi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Expenses.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Expenses.jsx)
- **Muammo Tavsifi:** 
  - `/expenses` sahifasida xarajat kiritilmagan (0 so'm) kategoriyalar faol xarajatli bo'limlar bilan bir xil yorqin rangda ko'rinib, qaysi bo'limda xarajat bor-yo'qligi darhol ajralmas edi.
- **Qanday tuzatildi:** 
  - **Xarajat mavjud bo'lgan kategoriyalar**: O'zining to'liq yorqin pastel rangida, oq nishonli ikonka, qora/rangli shrift va foiz indikatori bilan ko'rinadi.
  - **Bo'sh (0 xarajatli) kategoriyalar**: Muted/kulrang xira tusga (`bg-slate-50/70 text-slate-500 border-slate-200/70`) o'tkazildi, "0" yoniga kichik `"Bo'sh"` nishoni qo'shildi.
- **Qaytalamaslik choralari:** Statistik dashboard va kartalarda 0 qiymatli bo'sh elementlarni doimo faol elementlardan vizual ajratib ko'rsating.

### 💵 Bemor Tanlanganda To'lov Summasining Avtomatik Qarzga To'lib Qolishi (Auto-fill Bekor Qilindi)
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Payments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Payments.jsx)
- **Muammo Tavsifi:** 
  - Yangi to'lov qo'shish modalida bemor tanlanishi bilanoq "TO'LOV SUMMASI" maydoniga avtomatik ravishda uning butun qarzi (masalan, 6 060 000 UZS) yozilib qolayotgan edi. Natijada foydalanuvchi qarz summasini xohlasa kiritishi kerak bo'lgan "Qarz summasini kiritish" tugmasi yo'qolib ketardi.
- **Sababi:** 
  - `Payments.jsx` faylida `fetchRealDebt` ichida `if (prev.amount === '' || prev.amount === 0) return { ...prev, amount: realDebt };` avtomatik to'ldirish kodi bor edi.
- **Qanday tuzatildi:** 
  - Ushbu avtomatik to'ldirish olib tashlandi.
  - Endi bemor tanlanganda "TO'LOV SUMMASI" 0 holatida qoladi, pastda "BEMOR QARZI" va uning yonida yashil **"QARZ SUMMASINI KIRITISH"** tugmasi aniq ko'rinib turadi.
  - Foydalanuvchi tugmani o'zi bosgandagina to'lov summasi qarz miqdoriga to'ladi.
- **Qaytalamaslik choralari:** Moliyaviy summalarni foydalanuvchi xohishisiz avtomatik inputga yozib qo'ymang, har doim CTA tugma orqali ixtiyoriy kiritish imkonini bering.

### 🐞 Bemor Profilida Implantlar Bo'limi "EmptyState is not defined" Xatoligi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/ExcelImplantsView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/patients/ExcelImplantsView.jsx)
- **Muammo Tavsifi:** 
  - Bemor profilida "Implantlar" bo'limiga o'tganda "SAHIFA XATOSI: EmptyState is not defined" xatosi chiqib qolgan edi.
- **Sababi:** 
  - `ExcelImplantsView.jsx` faylida implantlar topilmagandagi EmptyState komponenti ishlatilgan, ammo tepasida `import EmptyState from '../ui/EmptyState';` importi qolib ketgan edi.
- **Qanday tuzatildi:** 
  - Fayl boshiga `import EmptyState from '../ui/EmptyState';` qo'shildi.
- **Qaytalamaslik choralari:** UI komponentlarini chaqirayotganda barcha ishlatilgan JSX komponentlar fayl boshida to'g'ri import qilinganligini tekshiring.

### 🐞 To'lovlar Sahifasida "language is not defined" Xatoligi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Payments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Payments.jsx)
- **Muammo Tavsifi:** 
  - `/payments` sahifasida qizil ekran "SAHIFA XATOSI: language is not defined" xatosi paydo bo'ldi.
- **Sababi:** 
  - `Payments.jsx` komponenti boshida `const { t } = useTranslation();` orqali faqat `t` olingan, lekin ichki funksiyalarda `language` o'zgaruvchisi chaqirilgan edi.
- **Qanday tuzatildi:** 
  - `const { t, language } = useTranslation();` ga almashtirildi va to'lovlar sahifasi to'liq tiklandi.
- **Qaytalamaslik choralari:** `useTranslation()` chaqirilgan har qanday komponentda agar tilga qarab lokalizatsiya qiluvchi funksiyalar (masalan, `getServiceStatusLabel(..., language)`) ishlatilsa, doimo `language` ham dekonstruktsiya qilinishini tekshiring.

### 👤 Bemor Tanlash Maydonida Tanlangan va Qidiruv Holati Farqlanmasligi (Placeholder / Active State)
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/PatientSelect.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/patients/PatientSelect.jsx)
- **Muammo Tavsifi:** 
  - Bemor tanlash maydonida foydalanuvchi ismni yozayotganda (hali ro'yxatdan tanlab tasdiqlamagan holatda) matn xuddi tasdiqlanganidek to'q qora rangda ko'rinib, bemor tanlangan yoki tanlanmaganini aniqlash qiyin edi.
- **Qanday tuzatildi:** 
  - **Bemor ro'yxatdan tanlanganda (tasdiqlangan holat)**: Maydon fon rangi och yashil tusga o'tadi (`bg-emerald-50/40 border-emerald-300 ring-1 ring-emerald-400/30 font-extrabold text-slate-900`), o'ng tomonda yashil tasdiq belgisi (`✓`) hamda tanlovni bekor qilish uchun `✕` tugmasi paydo bo'ladi.
  - **Foydalanuvchi qidirayotganda (hali tanlanmagan holat)**: Matn standart qidiruv matni rangida (`text-slate-700 font-medium bg-slate-50`), placeholder esa `placeholder:text-slate-400` rangida aniq farqlanadi.
- **Qaytalamaslik choralari:** Autocomplete / Select maydonlarida `value` mavjudligi (tasdiqlangan qiymat) va shunchaki qidiruv matni (`search`) holatlarini har doim vizual farqlab ko'rsating.

### 🔘 To'lov Modalida Tushunarsiz Tugma Matni ("QARZNI QO'YISH" ➡️ "QARZ SUMMASINI KIRITISH")
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/pages/Payments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Payments.jsx)
- **Muammo Tavsifi:** 
  - Yangi to'lov qo'shish modal oynasida "QARZNI QO'YISH" tugmasi mavjud bo'lib, uning vazifasi foydalanuvchiga noaniq va chalkash tuyulgan (qarzni to'liq to'lashmi yoki summani kiritishmi).
- **Qanday tuzatildi:** 
  - Tugma matni aniq va tushunarli qilib **"Qarz summasini kiritish"** (RU: *"Ввести сумму долга"*, EN: *"Fill debt amount"*) ga o'zgartirildi.
  - Bosilgandagi toast bildirishnomasi ham to'liq lokalizatsiya qilindi.
- **Qaytalamaslik choralari:** Tezkor qiymat kirituvchi tugmalarda har doim aniq harakat fe'li (masalan, "Kiritish", "To'ldirish") ishlating.

### 🧾 Hisob-Fakturada Davolash Holatlari ("Planned") va Davolash Turi ("Treatment") Tarjima Qilinmasligi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/lib/utils.js`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/lib/utils.js)
  - [`src/pages/Payments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Payments.jsx)
  - [`src/components/patients/ExcelPaymentsView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/patients/ExcelPaymentsView.jsx)
  - [`src/components/treatments/TreatmentPlanInvoice.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/treatments/TreatmentPlanInvoice.jsx)
  - [`src/components/treatments/TreatmentPlanModal.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/treatments/TreatmentPlanModal.jsx)
- **Muammo Tavsifi:** 
  - Hisob-faktura (kvitansiya) chop etish oynasida davolash holatlari "Planned" deb inglizcha chiqib qolgan edi, shuningdek davolash turi "Treatment" va kategoriyalar xom inglizcha holatda ko'rinayotgan edi.
- **Sababi:** 
  - Davolash xizmatlari va rejalar ma'lumotlar bazasida `planned`, `completed`, `Treatment` kabi inglizcha kodlarda saqlangan bo'lib, chop etish shablonida to'g'ridan-to'g'ri filtrsiz chiqarilayotgan edi.
- **Qanday tuzatildi:** 
  - `src/lib/utils.js` fayliga `getServiceStatusLabel(status, lang)`, `getTreatmentTypeLabel(type, lang)` va `getServiceCategoryLabel(cat, lang)` universal tarjima funksiyalari qo'shildi.
  - Barcha hisob-faktura generatorlari (`Payments.jsx`, `ExcelPaymentsView.jsx`, `TreatmentPlanInvoice.jsx`, `TreatmentPlanModal.jsx`) ushbu funksiyalarga ulandi.
  - Endilikda:
    - `Planned` ➡️ **"Rejalashtirilgan"** (RU: *"Запланировано"*, EN: *"Planned"*)
    - `Completed` ➡️ **"Bajarildi"** (RU: *"Выполнено"*, EN: *"Completed"*)
    - `In Progress` ➡️ **"Jarayonda"** (RU: *"В процессе"*, EN: *"In Progress"*)
    - `Treatment` ➡️ **"Davolash"** (RU: *"Лечение"*, EN: *"Treatment"*)
- **Qaytalamaslik choralari:** Hisob-faktura yoki kvitansiya chop etishda har doim xizmat statuslari va turlarini `getServiceStatusLabel` va `getTreatmentTypeLabel` orqali o'tkazing.

### 📅 Uchrashuvlar Tezkor Ko'rish Oynasida Sana Formati Nomuvofiqligi (2026 M08 30, Sun)
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/lib/utils.js`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/lib/utils.js)
  - [`src/components/appointments/DoctorDayGrid.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/appointments/DoctorDayGrid.jsx)
- **Muammo Tavsifi:** 
  - Uchrashuvlar bo'limida bemor kartasi tezkor ko'rish oynasida (Quick View popup) sana `2026 M08 30, Sun` ko'rinishida aralash, chala va nomuvofiq formatda chiqayotgan edi.
- **Sababi:** 
  - Brauzerning standart `toLocaleDateString('uz-UZ', { weekday: 'long', ... })` implementatsiyasida Windows ICU ba'zi versiyalarida oy nomini `M08` va hafta kunini inglizcha `Sun` qilib chiqarar edi.
- **Qanday tuzatildi:** 
  - `src/lib/utils.js` fayliga brauzer ICU xatolaridan mustaqil, to'liq lokalizatsiya qilingan `formatDateWithWeekday(date, lang)` funksiyasi yozildi.
  - O'zbekcha: `30-Avgust, 2026 (Yakshanba)`
  - Ruscha: `30 Августа 2026 г., Воскресенье`
  - Inglizcha: `August 30, 2026, Sunday`
  - `DoctorDayGrid.jsx` faylidagi popup ushbu funksiyaga ulandi.
- **Qaytalamaslik choralari:** Hafta kuni va oy nomlari bilan sana chiqarilayotganda standart `toLocaleDateString` o'rniga doimo `formatDateWithWeekday` universal funksiyasidan foydalaning.

### 🦷 Implantlar va Rentgen Bo'limi - Tarjima Kalitlari (BRANDSYSTEMCOL, SIZECOL, INSTALLEDDATECOL) va Kontrast Muammosi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/i18n/translations/uz.json`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/i18n/translations/uz.json)
  - [`src/i18n/translations/ru.json`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/i18n/translations/ru.json)
  - [`src/i18n/translations/en.json`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/i18n/translations/en.json)
  - [`src/components/patients/ExcelImplantsView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/patients/ExcelImplantsView.jsx)
  - [`src/components/patients/ExcelPhotosView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/patients/ExcelPhotosView.jsx)
- **Muammo Tavsifi:** 
  - Bemor profilining "Implantlar" bo'limida jadval sarlavhalarida xom kalitlar `PATIENTPROFILE.BRANDSYSTEMCOL`, `PATIENTPROFILE.SIZECOL`, `PATIENTPROFILE.INSTALLEDDATECOL` chiqib qolgan edi. Shuningdek, bo'sh holatlar (empty states) va sarlavhalar kontrasti past edi.
- **Sababi:** 
  - `uz.json`, `ru.json` va `en.json` lug'atlarida `patientProfile` ostida ushbu kalitlar kiritilmagan bo'lgan.
- **Qanday tuzatildi:** 
  1. `uz.json`, `ru.json` va `en.json` fayllariga barcha yetishmayotgan kalitlar (`brandSystemCol`, `sizeCol`, `lotCol`, `installedDateCol`, `surgeonCol`, `passportCol`, `noImplantsFound`, `noPhotosFound`) professional tarjimalari bilan qo'shildi.
  2. `ExcelImplantsView.jsx` va `ExcelPhotosView.jsx` da jadval sarlavhalari yuqori kontrastli (`text-slate-800 font-extrabold`) qilib yangilandi va bo'sh holatlar illyustrativ `EmptyState` ga o'tkazildi.
- **Qaytalamaslik choralari:** Yangi jadval ustunlari qo'shilganda har doim uchala til fayliga (`uz.json`, `ru.json`, `en.json`) mos kalitlarni kiritishni va komponentda to'g'ri fallback berishni unutmang.

### ✨ Bo'sh Joy Holatlari (Empty States) - Illyustrativ Ikonkalar, Gradientlar va Call-To-Action (CTA) Tugmalari
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/components/ui/EmptyState.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/ui/EmptyState.jsx)
  - [`src/components/patients/ExcelAppointmentsView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/patients/ExcelAppointmentsView.jsx)
  - [`src/components/patients/ExcelPaymentsView.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/patients/ExcelPaymentsView.jsx)
  - [`src/pages/Patients.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/pages/Patients.jsx)
  - [`src/components/patients/PatientAppointments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/patients/PatientAppointments.jsx)
  - [`src/components/patients/PatientPayments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/patients/PatientPayments.jsx)
  - [`src/components/patients/PatientTreatments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/patients/PatientTreatments.jsx)
  - [`src/components/patients/PatientNotes.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/patients/PatientNotes.jsx)
  - [`src/components/patients/PatientXrays.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin 4/src/components/patients/PatientXrays.jsx)
- **Muammo Tavsifi:** 
  - Saytdagi bo'sh holatlar (uchrashuvlar, to'lovlar, bemorlar, rentgenlar va h.k.) juda kichik, oddiy kulrang qutida va harakatga undovchi tugmalarsiz bo'lib, foydalanuvchi interfeysida nursiz ko'rinayotgan edi.
- **Qanday tuzatildi:** 
  1. `EmptyState.jsx` komponenti to'liq zamonaviy illyustrativ ko'rinishga keltirildi: yorqin gradientli orqa fon, rangli mavzu variantlari (`blue`, `emerald`, `amber`, `purple`, `rose`), kattaroq chiroyli nishon va o'rnatilgan CTA (Call to action) tugmasi (`actionText` / `onAction`) hamda filtrlarni tozalash tugmasi qo'shildi.
  2. Bemor profilidagi uchrashuvlar (`ExcelAppointmentsView.jsx`) va to'lovlar (`ExcelPaymentsView.jsx`) jadvallaridagi bo'sh holatlar yangi `EmptyState` ga o'tkazilib, "+ Yangi uchrashuv belgilash" va "+ To'lov qabul qilish" tugmalari ulandi.
  3. Bemorlar ro'yxati, davolash rejalari, eslatmalar va rentgenlar bo'limlari ham mos rangdagi jozibador bo'sh holat dizayniga o'tkazildi.
- **Qaytalamaslik choralari:** Har qanday ro'yxat yoki jadval uchun bo'sh holat (empty state) yaratganda yagona `EmptyState` komponentidan foydalaning va doim CTA harakat tugmasini taqdim eting.

### 🌐 Yangi Bemor Qo'shish (NewPatientFlow) - Xom Tarjima Kaliti T('PATIENTS.WIZARD.TREATMENTLIST') Chiqishi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/NewPatientFlow.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/NewPatientFlow.jsx)
- **Muammo Tavsifi:** 
  - Yangi bemor qo'shish oynasining 3-bosqichida (Yakun / Hisob-faktura) xizmatlar ro'yxati tepasida tarjima qilinmagan xom matn `T('PATIENTS.WIZARD.TREATMENTLIST')` chiqib qolgan edi.
- **Sababi:** 
  - `NewPatientFlow.jsx` faylida tarjima funksiyasi JSX qavslariga `{}` olinmasdan, oddiy matn sifatida yozilib ketgan bo'lgan.
- **Qanday tuzatildi:** 
  - `t('patients.wizard.treatmentList')` matni `{t('patients.wizard.treatmentList') || "DAVOLASHLAR RO'YXATI"}` ga almashtirildi va to'liq ko'p tilli qo'llab-quvvatlash tiklandi.
- **Qaytalamaslik choralari:** JSX ichida tarjima funksiyasini yozayotganda doimo `{t('...')}` jingalak qavslari ichida yozishni va bo'sh qolmasligi uchun fallback qiymat berishni unutmang.

### 📅 Uchrashuvlar Bo'limi (Appointments) - Bemor ustiga borganda "base44.entities.Patient.get is not a function" Xatosi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/api/base44Client.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/api/base44Client.jsx)
  - [`src/components/appointments/DoctorDayGrid.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/appointments/DoctorDayGrid.jsx)
- **Muammo Tavsifi:** 
  - Uchrashuvlar bo'limida kunlik jadvalda bemor kartasi ustiga kursorni olib borganda yoki popup ochilganda `base44.entities.Patient.get is not a function` xatosi chiqib, butun sahifa "SAHIFA XATOSI" xatolik oynasiga tushib qolayotgan edi.
- **Sababi:** 
  - `HybridEntityLoader` sinfida `.get(id)`, `.getById(id)` va `.findById(id)` metodlari mavjud emas edi, `DoctorDayGrid.jsx` esa rasmni yuklashda `Patient.get(id)` ni to'g'ridan-to'g'ri chaqirgan.
- **Qanday tuzatildi:** 
  1. `base44Client.jsx` dagi `HybridEntityLoader` sinfiga universal `async get(id)`, `async getById(id)` va `async findById(id)` metodlari qo'shildi.
  2. `DoctorDayGrid.jsx` ichidagi bemor rasmini olish kodi xavfsiz holatga keltirildi.
- **Qaytalamaslik choralari:** Har qanday entity uchun `get(id)` yoki `filter({ id })` chaqirilganda `HybridEntityLoader` da ushbu metodlar mavjudligini va sinxron xatolik bermasligini ta'minlang.

### 📄 Davolash Rejasi Hisob-Fakturasi (Treatment Plan Invoice) Dizayni va Ma'lumotlar Sinxronizatsiyasi
- **Sana:** 2026-08-30
- **Tuzatilgan Fayllar:**
  - [`src/components/treatments/TreatmentPlanInvoice.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/treatments/TreatmentPlanInvoice.jsx)
  - [`src/components/patients/PatientTreatments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/PatientTreatments.jsx)
  - [`src/components/treatments/TreatmentPlanModal.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/treatments/TreatmentPlanModal.jsx)
- **Muammo Tavsifi:** 
  - Davolash rejalari hisob-fakturasi qoramtir (slate-900) va har xil joyda turlicha dizaynda ko'rinayotgan edi. Foydalanuvchi taqdim etgan rasmiy, toza oq A4 formatidagi hisob-faktura dizayniga to'liq o'tkazish talab qilindi.
- **Sababi:** 
  - `TreatmentPlanInvoice` komponentida eski qorong'i gradient dizayn qo'llanilgan, `PatientTreatments` da esa alohida duplikat dialog mavjud edi.
- **Qanday tuzatildi:** 
  1. `TreatmentPlanInvoice.jsx` to'liq foydalanuvchi skrinshotidagi toza oq dizaynga o'tkazildi:
     - Headerda ko'k `Chop etish` tugmasi va `Hisob-faktura (PDF)` sarlavhasi
     - Tish logotipi, `EvroDent`, `Professional stomatologiya klinikasi` va telefon/manzil
     - O'ng burchakda `HISOB-FAKTURA`, sana va raqam
     - Moviy chiziq ajratgich
     - `BEMOR MA'LUMOTLARI` 2 ustunli toza blok
     - `DAVOLASHLAR RO'YXATI` jadvali: Nomi, Kategoriya, Tish #, Holati, Narxi va `Jami xarajat`
     - `TO'LOVLAR` jadvali: Sana, To'lov usuli, Holati, Summa, Yashil fonda `To'langan jami` va `Qoldiq qarz`
     - Muddatli to'lov jadvali (agar mavjud bo'lsa)
     - Bemor va Shifokor imzolari chizig'i
     - Quyi rasmiy tasdiq eslatmasi
  2. `PatientTreatments.jsx` dagi ichki modal `TreatmentPlanInvoice` komponentiga almashtirildi.
  3. `TreatmentPlanModal.jsx` (wizard 4-bosqichi) ham xuddi shu dizaynga sinxronlashtirildi.
- **Qaytalamaslik choralari:** Hisob-faktura (kvitansiya) dizaynini o'zgartirganda har doim `TreatmentPlanInvoice` yagona komponentidan foydalaning va to'lovlar/xarajatlar hisob-kitobini to'g'ri sinxron saqlang.

### 🦷 Yangi Bemor Qo'shish / Davolash Rejasi Wizardida 8-Tishlar (Donolik Tishlari: 18, 28, 38, 48) Sig'ishi va Ko'rinishi
- **Sana:** 2026-08-26
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/NewPatientFlow.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/NewPatientFlow.jsx)
  - [`src/components/treatments/TreatmentPlanModal.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/treatments/TreatmentPlanModal.jsx)
- **Muammo Tavsifi:** 
  - Yangi bemor qo'shish oynasining 2-bosqichida (Davolash rejasi) tishlar ro'yxatida 8-tishlar (18, 28, 48, 38 - donolik tishlari) chetdan chiqib ketib, ekranga sig'may ko'rinmay qolgan edi (faqat 17-27 va 47-37 ko'ringan).
- **Sababi:** 
  - Tish tugmalari eni (`w-8`, 32px) va oraliq masofalari (`gap-1.5`, 6px) modalning chap paneli enidan (`~520px`) kattaroq (jami `~660px`) bo'lib, gorizontal `overflow-x-auto` bo'lgani sababli chetdagi 18, 28, 48, 38 tishlar qirqilib qolgan.
- **Qanday tuzatildi:** 
  1. `ToothBtn` o'lchamlari ixchamlashtirildi (`w-6 sm:w-7 md:w-[25px] lg:w-7 h-7 sm:h-8 rounded-lg`, matn `text-[10px] sm:text-[11px] font-black`).
  2. Tish qatorlari konteyneri to'liq eni bo'yicha moslashuvchan (`w-full max-w-full justify-center gap-0.5 sm:gap-1`) qilindi.
  3. Barcha 32 ta tish (18-28 va 48-38) hech qanday gorizontal aylantirishsiz (scrollsiz) to'liq, zargarlik aniqligida ekranga sig'dirildi.
  4. Donolik tishlari (18, 28, 38, 48) ni tanlash va ularga "Donolik tishini olish" xizmatini biriktirish muvaffaqiyatli sinovdan o'tkazildi.
- **Qaytalamaslik choralari:** Tish formulasi va wizard oynalarida 16 ta tish qatori doimo ixcham o'lchamlarda berilishi va chap panel eniga to'liq sig'ishi shart.

### 🦷 Davolash Tarixi Statistikasi va Tish Jadvalida Bajarilgan Ishlar (Tish Olish + Implant) Aks Etishi
- **Sana:** 2026-08-26
- **Tuzatilgan Fayllar:**
  - [`src/pages/PatientProfile.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/PatientProfile.jsx)
  - [`src/components/patients/ProfessionalOdontogram.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/ProfessionalOdontogram.jsx)
- **Muammo Tavsifi:** 
  1. Davolash rejasida bir vaqtning o'zida ham "Tish olish", ham "Implantat o'rnatish" bo'lganda, tish formulasi va o'ng tarafdagi xulosalar ro'yxatida faqat bitta amal (avval faqat tish olish, keyin faqat implant) chiqib, "Tish olish" ko'rinmay qolayotgan edi.
  2. `Davolash tarixi va rejalashtirilgan ishlar` bo'limida `Bajarildi ✅` statistikasi 0 bo'lib qolayotgan edi.
- **Sababi:** 
  - Har bir tish uchun faqat yagona string status (`status` va `treatment`) saqlangan, bir nechta amallar (masalan, tish sug'urilishi + implant qo'yilishi) massiv ko'rinishida yig'ilmagan edi.
- **Qanday tuzatildi:** 
  1. `getToothStatuses` funksiyasida har bir tish uchun `treatments` va `conditions` to'liq massiv qilib yig'ildi.
  2. Odontogrammaning o'ng panelidagi xulosa ro'yxatida ham **"• Tish olingan - 21"**, ham **"• Implantat - 21"** birgalikda to'liq aks ettirildi.
  3. Odontogramma pastki statistika panelida `1 × Implant` va `1 × Tish olingan` hisoblagichlari parallel chiqarildi.
  4. Odontogramma 21-tish ustiga kursorni olib borganda tooltipda `"#21 — Tish olingan + Implantat"` chiqarildi.
  5. Pastdagi `Davolash tarixi`da `Bajarildi ✅` bo'limida barcha 3 ta amal (Anesteziya, Implantat, Tish olish) ko'rsatilib, har biri `BAJARILDI` maqomida saqlab qolindi.
- **Qaytalamaslik choralari:** Tishda bir vaqtning o'zida bir nechta muolaja (tish olish + implant + plomba) bajarilganda, bittasi ikkinchisini o'chirib yubormasligi uchun doimo `treatments` ro'yxatida barchasi saqlanishi va ro'yxatlarda ko'rsatilishi shart.

### 🏷️ Bemor Lentasi (Patient Feed) - Chegirmaning "To'lanmagan" deb chiqishi va Eski Chegirmasiz Narxning Duplikat Bo'lishi
- **Sana:** 2026-08-26
- **Tuzatilgan Fayllar:**
  - [`src/pages/PatientProfile.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/PatientProfile.jsx)
- **Muammo Tavsifi:** Bemor profilidagi faoliyat lentasida (timeline feed) davolash rejasi chegirma bilan tuzilganda:
  1. `CHEGIRMA QO'LLANGAN — TO'LOV KUTILMOQDA: -1 254 000 so'm` deb sariq kartochka chiqib, unga `TO'LANMAGAN` nishoni (badge) taqib qo'yilgan (vaziyatda chegirma to'lanadigan qarz emas, balki chegirma edi).
  2. Eski 4 180 000 so'mlik chegirmasiz xom narx alohida `REJA NARXI — TO'LOV KUTILMOQDA` kartochkasi sifatida duplikat bo'lib chiqib, foydalanuvchini chalg'itayotgan edi.
- **Sababi:** 
  - `PatientProfile.jsx` dagi `timelineItems` massiviga barcha to'lovlar qo'shilayotgan paytda davolash rejasiga biriktirilgan ichki qarz (`type: 'Debt'`) va avtomatik chegirma (`type: 'Discount'`) yozuvlari filtrlanmagan.
  - Kartochkani render qilish kodida `isAutoDiscount` shartiga `showBadge: true` va `"to'lov kutilmoqda"` yozuvi qattiq kodlab qo'yilgan edi.
- **Qanday tuzatildi:** 
  1. `timelineItems` ichida davolash rejasiga bog'langan ichki `Debt` va `Discount` yozuvlari filtrlab olib tashlandi, chunki davolash rejasi o'zining alohida reja kartasida chegirmali yakuniy narxi (`NARX (CHEGIRMA BILAN): 2 926 000 so'm`) va chegirma nishoni (`Chegirma qo'llangan: -30%`) bilan chiroyli chiqadi.
  2. To'lovlarni render qilishda chegirma hech qachon `To'lanmagan` yoki `to'lov kutilmoqda` deb chiqmaydigan qilindi (`showBadge: false`, `label: "Chegirma berildi"`).
  3. `load()` funksiyasida DB dagi legacy soxta discount to'lovlarini avtomatik tozalash va qarz yozuvlarini rejaning yakuniy chegirmali narxiga sinxronlash qo'shildi.
- **Qaytalamaslik choralari:** Davolash rejasi narxini va chegirmasini ko'rsatishda har doim faqat chegirmali yakuniy narxni ko'rsating. Chegirmalarga HECH QACHON "to'lanmagan" / "qarz" nishonlarini qo'ymang.

### 📱 Premium Suzuvchi Navigatsiya Paneli (Mobile Floating Glassmorphism Dock Layout)
- **Sana:** 2026-08-22
- **Tuzatilgan Fayllar:**
  - [`src/components/layout/NativeMobileLayout.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/layout/NativeMobileLayout.jsx)
- **Muammo Tavsifi:** Mobil telefonda pastki navigatsiya paneli (bottom bar) 100% enli tekis oq blok ko'rinishida pastki chetga yopishib qolgani foydalanuvchiga eski/sodda ko'ringan. Uni professional "iPhone 17" uslubidagi, suv tomchisi kabi shaffof va suzuvchi (glassmorphism floating dock) ko'rinishga keltirish so'ralgan.
- **Sababi:** Pastki navigatsiya barining CSS klasslari chekkalardan ajralmagan va klassik tekis blok ko'rinishida yozilgan edi.
- **Qanday tuzatildi:** Navigatsiya bar konteyneri chekkalardan ajratilib (`fixed bottom-5 left-5 right-5`), to'liq yumaloq burchakli (`rounded-[2.2rem]`), shaffof oq (`bg-white/85 backdrop-blur-2xl border border-white/40`) va yumshoq soyali (`shadow-[0_12px_40px_rgba(15,23,42,0.12)]`) qilindi. Aktiv element ko'rsatkichi uchun ustki chiziq olib tashlanib, uning o'rniga tugma ortida joylashgan va silliq siljiydigan shaffof ko'k kapsula (`layoutId="activeTabPill"`) hamda ikona ostidagi yorug'lik refraktsiyasi (`layoutId="activeTabIconGlow"`) animatsiyalari o'rnatildi.
- **Qaytalamaslik choralari:** Mobil suzuvchi panellar o'rnatishda chekka masofalarini (`bottom-5 left-5 right-5`) va Framer Motion spring animatsiyalari muvofiqligini tekshiring.

### 📱 Mobil Onboarding va Kutib Olish Oqimi (Mobile Welcome & Language/Country Onboarding Flow)
- **Sana:** 2026-08-22
- **Tuzatilgan Fayllar:**
  - [`src/pages/Login.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Login.jsx)
- **Muammo Tavsifi:** Mobil telefonda ilovani birinchi marta ochganda professional tarzda mamlakat tanlash, til tanlash va foydalanish yo'riqnomasi (benefit onboarding slides) chiqishi talab qilingan.
- **Sababi:** Ilovada mobil foydalanuvchilar uchun kutib olish (onboarding/til tanlash) oqimi loyihada mavjud emas edi.
- **Qanday tuzatildi:** `Login.jsx` komponentiga mobil ekranlar (`width < 1024`) uchun maxsus onboarding boshqaruvi qo'shildi. Foydalanuvchi birinchi marta kirganini tekshirish uchun `localStorage` ishlatildi va quyidagi bosqichlar ishlab chiqildi:
  1. **Mamlakat tanlash:** O'zbekiston yoki Tojikiston radioguruh orqali tanlanadi.
  2. **Til tanlash:** O'zbekcha (Lotincha), Ўзбекча (Кирилча), yoki Русский tillari. Til tanlanganda `changeLanguage` orqali ilova tili darhol o'zgaradi.
  3. **Tushuntirish slaydlari:** 3 ta to'liq animatsiyali slaydlar (odontogram, kalendar rejasi, hamda AI tish tahlili bilan) iPhone Mockup ko'rinishida Framer Motion orqali ishlab chiqildi.
  Slaydlar yakunida "Boshlash" tugmasi bosilganda onboarding holati saqlanadi va kirish formasiga yo'naltiradi.
- **Qaytalamaslik choralari:** Mobil kutib olish oqimi faqat bir marta ko'rsatilishini ta'minlash uchun `localStorage` tekshiruvlarini to'g'ri bajaring.

### 📋 Yangi Davolash Rejasi Modali Navigatsiya va Visual Yaxshilashlar (New Plan Wizard UX Improvements)
- **Sana:** 2026-08-22
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobileTreatmentPlansV2.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/MobileTreatmentPlansV2.jsx)
- **Muammo Tavsifi:** Yangi davolash rejasi yaratish (Yangi reja form/wizard) muloqot oynasida 1-qadamda "Bekor qilish" tugmasi yo'qligi va orqaga qaytish hamda yopish tugmalarining bir vaqtda ko'rinib chalkashlik yaratishi kuzatilgan. Sarlavha ostidagi qadam ko'rsatkichlari (step indicator) bir-biri bilan ulanmagan va oddiy ko'ringan.
- **Sababi:** Wizard navigatsiya boshqaruvi va sarlavha qismida foydalanuvchi interfeysi (UI/UX) qadamlari mobil versiya uchun yetarlicha moslashtirilmagan edi.
- **Qanday tuzatildi:** Top header qismida 1-qadamda orqaga qaytish tugmasi olib tashlandi, faqat `Yangi Reja` va `X` yopish tugmalari qoldirildi (Step 2+ dan boshlab orqaga qaytish tugmasi chiqadi). Bosqichlar ko'rsatkichi (step indicator) uchun visual bog'lovchi progress chizig'i va har bir qadam uchun nomlar (`Bemor`, `Xizmatlar`, `Yakunlash`) qo'shildi. 1-qadam uchun navigatsiya ostiga "Bekor qilish" tugmasi biriktirildi. Qadamlar ichidagi tish sarlavhalari FDI raqamlariga (`16`, `36` kabi) o'girib chiqildi.
- **Qaytalamaslik choralari:** Mobil wizard (qadamma-qadam) oynalarini yaratishda visual progress liniyasi va sarlavhalardan to'g'ri foydalaning, shuningdek ortiqcha takrorlanuvchi yopish tugmalarini olib tashlang.

### 🦷 Yangi Implant Modali Yopish va Bekor Qilish Tugmalari (Implant Form Cancel & Close Buttons)
- **Sana:** 2026-08-22
- **Tuzatilgan Fayllar:**
  - [`src/components/implants/ImplantForm.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/implants/ImplantForm.jsx)
- **Muammo Tavsifi:** Yangi implant qo'shish (Implant form/wizard) muloqot oynasining yuqori o'ng burchagida yopish tugmasi ("X") hamda birinchi qadamda (Step 1 - Bemor) orqaga qaytish/yopish tugmalari yo'q edi. Bu foydalanuvchiga jarayonni bekor qilishni qiyinlashtirgan.
- **Sababi:** Radix UI dialog close tugmasi `overflow-hidden` va maxsus header tufayli yashirinib qolgan. Birinchi qadamda navigatsiya faqat o'ngdagi "Keyingisi" tugmasidan iborat edi.
- **Qanday tuzatildi:** `<DialogHeader>` ichiga maxsus, mobil uchun qulay va katta o'lchamli "X" yopish tugmasi qo'shildi. Birinchi qadam (Step 1) navigatsiyasiga chap tarafga joylashtirilgan "Bekor qilish" tugmasi qo'shildi va scroll konteyneri no-scrollbar klassiga moslandi.
- **Qaytalamaslik choralari:** Mobil wizard/dialog oynalarini loyihalashda har doim foydalanuvchi istalgan vaqtda muloqot oynasini yopa olishi yoki bekor qila olishi uchun yaqqol ko'rinadigan tugmalarni ta'minlang.

### 📋 Davolash Rejasi Tafsilotlari va Checkbox Sinxronizatsiyasi (Treatment Plan Details Compatibility)
- **Sana:** 2026-08-22
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobileTreatmentPlansV2.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/MobileTreatmentPlansV2.jsx)
- **Muammo Tavsifi:** Davolash rejasi tafsilotlari (Reja tafsilotlari) oynasi ochilganda, kompyuterdan (desktop) yaratilgan rejalarda tish raqamlari ko'rinmasdan bo'sh `# tish xizmatlari` deb chiqib qolayotgan edi. Shuningdek, xizmatlarning bajarilganlik (checkbox) holati ma'lumotlar bazasidan o'qilmayotgan va modal ochilganda hamisha bo'sh (unchecked) ko'rinayotgan edi.
- **Sababi:** Kompyuter versiyasida davolash rejasi xizmatlari tekis (flat array) formatda, har bir elementda alohida `tooth` maydoni bilan saqlanadi. Mobil versiyada esa tish bo'yicha guruhlangan format (`tooth_id` va `items` massivi) kutilgan edi. Shuningdek, `completedServices` holati modal ochilganda plan ma'lumotlaridan sinxronizatsiya qilinmagan.
- **Qanday tuzatildi:** `groupedServices` nomli dynamic normalizator qo'shildi. U ma'lumotlar bazasidagi har ikkala formatni (flat va grouped) avtomatik aniqlab, mobil ekranga guruhlangan holatda xavfsiz va chiroyli o'tkazadi va tish raqamlarini to'liq chiqaradi (quadrantlarni FDI raqamlarga aylantiradi). `useEffect` orqali muloqot oynasi ochilganda completed statuslar to'g'ri o'qib olinadigan bo'ldi.
- **Qaytalamaslik choralari:** Turli platformalar (desktop va mobil) yozadigan ma'lumotlar strukturasining o'zaro muvofiqligini ta'minlash uchun har doim o'qish qismida data normalizer/adapter yozing hamda foydalanuvchi tanlovi holatini bazadagi real status bilan sinxronlashtiring.

### 📱 Mobil Pastki Panel Sakrashi (Mobile Bottom Nav Bar Jumping) - Viewport va Scroll muammosi
- **Sana:** 2026-08-22
- **Tuzatilgan Fayllar:**
  - [`src/components/layout/NativeMobileLayout.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/layout/NativeMobileLayout.jsx)
- **Muammo Tavsifi:** Mobil telefonda pastki navigatsiya paneli (bottom navigation bar) sahifa scroll qilinganda sakrab/o'ynab yurishi va tagidagi sahifa kontentining uning ostiga kirib, eng pastda ko'rinib qolishi kuzatilgan.
- **Sababi:** Mobil layoutda butun brauzer oynasi (`<body>`) scroll qilinayotgan edi. Mobil Safari/WebKit brauzerlarida scroll qilinganda dinamik viewport o'zgarishi tufayli `fixed bottom-0` elementlar lag bilan harakatlanadi va o'ynab ketadi.
- **Qanday tuzatildi:** Loyiha tashqi konteyneri `fixed inset-0 overflow-hidden` orqali to'liq ekran o'lchamiga qulflab qo'yildi va scroll qilish faqat kontent maydoni (`<main>` ning `absolute inset-0 overflow-y-auto no-scrollbar` klassi) ichiga o'tkazildi. Bu navigatsiya panelini mutlaqo barqaror (static stuck) holatga keltirdi.
- **Qaytalamaslik choralari:** Mobil PWA va veb ilovalar layoutini yaratishda har doim body scrollini bloklab (`overflow-hidden`), scrollni faqat ichki elementlar ichida boshqaring. Bu fixed elementlarning sakrashini butunlay yo'qotadi.

### 👤 Bemor Tanlash Dropdown (Patient Selection Dropdown) - Z-Index Overlapping va Mobil Tanlov Ishlamasligi
- **Sana:** 2026-08-22
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/PatientSelect.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/PatientSelect.jsx)
  - [`src/pages/MobilePaymentsV2.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/MobilePaymentsV2.jsx)
  - [`src/pages/MobileTreatmentPlansV2.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/MobileTreatmentPlansV2.jsx)
  - [`src/pages/MobileRecall.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/MobileRecall.jsx)
  - [`src/components/treatments/TreatmentPlanModal.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/treatments/TreatmentPlanModal.jsx)
- **Muammo Tavsifi:** Mobil telefonda va ba'zi modallarda bemor tanlash (PatientSelect) qidiruv ro'yxati ochilganda, ro'yxat keyingi kiritish maydonlari (Shifokor, To'lov summasi, Reja nomi va boshqalar) ostida (orqasida) qolib ketgan. Bemor nomini bosganda boshqa maydonlar bosilib ketishi tufayli bemorni umuman tanlab bo'lmas edi.
- **Sababi:**
  - `overflow-y-auto` bo'lgan modal konteynerlarda va form maydonlarida stacking context (qavatlar ierarxiyasi) shakllanmagan edi. Natijada DOM tartibi bo'yicha keyingi kelgan positioned maydonlar `PatientSelect` ro'yxatidan yuqorida render bo'lib, uning white backgroundini berkitib qo'ygan.
  - Mobil touch ekranlarda `onBlur` hodisasi touch tugashidan oldin `setTimeout` tugab ro'yxatni yopib qo'yar edi, bu esa bemor bosilganda select o'zgarishini bloklagan.
- **Qanday tuzatildi:**
  - `PatientSelect.jsx` qidiruv dropdown konteyneriga explicit `bg-white` klassi qo'shildi hamda mobil touch mosligi uchun `onTouchStart` hodisalarida `e.preventDefault()` chaqirib, blur bo'lishidan oldin select o'zgarishini darhol bajarish ta'minlandi.
  - `MobilePaymentsV2.jsx`, `MobileTreatmentPlansV2.jsx`, `MobileRecall.jsx`, va `TreatmentPlanModal.jsx` sahifalaridagi form maydonlarining ota `div` konteynerlariga explicit `relative z-50`, `relative z-40`, `relative z-30`, `relative z-20`, `relative z-10` kaskadli z-index klasslari qo'shilib, qidiruv oynasi har doim eng yuqori qavatda ko'rinishi va to'liq click/touch qabul qilishi ta'minlandi.
- **Qaytalamaslik choralari:** Mobil modal va sahifalar ichida `PatientSelect` yoki boshqa custom absolute qidiruv/dropdown elementlaridan foydalanilganda, uning ostidagi form maydonlari konteynerlarida har doim kaskadli `relative z-XX` klasslarini ishlating. Mobil touch hodisalarni aslo unutmang (`onTouchStart` / `onPointerDown`).

### ⚡ Tizim Latentligi (System Latency) - Boshlang'ich yuklanish oq ekran qotishi va tablar orasida o'tgandagi laglar
- **Sana:** 2026-08-19
- **Tuzatilgan Fayllar:**
  - [`src/api/base44Client.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/api/base44Client.jsx)
  - [`src/lib/AuthContext.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/lib/AuthContext.jsx)
  - [`src/pages/Appointments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Appointments.jsx)
  - [`src/pages/Patients.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Patients.jsx)
  - [`src/pages/Payments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Payments.jsx)
  - [`src/pages/Reports.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Reports.jsx)
- **Muammo Tavsifi:** Tizimga kirganda uzoq vaqt (300ms dan 2s gacha) oq ekran qotib qolishi hamda Bemorlar, Uchrashuvlar va To'lovlar tablari orasida o'tganda interfeys oqarib, ma'lumotlar qayta-qayta yuklanib vizual tarzda qotish/flickering holati yuz berayotgan edi.
- **Sababi:** 
  - `AuthContext.jsx` tizim yuklanganda sessionni tiklash uchun `base44.auth.getAllUsers()` ni await qilib to'g'ri o'qib bo'linguncha app renderini to'liq bloklab qo'ygan. Bu Supabase'dan barcha user jadvalini tortib, oq ekranni uzoq ushlab turgan.
  - Tablarni almashtirganda komponentlar unmount bo'lib, remount bo'lishi natijasida local state tozalangan va har doim `loading = true` orqali to'liq spinner ko'rsatilgan. Bu microtask cache tez o'qisa ham layout paint tufayli vizual flickering keltirib chiqargan.
  - Patients sahifasidagi stats so'rovi barcha bemorlar ro'yxatini (`Patient.list`) va hisobini (`Patient.count`) parallel ravishda qayta yuklagan, bu judayam sekin ishlovchi og'ir so'rov bo'lgan.
- **Qanday tuzatildi:** 
  - **Tezkor boot (Optimistic Auth Session Recovery):** Tizimga muvaffaqiyatli kirganda foydalanuvchining to'liq ma'lumotlari `localStorage`'da `user_data` kaliti ostida JSON formatida saqlanadi. `AuthContext.jsx` boot jarayonida ushbu cached ma'lumotlarni o'qib, appni **1ms ichida** mount qiladi va fon rejimida session validligini tekshiradi.
  - **Kesh muddati (TTL) optimallashtirildi:** `RequestCache` kesh vaqtlari moslashtirildi: o'zgarmas ma'lumotlar (`User`, `Service`, `BotConfig`) uchun 5 daqiqalik (300,000ms), tranzaksiyaviy ma'lumotlar uchun 15 soniyalik (15,000ms) muddat o'rnatildi.
  - **Deferred (Kechiktirilgan) yuklash spinneri va Silent refresh:** `Payments.jsx`, `Appointments.jsx` va `Reports.jsx` sahifalarida spinner faqat ma'lumotlar hali umuman yuklanmagan bo'lsa va keshdan tez o'qish (150ms ichida) amalga oshmasa ko'rinadigan deferred rejimga o'tkazildi. Agar keshda ma'lumot bo'lsa, fon rejimida jim yuklash (stale-while-revalidate) bajariladi.
  - **Patient Stats optimallashtirildi:** Stats hisoblash uchun og'ir select so'rovi o'rniga Supabase'dan faqat hisoblash uchun kerak bo'lgan columns (`created_at, total_paid, total_debt`) yengil so'rovi orqali o'qish amalga oshirildi, bu payload va rendering vaqtini 100 barobarga qisqartirdi.
- **Qaytalamaslik choralari:** 
  - Har qanday tab/sahifa yuklash effectlarida `setLoading(true)` ni ko'r-ko'rona chaqirmang. Kesh borligida har doim orqa fonda jim yangilash (silent refresh) andozasidan foydalaning.
  - API client kesh drayverini buzmang. O'zgarmas katalog va foydalanuvchilar ro'yxati kabi so'rovlarni har bir useEffectda bazadan qayta chaqirmang.

### 🦷 Bemor Profili (Patient Profile) - Tish formulasi diagnozlari ingliz tilida ko'rinib qolishi
- **Sana:** 2026-08-19
- **Tuzatilgan Fayllar:**
  - [`src/pages/PatientProfile.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/PatientProfile.jsx)
- **Muammo Tavsifi:** Bemor profilidagi tish formulasi ostida joylashgan tashxislar ro'yxatidagi elementlar (masalan, `Missing tooth`, `Cavity`, `Secondary cavity` va boshqalar) interfeys o'zbek tiliga o'tkazilganda ham ingliz tilida ko'rinib qolayotgan edi.
- **Sababi:** Tish holati tashxislari va muolajalar nomlari bazada ingliz tilida saqlanadi. Ro'yxatni shakllantirish jarayonida ushbu inglizcha nomlar hech qanday tarjimasiz to'g'ridan-to'g'ri ekranga chiqarilgan.
- **Qanday tuzatildi:** 
  - `PatientProfile.jsx` da har bir tashxis va muolaja nomi uchun o'zbek, rus va ingliz tillaridagi tarjimalarni o'z ichiga olgan `DIAGNOSTIC_TRANSLATIONS` lug'ati yaratildi.
  - Tizimdagi faol tilni aniqlash uchun `useTranslation` hookidan `language` olinib, ro'yxatdagi nomlar `translateDiagnostic(name)` yordamchi funksiyasi orqali dinamik tarzda tarjima qilinadigan bo'ldi.
  - Til o'zgartirilganda ro'yxat darhol yangilanishi uchun `dentalFormulaSummaryList` memoizatsiyasining bog'liqliklariga `language` va `translateDiagnostic` qo'shildi.
- **Qaytalamaslik choralari:** Bazadan yoki tish formulasidan keladigan barcha tibbiy holat nomlarini ekranga chiqarishdan avval har doim til lug'atidan o'tkazib formatlang.

### 🕒 So'nggi Faoliyat (Recent Activity) - Sana/vaqtning xom ISO ko'rinishi va pul birligining duplikat bo'lishi
- **Sana:** 2026-08-19
- **Tuzatilgan Fayllar:**
  - [`src/pages/Dashboard.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Dashboard.jsx)
  - [`src/pages/MobileDashboardV2.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/MobileDashboardV2.jsx)
- **Muammo Tavsifi:** 
  - Panelning "So'nggi faoliyat" (Recent Activity) bo'limida to'lovlar (payments) tarixi ko'rsatilganda sana/vaqt xom ISO formatda (masalan, `2026-08-18T15:23:01.417+00:00`) ko'rinayotgan edi.
  - Mobil versiyada to'lov summasi ketidan `"so'm"` so'zi ikki marta yozilib, `1,460,000 so'm so'm` ko'rinishida chiqib qolayotgan edi.
- **Sababi:** 
  - To'lov ob'ektida `time` ustuni yo'qligi sababli u to'g'ridan-to'g'ri `item.date` xom satrini chop etar edi.
  - `formatCurrency` yordamchi funksiyasi o'z ichida avtomatik ravishda `"so'm"` matnini qo'shib qaytargani holda, mobil dashboard kodida uning ketidan yana qo'shimcha ravishda `so'm` yozib qo'yilgan edi.
- **Qanday tuzatildi:** 
  - Ikkala dashboard faylida ham `formatActivityDate` deb nomlangan vaqt zonasiga ta'sir qilmaydigan (timezone-invariant) sana formatlovchi funksiya yaratildi. U sanani chiroyli `18.08.2026 15:23` ko'rinishiga keltiradi.
  - Mobil dashboarddagi duplikat `so'm` matni olib tashlandi, faqat `formatCurrency` natijasining o'zi qoldirildi.
- **Qaytalamaslik choralari:** `formatCurrency` ishlatilganda har doim valyuta matni takrorlanmasligiga ishonch hosil qiling. Sanani chop etishdan oldin formatlovchi yordamchilardan o'tkazing.

### 📅 Qabullar (Appointments) - Bugungi uchrashuvlar hisobi va Uchrashuvlar to'rida kartochkalarning qisilib qolishi
- **Sana:** 2026-08-19
- **Tuzatilgan Fayllar:**
  - [`src/utils/dashboardUtils.js`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/utils/dashboardUtils.js)
  - [`src/pages/MobileDashboard.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/MobileDashboard.jsx)
  - [`src/pages/RecallSystem.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/RecallSystem.jsx)
  - [`src/pages/MobileRecall.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/MobileRecall.jsx)
  - [`src/components/appointments/DoctorDayGrid.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/appointments/DoctorDayGrid.jsx)
- **Muammo Tavsifi:** 
  - Asosiy va mobil boshqaruv panelida (dashboard) bugungi uchrashuvlar soni `0` bo'lib qolayotgan edi, vaholanki bugun uchun uchrashuv yozilgan edi.
  - Uchrashuvlar sahifasidagi shifokorlar to'rida (DoctorDayGrid / Setka) 30 daqiqalik uchrashuv kartochkasi vertikal ravishda o'ta qisqa va qisilib qolgan bo'lib, uning ichidagi uchinchi qatordagi xizmat nomi va tasdiq nishoni (badge) pastdan kesilib ko'rinmay qolayotgan edi.
- **Sababi:** 
  - Supabase bazasida uchrashuv sanasi (`date`) `'2026-08-19T00:00:00+00:00'` kabi to'liq vaqt/zona formati bilan saqlanadi. Panelda esa u to'g'ridan-to'g'ri `'2026-08-19'` kabi faqat sana ko'rinishidagi bugungi kun bilan solishtirilayotgan edi (`a.date === today`). Solishtirish o'xshashlikni bermagani uchun 0 natija chiqqan.
  - To'rdagi har bir vaqt katagining balandligi `h-16` (64px) deb olingan. Ichidagi kartochka esa `h-full` (padding bilan 56px) bo'lgan. Ichida esa 3 qator ma'lumot (ism, vaqt va xizmat nomi) joylashtirilgan. 56px balandlik 3 qator matn uchun yetarli bo'lmaganligi uchun u qisilib, pastki qismi kesilib qolgan.
- **Qanday tuzatildi:** 
  - Barcha tegishli dashboard va recall filterlaridagi sana solishtirishlarida bazadan kelgan sanalar `.split('T')[0]` orqali tozalanib, keyin bugungi sana bilan solishtiriladigan qilindi.
  - `DoctorDayGrid.jsx` to'r kataklarining balandligi `h-16` dan `h-20` (80px) ga oshirildi. Bu kartochkalarga 72px bo'sh joy berdi va barcha qatorlar bemalol joylashdi.
- **Qaytalamaslik choralari:** Sana bilan solishtirish amallarini bajarganda doimo bazadan keladigan sanada `T` ajratkichi bor yoki yo'qligini tekshirib, formatni tozalang. Grid to'ridagi kartochka tarkibiga yangi qatorlar qo'shganda cell balandligini ham mos ravishda oshirishni unutmang.

### 💳 Mobil To'lovlar (Mobile Payments) - patientCurrentTotals ReferenceError xatosi
- **Sana:** 2026-08-17
- **Tuzatilgan Fayllar:**
  - [`src/pages/MobilePaymentsV2.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/MobilePaymentsV2.jsx)
- **Muammo Tavsifi:** Mobil telefonda "To'lovlar" tabiga bosilganda oq/qora sahifa xatosi va `patientCurrentTotals is not defined` ReferenceError xatosi yuzaga kelayotgan edi.
- **Sababi:** Balanslarni hisoblashda ishlatilgan `patientCurrentTotals` state o'zgaruvchisi va uning setter funksiyasi `MobilePaymentsV2.jsx` tarkibida e'lon qilinmay (useState) qolib ketgan edi.
- **Qanday tuzatildi:** `MobilePaymentsV2.jsx` boshiga `const [patientCurrentTotals, setPatientCurrentTotals] = useState({});` e'lon qilingan qator qo'shildi va u to'liq ishlaydigan holatga keltirildi.
- **Qaytalamaslik choralari:** Mobil sahifalardagi to'lov yoki o'xshash moliya modullarini refaktor qilganda, ishlatilgan barcha hisob-kitob state o'zgaruvchilari to'liq e'lon qilinganligini har doim tekshiring.

### 👤 Bemor ma'lumotlari (Patients) - Ismlarni avtomatik bosh harflarga o'tkazish va manzil validationi
- **Sana:** 2026-08-17
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/PatientModal.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/PatientModal.jsx)
  - [`src/components/patients/NewPatientFlow.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/NewPatientFlow.jsx)
  - [`src/pages/PatientProfile.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/PatientProfile.jsx)
  - [`src/lib/utils.js`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/lib/utils.js)
- **Muammo Tavsifi:** 
  - Bemor ismi kiritilayotganda bosh/kichik harflar aralashib ketgan holda yozilsa ham (masalan: `aBDURASHIDOV kAMOL`), uni avtomatik bosh harflarga (**`Abdurashidov Kamol`**) o'tkazish talab qilindi. Keyinchalik, foydalanuvchi yozib tugatishini kutmasdan, yozish jarayonida (on change) vizual tarzda bosh harflarga o'tishi istaldi.
  - Manzil maydoniga faqat raqamlar yoki tasodifiy harflardan iborat noto'g'ri qiymatlar kiritilmasligi uchun qat'iy tekshiruv (validation) kerak edi.
  - Bemor profilidagi telefon raqami yonida professional aloqa tugmalari yo'q edi.
- **Sababi:** Dasturning dastlabki shaklida ushbu foydalanish qulayligi (UX/data validation) va tezkor aloqa tugmalari nazarda tutilmagan edi. Emojili tugmalar esa professional ko'rinishga ega emas va mayda edi.
- **Qanday tuzatildi:** 
  - `src/lib/utils.js` fayliga `capitalizeAsYouType` funksiyasi qo'shildi. U foydalanuvchi yozayotgan paytning o'zidayoq (onChange hodisasida) bosh harflarni to'g'rilab, bo'shliqlarni buzmasdan saqlab turadi.
  - `PatientModal.jsx` va `NewPatientFlow.jsx` oynalaridagi ism-familiya kiritish maydonlariga `onChange` va `onBlur` hodisalari ulanib, real vaqtda bosh harflar formatlanadigan qilindi.
  - `PatientProfile.jsx` da telefon raqam yoniga emojilar o'rniga haqiqiy, kattaroq (`w-8 h-8`) va chiroyli SVG piktogrammalari (firuza rangli Lucide `Phone` va moviy rangli Telegram samolyot ikonalari) qo'yildi.
- **Qaytalamaslik choralari:** Bemorlar profilini yoki ma'lumotlarini o'zgartirganda validation qoidalariga rioya etilishini va avtomatik korreksiyalarni aslo o'chirib qo'ymang.

### 🔤 Xizmatlar va Lidlar (Services & Leads) - Imlo xatolari va sarlavha kesilishi
- **Sana:** 2026-08-17
- **Tuzatilgan Fayllar:**
  - [`src/pages/Services.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/Services.jsx)
  - [`src/utils/seedData.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/utils/seedData.jsx)
  - [`src/api/base44Client.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/api/base44Client.jsx)
- **Muammo Tavsifi:** 
  - Xizmatlar sahifasidagi sarlavha ("Katalog, narxlar va kategoriyalarni professional boshqarish") katta letter-spacing tufayli ekranga sig'may chap tomondan kesilib qolgan edi (`EGORIYALARNI PROFESSIONAL BOSHQARISH`).
  - Xizmat nomlarida, uchrashuvlarda, rejalar va lidlarda `1 ildizli tihsalr`, `Aqil Tish olish3`, `Briketlar`, `Kostny blok` va `Yatratildi` kabi imlo xatolari va ruscha so'z aralashishlari bor edi.
- **Sababi:** 
  - Sarlavha CSS xususiyatlarida o'ta katta tracking (harflar oralig'i) va matnni cheklovchi layout ishlatilgan.
  - Ma'lumotlar bazasi (mock/seed) seeder fayllari va foydalanuvchining lokal brauzer xotirasida (LocalStorage) eski noto'g'ri yozilgan ma'lumotlar saqlanib qolgan.
- **Qanday tuzatildi:** 
  - `Services.jsx` sarlavha konteyneri moslashuvchan qilinib, `tracking-wider ml-1 whitespace-normal break-words` stiliga o'tkazildi.
  - `seedData.jsx` seederidagi xatolar to'g'rilandi.
  - `base44Client.jsx` dagi `initializeSystem` funksiyasiga maxsus avtomatik korreksiya migratsiya skripti qo'shildi. Skript loyiha yuklanganda LocalStorage bazasidagi `1 ildizli tihsalr`, `Aqil Tish olish3`, `Briketlar`, `Kostny blok` va `Yatratildi` kabi xatolarni avtomatik o'zbekcha to'g'ri atamalarga (`1 ildizli tishlar`, `Aql tishini olish`, `Breketlar`, `Suyak bloki`, `Yaratildi`) o'zgartiradi.
- **Qaytalamaslik choralari:** Yangi tibbiy xizmatlar yoki eslatmalar kiritilganda doimo imlo va professional atamalarga diqqat qiling, kiritiladigan sarlavhalarda esa o'ta katta letter-spacing (`tracking`) dan qoching.

### 💳 Bemor Qo'shish (NewPatientFlow) - Chegirma qo'shilganda qarz miqdori ro'yxatda darhol yangilanmasligi
- **Sana:** 2026-08-16
- **Tuzatilgan Fayllar:**
  - [`src/components/patients/NewPatientFlow.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/NewPatientFlow.jsx)
- **Muammo Tavsifi:** Yangi bemor qo'shilganda, 4-bosqichda chegirma (discount) tanlansa yoki qo'llanilsa, bemorning yangi chegirmali qarz miqdori asosiy bemorlar ro'yxati (Patients.jsx) sahifasida darhol yangilanmasligi, faqatgina ma'lum vaqt o'tgach (kesh muddati tugagach yoki sahifa yangilangach) ko'rinishi kuzatilgan.
- **Sababi:** Yangi bemor va reja yaratilganda 3-bosqich oxirida `onSaved()` chaqirilib, keshlar (React Query) yangilangan edi, ammo 4-bosqichda chegirma qo'llanilganda (`handleApplyDiscount`) backend DB yangilansa-da, `onSaved()` qayta chaqirilmagan. Modal yopilganda ham faqat `handleClose()` chaqirilib, keshlar yangilanishsiz qolgan.
- **Qanday tuzatildi:** `NewPatientFlow.jsx` faylidagi `handleApplyDiscount` funksiyasi ichida bemor qarzi bazada muvaffaqiyatli yangilangandan so'ng, `onSaved()` (agar mavjud bo'lsa) chaqiriladigan qilindi va u `useCallback` dependency arrayiga qo'shildi.
- **Qaytalamaslik choralari:** Bemor yoki uning to'lovi/qarzi bilan bog'liq har qanday o'zgarishlar modal ichida bajarilganda, har doim parent sahifadagi keshlar yangilanishi uchun `onSaved()` yoki tegishli invalidation chaqirilishini ta'minlang.

### ⚡ Bemor Profili (Patient Profile) - Renders va sekin data loading (lag) muammosi
- **Sana:** 2026-08-15
- **Tuzatilgan Fayllar:**
  - [`src/pages/PatientProfile.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/pages/PatientProfile.jsx)
  - [`src/components/patients/ProfessionalOdontogram.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/ProfessionalOdontogram.jsx)
  - [`src/components/patients/PatientPayments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/PatientPayments.jsx)
  - [`src/components/patients/PatientAppointments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/PatientAppointments.jsx)
  - [`src/components/patients/PatientTreatments.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/PatientTreatments.jsx)
  - [`src/components/patients/PatientNotes.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/components/patients/PatientNotes.jsx)
  - [`src/api/base44Client.jsx`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/src/api/base44Client.jsx)
- **Muammo Tavsifi:** Bemor profili sahifasida tablar almashtirilganda yoki eslatma yozilganda sayt qotishi, CPU 100% yuklanishi va tab almashtirish sekinligi kuzatilgan. Shuningdek, ma'lumotlarni parallel yuklash sekin kechib, ma'lumotlar uzoq vaqt chiqmay qolgan.
- **Sababi:** 
  - Radix tablari barcha tab tarkibidagi heavy komponentlarni (odontogramlar, to'lovlar, qabullar ro'yxati) DOM-da hidden qilib ushlab turgan va har bir parent re-renderida hammasini boshqatdan render qilgan.
  - Odontogramma propslarida (`onToothClick`, `selectedTeeth={[]}`, `onOcclusionNotesChange`) inline obektlar va arrow funksiyalar yozilganligi tufayli memoization buzilgan.
  - Har safar sahifa yuklanganda shifokorlar va xizmatlar ro'yxati (static data) qayta-qayta filter API orqali chaqirilgan.
  - `base44Client` ning `.filter()` metodida `RequestCache` bo'lmagan, bu har safar tab o'zgarishi va yuklanishda Supabase ga parallel duplicate so'rovlar yuborilishiga olib kelgan.
- **Qanday tuzatildi:** 
  - Har bir tab tarkibi `{activeTab === 'tabName' && ...}` orqali faqat aktiv tab uchun render qilinadigan qilindi (lazy load & unmount).
  - Barcha child komponentlar (`PatientPayments`, `PatientAppointments`, `PatientTreatments`, `PatientNotes`) `React.memo` bilan o'raldi.
  - Odontogramma propslari `useCallback` va `useMemo` yordamida stabillashtirildi.
  - Shifokorlar va xizmatlar ro'yxati modul-level `servicesCache` va `doctorsCache` o'zgaruvchilariga keshlandi.
  - `base44Client` dagi `.filter()` so'rovlari 30 soniyalik `RequestCache` drayveri bilan o'raldi hamda `create`/`update`/`delete` amallarida avtomatik invalidate qilindi.
- **Qaytalamaslik choralari:** 
  - Sahifadagi tablar va odontogramma propslariga o'zgartirish kiritganda inline funksiyalar yozmang (`useCallback` ishlating).
  - Heavy child komponentlarni har doim `React.memo` orqali eksport qiling.
  - API `.filter()` metodini o'zgartirganda kesh drayverini buzib qo'ymang.

### 💳 To'lovlar (Payments) - Stripe orqali to'lov miqdorini hisoblash xatosi va RLS cheklovi
- **Sana:** 2026-08-15
- **Tuzatilgan Fayllar:**
  - [`backend/src/payments/payments.service.ts`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/backend/src/payments/payments.service.ts)
  - [`CREATE_PAYMENTS_TABLE.sql`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/CREATE_PAYMENTS_TABLE.sql)
- **Muammo Tavsifi:** To'lovlar bo'limida foydalanuvchilar o'zlariga tegishli bo'lmagan klinikaning to'lov ma'lumotlarini ko'ra olishi va Stripe orqali hisoblangan summaning sent (cents) va dollar o'rtasidagi tafovut tufayli 100 barobar kam yoki ko'p o'tishi kuzatilgan.
- **Sababi:** Database darajasida Row Level Security (RLS) faollashtirilmagan edi va Stripe API-ga summani yuborishda dollar qiymati butun son sifatida to'g'ridan-to'g'ri sent o'rniga yuborilgan (Stripe summani doim eng kichik pul birligida kutadi, masalan 10.00$ uchun 1000 yuborilishi kerak).
- **Qanday tuzatildi:** 
  - RLS qoidalari bazada faollashtirildi, `X-Clinic-ID` orqali faqat so'rov yuborgan klinikaning to'lovlari ko'rinadigan qilindi.
  - Kodda Stripe to'lov miqdori `Math.round(amount * 100)` ko'rinishida yuboriladigan qilindi.
- **Qaytalamaslik choralari:** 
  - Stripe so'rovlariga o'zgartirish kiritganda, summani hisoblaydigan joyda `* 100` ko'paytuvchisini olib tashlamang.
  - SQL fayllarida RLS qoidalarini (Row Level Security) har bir yangi jadval uchun doim yoqing.

---

### 📅 Qabullar (Appointments) - Bir vaqtga ikki marta yozilish (Double Booking) xatosi
- **Sana:** 2026-08-15
- **Tuzatilgan Fayllar:**
  - [`backend/src/appointments/appointments.service.ts`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/backend/src/appointments/appointments.service.ts)
- **Muammo Tavsifi:** Shifokor qabuli vaqtini belgilashda bir vaqtning o'ziga bir nechta bemor yozilib qolayotgan edi.
- **Sababi:** Yangi qabul yaratilayotganda bazadagi mavjud qabullar bilan vaqtlar kesishuvi (conflict checks) to'g'ri tekshirilmagan edi.
- **Qanday tuzatildi:** Vaqtlar oralig'ini tekshiruvchi validator qo'shildi: `startTime < newEndTime && endTime > newStartTime` sharti orqali kesishish tekshirildi.
- **Qaytalamaslik choralari:** Qabullar vaqtini tahrirlaydigan har qanday metodda kesishuv tekshiruvini (appointment conflicts check) aslo o'chirmang.

---

## 📝 Yangi muammoni qo'shish andozasi (Template)
Yangi xato tuzatilganda quyidagi andozadan foydalanib eng tepaga qo'shing:

```markdown
### [Komponent nomi] - [Qisqacha tavsif]
- **Sana:** YYYY-MM-DD
- **Tuzatilgan Fayllar:**
  - [`fayl_yo'li`](file:///c:/Users/aveks/Desktop/app%20shahobidin%204/fayl_yo'li)
- **Muammo Tavsifi:** [Nima buzilgan edi, qanday alomatlar bor edi?]
- **Sababi:** [Xato nima sababdan kelib chiqqan edi?]
- **Qanday tuzatildi:** [Muammo qanday hal etildi, qaysi kod o'zgartirildi?]
- **Qaytalamaslik choralari:** [Kelajakda bu xato yana kelib chiqmasligi uchun nimalarga e'tibor berish kerak?]
```

## redesign/mobile-patient-profile-pro (2026-09-10)
- Mobile patient profile UI: sticky teal header, identity strip, debt card, 3 action cards, always-visible FDI odontogram + tooth card, tabs Tarix/Reja/To'lovlar/Implant
- Colors aligned to Chairside (#14b8a6 / #0d9488 / #0f172a)
- NativeMobileLayout hides global header on /patients/:id
- No CRM business-logic changes
