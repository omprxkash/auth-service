import { type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "./LanguageSwitcher.js";

export function Layout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="layout">
      <a
        href="#main"
        style={{
          position: "absolute",
          insetInlineStart: "-1000px",
        }}
        onFocus={(e) => {
          e.currentTarget.style.insetInlineStart = "1rem";
        }}
        onBlur={(e) => {
          e.currentTarget.style.insetInlineStart = "-1000px";
        }}
      >
        Skip to content
      </a>
      <header className="app-header">
        <h1 style={{ margin: 0, fontSize: "1.25rem" }}>
          <Link to="/" style={{ textDecoration: "none", color: "inherit" }}>
            {t("app_title")}
          </Link>
        </h1>
        <nav aria-label="primary" className="toolbar">
          <Link to="/notes">{t("notes_heading")}</Link>
          <LanguageSwitcher />
        </nav>
      </header>
      <main id="main">{children}</main>
    </div>
  );
}
