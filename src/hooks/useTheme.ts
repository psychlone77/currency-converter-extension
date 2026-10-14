import { useEffect } from "react";
import type { ThemePreference } from "../shared/types";

export function useTheme(preference: ThemePreference): void {
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");

    const applyTheme = () => {
      const shouldBeDark =
        preference === "dark" || (preference === "system" && media.matches);
      root.classList.toggle("dark", shouldBeDark);
    };

    applyTheme();

    if (preference === "system") {
      media.addEventListener("change", applyTheme);
      return () => media.removeEventListener("change", applyTheme);
    }
    return undefined;
  }, [preference]);
}
