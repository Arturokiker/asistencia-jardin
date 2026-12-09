// Pase de Lista Rápido, Familias, Visitante en 1 línea y Gestión de Zoom
import {
  state,
  Storage,
  cleanStr,
  isVisitor,
  formatSeatShort,
  showToast,
  triggerRefreshUI
} from "./state.js?v=20261209a";

export function markPresentUnseated(id, loc = "main") {
  const p = state.members.find(a => a.id === id);
  if (!p) return;
  p.location = loc;
  p.seatId = null;
  p.zoomConnId = null;
  triggerRefreshUI();
  showToast(`✓ ${p.shortName || p.name} marcado en Salón`);
}

export function markFamilyPresent(hogarId, loc = "main") {
  const famMembers = state.members.filter(m => m.hogarId === hogarId && !isVisitor(m) && !m.location);
  if (famMembers.length === 0) {
    showToast("Toda la familia ya está registrada.");
    return;
  }
  famMembers.forEach(m => {
    m.location = loc;
    m.seatId = null;
    m.zoomConnId = null;
  });
  triggerRefreshUI();
  showToast(`✓ Familia marcada (${famMembers.length}) en ${loc === "zoom" ? "Zoom" : "Salón"}`);
}

export function unseatPerson(id) {
  const p = state.members.find(a => a.id === id);
  if (!p) return;

  // Si tenía niños en brazos, liberarlos también
  if (Array.isArray(p.lapChildren) && p.lapChildren.length > 0) {
    p.lapChildren.forEach(c => {
      if (c.memberId) {
        const child = state.members.find(m => m.id === c.memberId);
        if (child && child.lapOf === p.id) {
          child.lapOf = null;
          child.location = null;
        }
      }
    });
    p.lapChildren = [];
  }

  // Si esta persona estaba en brazos de alguien, quitarla de su lista
  if (p.lapOf) {
    const parent = state.members.find(m => m.id === p.lapOf);
    if (parent && Array.isArray(parent.lapChildren)) {
      parent.lapChildren = parent.lapChildren.filter(c => c.memberId !== p.id);
    }
    p.lapOf = null;
  }

  p.location = null;
  p.seatId = null;
  p.zoomConnId = null;
  p.inPalmas = false;
  triggerRefreshUI();
}

export function togglePalmasPerson(id) {
  const p = state.members.find(a => a.id === id);
  if (!p) return;
  p.inPalmas = !p.inPalmas;
  triggerRefreshUI();
  if (p.inPalmas && p.location) {
    showToast(`🌴 ${p.shortName || p.name} en Palmas (también en ${p.location === "zoom" ? "Zoom" : "Salón"} • sin doble conteo)`);
  } else {
    showToast(p.inPalmas ? `🌴 ${p.shortName || p.name} en Palmas de Vino` : `${p.shortName || p.name} retirado de Palmas de Vino`);
  }
}

export function openPalmasModal() {
  const lugarEl = document.getElementById("palmas-lugar-input");
  const horarioEl = document.getElementById("palmas-horario-input");
  const notasEl = document.getElementById("palmas-notas-input");
  const searchEl = document.getElementById("palmas-search-input");

  if (lugarEl) lugarEl.value = state.palmasSession.lugar || "";
  if (horarioEl) horarioEl.value = state.palmasSession.horario || "";
  if (notasEl) notasEl.value = state.palmasSession.notas || "";
  if (searchEl) searchEl.value = "";

  // Por defecto mostrar todos clasificados con "Sin marcar primero"
  state.palmasFilterStatus = "ALL";
  state.palmasSortBy = "unmarked";
  const sortSel = document.getElementById("palmas-sort-select");
  if (sortSel) sortSel.value = "unmarked";

  renderPalmasPeopleList("");
  document.getElementById("modal-palmas")?.classList.remove("hidden");
}

export function setPalmasFilterStatus(st) {
  state.palmasFilterStatus = st;
  renderPalmasPeopleList();
}

