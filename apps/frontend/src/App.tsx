import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, Outlet, RouterProvider } from "react-router";
import { AppLayout } from "@/layouts/AppLayout";
import { AuthLayout } from "@/layouts/AuthLayout";
import { GuestOnly, RequireAuth } from "@/auth/guards";
import { SplashScreen } from "@/components/shell/StatusScreens";
import { useDocumentTitle, useThemeEffect } from "@/hooks/useDocumentTitle";
import { useUi } from "@/state/ui";
import SignIn from "@/pages/auth/SignIn";
import NotFound from "@/pages/NotFound";

const SignUp = lazy(() => import("@/pages/auth/SignUp"));
const VerifyEmail = lazy(() => import("@/pages/auth/VerifyEmail"));
const ForgotPassword = lazy(() => import("@/pages/auth/ForgotPassword"));
const ResetPassword = lazy(() => import("@/pages/auth/ResetPassword"));
const Reaccept = lazy(() => import("@/pages/auth/Reaccept"));
const LegalPage = lazy(() => import("@/pages/legal/LegalPage"));
const Workspace = lazy(() => import("@/pages/Workspace"));
const MyProjects = lazy(() => import("@/pages/projects/MyProjects"));
const AiStudio = lazy(() => import("@/pages/create/AiStudio"));
const ProjectLayout = lazy(() => import("@/pages/project/ProjectLayout"));
const Storyboard = lazy(() => import("@/pages/project/Storyboard"));
const Editor = lazy(() => import("@/pages/project/Editor"));
const LastProject = lazy(() => import("@/pages/project/LastProject"));

function Root() {
  useThemeEffect(useUi((s) => s.theme));
  useDocumentTitle();
  return (
    <Suspense fallback={<SplashScreen />}>
      <Outlet />
    </Suspense>
  );
}

export const routes = [
  {
    element: <Root />,
    children: [
      { index: true, element: <Navigate to="/workspace" replace /> },
      {
        element: <GuestOnly><AuthLayout /></GuestOnly>,
        children: [
          { path: "signin", element: <SignIn />, handle: { title: "Sign in" } },
          { path: "signup", element: <SignUp />, handle: { title: "Create account" } },
        ],
      },
      {
        element: <AuthLayout />,
        children: [
          { path: "verify-email", element: <VerifyEmail />, handle: { title: "Verify email" } },
          { path: "forgot-password", element: <ForgotPassword />, handle: { title: "Reset password" } },
          { path: "reset-password", element: <ResetPassword />, handle: { title: "Choose a new password" } },
        ],
      },
      { path: "legal/:kind", element: <LegalPage /> },
      {
        element: <RequireAuth />,
        children: [
          { element: <AuthLayout />, children: [{ path: "reaccept", element: <Reaccept />, handle: { title: "Updated policies" } }] },
          {
            element: <AppLayout />,
            children: [
              { path: "workspace", element: <Workspace />, handle: { crumb: "Overview", title: "Overview" } },
              { path: "create", element: <AiStudio />, handle: { crumb: "AI Studio", title: "AI Studio" } },
              { path: "storyboard", element: <LastProject tab="storyboard" />, handle: { crumb: "Storyboard", title: "Storyboard" } },
              { path: "editor", element: <LastProject tab="editor" />, handle: { crumb: "Video editor", title: "Video editor" } },
              {
                path: "projects",
                handle: { crumb: "My projects", title: "My projects" },
                children: [
                  { index: true, element: <MyProjects /> },
                  {
                    path: ":id",
                    element: <ProjectLayout />,
                    handle: { crumb: "Project" },
                    children: [
                      { index: true, element: <Navigate to="storyboard" replace /> },
                      { path: "storyboard", element: <Storyboard />, handle: { crumb: "Storyboard", title: "Storyboard" } },
                      { path: "editor", element: <Editor />, handle: { crumb: "Video editor", title: "Video editor" } },
                    ],
                  },
                ],
              },
              { path: "*", element: <NotFound />, handle: { crumb: "Not found", title: "Not found" } },
            ],
          },
        ],
      },
    ],
  },
];

const router = createBrowserRouter(routes, { basename: "/app" });

export default function App() {
  return <RouterProvider router={router} />;
}
