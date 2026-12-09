// Estado centralizado, utilidades, persistencia local y sincronización Firestore en tiempo real
import { CONGREGATION_ID, getOrInitDb, doc, setDoc, getDoc, onSnapshot } from "./firebase-config.js?v=20261209a";
import { defaultSeedHogares, defaultSeedMembers } from "./seed-data.js?v=20261209a";

export const myClientId = "client_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7);

export const DEFAULT_SERVICE_GROUPS = ["Grupo 1", "Grupo 2", "Grupo 3", "Grupo 4", "Grupo 5"];

const GROUP_PALETTE = [
  { bg: "#0284c7", border: "#38bdf8", text: "#38bdf8", color: "#ffffff" },
  { bg: "#059669", border: "#34d399", text: "#34d399", color: "#ffffff" },
  { bg: "#d97706", border: "#fde68a", text: "#fbbf24", color: "#ffffff" },
  { bg: "#9333ea", border: "#c084fc", text: "#c084fc", color: "#ffffff" },
  { bg: "#db2777", border: "#f472b6", text: "#f472b6", color: "#ffffff" },
  { bg: "#0891b2", border: "#22d3ee", text: "#22d3ee", color: "#ffffff" },
  { bg: "#65a30d", border: "#a3e635", text: "#a3e635", color: "#ffffff" },
  { bg: "#ea580c", border: "#fb923c", text: "#fb923c", color: "#ffffff" }
];

export const GROUP_COLOR_MAP = {
  "Grupo 1": GROUP_PALETTE[0],
  "Grupo 2": GROUP_PALETTE[1],
  "Grupo 3": GROUP_PALETTE[2],
  "Grupo 4": GROUP_PALETTE[3],
  "Grupo 5": GROUP_PALETTE[4],
  "Visitante": { bg: "#475569", border: "#94a3b8", text: "#cbd5e1", color: "#ffffff" },
  "Menor": { bg: "#0d9488", border: "#5eead4", text: "#2dd4bf", color: "#ffffff" }
};

export function getGroupColor(groupName) {
  if (groupName === "Visitante") return GROUP_COLOR_MAP.Visitante;
  if (groupName === "Menor") return GROUP_COLOR_MAP.Menor;
  const idx = state.serviceGroups.indexOf(groupName);
  if (idx >= 0) return GROUP_PALETTE[idx % GROUP_PALETTE.length];
  return GROUP_COLOR_MAP[groupName] || { bg: "#4f46e5", border: "#818cf8", text: "#a5b4fc", color: "#ffffff" };
}

export function getGroupShortLabel(groupName) {
  const m = /^Grupo\s+(\d+)$/i.exec((groupName || "").trim());
  if (m) return `G${m[1]}`;
  return (groupName || "").length > 9 ? groupName.slice(0, 8) + "…" : groupName;
}

export const state = {
  db: null,
  isCloudOnline: false,
  unsubscribeMeetingListener: null,
  members: [],
  hogares: [],
  serviceGroups: [...DEFAULT_SERVICE_GROUPS],
  zoomConnections: [],
  deletedMemberIds: [],
  savedSessionsIndex: [],
  currentFilterGroup: "TODOS",
  currentFilterStatus: "ALL",
  currentSearchTerm: "",
  dirSortField: "family",
  dirSortDir: "asc",
  selectedSeatId: null,
  selectedSeatType: "main",
  highlightedCandidateId: null,
  generatedReports: { r_all: "", r_zoom: "", r_salon: "", r_palmas: "", r1: "", r3: "" },
  palmasSession: {
    lugar: "Casa Comunal - Corregimiento Palmas de Vino",
    horario: "Domingos 8:30 am",
    notas: ""
  },
  palmasFilterStatus: "UNMARKED",
  palmasFilterGroup: "TODOS",
  palmasSortBy: "unmarked",
  dbSortField: "name",
  dbSortDir: "asc",
  isUnseatedTrayExpanded: false,
  hallLayout: {
    rows: [
      { left: 5, right: 5, disabled: [] },
      { left: 5, right: 5, disabled: [] },
      { left: 5, right: 5, disabled: [] },
      { left: 5, right: 5, disabled: [] },
      { left: 5, right: 5, disabled: [] },
      { left: 5, right: 5, disabled: [] },
      { left: 5, right: 5, disabled: [] }
    ],
    micSeats: 2,
    usherSeats: 2,
    boothSeats: 2,
    secondHallSeats: 14,
    disabledSecSeats: [],
    rearSwapped: false
  },
  hallZoomScale: 1.0,
  isDesignModeActive: false,
  isQuickMoveMode: false,
  isFamilyGroupView: true,
  isRestructureMode: false,
  placementMemberId: null
};

