// Mapa del Salón, bandeja Por Ubicar, arrastre táctil nativo para tablet y zonas configurables
import {
  state,
  getGroupColor,
  cleanStr,
  isTouchDevice,
  isVisitor,
  formatSeatShort,
  showToast,
  triggerRefreshUI
} from "./state.js?v=20261209a";

let dragState = null;
let suppressNextChairClick = false;
let dragListenersBound = false;

function cleanupDrag() {
  if (!dragState) return;
  if (dragState.ghostEl) dragState.ghostEl.remove();
  if (dragState.hoveredSeatEl) dragState.hoveredSeatEl.classList.remove("chair-drop-target");
  document.body.style.userSelect = "";
  dragState = null;
}

function activateDragVisual(clientX, clientY) {
  if (!dragState || dragState.active) return;
  const m = state.members.find(x => x.id === dragState.memberId);
  if (!m) { cleanupDrag(); return; }

  dragState.active = true;
  suppressNextChairClick = true;
  if (navigator.vibrate) navigator.vibrate(15);
  document.body.style.userSelect = "none";

  const ghost = document.createElement("div");
  ghost.className = "drag-ghost";
  ghost.innerText = `🖐️ ${m.shortName || m.name}`;
  ghost.style.left = `${clientX}px`;
  ghost.style.top = `${clientY}px`;
  document.body.appendChild(ghost);
  dragState.ghostEl = ghost;
}

function updateDragPosition(clientX, clientY) {
  if (!dragState) return;
  const dist = Math.hypot(clientX - dragState.startX, clientY - dragState.startY);
  if (!dragState.active && dist > 7) {
    activateDragVisual(clientX, clientY);
  }
  if (!dragState || !dragState.active) return;

  if (dragState.ghostEl) {
    dragState.ghostEl.style.left = `${clientX}px`;
    dragState.ghostEl.style.top = `${clientY}px`;
  }

  const under = document.elementFromPoint(clientX, clientY);
  const seatEl = under ? under.closest(".chair-seat[data-seat-id]") : null;

  if (dragState.hoveredSeatEl && dragState.hoveredSeatEl !== seatEl) {
    dragState.hoveredSeatEl.classList.remove("chair-drop-target");
  }
  if (seatEl && seatEl.dataset.seatId !== dragState.sourceSeatId) {
    seatEl.classList.add("chair-drop-target");
    dragState.hoveredSeatEl = seatEl;
  } else {
    dragState.hoveredSeatEl = null;
  }
}

function finishDrag(clientX, clientY) {
  if (!dragState) return;
  const wasActive = dragState.active;
  const memberId = dragState.memberId;
  const sourceSeatId = dragState.sourceSeatId;

  let targetEl = dragState.hoveredSeatEl;
  if (wasActive && !targetEl && clientX !== undefined && clientY !== undefined) {
    const under = document.elementFromPoint(clientX, clientY);
    const found = under ? under.closest(".chair-seat[data-seat-id]") : null;
    if (found && found.dataset.seatId !== sourceSeatId) targetEl = found;
  }

  cleanupDrag();

  if (wasActive) {
    if (targetEl && targetEl.dataset.seatId) {
      placeOrSwapMemberInSeat(memberId, targetEl.dataset.seatId, targetEl.dataset.seatType || "main");
    }
    setTimeout(() => { suppressNextChairClick = false; }, 160);
  }
}

export function bindGlobalDragListeners() {
  if (dragListenersBound) return;
  dragListenersBound = true;

  // Eventos TÁCTILES nativos (evitan pull-to-refresh y permiten scroll horizontal en la bandeja Por Ubicar)
  window.addEventListener("touchmove", (e) => {
    if (!dragState || dragState.mode !== "touch") return;
    if (e.touches.length !== 1) { cleanupDrag(); return; }
    const t = e.touches[0];

    if (dragState.isChip && !dragState.active) {
      const dx = t.clientX - dragState.startX;
      const dy = t.clientY - dragState.startY;
      // Si el usuario desliza de lado en la bandeja, dejar hacer scroll normal para ver todos los nombres
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        cleanupDrag();
        return;
      }
      // Solo activar arrastre de chip si hala hacia abajo (hacia el mapa de sillas)
      if (dy > 12 && dy > Math.abs(dx)) {
        if (e.cancelable) e.preventDefault();
        activateDragVisual(t.clientX, t.clientY);
      }
      return;
    }

    // En sillas ocupadas o cuando el arrastre ya inició: bloquear scroll y mover
    if (e.cancelable) e.preventDefault();
    updateDragPosition(t.clientX, t.clientY);
  }, { passive: false });

  window.addEventListener("touchend", (e) => {
    if (!dragState || dragState.mode !== "touch") return;
    const t = e.changedTouches[0];
    if (dragState.active && e.cancelable) e.preventDefault();
    finishDrag(t?.clientX, t?.clientY);
  }, { passive: false });

  window.addEventListener("touchcancel", () => {
    if (dragState && dragState.mode === "touch") {
      cleanupDrag();
      suppressNextChairClick = false;
    }
  });

  // Eventos de MOUSE para PC
  window.addEventListener("mousemove", (e) => {
    if (!dragState || dragState.mode !== "mouse") return;
    updateDragPosition(e.clientX, e.clientY);
  });

  window.addEventListener("mouseup", (e) => {
    if (!dragState || dragState.mode !== "mouse") return;
    finishDrag(e.clientX, e.clientY);
  });
}

function attachDragHandlers(el, memberId, sourceSeatId, isChip = false) {
  el.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    e.stopPropagation();
  });

  el.addEventListener("touchstart", (e) => {
    if (state.isDesignModeActive) return;
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    cleanupDrag();
    dragState = {
      mode: "touch",
      isChip: !!isChip,
      memberId,
      sourceSeatId: sourceSeatId || null,
      startX: t.clientX,
      startY: t.clientY,
      active: false,
      ghostEl: null,
      hoveredSeatEl: null
    };
  }, { passive: true });

  el.addEventListener("mousedown", (e) => {
    if (state.isDesignModeActive) return;
    if (e.button !== 0) return;
    cleanupDrag();
    dragState = {
      mode: "mouse",
      isChip: !!isChip,
      memberId,
      sourceSeatId: sourceSeatId || null,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      ghostEl: null,
      hoveredSeatEl: null
    };
  });
}

