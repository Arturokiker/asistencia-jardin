// Punto de entrada principal: coordinación de vistas, contadores, eventos y arranque
import {
  state,
  Storage,
  setRefreshHandler,
  getCurrentMeetingId,
  getCurrentMeetingType,
  updateHistoryDropdown,
  updateCloudBanner,
  initFirestoreRealtime,
  listenCurrentMeeting,
  showToast
} from "./state.js?v=20261209a";

import {
  bindGlobalDragListeners,
  renderHall,
  renderUnseatedTray,
  toggleUnseatedTrayExpand,
  startPlacementMode,
  cancelPlacementMode,
  toggleQuickMoveMode,
  jumpHallSection,
  modifyZoneSeats,
  swapRearZones,
  addChairToRow,
  removeChairFromRow,
  modifySeatsAllRows,
  addChairToAllRows,
  addHallRow,
  removeHallRow,
  toggleDisableChair,
  disableCurrentSeatFromModal,
  adjustHallZoom,
  fitHallToScreen,
  renderSeatList,
  seatSinglePerson,
  seatWholeFamilyDirectional,
  vacateCurrentSeat,
  autoSeatNextAvailable
} from "./hall.js?v=20261209a";

import {
  markPresentUnseated,
  markFamilyPresent,
  unseatPerson,
  quickAddZoomPerson,
  togglePalmasPerson,
  openPalmasModal,
  setPalmasFilterStatus,
  setPalmasFilterGroup,
  setPalmasSortBy,
  savePalmasMeta,
  clearPalmasSession,
  renderPalmasPeopleList,
  toggleFamilyGroupView,
  toggleQuickVisitorBar,
  addQuickVisitor,
  filterDirectory,
  clearDirectorySearch,
  setFilterGroup,
  setStatusFilter,
  setDirSortField,
  toggleDirSortDir,
  renderDirectory,
  renderZoom,
  openQuickZoomModal,
  renderQuickZoomList
} from "./directory.js?v=20261209a";

import {
  renderDynamicGroupControls,
  openManageGroupsModal,
  addServiceGroup,
  openManageHogaresModal,
  renderManageHogaresList,
  addHogar,
  quickCreateHogarFromMemberForm,
  populateHogarDropdown,
  onFormRoleChange,
  editMemberModal,
  saveMemberForm,
  deleteMemberDirect,
  deleteMemberFromForm,
  toggleRestructureMode,
  quickChangeGroup,
  setDBSort,
  setDBSortFromSelect,
  toggleDBSortDir,
  renderDBTable
} from "./members-db.js?v=20261209a";

import {
  openReportModal,
  setReportTab,
  copyReportText,
  downloadCSV,
  downloadSessionJSON,
  copySessionJSON
} from "./reports.js?v=20261209a";

function updateMobileMetaSummary() {
  const btn = document.getElementById("mobile-meta-summary");
  const d = document.getElementById("meeting-date-input")?.value || "";
  const t = getCurrentMeetingType();
  if (!btn) return;
  const shortT = t.includes("Fin") ? "Fin sem" : "Entre sem";
  const shortD = d ? d.slice(5) : "";
  btn.innerText = `📅 ${shortD} • ${shortT} ▾`;
}

