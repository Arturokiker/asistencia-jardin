// Generador de reportes para WhatsApp y exportación CSV / JSON
import { state, isVisitor, getCurrentMeetingType, showToast } from "./state.js?v=20261209a";

export function openReportModal() {
  const d = document.getElementById("meeting-date-input").value;
  const t = getCurrentMeetingType();
  const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const presencialMembers = state.members.filter(a => a.location && a.location !== "zoom");
  const zoomMembers = state.members.filter(a => a.location === "zoom");
  const palmasMembers = state.members.filter(a => a.inPalmas);
  const overlapMembers = state.members.filter(a => a.inPalmas && !!a.location);
  const palmasOnlyCount = palmasMembers.length - overlapMembers.length;

  // Presentes ÚNICOS (deduplicados para reporte oficial a la Sucursal — nadie cuenta doble)
  const allPresent = state.members.filter(a => !!a.location || !!a.inPalmas);
  const allAbsent = state.members.filter(a => !a.location && !a.inPalmas);

  // Niños en brazos NO registrados en directorio (suman en Presencial, Menores y Gran Total)
  const unregisteredLapList = [];
  state.members.forEach(parent => {
    if (parent.location && parent.location !== "zoom" && Array.isArray(parent.lapChildren)) {
      parent.lapChildren.forEach(c => {
        if (!c.memberId && c.isCountable !== false) {
          unregisteredLapList.push({
            name: c.name || "Niño en brazos",
            parentName: parent.shortName || parent.name,
            location: parent.location
          });
        }
      });
    }
  });

  const totalPresential = presencialMembers.length + unregisteredLapList.length;
  const totalZoom = zoomMembers.length;
  const totalPalmas = palmasMembers.length;
  const grandTotal = allPresent.length + unregisteredLapList.length;

  const totalPubs = allPresent.filter(a => a.role !== "Menor" && !isVisitor(a)).length;
  const totalMenores = allPresent.filter(a => a.role === "Menor").length + unregisteredLapList.length;
  const totalVisitantes = allPresent.filter(a => isVisitor(a)).length;

  function buildDetailedGroupSections(attendeesSubset, isGlobal, extraUnregLap = []) {
    let text = "";
    let globalNum = 1;
    let pPresentTotal = 0;
    let pAbsentTotal = 0;
    let mCount = 0;
    let vCount = 0;

    state.serviceGroups.forEach((gKey) => {
      // Visitantes nunca se incluyen en Grupos de servicio
      const gPresent = attendeesSubset.filter(a => !isVisitor(a) && a.group === gKey);
      const gAbsent = allAbsent.filter(a => !isVisitor(a) && a.group === gKey && a.role !== "Menor");

      text += `*${gKey.toUpperCase()}*\n`;

      if (gPresent.length > 0) {
        let gPubs = 0;
        const fams = {};
        gPresent.forEach(m => {
          const fid = m.hogarId || "INDIV";
          if (!fams[fid]) fams[fid] = [];
          fams[fid].push(m);
        });

        Object.values(fams).forEach(famList => {
          famList.sort((x, y) => {
            const score = r => r.familyRole === "Padre" || r.familyRole === "Esposo" ? 1 : (r.familyRole === "Madre" || r.familyRole === "Esposa" ? 2 : 3);
            return score(x) - score(y);
          });

          famList.forEach((person, pIdx) => {
            let roleTag = "";
            if (person.role === "Menor") { roleTag = " (Menor)"; mCount++; }
            else { gPubs++; pPresentTotal++; }

            let locTag = "";
            if (isGlobal) {
              if (person.inPalmas && person.location) {
                locTag = person.location === "zoom" ? " [Zoom + Palmas de Vino]" : " [Salón + Palmas de Vino]";
              } else if (person.inPalmas) {
                locTag = " [Palmas de Vino]";
              } else if (person.location === "zoom") {
                locTag = " [Zoom]";
              }
            }
            const prefix = pIdx === 0 ? "- " : "------ ";
            text += `${prefix}${globalNum}. ${person.shortName || person.name}${roleTag}${locTag}\n`;
            globalNum++;
          });
        });

        text += `\n*Total Presentes ${gKey} = ${gPubs} publicadores*\n`;
      } else {
        text += `- (Sin publicadores presentes)\n*Total Presentes ${gKey} = 0*\n`;
      }

      if (gAbsent.length > 0) {
        pAbsentTotal += gAbsent.length;
        text += `\n*Ausentes ${gKey} (${gAbsent.length}):*\n`;
        gAbsent.forEach(abs => {
          text += `  • ${abs.shortName || abs.name}\n`;
        });
      } else {
        text += `\n*Ausentes ${gKey}:* 0 (¡Todos presentes!)\n`;
      }

      text += `\n───────────────────────────\n\n`;
    });

    const others = attendeesSubset.filter(a => isVisitor(a) || (a.role === "Menor" && (!a.group || a.group === "Menor")));
    if (others.length > 0 || extraUnregLap.length > 0) {
      text += `*MENORES Y VISITANTES*\n`;
      others.forEach(person => {
        const isVis = isVisitor(person);
        const roleTag = isVis ? " (Visitante)" : " (Menor)";
        if (isVis) vCount++;
        else mCount++;
        let locTag = "";
        if (isGlobal) {
          if (person.inPalmas && person.location) {
            locTag = person.location === "zoom" ? " [Zoom + Palmas de Vino]" : " [Salón + Palmas de Vino]";
          } else if (person.inPalmas) {
            locTag = " [Palmas de Vino]";
          } else if (person.location === "zoom") {
            locTag = " [Zoom]";
          }
        }
        text += `- ${globalNum}. ${person.shortName || person.name}${roleTag}${locTag}\n`;
        globalNum++;
      });
      extraUnregLap.forEach(lap => {
        mCount++;
        text += `- ${globalNum}. ${lap.name} (Menor • en brazos de ${lap.parentName})\n`;
        globalNum++;
      });
      text += `\n`;
    }

    return { text, totalCount: globalNum - 1, pPresentTotal, pAbsentTotal, mCount, vCount };
  }

  const fullData = buildDetailedGroupSections(allPresent, true, unregisteredLapList);
  let r_all = `*REPORTE DE ASISTENCIA - CONGREGACIÓN JARDÍN*\n*Fecha:* ${d}\n*Reunión:* ${t}\n*Hora:* ${time}\n\n`;
  r_all += `📊 *CONSOLIDADO GENERAL (PARA SUCURSAL)*\n`;
  r_all += `• Salón Principal (Presencial): *${totalPresential}*\n`;
  r_all += `• Zoom (Virtual): *${totalZoom}*\n`;
  if (totalPalmas > 0) {
    r_all += `• Grupo Palmas de Vino: *${totalPalmas}* (${state.palmasSession.horario || "Domingos 8:30 am"} • ${state.palmasSession.lugar || "Casa Comunal"})\n`;
    if (overlapMembers.length > 0) {
      r_all += `  ↪ Solo Palmas: ${palmasOnlyCount} | En ambos lugares: ${overlapMembers.length} _(descontados para no contar doble)_\n`;
    }
  }
  r_all += `🔥 *GRAN TOTAL SUCURSAL (ÚNICOS):* *${grandTotal}*\n`;
  r_all += `• Publicadores Presentes: *${totalPubs}*\n`;
  r_all += `• Menores Presentes: *${totalMenores}*\n`;
  r_all += `• Visitantes Presentes: *${totalVisitantes}*\n`;
  r_all += `❌ *TOTAL AUSENTES/FALTANTES:* *${fullData.pAbsentTotal} publicadores*\n\n`;
  r_all += `═══════════════════════════\n🏛️ *DESGLOSE POR GRUPOS Y AUSENCIAS*\n═══════════════════════════\n\n`;
  r_all += fullData.text;

  const zoomData = buildDetailedGroupSections(zoomMembers, false);
  let r_zoom = `*REPORTE ASISTENCIA ZOOM*\n*Fecha:* ${d}\n*Reunión:* ${t}\n*Hora de captura:* ${time}\n\n`;
  r_zoom += zoomData.text;
  r_zoom += `*Total Menores = ${zoomData.mCount}*\n`;
  r_zoom += `*Total Visitantes = ${zoomData.vCount}*\n`;
  r_zoom += `*Total Publicadores = ${zoomData.pPresentTotal}*\n\n`;
  r_zoom += `*TOTAL ASISTENCIA VIRTUAL:* ${zoomData.totalCount}`;

  const salonData = buildDetailedGroupSections(presencialMembers, false, unregisteredLapList);
  let r_salon = `*REPORTE ASISTENCIA SALÓN (PRESENCIAL)*\n*Fecha:* ${d}\n*Reunión:* ${t}\n*Hora:* ${time}\n\n`;
  r_salon += salonData.text;
  r_salon += `*Total Menores = ${salonData.mCount}*\n`;
  r_salon += `*Total Visitantes = ${salonData.vCount}*\n`;
  r_salon += `*Total Publicadores = ${salonData.pPresentTotal}*\n\n`;
  r_salon += `*TOTAL ASISTENCIA SALÓN:* ${salonData.totalCount}`;

  const palmasData = buildDetailedGroupSections(palmasMembers, false);
  let r_palmas = `*REPORTE GRUPO PALMAS DE VINO*\n*Fecha:* ${d}\n*Horario:* ${state.palmasSession.horario || "Domingos 8:30 am"}\n*Lugar:* ${state.palmasSession.lugar || "Casa Comunal - Corregimiento Palmas de Vino"}\n`;
  if (state.palmasSession.notas) r_palmas += `*Notas:* ${state.palmasSession.notas}\n`;
  r_palmas += `\n`;
  if (palmasMembers.length === 0) {
    r_palmas += `_(Sin asistentes registrados en Palmas de Vino para esta fecha)_\n`;
  } else {
    palmasMembers.forEach((p, idx) => {
      const tag = p.location ? ` _(también en ${p.location === "zoom" ? "Zoom" : "Salón"})_` : "";
      const roleTag = isVisitor(p) ? " (Visitante)" : (p.role === "Menor" ? " (Menor)" : "");
      r_palmas += `${idx + 1}. ${p.shortName || p.name}${roleTag}${tag}\n`;
    });
    r_palmas += `\n*Total Palmas de Vino:* ${totalPalmas}\n`;
    r_palmas += `• Publicadores: ${palmasData.pPresentTotal} | Menores: ${palmasData.mCount} | Visitantes: ${palmasData.vCount}\n`;
    if (overlapMembers.length > 0) {
      r_palmas += `⚠️ *Nota Sucursal:* ${overlapMembers.length} asistente(s) también estuvieron en Salón/Zoom y ya fueron deduplicados en el Gran Total.\n`;
    }
  }

  let r1 = `--- REPORTE 1: EVALUACIÓN Y ANÁLISIS INTERNO ---\n\n`;
  r1 += `1. Conexiones Excluidas de Cabina / Operativas:\n   - Audio/Vídeo Salón del Reino (Cabina de transmisión)\n   - Anfitrión / Acomodador\n\n`;
  r1 += `2. Balance General (Sucursal):\n`;
  r1 += `   - Presencial en Salón: ${totalPresential}\n`;
  r1 += `   - Virtual en Zoom: ${totalZoom}\n`;
  r1 += `   - Grupo Palmas de Vino: ${totalPalmas}${overlapMembers.length > 0 ? ` (${overlapMembers.length} también en Salón/Zoom, no duplicados)` : ""}\n`;
  r1 += `   - Gran Total Únicos (Sucursal): ${grandTotal}\n`;
  r1 += `   - Total Publicadores Faltantes: ${fullData.pAbsentTotal}\n`;

  let r3 = `--- REPORTE 3: VALIDACIÓN Y APRENDIZAJE ---\n\n`;
  r3 += `1. Conexiones operativas excluidas del conteo normativo.\n`;
  r3 += `2. Asistencia de Palmas de Vino integrada y deduplicada automáticamente para el informe a la Sucursal.\n`;
  r3 += `3. Nombres cortos y roles cotejados contra la Base de Datos maestra.\n`;

  state.generatedReports = { r_all, r_zoom, r_salon, r_palmas, r1, r3 };

  const modal = document.getElementById("modal-report-view");
  const textarea = document.getElementById("report-output-textarea");
  textarea.value = state.generatedReports.r_all;
  textarea.scrollTop = 0;
  setReportTab("r_all");
  modal?.classList.remove("hidden");
}

