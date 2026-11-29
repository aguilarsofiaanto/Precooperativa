<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import BarChart from './components/BarChart.vue'
import { summarize } from './indicators.js'

const role = ref('Docente')
const page = ref('inicio')
const search = ref('')
const filterStatus = ref('Todos')
const notice = ref('')

const demoRequests = [
  { id: 1001, teacher: 'Docente de prueba A', equipment: 'Netbook', asset: 'NET-001', problem: 'No enciende', urgency: 'Alta', date: '2026-10-29', status: 'Pendiente', diagnosis: '', work: '', parts: '' },
  { id: 1002, teacher: 'Docente de prueba B', equipment: 'Notebook', asset: 'NOTE-002', problem: 'La batería no carga', urgency: 'Media', date: '2026-10-28', status: 'En reparación', diagnosis: 'Batería agotada (simulado)', work: 'Revisión inicial', parts: 'Ninguno' },
  { id: 1003, teacher: 'Docente de prueba A', equipment: 'Netbook', asset: 'NET-003', problem: 'Teclado con fallas', urgency: 'Baja', date: '2026-10-24', status: 'Listo para retirar', diagnosis: 'Tecla dañada (simulado)', work: 'Limpieza y prueba', parts: 'Teclado (simulado)' }
]
const requests = ref([])
const parts = ref([
  { id: 1, name: 'Cargador universal (dato de prueba)', quantity: 3, movement: 'Disponible' },
  { id: 2, name: 'Teclado compatible (dato de prueba)', quantity: 1, movement: 'Disponible' }
])
const showRequestForm = ref(false)
const showPartForm = ref(false)
const editingId = ref(null)
const form = ref(blankRequest())
const partForm = ref({ name: '', quantity: 1 })
const repairForm = ref({ diagnosis: '', work: '', parts: '', status: 'En reparación' })
const actaForm = ref({ date: '', attendees: '', topics: '', decisions: '' })
const actas = ref([])

// Tablero e informe
const loadState = ref('ready')
const loadWarning = ref(false)
const lastUpdate = ref('')
const dashMonth = ref('Todos')
const reportFrom = ref('2026-10-01')
const reportTo = ref('2026-10-31')
const defaultNote = `En el período hubo 3 pedidos de prueba. Solo 1 está terminado (33 %), por debajo de la meta del 60 %. El pedido urgente del equipo NET-001 sigue pendiente, por eso tampoco se cumple la meta de 0 urgentes sin atender.

Con tres pedidos no se puede saber si esto es un patrón o algo puntual. Para sacar conclusiones hacen falta datos de varios meses y la fecha de cierre de cada pedido, que hoy no se registra.

Acción 1: atender primero los pedidos de urgencia Alta; Atención y Comunicación los revisa al empezar cada jornada.
Acción 2: agregar la fecha de cierre a la ficha de reparación para poder medir cuánto tarda cada pedido.`
const reportNote = ref(defaultNote)


function blankRequest() {
  return { teacher: '', equipment: 'Netbook', asset: '', problem: '', urgency: 'Media' }
}
function announce(message) {
  notice.value = message
  window.setTimeout(() => { notice.value = '' }, 3500)
}
function readStoredArray(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return structuredClone(fallback)
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) throw new Error('Formato inválido')
    return parsed
  } catch {
    loadWarning.value = true
    announce(`No se pudieron recuperar los datos de ${key}; se cargaron valores de ejemplo.`)
    return structuredClone(fallback)
  }
}
function loadLocal() {
  requests.value = readStoredArray('servitec_requests', demoRequests)
  parts.value = readStoredArray('servitec_parts', parts.value)
  actas.value = readStoredArray('servitec_actas', [])
  try {
    const note = localStorage.getItem('servitec_report_note')
    if (note !== null) reportNote.value = note
  } catch { loadWarning.value = true }
}
function refreshData() {
  loadState.value = 'loading'
  window.setTimeout(() => {
    loadWarning.value = false
    try {
      loadLocal()
      lastUpdate.value = new Date().toLocaleString('es-AR')
      loadState.value = loadWarning.value ? 'error' : 'ready'
    } catch {
      loadState.value = 'error'
    }
  }, 350)
}
function saveLocal() {
  try {
    localStorage.setItem('servitec_requests', JSON.stringify(requests.value))
    localStorage.setItem('servitec_parts', JSON.stringify(parts.value))
    localStorage.setItem('servitec_actas', JSON.stringify(actas.value))
  } catch {
    announce('No se pudo guardar en este navegador. Revisá el espacio disponible o el modo privado.')
  }
}
watch([requests, parts, actas], saveLocal, { deep: true })
watch(reportNote, v => { try { localStorage.setItem('servitec_report_note', v) } catch { /* sin espacio */ } })
watch(page, p => { if (p === 'tablero' || p === 'informe') refreshData() })
watch(role, () => {
  editingId.value = null
  showRequestForm.value = false
  showPartForm.value = false
  if (role.value === 'Docente' && !['inicio','pedidos'].includes(page.value)) page.value = 'inicio'
})

