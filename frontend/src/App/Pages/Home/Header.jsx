import { useNavigate, useLocation } from "react-router-dom";
import { useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import {
  BookOpenIcon,
  ClipboardDocumentListIcon,
  ChartBarIcon,
  DocumentCheckIcon,
  DocumentTextIcon,
  RocketLaunchIcon,
  Squares2X2Icon,
  UserIcon,
} from "@heroicons/react/24/outline";
import {
  canAccessTeacherResultsHistory,
  canSeeResultsHistoryNav,
} from "../../../utils/auth/currentUser.js";
import DarkLightSwitcher from "../../Companents/Switcher/DarkLightSwitcher.jsx";

const getAccessToken = () => {
  try {
    return JSON.parse(localStorage.getItem("token"))?.access ?? null;
  } catch {
    return null;
  }
};

const buildGroupCertificateReportUrl = (group, days) => {
  const apiBase = String(import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");
  const params = new URLSearchParams({ group, days });

  return `${apiBase}/api/reports/group-certificate-word/?${params.toString()}`;
};

const getReportFileName = (response, group, days) => {
  const contentDisposition = response.headers.get("content-disposition") ?? "";
  const utf8FileName = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const regularFileName = contentDisposition.match(/filename="?([^";]+)"?/i)?.[1];

  if (utf8FileName) {
    try {
      return decodeURIComponent(utf8FileName);
    } catch {
      return utf8FileName;
    }
  }

  return regularFileName || `group-${group}-${days}-days-certificate-report.docx`;
};

const downloadReportFile = (blob, fileName) => {
  const fileUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = fileUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();

  window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
};

const Header = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const showResultsHistoryButton = canSeeResultsHistoryNav();
  const showGroupReportButton = canAccessTeacherResultsHistory();
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportForm, setReportForm] = useState({
    group: "",
    days: "",
  });
  const [isReportLoading, setIsReportLoading] = useState(false);

  const isActive = (path) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  const isResultsHistoryActive =
    isActive("/results-history") ||
    isActive("/teacher/results-history") ||
    isActive("/student/results-history") ||
    isActive("/admin/results-history");

  const handleReportInputChange = (event) => {
    const { name, value } = event.target;

    setReportForm((currentForm) => ({
      ...currentForm,
      [name]: value,
    }));
  };

  const handleReportSubmit = async (event) => {
    event.preventDefault();

    const group = reportForm.group.trim();
    const days = reportForm.days.trim();

    if (!group || !days) return;

    setIsReportLoading(true);

    try {
      const accessToken = getAccessToken();
      const response = await axios.get(buildGroupCertificateReportUrl(group, days), {
        responseType: "blob",
        headers: accessToken
          ? {
              Authorization: `Bearer ${accessToken}`,
            }
          : undefined,
      });
      const result = response.data;

      downloadReportFile(result, getReportFileName(response, group, days));
      console.log("Guruh sertifikat hisoboti:", {
        group,
        days,
        result,
      });
      setIsReportModalOpen(false);
      toast.success("Muvaffaqiyatli ma'lumot yuklandi.");
    } catch (error) {
      console.error("Guruh sertifikat hisobotini olishda xatolik:", error);
      toast.error("Ma'lumotni yuklashda xatolik yuz berdi.");
    } finally {
      setIsReportLoading(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-50 w-full border-b border-gray-200 bg-white/95 backdrop-blur-md transition-colors duration-300 dark:border-gray-800 dark:bg-gray-950/95">
        <div className="app-shell app-shell-gutter">
          <div className="h-16 flex items-center justify-between">
            {/* Logo Section */}
            <div
              onClick={() => navigate("/")}
              className="flex items-center gap-2.5 cursor-pointer group"
            >
              <div className="flex items-center justify-center transition-all group-hover:scale-[1.02]">
                <img
                  src="/smart-elearn-black.png"
                  alt="eLearn"
                  className="h-10 w-auto object-contain dark:hidden md:h-11"
                />
                <img
                  src="/smart-elearn.png"
                  alt="eLearn"
                  className="hidden h-10 w-auto object-contain dark:block md:h-11"
                />
              </div>
            </div>

            {/* Navigation Section */}
            <div className="flex items-center gap-2 overflow-x-auto">
              <button onClick={() => navigate("/intellect")} className="flex items-center gap-2 rounded-lg bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200"><Squares2X2Icon className="h-4 w-4" />Intellekt</button>
              {showResultsHistoryButton ? (
                <button
                  onClick={() => navigate("/results-history")}
                  className={`shrink-0 flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all ${
                    isResultsHistoryActive
                      ? "bg-[#163F8F]/10 dark:bg-[#163F8F]/15 text-[#163F8F]"
                      : "text-[#163F8F] hover:bg-[#163F8F]/8 dark:hover:bg-[#163F8F]/12"
                  }`}
                >
                  <ChartBarIcon className="w-5 h-5" />
                  <span className="hidden md:block">Test Natijalari</span>
                </button>
              ) : null}

              {showGroupReportButton ? (
                <button
                  onClick={() => setIsReportModalOpen(true)}
                  className="shrink-0 flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold text-[#163F8F] transition-all hover:bg-[#163F8F]/8 dark:hover:bg-[#163F8F]/12"
                >
                  <DocumentTextIcon className="w-5 h-5" />
                  <span className="hidden md:block">Guruh hisoboti</span>
                </button>
              ) : null}

              <button
                onClick={() => navigate("/dashboard")}
                className={`shrink-0 flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all ${
                  isActive("/dashboard")
                    ? "bg-[#163F8F]/10 dark:bg-[#163F8F]/15 text-[#163F8F]"
                    : "text-[#163F8F] hover:bg-[#163F8F]/8 dark:hover:bg-[#163F8F]/12"
                }`}
              >
                <Squares2X2Icon className="w-5 h-5" />
                <span className="hidden md:block">Dashboard</span>
              </button>

              {/* Action: Clear Storage (Debug Tool) */}
    
              {/* Lessons Link */}
              <button
                onClick={() => navigate("/categories")}
                className={`shrink-0 flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all ${
                  isActive("/categories")
                    ? "bg-[#163F8F]/10 dark:bg-[#163F8F]/15 text-[#163F8F]"
                    : "text-[#163F8F] hover:bg-[#163F8F]/8 dark:hover:bg-[#163F8F]/12"
                }`}
              >
                <BookOpenIcon className="w-5 h-5" />
                <span className="hidden md:block">Darslar</span>
              </button>

              {/* Quiz Link */}
              <button
                onClick={() => navigate("/quiz")}
                className={`shrink-0 flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all ${
                  isActive("/quiz")
                    ? "bg-[#163F8F]/10 dark:bg-[#163F8F]/15 text-[#163F8F]"
                    : "text-[#163F8F] hover:bg-[#163F8F]/8 dark:hover:bg-[#163F8F]/12"
                }`}
              >
                <ClipboardDocumentListIcon className="w-5 h-5" />
                <span className="hidden md:block">Umumiy testlar</span>
              </button>

              <button
                onClick={() => navigate("/live-quiz")}
                className={`shrink-0 flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all ${
                  isActive("/live-quiz")
                    ? "bg-[#163F8F]/10 dark:bg-[#163F8F]/15 text-[#163F8F]"
                    : "text-[#163F8F] hover:bg-[#163F8F]/8 dark:hover:bg-[#163F8F]/12"
                }`}
              >
                <RocketLaunchIcon className="w-5 h-5" />
                <span className="hidden md:block">Jonli test</span>
              </button>

              {/* Profile Link */}
              <button
                onClick={() => navigate("/profile")}
                className={`shrink-0 flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm ${
                  isActive("/profile")
                    ? "bg-gray-900 dark:bg-white text-white dark:text-gray-900"
                    : "bg-indigo-600 hover:bg-indigo-700 text-white"
                }`}
              >
                <UserIcon className="w-5 h-5" />
                <span className="hidden md:block">Profil</span>
              </button>

              {/* Certificates Link */}
              <button
                onClick={() => navigate("/cer")}
                className={`shrink-0 flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm ${
                  isActive("/cer")
                    ? "bg-gray-900 dark:bg-white text-white dark:text-gray-900"
                    : "bg-indigo-600 hover:bg-indigo-700 text-white"
                }`}
              >
                <DocumentCheckIcon className="w-5 h-5" />
                <span className="hidden md:block">Sertifikatlar</span>
              </button>

              <DarkLightSwitcher className="shrink-0 max-[1799px]:flex min-[1800px]:hidden" />
            </div>
          </div>
        </div>
      </header>

      {isReportModalOpen ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 px-4 py-6"
          onClick={() => setIsReportModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl dark:bg-gray-900"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                  Guruh sertifikat hisoboti
                </h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  Guruh va kunlar sonini kiriting.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="rounded-lg px-3 py-1.5 text-sm font-semibold text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-white"
              >
                X
              </button>
            </div>

            <form onSubmit={handleReportSubmit} className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-gray-700 dark:text-gray-200">
                  Guruh
                </span>
                <input
                  name="group"
                  value={reportForm.group}
                  onChange={handleReportInputChange}
                  placeholder="Guruhni kiriting"
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition-colors placeholder:text-gray-400 focus:border-[#163F8F] focus:ring-2 focus:ring-[#163F8F]/15 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                  required
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-gray-700 dark:text-gray-200">
                  Oxirgi necha kun
                </span>
                <input
                  type="number"
                  min="1"
                  name="days"
                  value={reportForm.days}
                  onChange={handleReportInputChange}
                  placeholder="Kunlar sonini kiriting"
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition-colors placeholder:text-gray-400 focus:border-[#163F8F] focus:ring-2 focus:ring-[#163F8F]/15 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
                  required
                />
              </label>

              <button
                type="submit"
                disabled={isReportLoading}
                className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isReportLoading ? "Yuklanmoqda..." : "Ma'lumot olish"}
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
};

export default Header;

