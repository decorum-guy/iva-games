import { Component } from "react";
import type { ReactNode } from "react";

/** Recovery must work even when the portal itself or a lazy game cannot load. */
function recoveryLanguage(): "ru" | "en" {
  try {
    return localStorage.getItem("iva.portal.language") === "en" ? "en" : "ru";
  } catch {
    return document.documentElement.lang === "en" ? "en" : "ru";
  }
}

function RecoveryScreen() {
  const english = recoveryLanguage() === "en";
  return (
    <main className="portal-recovery-shell">
      <section className="portal-recovery" role="alert" aria-labelledby="portal-recovery-title">
        <a className="portal-recovery-brand" href="/">Iva Games</a>
        <h1 id="portal-recovery-title">{english ? "This page could not open" : "Не удалось открыть страницу"}</h1>
        <p>{english
          ? "Refresh the page or return to the games."
          : "Обновите страницу или вернитесь к выбору игр."}</p>
        <div className="portal-recovery-actions">
          <button className="button primary" onClick={() => window.location.reload()}>
            {english ? "Refresh page" : "Обновить страницу"}
          </button>
          {/* A document navigation also clears React.lazy's rejected import. */}
          <a className="button secondary" href="/games">{english ? "Choose a game" : "К выбору игр"}</a>
        </div>
      </section>
    </main>
  );
}

export class PortalRecovery extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  private readonly preloadFailed = (event: Event) => {
    // Offer explicit recovery; never reload an active match automatically.
    event.preventDefault();
    this.setState({ failed: true });
  };

  componentDidMount() {
    window.addEventListener("vite:preloadError", this.preloadFailed);
  }

  componentWillUnmount() {
    window.removeEventListener("vite:preloadError", this.preloadFailed);
  }

  render() {
    return this.state.failed ? <RecoveryScreen /> : this.props.children;
  }
}
