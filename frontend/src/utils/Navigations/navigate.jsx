import { Suspense, lazy } from "react";
import { createBrowserRouter, Link, Outlet, isRouteErrorResponse, useRouteError } from "react-router-dom";
import Login from "../../App/Pages/LogIn/Login";
import Home from "../../App/Pages/Home/Home";
import HomePage from "../../App/Pages/Home/HomePage";

const Categories = lazy(() => import("../../App/Pages/Home/Learning/Categories"));
const Profile = lazy(() => import("../../App/Pages/Home/Profile/Profile"));
const Courses = lazy(() => import("../../App/Pages/Home/Learning/Courses"));
const Videos = lazy(() => import("../../App/Pages/Home/Learning/Videos"));
const Test = lazy(() => import("../../features/intellect/ExistingExam.jsx"));
const IntellectWorkspace = lazy(() => import("../../features/intellect/Workspace.jsx"));
const CertificateApp = lazy(() => import("../../App/Pages/Home/Certificate/CertificateApp"));
const CertificateCheck = lazy(() => import("../../App/Pages/Home/Certificate/CertificateCheck"));
const CertificateView = lazy(() => import("../../App/Pages/Home/Certificate/CertificateView"));
const Quiz = lazy(() => import("../../App/Pages/Home/Quiz/Quiz"));
const Dashboard = lazy(() => import("../../App/Pages/Home/Dashboard/Dashboard"));
const ResultsHistory = lazy(() => import("../../App/Pages/Home/ResultsHistory/ResultsHistory.jsx"));
const LiveQuizLayout = lazy(() => import("../../features/liveQuiz/components/LiveQuizLayout.jsx"));
const LiveQuizDashboardPage = lazy(() => import("../../features/liveQuiz/pages/LiveQuizDashboardPage.jsx"));
const LiveQuizEditorPage = lazy(() => import("../../features/liveQuiz/pages/LiveQuizEditorPage.jsx"));
const LiveQuizHostPage = lazy(() => import("../../features/liveQuiz/pages/LiveQuizHostPage.jsx"));
const LiveQuizJoinPage = lazy(() => import("../../features/liveQuiz/pages/LiveQuizJoinPage.jsx"));
const LiveQuizPlayerPage = lazy(() => import("../../features/liveQuiz/pages/LiveQuizPlayerPage.jsx"));

const renderLazy = (Component) => (
  <Suspense fallback={null}>
    <Component />
  </Suspense>
);

function RouterErrorFallback() {
  const error = useRouteError();
  const isRouteError = isRouteErrorResponse(error);
  const status = isRouteError ? error.status : 500;
  const title = status === 404 ? "404" : "Application Error";
  const subtitle =
    status === 404 ? "Page Not Found" : "Route render vaqtida xatolik yuz berdi";
  const description = isRouteError
    ? error.statusText || "Sahifa topilmadi."
    : error?.message || "Kutilmagan xatolik yuz berdi.";
  const details =
    !isRouteError && (error?.stack || error?.response?.data?.detail || error?.cause?.message);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-transparent p-6">
      <div className="text-center max-w-3xl">
        <h1 className="text-6xl font-bold text-blue-600 dark:text-blue-400">
          {title}
        </h1>
        <h2 className="mt-4 text-2xl font-semibold text-gray-900 dark:text-gray-100">
          {subtitle}
        </h2>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          {description}
        </p>
        {details ? (
          <pre className="mt-6 max-h-72 overflow-auto rounded-xl bg-gray-900 p-4 text-left text-xs text-gray-100">
            {String(details)}
          </pre>
        ) : null}
        <Link
          to="/"
          className="mt-6 inline-block bg-blue-600 dark:bg-blue-500 text-white px-6 py-2 rounded-md font-semibold hover:bg-blue-700 dark:hover:bg-blue-600 transition"
        >
          Go Home
        </Link>
      </div>
    </div>
  );
}

const arr = [
  {
    path: "/",
    element: <Home />,

    errorElement: <RouterErrorFallback />,

    children: [
      { path: "intellect/proctor/events/:eventId", element: renderLazy(IntellectWorkspace) },
      { path: "intellect/proctor/sessions/:sessionId", element: renderLazy(IntellectWorkspace) },
      { path: "intellect/:tab?", element: renderLazy(IntellectWorkspace) },
      {
        path: "categories",
        element: (
          <>
            <Outlet />
          </>
        ),
        children: [
          {
            index: true,
            element: renderLazy(Categories),
          },
          {
            path: "courses",
            element: (
              <>
                <Outlet />
              </>
            ),
            children: [
              {
                path:":id",
                element: renderLazy(Courses),
              },
              {
                path: ":id/videos/:idCourse",
                element: renderLazy(Videos),
              },
            ],
          },
        ],
      },
      {
        path: "dashboard",
        element: renderLazy(Dashboard),
      },
      {
        path: "teacher/results-history",
        element: renderLazy(ResultsHistory),
      },
      {
        path: "student/results-history",
        element: renderLazy(ResultsHistory),
      },
      {
        path: "admin/results-history",
        element: renderLazy(ResultsHistory),
      },
      {
        path: "results-history",
        element: renderLazy(ResultsHistory),
      },
      {
        path: "quiz",
        element: renderLazy(Quiz),
      },
      {
        path: "profile",
        element: renderLazy(Profile),
      },
      {
        path: "courses",
        element: renderLazy(Courses),
      },
      {
        path: "cer",
        element: renderLazy(CertificateApp),
      },
      {
        path: "cer/check",
        element: renderLazy(CertificateCheck),
      },
      {
        path: "cer/view/:id",
        element: renderLazy(CertificateView),
      },
      {
        path: "live-quiz",
        element: renderLazy(LiveQuizLayout),
        children: [
          {
            index: true,
            element: renderLazy(LiveQuizDashboardPage),
          },
          {
            path: "create",
            element: renderLazy(LiveQuizEditorPage),
          },
          {
            path: ":quizId/edit",
            element: renderLazy(LiveQuizEditorPage),
          },
          {
            path: ":quizId/host",
            element: renderLazy(LiveQuizHostPage),
          },
          {
            path: "join",
            element: renderLazy(LiveQuizJoinPage),
          },
        ],
      },
      {
        path: "live-quiz/play/:code",
        element: renderLazy(LiveQuizPlayerPage),
      },
      {
        index: true,
        element: <HomePage />,
      },
    ],
  },

  {
    path: "login",
    element: <Login />,
  },

  {
    path:"test",
    element: renderLazy(Test)
  },

];

export const router = createBrowserRouter(arr);
