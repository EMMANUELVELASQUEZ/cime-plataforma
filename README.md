<p align="center">
  <img src="docs/readme/banner.svg" alt="CIME Veracruz — Plataforma institucional del Colegio de Ingenieros Mecánicos y Electricistas de Veracruz" width="100%">
</p>

<p align="center">
  <a href="https://cime-app-production-5a3b.up.railway.app/login"><img alt="Producción" src="https://img.shields.io/badge/producci%C3%B3n-en%20l%C3%ADnea-2ea44f?style=for-the-badge&logo=railway&logoColor=white"></a>
  <img alt="Next.js 14" src="https://img.shields.io/badge/Next.js-14-000000?style=for-the-badge&logo=nextdotjs&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white">
  <img alt="Prisma" src="https://img.shields.io/badge/Prisma-5-2D3748?style=for-the-badge&logo=prisma&logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-Railway-4169E1?style=for-the-badge&logo=postgresql&logoColor=white">
  <img alt="Auth.js" src="https://img.shields.io/badge/Auth.js-v5-7C3AED?style=for-the-badge&logo=auth0&logoColor=white">
</p>

<p align="center">
  <b>Portal único para colegiados, peritos, tesorería y administración del CIME Veracruz.</b><br>
  Expedientes, cursos con constancia en PDF, pagos y cobranza, avisos, mensajería y gestión de cuentas.
</p>

<p align="center">
  <a href="#-módulos">Módulos</a> ·
  <a href="#-galería">Galería</a> ·
  <a href="#-arquitectura">Arquitectura</a> ·
  <a href="#-base-de-datos">Base de datos</a> ·
  <a href="#-instalación-local">Instalación</a> ·
  <a href="#-despliegue">Despliegue</a> ·
  <a href="#-seguridad">Seguridad</a>
</p>

<br>

<p align="center">
  <img src="docs/readme/login.webp" alt="Pantalla de inicio de sesión con el mapa de Veracruz" width="92%">
</p>

---

## ✦ En números

<table>
  <tr>
    <td align="center" width="25%"><h3>4</h3><sub>roles con portal propio</sub></td>
    <td align="center" width="25%"><h3>54</h3><sub>pantallas</sub></td>
    <td align="center" width="25%"><h3>55</h3><sub>endpoints de API</sub></td>
    <td align="center" width="25%"><h3>24</h3><sub>tablas en PostgreSQL</sub></td>
  </tr>
</table>

## ◆ Módulos

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🎓 Colegiado · <code>/dashboard</code></h3>
      <ul>
        <li>Inicio con horas acreditadas, vigencia y avisos fijados</li>
        <li>Mis cursos: lecciones, recursos y progreso</li>
        <li><b>Constancias en PDF</b> con folio y código de verificación</li>
        <li>Pagos y cuotas con <b>referencia de pago</b> (copiar o WhatsApp)</li>
        <li>Planes de pago, calendario, directorio y mensajes</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>⚖️ Perito · <code>/perito</code></h3>
      <ul>
        <li>Información y expediente profesional</li>
        <li>Especialidades, formación y documentos</li>
        <li>Historial de expedientes y trámites</li>
        <li>Mis pagos: cursos, abonos y saldo</li>
        <li>Avisos, calendario y mensajes</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🏛️ Tesorería · <code>/tesorero</code></h3>
      <ul>
        <li>KPIs: ingresos del mes, recaudado y pendientes</li>
        <li>Gestión de pagos con filtros y <b>exportación CSV</b></li>
        <li>Cobranza de colegiados</li>
        <li><b>Expedientes de peritos</b>: concentrado, expediente individual, <b>importar y descargar Excel</b></li>
        <li>Reportes financieros y facturas</li>
        <li>Diseño para impresión</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🛡️ Administración · <code>/admin</code></h3>
      <ul>
        <li>Padrón de colegiados y de peritos (alta, edición, expediente)</li>
        <li><b>Cuentas</b>: cambiar clave, desactivar o eliminar</li>
        <li>Cursos, módulos, eventos, avisos y comunicados</li>
        <li>Pagos, planes, expedientes y documentos internos</li>
        <li>Bandeja de mensajes con todos los miembros</li>
      </ul>
    </td>
  </tr>
</table>

## ◆ Galería

> [!NOTE]
> Todas las capturas se tomaron en un entorno local con **datos ficticios de demostración**. No aparece ningún dato real de colegiados ni de peritos.

### Portal del colegiado

<table>
  <tr>
    <td width="50%"><img src="docs/readme/colegiado-inicio.webp" alt="Inicio del colegiado"><p align="center"><sub><b>Inicio</b>: horas, vigencia y avisos del Colegio</sub></p></td>
    <td width="50%"><img src="docs/readme/colegiado-pagos.webp" alt="Referencia de pago del colegiado"><p align="center"><sub><b>Pagos y cuotas</b>: referencia de pago lista para enviar</sub></p></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/readme/colegiado-cursos.webp" alt="Cursos del colegiado"><p align="center"><sub><b>Mis cursos</b>: progreso y constancias</sub></p></td>
    <td width="50%"><img src="docs/readme/constancia.webp" alt="Constancia en PDF"><p align="center"><sub><b>Constancia PDF</b>: folio y código de verificación</sub></p></td>
  </tr>
