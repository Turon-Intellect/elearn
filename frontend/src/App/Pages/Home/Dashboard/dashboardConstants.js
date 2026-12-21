import {
  AcademicCapIcon,
  ArrowTrendingUpIcon,
  BookOpenIcon,
  ClipboardDocumentListIcon,
  DocumentCheckIcon,
  Squares2X2Icon,
  VideoCameraIcon,
} from "@heroicons/react/24/outline";

export const ROLE_META = {
  admin: {
    badge: "Admin paneli",
    title: "Platformadagi asosiy ko'rsatkichlar va nazorat markazi",
    description:
      "Foydalanuvchilar, kontent, test natijalari va audit oqimini bitta panelda kuzating.",
  },
  student: {
    badge: "Talaba paneli",
    title: "O'qish jarayoni, testlar va sertifikat holati bir joyda",
    description:
      "Qaysi kurslarda oldindasiz, qaysi testlar yaqin va sertifikatga eng yaqin kurslarni ko'ring.",
  },
  teacher: {
    badge: "O'qituvchi paneli",
    title: "Kurslar, talabalar jarayoni va test tahlili",
    description:
      "Darslaringiz bo'yicha jarayon, qiyin testlar va ko'rilish trendlarini kuzating.",
  },
};

export const TONE_STYLES = {
  blue: {
    shell:
      "border-blue-200/80 bg-blue-50/80 text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-200",
    icon: "bg-blue-600 text-white shadow-lg shadow-blue-500/30",
    accent: "bg-blue-600",
  },
  emerald: {
    shell:
      "border-emerald-200/80 bg-emerald-50/80 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200",
    icon: "bg-emerald-600 text-white shadow-lg shadow-emerald-500/30",
    accent: "bg-emerald-500",
  },
  amber: {
    shell:
      "border-amber-200/80 bg-amber-50/80 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100",
    icon: "bg-amber-500 text-white shadow-lg shadow-amber-500/30",
    accent: "bg-amber-400",
  },
  violet: {
    shell:
      "border-violet-200/80 bg-violet-50/80 text-violet-700 dark:border-violet-500/20 dark:bg-violet-500/10 dark:text-violet-200",
    icon: "bg-violet-500 text-white shadow-lg shadow-violet-500/30",
    accent: "bg-violet-500",
  },
};

export const ROLE_DISTRIBUTION_META = {
  teacher: {
    label: "O'qituvchilar",
    description: "Platformadagi o'qituvchilar ulushi",
    color: "#2563eb",
    gradientFrom: "#93c5fd",
    gradientTo: "#3b82f6",
    shell:
      "border-slate-200 bg-white/92 text-slate-700 hover:border-blue-200 hover:bg-blue-50/60 dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-200 dark:hover:border-blue-400/30 dark:hover:bg-blue-500/5",
    chip:
      "border-blue-200/80 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200",
  },
  student: {
    label: "Talabalar",
    description: "O'qishdagi asosiy foydalanuvchilar qatlami",
    color: "#0f766e",
    gradientFrom: "#6ee7b7",
    gradientTo: "#10b981",
    shell:
      "border-slate-200 bg-white/92 text-slate-700 hover:border-emerald-200 hover:bg-emerald-50/60 dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-200 dark:hover:border-emerald-400/30 dark:hover:bg-emerald-500/5",
    chip:
      "border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200",
  },
  admin: {
    label: "Adminlar",
    description: "Nazorat va boshqaruvdagi foydalanuvchilar",
    color: "#d97706",
    gradientFrom: "#fcd34d",
    gradientTo: "#f59e0b",
    shell:
      "border-slate-200 bg-white/92 text-slate-700 hover:border-amber-200 hover:bg-amber-50/60 dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-200 dark:hover:border-amber-400/30 dark:hover:bg-amber-500/5",
    chip:
      "border-amber-200/80 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100",
  },
  other: {
    label: "Boshqalar",
    description: "Asosiy rollardan tashqaridagi foydalanuvchilar",
    color: "#7c3aed",
    gradientFrom: "#c4b5fd",
    gradientTo: "#8b5cf6",
    shell:
      "border-slate-200 bg-white/92 text-slate-700 hover:border-violet-200 hover:bg-violet-50/60 dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-200 dark:hover:border-violet-400/30 dark:hover:bg-violet-500/5",
    chip:
      "border-violet-200/80 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200",
  },
};

