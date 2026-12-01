import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import App from "./App";
import "./styles.css";

const TestBenchLanding = lazy(() => import('./TestBench').then(module => ({ default: module.TestBenchLanding })));
const Proof = lazy(() => import('@iva-games/proof/client'));
const GrandHotel = lazy(() => import("@iva-games/grand-hotel/client"));

const TerritorialPractice = lazy(() => import("./TerritorialDistrict").then(module => ({ default: module.TerritorialPractice })));
const ShiftHome = lazy(() => import("@iva-games/shift/ui").then(module => ({ default: module.ShiftHome })));

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {/^\/proof\/?$/.test(window.location.pathname) ? <Suspense fallback={<span className="spinner" />}><Proof /></Suspense> : window.location.pathname.replace(/\/$/, "") === "/grand-hotel" ? <Suspense fallback={<span className="spinner" />}><GrandHotel /></Suspense> : /^\/shift\/?$/.test(window.location.pathname) ? <Suspense fallback={<span className="spinner" />}><ShiftHome /></Suspense> : ['/test-bench','/games/test-bench'].includes(window.location.pathname) ? <Suspense fallback={<span className="spinner" />}><TestBenchLanding /></Suspense> : window.location.pathname === "/district-training" ? <Suspense fallback={<span className="spinner" />}><TerritorialPractice /></Suspense> : <App />}
  </React.StrictMode>,
);
