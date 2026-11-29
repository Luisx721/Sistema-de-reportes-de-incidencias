// IMPORTACIONES
// Traemos desde data.js los datos y funciones que usa este archivo:
// listas (categorías, ubicaciones, estados), acceso a la base local
// (IndexedDB), manejo de sesión y utilidades para mostrar datos.
import {
  categories,
  locations,
  states,
  seed,
  getReports,
  saveReport,
  locationName,
  getSession,
  endSession,
  formatDate,
  escapeHTML as esc,// esc() evita que texto del usuario se interprete como HTML
  badge,
} from "./data.js";
// Atajo para no escribir document.querySelector cada vez
const $ = (selector) => document.querySelector(selector);
// CONSTANTES DE REGLAS DE NEGOCIO
// Transiciones válidas: para cada estado, a cuáles se puede pasar.
// Los estados finales no tienen salida (lista vacía).
const VALID_TRANSITIONS = {
  "Recibido": ["En proceso", "Rechazado/Cerrado"],
  "En proceso": ["En espera de materiales/autorización", "Resuelto"],
  "En espera de materiales/autorización": ["En proceso"],
  "Resuelto": [],
  "Rechazado/Cerrado": [],
};
// Estados que cierran una incidencia (ya no se pueden editar)
const FINAL_STATES = ["Resuelto", "Rechazado/Cerrado"];
// Orden de prioridad: número menor = más importante (se usa al ordenar la tabla)
const PRIORITY_RANK = {
  "Alta": 1,
  "Media": 2,
  "Baja": 3,
  "Sin asignar": 4,
};

let allReports = []; // Todas las incidencias cargadas desde la base local
let activeDetailReport = null;// Incidencia abierta en el modal de expediente
let photoURLs = []; // URLs temporales de fotos (hay que liberarlas)
let toastTimer; // Temporizador para ocultar el aviso emergente

// SESIÓN ACTIVA
// Si hay un usuario logueado usamos su nombre como autor de los cambios;
// si no, usamos un nombre genérico de la unidad.
const sessionUser = getSession();
const CURRENT_USER = sessionUser?.name
  ? `${sessionUser.name} (Desarrollo Físico)`
  : "Arq. / Ing. Unidad de Desarrollo Físico";
// Mostramos el nombre del usuario en el enlace de la cuenta
if ($("#account-link") && sessionUser?.name) {
  $("#account-link").textContent = sessionUser.name;
}
// Botón de cerrar sesión: borra la sesión y regresa al inicio
$("#logout")?.addEventListener("click", () => {
  endSession();
  location.assign("index.html");
});

// Menú móvil
// Abre/cierra el menú y actualiza los atributos de accesibilidad
$(".menu-toggle")?.addEventListener("click", () => {
  const open = $("#main-nav").classList.toggle("open");
  $(".menu-toggle").setAttribute("aria-expanded", String(open));
  $(".menu-toggle").setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
});
// Con la tecla Escape se cierra el menú si está abierto
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("#main-nav")?.classList.contains("open")) {
    $(".menu-toggle").click();
    $(".menu-toggle").focus();
  }
});
// UTILIDADES DE INTERFAZ
// Muestra un mensaje emergente (toast) que desaparece a los 4 segundos
function showToast(msg) {
  const box = $("#toast");
  if (!box) return;
  box.textContent = msg;
  box.hidden = false;
  clearTimeout(toastTimer);// Si había uno activo, reiniciamos el tiempo
  toastTimer = setTimeout(() => {
    box.hidden = true;
  }, 4000);
}

