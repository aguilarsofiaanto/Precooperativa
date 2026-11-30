<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import BarChart from './components/BarChart.vue'
import { summarize } from './indicators.js'
import { supabase } from './supabase.js'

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
const reportFrom = ref(supabase ? '' : '2026-10-01')
const reportTo = ref(supabase ? '' : '2026-10-31')
const defaultNote = `En el período hubo 3 pedidos de prueba. Solo 1 está terminado (33 %), por debajo de la meta del 60 %. El pedido urgente del equipo NET-001 sigue pendiente, por eso tampoco se cumple la meta de 0 urgentes sin atender.

Con tres pedidos no se puede saber si esto es un patrón o algo puntual. Para sacar conclusiones hacen falta datos de varios meses y la fecha de cierre de cada pedido, que hoy no se registra.

Acción 1: atender primero los pedidos de urgencia Alta; Atención y Comunicación los revisa al empezar cada jornada.
Acción 2: agregar la fecha de cierre a la ficha de reparación para poder medir cuánto tarda cada pedido.`
const reportNote = ref(supabase ? '' : defaultNote)


// ---- Datos en Supabase ----
function errText(error) {
  if (!error) return ''
  if (error.code === '42501') return 'No tenés permiso para hacer esto.'
  if (error.code === '23505') return 'Ya existe un registro con ese nombre.'
  return 'No se pudo completar la operación en la base de datos.'
}
async function loadCloud() {
  if (!supabase || !session.value) return
  loadState.value = 'loading'
  const [p, r, a] = await Promise.all([
    supabase.from('pedidos').select('*, fichas_reparacion(*)').order('created_at', { ascending: false }),
    supabase.from('repuestos').select('*').order('nombre'),
    supabase.from('actas').select('*').order('fecha', { ascending: false })
  ])
  if (p.error) { loadState.value = 'error'; announce(errText(p.error)); return }
  requests.value = (p.data || []).map(row => {
    const f = [...(row.fichas_reparacion || [])].sort((x, y) => y.id - x.id)[0]
    return { id: row.id, teacher: row.docente, equipment: row.equipo, asset: row.codigo_equipo, problem: row.falla, urgency: row.urgencia,
      date: String(row.created_at).slice(0, 10), status: row.estado, diagnosis: f ? f.diagnostico : '', work: f ? f.trabajo_realizado : '',
      parts: f ? (f.repuestos_usados || '') : '', fichaId: f ? f.id : null }
  })
  parts.value = (r.data || []).map(x => ({ id: x.id, name: x.nombre, quantity: x.cantidad, movement: 'Disponible' }))
  actas.value = (a.data || []).map(x => ({ id: x.id, date: x.fecha, attendees: x.presentes, topics: x.temas, decisions: x.decisiones || '' }))
  lastUpdate.value = new Date().toLocaleString('es-AR')
  loadState.value = (r.error || a.error) ? 'error' : 'ready'
}
async function submitRequestCloud() {
  const f = form.value
  const fields = { docente: f.teacher.trim(), equipo: f.equipment, codigo_equipo: f.asset.trim(), falla: f.problem.trim(), urgencia: f.urgency }
  const { error } = editingId.value
    ? await supabase.from('pedidos').update({ ...fields, updated_at: new Date().toISOString() }).eq('id', editingId.value)
    : await supabase.from('pedidos').insert({ ...fields, docente_id: role.value === 'Docente' ? session.value.user.id : null })
  if (error) { announce(errText(error)); return }
  showRequestForm.value = false
  announce(editingId.value ? 'Pedido modificado.' : 'Pedido registrado.')
  await loadCloud()
}
async function cancelRequestCloud(item) {
  const { error } = await supabase.from('pedidos').update({ estado: 'Cancelado', updated_at: new Date().toISOString() }).eq('id', item.id)
  if (error) { announce(errText(error)); return }
  announce('Pedido cancelado; se conservó en el historial.')
  await loadCloud()
}
async function saveRepairCloud(item) {
  const r = repairForm.value
  const e1 = (await supabase.from('pedidos').update({ estado: r.status, updated_at: new Date().toISOString() }).eq('id', item.id)).error
  if (e1) { announce(errText(e1)); return }
  const row = { diagnostico: r.diagnosis.trim(), trabajo_realizado: r.work.trim(), repuestos_usados: r.parts || '' }
  const { error } = item.fichaId
    ? await supabase.from('fichas_reparacion').update(row).eq('id', item.fichaId)
    : await supabase.from('fichas_reparacion').insert({ ...row, pedido_id: item.id, tecnico_id: session.value.user.id })
  if (error) { announce(errText(error)); return }
  editingId.value = null
  announce('Ficha de reparación guardada.')
  await loadCloud()
}
async function savePartCloud() {
  const { error } = await supabase.from('repuestos').insert({ nombre: partForm.value.name.trim(), cantidad: Number(partForm.value.quantity) })
  if (error) { announce(errText(error)); return }
  partForm.value = { name: '', quantity: 1 }
  showPartForm.value = false
  announce('Repuesto registrado.')
  await loadCloud()
}
async function saveActaCloud() {
  const a = actaForm.value
  const { error } = await supabase.from('actas').insert({ fecha: a.date, presentes: a.attendees.trim() || 'Sin registrar', temas: a.topics.trim(), decisiones: a.decisions.trim(), creado_por: session.value.user.id })
  if (error) { announce(errText(error)); return }
  actaForm.value = { date: '', attendees: '', topics: '', decisions: '' }
  announce('Acta guardada.')
  await loadCloud()
}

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
  if (supabase) {
    try { const n = localStorage.getItem('servitec_report_note'); if (n !== null) reportNote.value = n } catch { /* sin acceso */ }
    return
  }
  requests.value = readStoredArray('servitec_requests', demoRequests)
  parts.value = readStoredArray('servitec_parts', parts.value)
  actas.value = readStoredArray('servitec_actas', [])
  try {
    const note = localStorage.getItem('servitec_report_note')
    if (note !== null) reportNote.value = note
  } catch { loadWarning.value = true }
}
function refreshData() {
  if (supabase) { loadCloud(); return }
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
  if (supabase) return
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
const canManageRequests = computed(() => ['Atención y Comunicación', 'Administrador'].includes(role.value))
const canEditRepair = computed(() => ['Técnico', 'Administrador'].includes(role.value))
const canRegistro = computed(() => ['Registro y Logística', 'Administrador'].includes(role.value))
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

// ---- Cuenta real con Supabase (solo si hay claves en .env) ----
const cloud = !!supabase
const session = ref(null)
const authLoading = ref(cloud)
const authError = ref('')
const loginForm = ref({ email: '', password: '' })
const profiles = ref([])
const adminMsg = ref('')
const roleLabels = { admin: 'Administrador', docente: 'Docente', atencion: 'Atención y Comunicación', tecnico: 'Técnico', registro: 'Registro y Logística' }
const needsLogin = computed(() => cloud && !session.value)

async function loadProfile() {
  if (!supabase || !session.value) return
  const { data, error } = await supabase.from('perfiles').select('rol, nombre').eq('id', session.value.user.id).maybeSingle()
  if (error || !data) { role.value = 'Docente'; announce('No se pudo leer tu perfil. Entraste como Docente.'); return }
  role.value = roleLabels[data.rol] || 'Docente'
  currentTeacher.value = data.nombre
  await loadCloud()
}
async function signIn() {
  authError.value = ''
  if (!loginForm.value.email.trim() || !loginForm.value.password) { authError.value = 'Ingresá tu correo y tu contraseña.'; return }
  authLoading.value = true
  const { error } = await supabase.auth.signInWithPassword({ email: loginForm.value.email.trim(), password: loginForm.value.password })
  authLoading.value = false
  if (error) authError.value = 'No se pudo ingresar. Revisá el correo y la contraseña.'
  else loginForm.value.password = ''
}
async function signOut() {
  await supabase.auth.signOut()
  role.value = 'Docente'
  page.value = 'inicio'
  requests.value = []
  parts.value = []
  actas.value = []
}
async function loadProfiles() {
  if (!supabase || role.value !== 'Administrador') return
  adminMsg.value = 'Cargando usuarios…'
  const { data, error } = await supabase.from('perfiles').select('id, nombre, rol').order('nombre')
  if (error) { adminMsg.value = 'No se pudieron cargar los usuarios.'; return }
  profiles.value = data
  adminMsg.value = data.length ? '' : 'Todavía no hay usuarios.'
}
async function changeRole(p, newRole) {
  if (!supabase || role.value !== 'Administrador' || p.id === session.value.user.id) return
  const { error } = await supabase.from('perfiles').update({ rol: newRole }).eq('id', p.id)
  if (error) { announce('No se pudo cambiar el rol.'); await loadProfiles(); return }
  p.rol = newRole
  announce('Rol actualizado.')
}
onMounted(() => {
  if (!supabase) return
  supabase.auth.getSession().then(({ data }) => {
    session.value = data.session
    authLoading.value = false
    if (data.session) loadProfile()
  })
  supabase.auth.onAuthStateChange((_event, s) => {
    session.value = s
    if (s) setTimeout(loadProfile, 0)
  })
})
watch(page, p => { if (p === 'admin') loadProfiles() })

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
  if (supabase) { submitRequestCloud(); return }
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
  if (supabase) { cancelRequestCloud(item); return }
  item.status = 'Cancelado'
  announce('Pedido cancelado; se conservó en el historial.')
}
function saveRepair(item) {
  if (!canEditRepair.value || !item || ['Cancelado', 'Entregado'].includes(item.status)) { announce('No se puede guardar esta ficha.'); return }
  if (!repairForm.value.diagnosis.trim() || !repairForm.value.work.trim()) { announce('Completá diagnóstico y trabajo realizado.'); return }
  if (supabase) { saveRepairCloud(item); return }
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
  if (!canRegistro.value) return
  if (!partForm.value.name.trim() || !Number.isInteger(Number(partForm.value.quantity)) || Number(partForm.value.quantity) < 0) {
    announce('Ingresá un nombre y una cantidad válida (cero o mayor).')
    return
  }
  if (supabase) { savePartCloud(); return }
  if (parts.value.some(p => p.name.toLowerCase() === partForm.value.name.trim().toLowerCase())) { announce('Ya existe un repuesto con ese nombre.'); return }
  parts.value.push({ id: Date.now(), name: partForm.value.name.trim(), quantity: Number(partForm.value.quantity), movement: 'Disponible' })
  partForm.value = { name: '', quantity: 1 }
  showPartForm.value = false
  announce('Repuesto registrado (modo de prueba).')
}
function saveActa() {
  if (!canRegistro.value) return
  if (!actaForm.value.date || !actaForm.value.topics.trim()) {
    announce('Completá la fecha y los temas de la reunión.')
    return
  }
  if (supabase) { saveActaCloud(); return }
  actas.value.unshift({ ...actaForm.value, id: Date.now(), simulated: true })
  actaForm.value = { date: '', attendees: '', topics: '', decisions: '' }
  announce('Acta guardada en este navegador (dato de prueba).')
}
</script>

<template>
  <div class="app-shell">
    <div v-if="needsLogin" class="login-box">
      <span class="brand-icon">S</span>
      <h1>SERVITEC</h1>
      <p v-if="authLoading">Cargando…</p>
      <form v-else @submit.prevent="signIn">
        <label>Correo<input v-model="loginForm.email" type="email" autocomplete="username" /></label>
        <label>Contraseña<input v-model="loginForm.password" type="password" autocomplete="current-password" /></label>
        <p v-if="authError" class="login-error">{{ authError }}</p>
        <button class="primary" type="submit">Ingresar</button>
      </form>
    </div>
    <header v-if="!needsLogin" class="topbar">
      <a class="brand" href="#" @click.prevent="page='inicio'">
        <span class="brand-icon">S</span><span><strong>SERVITEC</strong><small>Soporte técnico escolar</small></span>
      </a>
      <div v-if="cloud && session" class="role-select">{{ session.user.email }} · {{ role }} <button class="mini" @click="signOut">Salir</button></div>
      <label v-else-if="!cloud" class="role-select">Vista de prueba
        <select v-model="role" aria-labe