export function setPalmasFilterGroup(g) {
  state.palmasFilterGroup = g || "TODOS";
  renderPalmasPeopleList();
}

export function setPalmasSortBy(sortVal) {
  state.palmasSortBy = sortVal || "unmarked";
  renderPalmasPeopleList();
}

export function savePalmasMeta() {
  state.palmasSession = {
    lugar: (document.getElementById("palmas-lugar-input")?.value || "").trim() || "Casa Comunal - Corregimiento Palmas de Vino",
    horario: (document.getElementById("palmas-horario-input")?.value || "").trim() || "Domingos 8:30 am",
    notas: (document.getElementById("palmas-notas-input")?.value || "").trim()
  };
  triggerRefreshUI();
  showToast("🌴 Datos de Palmas de Vino guardados.");
}

export function clearPalmasSession() {
  if (!confirm("¿Borrar el registro de asistencia y notas de Palmas de Vino para esta fecha?\n\nNo afectará la asistencia del Salón Principal ni de Zoom.")) return;
  state.members.forEach(m => { m.inPalmas = false; });
  state.palmasSession.notas = "";
  const notasEl = document.getElementById("palmas-notas-input");
  if (notasEl) notasEl.value = "";
  triggerRefreshUI();
  renderPalmasPeopleList("");
  showToast("🗑️ Registro de Palmas de Vino borrado para esta fecha.");
}

