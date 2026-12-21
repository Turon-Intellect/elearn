import { useEffect, useMemo, useState } from "react";

const readTheme = () =>
  typeof document !== "undefined" && document.documentElement.classList.contains("dark")
    ? "dark"
    : "light";

export default function AppAmbientBackground() {
  const [ready, setReady] = useState(false);
  const [themeMode, setThemeMode] = useState("light");
  const [ParticlesComponent, setParticlesComponent] = useState(null);

  useEffect(() => {
    let mounted = true;

    const loadParticles = async () => {
      const [{ default: Particles, initParticlesEngine }, { loadSlim }] = await Promise.all([
        import("@tsparticles/react"),
        import("@tsparticles/slim"),
      ]);

      await initParticlesEngine(async (engine) => {
        await loadSlim(engine);
      });

      if (!mounted) return;

      setParticlesComponent(() => Particles);
      setReady(true);
    };

    void loadParticles();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const updateTheme = () => setThemeMode(readTheme());
    updateTheme();

    const observer = new MutationObserver(updateTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => observer.disconnect();
  }, []);

  const isDark = themeMode === "dark";

  const options = useMemo(
    () => ({
      fullScreen: { enable: false },
      background: { color: "transparent" },
      fpsLimit: 120,
      detectRetina: true,
      particles: {
        number: {
          value: 56,
          density: {
            enable: true,
            width: 1920,
            height: 1080,
          },
        },
        shape: {
          type: "circle",
        },
        size: {
          value: { min: 2, max: 5 },
        },
        opacity: {
          value: isDark ? 0.38 : 0.3,
        },
        color: {
          value: isDark ? ["#60a5fa", "#93c5fd", "#38bdf8"] : ["#cbd5e1", "#94a3b8", "#e2e8f0"],
        },
        links: {
          enable: true,
          color: isDark ? "#60a5fa" : "#94a3b8",
          distance: 160,
          opacity: isDark ? 0.3 : 0.24,
          width: isDark ? 1 : 0.9,
        },
        move: {
          enable: true,
          speed: 0.7,
          outModes: {
            default: "out",
          },
        },
      },
      interactivity: {
        events: {
          onHover: { enable: false },
          onClick: { enable: false },
        },
      },
    }),
    [isDark],
  );

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.97)_0%,rgba(248,250,252,0.94)_46%,rgba(255,255,255,0.98)_100%)] dark:bg-[linear-gradient(180deg,rgba(2,6,23,0.985)_0%,rgba(7,14,29,0.965)_46%,rgba(2,6,23,0.99)_100%)]" />
      <div className="absolute -left-48 -top-32 h-120 w-120 rounded-full bg-slate-200/45 blur-3xl dark:bg-sky-500/8" />
      <div className="absolute -bottom-48 -right-40 h-112 w-md rounded-full bg-blue-100/45 blur-3xl dark:bg-cyan-500/8" />
      {ready && ParticlesComponent ? (
        <ParticlesComponent
          id={`app-ambient-particles-${themeMode}`}
          options={options}
          style={{
            width: "100%",
            height: "100%",
            background: "transparent",
          }}
          className="absolute inset-0 overflow-hidden"
        />
      ) : null}
    </div>
  );
}
