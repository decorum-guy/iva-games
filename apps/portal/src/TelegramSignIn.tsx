import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Perform } from "./Auth";
import { request } from "./api";
import { useLanguage } from "./ui";

type Attempt = { attemptId: string; deepLink: string; delivery: "sent" | "open_bot" | "failed" };

export function TelegramSignIn({ busy, perform, onAuthenticated, returnToken, discardReturn }: {
  busy: boolean;
  perform: Perform;
  onAuthenticated: () => Promise<void>;
  returnToken?: string;
  discardReturn: () => void;
}) {
  const { lang, t } = useLanguage();
  const [attempt, setAttempt] = useState<Attempt>();
  const [code, setCode] = useState("");
  const [profileRequired, setProfileRequired] = useState(false);
  const [handle, setHandle] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [returnFailed, setReturnFailed] = useState(false);
  const attemptedReturn = useRef<string | undefined>(undefined);
  const complete = useCallback(async (endpoint: "finish" | "return", body: object) => {
    const result = await request<{ profileRequired?: true }>("/auth/telegram/" + endpoint, body);
    if (result.profileRequired) setProfileRequired(true);
    else {
      setCode("");
      await onAuthenticated();
    }
  }, [onAuthenticated]);
  const redeem = useCallback(() => {
    if (returnToken === undefined) return;
    setReturnFailed(false);
    void perform(() => complete("return", { token: returnToken })).then(ok => { if (!ok) setReturnFailed(true); });
  }, [complete, perform, returnToken]);
  useEffect(() => {
    if (returnToken === undefined || busy || attemptedReturn.current === returnToken) return;
    attemptedReturn.current = returnToken;
    setProfileRequired(false);
    redeem();
  }, [busy, redeem, returnToken]);
  const start = (otherAccount = false) => void perform(async () => {
    const next = await request<Attempt>("/auth/telegram/start", { locale: lang, otherAccount });
    setAttempt(next);
    setCode("");
    setProfileRequired(false);
  });
  const finish = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const profile = profileRequired ? { handle, displayName: displayName.trim() || handle } : {};
    if (returnToken !== undefined) void perform(() => complete("return", { token: returnToken, ...profile }));
    else if (attempt) void perform(() => complete("finish", { attemptId: attempt.attemptId, code, ...profile }));
  };
  if (returnToken !== undefined && !profileRequired) return (
    <div className="telegram-sign-in">
      {returnFailed ? <>
        <button className="button primary wide" type="button" disabled={busy} onClick={redeem}>{t("Повторить вход", "Retry sign-in")}</button>
        <button className="text-button" type="button" disabled={busy} onClick={discardReturn}>{t("Войти по коду", "Sign in with a code")}</button>
      </> : <p role="status">{t("Входим через Telegram…", "Signing in with Telegram…")}</p>}
    </div>
  );
  if (!attempt && !profileRequired) return (
    <div className="telegram-sign-in">
      <p>{t("Бот пришлёт в личный чат кнопку для входа и код.", "The bot sends a sign-in button and a code in a private chat.")}</p>
      <button className="button primary wide" type="button" disabled={busy} onClick={() => start()}>
        {t("Продолжить через Telegram", "Continue with Telegram")}
      </button>
    </div>
  );
  return (
    <div className="telegram-sign-in">
      {!profileRequired && attempt && (
        <>
          <p>{attempt.delivery === "sent"
            ? t("Код отправлен в Telegram. Нажмите «Войти на сайт» в боте или введите код здесь.", "Your code is in Telegram. Use the sign-in button in the bot or enter the code here.")
            : attempt.delivery === "failed"
              ? t("Не удалось отправить код. Откройте бота и нажмите «Старт».", "Could not send the code. Open the bot and press Start.")
              : t("Откройте бота и нажмите «Старт». Войдите кнопкой из сообщения или введите код здесь.", "Open the bot and press Start. Use the sign-in button in the message or enter the code here.")}</p>
          {attempt.delivery !== "sent" && <a className="button secondary wide" href={attempt.deepLink} target="_blank" rel="noreferrer">
            {t("Открыть бота", "Open the bot")}
          </a>}
        </>
      )}
      <form onSubmit={finish}>
        {profileRequired ? (
          <>
            <label>{t("Имя пользователя", "Username")}
              <input name="handle" autoComplete="username" placeholder="your_name" required
                pattern="[A-Za-z0-9_]{3,24}" minLength={3} maxLength={24}
                value={handle} onChange={event => setHandle(event.target.value.toLowerCase())} />
            </label>
            <label>{t("Как вас называть", "Display name")}
              <input name="displayName" autoComplete="nickname" maxLength={40}
                value={displayName} onChange={event => setDisplayName(event.target.value)} />
            </label>
          </>
        ) : (
          <label>{t("Код из Telegram", "Telegram code")}
            <input name="telegramCode" autoComplete="one-time-code" autoCapitalize="characters"
              spellCheck={false} required pattern="[A-Za-z2-7]{8}" maxLength={8}
              value={code} onChange={event => setCode(event.target.value.toUpperCase())} />
          </label>
        )}
        <button className="button primary wide" type="submit" disabled={busy}>
          {profileRequired ? t("Создать аккаунт", "Create account") : t("Подтвердить код", "Confirm code")}
        </button>
      </form>
      {attempt && <button className="text-button" type="button" disabled={busy} onClick={() => start()}>
        {t("Отправить код ещё раз", "Send code again")}
      </button>}
      {attempt && attempt.delivery !== "open_bot" && <button className="text-button" type="button" disabled={busy} onClick={() => start(true)}>
        {t("Войти в другой аккаунт", "Sign in to another account")}
      </button>}
    </div>
  );
}