export function startPlacementMode(memberId, switchToHall) {
  if (state.placementMemberId === memberId) {
    cancelPlacementMode();
    return;
  }
  const m = state.members.find(x => x.id === memberId);
  if (!m) return;

  state.placementMemberId = memberId;
  document.body.classList.add("placement-active");
  const banner = document.getElementById("move-mode-banner");
  const txt = document.getElementById("move-mode-text");
  if (txt) txt.innerText = `🖐️ Toca una silla para ubicar a ${m.shortName || m.name}`;
  if (banner) banner.classList.remove("hidden");

  if (switchToHall && window.innerWidth < 900 && window.switchMobileView) {
    window.switchMobileView("hall");
  }
  renderHall();
  renderUnseatedTray();
}

export function cancelPlacementMode() {
  state.placementMemberId = null;
  document.body.classList.remove("placement-active");
  const banner = document.getElementById("move-mode-banner");
  if (banner) banner.classList.add("hidden");
  renderHall();
  renderUnseatedTray();
}

export function toggleQuickMoveMode() {
  state.isQuickMoveMode = !state.isQuickMoveMode;
  document.body.classList.toggle("quick-move-mode", state.isQuickMoveMode);
  const btn = document.getElementById("btn-quick-move-mode");
  if (btn) {
    btn.className = state.isQuickMoveMode ? "btn btn-amber-active" : "btn btn-dark";
    btn.innerText = state.isQuickMoveMode ? "✓ Moviendo" : "🖐️ Mover";
  }
  if (!state.isQuickMoveMode) cancelPlacementMode();
  else showToast("Modo Mover ACTIVO: toca una persona y luego la silla destino, o arrastra con el dedo");
}

export function placeOrSwapMemberInSeat(memberId, targetSeatId, targetSeatType) {
  const movingPerson = state.members.find(m => m.id === memberId);
  if (!movingPerson) return;

  const prevSeatId = movingPerson.seatId;
  const prevLocation = movingPerson.location;
  if (prevSeatId === targetSeatId) return;

  const existingOccupant = state.members.find(m => m.seatId === targetSeatId && m.id !== memberId);
  if (existingOccupant) {
    if (prevSeatId) {
      existingOccupant.seatId = prevSeatId;
      existingOccupant.location = prevLocation || "main";
      showToast(`🔄 ${movingPerson.shortName || movingPerson.name} ↔ ${existingOccupant.shortName || existingOccupant.name}`);
    } else {
      existingOccupant.seatId = null;
      existingOccupant.location = existingOccupant.location || "main";
      showToast(`🪑 ${movingPerson.shortName || movingPerson.name} → ${formatSeatShort(targetSeatId)}`);
    }
  } else {
    showToast(`🪑 ${movingPerson.shortName || movingPerson.name} → ${formatSeatShort(targetSeatId)}`);
  }

  movingPerson.location = targetSeatType;
  movingPerson.seatId = targetSeatId;
  movingPerson.zoomConnId = null;

  // Si lleva niños registrados en brazos, actualizar también su ubicación de sala
  if (Array.isArray(movingPerson.lapChildren) && movingPerson.lapChildren.length > 0) {
    movingPerson.lapChildren.forEach(c => {
      if (c.memberId) {
        const cm = state.members.find(x => x.id === c.memberId);
        if (cm) cm.location = targetSeatType;
      }
    });
  }

  state.placementMemberId = null;
  document.body.classList.remove("placement-active");
  document.getElementById("move-mode-banner")?.classList.add("hidden");
  triggerRefreshUI();
}

export function toggleUnseatedTrayExpand() {
  state.isUnseatedTrayExpanded = !state.isUnseatedTrayExpanded;
  renderUnseatedTray();
}

export function renderUnseatedTray() {
  const wrap = document.getElementById("unseated-tray-wrap");
  const chipsBox = document.getElementById("unseated-tray-chips");
  const cntEl = document.getElementById("unseated-tray-count");
  const toggleBtn = document.getElementById("btn-toggle-unseated-expand");
  const badgeHall = document.getElementById("badge-unseated-hall");
  if (!wrap || !chipsBox) return;

  const unseated = state.members.filter(m => m.location && m.location !== "zoom" && !m.seatId && !m.lapOf);
  if (cntEl) cntEl.innerText = unseated.length;
  wrap.classList.toggle("expanded", !!state.isUnseatedTrayExpanded);
  if (toggleBtn) {
    toggleBtn.innerText = state.isUnseatedTrayExpanded ? "▲ Compactar" : `▼ Ver todos (${unseated.length})`;
  }

  if (badgeHall) {
    if (unseated.length > 0) {
      badgeHall.innerText = unseated.length;
      badgeHall.classList.remove("hidden");
    } else {
      badgeHall.classList.add("hidden");
    }
  }

  if (unseated.length === 0) {
    wrap.classList.add("hidden");
    chipsBox.innerHTML = "";
    return;
  }

  wrap.classList.remove("hidden");
  chipsBox.innerHTML = "";

  unseated.forEach(m => {
    const c = getGroupColor(m.group);
    const chip = document.createElement("div");
    chip.className = `unseated-chip ${state.placementMemberId === m.id ? "selected" : ""}`;
    chip.innerHTML = `
      <span style="width: 8px; height: 8px; border-radius: 50%; background-color: ${c.bg}; border: 1px solid ${c.border}; display: inline-block;"></span>
      <span>${m.shortName || m.name}</span>
    `;
    chip.onclick = (e) => {
      e.stopPropagation();
      if (suppressNextChairClick) return;
      startPlacementMode(m.id, false);
    };
    attachDragHandlers(chip, m.id, null, true);
    chipsBox.appendChild(chip);
  });
}

