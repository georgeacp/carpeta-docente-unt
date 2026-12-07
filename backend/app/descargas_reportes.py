"""Exportación de los mismos datos que se presentan en la vista previa."""
from io import BytesIO
import re
from xml.sax.saxutils import escape

from app.reportes import Reporte

MAX_CELDA_EXCEL = 32_767
HOJA_TEXTO_COMPLETO = "Texto completo"
_ILEGAL_XML_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]")


def _limpiar_texto_xml(texto: str) -> str:
    return _ILEGAL_XML_RE.sub("", texto)


def _escribir_celda(hoja, fila: int, columna: int, valor, alineacion=None):
    if isinstance(valor, str):
        valor = _limpiar_texto_xml(valor)
    celda = hoja.cell(row=fila, column=columna, value=valor)
    # Los nombres y comentarios se escriben como texto, incluso si empiezan por "=".
    if isinstance(valor, str):
        celda.data_type = "s"
        if alineacion is not None:
            celda.alignment = alineacion
    return celda


def _estilizar_encabezado(hoja, Font, PatternFill):
    for celda in hoja[1]:
        celda.font = Font(color="FFFFFF", bold=True)
        celda.fill = PatternFill("solid", fgColor="16345D")


def excel(reporte: Reporte) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    libro = Workbook()
    hoja = libro.active
    hoja.title = "Reporte"
    for columna, (_, titulo) in enumerate(reporte.columnas, start=1):
        _escribir_celda(hoja, 1, columna, titulo)
    texto_multilinea = Alignment(vertical="top", wrap_text=True)
    textos_extensos: list[tuple[int, str, str]] = []
    for numero, fila in enumerate(reporte.filas, start=2):
        for columna, (clave, titulo_columna) in enumerate(reporte.columnas, start=1):
            valor = fila[clave]
            if isinstance(valor, str):
                texto = _limpiar_texto_xml(valor)
                if len(texto) > MAX_CELDA_EXCEL:
                    aviso = f"\n[Texto truncado por el límite de Excel; texto completo en la hoja '{HOJA_TEXTO_COMPLETO}' (fila {numero})]"
                    valor_celda = texto[: MAX_CELDA_EXCEL - len(aviso)] + aviso
                    textos_extensos.append((numero, titulo_columna, texto))
                else:
                    valor_celda = texto
                _escribir_celda(hoja, numero, columna, valor_celda, texto_multilinea)
            else:
                _escribir_celda(hoja, numero, columna, valor)

    _estilizar_encabezado(hoja, Font, PatternFill)
    for indice, (_, titulo) in enumerate(reporte.columnas, 1):
        anchos = (
            len(str(hoja.cell(row=n, column=indice).value or "").split("\n", 1)[0])
            for n in range(2, len(reporte.filas) + 2)
        )
        hoja.column_dimensions[get_column_letter(indice)].width = min(55, max(14, len(titulo) + 2, max(anchos, default=0) + 2))
    hoja.freeze_panes = "A2"
    hoja.auto_filter.ref = hoja.dimensions

    resumen = libro.create_sheet("Resumen")
    _escribir_celda(resumen, 1, 1, reporte.titulo)
    resumen.column_dimensions["A"].width = 30
    for indice, (etiqueta, valor) in enumerate((reporte.resumen or {}).items(), start=2):
        _escribir_celda(resumen, indice, 1, etiqueta)
        _escribir_celda(resumen, indice, 2, valor)

    if textos_extensos:
        extra = libro.create_sheet(HOJA_TEXTO_COMPLETO)
        for columna, titulo in enumerate(("Fila", "Columna", "Parte", "Contenido"), start=1):
            _escribir_celda(extra, 1, columna, titulo)
        _estilizar_encabezado(extra, Font, PatternFill)
        extra.freeze_panes = "A2"
        extra.column_dimensions["A"].width = 10
        extra.column_dimensions["B"].width = 24
        extra.column_dimensions["C"].width = 10
        extra.column_dimensions["D"].width = 55
        fila_extra = 2
        for fila_origen, titulo_columna, texto in textos_extensos:
            partes = [texto[i : i + MAX_CELDA_EXCEL] for i in range(0, len(texto), MAX_CELDA_EXCEL)]
            for parte, fragmento in enumerate(partes, start=1):
                _escribir_celda(extra, fila_extra, 1, fila_origen)
                _escribir_celda(extra, fila_extra, 2, titulo_columna)
                _escribir_celda(extra, fila_extra, 3, f"{parte}/{len(partes)}")
                _escribir_celda(extra, fila_extra, 4, fragmento, texto_multilinea)
                fila_extra += 1

    archivo = BytesIO()
    libro.save(archivo)
    return archivo.getvalue()


