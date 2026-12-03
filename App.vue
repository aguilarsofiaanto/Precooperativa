<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import BarChart from './components/BarChart.vue'
import { summarize } from './indicators.js'
import { supabase, supabaseUrl, supabaseKey } from './supabase.js'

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
const movements = ref([])
const moveForm = ref({ partId: '', type: 'Ingreso', quantity: 1, note: '' })
const showMoveForm = ref(false)
const moveTypes = ['Ingreso', 'Retiro', 'Devolución']
const ALL_STATES = ['Pendiente', 'En reparación', 'Listo para retirar', 'Entregado', 'Cancelado']
const TECH_STATES = ['En reparación', 'Listo para retirar', 'Entregado']
const demoCash = [
  { id: 1, date: '2026-10-20', type: 'Ingreso', concept: 'Aporte inicial de integrantes (dato de prueba)', amount: 5000 },
  { id: 2, date: '2026-10-25', type: 'Egreso', concept: 'Compra de cargadores (dato de prueba)', amount: 1800 }
]
const cash = ref([])
const cashForm = ref({ date: '', type: 'Ingreso', concept: '', amount: '' })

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


function errText(error) {
  if (!error) return ''
  const m = String(error.message || '')
  const detalle = [error.code, m].filter(Boolean).join(' · ')
  if (m.includes('stock_insuficiente')) return 'No hay stock suficiente para ese retiro.'
  if (error.code === '23505') return 'Ya existe un registro con ese nombre.'
  if (error.code === '42501' || /row-level security|permission denied/i.test(m)) return 'No tenés permiso para hacer esto. (' + detalle + ')'
  return 'No se pudo completar la operación. (' + detalle + ')'
}
const PARTS_MARK = '\n\nRepuestos usados: '
async function loadCloud() {
  if (!supabase || !session.value) return
  loadState.value = 'loading'
  const staff = role.value !== 'Docente'
  const [p, r, a, c, m, pf] = await Promise.all([
    supabase.from('pedidos').select('*, fichas_reparacion(*)').order('created_at', { ascending: false }),
    supabase.from('repuestos').select('*').order('nombre'),
    supabase.from('actas').select('*').order('fecha', { ascending: false }),
    supabase.from('movimientos_caja').select('*').order('fecha', { ascending: false }),
    supabase.from('movimientos_repuestos').select('*').order('fecha', { ascending: false }).limit(30),
    staff ? supabase.from('perfiles').select('id, nombre') : Promise.resolve({ data: [] })
  ])
  if (p.error) { console.error(p.error); loadState.value = 'error'; announce(errText(p.error)); return }
  profileNames.value = Object.fromEntries((pf.data || []).map(x => [x.id, x.nombre]))
  requests.value = (p.data || []).map(row => {
    const f = [...(row.fichas_reparacion || [])].sort((x, y) => y.id - x.id)[0]
    const raw = f ? (f.trabajo_realizado || '') : ''
    const i = raw.lastIndexOf(PARTS_MARK)
    return { id: row.id, teacher: row.docente, equipment: row.equipo, asset: row.codigo_equipo, problem: row.falla, urgency: row.urgencia,
      date: String(row.created_at).slice(0, 10), status: row.estado, diagnosis: f ? f.diagnostico : '',
      work: i >= 0 ? raw.slice(0, i) : raw, parts: i >= 0 ? raw.slice(i + PARTS_MARK.length) : '', fichaId: f ? f.id : null, technician: f ? f.tecnico_id : null }
  })
  parts.value = (r.data || []).map(x => ({ id: x.id, name: x.nombre, quantity: Number(x.cantidad), movement: 'Disponible' }))
  const partName = Object.fromEntries((r.data || []).map(x => [x.id, x.nombre]))
  movements.value = (m.data || []).map(x => ({ id: x.id, partName: partName[x.repuesto_id] || '—', type: x.tipo, quantity: x.cantidad, date: String(x.fecha).slice(0, 10), note: x.observaciones || '', by: x.responsable_id }))
  actas.value = (a.data || []).map(x => ({ id: x.id, date: x.fecha, attendees: x.presentes, topics: x.temas, decisions: x.decisiones || '', by: x.creado_por }))
  cash.value = (c.data || []).map(x => ({ id: x.id, date: x.fecha, type: x.tipo, concept: x.concepto, amount: Number(x.monto || 0), by: x.responsable_id }))
  lastUpdate.value = new Date().toLocaleString('es-AR')
  loadState.value = (r.error || a.error || c.error || m.error) ? 'error' : 'ready'
}
async function submitRequestCloud() {
  const f = form.value
  const fields = { docente: f.teacher.trim(), equipo: f.equipment, codigo_equipo: f.asset.trim(), falla: f.problem.trim(), urgencia: f.urgency }
  const { error } = editingId.value
    ? await supabase.from('pedidos').update({ ...fields, updated_at: new Date().toISOString() }).eq('id', editingId.value)
    : await supabase.from('pedidos').insert({ ...fields, docente_id: session.value.user.id })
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
  const extra = (r.parts || '').trim()
  const work = r.work.trim() + (extra ? PARTS_MARK + extra : '')
  const e1 = (await supabase.from('pedidos').update({ estado: r.status, updated_at: new Date().toISOString() }).eq('id', item.id)).error
  if (e1) { announce(errText(e1)); return }
  const row = { diagnostico: r.diagnosis.trim(), trabajo_realizado: work }
  const { error } = item.fichaId
    ? await supabase.from('fichas_reparacion').update(row).eq('id', item.fichaId)
    : await supabase.from('fichas_reparacion').insert({ ...row, pedido_id: item.id, tecnico_id: session.value.user.id })
  if (error) { announce(errText(error)); return }
  editingId.value = null
  announce('Ficha de reparación guardada.')
  await loadCloud()
}
async function changeStatus(item, newStatus) {
  if (!newStatus || newStatus === item.status) return
  if (!statusChoices.value.includes(newStatus)) return
  if (['Cancelado', 'Entregado'].includes(item.status)) { announce('Este pedido ya está cerrado.'); return }
  if (supabase) {
    const { error } = await supabase.from('pedidos').update({ estado: newStatus, updated_at: new Date().toISOString() }).eq('id', item.id)
    if (error) { announce(errText(error)); await loadCloud(); return }
    announce('Estado actualizado.')
    await loadCloud()
  } else {
    item.status = newStatus
    announce('Estado actualizado.')
  }
}
async function saveMovement() {
  if (!canRegistro.value) return
  const f = moveForm.value
  const part = parts.value.find(x => String(x.id) === String(f.partId))
  const qty = Number(f.quantity)
  if (!part || !Number.isInteger(qty) || qty <= 0) { announce('Elegí un repuesto y una cantidad entera mayor que cero.'); return }
  const delta = f.type === 'Retiro' ? -qty : qty
  if (part.quantity + delta < 0) { announce('No hay stock suficiente para ese retiro.'); return }
  if (supabase) {
    const { error } = await supabase.rpc('registrar_movimiento_repuesto', { p_repuesto: part.id, p_tipo: f.type, p_cantidad: qty, p_observaciones: f.note.trim() || null })
    if (error) { console.error(error); announce(errText(error)); return }
    await loadCloud()
  } else {
    part.quantity += delta
    movements.value.unshift({ id: Date.now(), partName: part.name, type: f.type, quantity: qty, date: new Date().toISOString().slice(0, 10), note: f.note.trim(), by: null })
  }
  moveForm.value = { partId: '', type: 'Ingreso', quantity: 1, note: '' }
  showMoveForm.value = false
  announce('Movimiento de repuesto registrado.')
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

const canTreasury = computed(() => ['Tesorero', 'Administrador'].includes(role.value))
const cashTotals = computed(() => {
  const income = cash.value.filter(c => c.type === 'Ingreso').reduce((a, c) => a + c.amount, 0)
  const expense = cash.value.filter(c => c.type === 'Egreso').reduce((a, c) => a + c.amount, 0)
  return { income, expense, balance: income - expense }
})
const money = n => Number(n).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' })
async function saveCashCloud(amount) {
  const f = cashForm.value
  const { error } = await supabase.from('movimientos_caja').insert({ fecha: f.date, tipo: f.type, concepto: f.concept.trim(), monto: amount, responsable_id: session.value.user.id })
  if (error) { announce(errText(error)); return }
  cashForm.value = { date: '', type: 'Ingreso', concept: '', amount: '' }
  announce('Movimiento registrado.')
  await loadCloud()
}
function saveCash() {
  if (!canTreasury.value) return
  const f = cashForm.value
  const amount = Number(String(f.amount).replace(',', '.'))
  if (!f.date || !f.concept.trim() || !(amount > 0)) { announce('Completá fecha, concepto y un monto mayor que cero.'); return }
  if (f.type === 'Egreso' && amount > cashTotals.value.balance) { announce('El egreso supera el saldo disponible.'); return }
  if (supabase) { saveCashCloud(amount); return }
  cash.value.unshift({ id: Date.now(), date: f.date, type: f.type, concept: f.concept.trim(), amount })
  cashForm.value = { date: '', type: 'Ingreso', concept: '', amount: '' }
  announce('Movimiento registrado (modo de prueba).')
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
    try { const n = localStorage.getItem('servitec_report_note'); if (n !== null) reportNote.value = n } catch { }
    return
  }
  requests.value = readStoredArray('servitec_requests', demoRequests)
  parts.value = readStoredArray('servitec_parts', parts.value)
  actas.value = readStoredArray('servitec_actas', [])
  cash.value = readStoredArray('servitec_cash', demoCash)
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
    localStorage.setItem('servitec_cash', JSON.stringify(cash.value))
  } catch {
    announce('No se pudo guardar en este navegador. Revisá el espacio disponible o el modo privado.')
  }
}
watch([requests, parts, actas, cash], saveLocal, { deep: true })
watch(reportNote, v => { try { localStorage.setItem('servitec_report_note', v) } catch { } })
watch(page, p => { if (p === 'tablero' || p === 'informe') refreshData() })
const allowedPages = computed(() => {
  const r = role.value
  if (r === 'Docente') return ['inicio', 'pedidos']
  if (r === 'Tesorero') return ['inicio', 'caja']
  const base = ['inicio', 'pedidos', 'reparaciones', 'repuestos', 'actas', 'tablero', 'informe']
  return r === 'Administrador' ? [...base, 'caja', 'admin'] : base
})
const canPedidos = computed(() => role.value !== 'Tesorero')
const canPartsView = computed(() => allowedPages.value.includes('repuestos'))
const homeInfo = computed(() => ({
  'Administrador': { eyebrow: 'ADMINISTRACIÓN', text: 'Tenés acceso a todas las áreas: pedidos, reparaciones, repuestos, caja y usuarios.', button: 'Ver pedidos', icon: '🛠️', art: 'Todo bajo control' },
  'Docente': { eyebrow: 'DOCENTES', text: 'Pedí la reparación de un equipo y seguí el estado de tus solicitudes.', button: '＋ Solicitar reparación', icon: '💻', art: 'Pedí y seguí tu reparación' },
  'Atención y Comunicación': { eyebrow: 'ATENCIÓN Y COMUNICACIÓN', text: 'Recibí los pedidos, actualizá su estado y mantené informados a los docentes.', button: 'Ver pedidos', icon: '💬', art: 'Atención a los docentes' },
  'Técnico': { eyebrow: 'ÁREA TÉCNICA', text: 'Mirá los pedidos, tomá los que están pendientes y marcá como listos los que ya arreglaste.', button: 'Ver trabajos', icon: '🔧', art: 'Diagnóstico y reparación' },
  'Registro y Logística': { eyebrow: 'REGISTRO Y LOGÍSTICA', text: 'Controlá el inventario de repuestos, sus movimientos y las actas de reunión.', button: 'Ver repuestos', icon: '📦', art: 'Inventario y actas' },
  'Tesorero': { eyebrow: 'TESORERÍA', text: 'Registrá los ingresos y egresos de la precooperativa y controlá el saldo de la caja.', button: 'Ir a Caja', icon: '💰', art: 'Ingresos, egresos y saldo' }
}[role.value] || { eyebrow: 'SERVITEC', text: '', button: 'Ver pedidos', icon: '🛠️', art: '' }))
function homeAction() {
  const r = role.value
  if (r === 'Docente') { page.value = 'pedidos'; openNewRequest() }
  else if (r === 'Tesorero') page.value = 'caja'
  else if (r === 'Técnico') page.value = 'reparaciones'
  else if (r === 'Registro y Logística') page.value = 'repuestos'
  else page.value = 'pedidos'
}
function takeRequest(item) { changeStatus(item, 'En reparación') }
function markReady(item) { changeStatus(item, 'Listo para retirar') }
watch(role, () => {
  editingId.value = null
  showRequestForm.value = false
  showPartForm.value = false
  if (!allowedPages.value.includes(page.value)) page.value = 'inicio'
})
watch(page, p => { if (!allowedPages.value.includes(p)) page.value = 'inicio' })

