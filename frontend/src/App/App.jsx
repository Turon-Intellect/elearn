import "../index.css";
import { toast, Toaster } from "sonner";
import { RouterProvider } from "react-router-dom";
import { router } from "../utils/Navigations/navigate";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MyDataProvider } from "../Context/Data/DataProvider.jsx";
import { ThemeProvider } from "../Context/Theme/ThemeProvider.jsx";
import { CatProvider } from "../Context/CatId/CatProvider.jsx";
import { SortProvider } from "../Context/Sort/SortProvider.jsx";
import { useEffect } from "react";
import { MyTestProvider } from "../Context/Test/TestProvider.jsx";
import DarkLightSwitcher from "./Companents/Switcher/DarkLightSwitcher.jsx"
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { useGetCurrentUser } from "../Hooks/useGetCurrentUser.js";
import { getStoredAccessToken } from "../services/Users.service.js";
import { clearStoredSession } from "../services/tokenStorage.js";
import AppAmbientBackground from "./Companents/Background/AppAmbientBackground.jsx";
const queryClient = new QueryClient();

function AppContent() {
  const accessToken = getStoredAccessToken();
  const currentUserQuery = useGetCurrentUser(accessToken);

  useEffect(() => {
    if (getStoredAccessToken()) return;
    clearStoredSession();
    if (window.location.pathname !== "/login") window.location.replace("/login");
  }, [accessToken]);

  useEffect(() => {
    if (!currentUserQuery.data) return;
    localStorage.setItem("data", JSON.stringify(currentUserQuery.data));
  }, [currentUserQuery.data]);

  useEffect(() => {
    const showRestrictedActionToast = () => {
      toast.warning("Bu harakat cheklangan", {
        id: "restricted-action",
      });
    };

    const handleContextMenu = (event) => {
      event.preventDefault();
      showRestrictedActionToast();
    };

    const handleDragStart = (event) => {
      event.preventDefault();
      showRestrictedActionToast();
    };

    const handleDragOver = (event) => {
      event.preventDefault();
    };

    const handleDrop = (event) => {
      event.preventDefault();
      showRestrictedActionToast();
    };

    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("dragstart", handleDragStart);
    document.addEventListener("dragover", handleDragOver);
    document.addEventListener("drop", handleDrop);

    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("dragstart", handleDragStart);
      document.removeEventListener("dragover", handleDragOver);
      document.removeEventListener("drop", handleDrop);
    };
  }, []);

  return (
    <>
      <Toaster
        closeButton
        toastOptions={{
          className: "scale-[1.2]",
          duration: 2000,
        }}
        richColors
        position="top-left"
      />
      <DarkLightSwitcher className="fixed right-6 top-2 z-[9999] max-[1799px]:hidden" />
      {/* <DarkModeSwitcher/> */}
      {import.meta.env.DEV && import.meta.env.VITE_DEMO_MODE !== "true" ? <ReactQueryDevtools initialIsOpen={false} /> : null}
      <RouterProvider router={router} />
    </>
  );
}

function App() {
  return (
    <div className="relative min-h-screen select-none bg-transparent text-slate-900 dark:text-slate-100">
      <AppAmbientBackground />
      <div className="relative z-10">
        <MyDataProvider>
          <MyTestProvider>
            <CatProvider>
              <SortProvider>
                <ThemeProvider>
                  <QueryClientProvider client={queryClient}>
                    <AppContent />
                  </QueryClientProvider>
                </ThemeProvider>
              </SortProvider>
            </CatProvider>
          </MyTestProvider>
        </MyDataProvider>
      </div>
    </div>
  );
}

export default App;
