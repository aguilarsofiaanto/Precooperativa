<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { supabase } from './supabase.js'

const role = ref('Docente')
const page = ref('inicio')
const search = ref('')
const filterStatus = ref('Todos')
const notice = ref('')
const busy = ref(false)
const useCloud = ref(false)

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
const minutes = ref([])
const showRequestForm = ref(false)
const showPartForm = ref(false)
const editingId = ref(null)
const form = ref(blankRequest())
const partForm = ref({ name: '', quantity: 1 })
const repairForm = ref({ diagnosis: '', work: '', parts: '', status: 'En reparación' })
const actaForm = ref({ date: '', attendees: '', topics: '', decisions: '' })
const actas = ref([])

function blankRequest() {
  return { teacher: '', equipment: 'Netbook', asset: '', problem: '', urgency: 'Media' }
}
function announce(message) {
  notice.value = message
  window.setTimeout(() => { notice.value = '' }, 3500)
}
function loadLocal() {
  try {
    requests.value = JSON.parse(localStorage.getItem('servitec_requests') || 'null') || [...demoRequests]
    parts.value = JSON.parse(localStorage.getItem('servitec_parts') || 'null') || parts.value
    actas.value = JSON.parse(localStorage.getItem('servitec_actas') || '[]')
  } catch {
    requests.value = [...demoRequests]
  }
}
function saveLocal() {
  localStorage.setItem('servitec_requests', JSON.stringify(requests.value))
  localStorage.setItem('servitec_parts', JSON.stringify(parts.value))
  localStorage.setItem('servitec_actas', JSON.stringify(actas.value))
}
watch([requests, parts, actas], saveLocal, { deep: true })

const filteredRequests = computed(() => requests.value.filter(r => {
  const visibleForRole = role.value !== 'Docente' || r.teacher === 'Docente de prueba A' || r.teacher === currentTeacher.value
  const q = search.value.trim().toLowerCase()
  const matchesSearch = !q || [r.id, r.teacher, r.equipment, r.asset, r.problem, r.status].some(v => String(v || '').toLowerCase().includes(q))
  const matchesStatus = filterStatus.value === 'Todos' || r.status === filterStatus.value
  return visibleForRole && matchesSearch && matchesStatus
}))
const currentTeacher = ref('Docente de prueba A')
const stats = computed(() => ({
  total: requests.value.length,
  pending: requests.value.filter(r => r.status === 'Pendiente').length,
  repair: requests.value.filter(r => r.status === 'En reparación').length,
  ready: requests.value.filter(r => r.status === 'Listo para retirar').length
}))

onMounted(async () => {
  loadLocal()
  // La versión se inicia en modo demostración. La conexión real requiere configurar
  // Supabase, crear tablas y activar políticas RLS según README.md y database/schema.sql.
  if (supabase) useCloud.value = true
})

