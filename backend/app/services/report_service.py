import csv
import io
from datetime import datetime, timezone
from typing import Any, Dict, List

from reportlab.graphics.charts.barcharts import VerticalBarChart
from reportlab.graphics.shapes import Drawing, Rect, String
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


NAVY = colors.HexColor("#0F2942")
TEAL = colors.HexColor("#0E7490")
SLATE = colors.HexColor("#475569")
LIGHT_BG = colors.HexColor("#F1F5F9")
BORDER = colors.HexColor("#CBD5E1")


def _build_styles():
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "AtmosTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=17,
        textColor=NAVY,
        spaceAfter=6,
    )
    subtitle_style = ParagraphStyle(
        "AtmosSubtitle",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        textColor=SLATE,
        spaceAfter=12,
    )
    h2_style = ParagraphStyle(
        "AtmosH2",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=12,
        textColor=TEAL,
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "AtmosBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        leading=13.5,
        textColor=colors.HexColor("#1E293B"),
        spaceAfter=6,
    )
    return title_style, subtitle_style, h2_style, body_style


def _styled_table(data: List[List[Any]], col_widths: List[float] = None) -> Table:
    tbl = Table(data, colWidths=col_widths, repeatRows=1)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, 0), 8.5),
                ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
                ("FONTSIZE", (0, 1), (-1, -1), 8.2),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT_BG]),
                ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 4.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ]
        )
    )
    return tbl


def _make_bar_chart(labels: List[str], values: List[float], title: str) -> Drawing:
    drawing = Drawing(460, 175)
    drawing.add(Rect(0, 0, 460, 175, fillColor=colors.HexColor("#F8FAFC"), strokeColor=BORDER, strokeWidth=0.6))
    drawing.add(String(14, 158, title, fontName="Helvetica-Bold", fontSize=9.5, fillColor=NAVY))

    if not values:
        return drawing

    chart = VerticalBarChart()
    chart.x = 42
    chart.y = 32
    chart.height = 112
    chart.width = 400
    chart.data = [values]
    chart.bars[0].fillColor = TEAL
    chart.valueAxis.valueMin = 0
    chart.valueAxis.valueMax = max(values) * 1.18 if max(values) > 0 else 10
    chart.valueAxis.labels.fontSize = 7.5
    chart.categoryAxis.categoryNames = [lbl[:12] for lbl in labels]
    chart.categoryAxis.labels.fontSize = 7
    chart.categoryAxis.labels.angle = 20
    chart.categoryAxis.labels.boxAnchor = "ne"
    drawing.add(chart)
    return drawing


def _header_block(story, title: str, subtitle: str, styles):
    title_style, subtitle_style, _, _ = styles
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    story.append(Paragraph("ATMOS3D · PLATAFORMA DE MONITOREO DE CONTAMINACIÓN DEL AIRE", subtitle_style))
    story.append(Paragraph(title, title_style))
    story.append(
        Paragraph(
            f"{subtitle}<br/>Generado: {now_str} · UPChiapas · Cálculo de Varias Variables 4C · "
            "Equipo: Carlos de Jesús Martínez Pineda (253432) y Carlos Alarcón Valencia",
            subtitle_style,
        )
    )
    story.append(Spacer(1, 0.2 * cm))


