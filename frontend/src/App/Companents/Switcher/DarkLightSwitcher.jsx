import { useState, useEffect, useContext } from "react";
import { ThemeContext } from "../../../Context/Theme/ThemeContext";

const cn = (...classes) => classes.filter(Boolean).join(" ");

export default function ThemeToggleButton({ className = "" }) {
  const { dispatch } = useContext(ThemeContext);

  // 1. Logic remains valid
  const [theme, setTheme] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("theme") || "light";
    }
    return "light";
  });

  const isDark = theme === "dark";

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    localStorage.setItem("theme", theme);
    dispatch({ type: "setValue", payload: theme });
  }, [theme, isDark, dispatch]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "light" ? "dark" : "light"));
  };

  return (
    <button
      onClick={toggleTheme}
      aria-label="Toggle Dark Mode"
      className={cn(
        "group flex h-12 w-12 items-center justify-center rounded-full border border-gray-200 bg-white/80 backdrop-blur-md shadow-lg transition-all duration-300 ease-out hover:scale-110 hover:shadow-xl active:scale-90 dark:border-white/10 dark:bg-black/80 dark:shadow-black/50",
        className,
      )}
    >
      <div className="relative w-5 h-5 flex items-center justify-center">
        {/* Sun Icon */}
        <svg
          className={`absolute inset-0 w-full h-full text-orange-400 transition-all duration-500 transform ${
            isDark ? "rotate-90 opacity-0 scale-50" : "rotate-0 opacity-100 scale-100"
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="5" />
          <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
        </svg>

        {/* Moon Icon */}
        <svg
          className={`absolute inset-0 w-full h-full text-blue-300 transition-all duration-500 transform ${
            isDark ? "rotate-0 opacity-100 scale-100" : "-rotate-90 opacity-0 scale-50"
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      </div>
      
      {/* Subtle Glow Effect on Hover (Optional) */}
      <span className="absolute inset-0 rounded-full bg-gradient-to-tr from-orange-400/20 to-purple-500/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
    </button>
  );
}
