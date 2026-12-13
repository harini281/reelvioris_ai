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
