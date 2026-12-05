// Base de Datos, Edición Inteligente (Publicadores vs. Visitantes) y Reestructuración de Grupos
import {
  state,
  Storage,
  cleanStr,
  isVisitor,
  showToast,
  triggerRefreshUI
} from "./state.js";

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
  const btn = document.getElementById("btn-toggle-restructure");
  const banner = document.getElementById("restructure-mode-banner");
  if (btn) {
    btn.className = state.isRestructureMode ? "btn btn-amber-active" : "btn btn-amber";
    btn.innerText = state.isRestructureMode ? "✓ Terminar Reestructuración" : "⚡ Reestructurar Grupos";
  }
  if (banner) banner.classList.toggle("hidden", !state.isRestructureMode);
  renderDBTable();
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

  const groupList = ["Grupo 1", "Grupo 2", "Grupo 3", "Grupo 4", "Grupo 5"];

  filtered.forEach(a => {
    const vis = isVisitor(a);

    // Visitantes NUNCA muestran botones G1-G5 en Reestructuración
    const groupCellHtml = vis
      ? `<span style="font-size: 9.5px; color: #94a3b8; font-style: italic;">Sin grupo (Visitante)</span>`
      : state.isRestructureMode
        ? `<div style="display: flex; gap: 4px; flex-wrap: wrap; justify-content: center;">
            ${groupList.map((g, i) => `
              <button onclick="quickChangeGroup('${a.id}', '${g}')" class="group-pill-btn ${a.group === g ? "active" : ""}">G${i + 1}</button>
            `).join("")}
          </div>`
        : `<span style="font-weight: 700; color: #38bdf8;">${a.group}</span>`;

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