function updateCounters() {
  let extraLapMain = 0;
  let extraLapSec = 0;
  let extraLapTasks = 0;

  // Contar bebés/niños en brazos NO registrados en el directorio (los registrados ya cuentan por su propia location)
  state.members.forEach(a => {
    if (a.location && a.location !== "zoom" && Array.isArray(a.lapChildren)) {
      const unregistered = a.lapChildren.filter(c => !c.memberId && c.isCountable !== false).length;
      if (a.location === "main") extraLapMain += unregistered;
      else if (a.location === "sec") extraLapSec += unregistered;
      else extraLapTasks += unregistered;
    }
  });

  const main = state.members.filter(a => a.location === "main").length + extraLapMain;
  const sec = state.members.filter(a => a.location === "sec").length + extraLapSec;
  const tasks = state.members.filter(a => a.location === "booth" || a.location === "usher" || a.location === "mic").length + extraLapTasks;
  const zoom = state.members.filter(a => a.location === "zoom").length;
  const palmas = state.members.filter(a => a.inPalmas).length;
  const presential = main + sec + tasks;
  // Gran Total ÚNICOS para Sucursal (sin doble conteo + bebés en brazos no registrados)
  const grand = state.members.filter(a => !!a.location || !!a.inPalmas).length + extraLapMain + extraLapSec + extraLapTasks;

  document.getElementById("stat-main").innerText = main;
  document.getElementById("stat-sec").innerText = sec;
  document.getElementById("stat-tasks").innerText = tasks;
  document.getElementById("stat-presential").innerText = presential;
  document.getElementById("stat-zoom").innerText = zoom;
  const palmasEl = document.getElementById("stat-palmas");
  if (palmasEl) palmasEl.innerText = palmas;
  document.getElementById("stat-grand").innerText = grand;

  document.getElementById("cnt-sec-hall").innerText = sec;
  document.getElementById("cnt-zoom-devices").innerText = state.zoomConnections.length;
  document.getElementById("cnt-zoom-people").innerText = zoom;

  const badgeZoom = document.getElementById("badge-zoom-tab");
  if (badgeZoom) {
    if (zoom > 0) {
      badgeZoom.innerText = zoom;
      badgeZoom.classList.remove("hidden");
    } else {
      badgeZoom.classList.add("hidden");
    }
  }

  document.getElementById("foot-total-members").innerText = state.members.length;
  document.getElementById("foot-total-placed").innerText = grand;
  document.getElementById("st-cnt-all").innerText = state.members.length;
  document.getElementById("st-cnt-pen").innerText = state.members.filter(a => !a.location && !a.inPalmas).length;
  document.getElementById("st-cnt-pla").innerText = grand;
}

function refreshUI(saveSession = true) {
  renderDynamicGroupControls();
  renderHall();
  renderUnseatedTray();
  renderDirectory();
  renderZoom();
  renderDBTable();
  updateCounters();
  updateMobileMetaSummary();
  if (saveSession) Storage.saveMeetingSession();
}

setRefreshHandler(refreshUI);

function switchView(mode) {
  document.getElementById("view-salon-mode").style.display = mode === "salon" ? "grid" : "none";
  document.getElementById("view-db-mode").style.display = mode === "db" ? "block" : "none";
  if (mode === "db") renderDBTable();
}

function switchMobileView(view) {
  document.querySelectorAll(".mobile-nav button").forEach(b => b.classList.remove("active"));
  document.getElementById(`mob-nav-${view}`)?.classList.add("active");
  if (view === "db") {
    switchView("db");
    return;
  }
  switchView("salon");
  document.getElementById("panel-directory-col").style.display = view === "list" ? "flex" : "none";
  document.getElementById("panel-hall-col").style.display = view === "hall" ? "flex" : "none";
  document.getElementById("panel-zoom-col").style.display = view === "zoom" ? "flex" : "none";
}

function toggleDesignMode() {
  state.isDesignModeActive = !state.isDesignModeActive;
  document.body.classList.toggle("design-mode-active", state.isDesignModeActive);
  const btnPc = document.getElementById("btn-toggle-design-pc");
  const btnMob = document.getElementById("btn-toggle-design-mob");
  const stColor = state.isDesignModeActive ? "#d97706" : "rgba(217, 119, 6, 0.25)";
  const txtColor = state.isDesignModeActive ? "#ffffff" : "#fcd34d";
  if (btnPc) { btnPc.style.backgroundColor = stColor; btnPc.style.color = txtColor; }
  if (btnMob) { btnMob.style.backgroundColor = stColor; btnMob.style.color = txtColor; }
  if (state.isDesignModeActive) cancelPlacementMode();
  renderHall();
  showToast(state.isDesignModeActive ? "Modo Editor ACTIVO: usa +/- en filas o islas" : "Modo Editor desactivado");
}

function startNewMeetingSession() {
  const d = document.getElementById("meeting-date-input").value;
  if (!confirm(`¿Iniciar NUEVA reunión para la fecha ${d}?\n\nSe limpiarán las sillas, Zoom y Palmas de Vino para empezar la sesión de esta fecha. Las reuniones anteriores permanecen en el Historial.`)) return;
  state.members.forEach(a => { a.location = null; a.seatId = null; a.zoomConnId = null; a.inPalmas = false; a.lapChildren = []; a.lapOf = null; });
  state.zoomConnections = [];
  state.palmasSession.notas = "";
  refreshUI();
  showToast("Nueva reunión iniciada.");
}

function onMeetingDateOrTypeChanged() {
  const meetingId = getCurrentMeetingId();
  Storage.loadMeetingSession(meetingId);
  refreshUI(false);
  listenCurrentMeeting();
  showToast(`Reunión activa: ${meetingId}`);
}

