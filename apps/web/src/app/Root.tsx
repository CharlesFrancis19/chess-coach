import { AuthPage } from "../features/auth/AuthPage";
import { ProgressPage } from "../features/progress/ProgressPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { App } from "./App";
import { usePathname } from "./router";

export function Root() {
  const pathname = usePathname();

  if (pathname === "/login") {
    return <AuthPage mode="login" />;
  }

  if (pathname === "/register") {
    return <AuthPage mode="register" />;
  }

  if (pathname === "/settings") {
    return <SettingsPage />;
  }

  if (pathname === "/progress") {
    return <ProgressPage />;
  }

  return <App />;
}