const filteredRequests = computed(() => requests.value.filter(r => {
  const visibleForRole = role.value !== 'Docente' || r.teacher === currentTeacher.value
  const q = search.value.trim().toLowerCase()
  const matchesSearch = !q || [r.id, r.teacher, r.equipment, r.asset, r.problem, r.status].some(v => String(v || '').toLowerCase().includes(q))
  const matchesStatus = filterStatus.value === 'Todos' || r.status === filterStatus.value
  return visibleForRole && matchesSearch && matchesStatus
}))
const currentTeacher = ref('Docente de prueba A')
const canManageRequests = computed(() => role.value === 'Atención y Comunicación')
const canEditRepair = computed(() => role.value === 'Técnico')
const availableRequests = computed(() => role.value === 'Docente' ? requests.value.filter(r => r.teacher === currentTeacher.value) : requests.value)
const repairableRequests = computed(() => requests.value.filter(r => !['Cancelado', 'Entregado'].includes(r.status)))
const stats = computed(() => ({
  total: availableRequests.value.length,
  pending: availableRequests.value.filter(r => r.status === 'Pendiente').length,
  repair: availableRequests.value.filter(r => r.status === 'En reparación').length,
  ready: availableRequests.value.filter(r => r.status === 'Listo para retirar').length
}))

const monthOptions = computed(() => [...new Set(requests.value.map(r => String(r.date).slice(0, 7)))].sort().reverse())
const dashRequests = computed(() => requests.value.filter(r => dashMonth.value === 'Todos' || String(r.date).startsWith(dashMonth.value)))
const dash = computed(() => summarize(dashRequests.value))
const dashPeriod = computed(() => dashMonth.value === 'Todos' ? 'todos los registros' : dashMonth.value)
const reportRequests = computed(() => requests.value.filter(r => (!reportFrom.value || r.date >= reportFrom.value) && (!reportTo.value || r.date <= reportTo.value)))
const report = computed(() => summarize(reportRequests.value))
const reportPeriod = computed(() => (reportFrom.value || reportTo.value) ? `${reportFrom.value || 'inicio'} al ${reportTo.value || 'hoy'}` : 'todos los registros')
const canSeeStats = computed(() => role.value !== 'Docente')
function statusClass(s) { return s === 'Pendiente' ? 'pending' : s === 'En reparación' ? 'repair' : s === 'Cancelado' ? 'cancelled' : 'ready' }
function printReport() { window.print() }

onMounted(() => {
  loadLocal()
  lastUpdate.value = new Date().toLocaleString('es-AR')
  // Modo de prueba local: no se sincroniza con Supabase.
})