const filteredRequests = computed(() => requests.value.filter(r => {
  const visibleForRole = role.value !== 'Docente' || (supabase || r.teacher === currentTeacher.value)
  const q = search.value.trim().toLowerCase()
  const matchesSearch = !q || [r.id, r.teacher, r.equipment, r.asset, r.problem, r.status].some(v => String(v || '').toLowerCase().includes(q))
  const matchesStatus = filterStatus.value === 'Todos' || r.status === filterStatus.value
  return visibleForRole && matchesSearch && matchesStatus
}))
const currentTeacher = ref('Docente de prueba A')
const canManageRequests = computed(() => ['Atención y Comunicación', 'Administrador'].includes(role.value))
const canEditRepair = computed(() => ['Técnico', 'Administrador'].includes(role.value))
const canRegistro = computed(() => ['Registro y Logística', 'Administrador'].includes(role.value))
const availableRequests = computed(() => role.value === 'Docente' ? requests.value.filter(r => (supabase || r.teacher === currentTeacher.value)) : requests.value)
const repairableRequests = computed(() => requests.value.filter(r => !['Cancelado', 'Entregado'].includes(r.status)))
const stats = computed(() => ({
  total: availableRequests.value.length,
  pending: availableRequests.value.filter(r => r.status === 'Pendiente').length,
  repair: availableRequests.value.filter(r => r.status === 'En reparación').length,
  ready: availableRequests.value.filter(r => r.status === 'Listo para retirar').length,
  done: availableRequests.value.filter(r => ['Listo para retirar', 'Entregado'].includes(r.status)).length
}))
const partsTotal = computed(() => parts.value.reduce((a, p) => a + Number(p.quantity || 0), 0))
const statusChoices = computed(() => canManageRequests.value ? ALL_STATES : TECH_STATES)

