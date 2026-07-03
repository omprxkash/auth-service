import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { beginLogin, authFetch, logout } from "../auth/flow.js";
import { authConfig } from "../auth/config.js";
import { getAccessToken, getScope } from "../auth/store.js";

interface Me {
  sub: string;
  scopes: string[];
  client_id: string;
}

export function HomePage() {
  const { t } = useTranslation();
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function fetchMe() {
      if (!getAccessToken() && !getScope()) {
        setLoading(false);
        return;
      }
      try {
        const res = await authFetch(`${authConfig.resourceBase}/me`);
        if (res.ok) {
          const data = (await res.json()) as Me;
          if (!cancelled) setMe(data);
        } else if (!cancelled) {
          setMe(null);
        }
      } catch {
        if (!cancelled) setError(t("error_generic"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void fetchMe();
    return () => {
      cancelled = true;
    };
  }, [t]);

  if (loading) return <p aria-live="polite">{t("loading")}</p>;

  return (
    <section>
      {me ? (
        <>
          <p>{t("signed_in_as", { sub: me.sub })}</p>
          <p className="muted">
            {t("scopes_label")}: <code>{me.scopes.join(" ")}</code>
          </p>
          <button onClick={logout}>{t("logout")}</button>
        </>
      ) : (
        <>
          <p>{t("read_only_warning", { scope: "—" })}</p>
          <button
            className="primary"
            onClick={() => void beginLogin(authConfig.scopes.join(" "), "/notes")}
          >
            {t("login")}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  );
}