function loadSelectedPastMeeting(selectedMeetingId) {
  if (!selectedMeetingId) return;
  const parts = selectedMeetingId.split("_");
  const datePart = parts[0];
  document.getElementById("meeting-date-input").value = datePart;
  getCurrentMeetingType();
  Storage.loadMeetingSession(selectedMeetingId);
  refreshUI(false);
  listenCurrentMeeting();
  showToast(`Cargada reunión archivada: ${selectedMeetingId}`);
}

function bindKeyboardShortcuts() {
  const input = document.getElementById("modal-seat-search");
  if (!input) return;
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (state.highlightedCandidateId) {
        seatSinglePerson(state.highlightedCandidateId, true);
      }
    }
  });
}

// Exponer funciones globales usadas en atributos HTML
Object.assign(window, {
  testCloudConnection: (userInvoked) => {
    updateCloudBanner("loading", "Probando conexión con Firebase Firestore...");
    initFirestoreRealtime().then(() => {
      if (userInvoked && state.isCloudOnline) showToast("¡Conexión a Firebase verificada y activa!");
    });
  },
  toggleMobileMeta: () => document.getElementById("meeting-meta-controls")?.classList.toggle("open"),
  onMeetingDateOrTypeChanged,
  loadSelectedPastMeeting,
  switchView,
  switchMobileView,
  toggleDesignMode,
  toggleQuickMoveMode,
  jumpHallSection,
  modifyZoneSeats,
  swapRearZones,
  startNewMeetingSession,
  openBackupModal: () => document.getElementById("modal-backup")?.classList.remove("hidden"),
  closeModal: (id) => document.getElementById(id)?.classList.add("hidden"),
  // Salón
  startPlacementMode,
  cancelPlacementMode,
  toggleUnseatedTrayExpand,
  addChairToRow,
  removeChairFromRow,
  modifySeatsAllRows,
  addChairToAllRows,
  addHallRow,
  removeHallRow,
  toggleDisableChair,
  disableCurrentSeatFromModal,
  adjustHallZoom,
  fitHallToScreen,
  renderSeatList,
  seatSinglePerson,
  seatWholeFamilyDirectional,
  vacateCurrentSeat,
  autoSeatNextAvailable,
  // Directorio, Zoom & Palmas de Vino
  markPresentUnseated,
  markFamilyPresent,
  unseatPerson,
  quickAddZoomPerson,
  togglePalmasPerson,
  openPalmasModal,
  setPalmasFilterStatus,
  setPalmasFilterGroup,
  setPalmasSortBy,
  savePalmasMeta,
  clearPalmasSession,
  renderPalmasPeopleList,
  toggleFamilyGroupView,
  toggleQuickVisitorBar,
  addQuickVisitor,
  filterDirectory,
  clearDirectorySearch,
  setFilterGroup,
  setStatusFilter,
  setDirSortField,
  toggleDirSortDir,
  openQuickZoomModal,
  renderQuickZoomList,
  // DB & Miembros & Grupos & Familias
  openManageGroupsModal,
  addServiceGroup,
  openManageHogaresModal,
  renderManageHogaresList,
  addHogar,
  quickCreateHogarFromMemberForm,
  onFormRoleChange,
  editMemberModal,
  openEditMemberModal: editMemberModal,
  saveMemberForm,
  deleteMemberDirect,
  deleteMemberFromForm,
  toggleRestructureMode,
  quickChangeGroup,
  setDBSort,
  setDBSortFromSelect,
  toggleDBSortDir,
  renderDBTable,
  // Reportes
  openReportModal,
  setReportTab,
  copyReportText,
  downloadCSV,
  downloadSessionJSON,
  copySessionJSON
});

function boot() {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  const dd = String(today.getDate()).padStart(2, "0");
  document.getElementById("meeting-date-input").value = `${yyyy}-${mm}-${dd}`;
  getCurrentMeetingType();

  Storage.initDirectory();
  updateHistoryDropdown();

  const initialMeetingId = getCurrentMeetingId();
  Storage.loadMeetingSession(initialMeetingId);

  populateHogarDropdown();
  updateMobileMetaSummary();
  bindGlobalDragListeners();
  bindKeyboardShortcuts();
  refreshUI(false);
  initFirestoreRealtime();

  if (window.innerWidth < 900) {
    switchMobileView("hall");
  }
}

boot();
