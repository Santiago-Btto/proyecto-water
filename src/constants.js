import { DEFAULT_PRECIOS_ENVASES_ROTOS } from "./brokenContainerCharges";

export const C = {
  bg: "#F2F8F9",
  soft: "#F2F8F9",
  surface: "#FFFFFF",
  ink: "#0B2B3C",
  muted: "#5E7A87",
  mutedLight: "#93A9B1",
  primary: "#0C6478",
  primaryDark: "#082C38",
  accent: "#0FA9B8",
  accentSoft: "#DFF4F6",
  success: "#1E9E5A",
  successBg: "#E7F7EE",
  warning: "#C97A17",
  warningBg: "#FBF0DF",
  danger: "#D14343",
  dangerBg: "#FBEAEA",
  border: "#DEE9EB",
};

export const DIAS = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
];

export const DIAS_JS = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];

export const PRODUCTOS = [
  { key: "b20", label: "Bidón 20L", corto: "20L", retornable: true },
  { key: "b12", label: "Bidón 12L", corto: "12L", retornable: true },
  { key: "sifon", label: "Sifón", corto: "Sifón", retornable: true },
  { key: "jugo", label: "Jugo", corto: "Jugo", retornable: false },
  { key: "jugo5", label: "Jugo 5L", corto: "Jugo 5L", retornable: false },
  {
    key: "dispenserNatural",
    label: "Dispenser natural",
    corto: "Dispenser",
    retornable: false,
  },
];

export const PRODUCTOS_RETORNABLES = PRODUCTOS.filter((p) => p.retornable);

export const CATEGORIAS_GASTO = [
  { key: "combustible", label: "Combustible", tone: "warning" },
  { key: "mantenimiento", label: "Mantenimiento", tone: "danger" },
  { key: "compras", label: "Compras", tone: "accent" },
  { key: "carga", label: "Carga", tone: "accent" },
  { key: "sueldos", label: "Sueldos", tone: "success" },
  { key: "servicios", label: "Servicios", tone: "muted" },
  { key: "seguros", label: "Seguros", tone: "accent" },
  { key: "otros", label: "Otros", tone: "muted" },
];

export const DEFAULT_CONFIG = {
  adminPin: "",
  repartidores: [],
  inicioSemana: "domingo",
  gastosEnCuotas: [],
  precios: {
    b20: 0,
    b12: 0,
    sifon: 0,
    jugo: 0,
    jugo5: 0,
    dispenserNatural: 0,
  },
  preciosEnvasesRotos: { ...DEFAULT_PRECIOS_ENVASES_ROTOS },
  stockActivo: false,
  stockTotal: {
    b20: 0,
    b12: 0,
    sifon: 0,
    esqueletos: 0,
  },
};

export const NOMBRES_MES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

export const NOTAS_RAPIDAS = ["No estaba", "No quiso hoy", "Volver más tarde"];