function openNewRequest() {
  if (role.value !== 'Docente' && !canManageRequests.value) return
  form.value = blankRequest()
  if (role.value === 'Docente') form.value.teacher = currentTeacher.value
  editingId.value = null
  showRequestForm.value = true
}
function editRequest(item) {
  if (!(canManageRequests.value || (role.value === 'Docente' && item.teacher === currentTeacher.value))) return
  if (['Cancelado', 'Entregado'].includes(item.status)) { announce('No se pueden modificar pedidos finalizados.'); return }
  form.value = { teacher: item.teacher, equipment: item.equipment, asset: item.asset, problem: item.problem, urgency: item.urgency }
  editingId.value = item.id
  showRequestForm.value = true
}
function submitRequest() {
  if (role.value !== 'Docente' && !canManageRequests.value) return
  if (role.value === 'Docente') form.value.teacher = currentTeacher.value
  if (editingId.value && !requests.value.some(r => r.id === editingId.value && !['Cancelado', 'Entregado'].includes(r.status) && (canManageRequests.value || r.teacher === currentTeacher.value))) { announce('No podés modificar este pedido.'); return }
  if (!form.value.teacher.trim() || !form.value.asset.trim() || !form.value.problem.trim()) {
    announce('Completá docente, código del equipo y descripción de la falla.')
    return
  }
  if (editingId.value) {
    const item = requests.value.find(r => r.id === editingId.value)
    if (item) Object.assign(item, form.value)
    announce('Pedido modificado (modo de prueba).')
  } else {
    requests.value.unshift({ id: Date.now(), ...form.value, date: new Date().toISOString().slice(0, 10), status: 'Pendiente', diagnosis: '', work: '', parts: '' })
    announce('Pedido registrado (modo de prueba).')
  }
  showRequestForm.value = false
}
function cancelRequest(item) {
  if (!canManageRequests.value || ['Cancelado', 'Entregado'].includes(item.status)) return
  if (!confirm(`¿Cancelar el pedido #${item.id}? Se conservará en el historial.`)) return
  item.status = 'Cancelado'
  announce('Pedido cancelado; se conservó en el historial.')
}
function saveRepair(item) {
  if (!canEditRepair.value || !item || ['Cancelado', 'Entregado'].includes(item.status)) { announce('No se puede guardar esta ficha.'); return }
  if (!repairForm.value.diagnosis.trim() || !repairForm.value.work.trim()) { announce('Completá diagnóstico y trabajo realizado.'); return }
  Object.assign(item, repairForm.value)
  editingId.value = null
  announce('Ficha de reparación guardada (modo de prueba).')
}
function startRepair(item) {
  if (!canEditRepair.value || ['Cancelado', 'Entregado'].includes(item.status)) return
  repairForm.value = { diagnosis: item.diagnosis || '', work: item.work || '', parts: item.parts || '', status: item.status === 'Pendiente' ? 'En reparación' : item.status }
  editingId.value = item.id
  page.value = 'reparaciones'
}
function savePart() {
  if (role.value !== 'Registro y Logística') return
  if (!partForm.value.name.trim() || !Number.isInteger(Number(partForm.value.quantity)) || Number(partForm.value.quantity) < 0) {
    announce('Ingresá un nombre y una cantidad válida (cero o mayor).')
    return
  }
  if (parts.value.some(p => p.name.toLowerCase() === partForm.value.name.trim().toLowerCase())) { announce('Ya existe un repuesto con ese nombre.'); return }
  parts.value.push({ id: Date.now(), name: partForm.value.name.trim(), quantity: Number(partForm.value.quantity), movement: 'Disponible' })
  partForm.value = { name: '', quantity: 1 }
  showPartForm.value = false
  announce('Repuesto registrado (modo de prueba).')
}
function saveActa() {
  if (role.value !== 'Registro y Logística') return
  if (!actaForm.value.date || !actaForm.value.topics.trim()) {
    announce('Completá la fecha y los temas de la reunión.')
    return
  }
  actas.value.unshift({ ...actaForm.value, id: Date.now(), simulated: true })
  actaForm.value = { date: '', attendees: '', topics: '', decisions: '' }
  announce('Acta guardada en este navegador (dato de prueba).')
}
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <a class="brand" href="#" @click.prevent="page='inicio'">
        <span class="brand-icon">S</span><span><strong>SERVITEC</strong><small>Soporte técnico escolar</small></span>
      </a>
      <label class="role-select">Vista de prueba
        <select v-model="role" aria-label="Seleccionar rol simulado">
          <option>Docente</option><option>Atención y Comunicación</option><option>Técnico</option><option>Registro y Logística</option>
        </select>
      </label>
    </header>

    <div class="layout">
      <aside class="sidebar">
        <p class="nav-caption">MENÚ PRINCIPAL</p>
        <button :class="{active:page==='inicio'}" @click="page='inicio'">⌂ <span>Inicio</span></button>
        <button :class="{active:page==='pedidos'}" @click="page='pedidos'">▤ <span>{{ role==='Docente' ? 'Mis pedidos' : 'Gestión de pedidos' }}</span></button>
        <button v-if="role!=='Docente'" :class="{active:page==='reparaciones'}" @click="page='reparaciones'">⚒ <span>Reparaciones</span></button>
        <button v-if="role!=='Docente'" :class="{active:page==='repuestos'}" @click="page='repuestos'">▣ <span>Repuestos</span></button>
        <button v-if="role!=='Docente'" :class="{active:page==='actas'}" @click="page='actas'">☷ <span>Actas</span></button>
        <button v-if="canSeeStats" :class="{active:page==='tablero'}" @click="page='tablero'">◔ <span>Tablero</span></button>
        <button v-if="canSeeStats" :class="{active:page==='informe'}" @click="page='informe'">☰ <span>Informe</span></button>
        <div class="sidebar-note"><strong>Versión final</strong><p>Los roles están simulados. No usar datos personales reales en esta demostración.</p></div>
      </aside>

      <main class="main">
        <div v-if="notice" class="toast" role="status">{{ notice }}</div>
        <section v-if="page==='inicio'">
          <div class="welcome">
            <div><p class="eyebrow">PRECOOPERATIVA ESCOLAR</p><h1>Hola, bienvenido a SERVITEC</h1><p>Gestionamos pedidos de soporte y mantenimiento de equipos escolares.</p>
              <button class="primary" @click="openNewRequest" v-if="role==='Docente'">＋ Solicitar reparación</button>
              <button class="primary" @click="page='pedidos'" v-else>Ver pedidos</button>
            </div><div class="welcome-art">🛠️<span>Soporte<br/>que conecta</span></div>
          </div>
          <div class="demo-banner">ⓘ DEMOSTRACIÓN · Se utilizan datos ficticios. Los cambios se guardan solo en este navegador.</div>
          <div class="stat-grid">
            <div class="stat-card"><span>Pedidos registrados</span><strong>{{stats.total}}</strong><small>Total en la demostración</small></div>
            <div class="stat-card"><span>Pendientes</span><strong>{{stats.pending}}</strong><small>Esperan revisión</small></div>
            <div class="stat-card"><span>En reparación</span><strong>{{stats.repair}}</strong><small>En proceso</small></div>
            <div class="stat-card"><span>Listos para retirar</span><strong>{{stats.ready}}</strong><small>Trabajo terminado</small></div>
          </div>
          <div class="panel"><div class="panel-heading"><div><h2>Actividad reciente</h2><p>Últimos pedidos de ejemplo</p></div><button class="text-button" @click="page='pedidos'">Ver todos →</button></div>
            <div class="table-wrap"><table><thead><tr><th>Pedido</th><th>Equipo</th><th>Falla</th><th>Estado</th></tr></thead><tbody>
              <tr v-for="r in availableRequests.slice(0,4)" :key="r.id"><td>#{{r.id}}</td><td>{{r.equipment}}</td><td>{{r.problem}}</td><td><span class="status" :class="r.status==='Pendiente'?'pending':r.status==='En reparación'?'repair':r.status==='Cancelado'?'cancelled':'ready'">{{r.status}}</span></td></tr>
            </tbody></table></div>
          </div>
        </section>

        <section v-else-if="page==='pedidos'">
          <div class="page-title"><div><p class="eyebrow">SERVICIO TÉCNICO</p><h1>{{role==='Docente'?'Mis pedidos':'Gestión de pedidos'}}</h1><p>Buscá, revisá y actualizá las solicitudes.</p></div><button v-if="role==='Docente'||role==='Atención y Comunicación'" class="primary" @click="openNewRequest">＋ Nuevo pedido</button></div>
          <div class="panel">
            <div class="filters"><input v-model="search" placeholder="Buscar por equipo, código o falla…" aria-label="Buscar pedidos"/><select v-model="filterStatus" aria-label="Filtrar por estado"><option>Todos</option><option>Pendiente</option><option>En reparación</option><option>Listo para retirar</option><option>Entregado</option><option>Cancelado</option></select></div>
            <div class="table-wrap"><table><thead><tr><th>N.º</th><th>Docente</th><th>Equipo / código</th><th>Falla</th><th>Urgencia</th><th>Fecha</th><th>Estado</th><th>Acciones</th></tr></thead>
              <tbody><tr v-for="r in filteredRequests" :key="r.id"><td>#{{r.id}}</td><td>{{r.teacher}}</td><td>{{r.equipment}}<small class="subline">{{r.asset}}</small></td><td>{{r.problem}}</td><td>{{r.urgency}}</td><td>{{r.date}}</td><td><span class="status" :class="r.status==='Pendiente'?'pending':r.status==='En reparación'?'repair':r.status==='Cancelado'?'cancelled':'ready'">{{r.status}}</span></td>
                <td class="actions"><button class="mini" @click="editRequest(r)" v-if="(role==='Docente'||canManageRequests) && !['Cancelado','Entregado'].includes(r.status)">Editar</button><button class="mini" @click="startRepair(r)" v-if="canEditRepair && !['Cancelado','Entregado'].includes(r.status)">Ficha</button><button class="mini danger" @click="cancelRequest(r)" v-if="canManageRequests && !['Cancelado','Entregado'].includes(r.status)">Cancelar</button></td></tr>
                <tr v-if="filteredRequests.length===0"><td colspan="8" class="empty">No hay pedidos que coincidan con la búsqueda.</td></tr>
              </tbody></table></div>
          </div>
        </section>

        <section v-else-if="page==='reparaciones'">
          <div class="page-title"><div><p class="eyebrow">ÁREA TÉCNICA</p><h1>Fichas de reparación</h1><p>Seleccioná un pedido para documentar el trabajo.</p></div></div>
          <div class="panel"><div class="table-wrap"><table><thead><tr><th>Pedido</th><th>Equipo</th><th>Falla</th><th>Estado</th><th></th></tr></thead><tbody>
            <tr v-for="r in repairableRequests" :key="r.id"><td>#{{r.id}}</td><td>{{r.equipment}} · {{r.asset}}</td><td>{{r.problem}}</td><td>{{r.status}}</td><td><button v-if="canEditRepair" class="mini" @click="startRepair(r)">Completar ficha</button></td></tr>
          </tbody></table></div>
            <form v-if="editingId && canEditRepair" class="form-grid repair-editor" @submit.prevent="saveRepair(requests.find(r=>r.id===editingId))">
              <h2 class="full">Ficha del pedido #{{editingId}}</h2><label>Diagnóstico<textarea v-model="repairForm.diagnosis" required placeholder="Describí la causa de la falla"></textarea></label><label>Trabajo realizado<textarea v-model="repairForm.work" required placeholder="Detallá las tareas realizadas"></textarea></label><label>Repuestos utilizados<input v-model="repairForm.parts" placeholder="Nombre y cantidad, o ninguno"/></label><label>Estado<select v-model="repairForm.status"><option>Pendiente</option><option>En reparación</option><option>Listo para retirar</option><option>Entregado</option></select></label><div class="full"><button class="primary">Guardar ficha</button></div>
            </form>
          </div>
        </section>

        <section v-else-if="page==='repuestos'">
          <div class="page-title"><div><p class="eyebrow">RECURSOS</p><h1>Control de repuestos</h1><p>Inventario de prueba para registrar recursos disponibles.</p></div><button class="primary" v-if="role==='Registro y Logística'" @click="showPartForm=!showPartForm">＋ Agregar repuesto</button></div>
          <form v-if="showPartForm" class="panel form-grid" @submit.prevent="savePart"><label>Nombre del repuesto<input v-model="partForm.name" required maxlength="80"/></label><label>Cantidad disponible<input v-model.number="partForm.quantity" type="number" min="0" step="1" required/></label><div class="full"><button class="primary">Guardar repuesto</button></div></form>
          <div class="panel"><div class="table-wrap"><table><thead><tr><th>Repuesto</th><th>Cantidad</th><th>Estado</th></tr></thead><tbody><tr v-for="p in parts" :key="p.id"><td>{{p.name}}</td><td>{{p.quantity}}</td><td><span class="status ready">{{p.movement}}</span></td></tr></tbody></table></div></div>
        </section>

        <section v-else-if="page==='actas'">
          <div class="page-title"><div><