export function renderPalmasPeopleList(val) {
  const box = document.getElementById("palmas-people-results");
  if (!box) return;
  box.innerHTML = "";

  const palmasAll = state.members.filter(m => m.inPalmas);
  const palmasBoth = palmasAll.filter(m => !!m.location);
  const palmasOnly = palmasAll.length - palmasBoth.length;
  const unmarkedAll = state.members.filter(m => !m.location && !m.inPalmas);

  const summaryEl = document.getElementById("palmas-modal-summary");
  if (summaryEl) {
    summaryEl.innerHTML = `Total Palmas: <strong style="color:#34d399;">${palmasAll.length}</strong> • Solo Palmas: <strong style="color:#fff;">${palmasOnly}</strong>${palmasBoth.length > 0 ? ` • <span style="color:#fbbf24;">En ambos: ${palmasBoth.length} (no duplica)</span>` : ""}`;
  }

  // Actualizar pestañas de estado en modal Palmas
  const tabDefs = [
    ["palmas-tab-unmarked", "UNMARKED", `Sin marcar (${unmarkedAll.length})`],
    ["palmas-tab-palmas", "PALMAS", `En Palmas (${palmasAll.length})`],
    ["palmas-tab-all", "ALL", `Todos (${state.members.length})`]
  ];
  tabDefs.forEach(([id, key, label]) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.innerText = label;
    const active = state.palmasFilterStatus === key;
    btn.style.backgroundColor = active ? "#059669" : "transparent";
    btn.style.color = active ? "#ffffff" : "#94a3b8";
  });

  const term = cleanStr(val !== undefined ? val : document.getElementById("palmas-search-input")?.value);
  const grpFilter = state.palmasFilterGroup || "TODOS";

  const filtered = state.members.filter(a => {
    const matchesSearch =
      !term ||
      cleanStr(a.name).includes(term) ||
      cleanStr(a.shortName).includes(term) ||
      cleanStr(a.family).includes(term) ||
      cleanStr(a.visitorNote).includes(term);

    const matchesGroup =
      grpFilter === "TODOS" ||
      (grpFilter === "Visitante" && isVisitor(a)) ||
      (grpFilter === "Menor" && a.role === "Menor") ||
      (!isVisitor(a) && a.group === grpFilter);

    let matchesStatus = true;
    if (!term) {
      if (state.palmasFilterStatus === "UNMARKED") matchesStatus = !a.location && !a.inPalmas;
      else if (state.palmasFilterStatus === "PALMAS") matchesStatus = !!a.inPalmas;
    }

    return matchesSearch && matchesGroup && matchesStatus;
  });

  // Clasificación / Ordenamiento
  const sortMode = state.palmasSortBy || "unmarked";
  filtered.sort((a, b) => {
    if (sortMode === "unmarked") {
      // 0 = Sin marcar (aparecen PRIMERO), 1 = En Palmas, 2 = Ya en Salón/Zoom
      const rank = (m) => (!m.location && !m.inPalmas) ? 0 : (m.inPalmas ? 1 : 2);
      const diff = rank(a) - rank(b);
      if (diff !== 0) return diff;
    } else if (sortMode === "group") {
      const gDiff = (a.group || "zzz").localeCompare(b.group || "zzz", "es");
      if (gDiff !== 0) return gDiff;
    } else if (sortMode === "family") {
      const fDiff = (a.family || "zzz").localeCompare(b.family || "zzz", "es");
      if (fDiff !== 0) return fDiff;
    }
    return (a.shortName || a.name || "").localeCompare(b.shortName || b.name || "", "es");
  });

  if (filtered.length === 0) {
    box.innerHTML = `<div style="padding: 18px; text-align: center; color: #64748b; font-size: 11.5px;">Sin personas en esta categoría.</div>`;
    return;
  }

  filtered.forEach(a => {
    const isP = !!a.inPalmas;
    const alsoOther = !!a.location;
    const vis = isVisitor(a);
    const otherFam = !vis
      ? state.members.filter(m => m.hogarId === a.hogarId && m.id !== a.id && !isVisitor(m) && !m.inPalmas)
      : [];

    const row = document.createElement("div");
    row.style.cssText = `width: 100%; padding: 8px 10px; border-radius: 10px; display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 12px; border: 1px solid ${isP ? "#059669" : (alsoOther ? "#334155" : "#1e293b")}; background-color: ${isP ? "rgba(6, 78, 59, 0.55)" : (alsoOther ? "rgba(15, 23, 42, 0.65)" : "#020617")}; color: #fff;`;
    if (alsoOther && !isP) row.style.opacity = "0.78";

    const sub = vis
      ? `Visitante${a.visitorNote ? " • " + a.visitorNote : ""}`
      : `${a.family} • ${a.group}`;
    const overlapTag = alsoOther
      ? `<span style="font-size: 8.5px; padding: 1px 5px; border-radius: 4px; background-color: #78350f; color: #fde68a; font-weight: 800;">En ${a.location === "zoom" ? "Zoom" : "Salón"}</span>`
      : `<span style="font-size: 8.5px; padding: 1px 5px; border-radius: 4px; background-color: #1e293b; color: #94a3b8;">${isP ? "Solo Palmas" : "Sin marcar"}</span>`;

    row.innerHTML = `
      <div style="min-width: 0; flex: 1; cursor: pointer;">
        <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
          <strong style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${a.shortName || a.name}</strong>
          ${overlapTag}
        </div>
        <div style="font-size: 9.5px; color: #94a3b8;">${sub}</div>
      </div>
      <div style="display: flex; align-items: center; gap: 5px; flex-shrink: 0;">
        ${!isP && otherFam.length > 0 ? `<button class="btn btn-teal btn-palmas-fam" style="padding: 5px 7px; font-size: 10px;">+ Flia (${otherFam.length + 1})</button>` : ""}
        <button class="btn ${isP ? "btn-emerald" : "btn-indigo"} btn-palmas-one" style="padding: 6px 9px; font-size: 10.5px;">${isP ? "✓ Palmas" : "+ Palmas"}</button>
      </div>
    `;

    const toggleOne = () => {
      togglePalmasPerson(a.id);
      renderPalmasPeopleList(term);
    };
    row.firstElementChild.onclick = toggleOne;
    row.querySelector(".btn-palmas-one").onclick = toggleOne;

    const famBtn = row.querySelector(".btn-palmas-fam");
    if (famBtn) {
      famBtn.onclick = (e) => {
        e.stopPropagation();
        [a, ...otherFam].forEach(m => { m.inPalmas = true; });
        triggerRefreshUI();
        showToast(`🌴 Flia. ${a.family} marcada en Palmas de Vino`);
        renderPalmasPeopleList(term);
      };
    }
    box.appendChild(row);
  });
}

