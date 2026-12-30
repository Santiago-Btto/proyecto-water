import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Bell,
  ChevronRight,
  Lock,
  RefreshCw,
  Truck,
  UserCog,
  WifiOff,
} from "lucide-react";
import {
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { firebaseAuth } from "./firebaseConfig";
import { C, DEFAULT_CONFIG } from "./constants";
import { clone, envasesExtraDe, envasesPermanentesDe } from "./utils/formatters";
import { getPeriod, renewMonthlySubscriptions } from "./dispenserSubscriptions";
import { generateInstallmentExpenses } from "./installmentExpenses";
import { normalizarPreciosEnvasesRotos } from "./brokenContainerCharges";
import {
  esSesionAutenticada,
  parsearPerfilActivo,
  perfilInicialParaSesion,
  serializarPerfilActivo,
} from "./authAccess";
import { PERSISTENCIA_SESION } from "./authSessionPersistence";
import { APP_BRAND_NAME, APP_VARIANT, APP_VERSION } from "./appVersion";
import {
  applyFontSizeToDocument,
  readCachedFontSize,
  resolveEffectiveFontSize,
} from "./fontSizePreference";
import {
  buildUpdatedMinAppVersionsConfig,
  consumeAutoReloadAllowance,
  fetchPublishedVersion,
  forceAppUpdate,
  refreshServiceWorkers,
  resolveVersionUpdateState,
} from "./versionGuard";
import { getPendingClientAdminAlerts } from "./clientAdminAlerts";
import {
  commitStateChangesBatch,
  migrarEnvasesClientesSiHaceFalta,
  migrarFormatoViejoSiHaceFalta,
  migrarStockViejoSiHaceFalta,
  publishMinAppVersion,
  subscribeCollection,
  subscribeConfigDoc,
} from "./firestorePersistence";
import {
  BrandMark,
  Btn,
  Card,
  Field,
  Input,
  Screen,
  TopBar,
  VersionCornerBadge,
} from "./components/ui";

const AdminApp = lazy(() => import("./components/AdminApp"));
const RepartidorApp = lazy(() => import("./components/RepartidorApp"));

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Error inesperado en la pantalla:", error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <Screen>
          <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
            <AlertCircle size={28} color={C.danger} />
            <div className="text-sm font-bold mt-2">
              Ocurrió un error al mostrar esta pantalla
            </div>
            <div className="text-xs mt-1 mb-4" style={{ color: C.muted }}>
              {String(this.state.error?.message || this.state.error)}
            </div>
            <div className="flex gap-2">
              <Btn onClick={() => this.setState({ error: null })}>
                Reintentar
              </Btn>
              {this.props.onReset && (
                <Btn
                  variant="ghost"
                  onClick={() => {
                    this.setState({ error: null });
                    this.props.onReset();
                  }}
                >
                  Cambiar perfil
                </Btn>
              )}
            </div>
          </div>
        </Screen>
      );
    }
    return this.props.children;
  }
}

function LoadingScreen({ label = "Cargando…" }) {
  return (
    <Screen>
      <div className="flex-1 flex flex-col items-center justify-center">
        <div
          className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3 animate-pulse"
          style={{ background: C.primaryDark }}
        >
          <BrandMark size={26} />
        </div>
        <div className="text-xs" style={{ color: C.muted }}>
          {label}
        </div>
      </div>
    </Screen>
  );
}

