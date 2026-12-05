// importador-excel.js — Lector Excel/CSV (.xlsx, .xls, .csv) + Muerte Masiva para GanadoControl ERP
// Funciona como módulo externo sin modificar index.html.

(function () {
    const SHEETJS_CDN = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";

    function cargarSheetJS() {
        return new Promise((resolve, reject) => {
            if (window.XLSX) return resolve(window.XLSX);
            const script = document.createElement("script");
            script.src = SHEETJS_CDN;
            script.onload = () => resolve(window.XLSX);
            script.onerror = () => reject(new Error("No se pudo cargar la librería SheetJS. Verifica tu conexión."));
            document.head.appendChild(script);
        });
    }

    function normalizarTexto(val) {
        if (val === null || val === undefined) return "";
        return String(val)
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();
    }

    function limpiarChipRFID(val) {
        if (val === null || val === undefined || val === "") return "";
        if (typeof val === "number") {
            return val.toLocaleString("fullwide", { useGrouping: false }).trim();
        }
        return String(val).replace(/\.0$/, "").trim();
    }

    function normalizarCategoria(catRaw) {
        const c = normalizarTexto(catRaw);
        if (c === "maute") return "Maute";
        if (c === "mauta") return "Mauta";
        if (c === "becerro") return "Becerro";
        if (c === "becerra") return "Becerra";
        if (c === "novilla") return "Novilla";
        if (c.includes("ordeno")) return "Vaca Ordeño";
        if (c.includes("seca") || c.includes("escampa")) return "Vaca Seca / Escampa";
        if (c.includes("toro")) return "Toro Reproductor";
        return catRaw ? String(catRaw).trim() : "Maute";
    }

    function extraerRegistrosDeMatriz(matriz) {
        let filaHeaderIdx = -1;
        let mapaCols = {};

        for (let r = 0; r < Math.min(matriz.length, 15); r++) {
            const fila = matriz[r] || [];
            const tempMap = {};
            fila.forEach((celda, cIdx) => {
                const norm = normalizarTexto(celda);
                if (norm === "arete" || norm === "id" || norm === "numero") tempMap.arete = cIdx;
                else if (norm.includes("categ")) tempMap.categoria = cIdx;
                else if (norm.includes("chip") || norm.includes("rfid")) tempMap.chipRfid = cIdx;
                else if (norm.includes("peso")) tempMap.peso = cIdx;
                else if (norm.includes("color") || norm.includes("pelaje")) tempMap.color = cIdx;
                else if (norm.includes("coment") || norm.includes("obs") || norm.includes("nota")) tempMap.comentario = cIdx;
                else if (norm.includes("lote") || norm.includes("potrero")) tempMap.lote = cIdx;
                else if (norm.includes("finca")) tempMap.finca = cIdx;
            });

            if (tempMap.arete !== undefined && (tempMap.chipRfid !== undefined || tempMap.categoria !== undefined)) {
                filaHeaderIdx = r;
                mapaCols = tempMap;
                break;
            }
        }

        if (filaHeaderIdx === -1) {
            throw new Error("No se encontraron las columnas 'Arete' y 'ChipRFID' en el archivo Excel.");
        }

        const maxColTabla = Math.max(...Object.values(mapaCols));
        const notasGlobales = [];
        for (let r = filaHeaderIdx + 1; r < matriz.length; r++) {
            const fila = matriz[r] || [];
            for (let c = maxColTabla + 1; c < fila.length; c++) {
                const txt = fila[c] !== null && fila[c] !== undefined ? String(fila[c]).trim() : "";
                if (txt.length > 5 && !notasGlobales.includes(txt)) {
                    notasGlobales.push(txt);
                }
            }
        }

        const animales = [];
        for (let r = filaHeaderIdx + 1; r < matriz.length; r++) {
            const fila = matriz[r] || [];
            const areteRaw = fila[mapaCols.arete];
            if (areteRaw === null || areteRaw === undefined || String(areteRaw).trim() === "") continue;

            const arete = String(areteRaw).replace(/\.0$/, "").trim();
            const categoria = normalizarCategoria(mapaCols.categoria !== undefined ? fila[mapaCols.categoria] : "Maute");
            const chipRfid = limpiarChipRFID(mapaCols.chipRfid !== undefined ? fila[mapaCols.chipRfid] : "");
            const pesoVal = mapaCols.peso !== undefined ? Number(fila[mapaCols.peso]) : NaN;
            const peso = !isNaN(pesoVal) && pesoVal > 0 ? pesoVal : 0;
            const color = mapaCols.color !== undefined && fila[mapaCols.color] ? String(fila[mapaCols.color]).trim() : "";
            const comentario = mapaCols.comentario !== undefined && fila[mapaCols.comentario] ? String(fila[mapaCols.comentario]).trim() : "";
            const lote = mapaCols.lote !== undefined && fila[mapaCols.lote] ? String(fila[mapaCols.lote]).trim() : "General";
            const finca = mapaCols.finca !== undefined && fila[mapaCols.finca] ? String(fila[mapaCols.finca]).trim() : "";

            animales.push({ arete, categoria, chipRfid, peso, color, comentario, lote, finca });
        }

        return { animales, notasGlobales };
    }

    async function procesarArchivoExcelOCSV(event) {
        const file = event.target.files[0];
        if (!file) return;

        try {
            if (!window.__GC_FB) {
                throw new Error("La conexión con Firebase aún no está lista. Intenta de nuevo en unos segundos.");
            }

            window.mostrarToast && window.mostrarToast(`Leyendo "${file.name}"...`, "info");
            const XLSX = await cargarSheetJS();
            const buffer = await file.arrayBuffer();
            const workbook = XLSX.read(buffer, { type: "array", raw: true });
            const primeraHoja = workbook.SheetNames[0];
            const matriz = XLSX.utils.sheet_to_json(workbook.Sheets[primeraHoja], { header: 1, defval: null });

            const { animales, notasGlobales } = extraerRegistrosDeMatriz(matriz);
            if (!animales.length) {
                throw new Error("El archivo no contiene filas de animales válidas.");
            }

            const { db, collection, doc, addDoc, updateDoc, serverTimestamp } = window.__GC_FB;
            const hoy = window.hoyISO ? window.hoyISO() : new Date().toISOString().split("T")[0];
            const fincaDefecto = window.fincaActual && window.fincaActual !== "Global" ? window.fincaActual : "Agua Clara";
            const esTest = !!window.modoTestActivo;
            const notaGlobalTexto = notasGlobales.join(" | ");

            let creados = 0;
            let actualizados = 0;

            for (const item of animales) {
                const fincaFinal = item.finca || fincaDefecto;
                const existente = (window.inventarioCache || []).find(a =>
                    (item.chipRfid && a.chipRfid === item.chipRfid) ||
                    (a.arete && String(a.arete).trim() === item.arete && (a.finca || "Agua Clara") === fincaFinal)
                );

                let aplicaNotaGlobal = false;
                if (notaGlobalTexto) {
                    const normNota = normalizarTexto(notaGlobalTexto);
                    const normCat = normalizarTexto(item.categoria);
                    if (normNota.includes("todos") && (normNota.includes(normCat) || (!normNota.includes("maut") && !normNota.includes("becerr")))) {
                        aplicaNotaGlobal = true;
                    }
                }

                if (existente) {
                    const nuevosPesajes = [...(existente.pesajes || [])];
                    if (item.peso > 0) {
                        nuevosPesajes.push({ fecha: hoy, peso: item.peso, gdp: 0 });
                    }
                    const nuevoRepro = [...(existente.historialRepro || [])];
                    if (aplicaNotaGlobal) {
                        nuevoRepro.push({ tipo: "Sanidad Excel", fecha: hoy, detalle: notaGlobalTexto });
                    }

                    await updateDoc(doc(db, "animales", existente.id), {
                        categoria: item.categoria || existente.categoria,
                        chipRfid: item.chipRfid || existente.chipRfid || "",
                        color: item.color || existente.color || "",
                        observaciones: item.comentario || existente.observaciones || "",
                        pesajes: nuevosPesajes,
                        historialRepro: nuevoRepro
                    });
                    actualizados++;
                } else {
                    const historialRepro = [];
                    if (aplicaNotaGlobal) {
                        historialRepro.push({ tipo: "Sanidad Excel", fecha: hoy, detalle: notaGlobalTexto });
                    }
                    if (item.comentario) {
                        historialRepro.push({ tipo: "Observación Ingreso", fecha: hoy, detalle: item.comentario });
                    }

                    await addDoc(collection(db, "animales"), {
                        arete: item.arete,
                        finca: fincaFinal,
                        lote: item.lote || "General",
                        chipRfid: item.chipRfid,
                        categoria: item.categoria,
                        color: item.color,
                        observaciones: item.comentario,
                        nacimiento: "",
                        padre: "",
                        madre: "",
                        estado: "Activo/Creciendo",
                        estadoSalud: "🟢 Sano",
                        pesajes: item.peso > 0 ? [{ fecha: hoy, peso: item.peso, gdp: 0 }] : [],
                        historialRepro,
                        isTest: esTest,
                        creadoEn: serverTimestamp()
                    });
                    creados++;
                }
            }

            if (window.registrarBitacora) {
                const resumenNota = notaGlobalTexto ? ` | Nota: ${notaGlobalTexto}` : "";
                await window.registrarBitacora(
                    "Inventario",
                    `Importación Excel (${file.name}): ${creados} nuevos, ${actualizados} actualizados${resumenNota}`
                );
            }

            event.target.value = "";
            window.mostrarToast &&
                window.mostrarToast(`✅ Excel procesado: ${creados} animales creados y ${actualizados} actualizados.`, "success");
        } catch (err) {
            console.error("Error importando Excel:", err);
            event.target.value = "";
            window.mostrarToast && window.mostrarToast(`❌ Error al leer Excel: ${err.message}`, "error");
        }
    }

    // =========================================================================
    // MUERTE MASIVA DE ANIMALES SELECCIONADOS (EN MODAL ⚡ ACCIÓN MASIVA)
    // =========================================================================
    function configurarMuerteMasiva() {
        const selectTipo = document.getElementById("m-tipo");
        const formMasivo = document.getElementById("form-masivo");
        const btnSubmit = document.getElementById("btn-submit-masivo");
        if (!selectTipo || !formMasivo || !btnSubmit) return;

        // 1. Añadir opción "Muerte" al selector de Acción Masiva si no existe
        if (!Array.from(selectTipo.options).some(o => o.value === "Muerte")) {
            const opt = document.createElement("option");
            opt.value = "Muerte";
            opt.textContent = "☠️ Registrar Muerte Masiva (Mortalidad)";
            selectTipo.appendChild(opt);
        }

        // 2. Crear contenedor de campos para Muerte Masiva dentro del modal
        let divMuerte = document.getElementById("m-div-muerte");
        if (!divMuerte) {
            divMuerte = document.createElement("div");
            divMuerte.id = "m-div-muerte";
            divMuerte.className = "form-field";
            divMuerte.style.cssText = "display:none; background:#fef2f2; border:1px solid #fecaca; padding:12px; border-radius:8px; margin-top:10px;";
            const hoy = window.hoyISO ? window.hoyISO() : new Date().toISOString().split("T")[0];
            divMuerte.innerHTML = `
                <div style="margin-bottom:10px;">
                    <label style="color:#991b1b; font-weight:700; display:block; margin-bottom:4px;">📅 Fecha de Muerte</label>
                    <input type="date" id="m-muerte-fecha" value="${hoy}" style="width:100%; padding:8px; border-radius:6px; border:1px solid #fca5a5;">
                </div>
                <div style="margin-bottom:8px;">
                    <label style="color:#991b1b; font-weight:700; display:block; margin-bottom:4px;">☠️ Causa / Motivo de Muerte</label>
                    <input type="text" id="m-muerte-causa" list="lista-causas-muerte" placeholder="Ej. Timpanismo, Picadura de culebra, Clostridiosis..." style="width:100%; padding:8px; border-radius:6px; border:1px solid #fca5a5;">
                    <datalist id="lista-causas-muerte">
                        <option value="Timpanismo / Empaste">
                        <option value="Picadura de culebra">
                        <option value="Clostridiosis / Carbón">
                        <option value="Hemoparásitos (Anaplasma / Babesia)">
                        <option value="Parto distócico / Post-parto">
                        <option value="Accidente / Fractura">
                        <option value="Causa desconocida en potrero">
                    </datalist>
                </div>
                <div>
                    <label style="color:#7f1d1d; font-size:0.8rem; font-weight:600; display:block; margin-bottom:4px;">Nota adicional (Opcional)</label>
                    <input type="text" id="m-muerte-nota" placeholder="Ej. Potrero 2, hallados en ronda de la mañana" style="width:100%; padding:7px; border-radius:6px; border:1px solid #fca5a5;">
                </div>
            `;
            btnSubmit.parentNode.insertBefore(divMuerte, btnSubmit);
        }

        // 3. Controlar visibilidad de paneles al cambiar el selector
        selectTipo.removeAttribute("onchange");
        selectTipo.addEventListener("change", () => {
            const val = selectTipo.value;
            const divVac = document.getElementById("m-div-vacuna");
            const divDes = document.getElementById("m-div-destete");
            const divLot = document.getElementById("m-div-lote");

            if (divVac) divVac.style.display = val === "Sanidad" ? "block" : "none";
            if (divDes) divDes.style.display = val === "Destete" ? "block" : "none";
            if (divLot) divLot.style.display = val === "MoverLote" ? "block" : "none";
            divMuerte.style.display = val === "Muerte" ? "block" : "none";

            if (val === "Muerte") {
                btnSubmit.style.background = "#dc2626";
                btnSubmit.textContent = "☠️ Confirmar Muerte de Seleccionados";
            } else {
                btnSubmit.style.background = "#eab308";
                btnSubmit.textContent = "Ejecutar Acción a Todos";
            }
        });

        // 4. Interceptar submit en fase de captura cuando Tipo === "Muerte"
        formMasivo.addEventListener("submit", async (e) => {
            if (selectTipo.value !== "Muerte") return;

            e.preventDefault();
            e.stopImmediatePropagation();

            const ids = Array.from(document.querySelectorAll(".chk-animal:checked")).map(c => c.value);
            if (!ids.length) {
                window.mostrarToast && window.mostrarToast("Selecciona al menos un animal en la tabla.", "warning");
                return;
            }

            const fechaSalida = document.getElementById("m-muerte-fecha").value || (window.hoyISO ? window.hoyISO() : new Date().toISOString().split("T")[0]);
            const causa = document.getElementById("m-muerte-causa").value.trim() || "Muerte registrada en lote";
            const nota = document.getElementById("m-muerte-nota").value.trim();

            if (!confirm(`⚠️ ¿Confirmas registrar como MUERTOS a ${ids.length} animales seleccionados?\nCausa: ${causa}\nFecha: ${fechaSalida}`)) {
                return;
            }

            try {
                const { db, doc, updateDoc } = window.__GC_FB;
                const aretesProcesados = [];

                for (const id of ids) {
                    const animal = (window.inventarioCache || []).find(x => x.id === id);
                    if (!animal) continue;

                    const historialRepro = [
                        ...(animal.historialRepro || []),
                        { tipo: "Muerte", fecha: fechaSalida, detalle: `${causa}${nota ? " • " + nota : ""}` }
                    ];

                    await updateDoc(doc(db, "animales", id), {
                        estado: "Baja (Vendido/Muerto)",
                        tipoSalida: "Muerte",
                        fechaSalida,
                        pesoVivoSalida: 0,
                        pesoCanalSalida: 0,
                        rendimientoCanal: 0,
                        precioKgSalida: 0,
                        montoVenta: 0,
                        motivoBaja: causa,
                        notaSalida: nota,
                        historialRepro
                    });

                    aretesProcesados.push(`#${animal.arete}`);
                }

                if (window.registrarBitacora) {
                    await window.registrarBitacora(
                        "Ventas y Bajas",
                        `Muerte masiva (${ids.length} animales): ${aretesProcesados.join(", ")} • Causa: ${causa}`
                    );
                }

                const chkAll = document.getElementById("chk-all");
                if (chkAll) chkAll.checked = false;

                document.getElementById("modal-masivo").style.display = "none";
                selectTipo.value = "Sanidad";
                selectTipo.dispatchEvent(new Event("change"));

                window.mostrarToast && window.mostrarToast(`☠️ ${ids.length} animales registrados en mortalidad.`, "warning");
            } catch (err) {
                console.error("Error en muerte masiva:", err);
                window.mostrarToast && window.mostrarToast(`❌ Error al registrar muertes: ${err.message}`, "error");
            }
        }, true);
    }

    function inicializarModuloExterno() {
        const input = document.getElementById("input-importar-csv");
        if (input) {
            input.setAttribute("accept", ".xlsx,.xls,.csv");
            const btn = input.nextElementSibling;
            if (btn && btn.tagName === "BUTTON") {
                btn.textContent = "⬆️ Importar Excel / CSV";
                btn.title = "Importar planilla Excel (.xlsx, .xls) o CSV del lector RFID";
            }
            input.removeAttribute("onchange");
            input.addEventListener("change", procesarArchivoExcelOCSV);
        }

        configurarMuerteMasiva();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", inicializarModuloExterno);
    } else {
        inicializarModuloExterno();
    }
})();