export function renderHall() {
  const leftBox = document.getElementById("grid-hall-left");
  const rightBox = document.getElementById("grid-hall-right");
  if (!leftBox || !rightBox) return;
  leftBox.innerHTML = "";
  rightBox.innerHTML = "";

  state.hallLayout.rows.forEach((row, rIdx) => {
    const rNum = rIdx + 1;

    const rowL = document.createElement("div");
    rowL.style.cssText = "display: flex; align-items: center; gap: 6px;";

    const spanL = document.createElement("span");
    spanL.style.cssText = "width: 18px; font-size: 10.5px; font-weight: 900; color: #64748b; text-align: right;";
    spanL.innerText = `F${rNum}`;
    rowL.appendChild(spanL);

    if (state.isDesignModeActive) {
      const btnAddL = document.createElement("button");
      btnAddL.className = "btn btn-emerald";
      btnAddL.style.cssText = "padding: 2px 6px; font-size: 9.5px;";
      btnAddL.innerText = "+";
      btnAddL.onclick = () => addChairToRow(rIdx, "L");
      rowL.appendChild(btnAddL);

      if (row.left > 1) {
        const btnSubL = document.createElement("button");
        btnSubL.className = "btn btn-rose";
        btnSubL.style.cssText = "padding: 2px 6px; font-size: 9.5px;";
        btnSubL.innerText = "-";
        btnSubL.onclick = () => removeChairFromRow(rIdx, "L");
        rowL.appendChild(btnSubL);
      }
    }

    for (let s = 1; s <= row.left; s++) {
      const sid = `MAIN-L-R${rNum}-S${s}`;
      const isDis = (row.disabled || []).includes(sid);
      rowL.appendChild(createChair(sid, `I${s}`, "main", isDis));
    }
    leftBox.appendChild(rowL);

    const rowR = document.createElement("div");
    rowR.style.cssText = "display: flex; align-items: center; gap: 6px;";

    for (let s = 1; s <= row.right; s++) {
      const sid = `MAIN-R-R${rNum}-S${s}`;
      const isDis = (row.disabled || []).includes(sid);
      rowR.appendChild(createChair(sid, `D${s}`, "main", isDis));
    }

    if (state.isDesignModeActive) {
      const btnAddR = document.createElement("button");
      btnAddR.className = "btn btn-emerald";
      btnAddR.style.cssText = "padding: 2px 6px; font-size: 9.5px;";
      btnAddR.innerText = "+";
      btnAddR.onclick = () => addChairToRow(rIdx, "R");
      rowR.appendChild(btnAddR);

      if (row.right > 1) {
        const btnSubR = document.createElement("button");
        btnSubR.className = "btn btn-rose";
        btnSubR.style.cssText = "padding: 2px 6px; font-size: 9.5px;";
        btnSubR.innerText = "-";
        btnSubR.onclick = () => removeChairFromRow(rIdx, "R");
        rowR.appendChild(btnSubR);
      }
    }

    const spanR = document.createElement("span");
    spanR.style.cssText = "width: 18px; font-size: 10.5px; font-weight: 900; color: #64748b; text-align: left;";
    spanR.innerText = `F${rNum}`;
    rowR.appendChild(spanR);
    rightBox.appendChild(rowR);
  });

  // Micrófonos dinámicos
  const micsBox = document.getElementById("chairs-mics-box");
  if (micsBox) {
    micsBox.innerHTML = "";
    const micCount = state.hallLayout.micSeats || 2;
    for (let i = 1; i <= micCount; i++) {
      micsBox.appendChild(createChair(`MIC-${i}`, `Mic${i}`, "mic", false));
    }
  }

  // Orden de Entrada Principal y Cabina Técnica (intercambiable)
  const rearTopGrid = document.getElementById("rear-top-grid");
  const usherCard = document.getElementById("card-rear-ushers");
  const boothCard = document.getElementById("card-rear-booth");
  if (rearTopGrid && usherCard && boothCard) {
    if (state.hallLayout.rearSwapped) {
      rearTopGrid.appendChild(boothCard);
      rearTopGrid.appendChild(usherCard);
    } else {
      rearTopGrid.appendChild(usherCard);
      rearTopGrid.appendChild(boothCard);
    }
  }

  // Acomodadores dinámicos
  const ushersBox = document.getElementById("chairs-ushers-box");
  if (ushersBox) {
    ushersBox.innerHTML = "";
    const usherCount = state.hallLayout.usherSeats || 2;
    for (let i = 1; i <= usherCount; i++) {
      ushersBox.appendChild(createChair(`USHER-${i}`, `Acom${i}`, "usher", false));
    }
  }

  // Cabina dinámica
  const soundBox = document.getElementById("chairs-sound-box");
  if (soundBox) {
    soundBox.innerHTML = "";
    const boothCount = state.hallLayout.boothSeats || 2;
    for (let i = 1; i <= boothCount; i++) {
      soundBox.appendChild(createChair(`BOOTH-${i}`, `Son${i}`, "booth", false));
    }
  }

  // Segunda Sala dinámica
  const secBox = document.getElementById("grid-hall-second");
  if (secBox) {
    secBox.innerHTML = "";
    const secCount = state.hallLayout.secondHallSeats || 14;
    const maxSec = document.getElementById("max-sec-hall");
    if (maxSec) maxSec.innerText = secCount;
    for (let s = 1; s <= secCount; s++) {
      const sid = `SEC-S${s}`;
      const isDis = (state.hallLayout.disabledSecSeats || []).includes(sid);
      secBox.appendChild(createChair(sid, `S${s}`, "sec", isDis));
    }
  }
}