export function UpdateRequiredScreen({
  currentVersion = APP_VERSION,
  targetVersion,
  offline = false,
  updating = false,
  onUpdate,
}) {
  return (
    <Screen>
      <VersionCornerBadge />
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <div
          className="w-16 h-16 rounded-3xl flex items-center justify-center mb-4"
          style={{ background: C.accentSoft }}
        >
          <RefreshCw
            size={28}
            color={C.primary}
            className={updating ? "animate-spin" : ""}
          />
        </div>
        <div className="font-extrabold text-lg mb-1" style={{ color: C.ink }}>
          Actualización obligatoria
        </div>
        <div className="text-xs mb-3" style={{ color: C.muted }}>
          Hay una nueva versión disponible ({targetVersion}). Estás usando la
          versión {currentVersion}.
        </div>
        <div
          className="rounded-xl p-3 text-xs mb-5 max-w-xs"
          style={{
            background: C.warningBg,
            color: C.warning,
            border: `1px solid ${C.border}`,
          }}
        >
          Para evitar errores al registrar visitas o guardar cambios, tenés que
          actualizar la aplicación antes de continuar. Tus datos ya guardados no
          se pierden.
        </div>
        {offline && (
          <div
            className="text-xs font-semibold mb-3"
            style={{ color: C.danger }}
          >
            Sin conexión en este momento. Conectate a internet y tocá Actualizar
            ahora.
          </div>
        )}
        <div className="w-full max-w-xs">
          <Btn
            full
            size="lg"
            icon={RefreshCw}
            disabled={updating || offline}
            onClick={onUpdate}
          >
            {updating ? "Actualizando…" : "Actualizar ahora"}
          </Btn>
        </div>
      </div>
    </Screen>
  );
}

export function ProfileSelect({
  config,
  alertasAdminCount = 0,
  onPickAdmin,
  onPickRepartidor,
  onSignOut,
}) {
  return (
    <Screen>
      <VersionCornerBadge />
      <div className="flex-1 flex flex-col justify-center px-6">
        <div className="flex flex-col items-center mb-8">
          <div
            className="w-16 h-16 rounded-3xl flex items-center justify-center mb-3"
            style={{ background: C.primaryDark }}
          >
            <BrandMark size={30} />
          </div>
          <div className="font-extrabold text-2xl tracking-tight">
            Reparto de Agua
          </div>
          <div
            className="text-xs font-extrabold uppercase tracking-wider mt-0.5"
            style={{ color: C.primary }}
          >
            {APP_BRAND_NAME}
          </div>
          <div className="text-xs mt-1" style={{ color: C.muted }}>
            Elegí tu perfil para continuar
          </div>
        </div>

        <button
          onClick={onPickAdmin}
          className="w-full rounded-2xl p-4 flex items-center gap-3 mb-3 active:scale-95 transition"
          style={{ background: C.primaryDark }}
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: "rgba(255,255,255,0.12)" }}
          >
            <UserCog size={20} color="#fff" />
          </div>
          <div className="text-left flex-1">
            <div className="font-bold text-sm" style={{ color: "#fff" }}>
              Administrador
            </div>
            <div className="text-xs" style={{ color: C.accentSoft }}>
              Clientes, precios, gastos y caja
            </div>
          </div>
          {alertasAdminCount > 0 && (
            <span
              className="px-2 py-0.5 rounded-full text-[11px] font-extrabold flex items-center gap-1"
              style={{ background: C.warningBg, color: C.warning }}
            >
              <Bell size={11} />
              {alertasAdminCount}
            </span>
          )}
          <ChevronRight size={18} color={C.accentSoft} />
        </button>

        {config.repartidores.length === 0 ? (
          <Card>
            <div className="text-xs text-center" style={{ color: C.muted }}>
              Todavía no hay repartidores creados. Entrá como Administrador →
              Ajustes para agregar el primero.
            </div>
          </Card>
        ) : (
          config.repartidores.map((r) => (
            <button
              key={r.id}
              onClick={() => onPickRepartidor(r)}
              className="w-full rounded-2xl p-4 flex items-center gap-3 mb-2 active:scale-95 transition"
              style={{
                background: C.surface,
                border: `1px solid ${C.border}`,
              }}
            >
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{ background: C.accentSoft }}
              >
                <Truck size={18} color={C.primary} />
              </div>
              <div className="text-left flex-1">
                <div className="font-bold text-sm">{r.nombre}</div>
                <div className="text-xs" style={{ color: C.muted }}>
                  Repartidor
                </div>
              </div>
              <ChevronRight size={18} color={C.mutedLight} />
            </button>
          ))
        )}

        <button
          type="button"
          onClick={onSignOut}
          className="w-full mt-4 py-2 text-xs font-bold"
          style={{ color: C.muted }}
        >
          Cerrar sesión
        </button>
      </div>
    </Screen>
  );
}

