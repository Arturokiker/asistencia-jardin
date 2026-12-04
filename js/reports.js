// Generador de reportes para WhatsApp y exportación CSV / JSON
import { state, isVisitor, getCurrentMeetingType, showToast } from "./state.js";

export function openReportModal() {
  const d = document.getElementById("meeting-date-input").value;
  const t = getCurrentMeetingType();
  const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const presencialMembers = state.members.filter(a => a.location && a.location !== "zoom");
  const zoomMembers = state.members.filter(a => a.location === "zoom");
  const allPresent = state.members.filter(a => a.location);
  const allAbsent = state.members.filter(a => !a.location);

  const totalPresential = presencialMembers.length;
  const totalZoom = zoomMembers.length;
  const grandTotal = allPresent.length;

  const totalPubs = allPresent.filter(a => a.role !== "Menor" && !isVisitor(a)).length;
  const totalMenores = allPresent.filter(a => a.role === "Menor").length;
  const totalVisitantes = allPresent.filter(a => isVisitor(a)).length;

  function buildDetailedGroupSections(attendeesSubset, isGlobal) {
    let text = "";
    let globalNum = 1;
    let pPresentTotal = 0;
    let pAbsentTotal = 0;
    let mCount = 0;
    let vCount = 0;

    for (let g = 1; g <= 5; g++) {
      const gKey = `Grupo ${g}`;
      // Visitantes nunca se incluyen en Grupos 1-5
      const gPresent = attendeesSubset.filter(a => !isVisitor(a) && a.group === gKey);
      const gAbsent = allAbsent.filter(a => !isVisitor(a) && a.group === gKey && a.role !== "Menor");

      text += `*GRUPO ${g}*\n`;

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

            const locTag = isGlobal ? (person.location === "zoom" ? " [Zoom]" : "") : "";
            const prefix = pIdx === 0 ? "- " : "------ ";
            text += `${prefix}${globalNum}. ${person.shortName || person.name}${roleTag}${locTag}\n`;
            globalNum++;
          });
        });

        text += `\n*Total Presentes Grupo ${g} = ${gPubs} publicadores*\n`;
      } else {
        text += `- (Sin publicadores presentes)\n*Total Presentes Grupo ${g} = 0*\n`;
      }

      if (gAbsent.length > 0) {
        pAbsentTotal += gAbsent.length;
        text += `\n*Ausentes Grupo ${g} (${gAbsent.length}):*\n`;
        gAbsent.forEach(abs => {
          text += `  • ${abs.shortName || abs.name}\n`;
        });
      } else {
        text += `\n*Ausentes Grupo ${g}:* 0 (¡Todos presentes!)\n`;
      }

      text += `\n───────────────────────────\n\n`;
    }

    const others = attendeesSubset.filter(a => isVisitor(a) || (a.role === "Menor" && (!a.group || a.group === "Menor")));
    if (others.length > 0) {
      text += `*MENORES Y VISITANTES*\n`;
      others.forEach(person => {
        const isVis = isVisitor(person);
        const roleTag = isVis ? " (Visitante)" : " (Menor)";
        if (isVis) vCount++;
        else mCount++;
        const locTag = isGlobal ? (person.location === "zoom" ? " [Zoom]" : "") : "";
        text += `- ${globalNum}. ${person.shortName || person.name}${roleTag}${locTag}\n`;
        globalNum++;
      });
      text += `\n`;
    }

    return { text, totalCount: globalNum - 1, pPresentTotal, pAbsentTotal, mCount, vCount };
  }

  const fullData = buildDetailedGroupSections(allPresent, true);
  let r_all = `*REPORTE DE ASISTENCIA - CONGREGACIÓN JARDÍN*\n*Fecha:* ${d}\n*Reunión:* ${t}\n*Hora:* ${time}\n\n`;
  r_all += `📊 *CONSOLIDADO GENERAL*\n`;
  r_all += `• Salón (Presencial): *${totalPresential}*\n`;
  r_all += `• Zoom (Virtual): *${totalZoom}*\n`;
  r_all += `🔥 *GRAN TOTAL PRESENTES:* *${grandTotal}*\n`;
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

  const salonData = buildDetailedGroupSections(presencialMembers, false);
  let r_salon = `*REPORTE ASISTENCIA SALÓN (PRESENCIAL)*\n*Fecha:* ${d}\n*Reunión:* ${t}\n*Hora:* ${time}\n\n`;
  r_salon += salonData.text;
  r_salon += `*Total Menores = ${salonData.mCount}*\n`;
  r_salon += `*Total Visitantes = ${salonData.vCount}*\n`;
  r_salon += `*Total Publicadores = ${salonData.pPresentTotal}*\n\n`;
  r_salon += `*TOTAL ASISTENCIA SALÓN:* ${salonData.totalCount}`;

  let r1 = `--- REPORTE 1: EVALUACIÓN Y ANÁLISIS INTERNO ---\n\n`;
  r1 += `1. Conexiones Excluidas de Cabina / Operativas:\n   - Audio/Vídeo Salón del Reino (Cabina de transmisión)\n   - Anfitrión / Acomodador\n\n`;
  r1 += `2. Balance General:\n`;
  r1 += `   - Presencial en Salón: ${totalPresential}\n`;
  r1 += `   - Virtual en Zoom: ${totalZoom}\n`;
  r1 += `   - Gran Total Presentes: ${grandTotal}\n`;
  r1 += `   - Total Publicadores Faltantes: ${fullData.pAbsentTotal}\n`;

  let r3 = `--- REPORTE 3: VALIDACIÓN Y APRENDIZAJE ---\n\n`;
  r3 += `1. Conexiones operativas excluidas del conteo normativo.\n`;
  r3 += `2. Salvedades de WhatsApp cruzadas contra presencia en Zoom.\n`;
  r3 += `3. Nombres cortos y roles cotejados contra la Base de Datos maestra.\n`;

  state.generatedReports = { r_all, r_zoom, r_salon, r1, r3 };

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