function createChair(seatId, label, type, isDisabled) {
  const el = document.createElement("div");
  el.id = seatId;
  el.addEventListener("contextmenu", (e) => e.preventDefault());

  if (isDisabled) {
    if (state.isDesignModeActive) {
      el.className = "chair-seat";
      el.style.cssText = "background-color: #fef3c7; border: 2px dashed #f59e0b; color: #b45309; font-weight: 900;";
      el.title = "Silla anulada. Toca para restaurar";
      el.innerHTML = `<span style="font-size: 14px; font-weight: 900;">+</span><span style="font-size: 8px;">${label}</span>`;
      el.onclick = () => toggleDisableChair(seatId);
    } else {
      el.className = "chair-seat";
      el.style.opacity = "0";
      el.style.pointerEvents = "none";
    }
    return el;
  }

  el.dataset.seatId = seatId;
  el.dataset.seatType = type;

  const occupant = state.members.find(a => a.seatId === seatId);

  if (occupant) {
    const c = getGroupColor(occupant.group);
    el.className = `chair-seat chair-occupied ${state.placementMemberId === occupant.id ? "chair-selected-source" : ""}`;
    el.style.backgroundColor = c.bg;
    el.style.borderColor = c.border;
    el.style.color = c.color;
    const shortName = (occupant.shortName || occupant.name).split(" ")[0];
    const roleTag = isVisitor(occupant) ? "VIS" : occupant.role.split(",")[0];
    const lapCount = Array.isArray(occupant.lapChildren) ? occupant.lapChildren.length : 0;
    el.innerHTML = `
      <span style="font-size: 10.5px; font-weight: 800; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.15; padding: 0 2px;">${shortName}</span>
      <span style="font-size: 8px; opacity: 0.92; text-transform: uppercase;">${roleTag}</span>
      ${lapCount > 0 ? `<span style="position: absolute; bottom: -5px; left: -5px; background-color: #fbbf24; color: #020617; font-size: 8.5px; font-weight: 900; padding: 1px 4px; border-radius: 999px; box-shadow: 0 1px 3px rgba(0,0,0,0.45); border: 1px solid #fff;" title="${lapCount} niño(s) en brazos">👶${lapCount}</span>` : ""}
      ${state.isDesignModeActive ? `<span style="position: absolute; top: -4px; right: -4px; background-color: #ef4444; color: #fff; width: 16px; height: 16px; border-radius: 50%; font-size: 9.5px; font-weight: 900; display: flex; align-items: center; justify-content: center; box-shadow: 0 1px 3px rgba(0,0,0,0.4);">✕</span>` : ""}
    `;
    attachDragHandlers(el, occupant.id, seatId);
  } else {
    el.className = "chair-seat chair-vacant";
    el.innerHTML = `
      <span style="font-size: 12px; opacity: 0.45;">🪑</span>
      <span style="font-size: 8.5px; font-family: monospace; font-weight: 800; color: #64748b;">${label}</span>
      ${state.isDesignModeActive ? `<span style="position: absolute; top: -4px; right: -4px; background-color: #ef4444; color: #fff; width: 16px; height: 16px; border-radius: 50%; font-size: 9.5px; font-weight: 900; display: flex; align-items: center; justify-content: center; box-shadow: 0 1px 3px rgba(0,0,0,0.4);">✕</span>` : ""}
    `;
  }

  el.onclick = (e) => {
    e.stopPropagation();
    if (suppressNextChairClick) return;
    if (state.isDesignModeActive) {
      toggleDisableChair(seatId);
      return;
    }
    if (state.placementMemberId) {
      placeOrSwapMemberInSeat(state.placementMemberId, seatId, type);
      return;
    }
    if (state.isQuickMoveMode && occupant) {
      startPlacementMode(occupant.id, false);
      return;
    }
    openSeatModal(seatId, label, type, occupant);
  };

  return el;
}

// Salto rápido entre secciones en celular/tablet (mantiene sillas grandes y legibles)
export function jumpHallSection(section) {
  const floor = document.getElementById("hall-scroll-container");
  if (!floor) return;

  document.querySelectorAll(".island-jump-btn").forEach(b => b.classList.remove("active"));
  document.getElementById(`jump-btn-${section}`)?.classList.add("active");

  if (section === "all") {
    fitHallToScreen();
    floor.scrollTo({ left: 0, top: 0, behavior: "smooth" });
    return;
  }

  // Para leer cómodo en celular/tablet, asegurar al menos 100% de zoom
  if (state.hallZoomScale < 1.0) {
    setHallZoom(1.0);
  }

  if (section === "left") {
    floor.scrollTo({ left: 0, top: 0, behavior: "smooth" });
  } else if (section === "right") {
    floor.scrollTo({ left: floor.scrollWidth, top: 0, behavior: "smooth" });
  } else if (section === "rear") {
    floor.scrollTo({ left: 0, top: floor.scrollHeight, behavior: "smooth" });
  }
}

export function setHallZoom(scale) {
  state.hallZoomScale = Number(Math.max(0.55, Math.min(2.0, scale)).toFixed(2));
  const w = document.getElementById("hall-scalable-wrapper");
  if (w) w.style.transform = `scale(${state.hallZoomScale})`;
  const txt = document.getElementById("zoom-lvl-txt");
  if (txt) txt.innerText = `${Math.round(state.hallZoomScale * 100)}%`;
}

export function adjustHallZoom(delta) {
  setHallZoom(state.hallZoomScale + delta);
}

export function fitHallToScreen() {
  const floor = document.getElementById("hall-scroll-container");
  const wrapper = document.getElementById("hall-scalable-wrapper");
  if (!floor || !wrapper) return;
  wrapper.style.transform = "scale(1)";
  const contentW = wrapper.scrollWidth || 560;
  const availW = Math.max(260, floor.clientWidth - 20);
  setHallZoom(Math.min(1.15, availW / contentW));
}

// Gestión dinámica de sillas (filas, islas, micrófonos, acomodadores, cabina, sala auxiliar)
export function modifyZoneSeats(zone, delta) {
  if (zone === "mic") {
    const prev = state.hallLayout.micSeats || 2;
    const next = Math.max(1, Math.min(4, prev + delta));
    if (next < prev) unseatByPrefix(`MIC-${prev}`);
    state.hallLayout.micSeats = next;
    showToast(`Micrófonos: ${next} puesto(s)`);
  } else if (zone === "usher") {
    const prev = state.hallLayout.usherSeats || 2;
    const next = Math.max(1, Math.min(6, prev + delta));
    if (next < prev) unseatByPrefix(`USHER-${prev}`);
    state.hallLayout.usherSeats = next;
    showToast(`Entrada / Acomodación: ${next} puesto(s)`);
  } else if (zone === "booth") {
    const prev = state.hallLayout.boothSeats || 2;
    const next = Math.max(1, Math.min(6, prev + delta));
    if (next < prev) unseatByPrefix(`BOOTH-${prev}`);
    state.hallLayout.boothSeats = next;
    showToast(`Cabina Técnica: ${next} puesto(s)`);
  } else if (zone === "sec") {
    const prev = state.hallLayout.secondHallSeats || 14;
    const next = Math.max(1, Math.min(35, prev + delta));
    if (next < prev) unseatByPrefix(`SEC-S${prev}`);
    state.hallLayout.secondHallSeats = next;
    showToast(`Segunda Sala: ${next} silla(s)`);
  }
  triggerRefreshUI();
}

function unseatByPrefix(seatId) {
  const occ = state.members.find(m => m.seatId === seatId);
  if (occ) { occ.seatId = null; occ.location = "main"; }
}