</table>

### Portal del perito

<p align="center"><img src="docs/readme/perito-inicio.webp" alt="Inicio del perito" width="88%"></p>

### Tesorería

<table>
  <tr>
    <td width="50%"><img src="docs/readme/tesorero-inicio.webp" alt="Panel del tesorero"><p align="center"><sub><b>Panel financiero</b>: KPIs y pagos recientes</sub></p></td>
    <td width="50%"><img src="docs/readme/tesorero-pagos.webp" alt="Gestión de pagos"><p align="center"><sub><b>Gestión de pagos</b>: filtros y exportación</sub></p></td>
  </tr>
</table>

<details>
<summary><b>🌙 Modo oscuro</b></summary>
<br>
<p align="center"><img src="docs/readme/tesorero-oscuro.webp" alt="Panel del tesorero en modo oscuro" width="88%"></p>
</details>

### Administración

<table>
  <tr>
    <td width="50%"><img src="docs/readme/admin-inicio.webp" alt="Panel del Colegio"><p align="center"><sub><b>Panel del Colegio</b></sub></p></td>
    <td width="50%"><img src="docs/readme/admin-colegiados.webp" alt="Padrón de colegiados"><p align="center"><sub><b>Padrón</b> de colegiados</sub></p></td>
  </tr>
</table>

<p align="center"><img src="docs/readme/admin-cuentas.webp" alt="Gestión de cuentas" width="92%"><br><sub><b>Cuentas</b>: colegiados, peritos y tesorería, cada uno en su pestaña, con cambio de clave, activación y eliminación</sub></p>

## ◆ Arquitectura

```mermaid
flowchart LR
    U(["👤 Navegador<br/>colegiado · perito · tesorero · admin"]) -->|HTTPS| MW{{"middleware.ts<br/>sesión JWT"}}
    MW -->|sin sesión| L["/login"]
    MW --> APP

    subgraph APP["Next.js 14 · App Router (Railway)"]
        direction TB
        RSC["Server Components<br/>/dashboard · /perito · /tesorero · /admin"]
        API["Route Handlers<br/>/api/**"]
        AUTH["Auth.js v5<br/>credenciales + bcrypt"]
    end

    RSC --> PR[("Prisma ORM")]
    API --> PR
    AUTH --> PR
    PR --> DB[("PostgreSQL<br/>Railway")]
    API --> BLOB[["Vercel Blob<br/>documentos"]]
    API --> PDF[["pdf-lib<br/>constancias"]]

    classDef gold fill:#0D2060,stroke:#E8C060,color:#fff
    class MW,AUTH gold
```

| Capa | Tecnología | Uso |
|---|---|---|
| **Frontend** | Next.js 14 · React 18 · Tailwind + CSS propio | Server Components, tema claro/oscuro, iconos `lucide-react` |
| **Autenticación** | Auth.js v5 (credenciales, JWT) | Roles `ADMIN`, `COLEGIADO`, `PERITO`, `CONTADOR_TESORERO`; las cuentas suspendidas no pueden entrar |
| **Datos** | Prisma 5 + PostgreSQL | 24 modelos y 7 enums |
| **Archivos** | `@vercel/blob` | Documentos y comprobantes |
| **Documentos** | `pdf-lib` · `xlsx` · `exceljs` | Constancias PDF, lectura y generación de Excel con formato |
| **Infraestructura** | Railway | Despliegue automático desde `main` |

### Estructura

```text
cime-plataforma/
├── app/
│   ├── login/            → acceso con número de colegiado o correo
│   ├── dashboard/        → portal del colegiado
│   ├── perito/           → portal del perito
│   ├── tesorero/         → panel financiero
│   ├── admin/            → administración del Colegio (incluye /admin/cuentas)
│   ├── api/              → 55 endpoints protegidos por rol
│   └── globals.css       → sistema visual (tokens navy · dorado, claro/oscuro)
├── components/           → AppShell, carruseles, UI de tesorería
├── lib/                  → auth, prisma, sincronización del admin principal
├── prisma/
│   ├── schema.prisma     → modelo de datos
│   └── seed.ts
├── public/brand/         → emblema 3D del CIME
└── docs/readme/          → imágenes de este README
```

## ◆ Base de datos