function openNewRequest() {
  form.value = blankRequest()
  editingId.value = null
  showRequestForm.value = true
}
function editRequest(item) {
  form.value = { teacher: item.teacher, equipment: item.equipment, asset: item.asset, problem: item.problem, urgency: item.urgency }
  editingId.value = item.id
  showRequestForm.value = true
}
function submitRequest() {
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
  if (!confirm(`¿Cancelar el pedido #${item.id}? Se conservará en el historial.`)) return
  item.status = 'Cancelado'
  announce('Pedido cancelado; se conservó en el historial.')
}
function saveRepair(item) {
  Object.assign(item, repairForm.value)
  announce('Ficha de reparación guardada (modo de prueba).')
}
function startRepair(item) {
  repairForm.value = { diagnosis: item.diagnosis || '', work: item.work || '', parts: item.parts || '', status: item.status === 'Pendiente' ? 'En reparación' : item.status }
  editingId.value = item.id
  page.value = 'reparaciones'
}
function savePart() {
  if (!partForm.value.name.trim() || !Number.isInteger(Number(partForm.value.quantity)) || Number(partForm.value.quantity) < 0) {
    announce('Ingresá un nombre y una cantidad válida (cero o mayor).')
    return
  }
  parts.value.push({ id: Date.now(), name: partForm.value.name + ' (dato ingresado en demo)', quantity: Number(partForm.value.quantity), movement: 'Disponible' })
  partForm.value = { name: '', quantity: 1 }
  showPartForm.value = false
  announce('Repuesto registrado (modo de prueba).')
}
function saveActa() {
  if (!actaForm.value.date || !actaForm.value.topics.trim()) {
    announce('Completá la fecha y los temas de la reunión.')
    return
  }
  actas.value.unshift({ ...actaForm.value, id: Date.now(), simulated: true })
  actaForm.value = { date: '', attendees: '', topics: '', decisions: '' }
  announce('Acta guardada en este navegador (dato de prueba).')
}
async function refreshCloud() {
  if (!supabase) {
    announce('Modo demostración: falta configurar Supabase. Consultá README.md.')
    return
  }
  busy.value = true
  try {
    const { data, error } = await supabase.from('pedidos').select('*').order('created_at', { ascending: false })
    if (error) throw error
    requests.value = data.map(r => ({ id: r.id, teacher: r.docente, equipment: r.equipo, asset: r.codigo_equipo, problem: r.falla, urgency: r.urgencia, date: r.created_at?.slice(0,10), status: r.estado, diagnosis: '', work: '', parts: '' }))
    announce('Pedidos cargados desde Supabase.')
  } catch (e) {
    announce('No se pudo consultar Supabase. Revisá las tablas y permisos.')
  } finally { busy.value = false }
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
        <button :class="{active:page==='reparaciones'}" @click="page='reparaciones'">⚒ <span>Reparaciones</span></button>
        <button :class="{active:page==='repuestos'}" @click="page='repuestos'">▣ <span>Repuestos</span></button>
        <button :class="{active:page==='actas'}" @click="page='actas'">☷ <span>Actas</span></button>
        <div class="sidebar-note"><strong>Versión inicial</strong><p>Los roles están simulados. No usar datos personales reales en esta demostración.</p></div>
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
              <tr v-for="r in requests.slice(0,4)" :key="r.id"><td>#{{r.id}}</td><td>{{r.equipment}}</td><td>{{r.problem}}</td><td><span class="status" :class="r.status==='Pendiente'?'pending':r.status==='En reparación'?'repair':r.status==='Cancelado'?'cancelled':'ready'">{{r.status}}</span></td></tr>
            </tbody></table></div>
          </div>
        </section>

        <section v-else-if="page==='pedidos'">
          <div class="page-title"><div><p class="eyebrow">SERVICIO TÉCNICO</p><h1>{{role==='Docente'?'Mis pedidos':'Gestión de pedidos'}}</h1><p>Buscá, revisá y actualizá las solicitudes.</p></div><button v-if="role==='Docente'||role==='Atención y Comunicación'" class="primary" @click="openNewRequest">＋ Nuevo pedido</button></div>
          <div class="panel">
            <div class="filters"><input v-model="search" placeholder="Buscar por equipo, código o falla…" aria-label="Buscar pedidos"/><select v-model="filterStatus" aria-label="Filtrar por estado"><option>Todos</option><option>Pendiente</option><option>En reparación</option><option>Listo para retirar</option><option>Entregado</option><option>Cancelado</option></select></div>
            <div class="table-wrap"><table><thead><tr><th>N.º</th><th>Docente</th><th>Equipo / código</th><th>Falla</th><th>Urgencia</th><th>Fecha</th><th>Estado</th><th>Acciones</th></tr></thead>
              <tbody><tr v-for="r in filteredRequests" :key="r.id"><td>#{{r.id}}</td><td>{{r.teacher}}</td><td>{{r.equipment}}<small class="subline">{{r.asset}}</small></td><td>{{r.problem}}</td><td>{{r.urgency}}</td><td>{{r.date}}</td><td><span class="status" :class="r.status==='Pendiente'?'pending':r.status==='En reparación'?'repair':r.status==='Cancelado'?'cancelled':'ready'">{{r.status}}</span></td>
                <td class="actions"><button class="mini" @click="editRequest(r)" v-if="role==='Docente'||role==='Atención y Comunicación'">Editar</button><button class="mini" @click="startRepair(r)" v-if="role==='Técnico'">Ficha</button><button class="mini danger" @click="cancelRequest(r)" v-if="role==='Atención y Comunicación' && r.status!=='Cancelado'">Cancelar</button></td></tr>
                <tr v-if="filteredRequests.length===0"><td colspan="8" class="empty">No hay pedidos que coincidan con la búsqueda.</td></tr>
              </tbody></table></div>
          </div>
        </section>

        <section v-else-if="page==='reparaciones'">
          <div class="page-title"><div><p class="eyebrow">ÁREA TÉCNICA</p><h1>Fichas de reparación</h1><p>Seleccioná un pedido para documentar el trabajo.</p></div></div>
          <div class="panel"><div class="table-wrap"><table><thead><tr><th>Pedido</th><th>Equipo</th><th>Falla</th><th>Estado</th><th></th></tr></thead><tbody>
            <tr v-for="r in requests" :key="r.id"><td>#{{r.id}}</td><td>{{r.equipment}} · {{r.asset}}</td><td>{{r.problem}}</td><td>{{r.status}}</td><td><button class="mini" @click="startRepair(r); repairForm={diagnosis:r.diagnosis||'',work:r.work||'',parts:r.parts||'',status:r.status==='Pendiente'?'En reparación':r.status}">Completar ficha</button></td></tr>
          </tbody></table></div>
            <form v-if="editingId" class="form-grid repair-editor" @submit.prevent="saveRepair(requests.find(r=>r.id===editingId))">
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
          <div class="page-title"><div><p class="eyebrow">ORGANIZACIÓN</p><h1>Actas de reuniones</h1><p>Registro de temas, participantes y decisiones (datos de prueba).</p></div></div>
          <form class="panel form-grid" @submit.prevent="saveActa"><h2 class="full">Nueva acta</h2><label>Fecha<input v-model="actaForm.date" type="date" required/></label><label>Presentes (usar códigos ficticios)<input v-model="actaForm.attendees" placeholder="Ej.: Integrante A, Integrante B"/></label><label class="full">Temas tratados<textarea v-model="actaForm.topics" required></textarea></label><label class="full">Decisiones<textarea v-model="actaForm.decisions"></textarea></label><div class="full"><button class="primary">Guardar acta</button></div></form>
          <div class="panel" v-for="a in actas" :key="a.id"><strong>Acta · {{a.date}}</strong><p>{{a.topics}}</p><p>{{a.decisions}}</p><small>Registro de demostración guardado en este navegador.</small></div>
        </section>

        <footer>© SERVITEC · Precooperativa escolar · Versión inicial de demostración</footer>
      </main>
    </div>

    <div v-if="showRequestForm" class="modal-backdrop" @click.self="showRequestForm=false">
      <form class="modal form-grid" @submit.prevent="submitRequest"><div class="modal-head full"><div><p class="eyebrow">SOLICITUD</p><h2>{{editingId?'Modificar pedido':'Solicitar reparación'}}</h2></div><button type="button" class="close" @click="showRequestForm=false">×</button></div>
        <label>Docente / código de prueba<input v-model="form.teacher" required maxlength="100" placeholder="Ej.: Docente de prueba C"/></label>
        <label>Tipo de equipo<select v-model="form.equipment"><option>Netbook</option><option>Notebook</option><option>PC de escritorio</option><option>Proyector</option><option>Otro</option></select></label>
        <label>Código del equipo<input v-model="form.asset" required maxlength="40" placeholder="Ej.: NET-004"/></label>
        <label>Urgencia<select v-model="form.urgency"><option>Alta</option><option>Media</option><option>Baja</option></select></label>
        <label class="full">Descripción de la falla<textarea v-model="form.problem" required maxlength="500" placeholder="Explicá qué problema tiene el equipo"></textarea></label>
        <p class="full form-hint">No ingreses información personal real. Esta versión usa datos de prueba.</p><div class="full modal-actions"><button type="button" class="secondary" @click="showRequestForm=false">Volver</button><button class="primary">{{editingId?'Guardar cambios':'Registrar pedido'}}</button></div>
      </form>
    </div>
  </div>
</template>
