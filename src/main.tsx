import React from "react";
import ReactDOM from "react-dom/client";
import { Direction } from "radix-ui";
import { ThemeProvider } from "./components/theme-provider";
import { localizeDocument, t } from "./i18n";
import { getThemePreference } from "./services/theme";
import App from "./popup/App";
import "./styles/globals.css";
import "./popup/App.css";

localizeDocument("extensionProductName");

void getThemePreference().then((themePreference) => {
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <Direction.Provider dir={t("direction") === "rtl" ? "rtl" : "ltr"}>
        <ThemeProvider initialPreference={themePreference}>
          <App />
        </ThemeProvider>
      </Direction.Provider>
    </React.StrictMode>
  );
});