let onRefreshCallback = () => {};
export function setRefreshHandler(fn) {
  onRefreshCallback = fn;
}
export function triggerRefreshUI(saveSession = true) {
  onRefreshCallback(saveSession);
}

export function cleanStr(str) {
  if (!str) return "";
  return str.toString().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

export function isTouchDevice() {
  return ("ontouchstart" in window) || (navigator.maxTouchPoints > 0) || (window.innerWidth < 900);
}

export function isVisitor(member) {
  return member?.role === "Visitante" || member?.group === "Visitante";
}

export function formatSeatShort(seatId) {
  if (!seatId) return "";
  if (seatId.startsWith("MAIN-")) {
    const p = seatId.split("-");
    return `F${p[2].replace("R", "")}-${p[1] === "L" ? "I" : "D"}${p[3].replace("S", "")}`;
  }
  if (seatId.startsWith("SEC-")) return `S2-${seatId.replace("SEC-S", "")}`;
  if (seatId.startsWith("MIC-")) return seatId;
  if (seatId.startsWith("USHER-")) return `Acom${seatId.split("-")[1]}`;
  if (seatId.startsWith("BOOTH-")) return `Son${seatId.split("-")[1]}`;
  return seatId;
}

export function getMeetingTypeFromDate(dateStr) {
  if (!dateStr) return "Entre semana";
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return "Entre semana";
  const day = new Date(parts[0], parts[1] - 1, parts[2]).getDay();
  return (day === 0 || day === 6) ? "Fin de semana" : "Entre semana";
}

export function getCurrentMeetingType() {
  const d = document.getElementById("meeting-date-input")?.value || "";
  const type = getMeetingTypeFromDate(d);
  const badge = document.getElementById("meeting-type-badge");
  if (badge) badge.innerText = type;
  return type;
}

export function getCurrentMeetingId() {
  const d = document.getElementById("meeting-date-input")?.value || "2026-09-16";
  const t = getCurrentMeetingType();
  return `${d}_${t.replace(/\s+/g, "_")}`;
}

export function normalizeHallLayout(layout) {
  if (!layout || !Array.isArray(layout.rows)) return state.hallLayout;
  return {
    rows: layout.rows,
    micSeats: layout.micSeats || 2,
    usherSeats: layout.usherSeats || 2,
    boothSeats: layout.boothSeats || 2,
    secondHallSeats: layout.secondHallSeats || 14,
    disabledSecSeats: Array.isArray(layout.disabledSecSeats) ? layout.disabledSecSeats : [],
    rearSwapped: !!layout.rearSwapped
  };
}

export function showToast(txt) {
  const t = document.getElementById("toast");
  const txtEl = document.getElementById("toast-txt");
  if (!t || !txtEl) return;
  txtEl.innerText = txt;
  t.style.opacity = "1";
  t.style.transform = "translateY(0)";
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    t.style.opacity = "0";
    t.style.transform = "translateY(20px)";
  }, 2100);
}

export function updateSessionIndicator(txt) {
  const el = document.getElementById("session-sync-indicator");
  if (el) el.innerText = txt;
}

export function updateHistoryDropdown() {
  const sel = document.getElementById("history-sessions-select");
  if (!sel) return;
  sel.innerHTML = `<option value="">(Reuniones guardadas: ${state.savedSessionsIndex.length})</option>`;
  state.savedSessionsIndex.forEach(id => {
    const opt = document.createElement("option");
    opt.value = id;
    opt.innerText = id.replace("_", " • ");
    sel.appendChild(opt);
  });
}