export function quickAddZoomPerson(id) {
  const p = state.members.find(a => a.id === id);
  if (!p) return;
  p.location = "zoom";
  p.seatId = null;
  triggerRefreshUI();
  showToast(`📹 ${p.shortName || p.name} en Zoom.`);
}

export function toggleFamilyGroupView() {
  state.isFamilyGroupView = !state.isFamilyGroupView;
  const btn = document.getElementById("btn-toggle-fam-view");
  if (btn) {
    btn.className = state.isFamilyGroupView ? "btn btn-teal" : "btn btn-dark";
    btn.innerText = state.isFamilyGroupView ? "👨‍👩‍👧 Familias" : "👤 Lista";
  }
  renderDirectory();
}

export function toggleQuickVisitorBar() {
  const bar = document.getElementById("quick-visitor-bar");
  if (!bar) return;
  bar.classList.toggle("hidden");
  if (!bar.classList.contains("hidden")) {
    setTimeout(() => document.getElementById("quick-visitor-name")?.focus(), 50);
  }
}

export function addQuickVisitor(loc = "main") {
  const nameInput = document.getElementById("quick-visitor-name");
  const noteInput = document.getElementById("quick-visitor-note");
  const rawName = (nameInput?.value || "").trim();
  const note = (noteInput?.value || "").trim();
  if (!rawName) return;

  const newMember = {
    id: "P" + String(Date.now()).slice(-5),
    name: rawName,
    shortName: rawName,
    hogarId: "H_VIS_" + String(Date.now()).slice(-5),
    family: "Visitante",
    familyRole: "Visitante",
    group: "Visitante",
    role: "Visitante",
    visitorNote: note,
    aliasZoom: "",
    aliasWhatsApp: "",
    device: "",
    location: loc,
    seatId: null,
    zoomConnId: null
  };

  state.members.push(newMember);
  Storage.saveMasterDirectory();
  if (nameInput) nameInput.value = "";
  if (noteInput) noteInput.value = "";
  document.getElementById("quick-visitor-bar")?.classList.add("hidden");
  triggerRefreshUI();
  showToast(`✓ Visitante "${rawName}" agregado en ${loc === "zoom" ? "Zoom" : "Salón"}`);
}

export function filterDirectory(val) {
  state.currentSearchTerm = val !== undefined ? val : (document.getElementById("dir-search-input")?.value || "");
  const clearBtn = document.getElementById("dir-clear-search");
  if (clearBtn) clearBtn.style.display = state.currentSearchTerm ? "block" : "none";
  renderDirectory();
}

export function clearDirectorySearch() {
  const input = document.getElementById("dir-search-input");
  if (input) input.value = "";
  filterDirectory("");
}

export function setFilterGroup(g) {
  state.currentFilterGroup = g;
  document.querySelectorAll("#group-filters-wrapper button").forEach(b => {
    b.className = "btn btn-dark";
  });
  const activeBtn = document.querySelector(`#group-filters-wrapper button[data-g="${g}"]`);
  if (activeBtn) activeBtn.className = "btn btn-indigo";
  renderDirectory();
}

export function setDirSortField(field) {
  state.dirSortField = field || "family";
  renderDirectory();
}

export function toggleDirSortDir() {
  state.dirSortDir = state.dirSortDir === "asc" ? "desc" : "asc";
  const btn = document.getElementById("dir-sort-dir-btn");
  if (btn) btn.innerText = state.dirSortDir === "asc" ? "▲ A-Z" : "▼ Z-A";
  renderDirectory();
}

export function setStatusFilter(st) {
  state.currentFilterStatus = st;
  const map = [
    ["st-filter-all", "ALL"],
    ["st-filter-pen", "PENDING"],
    ["st-filter-pla", "PLACED"]
  ];
  map.forEach(([id, key]) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.backgroundColor = st === key ? "#4f46e5" : "transparent";
    el.style.color = st === key ? "#ffffff" : "#94a3b8";
  });
  renderDirectory();
}