const monthOptions = computed(() => [...new Set(requests.value.map(r => String(r.date).slice(0, 7)))].sort().reverse())
const dashRequests = computed(() => requests.value.filter(r => dashMonth.value === 'Todos' || String(r.date).startsWith(dashMonth.value)))
const dash = computed(() => summarize(dashRequests.value))
const dashPeriod = computed(() => dashMonth.value === 'Todos' ? 'todos los registros' : dashMonth.value)
const reportRequests = computed(() => requests.value.filter(r => (!reportFrom.value || r.date >= reportFrom.value) && (!reportTo.value || r.date <= reportTo.value)))
const report = computed(() => summarize(reportRequests.value))
const reportPeriod = computed(() => (reportFrom.value || reportTo.value) ? `${reportFrom.value || 'inicio'} al ${reportTo.value || 'hoy'}` : 'todos los registros')
const canSeeStats = computed(() => !['Docente', 'Tesorero'].includes(role.value))
function statusClass(s) { return s === 'Pendiente' ? 'pending' : s === 'En reparación' ? 'repair' : s === 'Cancelado' ? 'cancelled' : 'ready' }
function printReport() { window.print() }

const cloud = !!supabase
const session = ref(null)
const authLoading = ref(cloud)
const authBusy = ref(false)
const authMode = ref('login')
const authError = ref('')
const authInfo = ref('')
const loginForm = ref({ nombre: '', email: '', password: '', rol: 'docente' })
const authDebug = ref('')
const connState = ref(cloud ? 'checking' : 'ok')
const requestedRole = ref('')
const signupRoles = [
  { value: 'docente', label: 'Docente' },
  { value: 'atencion', label: 'Atención y Comunicación' },
  { value: 'tecnico', label: 'Técnico' },
  { value: 'registro', label: 'Registro y Logística' },
  { value: 'tesorero', label: 'Tesorero' }
]
const profiles = ref([])
const profileNames = ref({})
const adminMsg = ref('')
const roleLabels = { admin: 'Administrador', docente: 'Docente', atencion: 'Atención y Comunicación', tecnico: 'Técnico', registro: 'Registro y Logística', tesorero: 'Tesorero' }
const needsLogin = computed(() => cloud && !session.value)

async function checkConnection() {
  if (!supabase) return
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 8000)
  try {
    const res = await fetch(supabaseUrl + '/auth/v1/health', { headers: { apikey: supabaseKey }, signal: ctrl.signal })
    connState.value = res.ok ? 'ok' : 'error'
  } catch {
    connState.value = 'error'
  } finally {
    clearTimeout(timer)
  }
}
function withTimeout(promise, ms = 15000) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))])
}
function authMessage(error) {
  const m = String((error && error.message) || error || '').toLowerCase()
  if (m.includes('invalid login')) return 'Correo o contraseña incorrectos.'
  if (m.includes('email not confirmed')) return 'Tu correo todavía no está confirmado. Revisá tu bandeja de entrada y el spam.'
  if (m.includes('already registered') || m.includes('already been registered')) return 'Ese correo ya tiene una cuenta. Probá iniciar sesión.'
  if (m.includes('rate limit') || m.includes('too many')) return 'Hiciste demasiados intentos. Esperá unos minutos y probá de nuevo.'
  if (m.includes('signups not allowed') || m.includes('signup is disabled')) return 'El registro de cuentas está desactivado en Supabase.'
  if (m.includes('password')) return 'La contraseña no es válida. Usá al menos 6 caracteres, con letras y números.'
  if (m.includes('failed to fetch') || m.includes('network') || m.includes('timeout')) return 'No se pudo conectar con Supabase. Revisá tu conexión e intentá de nuevo.'
  return 'No se pudo completar la operación: ' + ((error && error.message) || 'error desconocido')
}
function validEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) }
function validatePassword(p) { return p.length >= 6 && /[A-Za-z]/.test(p) && /\d/.test(p) }
function setAuthMode(m) { authMode.value = m; authError.value = ''; authInfo.value = ''; authDebug.value = '' }