def ficha_pdf(reporte: Reporte) -> bytes:
    from reportlab.lib import colors, styles
    from reportlab.lib.pagesizes import A4
    from reportlab.platypus import LongTable, Paragraph, SimpleDocTemplate, TableStyle

    archivo = BytesIO()
    doc = SimpleDocTemplate(archivo, pagesize=A4, leftMargin=35, rightMargin=35, topMargin=36, bottomMargin=42)
    estilo = styles.getSampleStyleSheet()
    azul = colors.HexColor("#16345D")
    estilo["Title"].textColor = azul
    estilo["Title"].alignment = 0
    compacto = styles.ParagraphStyle("Ficha", parent=estilo["Normal"], fontSize=8.5, leading=12, splitLongWords=True)
    encabezado = styles.ParagraphStyle("EncabezadoFicha", parent=compacto, textColor=colors.white, fontName="Helvetica-Bold")

    def parrafo(valor, estilo_parrafo=compacto):
        return Paragraph(escape(_limpiar_texto_xml(str(valor))).replace("\n", "<br/>"), estilo_parrafo)

    partes = [parrafo("Carpeta Docente UNT · Detalle por docente", estilo["Title"])]
    if reporte.filas:
        partes.append(parrafo(reporte.filas[0]["docente"], estilo["Heading2"]))
    else:
        partes.append(parrafo("No se encontraron carpetas para los filtros aplicados.", estilo["Normal"]))

    carpetas = {}
    for fila in reporte.filas:
        clave = fila["semestre"], fila["curso"], fila["seccion"]
        carpetas.setdefault(clave, []).append(fila)

    for (semestre, curso, seccion), filas in carpetas.items():
        partes.append(parrafo(f"{semestre} · {curso} · Sección {seccion}", estilo["Heading3"]))
        tabla = [[parrafo(texto, encabezado) for texto in ("Formato", "Estado y versión", "Presentación y evaluación", "Observaciones")]]
        for fila in filas:
            presentacion = "\n".join(str(fila[k]) for k in ("hito", "presentacion", "dictamen") if fila[k])
            titulo = fila["titulo_presentado"]
            if titulo and titulo != fila["formato"]:
                presentacion += f"\nPresentado como {titulo}"
            formato = fila["formato"]
            if fila["catalogo"] == "Anterior":
                formato += "\nCatálogo anterior"
            estado = fila["estado"]
            if fila["version"]:
                estado += f'\nVersión {fila["version"]}'
            tabla.append([parrafo(v) for v in (formato, estado, presentacion or "Pendiente de presentación", fila["observaciones"])])
        detalle = LongTable(tabla, colWidths=[doc.width * tramo for tramo in (0.30, 0.17, 0.26, 0.27)], repeatRows=1, splitInRow=1)
        detalle.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), azul),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F0F4F9")]),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LINEBELOW", (0, 0), (-1, 0), 0.5, azul),
        ]))
        partes.append(detalle)

    def pie(canvas, documento):
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(azul)
        canvas.drawString(doc.leftMargin, 26, "Presentaciones en hora de Perú")
        canvas.drawRightString(A4[0] - doc.rightMargin, 26, f"Página {documento.page}")

    doc.build(partes, onFirstPage=pie, onLaterPages=pie)
    return archivo.getvalue()