function createDirectoryPersonRow(a) {
  const isPlaced = !!a.location || !!a.inPalmas;
  const isLapChild = !!a.lapOf;
  const isUnseatedHall = !!a.location && a.location !== "zoom" && !a.seatId && !isLapChild;
  const vis = isVisitor(a);

  const item = document.createElement("div");
  item.style.cssText = `padding: 8px 10px; border-radius: 10px; border: ${isUnseatedHall ? "1px solid #d97706" : (a.inPalmas ? "1px solid #059669" : "1px solid #1e293b")}; display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 12px; background-color: ${isPlaced ? "rgba(2, 6, 23, 0.72)" : "#020617"};`;

  let locBadge = "";
  if (isLapChild) {
    const parent = state.members.find(m => m.id === a.lapOf);
    locBadge += `<span style="font-size: 9px; font-weight: 800; padding: 3px 5px; border-radius: 6px; background-color: #78350f; color: #fde68a; border: 1px solid #d97706;">👶 En brazos${parent ? " (" + (parent.shortName || parent.name).split(" ")[0] + ")" : ""}</span>`;
  } else if (a.location === "zoom") {
    locBadge += `<span style="font-size: 9px; font-weight: 800; padding: 3px 5px; border-radius: 6px; background-color: #172554; color: #60a5fa; border: 1px solid #1d4ed8;">Zoom</span>`;
  } else if (isUnseatedHall) {
    locBadge += `<button onclick="startPlacementMode('${a.id}', true)" class="btn btn-amber" style="padding: 4px 6px; font-size: 9.5px;" title="Toca para elegir su silla en el mapa">🪑 Ubicar</button>`;
  } else if (a.location) {
    locBadge += `<span style="font-size: 9px; font-weight: 800; padding: 3px 5px; border-radius: 6px; background-color: #082f49; color: #38bdf8; border: 1px solid #0284c7;">${formatSeatShort(a.seatId)}</span>`;
  }
  if (a.inPalmas) {
    locBadge += `<span style="font-size: 9px; font-weight: 800; padding: 3px 5px; border-radius: 6px; background-color: #064e3b; color: #6ee7b7; border: 1px solid #059669;">🌴 Palmas</span>`;
  }

  const subLine = vis
    ? `<span style="color: #94a3b8;">Visitante${a.visitorNote ? " • " + a.visitorNote : ""}</span>`
    : `${a.family} • <span style="color: #a5b4fc; font-weight: 600;">${a.group}</span>`;

  item.innerHTML = `
    <div style="min-width: 0; flex: 1; cursor: pointer;" onclick="editMemberModal('${a.id}')">
      <div style="font-weight: 700; color: ${isPlaced ? "#94a3b8" : "#fff"}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${a.shortName || a.name}</div>
      <div style="font-size: 9.5px; color: #64748b;">${subLine} ${isUnseatedHall ? '• <span style="color:#fbbf24;">En Salón (sin silla)</span>' : ""}</div>
    </div>
    <div style="display: flex; align-items: center; gap: 4px; flex-shrink: 0;">
      <button onclick="editMemberModal('${a.id}')" class="btn btn-dark" style="padding: 5px 6px; font-size: 10px;" title="Editar datos">✏️</button>
      ${isPlaced ? `
        ${locBadge}
        <button onclick="unseatPerson('${a.id}')" class="btn btn-rose" style="padding: 5px 7px; font-size: 10px;" title="Quitar asistencia">✕</button>
      ` : `
        <button onclick="markPresentUnseated('${a.id}', 'main')" class="btn btn-indigo" style="padding: 6px 8px; font-size: 10px;">✓ Salón</button>
        <button onclick="togglePalmasPerson('${a.id}')" class="btn btn-teal" style="padding: 6px 7px; font-size: 10px;" title="Marcar en Palmas de Vino">🌴</button>
        <button onclick="quickAddZoomPerson('${a.id}')" class="btn btn-emerald" style="padding: 6px 7px; font-size: 10px;" title="Marcar en Zoom">📹</button>
      `}
    </div>
  `;
  return item;
}