export function swapRearZones() {
  state.hallLayout.rearSwapped = !state.hallLayout.rearSwapped;
  triggerRefreshUI();
  showToast("⇄ Posición de Entrada y Cabina intercambiada");
}

export function addChairToRow(rowIndex, side) {
  const row = state.hallLayout.rows[rowIndex];
  if (side === "L") row.left++;
  else row.right++;
  const newCount = side === "L" ? row.left : row.right;
  triggerRefreshUI();
  showToast(`Silla ${side === "L" ? "I" : "D"}${newCount} agregada a Fila ${rowIndex + 1}`);
}

export function removeChairFromRow(rowIndex, side) {
  const row = state.hallLayout.rows[rowIndex];
  const rNum = rowIndex + 1;
  const currentCount = side === "L" ? row.left : row.right;
  if (currentCount <= 1) {
    showToast("La fila debe tener al menos 1 silla.");
    return;
  }
  const sid = `MAIN-${side}-R${rNum}-S${currentCount}`;
  const occupant = state.members.find(m => m.seatId === sid);
  if (occupant) { occupant.location = "main"; occupant.seatId = null; }
  if (row.disabled) row.disabled = row.disabled.filter(id => id !== sid);
  if (side === "L") row.left--;
  else row.right--;
  triggerRefreshUI();
  showToast(`Silla ${side === "L" ? "I" : "D"}${currentCount} retirada de Fila ${rNum}`);
}

export function modifySeatsAllRows(side, delta) {
  state.hallLayout.rows.forEach(r => {
    if (side === "left") r.left = Math.max(1, (r.left || 5) + delta);
    else r.right = Math.max(1, (r.right || 5) + delta);
  });
  triggerRefreshUI();
  showToast(`${delta > 0 ? "+1 Silla añadida" : "-1 Silla retirada"} en Isla ${side === "left" ? "Izquierda" : "Derecha"}`);
}

export function addChairToAllRows() {
  state.hallLayout.rows.forEach(r => { r.left++; r.right++; });
  triggerRefreshUI();
  showToast("Se agregó 1 silla a todas las filas del salón.");
}

export function addHallRow() {
  state.hallLayout.rows.push({ left: 5, right: 5, disabled: [] });
  triggerRefreshUI();
  showToast(`Fila ${state.hallLayout.rows.length} (5+5 sillas) agregada.`);
}

export function removeHallRow() {
  if (state.hallLayout.rows.length <= 1) return;
  const rNum = state.hallLayout.rows.length;
  state.hallLayout.rows.pop();
  state.members.forEach(m => {
    if (m.seatId && (m.seatId.includes(`MAIN-L-R${rNum}-`) || m.seatId.includes(`MAIN-R-R${rNum}-`))) {
      m.seatId = null;
      m.location = "main";
    }
  });
  triggerRefreshUI();
  showToast(`Fila ${rNum} retirada del salón.`);
}

export function toggleDisableChair(seatId) {
  if (!seatId) return;
  if (seatId.startsWith("MAIN-")) {
    const rNum = parseInt(seatId.split("-")[2].replace("R", ""), 10);
    const row = state.hallLayout.rows[rNum - 1];
    if (row) {
      if (!row.disabled) row.disabled = [];
      if (row.disabled.includes(seatId)) {
        row.disabled = row.disabled.filter(id => id !== seatId);
        showToast(`Silla ${seatId} restaurada.`);
      } else {
        const p = state.members.find(a => a.seatId === seatId);
        if (p) { p.seatId = null; p.location = "main"; }
        row.disabled.push(seatId);
        showToast(`Silla ${seatId} anulada.`);
      }
    }
  } else if (seatId.startsWith("SEC-")) {
    if (!state.hallLayout.disabledSecSeats) state.hallLayout.disabledSecSeats = [];
    if (state.hallLayout.disabledSecSeats.includes(seatId)) {
      state.hallLayout.disabledSecSeats = state.hallLayout.disabledSecSeats.filter(id => id !== seatId);
      showToast(`Silla ${seatId} restaurada.`);
    } else {
      const p = state.members.find(a => a.seatId === seatId);
      if (p) { p.seatId = null; p.location = "sec"; }
      state.hallLayout.disabledSecSeats.push(seatId);
      showToast(`Silla ${seatId} anulada.`);
    }
  }
  triggerRefreshUI();
}

export function disableCurrentSeatFromModal() {
  if (state.selectedSeatId) {
    toggleDisableChair(state.selectedSeatId);
    document.getElementById("modal-seat")?.classList.add("hidden");
  }
}

// Modal de asignación de silla
function getNextAvailableSeatId(currentSeatId) {
  if (!currentSeatId) return null;
  if (currentSeatId.startsWith("MAIN-")) {
    const parts = currentSeatId.split("-");
    const side = parts[1];
    const r = parseInt(parts[2].replace("R", ""), 10);
    const s = parseInt(parts[3].replace("S", ""), 10);
    const rowConfig = state.hallLayout.rows[r - 1];
    const maxS = rowConfig[side === "L" ? "left" : "right"];
    if (s < maxS) return `MAIN-${side}-R${r}-S${s + 1}`;
    if (r < state.hallLayout.rows.length) return `MAIN-${side}-R${r + 1}-S1`;
    if (side === "L") return `MAIN-R-R1-S1`;
  } else if (currentSeatId.startsWith("SEC-")) {
    const s = parseInt(currentSeatId.replace("SEC-S", ""), 10);
    if (s < (state.hallLayout.secondHallSeats || 14)) return `SEC-S${s + 1}`;
  }
  return null;
}

