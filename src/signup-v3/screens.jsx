import { Building2, Check, CreditCard, Stethoscope, User } from 'lucide-react';
import {
  AccountLine, Field, Help, Lockup, PasswordInput, PhoneInput, Primary, Question, RoleCard, Screen, TextInput,
} from './ui';
import { CITIES, PLANS, SPECIALTIES, formatPhone, money, passwordRules, planById } from './validate';

function Foot({ onLogin, onRegister, onHelp, hasAccount }) {
  return (
    <>
      <div className="ev3-grow" />
      {hasAccount ? (
        <AccountLine prompt="Hisobingiz bormi?" action="Kirish" onClick={onLogin} />
      ) : (
        <AccountLine prompt="Hisobingiz yo'qmi?" action="Ro'yxatdan o'tish" onClick={onRegister} />
      )}
      <Help onClick={onHelp} />
    </>
  );
}

export function SplashScreen() {
  return (
    <Screen title="EvroDent CRM">
      <div className="ev3-grow" />
      <Lockup />
      <p className="ev3-sub">Yuklanmoqda…</p>
      <div className="ev3-grow" />
    </Screen>
  );
}

export function LoginScreen({ form, set, error, onSubmit, onForgot, onRegister, onHelp, onTip, onGoogle }) {
  return (
    <Screen title="Kirish" subtitle="Hisobingizga kirish uchun ma'lumotlarni kiriting">
      <Lockup />
      <form className="ev3-body" onSubmit={onSubmit}>
        <Field label="Klinika ID" required error={error} extra={<Question label="Klinika ID ni administratoringizdan oling" onClick={onTip} />}>
          <TextInput name="clinicId" value={form.clinicId} onChange={(v) => set({ clinicId: v })} placeholder="Masalan: XXXX-0000" autoComplete="organization" bad={!!error} icon={<Building2 size={18} color="#5b6577" />} />
        </Field>
        <Field label="Foydalanuvchi nomi" required>
          <TextInput name="username" value={form.username} onChange={(v) => set({ username: v })} placeholder="Foydalanuvchi nomingiz" autoComplete="username" icon={<User size={18} color="#5b6577" />} />
        </Field>
        <Field label="Parol" required>
          <PasswordInput value={form.password} onChange={(v) => set({ password: v })} />
        </Field>
        <div className="ev3-row">
          <button type="button" className="ev3-check" onClick={() => set({ remember: !form.remember })}>
            <span className={`ev3-box${form.remember ? ' on' : ''}`}>{form.remember ? <Check size={14} /> : null}</span>
            Meni eslab qolish
          </button>
          <button type="button" className="ev3-link" onClick={onForgot}>Parolni unutdingizmi?</button>
        </div>
        {form.tip ? <p className="ev3-note">Klinika ID'ni administratoringizdan oling</p> : null}
        <Primary type="submit">Kirish</Primary>
        <div className="ev3-or">yoki</div>
        <button type="button" className="ev3-google" onClick={onGoogle}>Google bilan davom etish</button>
      </form>
      <Foot onRegister={onRegister} onHelp={onHelp} />
    </Screen>
  );
}

export function RoleScreen({ role, onRole, onNext, onLogin, onHelp, onGoogle }) {
  return (
    <Screen title="Ro'yxatdan o'tish" subtitle="1-qadam: o'zingizga mos rolni tanlang">
      <p className="ev3-h2">Kim sifatida ro'yxatdan o'tasiz?</p>
      <RoleCard title="Klinika egasi" text="Yangi klinika ochish" selected={role === 'owner'} onClick={() => onRole('owner')} icon={<Building2 size={26} />} />
      <RoleCard title="Shifokor yoki xodim" text="Mavjud klinikaga qo'shilish" selected={role === 'staff'} onClick={() => onRole('staff')} icon={<Stethoscope size={26} />} />
      <div className="ev3-note"><span>14 kunlik bepul sinov — Klinika egalari uchun barcha tariflarda</span></div>
      <Primary disabled={!role} onClick={onNext}>Davom etish</Primary>
      {!role ? <p className="ev3-why">Davom etish uchun rolni tanlang</p> : null}
      <div className="ev3-or">yoki</div>
      <button type="button" className={`ev3-google${!role ? ' dis' : ''}`} disabled={!role} onClick={onGoogle}>Google bilan davom etish</button>
      {!role ? <p className="ev3-why">Davom etish uchun rolni tanlang</p> : null}
      <Foot hasAccount onLogin={onLogin} onHelp={onHelp} />
    </Screen>
  );
}

export function OwnerScreen({ form, errors, set, onSubmit, onRole, onLogin, onHelp, onGoogle }) {
  return (
    <Screen title="Ro'yxatdan o'tish" subtitle="Klinikangizni tez ulang" showMark>
      <div className="ev3-chip">Klinika egasi <button type="button" onClick={onRole}>O'zgartirish</button></div>
      <span className="ev3-trial">14 kun bepul</span>
      <form className="ev3-body" onSubmit={onSubmit}>
        <Field label="Klinika nomi" required error={errors.clinicName}>
          <TextInput name="clinicName" value={form.clinicName} onChange={(v) => set({ clinicName: v })} placeholder="Klinikangiz nomi" bad={!!errors.clinicName} />
        </Field>
        <Field label="Ism familiya" required error={errors.name}>
          <TextInput name="name" value={form.name} onChange={(v) => set({ name: v })} placeholder="Ism va familiyangiz" bad={!!errors.name} />
        </Field>
        <Field label="Telefon raqami" required error={errors.phone}>
          <PhoneInput value={form.phone} onChange={(v) => set({ phone: formatPhone(v) })} bad={!!errors.phone} />
        </Field>
        <Field label="Shahar / viloyat" hint="(ixtiyoriy)" error={errors.city}>
          <div className="ev3-input">
            <select aria-label="Shahar / viloyat" value={form.city} onChange={(event) => set({ city: event.target.value })}>
              <option value="">Tanlang</option>
              {CITIES.map((city) => <option key={city} value={city}>{city}</option>)}
            </select>
          </div>
        </Field>
        <Field label="Login" required error={errors.username}>
          <TextInput name="username" value={form.username} onChange={(v) => set({ username: v.toLowerCase() })} placeholder="dilshod.k" autoComplete="username" bad={!!errors.username} />
        </Field>
        <Field label="Parol" required error={errors.password}>
          <PasswordInput name="new-password" value={form.password} onChange={(v) => set({ password: v })} placeholder="8+ belgi" bad={!!errors.password} />
        </Field>
        <button type="button" className="ev3-check" onClick={() => set({ consent: !form.consent })}>
          <span className={`ev3-box${form.consent ? ' on' : ''}`}>{form.consent ? <Check size={14} /> : null}</span>
          <span>Foydalanish shartlari va Maxfiylik siyosatiga roziman</span>
        </button>
        {errors.consent ? <p className="ev3-err">{errors.consent}</p> : null}
        <Primary type="submit">14 kun bepul boshlash</Primary>
        <div className="ev3-or">yoki</div>
        <button type="button" className="ev3-google" onClick={onGoogle}>Google bilan davom etish</button>
      </form>
      <Foot hasAccount onLogin={onLogin} onHelp={onHelp} />
    </Screen>
  );
}

export function DoctorScreen({ form, errors, lookup, set, onSubmit, onRole, onLogin, onHelp, onMissing }) {
  return (
    <Screen title="Ro'yxatdan o'tish" subtitle="Mavjud klinikaga qo'shiling" showMark>
      <div className="ev3-chip">Shifokor yoki xodim <button type="button" onClick={onRole}>O'zgartirish</button></div>
      <form className="ev3-body" onSubmit={onSubmit}>
        <Field
          label="Klinika ID"
          required
          error={errors.clinicId || (lookup === 'missing' ? 'Bunday Klinika ID topilmadi' : '')}
          ok={lookup === 'found' ? `Klinika topildi: ${form.clinicName}` : ''}
          extra={<Question label="Klinika ID ni administratoringizdan so'rang" onClick={() => set({ tip: !form.tip })} />}
        >
          <TextInput name="clinicId" value={form.clinicId} onChange={(v) => set({ clinicId: v, clinicName: '' })} placeholder="Klinika ID" bad={lookup === 'missing'} good={lookup === 'found'} />
        </Field>
        <button type="button" className="ev3-link" onClick={onMissing}>Klinika ID'm yo'q</button>
        {form.sheet ? (
          <div className="ev3-sheet">
            Klinika ID'ni klinika administratoringizdan so'rang.
            <button type="button" className="ev3-link" onClick={onRole}>Klinika ochish</button>
          </div>
        ) : null}
        <Field label="Ism familiya" required error={errors.name}>
          <TextInput value={form.name} onChange={(v) => set({ name: v })} placeholder="Ism va familiyangiz" bad={!!errors.name} />
        </Field>
        <Field label="Telefon raqami" required error={errors.phone}>
          <PhoneInput value={form.phone} onChange={(v) => set({ phone: formatPhone(v) })} bad={!!errors.phone} />
        </Field>
        <Field label="Mutaxassislik" required error={errors.specialty}>
          <div className="ev3-input">
            <select aria-label="Mutaxassislik" value={form.specialty} onChange={(event) => set({ specialty: event.target.value })}>
              <option value="">Tanlang</option>
              {SPECIALTIES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
        </Field>
        {form.specialty === 'boshqa' ? (
          <Field label="Boshqa mutaxassislik" required error={errors.specialtyOther}>
            <TextInput value={form.specialtyOther} onChange={(v) => set({ specialtyOther: v })} placeholder="Yozing" />
          </Field>
        ) : null}
        <Field label="Login" required error={errors.username}>
          <TextInput value={form.username} onChange={(v) => set({ username: v.toLowerCase() })} placeholder="aziza.r" bad={!!errors.username} />
        </Field>
        <Field label="Parol" required error={errors.password}>
          <PasswordInput value={form.password} onChange={(v) => set({ password: v })} placeholder="8+ belgi" bad={!!errors.password} />
        </Field>
        <Primary type="submit" disabled={lookup !== 'found'}>So'rov yuborish</Primary>
        {lookup !== 'found' ? <p className="ev3-why">Klinika topilmaguncha so'rov yuborilmaydi</p> : null}
      </form>
      <Foot hasAccount onLogin={onLogin} onHelp={onHelp} />
    </Screen>
  );
}

export function TariffScreen({ plan, onPlan, onNext, onLater, onBack }) {
  return (
    <Screen title="Tarifni tanlang" subtitle="Klinikangiz hajmiga mos tarifni tanlang" onBack={onBack}>
      <div className="ev3-ban"><div><b>14 kun bepul</b><span>Har qanday tarifni 14 kun bepul sinab ko'ring</span></div></div>
      {PLANS.map((item) => (
        <button key={item.id} type="button" className={`ev3-plan${plan === item.id ? ' on' : ''}`} onClick={() => onPlan(item.id)}>
          {item.popular ? <span className="ev3-pop">Ommabop</span> : null}
          <span className="ph">
            <span className="ev3-radio" style={plan === item.id ? { border: '7px solid #0e7a8b' } : undefined} />
            <span><h3>{item.name}</h3><p className="blurb">{item.blurb}</p></span>
            <span className="price"><b>{money(item.price)}</b><span>so'm/oy</span></span>
          </span>
          <ul>
            {item.intro ? <li style={{ fontWeight: 700, color: '#0c1222' }}>{item.intro}</li> : null}
            {item.features.map((feature) => <li key={feature}>✓ {feature}</li>)}
          </ul>
        </button>
      ))}
      <Primary onClick={onNext}>{planById(plan).name} bilan davom etish</Primary>
      <button type="button" className="ev3-link" style={{ alignSelf: 'center' }} onClick={onLater}>Keyinroq tanlash</button>
    </Screen>
  );
}

export function OrderScreen({ plan, until, consent, onConsent, onEdit, onNext, onBack, onHelp }) {
  const chosen = planById(plan);
  return (
    <Screen title="Buyurtmani tasdiqlash" subtitle="Tarif va karta ulashni tekshiring" onBack={onBack}>
      <div className="ev3-cardx">
        <p className="ev3-sub" style={{ textAlign: 'left' }}>TANLANGAN TARIF</p>
        <div className="ev3-kv"><b>{chosen.name}</b><button type="button" className="ev3-link" onClick={onEdit}>O'zgartirish</button></div>
        <p className="ev3-sub" style={{ textAlign: 'left' }}>{chosen.blurb}</p>
        <div className="ev3-kv"><span>Narx</span><b>{money(chosen.price)} so'm/oy</b></div>
        <div className="ev3-kv"><span>Bepul sinov</span><b>14 kun · {until} gacha</b></div>
      </div>
      <div className="ev3-cardx">
        <p className="ev3-sub" style={{ textAlign: 'left' }}>KARTA ULASH</p>
        <div className="ev3-kv"><span className="ev3-click">Click</span><span>Click orqali kartani ulash · Bugun pul yechilmaydi</span></div>
      </div>
      <button type="button" className="ev3-check" onClick={() => onConsent(!consent)}>
        <span className={`ev3-box${consent ? ' on' : ''}`}>{consent ? <Check size={14} /> : null}</span>
        <span>Foydalanish shartlari, Maxfiylik siyosati va har oylik avtomatik to'lovga roziman</span>
      </button>
      <div className="ev3-warn">14 kun bepul. 14-kundan so'ng {money(chosen.price)} so'm/oy kartangizdan avtomatik yechiladi.</div>
      <Primary disabled={!consent} onClick={onNext}>Kartani ulash va sinovni boshlash</Primary>
      {!consent ? <p className="ev3-why">Davom etish uchun shartlarga rozilik bildiring</p> : null}
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function CardScreen({ form, errors, set, onSubmit, onBack, onHelp, busy }) {
  return (
    <Screen title="Kartani ulash" subtitle="Bepul sinovni boshlash uchun kartangizni ulang" onBack={onBack}>
      <p className="ev3-note">Bugun pul yechilmaydi</p>
      <form className="ev3-body" onSubmit={onSubmit}>
        <Field label="Karta raqami" required error={errors.card}>
          <TextInput inputMode="numeric" autoComplete="cc-number" value={form.card} onChange={(v) => set({ card: v })} placeholder="0000 0000 0000 0000" bad={!!errors.card} icon={<CreditCard size={18} color="#5b6577" />} />
        </Field>
        <Field label="Amal qilish muddati" required error={errors.expiry}>
          <TextInput inputMode="numeric" autoComplete="cc-exp" value={form.expiry} onChange={(v) => set({ expiry: v })} placeholder="OO/YY" bad={!!errors.expiry} />
        </Field>
        <p className="ev3-sub" style={{ textAlign: 'left' }}>Uzcard/Humo kartasi · Click orqali xavfsiz ulanadi</p>
        <Primary type="submit" disabled={busy}>Kod olish</Primary>
      </form>
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function SmsScreen({ digits, phoneMask, seconds, error, onDigit, onResend, onSubmit, onBack, onHelp }) {
  return (
    <Screen title="SMS kodni kiriting" onBack={onBack}>
      <h2 className="ev3-h2">Tasdiqlash kodi</h2>
      <p className="ev3-sub">Click {phoneMask || '+998 •• ••• •• 67'} raqamiga kod yubordi</p>
      <div className="ev3-otp">
        {digits.map((digit, index) => (
          <input
            key={index}
            inputMode="numeric"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            maxLength={1}
            value={digit}
            aria-label={`Kod raqami ${index + 1}`}
            onChange={(event) => onDigit(index, event.target.value)}
          />
        ))}
      </div>
      {error ? <p className="ev3-err">{error}</p> : null}
      <button type="button" className="ev3-link" disabled={seconds > 0} onClick={onResend}>
        {seconds > 0 ? `Qayta yuborish (0:${String(seconds).padStart(2, '0')})` : 'Qayta yuborish'}
      </button>
      <Primary disabled={digits.join('').length < 6} onClick={onSubmit}>Tasdiqlash</Primary>
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function TrialScreen({ plan, until, amount, mask, onNext }) {
  const chosen = planById(plan);
  return (
    <Screen title="Bepul sinov">
      <div className="ev3-big" style={{ background: '#e8f6f8', color: '#067647' }}><Check size={42} /></div>
      <h2 className="ev3-h2">Sinov boshlandi</h2>
      <p className="ev3-sub">Tarif faollashtirildi · karta ulandi</p>
      <div className="ev3-cardx">
        <div className="ev3-kv"><span>Tarif</span><b>{chosen.name}</b></div>
        <div className="ev3-kv"><span>Birinchi yechish sanasi</span><b>{until}</b></div>
        <div className="ev3-kv"><span>Summa</span><b>{money(amount)} so'm/oy</b></div>
        <div className="ev3-kv"><span>Ulangan karta</span><b>Click · {mask || '•••• 0000'}</b></div>
      </div>
      <Primary onClick={onNext}>Davom etish</Primary>
    </Screen>
  );
}

export function CardErrorScreen({ plan, onRetry, onHelp, onLater }) {
  return (
    <Screen title="Karta ulash">
      <h2 className="ev3-h2">Karta ulanmadi</h2>
      <p className="ev3-sub">Kod noto'g'ri kiritildi yoki bu kartani ulab bo'lmadi. Kodni qayta kiriting yoki boshqa karta bilan urinib ko'ring.</p>
      <div className="ev3-cardx">
        <div className="ev3-kv"><span>Tarif</span><b>{planById(plan).name}</b></div>
        <div className="ev3-kv"><span>Bepul sinov</span><b>Karta ulangach boshlanadi</b></div>
      </div>
      <Primary onClick={onRetry}>Qayta urinish</Primary>
      <button type="button" className="ev3-link" onClick={onHelp}>Yordam</button>
      <button type="button" className="ev3-link" onClick={onLater}>Tarifni keyinroq tanlash</button>
    </Screen>
  );
}

export function CreatedScreen({ clinicId, onCopy, onShare, onDash }) {
  return (
    <Screen title="Klinika yaratildi">
      <h2 className="ev3-h2">Klinikangiz yaratildi</h2>
      <p className="ev3-sub">Klinika ID'ni shifokorlaringizga yuboring</p>
      <div className="ev3-id">
        <span>Klinika ID</span>
        <strong>{clinicId || '—'}</strong>
      </div>
      <div className="ev3-actions">
        <button type="button" onClick={onCopy}>Nusxalash</button>
        <button type="button" onClick={onShare}>Ulashish</button>
      </div>
      <div className="ev3-steps">
        <div><em>1</em>Shifokor qo'shish</div>
        <div><em>2</em>Birinchi qabulni yozish</div>
        <div><em>3</em>Kassani sozlash</div>
      </div>
      <Primary onClick={onDash}>Boshqaruv paneliga o'tish</Primary>
    </Screen>
  );
}

export function PendingScreen({ clinicId, clinicName, onCheck, onChange, onLogin }) {
  return (
    <Screen title="So'rov yuborildi">
      <h2 className="ev3-h2">So'rov yuborildi</h2>
      <p className="ev3-sub">Klinika administratori so'rovingizni ko'rib chiqadi</p>
      <div className="ev3-cardx">
        <div className="ev3-kv"><span>Klinika · {clinicId}</span><b>{clinicName}</b></div>
      </div>
      <p className="ev3-sub" style={{ textAlign: 'left' }}>KEYIN NIMA BO'LADI</p>
      <div className="ev3-steps">
        <div><em>1</em>Administrator so'rovni tasdiqlaydi</div>
        <div><em>2</em>Hisobingiz faollashadi</div>
        <div><em>3</em>Klinika ID, login va parol bilan kirasiz</div>
      </div>
      <Primary onClick={onCheck}>Holatni tekshirish</Primary>
      <button type="button" className="ev3-link" onClick={onChange}>Klinika ID'ni o'zgartirish</button>
      <button type="button" className="ev3-link" onClick={onLogin}>Kirish oynasiga</button>
    </Screen>
  );
}

export function ResetIdentityScreen({ who, setWho, clinicId, username, onClinic, onUser, onNext, onLogin, onHelp, error }) {
  return (
    <Screen title="Parolni tiklash" subtitle="1-qadam: hisobingizni aniqlaymiz">
      <p className="ev3-sub">Siz kimsiz?</p>
      <div className="ev3-seg">
        <button type="button" className={who === 'owner' ? 'on' : ''} onClick={() => setWho('owner')}>Klinika egasi</button>
        <button type="button" className={who === 'staff' ? 'on' : ''} onClick={() => setWho('staff')}>Shifokor/xodim</button>
      </div>
      <Field label="Klinika ID" required error={error}>
        <TextInput value={clinicId} onChange={onClinic} placeholder="Masalan: XXXX-0000" />
      </Field>
      <Field label="Foydalanuvchi nomi" required>
        <TextInput value={username} onChange={onUser} placeholder="Foydalanuvchi nomingiz" />
      </Field>
      <Primary onClick={onNext}>Davom etish</Primary>
      <p className="ev3-sub">Shifokor yoki xodim bo'lsangiz, parolni klinika administratori tiklaydi.</p>
      <button type="button" className="ev3-link" onClick={onLogin}>Kirish oynasiga qaytish</button>
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function ResetStaffScreen({ onLogin, onHelp }) {
  return (
    <Screen title="Parolni tiklash" subtitle="1-qadam: hisobingizni aniqlaymiz">
      <h2 className="ev3-h2">Parolni klinika administratori tiklaydi</h2>
      <p className="ev3-sub">Klinikangiz administratoriga murojaat qiling. U sizga yangi vaqtinchalik parol beradi. Administratorga Klinika ID va foydalanuvchi nomingizni ayting.</p>
      <button type="button" className="ev3-link" onClick={onLogin}>Kirish oynasiga qaytish</button>
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function ResetOwnerScreen({ clinicId, username, password, onPassword, onSave, onLogin, onHelp }) {
  const rules = passwordRules(password);
  return (
    <Screen title="Yangi parol" subtitle="2-qadam: yangi parol o'rnating">
      <p className="ev3-sub">Klinika egasi · {clinicId}</p>
      <p className="ev3-sub">{username}</p>
      <Field label="Yangi parol" required>
        <PasswordInput value={password} onChange={onPassword} placeholder="Yangi parol" />
      </Field>
      <div className="ev3-rules">
        <span className={rules.length ? 'yes' : ''}>{rules.length ? '✓' : '○'} Kamida 8 ta belgi</span>
        <span className={rules.digit ? 'yes' : ''}>{rules.digit ? '✓' : '○'} Kamida 1 ta raqam</span>
      </div>
      <Primary disabled={!rules.length || !rules.digit} onClick={onSave}>Parolni saqlash</Primary>
      <button type="button" className="ev3-link" onClick={onLogin}>Kirish oynasiga qaytish</button>
      <Help onClick={onHelp} />
    </Screen>
  );
}

export function SupportScreen({ topic, message, onTopic, onMessage, onSend, onBack }) {
  const ready = topic && message.trim().length >= 10 && message.trim().length <= 1000;
  return (
    <Screen title="Yordam" subtitle="Savolingizni yozing, javob shu yerda keladi" onBack={onBack}>
      <Field label="Mavzu" required>
        <div className="ev3-input">
          <select aria-label="Mavzu" value={topic} onChange={(event) => onTopic(event.target.value)}>
            <option value="">Tanlang</option>
            <option>Kirish / ro'yxatdan o'tish</option>
            <option>Karta ulash va to'lov</option>
            <option>Tariflar</option>
            <option>Boshqa</option>
          </select>
        </div>
      </Field>
      <Field label="Xabar" required>
        <textarea aria-label="Xabar" value={message} onChange={(event) => onMessage(event.target.value)} placeholder="Savolingizni yoki muammoni yozing…" style={{ minHeight: 120, borderRadius: 12, border: '1px solid #e3e8ef', background: '#f3f5f8', padding: 12, font: '500 15px Inter, system-ui, sans-serif' }} />
      </Field>
      <Primary disabled={!ready} onClick={onSend}>Yuborish</Primary>
      {!ready ? <p className="ev3-why">Mavzu va xabar (10–1000 belgi) kerak</p> : null}
      <div className="ev3-cardx">
        <p className="ev3-sub" style={{ textAlign: 'left' }}>MENING MUROJAATLARIM</p>
        <p>Hozircha murojaatlar yo'q</p>
      </div>
      <div className="ev3-cardx">
        <p className="ev3-sub" style={{ textAlign: 'left' }}>ALOQA</p>
        <div className="ev3-kv"><span>Telefon</span><b>[ALOQA TELEFONI]</b></div>
        <div className="ev3-kv"><span>Ish vaqti</span><b>[ISH VAQTI]</b></div>
      </div>
    </Screen>
  );
}