export const CONTENT_INVENTORY_META = {
  categories: {
    badge: "Kategoriyalar",
    tone:
      "border-violet-200/80 bg-violet-50/80 text-violet-700 dark:border-violet-500/20 dark:bg-violet-500/10 dark:text-violet-200",
    accent: "bg-violet-500",
  },
  courses: {
    badge: "Kurslar",
    tone:
      "border-blue-200/80 bg-blue-50/80 text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-200",
    accent: "bg-blue-500",
  },
  sections: {
    badge: "Bo'limlar",
    tone:
      "border-sky-200/80 bg-sky-50/80 text-sky-700 dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-200",
    accent: "bg-sky-500",
  },
  videos: {
    badge: "Videolar",
    tone:
      "border-fuchsia-200/80 bg-fuchsia-50/80 text-fuchsia-700 dark:border-fuchsia-500/20 dark:bg-fuchsia-500/10 dark:text-fuchsia-200",
    accent: "bg-fuchsia-500",
  },
  section_quiz: {
    badge: "Bo'lim testi",
    tone:
      "border-emerald-200/80 bg-emerald-50/80 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200",
    accent: "bg-emerald-500",
  },
  category_quiz: {
    badge: "Kategoriya testi",
    tone:
      "border-amber-200/80 bg-amber-50/80 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100",
    accent: "bg-amber-400",
  },
  section_pass: {
    badge: "Bo'lim o'tishi",
    tone:
      "border-blue-200/80 bg-blue-50/80 text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-200",
    accent: "bg-blue-500",
  },
  category_pass: {
    badge: "Kategoriya o'tishi",
    tone:
      "border-emerald-200/80 bg-emerald-50/80 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200",
    accent: "bg-emerald-500",
  },
  completion: {
    badge: "Yakunlash",
    tone:
      "border-amber-200/80 bg-amber-50/80 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100",
    accent: "bg-amber-400",
  },
};

export const CONTENT_INVENTORY_ICONS = {
  categories: Squares2X2Icon,
  courses: AcademicCapIcon,
  sections: BookOpenIcon,
  videos: VideoCameraIcon,
  section_quiz: ClipboardDocumentListIcon,
  category_quiz: DocumentCheckIcon,
  section_pass: ClipboardDocumentListIcon,
  category_pass: DocumentCheckIcon,
  completion: ArrowTrendingUpIcon,
};

export const SIMPLIFIED_DASHBOARD_CARD_STYLES = {
  blue: {
    icon: "bg-sky-500 shadow-sky-500/30",
    line:
      "from-sky-500/70 via-sky-200/40 to-transparent dark:from-sky-300/70 dark:via-sky-400/10 dark:to-transparent",
    ribbon: "bg-sky-100 dark:bg-sky-400/20",
  },
  emerald: {
    icon: "bg-emerald-500 shadow-emerald-500/30",
    line:
      "from-emerald-500/70 via-emerald-200/40 to-transparent dark:from-emerald-300/70 dark:via-emerald-400/10 dark:to-transparent",
    ribbon: "bg-emerald-100 dark:bg-emerald-400/20",
  },
  amber: {
    icon: "bg-amber-500 shadow-amber-500/30",
    line:
      "from-amber-500/70 via-amber-200/40 to-transparent dark:from-amber-300/70 dark:via-amber-400/10 dark:to-transparent",
    ribbon: "bg-amber-100 dark:bg-amber-400/20",
  },
  violet: {
    icon: "bg-violet-500 shadow-violet-500/30",
    line:
      "from-violet-500/70 via-violet-200/40 to-transparent dark:from-violet-300/70 dark:via-violet-400/10 dark:to-transparent",
    ribbon: "bg-violet-100 dark:bg-violet-400/20",
  },
};
