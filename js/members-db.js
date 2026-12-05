// Base de Datos, Edición Inteligente (Publicadores vs. Visitantes) y Gestión Dinámica de Grupos
import {
  state,
  Storage,
  cleanStr,
  isVisitor,
  getGroupColor,
  getGroupShortLabel,
  showToast,
  triggerRefreshUI
} from "./state.js";

export function renderDynamicGroupControls() {
  const groups = state.serviceGroups;

  // 1. Filtros en Pase de Lista
  const wrapper = document.getElementById("group-filters-wrapper");
  if (wrapper) {
    if (state.currentFilterGroup !== "TODOS" && state.currentFilterGroup !== "Menor" && state.currentFilterGroup !== "Visitante" && !groups.includes(state.currentFilterGroup)) {
      state.currentFilterGroup = "TODOS";
    }
    wrapper.innerHTML = "";
    const addBtn = (val, label, color) => {
      const b = document.createElement("button");
      b.dataset.g = val;
      b.className = state.currentFilterGroup === val ? "btn btn-indigo" : "btn btn-dark";
      b.style.cssText = `padding: 5px 10px; font-size: 10.5px;${state.currentFilterGroup !== val && color ? ` color: ${color};` : ""}`;
      b.innerText = label;
      b.onclick = () => window.setFilterGroup(val);
      wrapper.appendChild(b);
    };
    addBtn("TODOS", "Todos", null);
    groups.forEach(g => addBtn(g, getGroupShortLabel(g), getGroupColor(g).text));
    addBtn("Menor", "Menores", "#2dd4bf");
    addBtn("Visitante", "Vis", "#cbd5e1");
  }

  // 2. Filtro de grupo en Base de Datos
  const dbSel = document.getElementById("db-group-select-filter");
  if (dbSel) {
    const prev = dbSel.value || "ALL";
    dbSel.innerHTML = `<option value="ALL">Todos los Grupos</option>` +
      groups.map(g => `<option value="${g}">${g}</option>`).join("") +
      `<option value="Visitante">Visitantes</option><option value="Menor">Menores</option>`;
    dbSel.value = [...dbSel.options].some(o => o.value === prev) ? prev : "ALL";
  }

  // 3. Selector de grupo en formulario de integrante
  const formSel = document.getElementById("form-member-group");
  if (formSel) {
    const prev = formSel.value || groups[0] || "Grupo 1";
    formSel.innerHTML = groups.map(g => `<option value="${g}">${g}</option>`).join("");
    formSel.value = groups.includes(prev) ? prev : (groups[0] || "");
  }

  // 4. Filtro de grupo en modal Palmas de Vino
  const palmasSel = document.getElementById("palmas-group-filter");
  if (palmasSel) {
    const prev = state.palmasFilterGroup || "TODOS";
    palmasSel.innerHTML = `<option value="TODOS">Todos los grupos</option>` +
      groups.map(g => `<option value="${g}">${g}</option>`).join("") +
      `<option value="Menor">Menores</option><option value="Visitante">Visitantes</option>`;
    palmasSel.value = [...palmasSel.options].some(o => o.value === prev) ? prev : "TODOS";
  }
}

export function openManageGroupsModal() {
  const inp = document.getElementById("new-group-name-input");
  if (inp) inp.value = "";
  renderManageGroupsList();
  document.getElementById("modal-manage-groups")?.classList.remove("hidden");
}