// Opciones de los selectores
// Acepta textos simples o, si no, objetos con {id, name}.
function populateOptions(select, items) {
  if (!select) return;
  for (const item of items) {
    const option = document.createElement("option");
    option.value = typeof item === "string" ? item : item.id;
    option.textContent = typeof item === "string" ? item : item.name;
    select.append(option);
  }
}
// Devuelve la prioridad como etiqueta HTML con su clase de color.
// Si no tiene prioridad se muestra como "Sin asignar".
function priorityLabel(prio) {
  const value = prio || "Sin asignar";
  if (value === "Alta") return '<span class="prio-alta">Alta</span>';
  if (value === "Media") return '<span class="prio-media">Media</span>';
  if (value === "Baja") return '<span class="prio-baja">Baja</span>';
  return '<span class="prio-baja">Sin asignar</span>';
}
// Libera de memoria las URLs temporales de las fotos del expediente
function releaseDetailPhotos() {
  photoURLs.forEach(URL.revokeObjectURL);
  photoURLs = [];
}
// INDICADORES (KPIs)
// Cuenta cuántas incidencias hay en cada estado y lo muestra en las tarjetas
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
// TABLAS: INCIDENCIAS ABIERTAS E HISTORIAL
function renderTables() {
  updateKPIs();
// Leemos los valores actuales de la búsqueda y los filtros
  const q = $("#order-search").value.trim().toLowerCase();
  const cat = $("#order-filter-category").value;
  const loc = $("#order-filter-location").value;
  const st = $("#order-filter-status").value;
  const urg = $("#order-filter-urgency").value;
 // Incidencias abiertas: filtramos y luego ordenamos
  const openReports = allReports
    .filter((r) => {
       // Las finalizadas no van en esta tabla
      if (FINAL_STATES.includes(r.state)) return false;
     // Cada filtro descarta lo que no coincida (si el filtro está vacío, no aplica)
      if (cat && r.category !== cat) return false;
      if (loc && r.location !== loc) return false;
      if (st && r.state !== st) return false;
      const perceived = r.urgency || r.perceivedUrgency || "Media";
      if (urg && perceived !== urg) return false;
     // Búsqueda de texto en código, descripción, referencia y ubicación
      if (q) {
        const haystack = `${r.code} ${r.description} ${r.reference || ""} ${locationName(r.location)}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
     // Orden: primero por prioridad oficial; si empatan, la más reciente arriba
    .sort((a, b) => {
      const rankA = PRIORITY_RANK[a.officialPriority || "Sin asignar"] || 9;
      const rankB = PRIORITY_RANK[b.officialPriority || "Sin asignar"] || 9;
      if (rankA !== rankB) return rankA - rankB;
      return (b.created || "").localeCompare(a.created || "");
    });
// Contador y mensaje de "vacío" (se muestra la tabla o el aviso, no ambos)
  $("#orders-count").textContent = `${openReports.length} incidencia(s) abierta(s)`;
  $("#orders-table-container").hidden = openReports.length === 0;
  $("#orders-empty-state").hidden = openReports.length > 0;
  // Armamos una fila HTML por cada incidencia abierta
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
 // Historial: solo las incidencias en estado final, más recientes primero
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

//Reportes estadisticos

// Devuelve las incidencias dentro del rango de fechas elegido.
// Si no hay fechas, devuelve todas.
function getReportsInDateRange() {
  const fromVal = $("#stats-date-from").value;
  const toVal = $("#stats-date-to").value;

  return allReports.filter((r) => {
    const dayStr = (r.created || "").slice(0, 10);
    if (!dayStr) return true; // Sin fecha: no la descartamos
    if (fromVal && dayStr < fromVal) return false;
    if (toVal && dayStr > toVal) return false;
    return true;
  });
}
// Calcula y dibuja las estadísticas: totales por estado, categoría y ubicación
function renderStatistics() {
  const fromVal = $("#stats-date-from").value;
  const toVal = $("#stats-date-to").value;
 // Validación: la fecha inicial no puede ser mayor que la final
  if (fromVal && toVal && fromVal > toVal) {
    showToast("La fecha inicial no puede ser posterior a la fecha final.");
    return;
  }
 // Total de registros del periodo y texto que explica qué se está viendo
  const subset = getReportsInDateRange();
  const total = subset.length;

  $("#stats-total-count").textContent = total;
  $("#stats-range-summary").textContent =
    fromVal || toVal
      ? `Periodo filtrado: ${fromVal || "Inicio"} al ${toVal || "Hoy"} (${total} registro(s))`
      : `Mostrando estadísticas del historial completo (${total} registro(s))`;
  // Convierte una cantidad en porcentaje del total (evita dividir entre cero)
  const pct = (count) => (total ? `${((count / total) * 100).toFixed(1)}%` : "0.0%");
   // Por estado
  // Usamos la lista de estados de data.js; si no existe, una lista por defecto
  const officialStates = states?.length
    ? states
    : [
        "Recibido",
        "En proceso",
        "En espera de materiales/autorización",
        "Resuelto",
        "Rechazado/Cerrado",
      ];

  $("#stats-by-status").innerHTML = officialStates
    .map((st) => {
      const count = subset.filter((r) => r.state === st).length;
      return `
        <tr>
          <td>${badge(st)}</td>
          <td><strong>${count}</strong></td>
          <td>${pct(count)}</td>
        </tr>
      `;
    })
    .join("");
      // Por categoría
 // Contamos por categoría y ordenamos de mayor a menor
  const catRows = categories
    .map((c) => {
      const name = typeof c === "string" ? c : c.name;
      const id = typeof c === "string" ? c : c.id;
      const count = subset.filter((r) => r.category === id || r.category === name).length;
      return { name, count };
    })
    .sort((a, b) => b.count - a.count);
 // La categoría con más incidencias (la primera con datos)
  const topCat = catRows.find((c) => c.count > 0);
  $("#stats-top-category").textContent = topCat
    ? `${topCat.name} (${topCat.count})`
    : "Sin datos";

  $("#stats-by-category").innerHTML = catRows
    .map(
      (row) => `
      <tr>
        <td>${esc(row.name)}</td>
        <td><strong>${row.count}</strong></td>
        <td>${pct(row.count)}</td>
      </tr>
    `,
    )
    .join("");
// Por ubicación
  // Misma lógica que categorías, pero agrupando por lugar
  const locRows = locations
    .map((l) => {
      const id = typeof l === "string" ? l : l.id;
      const name = typeof l === "string" ? l : l.name;
      const count = subset.filter((r) => r.location === id).length;
      return { name, count };
    })
    .sort((a, b) => b.count - a.count);
 // La ubicación con más incidencias
  const topLoc = locRows.find((l) => l.count > 0);
  $("#stats-top-location").textContent = topLoc
    ? `${topLoc.name} (${topLoc.count})`
    : "Sin datos";

  $("#stats-by-location").innerHTML = locRows
    .map(
      (row) => `
      <tr>
        <td>${esc(row.name)}</td>
        <td><strong>${row.count}</strong></td>
        <td>${pct(row.count)}</td>
      </tr>
    `,
    )
    .join("");
}
// EXPORTAR A CSV
// Genera y descarga un archivo con las incidencias del rango elegido
function exportConsolidatedCSV() {
  const subset = getReportsInDateRange();
   // Si no hay nada que exportar, avisamos y salimos
  if (!subset.length) {
    showToast("No hay incidencias en el rango seleccionado para exportar.");
    return;
  }
 // Encabezados de las columnas del archivo
  const headers = [
    "Codigo",
    "Fecha de registro",
    "Categoria",
    "Ubicacion",
    "Area solicitante",
    "Prioridad oficial",
    "Estado vigente",
    "Fecha de cierre",
    "Ultima observacion tecnica",
  ];
// Envuelve cada valor en comillas y duplica las comillas internas (formato CSV correcto)
  const csvCell = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
// Una fila por incidencia
  const rows = subset.map((r) => {
    const history = r.history || [];
    const lastEntry = history[history.length - 1];// Última observación registrada
     // Buscamos, de atrás hacia adelante, la entrada que cerró la incidencia
    const closedEntry = [...history]
      .reverse()
      .find((h) => FINAL_STATES.includes(h.state));

    return [
      r.code,
      formatDate(r.created),
      r.category,
      `${locationName(r.location)}${r.reference ? ` (${r.reference})` : ""}`,
      r.requestingArea || r.reporterLink || "Comunidad universitaria",
      r.officialPriority || "Sin asignar",
      r.state,
      closedEntry ? formatDate(closedEntry.date) : "En curso",
      lastEntry ? lastEntry.note : "Sin observaciones",
    ]
      .map(csvCell)
      .join(",");
  });
// Unimos encabezados y filas. El "\uFEFF" al inicio hace que Excel lea bien las tildes
  const csvContent = "\uFEFF" + [headers.map(csvCell).join(","), ...rows].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
 // Truco para descargar: creamos un enlace invisible, lo "clickeamos" y lo quitamos
  const a = document.createElement("a");
  const today = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `historial_incidencias_UES_${today}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);// Liberamos la URL temporal

  showToast(`Archivo consolidado exportado (${subset.length} registro(s)).`);
}
// Botones de la sección de estadísticas: aplicar rango, limpiar rango y exportar
$("#btn-apply-stats-range")?.addEventListener("click", renderStatistics);
$("#btn-reset-stats-range")?.addEventListener("click", () => {
  $("#stats-date-from").value = "";
  $("#stats-date-to").value = "";
  renderStatistics();
});
$("#btn-export-csv")?.addEventListener("click", exportConsolidatedCSV);
// NAVEGACIÓN POR PESTAÑAS, FILTROS Y MODALES
// Cambia de pestaña: muestra la sección elegida y oculta las demás
function switchTab(activeKey) {
  const tabs = {
    activas: { btn: $("#tab-activas-btn"), sec: $("#section-activas") },
    historial: { btn: $("#tab-historial-btn"), sec: $("#section-historial") },
    reportes: { btn: $("#tab-reportes-btn"), sec: $("#section-reportes") },
  };

  Object.entries(tabs).forEach(([key, pair]) => {
    const isSelected = key === activeKey;
    pair.btn?.setAttribute("aria-selected", String(isSelected));
    if (pair.sec) pair.sec.hidden = !isSelected;
  });
 // Al entrar a "reportes" recalculamos las estadísticas
  if (activeKey === "reportes") {
    renderStatistics();
  }
}
// Cada botón de pestaña llama a switchTab con su clave
$("#tab-activas-btn")?.addEventListener("click", () => switchTab("activas"));
$("#tab-historial-btn")?.addEventListener("click", () => switchTab("historial"));
$("#tab-reportes-btn")?.addEventListener("click", () => switchTab("reportes"));
 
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
// Contador en vivo de caracteres de la observación técnica (mínimo 10)
$("#manage-order-observation")?.addEventListener("input", () => {
  const len = $("#manage-order-observation").value.trim().length;
  $("#observation-char-count").textContent = `${len} / 10 caracteres mínimos`;
});
// CLICS EN LA PÁGINA (delegación de eventos)
// Un solo listener para: cerrar modales y los botones "Gestionar" / "Expediente",
// aunque las filas se creen dinámicamente.
document.addEventListener("click", (e) => {
  // Si se hizo clic en un botón de cerrar modal, lo cerramos y terminamos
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

  if (actionBtn.dataset.action === "detail") {
    activeDetailReport = r;// La guardamos para poder imprimir el comprobante
    releaseDetailPhotos(); // Liberamos las fotos del expediente anterior
    // Mostramos la alerta solo si la incidencia ya está cerrada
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

// Guardar cambios en IndexedDB
// Se ejecuta al enviar el formulario del modal "Gestionar"
$("#form-manage-order")?.addEventListener("submit", async (e) => {
  e.preventDefault();
   // Buscamos la incidencia; si no existe o ya está cerrada, no hacemos nada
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
      // Validación 2: la transición debe estar permitida
    const allowed = VALID_TRANSITIONS[r.state] || [];
    if (!allowed.includes(nextStatus)) {
      errEl.textContent = "Transición de estado no permitida según la regla .";
      return;
    }
    // Validación 3: cambiar de estado exige una observación de mínimo 10 caracteres
    if (observation.length < 10) {
      errEl.textContent =
        "La observación técnica es obligatoria y debe tener al menos 10 caracteres .";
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
// Guardamos en la base local; si sale bien, cerramos el modal y refrescamos la pantalla
  try {
    await saveReport(r);
    $("#modal-manage-order").close();
    renderTables();
    renderStatistics();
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
   // Abrimos la ventana; si el navegador la bloquea, avisamos al usuario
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
          Firma y nombre · Unidad de Desarrollo Físico / Mantenimiento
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
// carga las incidencias y dibuja las tablas y estadísticas.
async function init() {
  populateOptions($("#order-filter-category"), categories);
  populateOptions($("#order-filter-location"), locations);
  try {
    await seed();// Carga datos de ejemplo si la base está vacía
    allReports = await getReports();
    renderTables();
    renderStatistics();
  } catch {
       // Si algo falla con la base local, avisamos en pantalla
    $("#orders-count").textContent = "Error al cargar los datos locales.";
    showToast("No se pudo acceder a la base de datos local del navegador.");
  }
}

init();