export function updateCloudBanner(status, msg) {
  const banner = document.getElementById("cloud-diagnostic-banner");
  const icon = document.getElementById("cloud-status-icon");
  const txt = document.getElementById("cloud-status-msg");
  if (!banner || !icon || !txt) return;

  if (status === "ok") {
    banner.style.backgroundColor = "#064e3b";
    banner.style.borderBottomColor = "#047857";
    icon.innerText = "🟢";
    txt.style.color = "#a7f3d0";
    txt.innerText = msg || "NUBE ACTIVA: Sincronizado en tiempo real (PC, Tablet y Celular)";
  } else if (status === "error") {
    banner.style.backgroundColor = "#881337";
    banner.style.borderBottomColor = "#be123c";
    icon.innerText = "🔴";
    txt.style.color = "#fecdd3";
    txt.innerText = msg || "Error en Firebase: Permiso denegado en Reglas.";
  } else {
    banner.style.backgroundColor = "#0f172a";
    banner.style.borderBottomColor = "#1e293b";
    icon.innerText = "🔄";
    txt.style.color = "#94a3b8";
    txt.innerText = msg || "Conectando con Firebase...";
  }
}

export const Storage = {
  initDirectory() {
    const storedHogares = localStorage.getItem("asistencia_jardin_hogares_v18");
    if (storedHogares) {
      try { state.hogares = JSON.parse(storedHogares); } catch { state.hogares = JSON.parse(JSON.stringify(defaultSeedHogares)); }
    } else {
      state.hogares = JSON.parse(JSON.stringify(defaultSeedHogares));
      localStorage.setItem("asistencia_jardin_hogares_v18", JSON.stringify(state.hogares));
    }

    const storedDeleted = localStorage.getItem("asistencia_jardin_deleted_v18");
    if (storedDeleted) {
      try { state.deletedMemberIds = JSON.parse(storedDeleted); } catch { state.deletedMemberIds = []; }
    }

    const storedGroups = localStorage.getItem("asistencia_jardin_groups_v18");
    if (storedGroups) {
      try {
        const parsed = JSON.parse(storedGroups);
        if (Array.isArray(parsed) && parsed.length > 0) state.serviceGroups = parsed;
      } catch {}
    } else {
      state.serviceGroups = [...DEFAULT_SERVICE_GROUPS];
      localStorage.setItem("asistencia_jardin_groups_v18", JSON.stringify(state.serviceGroups));
    }

    const storedMembers = localStorage.getItem("asistencia_jardin_members_v18");
    if (storedMembers) {
      try { state.members = JSON.parse(storedMembers); } catch { state.members = JSON.parse(JSON.stringify(defaultSeedMembers)); }
    } else {
      state.members = JSON.parse(JSON.stringify(defaultSeedMembers)).filter(m => !state.deletedMemberIds.includes(m.id));
      localStorage.setItem("asistencia_jardin_members_v18", JSON.stringify(state.members));
    }

    // Normalizar visitantes existentes para que nunca queden con grupo de servicio
    state.members.forEach(m => {
      if (m.role === "Visitante") {
        m.group = "Visitante";
        m.familyRole = "Visitante";
      }
    });

    const storedSessionsIdx = localStorage.getItem("asistencia_jardin_sessions_index_v18");
    if (storedSessionsIdx) {
      try { state.savedSessionsIndex = JSON.parse(storedSessionsIdx); } catch { state.savedSessionsIndex = []; }
    }
  },

  loadMeetingSession(meetingId) {
    state.members.forEach(m => {
      m.location = null;
      m.seatId = null;
      m.zoomConnId = null;
      m.inPalmas = false;
      m.lapChildren = [];
      m.lapOf = null;
    });
    state.zoomConnections = [];
    state.palmasSession = {
      lugar: "Casa Comunal - Corregimiento Palmas de Vino",
      horario: "Domingos 8:30 am",
      notas: ""
    };

    const stored = localStorage.getItem(`asistencia_jardin_meeting_${meetingId}`);
    if (stored) {
      try {
        const data = JSON.parse(stored);
        if (data.layout && data.layout.rows) state.hallLayout = normalizeHallLayout(data.layout);
        if (data.zoomConnections) state.zoomConnections = data.zoomConnections;
        if (data.palmasSession) {
          state.palmasSession = {
            lugar: data.palmasSession.lugar ?? "Casa Comunal - Corregimiento Palmas de Vino",
            horario: data.palmasSession.horario ?? "Domingos 8:30 am",
            notas: data.palmasSession.notas ?? ""
          };
        }
        if (data.assignments) {
          state.members.forEach(m => {
            const a = data.assignments[m.id];
            if (a) {
              m.location = a.location || null;
              m.seatId = a.seatId || null;
              m.zoomConnId = a.zoomConnId || null;
              m.inPalmas = !!a.inPalmas;
              m.lapChildren = Array.isArray(a.lapChildren) ? a.lapChildren : [];
              m.lapOf = a.lapOf || null;
            }
          });
        }
        updateSessionIndicator(`Reunión archivada (${meetingId})`);
        return true;
      } catch {}
    }
    updateSessionIndicator(`Reunión sin registro (${meetingId})`);
    return false;
  },

  saveMeetingSession() {
    const meetingId = getCurrentMeetingId();
    const d = document.getElementById("meeting-date-input")?.value || "";
    const t = getCurrentMeetingType();

    if (!state.savedSessionsIndex.includes(meetingId)) {
      state.savedSessionsIndex.push(meetingId);
      state.savedSessionsIndex.sort().reverse();
      localStorage.setItem("asistencia_jardin_sessions_index_v18", JSON.stringify(state.savedSessionsIndex));
      updateHistoryDropdown();
    }

    const assignmentsMap = {};
    state.members.forEach(m => {
      if (m.location || m.inPalmas || (m.lapChildren && m.lapChildren.length > 0) || m.lapOf) {
        assignmentsMap[m.id] = {
          location: m.location || null,
          seatId: m.seatId || null,
          zoomConnId: m.zoomConnId || null,
          inPalmas: !!m.inPalmas,
          lapChildren: Array.isArray(m.lapChildren) ? m.lapChildren : [],
          lapOf: m.lapOf || null
        };
      }
    });

    const payload = {
      updatedAt: Date.now(),
      clientId: myClientId,
      meetingId,
      meetingDate: d,
      meetingType: t,
      assignments: assignmentsMap,
      palmasSession: state.palmasSession,
      zoomConnections: state.zoomConnections.map(c => ({
        id: c.id,
        label: c.label,
        family: c.family,
        memberIds: c.memberIds || []
      })),
      layout: state.hallLayout
    };

    localStorage.setItem(`asistencia_jardin_meeting_${meetingId}`, JSON.stringify(payload));
    this.pushMeetingToFirestore(meetingId, payload);
  },

  saveMasterDirectory() {
    localStorage.setItem("asistencia_jardin_members_v18", JSON.stringify(state.members));
    localStorage.setItem("asistencia_jardin_hogares_v18", JSON.stringify(state.hogares));
    localStorage.setItem("asistencia_jardin_deleted_v18", JSON.stringify(state.deletedMemberIds));
    localStorage.setItem("asistencia_jardin_groups_v18", JSON.stringify(state.serviceGroups));

    if (!state.isCloudOnline || !state.db) return;
    const dirPayload = {
      updatedAt: Date.now(),
      clientId: myClientId,
      members: state.members,
      hogares: state.hogares,
      deletedMemberIds: state.deletedMemberIds,
      serviceGroups: state.serviceGroups
    };
    setDoc(doc(state.db, "congregaciones", CONGREGATION_ID, "directorio_maestro", "actual"), dirPayload).catch(console.warn);
  },

  async pushMeetingToFirestore(meetingId, payload) {
    if (!state.isCloudOnline || !state.db) return;
    try {
      await setDoc(doc(state.db, "congregaciones", CONGREGATION_ID, "reuniones", meetingId), payload);
      await setDoc(doc(state.db, "congregaciones", CONGREGATION_ID, "catalogo_reuniones", "index"), {
        lista: state.savedSessionsIndex,
        ultimaReunion: meetingId,
        updatedAt: Date.now()
      });
    } catch (e) {
      console.warn("Error guardando reunión:", e);
    }
  }
};