export function openSeatModal(seatId, label, type, occupant) {
  state.selectedSeatId = seatId;
  state.selectedSeatType = type;

  let humanLabel = label;
  if (seatId.startsWith("MAIN-")) {
    const p = seatId.split("-");
    humanLabel = `F${p[2].replace("R", "")} • ${p[1] === "L" ? "Isla Izq" : "Isla Der"} (${label})`;
  } else if (seatId.startsWith("SEC-")) {
    humanLabel = `Segunda Sala (${label})`;
  }

  const titleEl = document.getElementById("modal-seat-title");
  if (titleEl) titleEl.innerText = `🪑 Silla: ${humanLabel}`;

  const searchInput = document.getElementById("modal-seat-search");
  if (searchInput) searchInput.value = "";

  const occCard = document.getElementById("modal-occupant-card");
  const occBadge = document.getElementById("modal-occ-role-badge");
  const occName = document.getElementById("modal-occ-name");
  const occDetails = document.getElementById("modal-occ-details");
  const subtitle = document.getElementById("modal-seat-subtitle");

  if (occupant) {
    if (subtitle) subtitle.innerText = "Puesto ocupado • Arrastra con el dedo o toca Mover";
    if (occName) occName.innerText = occupant.name;
    if (occDetails) {
      occDetails.innerText = isVisitor(occupant)
        ? `Visitante${occupant.visitorNote ? " • " + occupant.visitorNote : ""}`
        : `${occupant.shortName ? occupant.shortName + " • " : ""}${occupant.family} (${occupant.familyRole || "Familiar"}) • ${occupant.group}`;
    }

    if (occBadge) {
      occBadge.innerText = occupant.role;
      occBadge.style.backgroundColor = occupant.role === "Menor" ? "#042f2e" : isVisitor(occupant) ? "#1e293b" : "#1e1b4b";
      occBadge.style.color = occupant.role === "Menor" ? "#5eead4" : isVisitor(occupant) ? "#cbd5e1" : "#a5b4fc";
    }

    const moveBtn = document.getElementById("modal-occ-btn-move");
    if (moveBtn) {
      moveBtn.onclick = () => {
        document.getElementById("modal-seat")?.classList.add("hidden");
        startPlacementMode(occupant.id, false);
      };
    }

    const editBtn = document.getElementById("modal-occ-btn-edit");
    if (editBtn) editBtn.onclick = () => window.editMemberModal(occupant.id);

    const zoomBtn = document.getElementById("modal-occ-btn-zoom");
    if (zoomBtn) {
      zoomBtn.onclick = () => {
        window.quickAddZoomPerson(occupant.id);
        document.getElementById("modal-seat")?.classList.add("hidden");
      };
    }

    const unseatOnlyBtn = document.getElementById("modal-occ-btn-unseat-only");
    if (unseatOnlyBtn) {
      unseatOnlyBtn.onclick = () => {
        occupant.seatId = null;
        occupant.location = "main";
        document.getElementById("modal-seat")?.classList.add("hidden");
        triggerRefreshUI();
        showToast(`${occupant.shortName || occupant.name} sigue en Salón (sin silla)`);
      };
    }

    if (occCard) occCard.style.display = "block";
    renderLapChildrenInModal(occupant);
  } else {
    if (subtitle) subtitle.innerText = "Toca una persona o familia (los marcados sin silla salen primero)";
    if (occCard) occCard.style.display = "none";
  }

  renderSeatList("");
  document.getElementById("modal-seat")?.classList.remove("hidden");
  if (!isTouchDevice() && !occupant) {
    setTimeout(() => searchInput?.focus(), 60);
  }
}

export function renderSeatList(val) {
  const box = document.getElementById("modal-seat-people-list");
  if (!box) return;
  box.innerHTML = "";
  const term = cleanStr(val !== undefined ? val : document.getElementById("modal-seat-search")?.value);

  const filtered = state.members.filter(a => {
    if (!term) return !a.location || (a.location !== "zoom" && !a.seatId);
    return (
      cleanStr(a.name).includes(term) ||
      cleanStr(a.shortName).includes(term) ||
      cleanStr(a.family).includes(term) ||
      cleanStr(a.visitorNote).includes(term) ||
      cleanStr(a.aliasZoom).includes(term)
    );
  });

  filtered.sort((a, b) => {
    const aWait = (a.location && a.location !== "zoom" && !a.seatId) ? 1 : 0;
    const bWait = (b.location && b.location !== "zoom" && !b.seatId) ? 1 : 0;
    return bWait - aWait;
  });

  if (filtered.length === 0) {
    state.highlightedCandidateId = null;
    box.innerHTML = `<div style="padding: 16px; text-align: center; color: #64748b; font-size: 11.5px;">Sin coincidencias para "${term}"</div>`;
    return;
  }

  state.highlightedCandidateId = filtered[0].id;

  filtered.forEach((a, idx) => {
    const isTopPick = idx === 0 && term.length > 0;
    const isWaitingSeat = !!(a.location && a.location !== "zoom" && !a.seatId);
    const isPlacedInSeat = !!(a.location && a.seatId);
    const isZoom = a.location === "zoom";
    const vis = isVisitor(a);
    const card = document.createElement("div");

    card.style.cssText = `padding: 8px 9px; border-radius: 10px; display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 11.5px; border: ${isTopPick ? "2px solid #6366f1" : (isWaitingSeat ? "1.5px solid #d97706" : "1px solid #1e293b")}; background-color: ${isTopPick ? "#1e1b4b" : (isWaitingSeat ? "rgba(120, 53, 15, 0.25)" : (isPlacedInSeat || isZoom ? "rgba(2, 6, 23, 0.6)" : "#020617"))};`;
    if (isPlacedInSeat || isZoom) card.style.opacity = "0.75";

    const unseatedFamily = !vis
      ? state.members.filter(m => m.hogarId === a.hogarId && m.id !== a.id && (!m.location || (m.location !== "zoom" && !m.seatId)))
      : [];
    const hasFamily = unseatedFamily.length > 0;

    let locBadge = "";
    if (isWaitingSeat) locBadge = `<span style="font-size: 8.5px; padding: 1px 5px; border-radius: 4px; background-color: #78350f; color: #fde68a; font-weight: 800;">En Salón • sin silla</span>`;
    else if (isPlacedInSeat) locBadge = `<span style="font-size: 8.5px; padding: 1px 5px; border-radius: 4px; background-color: #082f49; color: #38bdf8;">${formatSeatShort(a.seatId)}</span>`;
    else if (isZoom) locBadge = `<span style="font-size: 8.5px; padding: 1px 5px; border-radius: 4px; background-color: #172554; color: #60a5fa;">Zoom</span>`;

    const subText = vis
      ? `Visitante${a.visitorNote ? " • " + a.visitorNote : ""}`
      : `${a.family} (${a.familyRole || "Otro"}) • <span style="color: #a5b4fc; font-weight: 700;">${a.group}</span>`;

    card.innerHTML = `
      <div style="min-width: 0; flex: 1; cursor: pointer;" onclick="seatSinglePerson('${a.id}')">
        <div style="display: flex; align-items: center; gap: 4px; flex-wrap: wrap;">
          ${isTopPick ? '<span style="color: #fbbf24; font-weight: 900;">↵</span>' : ""}
          <strong style="color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${a.shortName || a.name}</strong>
          <span style="font-size: 8.5px; padding: 1px 4px; border-radius: 3px; font-weight: 800; background-color: #1e293b; color: #a5b4fc;">${a.role}</span>
          ${locBadge}
        </div>
        <div style="font-size: 9.5px; color: #94a3b8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 1px;">${subText}</div>
      </div>
      <div style="display: flex; align-items: center; gap: 4px; flex-shrink: 0;">
        ${hasFamily ? `
          <div style="display: flex; gap: 3px; background-color: #0f172a; padding: 2px; border-radius: 8px; border: 1px solid #14b8a6;">
            <button onclick="seatWholeFamilyDirectional('${a.id}', '${a.hogarId}', '${state.selectedSeatId}', '${state.selectedSeatType}', 'left')" class="btn btn-teal" style="padding: 5px 6px; font-size: 9.5px;">⬅️ ${unseatedFamily.length + 1}</button>
            <button onclick="seatWholeFamilyDirectional('${a.id}', '${a.hogarId}', '${state.selectedSeatId}', '${state.selectedSeatType}', 'right')" class="btn btn-teal" style="padding: 5px 6px; font-size: 9.5px;">${unseatedFamily.length + 1} ➡️</button>
          </div>
        ` : ""}
        <button onclick="seatSinglePerson('${a.id}')" class="btn ${isTopPick || isWaitingSeat ? "btn-emerald" : "btn-indigo"}" style="padding: 6px 9px; font-size: 10.5px;">
          ${hasFamily ? "Solo" : "Sentar"}
        </button>
      </div>
    `;
    box.appendChild(card);
  });
}