export function renderManageGroupsList() {
  const box = document.getElementById("manage-groups-list");
  if (!box) return;
  box.innerHTML = "";

  state.serviceGroups.forEach(g => {
    const membersInGroup = state.members.filter(m => !isVisitor(m) && m.group === g);
    const c = getGroupColor(g);
    const otherGroups = state.serviceGroups.filter(x => x !== g);

    const row = document.createElement("div");
    row.style.cssText = "padding: 9px 10px; border-radius: 10px; background-color: #020617; border: 1px solid #1e293b; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;";

    row.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1;">
        <span style="width: 10px; height: 10px; border-radius: 50%; background-color: ${c.bg}; border: 1.5px solid ${c.border}; flex-shrink: 0;"></span>
        <div>
          <div style="font-size: 12.5px; font-weight: 800; color: #fff;">${g}</div>
          <div style="font-size: 10px; color: #94a3b8;">${membersInGroup.length} integrante(s) asignado(s)</div>
        </div>
      </div>
      <div style="display: flex; align-items: center; gap: 5px; flex-shrink: 0;">
        <button class="btn btn-dark btn-rename-grp" style="padding: 5px 8px; font-size: 10.5px;">✏️ Renombrar</button>
        ${otherGroups.length > 0 ? `<button class="btn btn-rose btn-del-grp" style="padding: 5px 8px; font-size: 10.5px;">🗑️ Quitar</button>` : ""}
      </div>
    `;

    row.querySelector(".btn-rename-grp").onclick = () => renameServiceGroup(g);
    const delBtn = row.querySelector(".btn-del-grp");
    if (delBtn) delBtn.onclick = () => removeServiceGroup(g);

    box.appendChild(row);
  });
}

export function addServiceGroup() {
  const inp = document.getElementById("new-group-name-input");
  const raw = (inp?.value || "").trim();
  if (!raw) {
    // Sugerir siguiente número si se deja vacío
    const nextNum = state.serviceGroups.length + 1;
    const suggested = `Grupo ${nextNum}`;
    if (!state.serviceGroups.includes(suggested)) {
      state.serviceGroups.push(suggested);
      Storage.saveMasterDirectory();
      renderDynamicGroupControls();
      renderManageGroupsList();
      triggerRefreshUI();
      showToast(`✓ "${suggested}" creado.`);
      return;
    }
    return alert("Escribe un nombre para el nuevo grupo (ej: Grupo 6).");
  }
  if (state.serviceGroups.some(g => cleanStr(g) === cleanStr(raw))) {
    return alert(`Ya existe un grupo llamado "${raw}".`);
  }
  state.serviceGroups.push(raw);
  if (inp) inp.value = "";
  Storage.saveMasterDirectory();
  renderDynamicGroupControls();
  renderManageGroupsList();
  triggerRefreshUI();
  showToast(`✓ Grupo "${raw}" agregado.`);
}

export function renameServiceGroup(oldName) {
  const next = prompt(`Nuevo nombre para "${oldName}":`, oldName);
  if (!next) return;
  const cleanNext = next.trim();
  if (!cleanNext || cleanNext === oldName) return;
  if (state.serviceGroups.some(g => g !== oldName && cleanStr(g) === cleanStr(cleanNext))) {
    return alert(`Ya existe otro grupo llamado "${cleanNext}".`);
  }

  const idx = state.serviceGroups.indexOf(oldName);
  if (idx >= 0) state.serviceGroups[idx] = cleanNext;

  state.members.forEach(m => {
    if (!isVisitor(m) && m.group === oldName) m.group = cleanNext;
  });
  state.hogares.forEach(h => {
    if (h.group === oldName) h.group = cleanNext;
  });

  Storage.saveMasterDirectory();
  renderDynamicGroupControls();
  renderManageGroupsList();
  triggerRefreshUI();
  showToast(`✏️ "${oldName}" renombrado a "${cleanNext}".`);
}

export function removeServiceGroup(groupName) {
  const remaining = state.serviceGroups.filter(g => g !== groupName);
  if (remaining.length === 0) {
    return alert("Debe existir al menos 1 grupo de servicio.");
  }

  const affected = state.members.filter(m => !isVisitor(m) && m.group === groupName);
  let targetGroup = remaining[0];

  if (affected.length > 0) {
    const choice = prompt(
      `El grupo "${groupName}" tiene ${affected.length} integrante(s).\n\n` +
      `¿A qué grupo deseas moverlos antes de quitar "${groupName}"?\n` +
      `Opciones disponibles: ${remaining.join(", ")}`,
      remaining[0]
    );
    if (!choice) return;
    const match = remaining.find(g => cleanStr(g) === cleanStr(choice));
    if (!match) {
      return alert(`Grupo destino no válido. Escribe exactamente uno de: ${remaining.join(", ")}`);
    }
    targetGroup = match;
    affected.forEach(m => { m.group = targetGroup; });
    state.hogares.forEach(h => { if (h.group === groupName) h.group = targetGroup; });
  } else {
    if (!confirm(`¿Quitar el grupo "${groupName}"?`)) return;
  }

  state.serviceGroups = remaining;
  Storage.saveMasterDirectory();
  renderDynamicGroupControls();
  renderManageGroupsList();
  triggerRefreshUI();
  showToast(
    affected.length > 0
      ? `🗑️ "${groupName}" quitado (${affected.length} movidos a ${targetGroup}).`
      : `🗑️ Grupo "${groupName}" quitado.`
  );
}

export function populateHogarDropdown() {
  const sel = document.getElementById("form-member-hogar");
  if (!sel) return;
  sel.innerHTML = "";
  state.hogares
    .filter(h => h.group !== "Visitante")
    .forEach(h => {
      const opt = document.createElement("option");
      opt.value = h.id;
      opt.innerText = `${h.name} (${h.group || h.id})`;
      sel.appendChild(opt);
    });
}

// Alterna los campos del formulario: Visitantes NO ven Grupo de Servicio, Hogar Oficial ni Rol Familiar
export function onFormRoleChange(roleVal) {
  const isVis = roleVal === "Visitante";
  const congFields = document.getElementById("form-congregation-fields");
  const visitorFields = document.getElementById("form-visitor-fields");
  const groupSel = document.getElementById("form-member-group");

  if (congFields) congFields.style.display = isVis ? "none" : "flex";
  if (visitorFields) visitorFields.style.display = isVis ? "block" : "none";

  if (!isVis && groupSel && groupSel.value === "Visitante") {
    groupSel.value = "Grupo 1";
  }
}

export function editMemberModal(id) {
  document.getElementById("modal-seat")?.classList.add("hidden");
  populateHogarDropdown();
  const deleteBtn = document.getElementById("btn-delete-member-form");

  if (id) {
    const m = state.members.find(a => a.id === id);
    if (!m) return;
    document.getElementById("modal-member-header").innerHTML = `<span>✏️</span> Editar Integrante (${m.id})`;
    document.getElementById("form-member-id").value = m.id;
    document.getElementById("form-member-name").value = m.name || "";
    document.getElementById("form-member-shortname").value = m.shortName || "";

    const roleSel = document.getElementById("form-member-role");
    if (roleSel) {
      let found = false;
      for (let i = 0; i < roleSel.options.length; i++) {
        if (roleSel.options[i].value === m.role) {
          roleSel.selectedIndex = i;
          found = true;
          break;
        }
      }
      if (!found) {
        const newOpt = document.createElement("option");
        newOpt.value = m.role;
        newOpt.innerText = m.role;
        roleSel.appendChild(newOpt);
        roleSel.value = m.role;
      }
    }

    onFormRoleChange(m.role);

    if (m.role === "Visitante") {
      const noteEl = document.getElementById("form-member-visitor-note");
      if (noteEl) noteEl.value = m.visitorNote || (m.family && m.family !== "Visitante" ? m.family : "");
    } else {
      const hogarSel = document.getElementById("form-member-hogar");
      if (hogarSel && m.hogarId) hogarSel.value = m.hogarId;
      document.getElementById("form-member-familyrole").value = m.familyRole || "Otro";
      document.getElementById("form-member-group").value = m.group || "Grupo 1";
    }

    document.getElementById("form-member-aliaszoom").value = m.aliasZoom || "";
    if (deleteBtn) deleteBtn.style.display = "inline-flex";
  } else {
    document.getElementById("modal-member-header").innerHTML = `<span>👤</span> Registrar Nuevo Integrante`;
    document.getElementById("form-member-id").value = "";
    document.getElementById("form-member-name").value = "";
    document.getElementById("form-member-shortname").value = "";
    document.getElementById("form-member-role").value = "PUB";
    onFormRoleChange("PUB");
    document.getElementById("form-member-familyrole").value = "Otro";
    document.getElementById("form-member-group").value = "Grupo 1";
    const noteEl = document.getElementById("form-member-visitor-note");
    if (noteEl) noteEl.value = "";
    document.getElementById("form-member-aliaszoom").value = "";
    if (deleteBtn) deleteBtn.style.display = "none";
  }

  document.getElementById("modal-edit-member")?.classList.remove("hidden");
}

export function saveMemberForm() {
  const id = document.getElementById("form-member-id").value;
  const name = document.getElementById("form-member-name").value.trim();
  let shortName = document.getElementById("form-member-shortname").value.trim();
  const role = document.getElementById("form-member-role").value;
  const isVis = role === "Visitante";

  if (!name) return alert("Por favor ingresa el nombre.");

  let hogarId, familyName, familyRole, group, visitorNote = "";

  if (isVis) {
    visitorNote = document.getElementById("form-member-visitor-note")?.value.trim() || "";
    familyName = "Visitante";
    hogarId = id ? (state.members.find(m => m.id === id)?.hogarId || ("H_VIS_" + String(Date.now()).slice(-5))) : ("H_VIS_" + String(Date.now()).slice(-5));
    familyRole = "Visitante";
    group = "Visitante";
    if (!shortName) shortName = name;
  } else {
    const hogarIdVal = document.getElementById("form-member-hogar")?.value;
    const hogarObj = state.hogares.find(h => h.id === hogarIdVal);
    familyName = hogarObj ? hogarObj.name : "General";
    hogarId = hogarIdVal || "H001";
    familyRole = document.getElementById("form-member-familyrole").value;
    group = document.getElementById("form-member-group").value;
    if (!shortName) {
      const parts = name.split(/\s+/);
      shortName = parts.length > 1 ? `${parts[0]} ${familyName.split(/\s+/)[0]}` : parts[0];
    }
  }

  const aliasZoom = document.getElementById("form-member-aliaszoom").value.trim();
  const idx = state.members.findIndex(m => m.id === id);
  const prev = idx >= 0 ? state.members[idx] : null;

  const mObj = {
    id: id || ("P" + String(Date.now()).slice(-4)),
    name,
    shortName,
    hogarId,
    family: familyName,
    familyRole,
    group,
    role,
    visitorNote,
    aliasZoom,
    aliasWhatsApp: prev?.aliasWhatsApp || "",
    device: prev?.device || "",
    location: prev?.location || null,
    seatId: prev?.seatId || null,
    zoomConnId: prev?.zoomConnId || null,
    inPalmas: !!prev?.inPalmas
  };

  if (idx >= 0) state.members[idx] = mObj;
  else state.members.push(mObj);

  Storage.saveMasterDirectory();
  document.getElementById("modal-edit-member")?.classList.add("hidden");
  triggerRefreshUI();
  showToast(`${isVis ? "Visitante" : "Hermano"} ${shortName} guardado.`);
}

export function deleteMemberDirect(id) {
  const p = state.members.find(a => a.id === id);
  if (!p) return;
  if (!confirm(`¿Eliminar definitivamente a "${p.name}" de la congregación?\n\nEsta acción se sincronizará de inmediato en todos los dispositivos.`)) return;

  if (!state.deletedMemberIds.includes(id)) state.deletedMemberIds.push(id);
  state.members = state.members.filter(m => m.id !== id);

  Storage.saveMasterDirectory();
  triggerRefreshUI();
  showToast(`"${p.name}" eliminado.`);
}

export function deleteMemberFromForm() {
  const id = document.getElementById("form-member-id").value;
  if (id) {
    deleteMemberDirect(id);
    document.getElementById("modal-edit-member")?.classList.add("hidden");
  }
}

export function toggleRestructureMode() {
  state.isRestructureMode = !state.isRestructureMode;
  document.body.classList.toggle("restructure-board-active", state.isRestructureMode);
  const btn = document.getElementById("btn-toggle-restructure");
  const banner = document.getElementById("restructure-mode-banner");
  const board = document.getElementById("db-restructure-board");
  if (btn) {
    btn.className = state.isRestructureMode ? "btn btn-amber-active" : "btn btn-amber";
    btn.innerText = state.isRestructureMode ? "✓ Terminar Reestructuración" : "⚡ Reestructurar Grupos";
  }
  if (banner) banner.classList.toggle("hidden", !state.isRestructureMode);
  if (board) board.classList.toggle("hidden", !state.isRestructureMode);
  renderDBTable();
}

function getRolePriority(role) {
  const r = (role || "").toUpperCase();
  if (r.includes("ANC")) return 1;
  if (r.includes("SM")) return 2;
  if (r.includes("PR")) return 3;
  if (r === "PUB") return 4;
  if (r === "PNB") return 5;
  if (r === "MENOR") return 6;
  return 7;
}

export function renderRestructureBoard(term = "") {
  const board = document.getElementById("db-restructure-board");
  if (!board) return;
  board.innerHTML = "";

  const groups = state.serviceGroups;

  groups.forEach(groupName => {
    const c = getGroupColor(groupName);
    const groupMembers = state.members.filter(m => {
      if (isVisitor(m)) return false;
      if (m.group !== groupName) return false;
      if (!term) return true;
      return (
        cleanStr(m.name).includes(term) ||
        cleanStr(m.shortName).includes(term) ||
        cleanStr(m.family).includes(term)
      );
    });

    // Ordenar: Ancianos -> Siervos -> Precursores -> Publicadores (agrupados por familia) -> Menores
    groupMembers.sort((a, b) => {
      const rp = getRolePriority(a.role) - getRolePriority(b.role);
      if (rp !== 0) return rp;
      const fp = (a.family || "").localeCompare(b.family || "", "es");
      if (fp !== 0) return fp;
      return (a.shortName || a.name).localeCompare(b.shortName || b.name, "es");
    });

    const pubsCount = groupMembers.filter(m => m.role !== "Menor").length;
    const minorsCount = groupMembers.filter(m => m.role === "Menor").length;

    const col = document.createElement("div");
    col.className = "restructure-col";
    col.style.borderColor = c.border;

    // Soporte drag & drop entre columnas (PC)
    col.addEventListener("dragover", (e) => {
      e.preventDefault();
      col.classList.add("drag-over");
    });
    col.addEventListener("dragleave", () => col.classList.remove("drag-over"));
    col.addEventListener("drop", (e) => {
      e.preventDefault();
      col.classList.remove("drag-over");
      const draggedId = e.dataTransfer?.getData("text/plain");
      if (draggedId) quickChangeGroup(draggedId, groupName);
    });

    const header = document.createElement("div");
    header.className = "restructure-col-header";
    header.style.backgroundColor = c.bg;
    header.style.color = "#ffffff";
    header.innerHTML = `
      <div>
        <div style="font-size: 13px; font-weight: 900; letter-spacing: 0.02em;">${groupName}</div>
        <div style="font-size: 10px; opacity: 0.92; font-weight: 700;">${pubsCount} pub.${minorsCount > 0 ? ` • ${minorsCount} men.` : ""}</div>
      </div>
      <div style="display: flex; gap: 4px; flex-shrink: 0;">
        <button class="btn btn-dark btn-col-rename" style="padding: 3px 6px; font-size: 10px; background-color: rgba(2,6,23,0.45); border-color: rgba(255,255,255,0.25); color: #fff;" title="Renombrar grupo">✏️</button>
        ${groups.length > 1 ? `<button class="btn btn-rose btn-col-del" style="padding: 3px 6px; font-size: 10px;" title="Quitar grupo">🗑️</button>` : ""}
      </div>
    `;
    header.querySelector(".btn-col-rename").onclick = () => renameServiceGroup(groupName);
    const delBtn = header.querySelector(".btn-col-del");
    if (delBtn) delBtn.onclick = () => removeServiceGroup(groupName);
    col.appendChild(header);

    const body = document.createElement("div");
    body.className = "restructure-col-body no-scrollbar";

    if (groupMembers.length === 0) {
      body.innerHTML = `<div style="padding: 18px 8px; text-align: center; color: #64748b; font-size: 11px; border: 1px dashed #334155; border-radius: 8px;">Sin integrantes</div>`;
    } else {
      const otherGroups = groups.filter(g => g !== groupName);
      groupMembers.forEach(m => {
        const row = document.createElement("div");
        row.className = "restructure-member-row";
        row.draggable = true;
        row.addEventListener("dragstart", (e) => {
          e.dataTransfer?.setData("text/plain", m.id);
          row.style.opacity = "0.5";
        });
        row.addEventListener("dragend", () => { row.style.opacity = "1"; });

        const roleBg = m.role.includes("ANC") ? "#7c2d12" : m.role.includes("SM") ? "#1e3a8a" : m.role.includes("PR") ? "#064e3b" : m.role === "Menor" ? "#134e4a" : "#1e293b";
        const roleColor = m.role.includes("ANC") ? "#fdba74" : m.role.includes("SM") ? "#93c5fd" : m.role.includes("PR") ? "#6ee7b7" : m.role === "Menor" ? "#5eead4" : "#cbd5e1";

        row.innerHTML = `
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
            <div style="min-width: 0; flex: 1; cursor: pointer;" onclick="editMemberModal('${m.id}')">
              <div style="display: flex; align-items: center; gap: 5px;">
                <strong style="font-size: 12px; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${m.shortName || m.name}</strong>
                <span style="font-size: 8.5px; padding: 1px 5px; border-radius: 4px; font-weight: 800; background-color: ${roleBg}; color: ${roleColor}; flex-shrink: 0;">${m.role}</span>
              </div>
              <div style="font-size: 9.5px; color: #94a3b8;">🏠 ${m.family}</div>
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 4px; flex-wrap: wrap; padding-top: 4px; border-top: 1px solid #0f172a;">
            <span style="font-size: 9px; color: #64748b; font-weight: 700;">Mover →</span>
            ${otherGroups.map(tg => {
              const tc = getGroupColor(tg);
              return `<button onclick="quickChangeGroup('${m.id}', '${tg.replace(/'/g, "\\'")}')" class="group-pill-btn" style="padding: 3px 7px; font-size: 10px; border-color: ${tc.border}; color: ${tc.text};">${getGroupShortLabel(tg)}</button>`;
            }).join("")}
          </div>
        `;
        body.appendChild(row);
      });
    }

    col.appendChild(body);
    board.appendChild(col);
  });
}

export function quickChangeGroup(memberId, newGroup) {
  const m = state.members.find(x => x.id === memberId);
  if (!m || isVisitor(m)) return;

  const applyFamily = document.getElementById("restructure-apply-family")?.checked;
  let changedCount = 0;

  if (applyFamily && m.hogarId && !m.hogarId.startsWith("H_VIS_")) {
    state.members.forEach(p => {
      if (p.hogarId === m.hogarId && !isVisitor(p)) {
        p.group = newGroup;
        changedCount++;
      }
    });
    const h = state.hogares.find(x => x.id === m.hogarId);
    if (h) h.group = newGroup;
  } else {
    m.group = newGroup;
    changedCount = 1;
  }

  Storage.saveMasterDirectory();
  triggerRefreshUI();
  showToast(changedCount > 1 ? `⚡ Flia. ${m.family} (${changedCount}) → ${newGroup}` : `⚡ ${m.shortName || m.name} → ${newGroup}`);
}

export function setDBSort(field) {
  if (state.dbSortField === field) {
    state.dbSortDir = state.dbSortDir === "asc" ? "desc" : "asc";
  } else {
    state.dbSortField = field;
    state.dbSortDir = "asc";
  }
  const sel = document.getElementById("db-sort-select");
  if (sel) sel.value = state.dbSortField;
  updateSortIndicators();
  renderDBTable();
}

export function setDBSortFromSelect(field) {
  state.dbSortField = field || "name";
  updateSortIndicators();
  renderDBTable();
}

export function toggleDBSortDir() {
  state.dbSortDir = state.dbSortDir === "asc" ? "desc" : "asc";
  updateSortIndicators();
  renderDBTable();
}

function updateSortIndicators() {
  const dirBtn = document.getElementById("db-sort-dir-btn");
  if (dirBtn) dirBtn.innerText = state.dbSortDir === "asc" ? "▲ A-Z" : "▼ Z-A";
  document.querySelectorAll("[data-sort-col]").forEach(th => {
    const col = th.dataset.sortCol;
    const ind = th.querySelector(".sort-ind");
    if (!ind) return;
    if (col === state.dbSortField) {
      ind.innerText = state.dbSortDir === "asc" ? " ▲" : " ▼";
      th.style.color = "#a5b4fc";
    } else {
      ind.innerText = " ⇅";
      th.style.color = "#94a3b8";
    }
  });
}

export function renderDBTable(val) {
  const tbody = document.getElementById("db-members-table-body");
  const cardsBox = document.getElementById("db-members-cards-container");
  if (!tbody && !cardsBox) return;
  if (tbody) tbody.innerHTML = "";
  if (cardsBox) cardsBox.innerHTML = "";

  const countEl = document.getElementById("db-members-count-txt");
  if (countEl) countEl.innerText = state.members.length;
  const btnCountEl = document.getElementById("btn-db-count");
  if (btnCountEl) btnCountEl.innerText = state.members.length;

  const term = cleanStr(val !== undefined ? val : document.getElementById("db-search-input")?.value);
  const filterGroup = document.getElementById("db-group-select-filter")?.value || "ALL";

  if (state.isRestructureMode) {
    renderRestructureBoard(term);
  }

  const filtered = state.members.filter(a => {
    const matchesGroup =
      filterGroup === "ALL" ||
      (filterGroup === "Visitante" && isVisitor(a)) ||
      (filterGroup === "Menor" && a.role === "Menor") ||
      (!isVisitor(a) && a.group === filterGroup);

    const matchesSearch =
      !term ||
      cleanStr(a.name).includes(term) ||
      cleanStr(a.shortName).includes(term) ||
      cleanStr(a.family).includes(term) ||
      cleanStr(a.visitorNote).includes(term) ||
      cleanStr(a.id).includes(term);

    return matchesGroup && matchesSearch;
  });

  // Ordenar por columna seleccionada
  const sortField = state.dbSortField || "name";
  const mult = state.dbSortDir === "desc" ? -1 : 1;
  filtered.sort((a, b) => {
    const getVal = (m) => {
      if (sortField === "family") return isVisitor(m) ? (m.visitorNote || "zzz") : (m.family || "");
      return (m[sortField] || "").toString();
    };
    return getVal(a).localeCompare(getVal(b), "es", { sensitivity: "base" }) * mult;
  });
  updateSortIndicators();

  if (filtered.length === 0) {
    if (tbody) tbody.innerHTML = `<tr><td colspan="7" style="padding: 16px; text-align: center; color: #64748b;">Sin registros.</td></tr>`;
    if (cardsBox) cardsBox.innerHTML = `<div style="padding: 20px; text-align: center; color: #64748b; font-size: 12px;">Sin registros.</div>`;
    return;
  }

  const groupList = state.serviceGroups;

  filtered.forEach(a => {
    const vis = isVisitor(a);

    // Visitantes NUNCA muestran botones de grupo en Reestructuración
    const groupCellHtml = vis
      ? `<span style="font-size: 9.5px; color: #94a3b8; font-style: italic;">Sin grupo (Visitante)</span>`
      : state.isRestructureMode
        ? `<div style="display: flex; gap: 4px; flex-wrap: wrap; justify-content: center;">
            ${groupList.map(g => `
              <button onclick="quickChangeGroup('${a.id}', '${g.replace(/'/g, "\\'")}')" class="group-pill-btn ${a.group === g ? "active" : ""}">${getGroupShortLabel(g)}</button>
            `).join("")}
          </div>`
        : `<span style="font-weight: 700; color: ${getGroupColor(a.group).text};">${a.group}</span>`;

    if (tbody) {
      const tr = document.createElement("tr");
      tr.style.borderBottom = "1px solid #1e293b";
      tr.innerHTML = `
        <td style="padding: 8px 10px;">
          <div style="font-weight: 700; color: #fff;">${a.name}</div>
          <div style="font-size: 9px; color: #64748b;">${a.id}</div>
        </td>
        <td style="padding: 8px 10px; font-weight: 700; color: #a5b4fc;">${a.shortName || ""}</td>
        <td style="padding: 8px 10px; color: ${vis ? "#94a3b8" : "#e2e8f0"};">${vis ? (a.visitorNote || "—") : a.family}</td>
        <td style="padding: 8px 10px; text-align: center; color: #94a3b8;">${vis ? "—" : (a.familyRole || "Otro")}</td>
        <td style="padding: 8px 10px; text-align: center;">${groupCellHtml}</td>
        <td style="padding: 8px 10px; text-align: center;">
          <span style="font-size: 9px; padding: 2px 6px; border-radius: 4px; font-weight: 700; background-color: ${vis ? "#1e293b" : "#1e1b4b"}; color: ${vis ? "#cbd5e1" : "#a5b4fc"}; border: 1px solid ${vis ? "#475569" : "#3730a3"};">${a.role}</span>
        </td>
        <td style="padding: 8px 10px; text-align: right; white-space: nowrap;">
          <button onclick="editMemberModal('${a.id}')" class="btn btn-indigo" style="padding: 4px 8px; font-size: 10px;">✏️ Editar</button>
          <button onclick="deleteMemberDirect('${a.id}')" class="btn btn-rose" style="padding: 4px 8px; font-size: 10px;">🗑️</button>
        </td>
      `;
      tbody.appendChild(tr);
    }

    if (cardsBox) {
      const card = document.createElement("div");
      card.style.cssText = "background-color: #0f172a; border: 1px solid #1e293b; border-radius: 12px; padding: 10px; display: flex; flex-direction: column; gap: 8px;";
      const metaLine = vis
        ? `👤 Visitante${a.visitorNote ? " • " + a.visitorNote : ""}`
        : `🏠 ${a.family} (${a.familyRole || "Otro"}) • <span style="color: #38bdf8; font-weight: 800;">${a.group}</span> • <span style="color: #a5b4fc; font-weight: 800;">${a.role}</span>`;

      card.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
          <div style="min-width: 0; flex: 1;">
            <div style="font-size: 13px; font-weight: 800; color: #fff;">${a.shortName || a.name}</div>
            <div style="font-size: 10.5px; color: #94a3b8;">${a.name}</div>
            <div style="font-size: 10px; color: #cbd5e1; margin-top: 2px;">${metaLine}</div>
          </div>
          <div style="display: flex; gap: 5px; flex-shrink: 0;">
            <button onclick="editMemberModal('${a.id}')" class="btn btn-indigo" style="padding: 6px 10px; font-size: 11px;">✏️ Editar</button>
          </div>
        </div>
        ${state.isRestructureMode && !vis ? `
          <div style="padding-top: 6px; border-top: 1px solid #1e293b; display: flex; align-items: center; justify-content: space-between; gap: 6px;">
            <span style="font-size: 10px; color: #fbbf24; font-weight: 700;">Grupo:</span>
            ${groupCellHtml}
          </div>
        ` : ""}
      `;
      cardsBox.appendChild(card);
    }
  });
}
