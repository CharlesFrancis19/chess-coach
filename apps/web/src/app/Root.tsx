import { AuthPage } from "../features/auth/AuthPage";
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

  return <App />;
}