def generate_pollutant_report_pdf(
    pollutant: str,
    unit: str,
    stats: Dict[str, Any],
    station_ranking: List[Dict[str, Any]],
    recent_rows: List[Dict[str, Any]],
    period_label: str,
) -> bytes:
    """RF-09.1: Reporte técnico PDF de concentraciones por contaminante."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, leftMargin=1.8 * cm, rightMargin=1.8 * cm, topMargin=1.6 * cm, bottomMargin=1.6 * cm)
    styles = _build_styles()
    _, _, h2_style, body_style = styles
    story = []

    _header_block(
        story,
        f"Reporte de Concentraciones: {pollutant} ({unit})",
        f"Periodo analizado: {period_label}",
        styles,
    )

    story.append(Paragraph("1. Resumen Estadístico General", h2_style))
    summary_table = [
        ["Indicador", "Valor", "Indicador", "Valor"],
        ["Concentración máxima", f"{stats['max']} {unit}", "Concentración promedio", f"{stats['avg']} {unit}"],
        ["Concentración mínima", f"{stats['min']} {unit}", "Total de mediciones", str(stats["count"])],
    ]
    story.append(_styled_table(summary_table, [4.6 * cm, 3.8 * cm, 4.6 * cm, 4.0 * cm]))
    story.append(Spacer(1, 0.4 * cm))

    if station_ranking:
        story.append(Paragraph("2. Ranking por Estación de Monitoreo", h2_style))
        labels = [r["station_code"] for r in station_ranking[:10]]
        vals = [float(r["avg"]) for r in station_ranking[:10]]
        story.append(_make_bar_chart(labels, vals, f"Promedio de {pollutant} ({unit}) por estación"))
        story.append(Spacer(1, 0.3 * cm))

        rank_rows = [["Código", "Estación", "Prom.", "Máx.", "Mín.", "Nivel Riesgo"]]
        for r in station_ranking:
            rank_rows.append(
                [
                    r["station_code"],
                    r["station_name"][:34],
                    f"{r['avg']} {unit}",
                    f"{r['max']} {unit}",
                    f"{r['min']} {unit}",
                    r["risk_level"],
                ]
            )
        story.append(_styled_table(rank_rows, [2.3 * cm, 5.5 * cm, 2.2 * cm, 2.2 * cm, 2.1 * cm, 2.9 * cm]))

    if recent_rows:
        story.append(Spacer(1, 0.4 * cm))
        story.append(Paragraph("3. Últimas Mediciones Registradas", h2_style))
        m_rows = [["Fecha / Hora", "Estación", "Valor", "Unidad", "Origen"]]
        for m in recent_rows[:25]:
            m_rows.append([m["measured_at"][:16].replace("T", " "), m["station_name"][:34], str(m["value"]), m["unit"], m["source"]])
        story.append(_styled_table(m_rows, [3.6 * cm, 6.2 * cm, 2.4 * cm, 2.2 * cm, 2.8 * cm]))

    story.append(Spacer(1, 0.4 * cm))
    story.append(
        Paragraph(
            "Nota metodológica: Los valores listados en las tablas corresponden a mediciones reales capturadas en las estaciones registradas.",
            body_style,
        )
    )
    doc.build(story)
    return buf.getvalue()


def generate_station_report_pdf(
    station: Dict[str, Any],
    pollutant_summary: List[Dict[str, Any]],
    meteo_summary: Dict[str, Any],
    recent_measurements: List[Dict[str, Any]],
) -> bytes:
    """RF-09.2: Reporte técnico PDF por estación de monitoreo."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, leftMargin=1.8 * cm, rightMargin=1.8 * cm, topMargin=1.6 * cm, bottomMargin=1.6 * cm)
    styles = _build_styles()
    _, _, h2_style, body_style = styles
    story = []

    _header_block(
        story,
        f"Reporte Técnico de Estación: {station['name']} ({station['code']})",
        f"Ubicación: {station['location']}",
        styles,
    )

    story.append(Paragraph("1. Ficha Geográfica y Operativa", h2_style))
    meta_rows = [
        ["Código", station["code"], "Estado", "Activa" if station["is_active"] else "Inactiva"],
        ["Latitud", f"{station['latitude']:.5f}°", "Longitud", f"{station['longitude']:.5f}°"],
        ["Elevación", f"{station['elevation_msnm']} m.s.n.m.", "Temp. promedio", f"{meteo_summary.get('avg_temp_c', 'N/D')} °C"],
        ["Viento promedio", f"{meteo_summary.get('avg_wind_ms', 'N/D')} m/s", "Dirección dom.", str(meteo_summary.get("dominant_cardinal", "N/D"))],
    ]
    story.append(_styled_table(meta_rows, [3.4 * cm, 5.1 * cm, 3.6 * cm, 5.1 * cm]))

    story.append(Spacer(1, 0.35 * cm))
    story.append(Paragraph("2. Concentraciones por Contaminante", h2_style))
    p_rows = [["Contaminante", "Unidad", "Promedio", "Máximo", "Mínimo", "Mediciones", "Nivel"]]
    for item in pollutant_summary:
        p_rows.append(
            [
                item["pollutant"],
                item["unit"],
                str(item["avg"]),
                str(item["max"]),
                str(item["min"]),
                str(item["count"]),
                item["risk_level"],
            ]
        )
    story.append(_styled_table(p_rows, [2.6 * cm, 2.0 * cm, 2.3 * cm, 2.3 * cm, 2.3 * cm, 2.3 * cm, 3.4 * cm]))

    if recent_measurements:
        story.append(Spacer(1, 0.35 * cm))
        story.append(Paragraph("3. Historial Reciente", h2_style))
        r_rows = [["Fecha / Hora", "Contaminante", "Valor", "Unidad", "Origen"]]
        for m in recent_measurements[:25]:
            r_rows.append([m["measured_at"][:16].replace("T", " "), m["pollutant"], str(m["value"]), m["unit"], m["source"]])
        story.append(_styled_table(r_rows, [4.2 * cm, 3.2 * cm, 3.0 * cm, 3.0 * cm, 3.8 * cm]))

    story.append(Spacer(1, 0.3 * cm))
    story.append(Paragraph(f"Descripción de estación: {station.get('description') or 'Sin descripción adicional.'}", body_style))
    doc.build(story)
    return buf.getvalue()