```mermaid
erDiagram
    Usuario ||--o{ Pago : realiza
    Usuario ||--o{ InscripcionCurso : se_inscribe
    Usuario ||--o{ Mensaje : envia
    Usuario ||--o| Expediente : tiene
    Usuario ||--o{ SolicitudPlan : solicita
    Usuario ||--o{ EspecialidadPerito : acredita
    Usuario ||--o{ FormacionPerito : cursa
    Usuario ||--o{ PagoCursoPerito : abona
    Usuario ||--o{ MovimientoPerito : registra
    Usuario ||--o{ EvaluacionPerito : evalua
    Usuario ||--o{ ValidacionPerito : valida
    Curso ||--o{ ModuloCurso : contiene
    ModuloCurso ||--o{ Leccion : contiene
    Leccion ||--o{ RecursoLeccion : incluye
    Leccion ||--o{ LeccionCompletada : registra
    InscripcionCurso ||--o{ LeccionCompletada : avanza
    Curso ||--o{ InscripcionCurso : recibe
    Curso ||--o{ Pago : genera
    Expediente ||--o{ EntradaExpediente : acumula
    PlanPago ||--o{ SolicitudPlan : recibe
```

<details>
<summary><b>Las 24 tablas, agrupadas por dominio</b></summary>
<br>

| Dominio | Tablas |
|---|---|
| **Personas** | `Usuario`, `Mensaje`, `DirectorioMiembro` |
| **Formación** | `Curso`, `ModuloCurso`, `Leccion`, `RecursoLeccion`, `LeccionCompletada`, `InscripcionCurso` |
| **Finanzas** | `Pago`, `PlanPago`, `SolicitudPlan`, `PagoCursoPerito` |
| **Peritos** | `EspecialidadPerito`, `FormacionPerito`, `MovimientoPerito`, `EvaluacionPerito`, `ValidacionPerito`, `CoordinadorPericia` |
| **Expedientes** | `Expediente`, `EntradaExpediente`, `DocumentoAdmin` |
| **Comunicación** | `Evento`, `Aviso` |

**Enums:** `Rol` · `EstadoColegiado` · `EstadoCurso` · `TipoRecurso` · `EstadoInscripcion` · `EstadoExpediente` · `TipoEntrada`

</details>

## ◆ Instalación local

**Requisitos:** Node.js 20 o superior y PostgreSQL 14 o superior.

```bash
# 1. Clonar e instalar
git clone https://github.com/EMMANUELVELASQUEZ/cime-plataforma.git
cd cime-plataforma
npm install

# 2. Variables de entorno
cp .env.example .env
#   DATABASE_URL, NEXTAUTH_SECRET (openssl rand -base64 32), NEXTAUTH_URL,
#   ADMIN_CORREO y ADMIN_PASSWORD (administrador principal)

# 3. Base de datos
npm run db:push      # crea las tablas a partir de schema.prisma
npm run db:seed      # crea el administrador principal y un colegiado de ejemplo

# 4. Arrancar
npm run dev          # http://localhost:3000
```

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | `prisma generate` + compilación de producción |
| `npm start` | Servidor de producción |
| `npm run db:push` | Aplica `schema.prisma` a la base |
| `npm run db:seed` | Datos iniciales |
| `npm run db:studio` | Explorador visual de la base (Prisma Studio) |

## ◆ Despliegue

Railway despliega automáticamente cada `push` a **`main`**: servicio `cime-app` y base `Postgres`.

> [!IMPORTANT]
> **Cambios de esquema: primero la base, después el código.** En producción, el esquema de Prisma **no se aplica solo**. Si agregas o cambias columnas en `schema.prisma`, aplícalas a la base de datos de producción *antes* de publicar el código que las usa. Si no, el login y las pantallas que lean esas columnas fallarán.

```text
1. Edita prisma/schema.prisma
2. Revisa el diff     →  npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma
3. Aplica el esquema  →  npx prisma db push   (contra la base de producción)
4. git push origin main → Railway compila y publica
5. Verifica /login (200) y los registros del servicio
```

> [!WARNING]
> Railway retirará la configuración por archivo (`railway.toml`) el **1 de diciembre de 2026**. Hay que mover el build, el arranque y la política de reinicio a la configuración del servicio en el panel de Railway.

## ◆ Seguridad

- Contraseñas con **bcrypt**; nunca se guardan ni se muestran en texto plano.
- Sesión **JWT** firmada con `NEXTAUTH_SECRET`. `middleware.ts` protege todas las rutas privadas.
- Cada endpoint de `/api` valida el rol. Las acciones sobre cuentas son solo para `ADMIN` y no afectan la propia cuenta ni a otros administradores.
- Las cuentas **desactivadas** (`SUSPENDIDO`) no pueden iniciar sesión.
- Una cuenta con historial (pagos, cursos o expediente) no se puede eliminar; se desactiva.
- Las constancias solo las descarga su titular o un administrador, y llevan un código de verificación HMAC.
- El repositorio no contiene secretos. Los valores reales viven en las variables de Railway.

## ◆ Documentación

La documentación técnica completa vive en una bóveda de **Obsidian** (50 notas). Incluye arquitectura, cada tabla, los endpoints, roles, operación, respaldos, incidentes y la integración con el sistema de sellos.

---

<p align="center">
  <img src="public/brand/cime-3d-emblem.png" alt="Emblema CIME" width="64"><br>
  <sub><b>Colegio de Ingenieros Mecánicos y Electricistas de Veracruz</b><br>
  © 2026 CIME Veracruz · Uso institucional</sub>
</p>