export function seatSinglePerson(id, forceAdvance) {
  const p = state.members.find(a => a.id === id);
  if (!p) return;

  const prevOcc = state.members.find(m => m.seatId === state.selectedSeatId && m.id !== p.id);
  if (prevOcc) {
    prevOcc.seatId = null;
    prevOcc.location = prevOcc.location || "main";
  }

  p.location = state.selectedSeatType;
  p.seatId = state.selectedSeatId;
  p.zoomConnId = null;
  triggerRefreshUI();
  showToast(`🪑 ${p.shortName || p.name} → ${formatSeatShort(state.selectedSeatId)}`);

  const chkAuto = document.getElementById("chk-auto-advance-seat")?.checked;
  if (forceAdvance || chkAuto) {
    const nextSid = getNextAvailableSeatId(state.selectedSeatId);
    if (nextSid) {
      const occ = state.members.find(m => m.seatId === nextSid);
      const pParts = nextSid.split("-");
      const lbl = nextSid.startsWith("MAIN-") ? `${pParts[1] === "L" ? "I" : "D"}${pParts[3].replace("S", "")}` : nextSid;
      openSeatModal(nextSid, lbl, state.selectedSeatType, occ);
      return;
    }
  }
  document.getElementById("modal-seat")?.classList.add("hidden");
}

export function seatWholeFamilyDirectional(primaryId, hogarId, startSeatId, seatType, direction) {
  const primaryPerson = state.members.find(m => m.id === primaryId);
  if (!primaryPerson) return;
  const otherFamily = state.members.filter(m => m.hogarId === hogarId && m.id !== primaryId && (!m.location || (m.location !== "zoom" && !m.seatId)));
  const familyQueue = [primaryPerson, ...otherFamily];

  const occupied = new Set(state.members.filter(m => m.seatId).map(m => m.seatId));
  const assignments = [];

  if (startSeatId.startsWith("MAIN-")) {
    const parts = startSeatId.split("-");
    const side = parts[1];
    const startR = parseInt(parts[2].replace("R", ""), 10);
    const startS = parseInt(parts[3].replace("S", ""), 10);

    primaryPerson.location = "main";
    primaryPerson.seatId = startSeatId;
    occupied.add(startSeatId);
    assignments.push(primaryPerson.shortName || primaryPerson.name);

    let memIdx = 1;
    const rowOrder = [];
    for (let r = startR; r <= state.hallLayout.rows.length; r++) rowOrder.push(r);
    for (let r = startR - 1; r >= 1; r--) rowOrder.push(r);

    for (const currR of rowOrder) {
      if (memIdx >= familyQueue.length) break;
      const rowConfig = state.hallLayout.rows[currR - 1];
      const maxS = rowConfig[side === "L" ? "left" : "right"];
      const disabled = rowConfig.disabled || [];

      const candidateSeats = [];
      if (currR === startR) {
        if (direction === "right") { for (let s = startS + 1; s <= maxS; s++) candidateSeats.push(s); }
        else { for (let s = startS - 1; s >= 1; s--) candidateSeats.push(s); }
      } else {
        if (direction === "right") { for (let s = startS; s <= maxS; s++) candidateSeats.push(s); }
        else { for (let s = startS; s >= 1; s--) candidateSeats.push(s); }
      }

      for (const s of candidateSeats) {
        if (memIdx >= familyQueue.length) break;
        const sid = `MAIN-${side}-R${currR}-S${s}`;
        if (!occupied.has(sid) && !disabled.includes(sid)) {
          familyQueue[memIdx].location = "main";
          familyQueue[memIdx].seatId = sid;
          occupied.add(sid);
          assignments.push(familyQueue[memIdx].shortName || familyQueue[memIdx].name);
          memIdx++;
        }
      }
    }
  } else {
    primaryPerson.location = seatType;
    primaryPerson.seatId = startSeatId;
    assignments.push(primaryPerson.shortName || primaryPerson.name);
  }

  document.getElementById("modal-seat")?.classList.add("hidden");
  triggerRefreshUI();
  showToast(`Familia sentada (${assignments.length} personas)`);
}