export function mensajeDeErrorDeAcceso(error) {
  switch (error?.code) {
    case "auth/invalid-email":
      return "Revisá el correo electrónico.";
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Correo o contraseña incorrectos.";
    case "auth/too-many-requests":
      return "Hubo muchos intentos. Esperá un momento antes de volver a probar.";
    case "auth/network-request-failed":
      return "Necesitás conexión para iniciar sesión.";
    case "auth/operation-not-allowed":
      return "El acceso por correo todavía no está habilitado en Firebase.";
    default:
      return "No se pudo iniciar sesión. Probá nuevamente.";
  }
}

export function LoginGate({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError("Ingresá el correo y la contraseña.");
      return;
    }

    setCargando(true);
    setError("");
    const resultado = await onLogin(email.trim(), password);
    if (!resultado.ok) setError(resultado.error);
    setCargando(false);
  }

  return (
    <Screen>
      <VersionCornerBadge />
      <div className="flex-1 flex flex-col justify-center px-6">
        <div className="flex flex-col items-center mb-8">
          <div
            className="w-16 h-16 rounded-3xl flex items-center justify-center mb-3"
            style={{ background: C.primaryDark }}
          >
            <BrandMark size={30} />
          </div>
          <div className="font-extrabold text-2xl tracking-tight">
            Reparto de Agua
          </div>
          <div
            className="text-xs font-extrabold uppercase tracking-wider mt-0.5"
            style={{ color: C.primary }}
          >
            {APP_BRAND_NAME}
          </div>
          <div className="text-xs text-center mt-1" style={{ color: C.muted }}>
            Ingresá con la cuenta del negocio para elegir un perfil.
          </div>
        </div>

        <Card>
          <form onSubmit={submit}>
            <Field label="Correo electrónico">
              <Input
                type="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError("");
                }}
                autoComplete="username"
                placeholder="correo@ejemplo.com"
                autoFocus
              />
            </Field>
            <Field label="Contraseña">
              <Input
                type="password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError("");
                }}
                autoComplete="current-password"
                placeholder="••••••••"
              />
            </Field>
            {error && (
              <div
                className="text-xs font-semibold mb-3"
                style={{ color: C.danger }}
              >
                {error}
              </div>
            )}
            <Btn full size="lg" type="submit" disabled={cargando} icon={Lock}>
              {cargando ? "Ingresando…" : "Ingresar"}
            </Btn>
          </form>
        </Card>
      </div>
    </Screen>
  );
}

export function AdminGate({ config, onUnlock, onBack, onSetPin }) {
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [error, setError] = useState("");
  const creating = !config.adminPin;

  function submit() {
    if (creating) {
      if (pin.length < 4) return setError("Usá al menos 4 dígitos.");
      if (pin !== pin2) return setError("Los PIN no coinciden.");
      onSetPin(pin);
    } else {
      if (pin === config.adminPin) onUnlock();
      else setError("PIN incorrecto.");
    }
  }

  return (
    <Screen>
      <TopBar
        title="Administrador"
        onBack={onBack}
        tone="dark"
        right={
          <span
            className="text-[10px] font-semibold mr-1 whitespace-nowrap"
            style={{ color: "#B8CBD1" }}
          >
            Versión {APP_VERSION}
          </span>
        }
      />
      <div className="flex-1 flex flex-col justify-center px-6">
        <div className="flex flex-col items-center mb-6">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3"
            style={{ background: C.accentSoft }}
          >
            <Lock size={24} color={C.primary} />
          </div>
          <div className="font-bold text-sm">
            {creating ? "Creá un PIN de acceso" : "Ingresá tu PIN"}
          </div>
          <div className="text-xs text-center mt-1" style={{ color: C.muted }}>
            {creating
              ? "Vas a usarlo cada vez que entres como administrador."
              : "Protege la información de tu negocio."}
          </div>
        </div>

        <Field label={creating ? "Nuevo PIN (4 a 6 dígitos)" : "PIN"}>
          <Input
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, ""));
              setError("");
            }}
            placeholder="••••"
            autoFocus
          />
        </Field>
        {creating && (
          <Field label="Repetí el PIN">
            <Input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pin2}
              onChange={(e) => {
                setPin2(e.target.value.replace(/\D/g, ""));
                setError("");
              }}
              placeholder="••••"
            />
          </Field>
        )}
        {error && (
          <div className="text-xs font-semibold mb-3" style={{ color: C.danger }}>
            {error}
          </div>
        )}
        <Btn full size="lg" onClick={submit}>
          {creating ? "Crear y entrar" : "Entrar"}
        </Btn>
      </div>
    </Screen>
  );
}

