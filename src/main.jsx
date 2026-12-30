import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";
import { APP_VARIANT } from "./appVersion.js";
import { initInitialFontSize } from "./fontSizePreference.js";
import { clearVersionQueryParam } from "./versionGuard.js";

clearVersionQueryParam();
initInitialFontSize(APP_VARIANT);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
