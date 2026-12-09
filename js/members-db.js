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
} from "./state.js?v=20261209a";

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
    inPalmas: !!prev?.inPalmas,
    lapChildren: Array.isArray(prev?.lapChildren) ? prev.lapChildren : [],
    lapOf: prev?.lapOf || null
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

let selectedRestructureMemberId = null;
let expandedHogarId = null;

function getFamilyRoleOrder(fr) {
  const r = (fr || "").toLowerCase();
  if (r === "padre" || r === "esposo") return 1;
  if (r === "madre" || r === "esposa") return 2;
  if (r === "hijo" || r === "hija") return 3;
  if (r === "soltero/a") return 4;
  return 5;
}

function setRestructureSort(field) {
  if (state.dbSortField === field) {
    state.dbSortDir = state.dbSortDir === "asc" ? "desc" : "asc";
  } else {
    state.dbSortField = field;
    state.dbSortDir = "asc";
  }
  const sel = document.getElementById("db-sort-select");
  if (sel && [...sel.options].some(o => o.value === field)) sel.value = field;
  updateSortIndicators();
  renderRestructureBoard(cleanStr(document.getElementById("db-search-input")?.value));
}

function getRestructureRoleRank(m) {
  const r = (m.role || "").toUpperCase();
  if (r.includes("ANC")) return 1;
  if (r.includes("SM")) return 2;
  if (r.includes("PR")) return 3;
  if (r === "PUB") return 4;
  if (r === "PNB") return 5;
  if (r === "MENOR") return 6;
  return 7;
}

// ==========================================
// GESTIÓN COMPLETA DE HOGARES / FAMILIAS
// ==========================================
export function openManageHogaresModal() {
  expandedHogarId = null;
  const inp = document.getElementById("new-hogar-name-input");
  const search = document.getElementById("manage-hogares-search");
  if (inp) inp.value = "";
  if (search) search.value = "";
  renderManageHogaresList("");
  document.getElementById("modal-manage-hogares")?.classList.remove("hidden");
}