function createInitialDb() {
  return {
    clientes: [],
    visitas: [],
    gastos: [],
    stock: [],
    promotions: [],
    subscriptions: [],
    config: clone(DEFAULT_CONFIG),
  };
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [dbLoaded, setDbLoaded] = useState(false);
  const [configDocExists, setConfigDocExists] = useState(false);
  const [db, setDb] = useState(createInitialDb);
  const dbRef = useRef(db);
  const [profile, setProfile] = useState(null); // null(cargando) | 'picker' | {type:'admin'} | {type:'repartidor', id}
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState(null);
  const [adminUnlocked, setAdminUnlocked] = useState(
    () => sessionStorage.getItem("adminUnlocked") === "true"
  );
  const [connError, setConnError] = useState(null);
  const [offline, setOffline] = useState(
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );
  const [periodoRevision, setPeriodoRevision] = useState(() => getPeriod());
  const [serverVersionPayload, setServerVersionPayload] = useState(null);
  const [updatingApp, setUpdatingApp] = useState(false);

  const applyDbSnapshot = useCallback((updater) => {
    setDb((prevDb) => {
      const nextDb =
        typeof updater === "function" ? updater(prevDb) : updater;
      dbRef.current = nextDb;
      return nextDb;
    });
  }, []);

  const mutate = useCallback((nextDbOrFn) => {
    const prevDb = dbRef.current;
    const nextDb =
      typeof nextDbOrFn === "function" ? nextDbOrFn(prevDb) : nextDbOrFn;
    dbRef.current = nextDb;
    setDb(nextDb);
    commitStateChangesBatch(prevDb, nextDb);
  }, []);

  useEffect(() => {
    const effectiveFontSize = resolveEffectiveFontSize({
      configValue: dbLoaded ? db.config?.tamanoLetra : undefined,
      cachedValue: readCachedFontSize(),
      variant: APP_VARIANT,
    });
    applyFontSizeToDocument(effectiveFontSize, {
      variant: APP_VARIANT,
      persist: dbLoaded,
    });
  }, [dbLoaded, db.config?.tamanoLetra]);

  useEffect(() => {
    function verificarCambioDeMes() {
      const actual = getPeriod();
      setPeriodoRevision((previo) => (previo === actual ? previo : actual));
    }
    const interval = setInterval(verificarCambioDeMes, 60_000);
    window.addEventListener("focus", verificarCambioDeMes);
    document.addEventListener("visibilitychange", verificarCambioDeMes);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", verificarCambioDeMes);
      document.removeEventListener("visibilitychange", verificarCambioDeMes);
    };
  }, []);

  useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    let activo = true;

    async function verificarVersionPublicada() {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      await refreshServiceWorkers();
      const res = await fetchPublishedVersion();
      if (!activo || !res.ok) return;
      setServerVersionPayload(res.payload);
    }

    verificarVersionPublicada();
    const interval = setInterval(verificarVersionPublicada, 120_000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") verificarVersionPublicada();
    };
    window.addEventListener("focus", verificarVersionPublicada);
    window.addEventListener("online", verificarVersionPublicada);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      activo = false;
      clearInterval(interval);
      window.removeEventListener("focus", verificarVersionPublicada);
      window.removeEventListener("online", verificarVersionPublicada);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    if (!dbLoaded || !configDocExists) return;
    const nextConfig = buildUpdatedMinAppVersionsConfig({
      config: db.config,
      variant: APP_VARIANT,
      currentVersion: APP_VERSION,
      serverVersion: serverVersionPayload?.version || null,
      isProd: Boolean(import.meta.env?.PROD),
      isOffline: offline,
      isAuthenticated: esSesionAutenticada(authUser),
    });
    if (!nextConfig) return;
    publishMinAppVersion(APP_VARIANT, APP_VERSION).then((ok) => {
      if (!ok) return;
      applyDbSnapshot((prev) => ({
        ...prev,
        config: {
          ...prev.config,
          minAppVersions: nextConfig.minAppVersions,
        },
      }));
    });
  }, [
    authUser,
    dbLoaded,
    configDocExists,
    offline,
    db.config,
    serverVersionPayload,
    applyDbSnapshot,
  ]);

  const versionStatus = resolveVersionUpdateState({
    currentVersion: APP_VERSION,
    currentVariant: APP_VARIANT,
    serverPayload: serverVersionPayload,
    firestoreMinAppVersions: db.config?.minAppVersions,
  });

  const isInitialScreen =
    !authReady ||
    !esSesionAutenticada(authUser) ||
    loading ||
    profile === null ||
    profile === "picker" ||
    (profile?.type === "admin" && !adminUnlocked);

  useEffect(() => {
    if (!versionStatus.updateRequired || offline || !isInitialScreen) return;
    if (
      consumeAutoReloadAllowance({
        targetVersion: versionStatus.targetVersion,
      })
    ) {
      setUpdatingApp(true);
      forceAppUpdate({
        targetVersion: versionStatus.targetVersion,
        cacheBust: true,
      });
    }
  }, [
    versionStatus.updateRequired,
    versionStatus.targetVersion,
    offline,
    isInitialScreen,
  ]);

  useEffect(() => {
    let activo = true;
    let unsubscribe = () => {};

    async function observarSesion() {
      try {
        await setPersistence(firebaseAuth, PERSISTENCIA_SESION);
      } catch (error) {
        console.error("No se pudo configurar la sesión del navegador", error);
      }

      if (!activo) return;
      unsubscribe = onAuthStateChanged(firebaseAuth, (usuario) => {
        if (!activo) return;
        setAuthUser(usuario);
        if (esSesionAutenticada(usuario)) {
          const perfilGuardado = parsearPerfilActivo(
            localStorage.getItem("repartoAgua_perfilActivo")
          );
          setProfile(perfilInicialParaSesion(usuario, perfilGuardado));
          setAdminUnlocked(
            sessionStorage.getItem("adminUnlocked") === "true"
          );
        } else {
          setProfile(null);
          setAdminUnlocked(false);
          localStorage.removeItem("repartoAgua_perfilActivo");
          sessionStorage.removeItem("adminUnlocked");
        }
        setConnError(null);
        setAuthReady(true);
      });
    }

    observarSesion();
    return () => {
      activo = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!esSesionAutenticada(authUser)) {
      setLoading(false);
      setDbLoaded(false);
      setConfigDocExists(false);
      return undefined;
    }

    setLoading(true);
    setDbLoaded(false);
    setConfigDocExists(false);
    const loaded = new Set();
    function markLoaded(key) {
      loaded.add(key);
      if (loaded.size === 7) {
        setLoading(false);
        setDbLoaded(true);
      }
    }

    migrarFormatoViejoSiHaceFalta();
    migrarStockViejoSiHaceFalta();
    migrarEnvasesClientesSiHaceFalta({
      envasesPermanentesDe,
      envasesExtraDe,
    });

    const unsubs = [
      subscribeCollection(
        "clientes",
        (v) => {
          applyDbSnapshot((p) => ({ ...p, clientes: v }));
          markLoaded("clientes");
          setConnError(null);
        },
        setConnError
      ),
      subscribeCollection(
        "visitas",
        (v) => {
          applyDbSnapshot((p) => ({ ...p, visitas: v }));
          markLoaded("visitas");
          setConnError(null);
        },
        setConnError
      ),
      subscribeCollection(
        "gastos",
        (v) => {
          applyDbSnapshot((p) => ({ ...p, gastos: v }));
          markLoaded("gastos");
          setConnError(null);
        },
        setConnError
      ),
      subscribeCollection(
        "stock",
        (v) => {
          applyDbSnapshot((p) => ({ ...p, stock: v }));
          markLoaded("stock");
          setConnError(null);
        },
        setConnError
      ),
      subscribeCollection(
        "promotions",
        (v) => {
          applyDbSnapshot((p) => ({ ...p, promotions: v }));
          markLoaded("promotions");
          setConnError(null);
        },
        setConnError
      ),
      subscribeCollection(
        "subscriptions",
        (v) => {
          applyDbSnapshot((p) => ({ ...p, subscriptions: v }));
          markLoaded("subscriptions");
          setConnError(null);
        },
        setConnError
      ),
      subscribeConfigDoc(
        clone(DEFAULT_CONFIG),
        (v, meta = {}) => {
          const normalizada = {
            ...clone(DEFAULT_CONFIG),
            ...v,
            precios: { ...DEFAULT_CONFIG.precios, ...(v?.precios || {}) },
            preciosEnvasesRotos: normalizarPreciosEnvasesRotos(
              v?.preciosEnvasesRotos
            ),
            stockTotal: {
              ...DEFAULT_CONFIG.stockTotal,
              ...(v?.stockTotal || {}),
            },
          };
          setConfigDocExists(Boolean(meta.exists));
          applyDbSnapshot((p) => ({ ...p, config: normalizada }));
          markLoaded("config");
          setConnError(null);
        },
        setConnError
      ),
    ];

    return () => unsubs.forEach((u) => u());
  }, [authUser?.uid, applyDbSnapshot]);

  useEffect(() => {
    if (!esSesionAutenticada(authUser) || loading || !dbLoaded) return;
    const renewal = renewMonthlySubscriptions({
      clients: db.clientes,
      subscriptions: db.subscriptions,
      visits: db.visitas,
    });
    const huboCambios =
      renewal.renewed.length > 0 ||
      (renewal.synced && renewal.synced.length > 0) ||
      (renewal.reconciledVisits && renewal.reconciledVisits.length > 0);
    if (!huboCambios) return;

    mutate({
      ...db,
      clientes: renewal.clients,
      subscriptions: renewal.subscriptions,
      visitas: renewal.visits,
    });
  }, [authUser?.uid, loading, dbLoaded, db, mutate, periodoRevision]);

  useEffect(() => {
    if (!esSesionAutenticada(authUser) || loading || !dbLoaded) return;
    const scheduled = generateInstallmentExpenses({
      plans: db.config.gastosEnCuotas || [],
      expenses: db.gastos,
      currentPeriod: getPeriod(),
    });
    if (!scheduled.generated.length) return;
    mutate({ ...db, gastos: scheduled.expenses });
  }, [authUser?.uid, loading, db, mutate]);

  async function iniciarSesion(email, password) {
    try {
      await signInWithEmailAndPassword(firebaseAuth, email, password);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mensajeDeErrorDeAcceso(error) };
    }
  }

  async function cerrarSesion() {
    try {
      localStorage.removeItem("repartoAgua_perfilActivo");
      sessionStorage.removeItem("adminUnlocked");
      await signOut(firebaseAuth);
    } catch (error) {
      console.error("No se pudo cerrar la sesión", error);
    }
  }

  function elegirAdmin() {
    const nextProfile = { type: "admin" };
    setProfile(nextProfile);
    setAdminUnlocked(false);
    sessionStorage.removeItem("adminUnlocked");
    const serialized = serializarPerfilActivo(nextProfile);
    if (serialized) {
      localStorage.setItem("repartoAgua_perfilActivo", serialized);
    }
  }

  function elegirRepartidor(r) {
    const nextProfile = { type: "repartidor", id: r.id };
    setProfile(nextProfile);
    const serialized = serializarPerfilActivo(nextProfile);
    if (serialized) {
      localStorage.setItem("repartoAgua_perfilActivo", serialized);
    }
  }

  function salirDelPerfil() {
    setProfile("picker");
    setAdminUnlocked(false);
    localStorage.removeItem("repartoAgua_perfilActivo");
    sessionStorage.removeItem("adminUnlocked");
  }

  function ejecutarActualizacionObligatoria() {
    if (offline) return;
    setUpdatingApp(true);
    forceAppUpdate({
      targetVersion: versionStatus.targetVersion,
      cacheBust: true,
    });
  }

  if (versionStatus.updateRequired) {
    return (
      <UpdateRequiredScreen
        currentVersion={APP_VERSION}
        targetVersion={versionStatus.targetVersion}
        offline={offline}
        updating={updatingApp}
        onUpdate={ejecutarActualizacionObligatoria}
      />
    );
  }

  if (!authReady) {
    return <LoadingScreen />;
  }

  if (!esSesionAutenticada(authUser)) {
    return <LoginGate onLogin={iniciarSesion} />;
  }

  if (loading || profile === null) {
    return <LoadingScreen />;
  }

  if (connError) {
    return (
      <Screen>
        <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
          <WifiOff size={28} color={C.danger} />
          <div className="text-sm font-bold mt-2">
            No se pudo conectar a la base de datos
          </div>
          <div className="text-xs mt-1" style={{ color: C.muted }}>
            Revisá tus credenciales de Firebase en <code>src/firebaseConfig.js</code>{" "}
            y la conexión de red.
          </div>
          <div
            className="text-[11px] mt-3 font-mono"
            style={{ color: C.mutedLight }}
          >
            {String(connError.message || connError)}
          </div>
        </div>
      </Screen>
    );
  }

  if (profile === "picker") {
    const alertasAdminCount = getPendingClientAdminAlerts(
      db.clientes,
      db.config.repartidores
    ).count;
    return (
      <ProfileSelect
        config={db.config}
        alertasAdminCount={alertasAdminCount}
        onPickAdmin={elegirAdmin}
        onPickRepartidor={elegirRepartidor}
        onSignOut={cerrarSesion}
      />
    );
  }

  if (profile.type === "admin") {
    if (!adminUnlocked) {
      return (
        <AdminGate
          config={db.config}
          onBack={salirDelPerfil}
          onUnlock={() => {
            setAdminUnlocked(true);
            sessionStorage.setItem("adminUnlocked", "true");
          }}
          onSetPin={(pin) => {
            mutate((prevDb) => ({
              ...prevDb,
              config: { ...prevDb.config, adminPin: pin },
            }));
            setAdminUnlocked(true);
            sessionStorage.setItem("adminUnlocked", "true");
          }}
        />
      );
    }
    return (
      <ErrorBoundary onReset={salirDelPerfil}>
        <Suspense fallback={<LoadingScreen label="Abriendo panel de administrador…" />}>
          <AdminApp
            db={db}
            mutate={mutate}
            onLogout={salirDelPerfil}
            offline={offline}
          />
        </Suspense>
      </ErrorBoundary>
    );
  }

  if (profile.type === "repartidor") {
    const rep = db.config.repartidores.find((r) => r.id === profile.id);
    if (!rep) {
      return (
        <Screen>
          <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
            <AlertCircle size={28} color={C.danger} />
            <div className="text-sm font-bold mt-2">Tu perfil ya no existe</div>
            <div className="text-xs mb-4" style={{ color: C.muted }}>
              Puede que falte recuperarlo en Administrador o que lo hayan eliminado.
            </div>
            <Btn onClick={salirDelPerfil}>Volver a elegir perfil</Btn>
          </div>
        </Screen>
      );
    }
    return (
      <ErrorBoundary onReset={salirDelPerfil}>
        <Suspense fallback={<LoadingScreen label="Cargando recorrido…" />}>
          <RepartidorApp
            db={db}
            mutate={mutate}
            repartidor={rep}
            onLogout={salirDelPerfil}
            offline={offline}
          />
        </Suspense>
      </ErrorBoundary>
    );
  }

  return null;
}
