import {
  categories,
  locations,
  seed,
  getReports,
  saveReport,
  locationName,
  getSession,
  endSession,
  formatDate,
  escapeHTML as esc,
  badge,
} from "./data.js";

const $ = (selector) => document.querySelector(selector);

// Transiciones válidas definidas
const VALID_TRANSITIONS = {
  "Recibido": ["En proceso", "Rechazado/Cerrado"],
  "En proceso": ["En espera de materiales/autorización", "Resuelto"],
  "En espera de materiales/autorización": ["En proceso"],
  "Resuelto": [],
  "Rechazado/Cerrado": [],
};

const FINAL_STATES = ["Resuelto", "Rechazado/Cerrado"];

const PRIORITY_RANK = {
  "Alta": 1,
  "Media": 2,
  "Baja": 3,
  "Sin asignar": 4,
};

let allReports = [];
let activeDetailReport = null;
let photoURLs = [];
let toastTimer;

// Sesión activa
const sessionUser = getSession();
const CURRENT_USER = sessionUser?.name
  ? `${sessionUser.name} (Mantenimiento)`
  : "Personal de Mantenimiento";

if ($("#account-link") && sessionUser?.name) {
  $("#account-link").textContent = sessionUser.name;
}

$("#logout")?.addEventListener("click", () => {
  endSession();
  location.assign("index.html");
});

// Menú móvil
$(".menu-toggle")?.addEventListener("click", () => {
  const open = $("#main-nav").classList.toggle("open");
  $(".menu-toggle").setAttribute("aria-expanded", String(open));
  $(".menu-toggle").setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("#main-nav")?.classList.contains("open")) {
    $(".menu-toggle").click();
    $(".menu-toggle").focus();
  }
});

// Notificaciones temporales
function showToast(msg) {
  const box = $("#toast");
  if (!box) return;
  box.textContent = msg;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    box.hidden = true;
  }, 4000);
}

// Poblar filtros desde el catálogo compartido en data.js
function populateCatalogFilters() {
  const catSelect = $("#order-filter-category");
  const locSelect = $("#order-filter-location");

  if (catSelect) {
    for (const item of categories) {
      const opt = document.createElement("option");
      opt.value = typeof item === "string" ? item : item.id;
      opt.textContent = typeof item === "string" ? item : item.name;
      catSelect.append(opt);
    }
  }

  if (locSelect) {
    for (const item of locations) {
      const opt = document.createElement("option");
      opt.value = typeof item === "string" ? item : item.id;
      opt.textContent = typeof item === "string" ? item : item.name;
      locSelect.append(opt);
    }
  }
}

function priorityLabel(prio) {
  const value = prio || "Sin asignar";
  if (value === "Alta") return '<span class="prio-alta">Alta</span>';
  if (value === "Media") return '<span class="prio-media">Media</span>';
  if (value === "Baja") return '<span class="prio-baja">Baja</span>';
  return '<span class="prio-baja">Sin asignar</span>';
}

function releaseDetailPhotos() {
  photoURLs.forEach(URL.revokeObjectURL);
  photoURLs = [];
}

function updateKPIs() {
  $("#kpi-recibido").textContent = allReports.filter((r) => r.state === "Recibido").length;
  $("#kpi-proceso").textContent = allReports.filter((r) => r.state === "En proceso").length;
  $("#kpi-espera").textContent = allReports.filter(
    (r) => r.state === "En espera de materiales/autorización",
  ).length;
  $("#kpi-finalizados").textContent = allReports.filter((r) =>
    FINAL_STATES.includes(r.state),
  ).length;
}

