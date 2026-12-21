export default function ExamSecurityGate({ security }) {
  return (
    <div className="flex min-h-[80vh] items-center justify-center bg-slate-50 p-5 dark:bg-slate-950">
      <section className="w-full max-w-xl space-y-5 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-2xl font-semibold">{security.started ? "Test oynasiga qayting" : "Test nazorati"}</h1>
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">Test to‘liq ekranda ishlaydi. Boshqa oynaga o‘tish, fokus yo‘qolishi, to‘liq ekrandan chiqish va cheklangan klaviatura amallari qayd etiladi.</p>
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">Savollarni nusxalash, chop etish va brauzer aniqlay oladigan skrinshot tugmalari cheklangan. Windows va boshqa qurilmalardagi barcha skrinshotlarni brauzer to‘liq to‘xtata olmaydi.</p>
        {!security.started ? <p className="text-sm text-slate-500">Test ochilgandan boshlab vaqt hisoblanadi. Davom etish uchun quyidagi tugmani bosing.</p> : null}
        {security.started ? <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900"><p>{security.message}</p><p className="mt-2">Qayd etilgan hodisalar: {security.count}. Javoblaringiz saqlanib turibdi; taymer davom etadi.</p></div> : null}
        {security.error ? <p role="alert" className="text-sm text-red-600">{security.error}</p> : null}
        <button onClick={() => void security.resume()} className="w-full rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white">{security.started ? "To‘liq ekranga qaytish" : "Qoidalarni tushundim, testni boshlash"}</button>
      </section>
    </div>
  );
}