async function submitAuth() {
  authError.value = ''
  authInfo.value = ''
  authDebug.value = ''
  const f = loginForm.value
  const email = f.email.trim().toLowerCase()
  if (!email) { authError.value = 'Escribí tu correo.'; return }
  if (!validEmail(email)) { authError.value = 'Escribí un correo válido, por ejemplo nombre@gmail.com o nombre@hotmail.com.'; return }
  if (!f.password) { authError.value = 'Escribí tu contraseña.'; return }
  if (authMode.value === 'register') {
    if (f.nombre.trim().length < 2) { authError.value = 'Escribí tu nombre.'; return }
    if (!validatePassword(f.password)) { authError.value = 'La contraseña debe tener al menos 6 caracteres, con al menos una letra y un número.'; return }
  }
  authBusy.value = true
  try {
    if (authMode.value === 'register') {
      const rolSolicitado = signupRoles.some(r => r.value === f.rol) ? f.rol : 'docente'
      const { data, error } = await withTimeout(supabase.auth.signUp({ email, password: f.password, options: { data: { nombre: f.nombre.trim(), rol_solicitado: rolSolicitado } } }))
      if (error) throw error
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        authError.value = 'Ese correo ya tiene una cuenta. Probá iniciar sesión.'
      } else if (!data.session) {
        authInfo.value = 'Registro exitoso. Te enviamos un correo para verificar tu cuenta. Confirmala y después iniciá sesión.'
        authMode.value = 'login'
        f.password = ''
      } else {
        session.value = data.session
        f.password = ''
        announce('✔ Registro exitoso. ¡Bienvenido a SERVITEC!')
        await loadProfile()
      }
    } else {
      const { data, error } = await withTimeout(supabase.auth.signInWithPassword({ email, password: f.password }))
      if (error) throw error
      session.value = data.session
      f.password = ''
      await loadProfile()
    }
  } catch (e) {
    console.error('Autenticación:', e)
    authError.value = authMessage(e)
    authDebug.value = [e && e.status, e && e.code, e && e.message].filter(Boolean).join(' · ')
  } finally {
    authBusy.value = false
  }
}
async function rejectAccess(message) {
  authError.value = message
  authInfo.value = ''
  try { await supabase.auth.signOut() } catch { }
  session.value = null
  role.value = 'Docente'
  page.value = 'inicio'
  requests.value = []
  parts.value = []
  actas.value = []
  cash.value = []
  movements.value = []
}
async function loadProfile() {
  if (!supabase || !session.value) return
  const uid = session.value.user.id
  let res = await supabase.from('perfiles').select('rol, nombre, rol_solicitado').eq('id', uid).maybeSingle()
  if (res.error) res = await supabase.from('perfiles').select('rol, nombre').eq('id', uid).maybeSingle()
  const { data, error } = res
  if (error) {
    console.error('Perfil:', error)
    const permiso = error.code === '42501' || /permission|policy|row-level/i.test(error.message || '')
    await rejectAccess(permiso
      ? 'Ingresaste bien, pero tu cuenta no tiene permiso para leer su perfil. Hay que revisar las políticas (RLS) de Supabase.'
      : 'Ingresaste bien, pero no se pudo leer tu perfil: ' + (error.message || 'error desconocido'))
    return
  }
  if (!data) { await rejectAccess('Tu cuenta no tiene un perfil válido. Pedile al administrador que lo revise.'); return }
  if (!roleLabels[data.rol]) { await rejectAccess('Tu perfil tiene un rol que no es válido. Pedile al administrador que lo revise.'); return }
  role.value = roleLabels[data.rol]
  page.value = 'inicio'
  currentTeacher.value = data.nombre
  requestedRole.value = data.rol_solicitado && data.rol_solicitado !== data.rol ? (roleLabels[data.rol_solicitado] || '') : ''
  await loadCloud()
}
async function signOut() {
  await supabase.auth.signOut()
  role.value = 'Docente'
  page.value = 'inicio'
  requests.value = []
  parts.value = []
  actas.value = []
  cash.value = []
  movements.value = []
}
async function loadProfiles() {
  if (!supabase || role.value !== 'Administrador') return
  adminMsg.value = 'Cargando usuarios…'
  let res = await supabase.from('perfiles').select('id, nombre, rol, rol_solicitado, created_at').order('nombre')
  if (res.error) res = await supabase.from('perfiles').select('id, nombre, rol, created_at').order('nombre')
  const { data, error } = res
  if (error) { adminMsg.value = 'No se pudieron cargar los usuarios.'; return }
  profiles.value = data
  adminMsg.value = data.length ? '' : 'Todavía no hay usuarios.'
}
async function approveRole(p) {
  if (p.rol_solicitado) await changeRole(p, p.rol_solicitado)
}
async function changeRole(p, newRole) {
  if (!supabase || role.value !== 'Administrador' || p.id === session.value.user.id) return
  if (!Object.keys(roleLabels).includes(newRole)) return
  const { error } = await supabase.from('perfiles').update({ rol: newRole }).eq('id', p.id)
  if (error) { announce('No se pudo cambiar el rol.'); await loadProfiles(); return }
  p.rol = newRole
  announce('Rol actualizado.')
}
function nameOf(id) {
  if (!id) return '—'
  if (session.value && id === session.value.user.id) return 'Vos'
  return profileNames.value[id] || '—'
}
onMounted(async () => {
  if (!supabase) return
  checkConnection()
  supabase.auth.onAuthStateChange((_event, sess) => {
    session.value = sess
    if (sess) setTimeout(loadProfile, 0)
  })
  try {
    const { data } = await withTimeout(supabase.auth.getSession())
    if (data.session) { session.value = data.session; loadProfile() }
  } catch (e) {
    console.error('Sesión:', e)
    authError.value = authMessage(e)
  } finally {
    authLoading.value = false
  }
})
watch(page, p => { if (p === 'admin') loadProfiles() })

onMounted(() => {
  loadLocal()
  lastUpdate.value = new Date().toLocaleString('es-AR')
})

