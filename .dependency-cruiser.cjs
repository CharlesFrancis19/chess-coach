/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "core-solo-depende-de-si-mismo",
      severity: "error",
      comment: "chess-core es el dominio puro: no importa apps ni otros paquetes.",
      from: { path: "^packages/chess-core/" },
      to: { path: "^(packages/(?!chess-core/)|apps/)" },
    },
    {
      name: "paquetes-no-importan-apps",
      severity: "error",
      comment: "Los paquetes no conocen a las aplicaciones que los consumen.",
      from: { path: "^packages/" },
      to: { path: "^apps/" },
    },
    {
      name: "web-no-importa-api",
      severity: "error",
      comment: "Cada app se despliega por separado; no se importan entre sí.",
      from: { path: "^apps/web/" },
      to: { path: "^apps/api/" },
    },
    {
      name: "api-no-importa-web",
      severity: "error",
      comment: "Cada app se despliega por separado; no se importan entre sí.",
      from: { path: "^apps/api/" },
      to: { path: "^apps/web/" },
    },
    {
      name: "produccion-no-importa-tests",
      severity: "error",
      comment: "El código de producción no puede depender de tests.",
      from: { path: "^packages/[^/]+/src/" },
      to: { path: "^packages/[^/]+/tests/" },
    },
    {
      name: "sin-ciclos",
      severity: "error",
      comment: "Un ciclo entre módulos es deuda estructural.",
      from: {},
      to: { circular: true },
    },
    {
      name: "sin-dependencias-no-resueltas",
      severity: "error",
      comment: "Una dependencia que no resuelve es un import roto o una configuración incompleta.",
      from: { path: "^packages/" },
      to: { couldNotResolve: true },
    },
    {
      name: "sin-huerfanos",
      severity: "warn",
      comment: "Un módulo que nadie importa suele ser código muerto.",
      from: {
        orphan: true,
        pathNot: [
          "/index\\.ts$",
          "\\.test\\.ts$",
          "fixtures\\.ts$",
          "\\.d\\.ts$",
          "tsup\\.config\\.ts$",
          "vitest\\.config\\.ts$",
          "drizzle\\.config\\.ts$",
        ],
      },
      to: {},
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)(node_modules|dist|coverage)/" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default"],
    },
    reporterOptions: {
      dot: { collapsePattern: "node_modules/(@[^/]+/[^/]+|[^/]+)" },
    },
  },
};