// ==========================================
// NIÑOS EN BRAZOS (REGISTRADOS O BEBÉ RÁPIDO)
// ==========================================
export function renderLapChildrenInModal(occupant) {
  const listBox = document.getElementById("modal-occ-lap-list");
  const selEl = document.getElementById("modal-occ-lap-select");
  const addRegBtn = document.getElementById("modal-occ-lap-add-reg");
  const quickInput = document.getElementById("modal-occ-lap-quick-name");
  const addQuickBtn = document.getElementById("modal-occ-lap-add-quick");
  if (!listBox || !occupant) return;

  if (!Array.isArray(occupant.lapChildren)) occupant.lapChildren = [];

  listBox.innerHTML = "";
  if (occupant.lapChildren.length === 0) {
    listBox.innerHTML = `<span style="font-size: 9.5px; color: #64748b;">Ningún niño en brazos en esta silla.</span>`;
  } else {
    occupant.lapChildren.forEach(c => {
      const pill = document.createElement("span");
      pill.style.cssText = "display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border-radius: 999px; background-color: rgba(251, 191, 36, 0.2); border: 1px solid #f59e0b; color: #fde68a; font-size: 10.5px; font-weight: 700;";
      pill.innerHTML = `👶 ${c.name} <button style="background:none; border:none; color:#fca5a5; font-weight:900; cursor:pointer; font-size:11px; padding:0 2px;">✕</button>`;
      pill.querySelector("button").onclick = () => removeLapChild(occupant.id, c.id);
      listBox.appendChild(pill);
    });
  }

  // Llenar selector con menores registrados disponibles (hijos de la misma familia primero)
  if (selEl) {
    const minors = state.members
      .filter(m => m.id !== occupant.id && m.role === "Menor" && !m.seatId && m.lapOf !== occupant.id)
      .sort((a, b) => {
        const aFam = a.hogarId === occupant.hogarId ? 0 : 1;
        const bFam = b.hogarId === occupant.hogarId ? 0 : 1;
        if (aFam !== bFam) return aFam - bFam;
        return (a.shortName || a.name).localeCompare(b.shortName || b.name, "es");
      });
    selEl.innerHTML = `<option value="">Elegir menor del directorio...</option>` +
      minors.map(m => `<option value="${m.id}">${m.hogarId === occupant.hogarId ? "⭐ " : ""}${m.shortName || m.name} (${m.family})</option>`).join("");
  }

  if (addRegBtn) {
    addRegBtn.onclick = () => {
      const childId = selEl?.value;
      if (!childId) return;
      addLapChildRegistered(occupant.id, childId);
    };
  }

  if (quickInput) quickInput.value = "";
  if (addQuickBtn) {
    addQuickBtn.onclick = () => {
      const name = (quickInput?.value || "").trim();
      addLapChildQuick(occupant.id, name);
    };
  }
}

export function addLapChildRegistered(parentId, childMemberId) {
  const parent = state.members.find(m => m.id === parentId);
  const child = state.members.find(m => m.id === childMemberId);
  if (!parent || !child) return;

  // Si el menor estaba en brazos de otra persona, quitarlo de allí primero
  if (child.lapOf && child.lapOf !== parent.id) {
    const oldParent = state.members.find(m => m.id === child.lapOf);
    if (oldParent && Array.isArray(oldParent.lapChildren)) {
      oldParent.lapChildren = oldParent.lapChildren.filter(c => c.memberId !== child.id);
    }
  }

  if (!Array.isArray(parent.lapChildren)) parent.lapChildren = [];
  if (!parent.lapChildren.some(c => c.memberId === child.id)) {
    parent.lapChildren.push({
      id: "LAP_" + child.id,
      memberId: child.id,
      name: child.shortName || child.name,
      isCountable: true
    });
  }
  child.location = parent.location || "main";
  child.seatId = null;
  child.zoomConnId = null;
  child.lapOf = parent.id;

  triggerRefreshUI();
  renderLapChildrenInModal(parent);
  showToast(`👶 ${child.shortName || child.name} en brazos de ${parent.shortName || parent.name}`);
}

export function addLapChildQuick(parentId, customName) {
  const parent = state.members.find(m => m.id === parentId);
  if (!parent) return;
  if (!Array.isArray(parent.lapChildren)) parent.lapChildren = [];

  const label = customName || `Niño en brazos #${parent.lapChildren.length + 1}`;
  parent.lapChildren.push({
    id: "LAP_" + Date.now(),
    memberId: null,
    name: label,
    isCountable: true
  });

  triggerRefreshUI();
  renderLapChildrenInModal(parent);
  showToast(`👶 "${label}" agregado en brazos de ${parent.shortName || parent.name}`);
}

export function removeLapChild(parentId, lapId) {
  const parent = state.members.find(m => m.id === parentId);
  if (!parent || !Array.isArray(parent.lapChildren)) return;

  const target = parent.lapChildren.find(c => c.id === lapId);
  parent.lapChildren = parent.lapChildren.filter(c => c.id !== lapId);

  if (target && target.memberId) {
    const child = state.members.find(m => m.id === target.memberId);
    if (child && child.lapOf === parent.id) {
      child.lapOf = null;
      child.location = null;
    }
  }

  triggerRefreshUI();
  renderLapChildrenInModal(parent);
  showToast("Niño retirado de brazos.");
}

export function vacateCurrentSeat() {
  if (state.selectedSeatId) {
    const p = state.members.find(a => a.seatId === state.selectedSeatId);
    if (p && window.unseatPerson) window.unseatPerson(p.id);
    document.getElementById("modal-seat")?.classList.add("hidden");
  }
}

export function autoSeatNextAvailable(id) {
  const p = state.members.find(a => a.id === id);
  if (!p) return;

  const occupied = new Set(state.members.filter(m => m.seatId).map(m => m.seatId));
  for (let r = 1; r <= state.hallLayout.rows.length; r++) {
    const row = state.hallLayout.rows[r - 1];
    for (let s = 1; s <= row.left; s++) {
      const sid = `MAIN-L-R${r}-S${s}`;
      if (!occupied.has(sid) && !(row.disabled || []).includes(sid)) {
        p.location = "main";
        p.seatId = sid;
        triggerRefreshUI();
        showToast(`${p.shortName || p.name} ubicado en F${r}-I${s}`);
        return;
      }
    }
    for (let s = 1; s <= row.right; s++) {
      const sid = `MAIN-R-R${r}-S${s}`;
      if (!occupied.has(sid) && !(row.disabled || []).includes(sid)) {
        p.location = "main";
        p.seatId = sid;
        triggerRefreshUI();
        showToast(`${p.shortName || p.name} ubicado en F${r}-D${s}`);
        return;
      }
    }
  }
  showToast("Salón principal lleno.");
}
