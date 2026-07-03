import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { completeLogin } from "../auth/flow.js";

export function CallbackPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { search } = useLocation();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function run() {
      try {
        const returnTo = await completeLogin(search);
        navigate(returnTo, { replace: true });
      } catch (e) {
        setError((e as Error).message);
      }
    }
    void run();
  }, [search, navigate]);

  if (error) {
    return (
      <p role="alert" className="error">
        {t("error_generic")} — <code>{error}</code>
      </p>
    );
  }
  return <p aria-live="polite">{t("loading")}</p>;
}