export async function initFirestoreRealtime() {
  try {
    state.db = getOrInitDb();
    await setDoc(doc(state.db, "congregaciones", CONGREGATION_ID, "diagnostico", "ping"), {
      testPing: Date.now(),
      clientId: myClientId
    });

    state.isCloudOnline = true;
    updateCloudBanner("ok");

    onSnapshot(doc(state.db, "congregaciones", CONGREGATION_ID, "directorio_maestro", "actual"), (docSnap) => {
      if (!docSnap.exists()) return;
      const remoteDir = docSnap.data();
      if (remoteDir.clientId === myClientId) return;

      if (Array.isArray(remoteDir.deletedMemberIds)) state.deletedMemberIds = remoteDir.deletedMemberIds;
      if (Array.isArray(remoteDir.members)) {
        state.members = remoteDir.members.filter(m => !state.deletedMemberIds.includes(m.id));
      }
      if (Array.isArray(remoteDir.hogares)) state.hogares = remoteDir.hogares;
      if (Array.isArray(remoteDir.serviceGroups) && remoteDir.serviceGroups.length > 0) {
        state.serviceGroups = remoteDir.serviceGroups;
      }

      localStorage.setItem("asistencia_jardin_members_v18", JSON.stringify(state.members));
      localStorage.setItem("asistencia_jardin_hogares_v18", JSON.stringify(state.hogares));
      localStorage.setItem("asistencia_jardin_deleted_v18", JSON.stringify(state.deletedMemberIds));
      localStorage.setItem("asistencia_jardin_groups_v18", JSON.stringify(state.serviceGroups));

      triggerRefreshUI(false);
      showToast("⚡ Directorio actualizado en vivo");
    });

    try {
      const catSnap = await getDoc(doc(state.db, "congregaciones", CONGREGATION_ID, "catalogo_reuniones", "index"));
      if (catSnap.exists() && catSnap.data().lista) {
        catSnap.data().lista.forEach(id => {
          if (!state.savedSessionsIndex.includes(id)) state.savedSessionsIndex.push(id);
        });
        state.savedSessionsIndex.sort().reverse();
        localStorage.setItem("asistencia_jardin_sessions_index_v18", JSON.stringify(state.savedSessionsIndex));
        updateHistoryDropdown();
      }
    } catch {}

    listenCurrentMeeting();
  } catch (e) {
    state.isCloudOnline = false;
    updateCloudBanner("error", "Error conectando a Firebase: " + e.message);
  }
}

