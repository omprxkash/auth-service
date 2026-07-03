import { useTranslation } from "react-i18next";

const LANGS = [
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  { code: "ar", label: "العربية" },
];

export function LanguageSwitcher() {
  const { i18n, t } = useTranslation();
  return (
    <label className="toolbar" style={{ display: "inline-flex", gap: "0.5rem" }}>
      <span className="muted">{t("language_label")}</span>
      <select
        aria-label={t("language_label")}
        value={i18n.language.split("-")[0] ?? "en"}
        onChange={(e) => void i18n.changeLanguage(e.target.value)}
      >
        {LANGS.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}