export function renderManageHogaresList(val) {
  const box = document.getElementById("manage-hogares-list");
  if (!box) return;
  box.innerHTML = "";

  const term = cleanStr(val !== undefined ? val : document.getElementById("manage-hogares-search")?.value);
  const hogaresList = state.hogares
    .filter(h => h.group !== "Visitante")
    .filter(h => {
      if (!term) return true;
      const inName = cleanStr(h.name).includes(term) || cleanStr(h.id).includes(term);
      const inMembers = state.members.some(m => m.hogarId === h.id && (cleanStr(m.name).includes(term) || cleanStr(m.shortName).includes(term)));
      return inName || inMembers;
    })
    .sort((a, b) => (a.name || "").localeCompare(b.name || "", "es", { sensitivity: "base" }));

  if (hogaresList.length === 0) {
    box.innerHTML = `<div style="padding: 18px; text-align: center; color: #64748b; font-size: 11.5px;">Sin familias que coincidan.</div>`;
    return;
  }

  hogaresList.forEach(h => {
    const famMembers = state.members.filter(m => !isVisitor(m) && m.hogarId === h.id);
    const isOpen = expandedHogarId === h.id;

    const card = document.createElement("div");
    card.style.cssText = `padding: 9px 10px; border-radius: 10px; background-color: #020617; border: 1px solid ${isOpen ? "#6366f1" : "#1e293b"}; display: flex; flex-direction: column; gap: 7px;`;

    const namesPreview = famMembers.length > 0
      ? famMembers.map(m => m.shortName || m.name).join(", ")
      : "(Sin integrantes asignados)";

    card.innerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap;">
        <div style="min-width: 0; flex: 1;">
          <div style="display: flex; align-items: center; gap: 6px;">
            <strong style="font-size: 12.5px; color: #fff;">🏠 ${h.name}</strong>
            <span style="font-size: 9.5px; padding: 1px 6px; border-radius: 999px; background-color: #1e293b; color: #a5b4fc; font-weight: 700;">${famMembers.length}</span>
          </div>
          <div style="font-size: 10px; color: #94a3b8; margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${namesPreview}</div>
        </div>
        <div style="display: flex; align-items: center; gap: 4px; flex-shrink: 0;">
          <button class="btn ${isOpen ? "btn-indigo" : "btn-teal"} btn-hogar-members" style="padding: 5px 8px; font-size: 10px;">👥 ${isOpen ? "Cerrar" : "Integrantes"}</button>
          <button class="btn btn-dark btn-hogar-rename" style="padding: 5px 7px; font-size: 10px;" title="Renombrar familia">✏️</button>
          <button class="btn btn-rose btn-hogar-del" style="padding: 5px 7px; font-size: 10px;" title="Eliminar familia">🗑️</button>
        </div>
      </div>
    `;

    card.querySelector(".btn-hogar-members").onclick = () => {
      expandedHogarId = isOpen ? null : h.id;
      renderManageHogaresList(term);
    };
    card.querySelector(".btn-hogar-rename").onclick = () => renameHogar(h.id);
    card.querySelector(".btn-hogar-del").onclick = () => deleteHogar(h.id);

    if (isOpen) {
      const editor = document.createElement("div");
      editor.style.cssText = "padding-top: 7px; border-top: 1px solid #1e293b; display: flex; flex-direction: column; gap: 6px;";

      // Integrantes actuales con botón quitar / cambiar rol familiar
      if (famMembers.length > 0) {
        famMembers.forEach(m => {
          const mRow = document.createElement("div");
          mRow.style.cssText = "display: flex; align-items: center; justify-content: space-between; gap: 6px; background-color: #0f172a; padding: 5px 8px; border-radius: 8px; font-size: 11px;";
          mRow.innerHTML = `
            <span style="color: #fff; font-weight: 700;">${m.shortName || m.name} <span style="color:#94a3b8; font-weight:400;">(${m.familyRole || "Otro"} • ${m.group})</span></span>
            <button class="btn btn-dark btn-detach" style="padding: 3px 7px; font-size: 9.5px; color: #fca5a5;">Sacar</button>
          `;
          mRow.querySelector(".btn-detach").onclick = () => detachMemberFromHogar(m.id);
          editor.appendChild(mRow);
        });
      }

      // Selector rápido para agregar otro hermano a esta familia
      const candidates = state.members
        .filter(m => !isVisitor(m) && m.hogarId !== h.id)
        .sort((a, b) => (a.shortName || a.name).localeCompare(b.shortName || b.name, "es"));

      const addRow = document.createElement("div");
      addRow.style.cssText = "display: flex; gap: 5px; align-items: center;";
      addRow.innerHTML = `
        <select class="sel-add-member-hogar" style="flex: 1; padding: 6px 8px; font-size: 11px; background-color: #0f172a; border: 1px solid #334155; border-radius: 8px; color: #fff; outline: none;">
          <option value="">+ Agregar integrante a esta familia...</option>
          ${candidates.map(c => `<option value="${c.id}">${c.shortName || c.name} (actual: ${c.family})</option>`).join("")}
        </select>
        <button class="btn btn-emerald btn-do-add-member" style="padding: 6px 9px; font-size: 10.5px;">+ Unir</button>
      `;
      addRow.querySelector(".btn-do-add-member").onclick = () => {
        const mid = addRow.querySelector(".sel-add-member-hogar").value;
        if (!mid) return;
        assignMemberToHogar(mid, h.id);
        renderManageHogaresList(term);
      };
      editor.appendChild(addRow);
      card.appendChild(editor);
    }

    box.appendChild(card);
  });
}

export function addHogar() {
  const inp = document.getElementById("new-hogar-name-input");
  const name = (inp?.value || "").trim();
  if (!name) return alert("Escribe el nombre del hogar o familia (ej: Pérez Martínez).");

  if (state.hogares.some(h => cleanStr(h.name) === cleanStr(name))) {
    return alert(`Ya existe una familia llamada "${name}".`);
  }

  const newId = "H" + String(Date.now()).slice(-4);
  state.hogares.push({
    id: newId,
    name,
    membersCount: 0,
    group: state.serviceGroups[0] || "Grupo 1"
  });

  if (inp) inp.value = "";
  Storage.saveMasterDirectory();
  populateHogarDropdown();
  expandedHogarId = newId;
  renderManageHogaresList();
  triggerRefreshUI();
  showToast(`🏠 Familia "${name}" creada. Ahora puedes unirle integrantes.`);
}

export function quickCreateHogarFromMemberForm() {
  const name = prompt("Nombre del nuevo Hogar / Familia (ej: Pérez Martínez):");
  if (!name || !name.trim()) return;
  const cleanName = name.trim();
  let existing = state.hogares.find(h => cleanStr(h.name) === cleanStr(cleanName));
  if (!existing) {
    existing = {
      id: "H" + String(Date.now()).slice(-4),
      name: cleanName,
      membersCount: 0,
      group: document.getElementById("form-member-group")?.value || state.serviceGroups[0] || "Grupo 1"
    };
    state.hogares.push(existing);
    Storage.saveMasterDirectory();
    populateHogarDropdown();
  }
  const sel = document.getElementById("form-member-hogar");
  if (sel) sel.value = existing.id;
  showToast(`🏠 Hogar "${existing.name}" seleccionado.`);
}

export function renameHogar(hogarId) {
  const h = state.hogares.find(x => x.id === hogarId);
  if (!h) return;
  const next = prompt(`Nuevo nombre para la familia "${h.name}":`, h.name);
  if (!next) return;
  const cleanNext = next.trim();
  if (!cleanNext || cleanNext === h.name) return;

  h.name = cleanNext;
  state.members.forEach(m => {
    if (m.hogarId === hogarId) m.family = cleanNext;
  });

  Storage.saveMasterDirectory();
  populateHogarDropdown();
  renderManageHogaresList();
  triggerRefreshUI();
  showToast(`✏️ Familia renombrada a "${cleanNext}".`);
}

export function assignMemberToHogar(memberId, hogarId) {
  const m = state.members.find(x => x.id === memberId);
  const h = state.hogares.find(x => x.id === hogarId);
  if (!m || !h) return;
  m.hogarId = h.id;
  m.family = h.name;
  Storage.saveMasterDirectory();
  triggerRefreshUI();
  showToast(`🏠 ${m.shortName || m.name} unido a Flia. ${h.name}`);
}

export function detachMemberFromHogar(memberId) {
  const m = state.members.find(x => x.id === memberId);
  if (!m) return;
  const parts = (m.name || "").trim().split(/\s+/);
  const soloName = parts.length > 1 ? parts[parts.length - 1] : (m.shortName || m.name);
  const newId = "H" + String(Date.now()).slice(-4);
  state.hogares.push({ id: newId, name: soloName, membersCount: 1, group: m.group || state.serviceGroups[0] || "Grupo 1" });
  m.hogarId = newId;
  m.family = soloName;
  Storage.saveMasterDirectory();
  populateHogarDropdown();
  renderManageHogaresList();
  triggerRefreshUI();
  showToast(`${m.shortName || m.name} separado en hogar propio (${soloName}).`);
}

export function deleteHogar(hogarId) {
  const h = state.hogares.find(x => x.id === hogarId);
  if (!h) return;
  const affected = state.members.filter(m => !isVisitor(m) && m.hogarId === hogarId);

  if (affected.length > 0) {
    const others = state.hogares.filter(x => x.id !== hogarId && x.group !== "Visitante");
    const targetName = prompt(
      `La familia "${h.name}" tiene ${affected.length} integrante(s).\n\n` +
      `Escribe el nombre de otra familia existente para moverlos allí, o escribe "INDIVIDUAL" para dejarlos sin agrupar:`,
      others[0]?.name || "INDIVIDUAL"
    );
    if (!targetName) return;
    if (cleanStr(targetName) === "individual") {
      affected.forEach((m, idx) => {
        const nid = "H" + String(Date.now() + idx).slice(-4);
        const sName = (m.shortName || m.name).split(/\s+/).slice(-1)[0] || m.name;
        state.hogares.push({ id: nid, name: sName, membersCount: 1, group: m.group || "Grupo 1" });
        m.hogarId = nid;
        m.family = sName;
      });
    } else {
      const target = others.find(x => cleanStr(x.name) === cleanStr(targetName));
      if (!target) return alert(`No se encontró una familia llamada "${targetName}".`);
      affected.forEach(m => { m.hogarId = target.id; m.family = target.name; });
    }
  } else {
    if (!confirm(`¿Eliminar la familia "${h.name}"?`)) return;
  }

  state.hogares = state.hogares.filter(x => x.id !== hogarId);
  if (expandedHogarId === hogarId) expandedHogarId = null;
  Storage.saveMasterDirectory();
  populateHogarDropdown();
  renderManageHogaresList();
  triggerRefreshUI();
  showToast(`🗑️ Familia "${h.name}" eliminada.`);
}

export function toggleRestructureMode() {
  state.isRestructureMode = !state.isRestructureMode;
  selectedRestructureMemberId = null;
  document.body.classList.toggle("restructure-board-active", state.isRestructureMode);
  const btn = document.getElementById("btn-toggle-restructure");
  const banner = document.getElementById("restructure-mode-banner");
  const board = document.getElementById("db-restructure-board");
  const moveBar = document.getElementById("restructure-move-bar");
  if (btn) {
    btn.className = state.isRestructureMode ? "btn btn-amber-active" : "btn btn-amber";
    btn.innerText = state.isRestructureMode ? "✓ Terminar Reestructuración" : "⚡ Reestructurar Grupos";
  }
  if (banner) banner.classList.toggle("hidden", !state.isRestructureMode);
  if (board) board.classList.toggle("hidden", !state.isRestructureMode);
  if (moveBar) moveBar.classList.add("hidden");
  renderDBTable();
}

function splitNameForBoard(m) {
  const first = (m.shortName || m.name || "").trim().split(/\s+/)[0] || "";
  const apellido = (m.family && m.family !== "General")
    ? m.family
    : ((m.name || "").trim().split(/\s+/).slice(1).join(" ") || "");
  return { apellido, first };
}

function isHeadOfHouse(m) {
  const fr = (m.familyRole || "").toLowerCase();
  return fr === "padre" || fr === "esposo" || fr === "soltero/a" || fr === "otro";
}

function getMemberIconHtml(m) {
  const r = (m.role || "").toUpperCase();
  if (r.includes("ANC")) return `<span style="color:#1e3a8a; font-size:13px;" title="Anciano">👤</span>`;
  if (r.includes("SM")) return `<span style="color:#2563eb; font-size:13px;" title="Siervo Ministerial">👤</span>`;
  if (r === "PNB" || r === "MENOR") return `<span style="color:#60a5fa; font-size:12px; opacity:0.8;" title="${m.role}">⛿</span>`;
  const fr = (m.familyRole || "").toLowerCase();
  const isFem = fr === "madre" || fr === "esposa" || fr === "hija";
  return `<span style="color:${isFem ? "#ec4899" : "#3b82f6"}; font-size:13px;" title="${m.role}">👤</span>`;
}

function getShortRoleTag(m) {
  const r = (m.role || "").toUpperCase();
  if (r.includes("PR")) return "PR";
  if (r.includes("SM")) return "SM";
  if (r.includes("ANC")) return "ANC";
  if (r === "PNB") return "PNB";
  if (r === "MENOR") return "Men";
  return "";
}

function renderRestructureMoveBar() {
  const bar = document.getElementById("restructure-move-bar");
  if (!bar) return;

  if (!selectedRestructureMemberId || !state.isRestructureMode) {
    bar.classList.add("hidden");
    bar.innerHTML = "";
    return;
  }

  const m = state.members.find(x => x.id === selectedRestructureMemberId);
  if (!m) {
    selectedRestructureMemberId = null;
    bar.classList.add("hidden");
    return;
  }

  const applyFam = document.getElementById("restructure-apply-family")?.checked;
  const famCount = (applyFam && m.hogarId)
    ? state.members.filter(p => p.hogarId === m.hogarId && !isVisitor(p)).length
    : 1;

  bar.classList.remove("hidden");
  bar.innerHTML = `
    <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
      <strong>🖐️ Moviendo a ${m.shortName || m.name}${famCount > 1 ? ` (+ familia: ${famCount})` : ""}:</strong>
      <span style="font-size: 10.5px; color: #bfdbfe;">Toca una columna o elige destino:</span>
    </div>
    <div style="display: flex; align-items: center; gap: 4px; flex-wrap: wrap;">
      <button class="btn btn-dark btn-move-dest" data-dest="No asignado" style="padding: 4px 8px; font-size: 10px;">No asignado</button>
      ${state.serviceGroups.map(g => {
        const isCurr = m.group === g;
        return `<button class="btn ${isCurr ? "btn-indigo" : "btn-emerald"} btn-move-dest" data-dest="${g.replace(/"/g, "&quot;")}" style="padding: 4px 8px; font-size: 10px; ${isCurr ? "opacity:0.6;" : ""}">${getGroupShortLabel(g)}</button>`;
      }).join("")}
      <button class="btn btn-amber btn-move-edit" style="padding: 4px 8px; font-size: 10px;">✏️ Editar</button>
      <button class="btn btn-rose btn-move-cancel" style="padding: 4px 8px; font-size: 10px;">✕</button>
    </div>
  `;

  bar.querySelectorAll(".btn-move-dest").forEach(btn => {
    btn.onclick = () => {
      const dest = btn.dataset.dest;
      selectedRestructureMemberId = null;
      quickChangeGroup(m.id, dest);
    };
  });
  bar.querySelector(".btn-move-edit").onclick = () => {
    const idToEdit = m.id;
    selectedRestructureMemberId = null;
    editMemberModal(idToEdit);
  };
  bar.querySelector(".btn-move-cancel").onclick = () => {
    selectedRestructureMemberId = null;
    renderRestructureBoard(cleanStr(document.getElementById("db-search-input")?.value));
  };
}

export function renderRestructureBoard(term = "") {
  const board = document.getElementById("db-restructure-board");
  if (!board) return;
  board.innerHTML = "";
  renderRestructureMoveBar();

  const groups = state.serviceGroups;
  const allColumns = [
    { key: "No asignado", label: "No asignado", isUnassigned: true },
    ...groups.map(g => ({ key: g, label: g, isUnassigned: false }))
  ];

  allColumns.forEach(colDef => {
    const colMembers = state.members.filter(m => {
      if (isVisitor(m)) return false;
      const inThisCol = colDef.isUnassigned
        ? (!m.group || m.group === "No asignado" || !groups.includes(m.group))
        : (m.group === colDef.key);
      if (!inThisCol) return false;
      if (!term) return true;
      return (
        cleanStr(m.name).includes(term) ||
        cleanStr(m.shortName).includes(term) ||
        cleanStr(m.family).includes(term)
      );
    });

    // Orden dinámico sincronizado con el selector de DB y encabezados (Hogar/Familia, Apellido, Nombre, Rol)
    const activeField = state.dbSortField || "family";
    const dirMult = state.dbSortDir === "desc" ? -1 : 1;
    colMembers.sort((a, b) => {
      const sa = splitNameForBoard(a);
      const sb = splitNameForBoard(b);
      if (activeField === "family") {
        const famDiff = (a.family || "").localeCompare(b.family || "", "es", { sensitivity: "base" }) * dirMult;
        if (famDiff !== 0) return famDiff;
        const hidDiff = (a.hogarId || "").localeCompare(b.hogarId || "");
        if (hidDiff !== 0) return hidDiff;
        const frDiff = getFamilyRoleOrder(a.familyRole) - getFamilyRoleOrder(b.familyRole);
        if (frDiff !== 0) return frDiff;
        return sa.first.localeCompare(sb.first, "es", { sensitivity: "base" });
      }
      if (activeField === "first" || activeField === "shortName" || activeField === "name") {
        const d = sa.first.localeCompare(sb.first, "es", { sensitivity: "base" }) * dirMult;
        if (d !== 0) return d;
        return sa.apellido.localeCompare(sb.apellido, "es", { sensitivity: "base" });
      }
      if (activeField === "familyRole") {
        const d = (getFamilyRoleOrder(a.familyRole) - getFamilyRoleOrder(b.familyRole)) * dirMult;
        if (d !== 0) return d;
        return sa.apellido.localeCompare(sb.apellido, "es", { sensitivity: "base" });
      }
      if (activeField === "role") {
        const d = (getRestructureRoleRank(a) - getRestructureRoleRank(b)) * dirMult;
        if (d !== 0) return d;
        return sa.apellido.localeCompare(sb.apellido, "es", { sensitivity: "base" });
      }
      if (activeField === "roleTag") {
        const ta = getShortRoleTag(a) || "zzz";
        const tb = getShortRoleTag(b) || "zzz";
        const d = ta.localeCompare(tb, "es", { sensitivity: "base" }) * dirMult;
        if (d !== 0) return d;
        return sa.apellido.localeCompare(sb.apellido, "es", { sensitivity: "base" });
      }
      // Por defecto: Apellido -> Primer nom
      const apDiff = sa.apellido.localeCompare(sb.apellido, "es", { sensitivity: "base" }) * dirMult;
      if (apDiff !== 0) return apDiff;
      return sa.first.localeCompare(sb.first, "es", { sensitivity: "base" }) * dirMult;
    });

    const col = document.createElement("div");
    col.className = `restructure-col ${colDef.isUnassigned ? "col-unassigned" : ""} ${selectedRestructureMemberId ? "drop-ready" : ""}`;
    if (!colDef.isUnassigned) {
      col.style.borderColor = getGroupColor(colDef.key).border;
    }

    // Drag & Drop entre columnas (PC)
    col.addEventListener("dragover", (e) => {
      e.preventDefault();
      col.classList.add("drag-over");
    });
    col.addEventListener("dragleave", () => col.classList.remove("drag-over"));
    col.addEventListener("drop", (e) => {
      e.preventDefault();
      col.classList.remove("drag-over");
      const draggedId = e.dataTransfer?.getData("text/plain");
      if (draggedId) {
        selectedRestructureMemberId = null;
        quickChangeGroup(draggedId, colDef.key);
      }
    });

    // Header de la columna (tocar header mueve al integrante seleccionado)
    const header = document.createElement("div");
    header.className = "restructure-col-header";
    header.innerHTML = `
      <div style="min-width: 0; flex: 1; display: flex; align-items: center; gap: 5px;">
        <span style="font-size: 12px; font-weight: 800; color: #0f172a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${colDef.label}</span>
        <span style="font-size: 10px; font-weight: 800; color: #475569; background-color: #cbd5e1; padding: 1px 6px; border-radius: 999px;">${colMembers.length}</span>
      </div>
      ${!colDef.isUnassigned ? `
        <div style="display: flex; gap: 3px; flex-shrink: 0;">
          <button class="btn-col-rename" style="background: #fff; border: 1px solid #94a3b8; border-radius: 5px; padding: 2px 5px; font-size: 10px; cursor: pointer;" title="Renombrar grupo">✏️</button>
          ${groups.length > 1 ? `<button class="btn-col-del" style="background: #fee2e2; border: 1px solid #f87171; border-radius: 5px; padding: 2px 5px; font-size: 10px; cursor: pointer;" title="Quitar grupo">🗑️</button>` : ""}
        </div>
      ` : ""}
    `;
    header.onclick = (e) => {
      if (e.target.closest("button")) return;
      if (selectedRestructureMemberId) {
        const idToMove = selectedRestructureMemberId;
        selectedRestructureMemberId = null;
        quickChangeGroup(idToMove, colDef.key);
      }
    };
    if (!colDef.isUnassigned) {
      header.querySelector(".btn-col-rename").onclick = (e) => { e.stopPropagation(); renameServiceGroup(colDef.key); };
      const delBtn = header.querySelector(".btn-col-del");
      if (delBtn) delBtn.onclick = (e) => { e.stopPropagation(); removeServiceGroup(colDef.key); };
    }
    col.appendChild(header);

    // Sub-encabezado tabular clicable para ordenar: Apellido | Nombre | 🏠 (Hogar) | 👤 | Rol
    const f = state.dbSortField || "family";
    const arrow = (colKey) => f === colKey ? (state.dbSortDir === "asc" ? " ▲" : " ▼") : "";
    const subhead = document.createElement("div");
    subhead.className = "restructure-col-subhead";
    subhead.innerHTML = `
      <span data-rsort="apellido" style="cursor:pointer; user-select:none; color:${f === "apellido" ? "#1d4ed8" : "#475569"};" title="Ordenar por Apellido">Apellido${arrow("apellido")}</span>
      <span data-rsort="shortName" style="cursor:pointer; user-select:none; color:${(f === "shortName" || f === "name" || f === "first") ? "#1d4ed8" : "#475569"};" title="Ordenar por Primer nombre">Nombre${arrow(f === "name" ? "name" : "shortName")}</span>
      <span data-rsort="family" style="text-align:center; cursor:pointer; user-select:none; color:${f === "family" ? "#1d4ed8" : "#475569"};" title="Agrupar por Hogar / Familia">🏠</span>
      <span data-rsort="role" style="text-align:center; cursor:pointer; user-select:none; color:${f === "role" ? "#1d4ed8" : "#475569"};" title="Ordenar por Privilegio">👤</span>
      <span data-rsort="roleTag" style="text-align:center; cursor:pointer; user-select:none; color:${f === "roleTag" ? "#1d4ed8" : "#475569"};" title="Ordenar por Rol (PR, SM, ANC)">Rol${arrow("roleTag")}</span>
    `;
    subhead.querySelectorAll("[data-rsort]").forEach(el => {
      el.onclick = (e) => {
        e.stopPropagation();
        setRestructureSort(el.dataset.rsort);
      };
    });
    col.appendChild(subhead);

    // Filas compactas de integrantes
    const body = document.createElement("div");
    body.className = "restructure-col-body no-scrollbar";
    body.onclick = (e) => {
      if (e.target === body && selectedRestructureMemberId) {
        const idToMove = selectedRestructureMemberId;
        selectedRestructureMemberId = null;
        quickChangeGroup(idToMove, colDef.key);
      }
    };

    let prevHogarId = null;
    colMembers.forEach(m => {
      const { apellido, first } = splitNameForBoard(m);
      const isElder = (m.role || "").toUpperCase().includes("ANC");
      const isSelected = selectedRestructureMemberId === m.id;
      const roleTag = getShortRoleTag(m);

      const row = document.createElement("div");
      row.className = `restructure-row ${isElder ? "row-elder" : ""} ${isSelected ? "row-selected" : ""}`;
      if (activeField === "family" && prevHogarId && prevHogarId !== m.hogarId) {
        row.style.borderTop = "2px solid #94a3b8";
      }
      prevHogarId = m.hogarId;
      row.draggable = true;
      row.addEventListener("dragstart", (e) => {
        e.dataTransfer?.setData("text/plain", m.id);
        row.style.opacity = "0.45";
      });
      row.addEventListener("dragend", () => { row.style.opacity = "1"; });

      row.onclick = (e) => {
        e.stopPropagation();
        if (selectedRestructureMemberId && selectedRestructureMemberId !== m.id && m.group !== state.members.find(x => x.id === selectedRestructureMemberId)?.group) {
          // Si ya había alguien seleccionado de OTRO grupo y tocas esta columna, moverlo aquí
          const idToMove = selectedRestructureMemberId;
          selectedRestructureMemberId = null;
          quickChangeGroup(idToMove, colDef.key);
          return;
        }
        selectedRestructureMemberId = isSelected ? null : m.id;
        renderRestructureBoard(term);
      };

      row.innerHTML = `
        <span class="restructure-cell-trunc" title="${m.name}">${apellido}</span>
        <span class="restructure-cell-trunc" title="${m.shortName || m.name}">${first}</span>
        <span style="text-align:center; font-size:11px; color:#64748b;">${isHeadOfHouse(m) ? "🏠" : ""}</span>
        <span style="text-align:center;">${getMemberIconHtml(m)}</span>
        <span style="text-align:center; font-size:9.5px; font-weight:800; color:#334155;">${roleTag}</span>
      `;
      body.appendChild(row);
    });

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
