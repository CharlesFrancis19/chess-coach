import { AuthPage } from "../features/auth/AuthPage";
import { AppShell } from "./AppShell";
import { usePathname } from "../shared/router";

export function Root() {
  const pathname = usePathname();

  if (pathname === "/login") {
    return <AuthPage mode="login" />;
  }

  if (pathname === "/register") {
    return <AuthPage mode="register" />;
  }

  return <AppShell />;
}
