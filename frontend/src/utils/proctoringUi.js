export const proctorLimitations = "Oddiy brauzer operatsion tizim skrinshotini, ikkinchi monitorni va boshqa dasturlarni ishonchli aniqlay olmaydi. Brauzer xabari yoki AI taxmini mustaqil tasdiqlangan qoidabuzarlik emas.";
export const decisionOptions = [
  ["confirmed", "Qoidabuzarlik tasdiqlandi"], ["not_confirmed", "Qoidabuzarlik tasdiqlanmadi"], ["needs_attention", "Qo‘shimcha tekshiruv kerak"],
];
export const sessionLabels = { active: "Test davom etmoqda", submitted: "Topshirilgan", expired: "Vaqti tugagan", terminated: "Sessiya to‘xtatilgan" };
export const confidenceLabel = value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1 ? `${(value * 100).toFixed(1)}%` : "Qiymat berilmagan";
export const proctorTime = value => {
  if (!value || Number.isNaN(Date.parse(value))) return "—";
  return new Intl.DateTimeFormat("uz-UZ", { dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Tashkent" }).format(new Date(value));
};