function renderTables() {
  updateKPIs();

  const q = $("#order-search").value.trim().toLowerCase();
  const cat = $("#order-filter-category").value;
  const loc = $("#order-filter-location").value;
  const st = $("#order-filter-status").value;
  const urg = $("#order-filter-urgency").value;

  const openReports = allReports
    .filter((r) => {
      if (FINAL_STATES.includes(r.state)) return false;
      if (cat && r.category !== cat) return false;
      if (loc && r.location !== loc) return false;
      if (st && r.state !== st) return false;
      const perceived = r.urgency || r.perceivedUrgency || "Media";
      if (urg && perceived !== urg) return false;
      if (q) {
        const haystack = `${r.code} ${r.description} ${r.reference || ""} ${locationName(r.location)}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const rankA = PRIORITY_RANK[a.officialPriority || "Sin asignar"] || 9;
      const rankB = PRIORITY_RANK[b.officialPriority || "Sin asignar"] || 9;
      if (rankA !== rankB) return rankA - rankB;
      return (b.created || "").localeCompare(a.created || "");
    });

  $("#orders-count").textContent = `${openReports.length} incidencia(s) abierta(s)`;
  $("#orders-table-container").hidden = openReports.length === 0;
  $("#orders-empty-state").hidden = openReports.length > 0;

  $("#orders-table-body").innerHTML = openReports
    .map((r) => {
      const perceived = r.urgency || r.perceivedUrgency || "No indicada";
      return `
        <tr>
          <td><span class="code-tag">${esc(r.code)}</span></td>
          <td>${esc(formatDate(r.created))}</td>
          <td>
            <strong>${esc(r.category)}</strong><br />
            <span style="color: var(--muted); font-size: 0.8rem;">Urgencia percibida: ${esc(perceived)}</span>
          </td>
          <td>
            <strong>${esc(locationName(r.location))}</strong><br />
            <span style="color: var(--muted); font-size: 0.8rem;">${esc(r.reference || "Sin referencia")}</span>
          </td>
          <td>${priorityLabel(r.officialPriority)}</td>
          <td>${badge(r.state)}</td>
          <td>
            <div class="table-actions">
              <button type="button" class="button button-small" data-action="manage" data-code="${esc(r.code)}">
                Gestionar
              </button>
              <button type="button" class="button button-small button-outline" data-action="detail" data-code="${esc(r.code)}">
                Expediente
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");

  const closedReports = allReports
    .filter((r) => FINAL_STATES.includes(r.state))
    .sort((a, b) => (b.created || "").localeCompare(a.created || ""));

  $("#history-count").textContent = `${closedReports.length} expediente(s) en estado final`;
  $("#history-table-container").hidden = closedReports.length === 0;
  $("#history-empty-state").hidden = closedReports.length > 0;
// Filas del historial (aquí solo se puede ver el expediente, no gestionar)
  $("#history-table-body").innerHTML = closedReports
    .map(
      (r) => `
      <tr>
        <td><span class="code-tag">${esc(r.code)}</span></td>
        <td>${esc(formatDate(r.created))}</td>
        <td><strong>${esc(r.category)}</strong></td>
        <td>${esc(locationName(r.location))}${r.reference ? ` · ${esc(r.reference)}` : ""}</td>
        <td>${badge(r.state)}</td>
        <td>
          <div class="table-actions">
            <button type="button" class="button button-small button-outline" data-action="detail" data-code="${esc(r.code)}">
              Ver expediente
            </button>
          </div>
        </td>
      </tr>
    `,
    )
    .join("");
}

// Cambio de pestañas
// showClosed = true muestra el historial; false muestra las activas
function switchTab(showClosed) {
  $("#tab-activas-btn").setAttribute("aria-selected", String(!showClosed));
  $("#tab-historial-btn").setAttribute("aria-selected", String(showClosed));
  $("#section-activas").hidden = showClosed;
  $("#section-historial").hidden = !showClosed;
}
// Cada botón de pestaña llama a switchTab según lo que quiera mostrar
$("#tab-activas-btn")?.addEventListener("click", () => switchTab(false));
$("#tab-historial-btn")?.addEventListener("click", () => switchTab(true));

// Cualquier cambio en la búsqueda o en los filtros vuelve a dibujar las tablas
[
  "#order-search",
  "#order-filter-category",
  "#order-filter-location",
  "#order-filter-status",
  "#order-filter-urgency",
].forEach((sel) => {
  $(sel)?.addEventListener("input", renderTables);
  $(sel)?.addEventListener("change", renderTables);
});
// Botón "limpiar filtros": vacía todos los campos y recarga las tablas
$("#btn-clear-order-filters")?.addEventListener("click", () => {
  $("#order-search").value = "";
  $("#order-filter-category").value = "";
  $("#order-filter-location").value = "";
  $("#order-filter-status").value = "";
  $("#order-filter-urgency").value = "";
  renderTables();
});

// Contador de caracteres en vivo (>= 10 caracteres)
$("#manage-order-observation")?.addEventListener("input", () => {
  const len = $("#manage-order-observation").value.trim().length;
  $("#observation-char-count").textContent = `${len} / 10 caracteres mínimos`;
});

// Apertura de modales (Gestionar y Expediente completo)
document.addEventListener("click", (e) => {
  const closeBtn = e.target.closest("[data-close-modal]");
  if (closeBtn) {
    document.getElementById(closeBtn.dataset.closeModal)?.close();
    return;
  }
// Si no fue un botón de acción, no hacemos nada
  const actionBtn = e.target.closest("[data-action]");
  if (!actionBtn) return;
// Buscamos la incidencia por el código guardado en el botón
  const r = allReports.find((item) => item.code === actionBtn.dataset.code);
  if (!r) return;

  if (actionBtn.dataset.action === "manage") {
    // Las incidencias finalizadas no se pueden editar
    if (FINAL_STATES.includes(r.state)) {
      showToast("Los estados Resuelto y Rechazado/Cerrado son finales y no admiten edición.");
      return;
    }
 // Llenamos el modal con los datos de la incidencia
    $("#manage-order-id").value = r.code;
    $("#manage-order-code").textContent = r.code;
    $("#manage-order-current-status").innerHTML = badge(r.state);
    $("#manage-order-perceived").textContent = r.urgency || r.perceivedUrgency || "No indicada";
    $("#manage-order-location").textContent = `${locationName(r.location)}${r.reference ? ` (${r.reference})` : ""}`;
    $("#manage-order-desc").textContent = r.description;

    $("#manage-order-priority").value = r.officialPriority || "Sin asignar";
 // El selector de estado solo ofrece las transiciones permitidas desde el estado actual
    const allowed = VALID_TRANSITIONS[r.state] || [];
    $("#manage-order-next-status").innerHTML =
      `<option value="">Mantener estado actual (${esc(r.state)})</option>` +
      allowed.map((st) => `<option value="${esc(st)}">Cambiar a: ${esc(st)}</option>`).join("");
 // Limpiamos observación y errores de una gestión anterior, y abrimos el modal
    $("#manage-order-observation").value = "";
    $("#observation-char-count").textContent = "0 / 10 caracteres mínimos";
    $("#manage-observation-error").textContent = "";
    $("#modal-manage-order").showModal();
  }
//ACCIÓN: VER EXPEDIENTE 
  if (actionBtn.dataset.action === "detail") {
    activeDetailReport = r;
    releaseDetailPhotos();
    $("#detail-final-alert").hidden = !FINAL_STATES.includes(r.state);
 // Datos del reportante (si no hay nombre, el reporte es anónimo)
    const reporterInfo = r.reporterName
      ? `${esc(r.reporterName)}${r.reporterLink ? ` (${esc(r.reporterLink)})` : ""}`
      : "Reporte anónimo (RF-04)";
 // Historial cronológico: cada cambio con su estado, autor, fecha y nota
    const historyHtml = `
      <ul class="history-list">
        ${(r.history || [])
          .map(
            (h) => `
            <li>
              <div class="history-meta">
                <span>${badge(h.state)} ${h.author ? `· <strong>${esc(h.author)}</strong>` : ""}</span>
                <span>${esc(formatDate(h.date))}</span>
              </div>
              <div>${esc(h.note)}</div>
            </li>
          `,
          )
          .join("")}
      </ul>
    `;
  // Armamos el contenido completo del expediente
    $("#detail-content").innerHTML = `
      <div><dt>Código único</dt><dd class="code-tag">${esc(r.code)}</dd></div>
      <div><dt>Fecha de registro</dt><dd>${esc(formatDate(r.created))}</dd></div>
      <div><dt>Estado vigente</dt><dd>${badge(r.state)}</dd></div>
      <div><dt>Prioridad técnica oficial</dt><dd>${priorityLabel(r.officialPriority)}</dd></div>
      <div><dt>Urgencia percibida</dt><dd>${esc(r.urgency || r.perceivedUrgency || "No indicada")}</dd></div>
      <div><dt>Área solicitante</dt><dd>${esc(r.requestingArea || r.reporterLink || "Comunidad universitaria")}</dd></div>
      <div class="detail-full"><dt>Ubicación física</dt><dd>${esc(locationName(r.location))}${r.reference ? ` · ${esc(r.reference)}` : ""}</dd></div>
      <div class="detail-full"><dt>Reportante (solo visible a personal autorizado)</dt><dd>${reporterInfo}</dd></div>
      <div class="detail-full"><dt>Descripción del daño</dt><dd>${esc(r.description)}</dd></div>
      <div class="detail-full"><dt>Evidencia fotográfica adjunta (RF-03)</dt><dd id="detail-photos-slot">Sin fotografías adjuntas</dd></div>
      <div class="detail-full"><dt>Historial cronológico y trazabilidad (RF-18)</dt><dd>${historyHtml}</dd></div>
    `;
// Si hay fotos, reemplazamos el texto "Sin fotografías" por enlaces a cada una
    if (r.photos?.length) {
      const slot = $("#detail-photos-slot");
      slot.innerHTML = '<div class="photo-strip"></div>';
      const strip = slot.querySelector(".photo-strip");
      r.photos.forEach((photo, idx) => {
        if (photo instanceof Blob) {
            // Foto real (archivo): creamos una URL temporal y un enlace que la abre en otra pestaña
          const url = URL.createObjectURL(photo);
          photoURLs.push(url);
          const link = document.createElement("a");
          link.href = url;
          link.target = "_blank";
          link.rel = "noopener";
          link.className = "photo-placeholder";
          link.textContent = `📷 ${photo.name || `Fotografía ${idx + 1}`}`;
          strip.append(link);
        } else {
           // Foto guardada solo como texto (nombre): mostramos una etiqueta sin enlace
          const tag = document.createElement("span");
          tag.className = "photo-placeholder";
          tag.textContent = `📷 ${String(photo)}`;
          strip.append(tag);
        }
      });
    }

    $("#modal-order-detail").showModal();
  }
});
// Se ejecuta al enviar el formulario del modal "Gestionar"
// Guardar cambios en IndexedDB mediante saveReport()
$("#form-manage-order")?.addEventListener("submit", async (e) => {
  e.preventDefault();// Evitamos que la página se recargue
  const code = $("#manage-order-id").value;
  const r = allReports.find((item) => item.code === code);
  if (!r || FINAL_STATES.includes(r.state)) return;
 // Leemos lo que el usuario eligió en el formulario
  const newPriority = $("#manage-order-priority").value;
  const nextStatus = $("#manage-order-next-status").value;
  const observation = $("#manage-order-observation").value.trim();

  const errEl = $("#manage-observation-error");
  errEl.textContent = "";
// Detectamos qué cambió: prioridad, estado, o ambos
  const currentPriority = r.officialPriority || "Sin asignar";
  const priorityChanged = newPriority !== currentPriority;
  const statusChanged = Boolean(nextStatus);
 // Validación 1: tiene que haber al menos un cambio
  if (!priorityChanged && !statusChanged) {
    errEl.textContent = "Selecciona una nueva prioridad oficial o una transición de estado.";
    return;
  }
// Validaciones para cambio de estado
  if (statusChanged) {
     // Validación 2: la transición debe estar permitida (regla RN-02)
    const allowed = VALID_TRANSITIONS[r.state] || [];
    if (!allowed.includes(nextStatus)) {
      errEl.textContent = "Transición de estado no permitida según la regla RN-02.";
      return;
    }
     // Validación 3: cambiar de estado exige una observación de mínimo 10 caracteres (RF-18)
    if (observation.length < 10) {
      errEl.textContent =
        "La observación técnica es obligatoria y debe tener al menos 10 caracteres (RF-18).";
      return;
    }
  }
 // Aplicamos los cambios al objeto en memoria
  const nowISO = new Date().toISOString();
  r.history = r.history || [];

  if (priorityChanged) {
    r.officialPriority = newPriority;
  }

  if (statusChanged) {
    // Cambió el estado: lo actualizamos y dejamos constancia en el historial
    r.state = nextStatus;
    r.history.push({
      date: nowISO,
      state: nextStatus,
      note: observation,
      author: CURRENT_USER,
    });
  } else if (observation.length >= 10) {
     // Solo cambió la prioridad (con observación): se registra en el historial con el mismo estado
    r.history.push({
      date: nowISO,
      state: r.state,
      note: `[Prioridad oficial: ${newPriority}] ${observation}`,
      author: CURRENT_USER,
    });
  }
 // Guardamos en la base local; si sale bien, cerramos el modal y refrescamos las tablas
  try {
    await saveReport(r);
    $("#modal-manage-order").close();
    renderTables();
    showToast(
      statusChanged
        ? `Incidencia ${r.code} actualizada a "${nextStatus}" y guardada en el navegador.`
        : `Prioridad oficial de ${r.code} actualizada a "${newPriority}".`,
    );
  } catch {
     // Si falla el guardado, mostramos el error dentro del modal
    errEl.textContent = "No se pudo guardar el cambio en el almacenamiento local del navegador.";
  }
});

// Comprobante imprimible PDF tamaño carta
// Abre una ventana nueva con el comprobante de la incidencia y lanza la impresión
$("#btn-print-receipt")?.addEventListener("click", () => {
  if (!activeDetailReport) return;
  const r = activeDetailReport;
  const lastObs = r.history?.[r.history.length - 1];
  const win = window.open("", "_blank", "width=820,height=900");
  if (!win) {
    showToast("Habilita las ventanas emergentes para imprimir el comprobante.");
    return;
  }
 // Escribimos el documento completo: estilos, tabla de datos y cuadros de firma/sello
  win.document.write(`
    <!doctype html>
    <html lang="es">
    <head>
      <meta charset="utf-8" />
      <title>Comprobante ${esc(r.code)} · Reportes UES</title>
      <style>
        body { font-family: Arial, sans-serif; color: #111; margin: 36px; line-height: 1.45; }
        header { border-bottom: 2px solid #a60000; padding-bottom: 12px; margin-bottom: 20px; }
        h1 { font-size: 18px; margin: 0 0 4px; }
        p.sub { margin: 0; font-size: 12px; color: #444; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 13px; }
        th, td { border: 1px solid #bbb; padding: 9px 12px; text-align: left; vertical-align: top; }
        th { width: 32%; background: #f5f5f5; }
        .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; margin-top: 56px; }
        .sig-box { border-top: 1px solid #333; padding-top: 8px; text-align: center; font-size: 12px; min-height: 70px; }
        .seal-box { border: 1px dashed #777; height: 90px; display: flex; align-items: center; justify-content: center; color: #666; font-size: 11px; margin-top: 18px; }
        @media print { body { margin: 18mm; } }
      </style>
    </head>
    <body>
      <header>
        <h1>UNIVERSIDAD DE EL SALVADOR · FACULTAD MULTIDISCIPLINARIA ORIENTAL</h1>
        <p class="sub">Comprobante Institucional de Incidencia de Infraestructura (RF-20)</p>
      </header>
      <table>
        <tr><th>Código único de seguimiento</th><td><strong>${esc(r.code)}</strong></td></tr>
        <tr><th>Fecha y hora de registro</th><td>${esc(formatDate(r.created))}</td></tr>
        <tr><th>Área solicitante</th><td>${esc(r.requestingArea || r.reporterLink || "Comunidad universitaria")}</td></tr>
        <tr><th>Categoría de daño</th><td>${esc(r.category)}</td></tr>
        <tr><th>Ubicación física</th><td>${esc(locationName(r.location))}${r.reference ? ` · ${esc(r.reference)}` : ""}</td></tr>
        <tr><th>Estado actual</th><td>${esc(r.state)}</td></tr>
        <tr><th>Prioridad técnica oficial</th><td>${esc(r.officialPriority || "Sin asignar")}</td></tr>
        <tr><th>Descripción del daño</th><td>${esc(r.description)}</td></tr>
        <tr><th>Última observación técnica</th><td>${lastObs ? `${esc(lastObs.note)} (${esc(formatDate(lastObs.date))})` : "Sin observaciones"}</td></tr>
      </table>
      <div class="signatures">
        <div class="sig-box">
          Firma y nombre · Unidad de Mantenimiento / Desarrollo Físico
          <div class="seal-box">Sello de la unidad operativa</div>
        </div>
        <div class="sig-box">
          Firma y nombre · Jefatura / Unidad solicitante (Recibido)
          <div class="seal-box">Sello de recepción</div>
        </div>
      </div>
      <script>window.onload = () => window.print();<\/script>
    </body>
    </html>
  `);
  win.document.close();// Indica que terminamos de escribir para que el navegador cargue el contenido
});
// Al salir de la página liberamos las URLs temporales de las fotos
window.addEventListener("pagehide", releaseDetailPhotos);

// Inicialización
// Se ejecuta al cargar la página: llena los filtros, prepara la base local,
// carga las incidencias y dibuja las tablas.
async function init() {
  populateCatalogFilters();
  try {
    await seed();// Carga datos de ejemplo si la base está vacía
    allReports = await getReports();
    renderTables();
  } catch {
    // Si algo falla con la base local, avisamos en pantalla
    $("#orders-count").textContent = "Error al cargar los datos locales.";
    showToast("No se pudo acceder a la base de datos local del navegador.");
  }
}

init();