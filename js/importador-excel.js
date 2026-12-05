// importador-excel.js — Lector e Importador Inteligente de Excel (.xlsx / .xls / .csv) para GanadoControl ERP
// No requiere modificar index.html: intercepta el botón "Importar" y carga SheetJS dinámicamente.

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

        // 1. Buscar dinámicamente la fila de encabezados (soporta columnas vacías a la izquierda)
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

        // 2. Detectar notas globales colocadas en columnas sueltas fuera de la tabla (ej. columna I en chip control 1.xlsx)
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

        // 3. Extraer animales fila por fila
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

            animales.push({
                arete,
                categoria,
                chipRfid,
                peso,
                color,
                comentario,
                lote,
                finca
            });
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
                // Buscar si ya existe por ChipRFID o por Arete en el caché activo para actualizar sin duplicar
                const existente = (window.inventarioCache || []).find(a =>
                    (item.chipRfid && a.chipRfid === item.chipRfid) ||
                    (a.arete && String(a.arete).trim() === item.arete && (a.finca || "Agua Clara") === fincaFinal)
                );

                // Determinar si la nota global aplica a esta categoría (ej. Minerfun y Desparasitante a Maute y Mauta)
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

    function engancharInputImportacion() {
        const input = document.getElementById("input-importar-csv");
        if (!input) return;

        // Aceptar .xlsx, .xls y .csv
        input.setAttribute("accept", ".xlsx,.xls,.csv");

        // Actualizar texto del botón sin modificar index.html
        const btn = input.nextElementSibling;
        if (btn && btn.tagName === "BUTTON") {
            btn.textContent = "⬆️ Importar Excel / CSV";
            btn.title = "Importar planilla Excel (.xlsx, .xls) o CSV del lector RFID";
        }

        // Reemplazar listener inline por el procesador universal Excel + CSV
        input.removeAttribute("onchange");
        input.addEventListener("change", procesarArchivoExcelOCSV);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", engancharInputImportacion);
    } else {
        engancharInputImportacion();
    }
})();