export function listenCurrentMeeting() {
  if (!state.isCloudOnline || !state.db) return;
  if (state.unsubscribeMeetingListener) state.unsubscribeMeetingListener();

  const meetingId = getCurrentMeetingId();
  state.unsubscribeMeetingListener = onSnapshot(doc(state.db, "congregaciones", CONGREGATION_ID, "reuniones", meetingId), (docSnap) => {
    if (!docSnap.exists()) return;
    const remote = docSnap.data();
    if (remote.clientId === myClientId) return;

    if (remote.layout && remote.layout.rows) state.hallLayout = normalizeHallLayout(remote.layout);
    if (remote.zoomConnections) state.zoomConnections = remote.zoomConnections;
    if (remote.palmasSession) state.palmasSession = remote.palmasSession;

    if (remote.assignments) {
      state.members.forEach(m => {
        const a = remote.assignments[m.id];
        if (a) {
          m.location = a.location || null;
          m.seatId = a.seatId || null;
          m.zoomConnId = a.zoomConnId || null;
          m.inPalmas = !!a.inPalmas;
          m.lapChildren = Array.isArray(a.lapChildren) ? a.lapChildren : [];
          m.lapOf = a.lapOf || null;
        } else {
          m.location = null;
          m.seatId = null;
          m.zoomConnId = null;
          m.inPalmas = false;
          m.lapChildren = [];
          m.lapOf = null;
        }
      });
    }

    triggerRefreshUI(false);
    showToast("⚡ Asistencia sincronizada en tiempo real");
  });
}