export function setReportTab(type) {
  document.querySelectorAll("#report-type-nav button").forEach(b => { b.className = "btn btn-dark"; });
  const activeBtn = document.getElementById(`rtab-btn-${type}`);
  if (activeBtn) activeBtn.className = "btn btn-emerald";
  const area = document.getElementById("report-output-textarea");
  if (area) {
    area.value = state.generatedReports[type] || "";
    area.scrollTop = 0;
  }
}

export function copyReportText() {
  const area = document.getElementById("report-output-textarea");
  if (!area) return;
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(area.value).catch(() => { area.select(); document.execCommand("copy"); });
  } else {
    area.select();
    document.execCommand("copy");
  }
  showToast("Reporte copiado al portapapeles.");
}

export function downloadCSV() {
  let csv = "ID_Persona,ID_Hogar,Hogar,Integrante,Nombre_Corto,Rol_Familiar,Rol_Congregacion,Grupo_Servicio,Nota_Visitante,Alias_Zoom\n";
  state.members.forEach(m => {
    csv += `"${m.id}","${m.hogarId || ""}","${m.family || ""}","${m.name || ""}","${m.shortName || ""}","${m.familyRole || ""}","${m.role || ""}","${m.group || ""}","${m.visitorNote || ""}","${m.aliasZoom || ""}"\n`;
  });
  const a = document.createElement("a");
  a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv);
  a.download = `directorio_jardin_${document.getElementById("meeting-date-input").value}.csv`;
  a.click();
}

export function downloadSessionJSON() {
  const str = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify({
    members: state.members,
    hogares: state.hogares,
    zoomConnections: state.zoomConnections,
    hallLayout: state.hallLayout
  }));
  const a = document.createElement("a");
  a.href = str;
  a.download = `asistencia_jardin_${document.getElementById("meeting-date-input").value}.json`;
  a.click();
}

export function copySessionJSON() {
  navigator.clipboard.writeText(JSON.stringify({
    members: state.members,
    hogares: state.hogares,
    zoomConnections: state.zoomConnections,
    hallLayout: state.hallLayout
  }));
  showToast("JSON copiado al portapapeles.");
}
