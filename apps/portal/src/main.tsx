import {isParty} from '@iva-games/party';
import { createPartyRoom } from "./partyRoom";
import {getSession} from './api';
import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import { PortalRecovery } from "./PortalRecovery";
import "./styles.css";

const App = lazy(() => import("./App"));
const TestBenchLanding = lazy(() => import('./TestBench').then(module => ({ default: module.TestBenchLanding })));
const Tidebreak = lazy(() => import('./TidebreakRoom'));
const Moonwake = lazy(() => import('@iva-games/moonwake/client'));
const Proof = lazy(() => import('@iva-games/proof/client'));
const GrandHotel = lazy(() => import("@iva-games/grand-hotel/client"));

const TerritorialPractice = lazy(() => import("./TerritorialDistrict").then(module => ({ default: module.TerritorialPractice })));
const ShiftHome = lazy(() => import("@iva-games/shift/ui").then(module => ({ default: module.ShiftHome })));

const Party = lazy(() => import('@iva-games/party/client'));
function Entry() {
  const key = window.location.pathname.match(/^\/games\/([a-z-]+)\/?$/)?.[1];
  if (key && isParty(key)) return <Party id={key} hostRoom={async language => {
    const { user } = await getSession();
    if (!user?.telegramVerified && !user?.emailVerified) return null;
    return await createPartyRoom(key, language);
  }} />;
  const path = window.location.pathname;
  if (path === "/tidebreak" || path === "/tidebreak/") return <Tidebreak />;
  if (path === "/moonwake" || path === "/moonwake/") return <Moonwake />;
  if (path === "/proof" || path === "/proof/") return <Proof />;
  if (path.replace(/\/$/, "") === "/grand-hotel") return <GrandHotel />;
  if (/^\/shift\/?$/.test(path)) return <ShiftHome />;
  if (["/test-bench", "/games/test-bench"].includes(path)) return <TestBenchLanding />;
  if (path === "/district-training") return <TerritorialPractice />;
  return <App />;
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <PortalRecovery>
      <Suspense fallback={<span className="spinner" />}>
        <Entry />
      </Suspense>
    </PortalRecovery>
  </React.StrictMode>,
);
