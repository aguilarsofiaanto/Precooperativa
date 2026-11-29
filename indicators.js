// Cálculo de indicadores y colores compartidos por el tablero y el informe.
export const STATUS_ORDER = ['Pendiente', 'En reparación', 'Listo para retirar', 'Entregado', 'Cancelado']
export const STATUS_COLORS = {
  'Pendiente': '#d9972b',
  'En reparación': '#2f7fc1',
  'Listo para retirar': '#2a9d6f',
  'Entregado': '#5b6f7c',
  'Cancelado': '#c0504d'
}
export const URGENCY_ORDER = ['Alta', 'Media', 'Baja']
export const URGENCY_COLORS = { Alta: '#123d59', Media: '#3d86a8', Baja: '#9cc5d8' }

// Metas de prueba (ficticias, definidas para la demostración).
export const META_TERMINADOS = 60
export const META_URGENTES = 0

export function summarize(list) {
  const total = list.length
  const active = list.filter(r => r.status !== 'Cancelado')
  const done = active.filter(r => ['Listo para retirar', 'Entregado'].includes(r.status)).length
  const urgentPending = active.filter(r => r.urgency === 'Alta' && r.status === 'Pendiente').length

  const byStatus = STATUS_ORDER.map(s => ({ label: s, value: list.filter(r => r.status === s).length, color: STATUS_COLORS[s] }))
  const byUrgency = URGENCY_ORDER.map(u => ({ label: u, value: active.filter(r => r.urgency === u).length, color: URGENCY_COLORS[u] }))

  const pct = active.length ? Math.round((done * 100) / active.length) : null
  const kpis = [
    {
      key: 'terminados',
      name: 'Pedidos terminados',
      value: pct,
      display: pct === null ? null : `${pct} %`,
      meta: `Meta: al menos ${META_TERMINADOS} %`,
      ok: pct === null ? null : pct >= META_TERMINADOS,
      detail: `${done} de ${active.length} pedidos sin cancelar (listos para retirar o entregados)`,
      reason: 'No hay pedidos sin cancelar en el período, así que el porcentaje no se puede calcular.'
    },
    {
      key: 'urgentes',
      name: 'Pedidos urgentes sin atender',
      value: active.length ? urgentPending : null,
      display: active.length ? `${urgentPending}` : null,
      meta: `Meta: ${META_URGENTES} pedidos`,
      ok: active.length ? urgentPending <= META_URGENTES : null,
      detail: 'Pedidos de urgencia Alta que siguen en estado Pendiente',
      reason: 'No hay pedidos sin cancelar en el período, así que no se puede calcular.'
    }
  ]
  return { total, activeTotal: active.length, byStatus, byUrgency, kpis }
}