export function renderDirectory() {
  const container = document.getElementById("directory-list-container");
  if (!container) return;
  container.innerHTML = "";

  const term = cleanStr(state.currentSearchTerm);
  const isSearching = term.length > 0;

  const filtered = state.members.filter(a => {
    const matchesGroup =
      isSearching ||
      state.currentFilterGroup === "TODOS" ||
      (state.currentFilterGroup === "Visitante" && isVisitor(a)) ||
      (state.currentFilterGroup === "Menor" && a.role === "Menor") ||
      (!isVisitor(a) && a.group === state.currentFilterGroup);

    let matchesStatus = true;
    if (!isSearching) {
      if (state.currentFilterStatus === "PENDING") matchesStatus = !a.location && !a.inPalmas;
      if (state.currentFilterStatus === "PLACED") matchesStatus = !!a.location || !!a.inPalmas;
    }

    const matchesSearch =
      !isSearching ||
      cleanStr(a.name).includes(term) ||
      cleanStr(a.shortName).includes(term) ||
      cleanStr(a.family).includes(term) ||
      cleanStr(a.visitorNote).includes(term) ||
      cleanStr(a.aliasZoom).includes(term);

    return matchesGroup && matchesStatus && matchesSearch;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div style="padding: 20px; text-align: center; color: #64748b; font-size: 11.5px;">Sin coincidencias para "${state.currentSearchTerm}"</div>`;
    return;
  }

  const sortField = state.dirSortField || "family";
  const mult = state.dirSortDir === "desc" ? -1 : 1;
  const sortPerson = (a, b) => {
    if (sortField === "pending") {
      const pa = (!a.location && !a.inPalmas) ? 0 : 1;
      const pb = (!b.location && !b.inPalmas) ? 0 : 1;
      if (pa !== pb) return (pa - pb) * mult;
    } else if (sortField === "group") {
      const gDiff = (a.group || "zzz").localeCompare(b.group || "zzz", "es", { sensitivity: "base" }) * mult;
      if (gDiff !== 0) return gDiff;
    } else if (sortField === "name") {
      return (a.shortName || a.name || "").localeCompare(b.shortName || b.name || "", "es", { sensitivity: "base" }) * mult;
    }
    const fDiff = (a.family || "zzz").localeCompare(b.family || "zzz", "es", { sensitivity: "base" }) * mult;
    if (fDiff !== 0) return fDiff;
    return (a.shortName || a.name || "").localeCompare(b.shortName || b.name || "", "es", { sensitivity: "base" }) * mult;
  };

  if (state.isFamilyGroupView && !isSearching) {
    const grouped = {};
    filtered.forEach(m => {
      // Visitantes siempre van como entradas individuales (no agrupados en hogares de publicadores)
      const key = isVisitor(m) ? `VIS_${m.id}` : (m.hogarId || m.id);
      if (!grouped[key]) grouped[key] = { hogarId: m.hogarId, family: m.family || "Individual", group: m.group || "", isVis: isVisitor(m), items: [] };
      grouped[key].items.push(m);
    });

    const famList = Object.values(grouped);
    famList.forEach(f => f.items.sort(sortPerson));
    famList.sort((fa, fb) => {
      if (sortField === "pending") {
        const pa = fa.items.some(m => !m.location && !m.inPalmas) ? 0 : 1;
        const pb = fb.items.some(m => !m.location && !m.inPalmas) ? 0 : 1;
        if (pa !== pb) return (pa - pb) * mult;
      } else if (sortField === "group") {
        const gDiff = (fa.group || "zzz").localeCompare(fb.group || "zzz", "es", { sensitivity: "base" }) * mult;
        if (gDiff !== 0) return gDiff;
      } else if (sortField === "name") {
        const na = fa.items[0]?.shortName || fa.items[0]?.name || "";
        const nb = fb.items[0]?.shortName || fb.items[0]?.name || "";
        return na.localeCompare(nb, "es", { sensitivity: "base" }) * mult;
      }
      const faLabel = fa.isVis ? (fa.items[0]?.shortName || fa.items[0]?.name || "") : fa.family;
      const fbLabel = fb.isVis ? (fb.items[0]?.shortName || fb.items[0]?.name || "") : fb.family;
      return faLabel.localeCompare(fbLabel, "es", { sensitivity: "base" }) * mult;
    });

    famList.forEach(fam => {
      if (fam.isVis || fam.items.length === 1) {
        container.appendChild(createDirectoryPersonRow(fam.items[0]));
        return;
      }

      const pendingCount = fam.items.filter(m => !m.location && !m.inPalmas).length;
      const famCard = document.createElement("div");
      famCard.style.cssText = "background-color: rgba(15, 23, 42, 0.9); border: 1px solid #334155; border-radius: 12px; padding: 7px; display: flex; flex-direction: column; gap: 5px;";

      const header = document.createElement("div");
      header.style.cssText = "display: flex; align-items: center; justify-content: space-between; gap: 6px; padding-bottom: 4px; border-bottom: 1px solid #1e293b;";
      header.innerHTML = `
        <div style="font-size: 11px; font-weight: 800; color: #e2e8f0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
          👨‍👩‍👧 Flia. ${fam.family} <span style="font-size: 9.5px; color: #94a3b8; font-weight: 600;">(${fam.items.length})</span>
        </div>
        ${pendingCount > 0 ? `
          <div style="display: flex; gap: 4px; flex-shrink: 0;">
            <button onclick="markFamilyPresent('${fam.hogarId}', 'main')" class="btn btn-teal" style="padding: 4px 8px; font-size: 10px;">✓ Todos Salón (${pendingCount})</button>
            <button onclick="markFamilyPresent('${fam.hogarId}', 'zoom')" class="btn btn-sky" style="padding: 4px 7px; font-size: 10px;" title="Toda la familia en Zoom">📹</button>
          </div>
        ` : `<span style="font-size: 9.5px; font-weight: 800; color: #34d399;">✓ Completa</span>`}
      `;
      famCard.appendChild(header);
      fam.items.forEach(m => famCard.appendChild(createDirectoryPersonRow(m)));
      container.appendChild(famCard);
    });
  } else {
    filtered.sort(sortPerson);
    filtered.forEach(a => container.appendChild(createDirectoryPersonRow(a)));
  }
}

export function renderZoom() {
  const container = document.getElementById("zoom-cards-container");
  if (!container) return;
  container.innerHTML = "";

  const zoomMembers = state.members.filter(a => a.location === "zoom");

  if (zoomMembers.length === 0) {
    container.innerHTML = `
      <div style="padding: 24px; text-align: center; color: #64748b; font-size: 11px; border: 1px dashed #1e293b; border-radius: 10px;">
        <span style="display: block; margin-bottom: 6px;">📹 Sin personas en Zoom</span>
        <button onclick="openQuickZoomModal()" class="btn btn-emerald" style="font-size: 10.5px;">➕ Conectar Personas</button>
      </div>
    `;
    return;
  }

  zoomMembers.forEach(m => {
    const item = document.createElement("div");
    item.style.cssText = "padding: 8px 10px; border-radius: 10px; background-color: #020617; border: 1px solid #1e3a8a; display: flex; align-items: center; justify-content: space-between; font-size: 11.5px; gap: 6px;";
    const sub = isVisitor(m)
      ? `Visitante${m.visitorNote ? " • " + m.visitorNote : ""}`
      : `${m.family} • ${m.group} • ${m.role}`;

    item.innerHTML = `
      <div style="min-width: 0; flex: 1;">
        <div style="font-weight: 700; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${m.shortName || m.name}</div>
        <div style="font-size: 9.5px; color: #94a3b8;">${sub}</div>
      </div>
      <div style="display: flex; align-items: center; gap: 5px; flex-shrink: 0;">
        <button onclick="markPresentUnseated('${m.id}', 'main')" class="btn btn-dark" style="padding: 5px 8px; font-size: 10px; color: #34d399;">🪑 A Salón</button>
        <button onclick="unseatPerson('${m.id}')" class="btn btn-rose" style="padding: 5px 7px; font-size: 10px;">✕</button>
      </div>
    `;
    container.appendChild(item);
  });
}

export function openQuickZoomModal() {
  const inp = document.getElementById("quick-zoom-search-input");
  if (inp) inp.value = "";
  renderQuickZoomList("");
  document.getElementById("modal-quick-zoom")?.classList.remove("hidden");
}

export function renderQuickZoomList(val) {
  const box = document.getElementById("quick-zoom-people-results");
  if (!box) return;
  box.innerHTML = "";
  const term = cleanStr(val !== undefined ? val : document.getElementById("quick-zoom-search-input")?.value);

  const filtered = state.members.filter(a =>
    !term ||
    cleanStr(a.name).includes(term) ||
    cleanStr(a.shortName).includes(term) ||
    cleanStr(a.family).includes(term) ||
    cleanStr(a.visitorNote).includes(term) ||
    cleanStr(a.aliasZoom).includes(term)
  );

  filtered.sort((a, b) => (b.location === "zoom" ? 1 : 0) - (a.location === "zoom" ? 1 : 0));

  filtered.forEach(a => {
    const isZ = a.location === "zoom";
    const vis = isVisitor(a);
    const unseatedFam = !vis
      ? state.members.filter(m => m.hogarId === a.hogarId && m.id !== a.id && !isVisitor(m) && m.location !== "zoom")
      : [];

    const row = document.createElement("div");
    row.style.cssText = `width: 100%; padding: 8px 10px; border-radius: 10px; display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 12px; border: 1px solid ${isZ ? "#2563eb" : "#1e293b"}; background-color: ${isZ ? "rgba(23, 37, 84, 0.85)" : "#020617"}; color: #fff;`;

    const sub = vis
      ? `Visitante${a.visitorNote ? " • " + a.visitorNote : ""}`
      : `${a.family} • ${a.group}`;

    row.innerHTML = `
      <div style="min-width: 0; flex: 1; cursor: pointer;">
        <div style="font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${a.shortName || a.name}</div>
        <div style="font-size: 9.5px; color: #94a3b8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${sub}${a.aliasZoom ? " • 💻 " + a.aliasZoom : ""}</div>
      </div>
      <div style="display: flex; align-items: center; gap: 5px; flex-shrink: 0;">
        ${!isZ && unseatedFam.length > 0 ? `<button class="btn btn-sky btn-zoom-fam" style="padding: 5px 7px; font-size: 10px;">+ Flia (${unseatedFam.length + 1})</button>` : ""}
        <button class="btn ${isZ ? "btn-emerald" : "btn-indigo"} btn-zoom-one" style="padding: 6px 9px; font-size: 10.5px;">${isZ ? "✓ En Zoom" : "+ Zoom"}</button>
      </div>
    `;

    const toggleOne = () => {
      if (isZ) unseatPerson(a.id);
      else quickAddZoomPerson(a.id);
      renderQuickZoomList(term);
    };
    row.firstElementChild.onclick = toggleOne;
    row.querySelector(".btn-zoom-one").onclick = toggleOne;

    const famBtn = row.querySelector(".btn-zoom-fam");
    if (famBtn) {
      famBtn.onclick = (e) => {
        e.stopPropagation();
        [a, ...unseatedFam].forEach(m => { m.location = "zoom"; m.seatId = null; });
        triggerRefreshUI();
        showToast(`📹 Flia. ${a.family} conectada a Zoom`);
        renderQuickZoomList(term);
      };
    }
    box.appendChild(row);
  });
}
