// PDF de proformas con la marca (jsPDF se carga solo al generar el PDF).
// Montos en bolivianos y su equivalente en dólares con el tipo de cambio guardado en la proforma.
import { cantidadItem, calcularTotales, fechaVencimiento } from '@reportes/proformas.js'
import { formatearBs, formatearFecha, formatearNumero, formatearTC, formatearUSD, tcVista } from '@ui/formatos.js'

export async function generarPdfProforma(p, empresa = {}, condiciones = '') {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'mm', format: 'letter' })
  const ancho = doc.internal.pageSize.getWidth()
  const alto = doc.internal.pageSize.getHeight()
  const verde = [11, 74, 34]
  const cereza = [226, 11, 13]
  const texto = [19, 36, 26]
  const gris = [85, 96, 90]
  const crema = [253, 251, 244]

  // Franja de documento de la casa: verde a la izquierda con filete rojo
  doc.setFillColor(...verde)
  doc.rect(0, 0, 5, alto, 'F')
  doc.setFillColor(...cereza)
  doc.rect(5, 0, 1.4, alto, 'F')

  // Signo de la empresa: plancha con veta
  doc.setFillColor(...verde)
  doc.roundedRect(16, 12, 13, 13, 3, 3, 'F')
  doc.setFillColor(...crema)
  doc.roundedRect(18.6, 15.6, 7.8, 5.8, 0.8, 0.8, 'F')
  doc.setFillColor(...cereza)
  doc.circle(26.2, 15.6, 1.1, 'F')
  doc.setTextColor(...texto)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.text(empresa.nombre ?? 'Jerusalén S.R.L.', 33, 18)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...gris)
  doc.text(empresa.lema ?? 'Mármol · Granito · Cuarzo · Piedra sinterizada', 33, 23)
  doc.text([empresa.direccion, [empresa.telefono && `Tel. ${empresa.telefono}`, empresa.whatsapp && `WhatsApp ${empresa.whatsapp}`].filter(Boolean).join(' · '), empresa.nit && `NIT ${empresa.nit}`].filter(Boolean), ancho - 14, 14, { align: 'right' })
  doc.setDrawColor(...[226, 230, 220])
  doc.setLineWidth(0.3)
  doc.line(16, 31, ancho - 14, 31)

  // Datos de la proforma
  doc.setTextColor(...verde)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.text('Proforma', 16, 43)
  doc.setFontSize(10.5)
  doc.setTextColor(...texto)
  doc.text(p.codigo, 16, 49)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  const filas = [['Cliente', p.cliente], ['Teléfono', p.cliente_telefono || '—'], ['NIT / CI', p.cliente_nit || '—']]
  const filas2 = [['Fecha', formatearFecha(p.fecha)], ['Válida hasta', formatearFecha(fechaVencimiento(p))], ['Atendido por', p.vendedor]]
  filas.forEach(([k, v], i) => {
    doc.setTextColor(...gris)
    doc.text(k, 70, 40 + i * 5)
    doc.setTextColor(...texto)
    doc.text(String(v ?? ''), 92, 40 + i * 5)
  })
  filas2.forEach(([k, v], i) => {
    doc.setTextColor(...gris)
    doc.text(k, 145, 40 + i * 5)
    doc.setTextColor(...texto)
    doc.text(String(v ?? ''), ancho - 14, 40 + i * 5, { align: 'right' })
  })

  const unidad = (u) => ({ m2: 'm²', ml: 'm', unidad: 'unid.', servicio: 'serv.', bolsa: 'bolsa' })[u] ?? u
  autoTable(doc, {
    startY: 58,
    head: [['#', 'Descripción', 'Medidas', 'Cantidad', 'Precio unit. (Bs)', 'Total (Bs)']],
    body: p.items.map((i, k) => [
      k + 1,
      i.descripcion,
      i.ancho_cm && i.alto_cm ? `${formatearNumero(i.ancho_cm / 100, 2)} × ${formatearNumero(i.alto_cm / 100, 2)} m${i.piezas > 1 ? ` × ${i.piezas}` : ''}` : '',
      `${formatearNumero(cantidadItem(i))} ${unidad(i.unidad)}`,
      formatearNumero(i.precio_unit),
      formatearNumero(i.total),
    ]),
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 2.2, textColor: texto, lineColor: [226, 230, 220], lineWidth: 0.1 },
    headStyles: { fillColor: [237, 243, 231], textColor: verde, fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 8 }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right', fontStyle: 'bold' } },
    margin: { left: 16, right: 14 },
  })

  const t = calcularTotales(p.items, p.descuento_pct)
  const tc = Number(p.tc) > 0 ? Number(p.tc) : tcVista()
  let y = doc.lastAutoTable.finalY + 7
  const linea = (k, v, negrita) => {
    doc.setFont('helvetica', negrita ? 'bold' : 'normal')
    doc.setFontSize(negrita ? 12 : 10)
    doc.setTextColor(...(negrita ? verde : texto))
    doc.text(k, ancho - 82, y)
    doc.text(v, ancho - 14, y, { align: 'right' })
    y += negrita ? 7 : 5.5
  }
  linea('Subtotal', formatearBs(t.subtotal))
  if (t.descuento > 0) linea(`Descuento (${formatearNumero(t.descuentoPct, 1)} %)`, `− ${formatearBs(t.descuento)}`)
  doc.setDrawColor(...verde)
  doc.line(ancho - 82, y - 3, ancho - 14, y - 3)
  y += 1
  linea('Total', formatearBs(t.total), true)
  if (tc) {
    linea('Equivale a', formatearUSD(t.total / tc))
    doc.setFontSize(8)
    doc.setTextColor(...gris)
    doc.text(`Tipo de cambio de esta proforma: ${formatearTC(tc)}${p.tc_tipo ? ` (${p.tc_tipo === 'oficial' ? 'oficial BCB' : 'paralelo'})` : ''}.`, ancho - 14, y, { align: 'right' })
    y += 5
  }

  y += 4
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...gris)
  const notas = [p.notas, condiciones].filter(Boolean).join('\n\n')
  if (notas) doc.text(doc.splitTextToSize(notas, ancho - 30), 16, y)

  // Pie
  doc.setFontSize(7.5)
  doc.setTextColor(...gris)
  doc.text(`${empresa.nombre ?? 'Jerusalén S.R.L.'} · Proforma ${p.codigo} · No es factura`, 16, alto - 8)
  doc.text('Hecho por CERICE 360 · Crece completo.', ancho - 14, alto - 8, { align: 'right' })

  doc.save(`${p.codigo}.pdf`)
}