function openNewRequest() {
  if (role.value !== 'Docente' && !canManageRequests.value) return
  form.value = blankRequest()
  if (role.value === 'Docente') form.value.teacher = currentTeacher.value
  editingId.value = null
  showRequestForm.value = true
}
function editRequest(item) {
  if (!(canManageRequests.value || (role.value === 'Docente' && (supabase || item.teacher === currentTeacher.value)))) return
  if (['Cancelado', 'Entregado'].includes(item.status)) { announce('No se pueden modificar pedidos finalizados.'); return }
  form.value = { teacher: item.teacher, equipment: item.equipment, asset: item.asset, problem: item.problem, urgency: item.urgency }
  editingId.value = item.id
  showRequestForm.value = true
}
function submitRequest() {
  if (role.value !== 'Docente' && !canManageRequests.value) return
  if (role.value === 'Docente') form.value.teacher = currentTeacher.value
  if (editingId.value && !requests.value.some(r => r.id === editingId.value && !['Cancelado', 'Entregado'].includes(r.status) && (canManageRequests.value || (supabase || r.teacher === currentTeacher.value)))) { announce('No podés modificar este pedido.'); return }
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
    <div v-if="needsLogin" class="auth">
      <form class="auth-card" novalidate @submit.prevent="submitAuth">
        <h1>SERVITEC</h1>
        <p class="auth-sub">{{ authMode === 'register' ? 'Crear cuenta' : 'Bienvenido' }}</p>
        <p v-if="authLoading" class="auth-sub">Verificando sesión…</p>
        <template v-else>
          <p v-if="connState==='error'" class="auth-error" role="alert">No hay conexión con Supabase.</p>
          <label v-if="authMode==='register'">Nombre<input v-model="loginForm.nombre" type="text" autocomplete="name" maxlength="60" /></label>
          <label>Usuario<input v-model="loginForm.email" type="email" autocomplete="username" placeholder="correo electrónico" /></label>
          <label>Contraseña<input v-model="loginForm.password" type="password" :placeholder="authMode==='register' ? 'mínimo 6 caracteres' : ''" :autocomplete="authMode==='register' ? 'new-password' : 'current-password'" /></label>
          <label v-if="authMode==='register'">Rol
            <select v-model="loginForm.rol"><option v-for="r in signupRoles" :key="r.value" :value="r.value">{{ r.label }}</option></select>
          </label>
          <p v-if="authMode==='register'" class="auth-detail">El administrador aprueba el rol.</p>
          <p v-if="authError" class="auth-error" role="alert">{{ authError }}</p>
          <p v-if="authDebug" class="auth-detail">{{ authDebug }}</p>
          <p v-if="authInfo" class="auth-ok" role="status"><span>✔</span>{{ authInfo }}</p>
          <button class="auth-main" type="submit" :disabled="authBusy">{{ authBusy ? 'Procesando…' : (authMode==='register' ? 'Crear cuenta' : 'Iniciar sesión') }}</button>
          <button class="auth-alt" type="button" :disabled="authBusy" @click="setAuthMode(authMode==='register' ? 'login' : 'register')">{{ authMode==='register' ? 'Ya tengo cuenta' : 'Registrarme' }}</button>
        </template>
      </form>
    </div>
    <header v-if="!needsLogin" class="topbar">
      <a class="brand" href="#" @click.prevent="page='inicio'">
        <span class="brand-icon">S</span><span><strong>SERVITEC</strong><small>Soporte técnico escolar</small></span>
      </a>
      <div v-if="cloud && session" class="role-select">{{ session.user.email }} · {{ role }} <button class="mini" @click="signOut">Salir</button></div>
      <label v-else-if="!cloud" class="role-select">Vista de prueba
        <select v-model="role" aria-label="Seleccionar rol simulado">
          <option>Docente</option><option>Atención y Comunicación</option><option>Técnico</option><option>Registro y Logística</option><option>Tesorero</option>
        </select>
      </label>
    </header>

    <div v-if="!needsLogin" class="layout">
      <aside class="sidebar">
        <p class="nav-caption">MENÚ PRINCIPAL</p>
        <button :class="{active:page==='inicio'}" @click="page='inicio'">⌂ <span>Inicio</span></button>
        <button v-if="role==='Docente' || canManageRequests" @click="page='pedidos'; openNewRequest()">＋ <span>Nueva solicitud</span></button>
        <button v-if="canPedidos" :class="{active:page==='pedidos'}" @click="page='pedidos'">▤ <span>{{ role==='Docente' ? 'Mis pedidos' : 'Gestión de pedidos' }}</span></button>
        <button v-if="allowedPages.includes('reparaciones')" :class="{active:page==='reparaciones'}" @click="page='reparaciones'">⚒ <span>Reparaciones</span></button>
        <button v-if="allowedPages.includes('repuestos')" :class="{active:page==='repuestos'}" @click="page='repuestos'">▣ <span>Repuestos</span></button>
        <button v-if="allowedPages.includes('actas')" :class="{active:page==='actas'}" @click="page='actas'">☷ <span>Actas</span></button>
        <button v-if="canSeeStats" :class="{active:page==='tablero'}" @click="page='tablero'">◔ <span>Tablero</span></button>
        <button v-if="canSeeStats" :class="{active:page==='informe'}" @click="page='informe'">☰ <span>Informe</span></button>
        <button v-if="canTreasury" :class="{active:page==='caja'}" @click="page='caja'">＄ <span>Caja</span></button>
        <button v-if="role==='Administrador'" :class="{active:page==='admin'}" @click="page='admin'">⚙ <span>Administración</span></button>
        <div class="sidebar-note"><strong>Versión final</strong><p v-if="cloud">Ingresaste con tu cuenta. Los pedidos, fichas, repuestos y actas se guardan en Supabase.</p><p v-else>Los roles están simulados. No usar datos personales reales en esta demostración.</p></div>
      </aside>

      <main class="main">
        <div v-if="notice" class="toast" role="status">{{ notice }}</div>
        <section v-if="page==='inicio'">
          <div class="welcome">
            <div><p class="eyebrow">{{ homeInfo.eyebrow }}</p><h1>{{ cloud && currentTeacher ? 'Hola, ' + currentTeacher + '. Te damos la bienvenida a SERVITEC' : 'Hola, bienvenido a SERVITEC' }}</h1><p>Tu rol en la precooperativa: <strong>{{ role }}</strong>. {{ homeInfo.text }}</p>
              <button class="primary" @click="homeAction">{{ homeInfo.button }}</button>
            </div><div class="welcome-art">{{ homeInfo.icon }}<span>{{ homeInfo.art }}</span></div>
          </div>
          <div class="demo-banner" v-if="cloud && requestedRole">ⓘ Tu cuenta está activa como {{ role }}. Pediste el rol {{ requestedRole }}: el administrador tiene que aprobarlo.</div>
          <div class="demo-banner" v-if="!cloud">ⓘ DEMOSTRACIÓN · Se utilizan datos ficticios. Los cambios se guardan solo en este navegador.</div>
          <div class="stat-grid" v-if="canPedidos">
            <div class="stat-card"><span>{{ role==='Docente' ? 'Mis pedidos' : 'Pedidos registrados' }}</span><strong>{{stats.total}}</strong><small>Total registrados</small></div>
            <div class="stat-card"><span>Pendientes</span><strong>{{stats.pending}}</strong><small>Esperan revisión</small></div>
            <div class="stat-card"><span>En reparación</span><strong>{{stats.repair}}</strong><small>En proceso</small></div>
            <div class="stat-card"><span>Finalizados</span><strong>{{stats.done}}</strong><small>Listos para retirar o entregados</small></div>
          </div>
          <div class="stat-grid" v-if="canPartsView || canTreasury">
            <div class="stat-card" v-if="canPartsView"><span>Repuestos</span><strong>{{partsTotal}}</strong><small>{{parts.length}} tipos en inventario</small></div>
            <template v-if="canTreasury">
              <div class="stat-card"><span>Ingresos</span><strong>{{money(cashTotals.income)}}</strong><small>Caja</small></div>
              <div class="stat-card"><span>Egresos</span><strong>{{money(cashTotals.expense)}}</strong><small>Caja</small></div>
              <div class="stat-card"><span>Saldo</span><strong>{{money(cashTotals.balance)}}</strong><small>Ingresos − egresos</small></div>
            </template>
          </div>
          <div class="panel" v-if="canPedidos"><div class="panel-heading"><div><h2>Actividad reciente</h2><p>Últimos pedidos</p></div><button class="text-button" @click="page='pedidos'">Ver todos →</button></div>
            <div class="table-wrap"><table><thead><tr><th>Pedido</th><th>Equipo</th><th>Falla</th><th>Estado</th></tr></thead><tbody>
              <tr v-for="r in availableRequests.slice(0,4)" :key="r.id"><td>#{{r.id}}</td><td>{{r.equipment}}</td><td>{{r.problem}}</td><td><span class="status" :class="statusClass(r.status)">{{r.status}}</span></td></tr>
              <tr v-if="availableRequests.length===0"><td colspan="4" class="empty">Todavía no hay pedidos.</td></tr>
            </tbody></table></div>
          </div>
          <div class="panel" v-else><div class="panel-heading"><div><h2>Últimos movimientos de caja</h2><p>Ingresos y egresos recientes</p></div><button class="text-button" @click="page='caja'">Ir a Caja →</button></div>
            <div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Concepto</th><th>Monto</th></tr></thead><tbody>
              <tr v-for="c in cash.slice(0,5)" :key="c.id"><td>{{c.date}}</td><td>{{c.type}}</td><td>{{c.concept}}</td><td>{{money(c.amount)}}</td></tr>
              <tr v-if="cash.length===0"><td colspan="4" class="empty">Todavía no hay movimientos.</td></tr>
            </tbody></table></div>
          </div>
        </section>

        <section v-else-if="page==='pedidos'">
          <div class="page-title"><div><p class="eyebrow">SERVICIO TÉCNICO</p><h1>{{role==='Docente'?'Mis pedidos':'Gestión de pedidos'}}</h1><p>Buscá, revisá y actualizá las solicitudes.</p></div><button v-if="role==='Docente'||role==='Atención y Comunicación'" class="primary" @click="openNewRequest">＋ Nuevo pedido</button></div>
          <div class="panel">
            <div class="filters"><input v-model="search" placeholder="Buscar por equipo, código o falla…" aria-label="Buscar pedidos"/><select v-model="filterStatus" aria-label="Filtrar por estado"><option>Todos</option><option>Pendiente</option><option>En reparación</option><option>Listo para retirar</option><option>Entregado</option><option>Cancelado</option></select></div>
            <div class="table-wrap"><table><thead><tr><th>N.º</th><th>Docente</th><th>Equipo / código</th><th>Falla</th><th>Urgencia</th><th>Fecha</th><th>Estado</th><th>Acciones</th></tr></thead>
              <tbody><tr v-for="r in filteredRequests" :key="r.id"><td>#{{r.id}}</td><td>{{r.teacher}}</td><td>{{r.equipment}}<small class="subline">{{r.asset}}</small></td><td>{{r.problem}}</td><td>{{r.urgency}}</td><td>{{r.date}}</td><td><span class="status" :class="statusClass(r.status)">{{r.status}}</span><small v-if="r.diagnosis" class="subline">{{r.diagnosis}}</small></td>
                <td class="actions"><select v-if="(canManageRequests || canEditRepair) && !['Cancelado','Entregado'].includes(r.status)" class="mini" :value="r.status" aria-label="Cambiar estado" @change="changeStatus(r, $event.target.value)"><option v-if="!statusChoices.includes(r.status)" :value="r.status" disabled>{{r.status}}</option><option v-for="st in statusChoices" :key="st" :value="st">{{st}}</option></select><button class="mini" @click="editRequest(r)" v-if="(role==='Docente'||canManageRequests) && !['Cancelado','Entregado'].includes(r.status)">Editar</button><button class="mini" @click="startRepair(r)" v-if="canEditRepair && !['Cancelado','Entregado'].includes(r.status)">Ficha</button><button class="mini danger" @click="cancelRequest(r)" v-if="canManageRequests && !['Cancelado','Entregado'].includes(r.status)">Cancelar</button></td></tr>
                <tr v-if="filteredRequests.length===0"><td colspan="8" class="empty">No hay pedidos que coincidan con la búsqueda.</td></tr>
              </tbody></table></div>
          </div>
        </section>

        <section v-else-if="page==='reparaciones'">
          <div class="page-title"><div><p class="eyebrow">ÁREA TÉCNICA</p><h1>Fichas de reparación</h1><p>Seleccioná un pedido para documentar el trabajo.</p></div></div>
          <div class="panel"><div class="table-wrap"><table><thead><tr><th>Pedido</th><th>Equipo</th><th>Falla</th><th>Estado</th><th></th></tr></thead><tbody>
            <tr v-for="r in repairableRequests" :key="r.id"><td>#{{r.id}}</td><td>{{r.equipment}} · {{r.asset}}</td><td>{{r.problem}}</td><td>{{r.status}}</td><td class="actions"><template v-if="canEditRepair"><button v-if="r.status==='Pendiente'" class="mini" @click="takeRequest(r)">Tomar</button><button v-if="r.status==='En reparación'" class="mini" @click="markReady(r)">Marcar listo</button><button class="mini" @click="startRepair(r)">Completar ficha</button></template></td></tr>
          </tbody></table></div>
            <form v-if="editingId && canEditRepair" class="form-grid repair-editor" @submit.prevent="saveRepair(requests.find(r=>r.id===editingId))">
              <h2 class="full">Ficha del pedido #{{editingId}}</h2><label>Diagnóstico<textarea v-model="repairForm.diagnosis" required placeholder="Describí la causa de la falla"></textarea></label><label>Trabajo realizado<textarea v-model="repairForm.work" required placeholder="Detallá las tareas realizadas"></textarea></label><label>Repuestos utilizados<input v-model="repairForm.parts" placeholder="Nombre y cantidad, o ninguno"/></label><label>Estado<select v-model="repairForm.status"><option>Pendiente</option><option>En reparación</option><option>Listo para retirar</option><option>Entregado</option></select></label><div class="full"><button class="primary">Guardar ficha</button></div>
            </form>
          </div>
        </section>

        <section v-else-if="page==='repuestos'">
          <div class="page-title"><div><p class="eyebrow">RECURSOS</p><h1>Control de repuestos</h1><p>Inventario de repuestos, con cantidades y movimientos.</p></div><div v-if="canRegistro"><button class="secondary" @click="showMoveForm=!showMoveForm">⇄ Registrar entrada o salida</button> <button class="primary" @click="showPartForm=!showPartForm">＋ Agregar repuesto</button></div></div>
          <form v-if="showMoveForm && canRegistro" class="panel form-grid" @submit.prevent="saveMovement"><h2 class="full">Movimiento de repuesto</h2>
            <label>Repuesto<select v-model="moveForm.partId" required><option value="" disabled>Elegí un repuesto</option><option v-for="p in parts" :key="p.id" :value="p.id">{{p.name}} (hay {{p.quantity}})</option></select></label>
            <label>Tipo<select v-model="moveForm.type"><option v-for="t in moveTypes" :key="t">{{t}}</option></select></label>
            <label>Cantidad<input v-model.number="moveForm.quantity" type="number" min="1" step="1" required/></label>
            <label>Observaciones<input v-model="moveForm.note" maxlength="120" placeholder="Ej.: retiro para el pedido #1002"/></label>
            <div class="full"><button class="primary" type="submit">Guardar movimiento</button></div>
          </form>
          <form v-if="showPartForm" class="panel form-grid" @submit.prevent="savePart"><label>Nombre del repuesto<input v-model="partForm.name" required maxlength="80"/></label><label>Cantidad disponible<input v-model.number="partForm.quantity" type="number" min="0" step="1" required/></label><div class="full"><button class="primary">Guardar repuesto</button></div></form>
          <div class="panel"><div class="table-wrap"><table><thead><tr><th>Repuesto</th><th>Cantidad</th><th>Estado</th></tr></thead><tbody><tr v-for="p in parts" :key="p.id"><td>{{p.name}}</td><td>{{p.quantity}}</td><td><span class="status ready">{{p.movement}}</span></td></tr></tbody></table></div></div>
          <div class="panel" v-if="movements.length"><h2>Últimos movimientos</h2><div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Repuesto</th><th>Tipo</th><th>Cantidad</th><th>Observaciones</th><th>Responsable</th></tr></thead><tbody>
            <tr v-for="m in movements.slice(0,10)" :key="m.id"><td>{{m.date}}</td><td>{{m.partName}}</td><td>{{m.type}}</td><td>{{m.quantity}}</td><td>{{m.note}}</td><td>{{nameOf(m.by)}}</td></tr>
          </tbody></table></div></div>
        </section>

        <section v-else-if="page==='actas'">
          <div class="page-title"><div><p class="eyebrow">ORGANIZACIÓN</p><h1>Actas de reuniones</h1><p>Registro de temas, participantes y decisiones (datos de prueba).</p></div></div>
          <form v-if="canRegistro" class="panel form-grid" @submit.prevent="saveActa"><h2 class="full">Nueva acta</h2><label>Fecha<input v-model="actaForm.date" type="date" required/></label><label>Presentes (usar códigos ficticios)<input v-model="actaForm.attendees" placeholder="Ej.: Integrante A, Integrante B"/></label><label class="full">Temas tratados<textarea v-model="actaForm.topics" required></textarea></label><label class="full">Decisiones<textarea v-model="actaForm.decisions"></textarea></label><div class="full"><button class="primary">Guardar acta</button></div></form>
          <div class="panel" v-for="a in actas" :key="a.id"><strong>Acta · {{a.date}}</strong><p>{{a.topics}}</p><p>{{a.decisions}}</p><small>{{ cloud ? 'Registrada por ' + nameOf(a.by) : 'Registro de demostración guardado en este navegador.' }}</small></div>
        </section>

        <section v-else-if="page==='tablero' && canSeeStats">
          <div class="page-title"><div><p class="eyebrow">SEGUIMIENTO</p><h1>Tablero de control</h1><p>Lo consulta el equipo de la precooperativa para decidir qué pedido atender primero y ver cómo avanza el trabajo.</p></div><button class="primary" @click="refreshData" :disabled="loadState==='loading'">↻ Actualizar</button></div>
          <div class="update-line"><span>Última actualización: <strong>{{ lastUpdate || 'sin datos' }}</strong>. Se actualiza al entrar a esta pantalla y con el botón Actualizar.</span></div>
          <div class="panel no-print"><div class="period-row"><label>Período (mes)<select v-model="dashMonth"><option>Todos</option><option v-for="m in monthOptions" :key="m">{{ m }}</option></select></label><span class="form-hint">El filtro cambia los indicadores y los dos gráficos.</span></div></div>
          <div v-if="loadState==='loading'" class="state-box">Cargando datos…</div>
          <template v-else>
            <div v-if="loadState==='error'" class="state-box error">Hubo un problema al leer algunos datos guardados. Se muestran valores de ejemplo para esos datos.</div>
            <div v-if="dashRequests.length===0" class="state-box">No hay pedidos en el período elegido. Probá con otro mes o elegí Todos.</div>
            <template v-else>
              <div class="kpi-grid">
                <div class="kpi-card" v-for="k in dash.kpis" :key="k.key">
                  <h3>{{ k.name }}</h3>
                  <p v-if="k.display!==null" class="kpi-value">{{ k.display }}</p>
                  <p v-else class="kpi-value na">No se puede calcular</p>
                  <p class="kpi-meta">{{ k.meta }} · Período: {{ dashPeriod }}</p>
                  <p class="kpi-detail">{{ k.display!==null ? k.detail : k.reason }}</p>
                  <span class="kpi-tag" :class="k.ok===null?'na':k.ok?'ok':'bad'">{{ k.ok===null ? 'Sin resultado' : k.ok ? 'Meta cumplida' : 'Meta no alcanzada' }}</span>
                </div>
              </div>
              <div class="chart-grid">
                <BarChart title="Pedidos por estado" subtitle="Cantidad de pedidos según su estado actual" :items="dash.byStatus" :total="dash.total" :period="dashPeriod" />
                <BarChart title="Pedidos por urgencia" subtitle="Pedidos sin cancelar según su urgencia" :items="dash.byUrgency" :total="dash.activeTotal" :period="dashPeriod" />
              </div>
            </template>
          </template>
        </section>

        <section v-else-if="page==='informe' && canSeeStats">
          <div class="page-title no-print"><div><p class="eyebrow">SEGUIMIENTO</p><h1>Informe de seguimiento</h1><p>Explica qué pasó en un período. Podés imprimirlo o guardarlo como PDF desde el navegador.</p></div><div><button class="secondary" @click="refreshData">↻ Actualizar</button> <button class="primary" @click="printReport">Imprimir / Guardar PDF</button></div></div>
          <div class="panel no-print"><div class="period-row"><label>Desde<input type="date" v-model="reportFrom"/></label><label>Hasta<input type="date" v-model="reportTo"/></label></div></div>
          <div v-if="loadState==='loading'" class="state-box">Cargando datos…</div>
          <article v-else class="panel report-sheet">
            <h2>Informe de seguimiento de pedidos · SERVITEC</h2>
            <div v-if="loadState==='error'" class="state-box error">Hubo un problema al leer algunos datos guardados. Se muestran valores de ejemplo para esos datos.</div>
            <dl class="info-list">
              <dt>Período</dt><dd>{{ reportPeriod }}</dd>
              <dt>Propósito</dt><dd>Revisar cómo avanzaron los pedidos de soporte técnico y decidir mejoras.</dd>
              <dt>Destinatarios</dt><dd>Equipo de la precooperativa y docente de la materia.</dd>
              <dt>Frecuencia</dt><dd>Mensual.</dd>
              <dt>Quién puede consultarlo</dt><dd>Las vistas Atención y Comunicación, Técnico y Registro y Logística. Esta restricción es solo de la interfaz de prueba y no es seguridad real.</dd>
              <dt>Objetivo</dt><dd>Atender los pedidos en orden de urgencia y terminar la mayoría de los que se reciben en el mes.</dd>
              <dt>Fuente de datos</dt><dd>Pedidos guardados en este navegador (datos ficticios de prueba).</dd>
              <dt>Última actualización</dt><dd>{{ lastUpdate || 'sin datos' }}</dd>
            </dl>
            <div v-if="reportRequests.length===0" class="state-box">No hay pedidos en el período elegido.</div>
            <template v-else>
              <h3>Indicadores</h3>
              <div class="table-wrap"><table><thead><tr><th>Indicador</th><th>Resultado</th><th>Meta</th><th>Estado</th></tr></thead><tbody>
                <tr v-for="k in report.kpis" :key="k.key"><td>{{ k.name }}</td><td>{{ k.display!==null ? k.display : 'No se puede calcular: ' + k.reason }}</td><td>{{ k.meta }}</td><td>{{ k.ok===null ? 'Sin resultado' : k.ok ? 'Meta cumplida' : 'Meta no alcanzada' }}</td></tr>
              </tbody></table></div>
              <h3>Pedidos del período</h3>
              <div class="table-wrap"><table><thead><tr><th>N.º</th><th>Equipo / código</th><th>Urgencia</th><th>Fecha</th><th>Estado</th></tr></thead><tbody>
                <tr v-for="r in reportRequests" :key="r.id"><td>#{{ r.id }}</td><td>{{ r.equipment }} · {{ r.asset }}</td><td>{{ r.urgency }}</td><td>{{ r.date }}</td><td><span class="status" :class="statusClass(r.status)">{{ r.status }}</span></td></tr>
              </tbody></table></div>
              <h3>Gráfico</h3>
              <BarChart title="Pedidos por estado" subtitle="Cantidad de pedidos según su estado actual" :items="report.byStatus" :total="report.total" :period="reportPeriod" />
            </template>
            <h3>Interpretación y acciones de mejora</h3>
            <textarea class="report-note no-print" v-model="reportNote" aria-label="Interpretación del informe"></textarea>
            <p class="print-only">{{ reportNote }}</p>
          </article>
        </section>

        <section v-else-if="page==='admin' && role==='Administrador'">
          <div class="page-title"><div><p class="eyebrow">ADMINISTRACIÓN</p><h1>Usuarios y roles</h1><p>Solo el administrador ve esta pantalla. Los usuarios nuevos entran como Docente y acá se les cambia el rol.</p></div><button class="secondary" @click="loadProfiles">↻ Actualizar</button></div>
          <div class="panel">
            <p v-if="adminMsg">{{ adminMsg }}</p>
            <div v-else class="table-wrap"><table><thead><tr><th>Nombre</th><th>Alta</th><th>Pidió</th><th>Rol</th><th></th></tr></thead><tbody>
              <tr v-for="p in profiles" :key="p.id"><td>{{ p.nombre }}<span v-if="session && p.id===session.user.id"> (vos)</span></td><td>{{ String(p.created_at).slice(0,10) }}</td><td>{{ p.rol_solicitado ? roleLabels[p.rol_solicitado] : '—' }}</td>
                <td><select :value="p.rol" :disabled="session && p.id===session.user.id" @change="changeRole(p, $event.target.value)">
                  <option v-for="(label, key) in roleLabels" :key="key" :value="key">{{ label }}</option></select></td>
                <td><button v-if="p.rol_solicitado && p.rol_solicitado!==p.rol && !(session && p.id===session.user.id)" class="mini" @click="approveRole(p)">Aprobar</button></td></tr>
            </tbody></table></div>
          </div>
        </section>

        <section v-else-if="page==='caja' && canTreasury">
          <div class="page-title"><div><p class="eyebrow">TESORERÍA</p><h1>Caja de la precooperativa</h1><p>Ingresos y egresos de dinero. Los movimientos no se borran: quedan como historial.</p></div></div>
          <div class="kpi-grid">
            <div class="kpi-card"><h3>Ingresos</h3><p class="kpi-value">{{ money(cashTotals.income) }}</p></div>
            <div class="kpi-card"><h3>Egresos</h3><p class="kpi-value">{{ money(cashTotals.expense) }}</p></div>
          </div>
          <div class="kpi-card"><h3>Saldo disponible</h3><p class="kpi-value">{{ money(cashTotals.balance) }}</p><p class="kpi-meta">Saldo = ingresos − egresos</p></div>
          <form class="panel form-grid" @submit.prevent="saveCash"><h2 class="full">Nuevo movimiento</h2>
            <label>Fecha<input v-model="cashForm.date" type="date" /></label>
            <label>Tipo<select v-model="cashForm.type"><option>Ingreso</option><option>Egreso</option></select></label>
            <label>Concepto<input v-model="cashForm.concept" maxlength="120" placeholder="Ej: compra de repuestos" /></label>
            <label>Monto (pesos)<input v-model="cashForm.amount" type="number" min="0" step="0.01" /></label>
            <button class="primary full" type="submit">Guardar movimiento</button>
          </form>
          <div class="panel"><div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Concepto</th><th>Monto</th><th>Responsable</th></tr></thead><tbody>
            <tr v-for="c in cash" :key="c.id"><td>{{ c.date }}</td><td>{{ c.type }}</td><td>{{ c.concept }}</td><td>{{ money(c.amount) }}</td><td>{{ nameOf(c.by) }}</td></tr>
            <tr v-if="cash.length===0"><td colspan="5">Todavía no hay movimientos.</td></tr>
          </tbody></table></div></div>
        </section>

      </main>
    </div>

    <div v-if="showRequestForm" class="modal-backdrop" @click.self="showRequestForm=false">
      <form class="modal form-grid" @submit.prevent="submitRequest"><div class="modal-head full"><div><p class="eyebrow">SOLICITUD</p><h2>{{editingId?'Modificar pedido':'Solicitar reparación'}}</h2></div><button type="button" class="close" @click="showRequestForm=false">×</button></div>
        <label>Docente / código de prueba<input v-model="form.teacher" :readonly="role==='Docente'" required maxlength="100" placeholder="Ej.: Docente de prueba C"/></label>
        <label>Tipo de equipo<select v-model="form.equipment"><option>Netbook</option><option>Notebook</option><option>PC de escritorio</option><option>Proyector</option><option>Otro</option></select></label>
        <label>Código del equipo<input v-model="form.asset" required maxlength="40" placeholder="Ej.: NET-004"/></label>
        <label>Urgencia<select v-model="form.urgency"><option>Alta</option><option>Media</option><option>Baja</option></select></label>
        <label class="full">Descripción de la falla<textarea v-model="form.problem" required maxlength="500" placeholder="Explicá qué problema tiene el equipo"></textarea></label>
        <p class="full form-hint">No ingreses información personal real. Esta versión usa datos de prueba.</p><div class="full modal-actions"><button type="button" class="secondary" @click="showRequestForm=false">Volver</button><button class="primary">{{editingId?'Guardar cambios':'Registrar pedido'}}</button></div>
      </form>
    </div>
  </div>
</template>