def generate_critical_zones_report_pdf(
    pollutant: str,
    unit: str,
    spatial_result: Dict[str, Any],
) -> bytes:
    """RF-07.7 & RF-06.9: Reporte PDF de zonas críticas y mapa interpolado (IDW/Kriging)."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, leftMargin=1.8 * cm, rightMargin=1.8 * cm, topMargin=1.6 * cm, bottomMargin=1.6 * cm)
    styles = _build_styles()
    _, _, h2_style, body_style = styles
    story = []

    math_d = spatial_result["math_details"]
    _header_block(
        story,
        f"Reporte de Zonas Críticas e Interpolación Espacial — {pollutant}",
        f"Método matemático: {math_d['method']} · Estaciones usadas: {math_d['stations_used']}",
        styles,
    )

    story.append(Paragraph("1. Diferenciación entre Mediciones Reales y Estimación Espacial", h2_style))
    story.append(Paragraph(spatial_result["estimation_disclaimer"], body_style))

    rs = spatial_result["real_stats"]
    es = spatial_result["estimated_stats"]
    comp_rows = [
        ["Métrica", f"Mediciones Reales ({unit})", f"Superficie Estimada ({unit})"],
        ["Máximo", str(rs["max"]), str(es["max"])],
        ["Mínimo", str(rs["min"]), str(es["min"])],
        ["Promedio", str(rs["avg"]), str(es["avg"])],
        ["Desviación estándar", str(rs["std"]), str(es["std"])],
    ]
    story.append(_styled_table(comp_rows, [5.8 * cm, 5.7 * cm, 5.7 * cm]))

    story.append(Spacer(1, 0.3 * cm))
    story.append(Paragraph("2. Parámetros Matemáticos (Cálculo de Varias Variables)", h2_style))
    m_rows = [["Parámetro", "Valor"]]
    for k, v in math_d.items():
        m_rows.append([str(k), str(v)])
    story.append(_styled_table(m_rows, [6.2 * cm, 11.0 * cm]))

    story.append(Spacer(1, 0.3 * cm))
    story.append(Paragraph("3. Puntos Críticos / Zonas de Mayor Concentración Detectadas", h2_style))
    h_rows = [["#", "Latitud", "Longitud", f"Estimado ({unit})", "Nivel Riesgo", "Estación Cercana"]]
    for idx, hp in enumerate(spatial_result["hotspots"][:10], start=1):
        h_rows.append(
            [
                str(idx),
                f"{hp['latitude']:.4f}",
                f"{hp['longitude']:.4f}",
                str(hp["estimated_value"]),
                hp["risk_level"],
                f"{hp['nearest_station'][:24]} ({hp['distance_to_nearest_station_km']} km)",
            ]
        )
    story.append(_styled_table(h_rows, [1.0 * cm, 2.3 * cm, 2.5 * cm, 2.6 * cm, 3.2 * cm, 5.6 * cm]))

    story.append(Spacer(1, 0.3 * cm))
    story.append(Paragraph("4. Estaciones con Mayores Registros Reales", h2_style))
    st_rows = [["Código", "Estación", "Elevación", f"Medición Real ({unit})", "Clasificación"]]
    for s in spatial_result["measured_stations"][:10]:
        st_rows.append(
            [
                s["station_code"],
                s["station_name"][:32],
                f"{s['elevation_msnm']} m",
                str(s["value"]),
                s["classification"]["level"],
            ]
        )
    story.append(_styled_table(st_rows, [2.4 * cm, 6.0 * cm, 2.4 * cm, 3.2 * cm, 3.2 * cm]))

    doc.build(story)
    return buf.getvalue()


def rows_to_csv_bytes(headers: List[str], rows: List[List[Any]]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    writer.writerows(rows)
    return buf.getvalue().encode("utf-8-sig")
