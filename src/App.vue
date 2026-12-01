
<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { supabase } from './supabase.js'

// ============================================
// SERVITEC - CONFIGURACIÓN GENERAL
// ============================================

const cloud = Boolean(supabase)

const session = ref(null)
const authLoading = ref(Boolean(supabase))
const authBusy = ref(false)
const authMode = ref('login')
const authError = ref('')
const authInfo = ref('')

const loginForm = ref({
  nombre: '',
  email: '',
  password: ''
})

const currentTeacher = ref('Usuario')
const role = ref('Docente')
const profiles = ref([])
const profileNames = ref({})

const roleLabels = {
  admin: 'Administrador',
  docente: 'Docente',
  atencion: 'Atención y Comunicación',
  tecnico: 'Técnico',
  registro: 'Registro y Logística',
  tesorero: 'Tesorero'
}

const roleKeys = {
  Administrador: 'admin',
  Docente: 'docente',
  'Atención y Comunicación': 'atencion',
  Técnico: 'tecnico',
  'Registro y Logística': 'registro',
  Tesorero: 'tesorero'
}

// ============================================
// PERMISOS
// ============================================

const isAdmin = computed(() => role.value === 'Administrador')

const canManageRequests = computed(() =>
  ['Administrador', 'Atención y Comunicación'].includes(role.value)
)

const canEditRepair = computed(() =>
  ['Administrador', 'Técnico'].includes(role.value)
)

const canRegistro = computed(() =>
  ['Administrador', 'Registro y Logística'].includes(role.value)
)

const canTreasury = computed(() =>
  ['Administrador', 'Tesorero'].includes(role.value)
)

const canSeeStats = computed(() => role.value !== 'Docente')

// ============================================
// NAVEGACIÓN Y AVISOS
// ============================================

const page = ref('inicio')
const notice = ref('')
let noticeTimer = null

function announce(message) {
  notice.value = message

  if (noticeTimer) clearTimeout(noticeTimer)

  noticeTimer = setTimeout(() => {
    notice.value = ''
    noticeTimer = null
  }, 4500)
}

function setAuthMode(mode) {
  authMode.value = mode
  authError.value = ''
  authInfo.value = ''
}

function goTo(target) {
  const allowed = {
    inicio: true,
    pedidos: true,
    reparaciones: canEditRepair.value || isAdmin.value,
    repuestos: canRegistro.value || canEditRepair.value || isAdmin.value,
    actas: canRegistro.value || isAdmin.value,
    tablero: canSeeStats.value || isAdmin.value,
    informe: canSeeStats.value || isAdmin.value,
    caja: canTreasury.value,
    admin: isAdmin.value
  }

  if (!allowed[target]) {
    announce('No tenés permiso para ingresar a esa sección.')
    return
  }

  page.value = target
}

// ============================================
// DATOS PRINCIPALES
// ============================================

const requests = ref([
  {
    id: 1001,
    teacher: 'Docente de prueba A',
    equipment: 'Netbook',
    asset: 'NET-001',
    problem: 'No enciende',
    urgency: 'Alta',
    date: '2026-10-29',
    status: 'Pendiente',
    diagnosis: '',
    work: '',
    parts: ''
  },
  {
    id: 1002,
    teacher: 'Docente de prueba B',
    equipment: 'Notebook',
    asset: 'NOTE-002',
    problem: 'La batería no carga',
    urgency: 'Media',
    date: '2026-10-28',
    status: 'En reparación',
    diagnosis: 'Batería agotada',
    work: 'Revisión inicial',
    parts: 'Ninguno'
  },
  {
    id: 1003,
    teacher: 'Docente de prueba A',
    equipment: 'Netbook',
    asset: 'NET-003',
    problem: 'Teclado con fallas',
    urgency: 'Baja',
    date: '2026-10-24',
    status: 'Listo para retirar',
    diagnosis: 'Tecla dañada',
    work: 'Limpieza y prueba',
    parts: 'Teclado'
  }
])

const parts = ref([
  {
    id: 1,
    name: 'Cargador universal',
    quantity: 3,
    movement: 'Disponible'
  },
  {
    id: 2,
    name: 'Teclado compatible',
    quantity: 1,
    movement: 'Disponible'
  }
])

const actas = ref([])

const movements = ref([])

const cash = ref([
  {
    id: 1,
    date: '2026-10-25',
    type: 'Ingreso',
    concept: 'Aporte inicial',
    amount: 5000
  },
  {
    id: 2,
    date: '2026-10-25',
    type: 'Egreso',
    concept: 'Compra de cargadores',
    amount: 1800
  }
])

// ============================================
// FORMULARIOS
// ============================================

function blankRequest() {
  return {
    equipment: 'Netbook',
    asset: '',
    problem: '',
    urgency: 'Media'
  }
}

const showRequestForm = ref(false)
const showPartForm = ref(false)
const showMoveForm = ref(false)
const showActaForm = ref(false)
const showCashForm = ref(false)

const editingId = ref(null)

const form = ref(blankRequest())

const partForm = ref({
  name: '',
  quantity: 1
})

const repairForm = ref({
  diagnosis: '',
  work: '',
  parts: '',
  status: 'En reparación'
})

const moveForm = ref({
  partId: '',
  type: 'Ingreso',
  quantity: 1,
  note: ''
})

const actaForm = ref({
  date: '',
  attendees: '',
  topics: '',
  decisions: ''
})

const cashForm = ref({
  date: new Date().toISOString().slice(0, 10),
  type: 'Ingreso',
  concept: '',
  amount: ''
})

// ============================================
// BÚSQUEDA Y FILTROS
// ============================================

const search = ref('')
const filterStatus = ref('Todos')

const filteredRequests = computed(() => {
  let result = [...requests.value]

  if (filterStatus.value !== 'Todos') {
    result = result.filter(item =>
      item.status === filterStatus.value
    )
  }

  const term = search.value.trim().toLowerCase()

  if (term) {
    result = result.filter(item =>
      [
        item.teacher,
        item.equipment,
        item.asset,
        item.problem,
        item.status
      ].some(value =>
        String(value || '').toLowerCase().includes(term)
      )
    )
  }

  if (role.value === 'Docente' && !cloud) {
    result = result.filter(item =>
      item.teacher === currentTeacher.value
    )
  }

  return result
})

// ============================================
// ESTADÍSTICAS
// ============================================

const stats = computed(() => ({
  total: requests.value.length,
  pending: requests.value.filter(
    item => item.status === 'Pendiente'
  ).length,
  repair: requests.value.filter(
    item => item.status === 'En reparación'
  ).length,
  ready: requests.value.filter(
    item => item.status === 'Listo para retirar'
  ).length
}))

const partsTotal = computed(() =>
  parts.value.reduce(
    (total, item) => total + Number(item.quantity || 0),
    0
  )
)

const cashTotals = computed(() => {
  const income = cash.value
    .filter(item => item.type === 'Ingreso')
    .reduce((total, item) => total + Number(item.amount || 0), 0)

  const expense = cash.value
    .filter(item => item.type === 'Egreso')
    .reduce((total, item) => total + Number(item.amount || 0), 0)

  return {
    income,
    expense,
    balance: income - expense
  }
})

const greetingName = computed(() => {
  const name = currentTeacher.value || 'Usuario'
  return name.trim().split(/\s+/)[0]
})

// ============================================
// FUNCIONES AUXILIARES
// ============================================

function money(value) {
  return Number(value || 0).toLocaleString('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 2
  })
}

function statusClass(status) {
  if (status === 'Pendiente') return 'pending'
  if (status === 'En reparación') return 'repair'
  if (status === 'Cancelado') return 'cancelled'
  return 'ready'
}

function nameOf(id) {
  if (!id) return '—'
  if (session.value?.user?.id === id) return 'Vos'
  return profileNames.value[id] || '—'
}

function validatePassword(password) {
  return String(password || '').length >= 6
}

function authMessage(error) {
  const message = String(error?.message || error || '').toLowerCase()

  if (message.includes('invalid login')) {
    return 'Correo o contraseña incorrectos.'
  }

  if (message.includes('email not confirmed')) {
    return 'Tenés que confirmar tu correo electrónico.'
  }

  if (message.includes('already registered')) {
    return 'Ese correo ya tiene una cuenta. Iniciá sesión.'
  }

  if (message.includes('password')) {
    return 'La contraseña debe tener al menos 6 caracteres.'
  }

  if (message.includes('failed to fetch') ||
      message.includes('network')) {
    return 'No se pudo conectar. Revisá internet.'
  }

  return error?.message || 'No se pudo completar la operación.'
}

// ============================================
// FIN DE LA PARTE 1
// ============================================

// ============================================
// AUTENTICACIÓN: REGISTRO E INICIO DE SESIÓN
// ============================================

async function submitAuth() {
  authError.value = ''
  authInfo.value = ''

  const email = loginForm.value.email.trim().toLowerCase()
  const password = loginForm.value.password

  if (!email || !password) {
    authError.value = 'Ingresá tu correo y contraseña.'
    return
  }

  if (authMode.value === 'register') {
    const nombre = loginForm.value.nombre.trim()

    if (nombre.length < 2) {
      authError.value = 'Ingresá tu nombre completo.'
      return
    }

    if (!validatePassword(password)) {
      authError.value = 'La contraseña debe tener al menos 6 caracteres.'
      return
    }
  }

  if (!cloud) {
    authError.value = 'La conexión con Supabase no está configurada.'
    return
  }

  authBusy.value = true

  try {
    if (authMode.value === 'register') {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            nombre: loginForm.value.nombre.trim()
          }
        }
      })

      if (error) throw error

      if (data.session) {
        session.value = data.session
        await loadProfile(data.user)
        authInfo.value = '¡Tu cuenta fue creada correctamente!'
      } else {
        authInfo.value =
          '¡Registro realizado! Revisá tu correo para confirmar la cuenta.'
        authMode.value = 'login'
      }

      loginForm.value.password = ''
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      })

      if (error) throw error

      session.value = data.session

      if (data.user) {
        await loadProfile(data.user)
      }

      authInfo.value = '¡Bienvenido/a a SERVITEC!'
      loginForm.value.password = ''
    }
  } catch (error) {
    console.error('Error de autenticación:', error)
    authError.value = authMessage(error)
  } finally {
    authBusy.value = false
    authLoading.value = false
  }
}

// ============================================
// CARGAR PERFIL DEL USUARIO
// ============================================

async function loadProfile(user) {
  if (!user || !cloud) return

  try {
    const { data, error } = await supabase
      .from('perfiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle()

    if (error) throw error

    if (!data) {
      currentTeacher.value =
        user.user_metadata?.nombre ||
        user.email?.split('@')[0] ||
        'Usuario'

      role.value = 'Docente'
      announce('Tu perfil todavía no está creado. Contactá al administrador.')
      return
    }

    const nombre =
      data.nombre ||
      user.user_metadata?.nombre ||
      user.email?.split('@')[0] ||
      'Usuario'

    currentTeacher.value = nombre

    const roleKey = String(data.rol || 'docente').toLowerCase()
    role.value = roleLabels[roleKey] || 'Docente'

    await loadCloud()
  } catch (error) {
    console.error('Error al cargar el perfil:', error)
    authError.value = 'No se pudo cargar tu perfil.'
  }
}

// ============================================
// CERRAR SESIÓN
// ============================================

async function signOut() {
  try {
    if (cloud) {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
    }

    session.value = null
    currentTeacher.value = 'Usuario'
    role.value = 'Docente'
    page.value = 'inicio'

    requests.value = []
    profiles.value = []
    profileNames.value = {}

    authMode.value = 'login'
    authError.value = ''
    authInfo.value = ''

    announce('Sesión cerrada correctamente.')
  } catch (error) {
    console.error('Error al cerrar sesión:', error)
    announce('No se pudo cerrar la sesión.')
  }
}

// ============================================
// CARGAR USUARIOS PARA ADMINISTRACIÓN
// ============================================

async function loadProfiles() {
  if (!cloud || !isAdmin.value) return

  try {
    const { data, error } = await supabase
      .from('perfiles')
      .select('*')
      .order('nombre')

    if (error) throw error

    profiles.value = data || []

    const names = {}

    profiles.value.forEach(profile => {
      names[profile.id] = profile.nombre || profile.email || 'Usuario'
    })

    profileNames.value = names
  } catch (error) {
    console.error('Error al cargar usuarios:', error)
    announce('No se pudieron cargar los usuarios.')
  }
}

// ============================================
// CAMBIAR ROL DE UN USUARIO
// ============================================

async function changeRole(profile, newRole) {
  if (!cloud || !isAdmin.value) return

  if (!profile?.id) return

  if (profile.id === session.value?.user?.id) {
    announce('No podés cambiar tu propio rol.')
    return
  }

  const roleKey = roleKeys[newRole] || newRole

  try {
    const { error } = await supabase
      .from('perfiles')
      .update({ rol: roleKey })
      .eq('id', profile.id)

    if (error) throw error

    announce('Rol actualizado correctamente.')
    await loadProfiles()
  } catch (error) {
    console.error('Error al cambiar el rol:', error)
    announce('No se pudo actualizar el rol.')
  }
}

// ============================================
// CONVERSIÓN DE DATOS DE SUPABASE
// ============================================

function normalizeRequest(item) {
  return {
    ...item,
    id: item.id,
    teacher:
      item.teacher ||
      item.docente ||
      item.nombre_docente ||
      'Docente',
    equipment:
      item.equipment ||
      item.equipo ||
      'Equipo',
    asset:
      item.asset ||
      item.codigo_equipo ||
      item.inventario ||
      item.numero_inventario ||
      '',
    problem:
      item.problem ||
      item.falla ||
      item.problema ||
      '',
    urgency:
      item.urgency ||
      item.urgencia ||
      'Media',
    date:
      item.date ||
      item.fecha ||
      item.created_at ||
      '',
    status:
      item.status ||
      item.estado ||
      'Pendiente',
    diagnosis:
      item.diagnosis ||
      item.diagnostico ||
      '',
    work:
      item.work ||
      item.trabajo_realizado ||
      '',
    parts:
      item.parts ||
      item.repuestos_usados ||
      item.repuestos_utilizados ||
      ''
  }
}
      

function normalizePart(item) {
  return {
    ...item,
    id: item.id,
    name: item.name || item.nombre || 'Repuesto',
    quantity: Number(item.quantity ?? item.cantidad ?? 0),
    movement: item.movement || item.estado || 'Disponible'
  }
}

function normalizeCash(item) {
  return {
    ...item,
    id: item.id,
    date: item.date || item.fecha || '',
    type: item.type || item.tipo || 'Ingreso',
    concept: item.concept || item.concepto || '',
    amount: Number(item.amount ?? item.monto ?? 0)
  }
}

// ============================================
// CARGAR DATOS DESDE SUPABASE
// ============================================

async function loadCloud() {
  if (!cloud || !session.value?.user) return

  try {
    const { data: pedidosData, error: pedidosError } =
      await supabase
        .from('pedidos')
        .select('*')

    if (pedidosError) throw pedidosError

    requests.value = (pedidosData || []).map(normalizeRequest)

    const { data: repuestosData, error: repuestosError } =
      await supabase
        .from('repuestos')
        .select('*')

    if (!repuestosError) {
      parts.value = (repuestosData || []).map(normalizePart)
    }

    if (canRegistro.value || isAdmin.value) {
      const { data: actasData, error: actasError } =
        await supabase
          .from('actas')
          .select('*')

      if (!actasError) {
        actas.value = actasData || []
      }
    }

    if (canEditRepair.value || canRegistro.value || isAdmin.value) {
      const { data: movementsData, error: movementsError } =
        await supabase
          .from('movimientos_repuestos')
          .select('*')

      if (!movementsError) {
        movements.value = movementsData || []
      }
    }

    if (canTreasury.value) {
      const { data: cashData, error: cashError } =
        await supabase
          .from('movimientos_caja')
          .select('*')

      if (!cashError) {
        cash.value = (cashData || []).map(normalizeCash)
      }
    }

    if (isAdmin.value) {
      await loadProfiles()
    }
  } catch (error) {
    console.error('Error al cargar datos:', error)
    announce('No se pudieron actualizar todos los datos.')
  }
}

// ============================================
// GUARDAR Y RECUPERAR DATOS LOCALES
// ============================================

function loadLocal() {
  try {
    const saved = localStorage.getItem('servitec-data')

    if (!saved) return

    const data = JSON.parse(saved)

    if (Array.isArray(data.requests)) {
      requests.value = data.requests
    }

    if (Array.isArray(data.parts)) {
      parts.value = data.parts
    }

    if (Array.isArray(data.actas)) {
      actas.value = data.actas
    }

    if (Array.isArray(data.movements)) {
      movements.value = data.movements
    }

    if (Array.isArray(data.cash)) {
      cash.value = data.cash
    }
  } catch (error) {
    console.error('Error al recuperar datos locales:', error)
  }
}

function saveLocal() {
  if (cloud) return

  try {
    localStorage.setItem(
      'servitec-data',
      JSON.stringify({
        requests: requests.value,
        parts: parts.value,
        actas: actas.value,
        movements: movements.value,
        cash: cash.value
      })
    )
  } catch (error) {
    console.error('Error al guardar datos locales:', error)
  }
}

async function refreshData() {
  if (cloud) {
    await loadCloud()
  } else {
    loadLocal()
    announce('Datos actualizados.')
  }
}

// ============================================
// CONTROL AUTOMÁTICO DE SESIÓN
// ============================================

let authSubscription = null

onMounted(async () => {
  if (!cloud) {
    loadLocal()
    authLoading.value = false
    return
  }

  try {
    const { data, error } = await supabase.auth.getSession()

    if (error) throw error

    session.value = data.session

    if (session.value?.user) {
      await loadProfile(session.value.user)
    }
  } catch (error) {
    console.error('Error al recuperar sesión:', error)
    authError.value = 'No se pudo recuperar la sesión.'
  } finally {
    authLoading.value = false
  }

  const { data: listener } = supabase.auth.onAuthStateChange(
    (_event, newSession) => {
      session.value = newSession

      if (!newSession) {
        currentTeacher.value = 'Usuario'
        role.value = 'Docente'
        requests.value = []
      } else {
        setTimeout(() => {
          loadProfile(newSession.user)
        }, 0)
      }
    }
  )

  authSubscription = listener.subscription
})

// ============================================
// LIMPIEZA AL SALIR
// ============================================

onUnmounted(() => {
  if (authSubscription) {
    authSubscription.unsubscribe()
  }

  if (noticeTimer) {
    clearTimeout(noticeTimer)
  }
})

// ============================================
// GUARDADO AUTOMÁTICO LOCAL
// ============================================

watch(
  [requests, parts, actas, movements, cash],
  () => {
    saveLocal()
  },
  { deep: true }
)

// FIN DE LA PARTE 2



// ============================================
// PEDIDOS: ABRIR Y CERRAR FORMULARIO
// ============================================

function openRequestForm() {
  editingId.value = null
  form.value = blankRequest()
  showRequestForm.value = true
}

function closeRequestForm() {
  showRequestForm.value = false
  editingId.value = null
  form.value = blankRequest()
}

// ============================================
// EDITAR PEDIDO
// ============================================

function editRequest(item) {
  if (!canManageRequests.value && !isAdmin.value) {
    announce('No tenés permiso para editar pedidos.')
    return
  }

  editingId.value = item.id

  form.value = {
    equipment: item.equipment || 'Netbook',
    asset: item.asset || '',
    problem: item.problem || '',
    urgency: item.urgency || 'Media'
  }

  showRequestForm.value = true
}

// ============================================
// GUARDAR PEDIDO
// ============================================

async function saveRequest() {
  const equipment = form.value.equipment.trim()
  const asset = form.value.asset.trim()
  const problem = form.value.problem.trim()

  if (!equipment || !problem) {
    announce('Completá el equipo y el problema.')
    return
  }

  if (!['Alta', 'Media', 'Baja'].includes(form.value.urgency)) {
    announce('Seleccioná una urgencia válida.')
    return
  }

  const today = new Date().toISOString().slice(0, 10)

  const requestData = {
    equipment,
    asset,
    problem,
    urgency: form.value.urgency,
    date: today,
    status: 'Pendiente',
    teacher: currentTeacher.value,
    diagnosis: '',
    work: '',
    parts: ''
  }

  try {
    if (cloud) {
      const userId = session.value?.user?.id

      if (!userId) {
        announce('Tu sesión venció. Volvé a iniciar sesión.')
        return
      }

      if (editingId.value) {
        if (!canManageRequests.value && !isAdmin.value) {
          announce('No tenés permiso para editar pedidos.')
          return
        }

        const { error } = await supabase
          .from('pedidos')
          .update({
            equipo: equipment,
            inventario: asset,
            problema: problem,
            urgencia: form.value.urgency
          })
          .eq('id', editingId.value)

        if (error) throw error

        announce('Pedido actualizado correctamente.')
      } else {
        const { error } = await supabase
          .from('pedidos')
          .insert({
            docente_id: userId,
            docente: currentTeacher.value,
            equipo: equipment,
            inventario: asset,
            problema: problem,
            urgencia: form.value.urgency,
            fecha: today,
            estado: 'Pendiente'
          })

        if (error) throw error

        announce('¡Tu pedido fue registrado correctamente!')
      }

      await loadCloud()
    } else {
      if (editingId.value) {
        const index = requests.value.findIndex(
          item => item.id === editingId.value
        )

        if (index !== -1) {
          requests.value[index] = {
            ...requests.value[index],
            ...requestData
          }
        }

        announce('Pedido actualizado.')
      } else {
        requests.value.unshift({
          id: Date.now(),
          ...requestData
        })

        announce('¡Pedido registrado correctamente!')
      }
    }

    closeRequestForm()
  } catch (error) {
    console.error('Error al guardar pedido:', error)
    announce('No se pudo guardar el pedido. Revisá los datos y permisos.')
  }
}

// ============================================
// CANCELAR PEDIDO
// ============================================

async function cancelRequest(item) {
  if (!item?.id) return

  if (!canManageRequests.value && !isAdmin.value) {
    announce('No tenés permiso para cancelar pedidos.')
    return
  }

  if (item.status === 'Cancelado') {
    announce('Este pedido ya está cancelado.')
    return
  }

  const confirmed = window.confirm(
    '¿Estás seguro de que querés cancelar este pedido?'
  )

  if (!confirmed) return

  try {
    if (cloud) {
      const { error } = await supabase
        .from('pedidos')
        .update({ estado: 'Cancelado' })
        .eq('id', item.id)

      if (error) throw error

      await loadCloud()
    } else {
      const index = requests.value.findIndex(
        request => request.id === item.id
      )

      if (index !== -1) {
        requests.value[index].status = 'Cancelado'
      }
    }

    announce('Pedido cancelado correctamente.')
  } catch (error) {
    console.error('Error al cancelar pedido:', error)
    announce('No se pudo cancelar el pedido.')
  }
}

// ============================================
// CAMBIAR ESTADO DEL PEDIDO
// ============================================

async function changeStatus(item, newStatus) {
  if (!item?.id) return

  const allowedStatuses = [
    'Pendiente',
    'En reparación',
    'Listo para retirar',
    'Cancelado'
  ]

  if (!allowedStatuses.includes(newStatus)) {
    announce('El estado seleccionado no es válido.')
    return
  }

  if (
    newStatus !== 'Pendiente' &&
    !canEditRepair.value &&
    !isAdmin.value
  ) {
    announce('No tenés permiso para modificar este estado.')
    return
  }

  if (
    newStatus === 'Pendiente' &&
    !canManageRequests.value &&
    !isAdmin.value
  ) {
    announce('No tenés permiso para modificar este estado.')
    return
  }

  try {
    if (cloud) {
      const { error } = await supabase
        .from('pedidos')
        .update({ estado: newStatus })
        .eq('id', item.id)

      if (error) throw error

      await loadCloud()
    } else {
      const index = requests.value.findIndex(
        request => request.id === item.id
      )

      if (index !== -1) {
        requests.value[index].status = newStatus
      }
    }

    announce('Estado actualizado correctamente.')
  } catch (error) {
    console.error('Error al cambiar estado:', error)
    announce('No se pudo actualizar el estado.')
  }
}

// ============================================
// ABRIR FICHA DE REPARACIÓN
// ============================================

function openRepair(item) {
  if (!canEditRepair.value && !isAdmin.value) {
    announce('No tenés permiso para editar reparaciones.')
    return
  }

  editingId.value = item.id

  repairForm.value = {
    diagnosis: item.diagnosis || '',
    work: item.work || '',
    parts: item.parts || '',
    status: item.status || 'En reparación'
  }

  showMoveForm.value = false
  showPartForm.value = false

  // La ficha utiliza el mismo identificador del pedido.
  page.value = 'reparaciones'
}

// ============================================
// GUARDAR FICHA DE REPARACIÓN
// ============================================

  

async function saveRepair() {
  if (!canEditRepair.value && !isAdmin.value) {
    announce('No tenés permiso para guardar reparaciones.')
    return
  }

  const item = requests.value.find(
    request => request.id === editingId.value
  )

  if (!item) {
    announce('No se encontró el pedido seleccionado.')
    return
  }

  const diagnosis = repairForm.value.diagnosis.trim()
  const work = repairForm.value.work.trim()
  const usedParts = repairForm.value.parts.trim()
  const status = repairForm.value.status

  if (!diagnosis || !work) {
    announce('Completá el diagnóstico y el trabajo realizado.')
    return
  }

  if (![
    'Pendiente',
    'En reparación',
    'Listo para retirar'
  ].includes(status)) {
    announce('Seleccioná un estado válido.')
    return
  }

  try {
    if (cloud) {
      const userId = session.value?.user?.id

      // Buscar si ya existe una ficha para este pedido.
      const { data: existingFicha, error: searchError } =
        await supabase
          .from('fichas_reparacion')
          .select('id')
          .eq('pedido_id', item.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()

      if (searchError) throw searchError

      const fichaData = {
        pedido_id: item.id,
        tecnico_id: userId,
        diagnostico: diagnosis,
        trabajo_realizado: work,
        repuestos_usados: usedParts
      }

      // Actualizar la ficha existente o crear una nueva.
      if (existingFicha) {
        const { error: fichaError } = await supabase
          .from('fichas_reparacion')
          .update(fichaData)
          .eq('id', existingFicha.id)

        if (fichaError) throw fichaError
      } else {
        const { error: fichaError } = await supabase
          .from('fichas_reparacion')
          .insert(fichaData)

        if (fichaError) throw fichaError
      }

      // Actualizar el estado del pedido.
      const { error: pedidoError } = await supabase
        .from('pedidos')
        .update({ estado: status })
        .eq('id', item.id)

      if (pedidoError) throw pedidoError

      await loadCloud()

      // Mantener los datos visibles en la aplicación.
      const index = requests.value.findIndex(
        request => request.id === item.id
      )

      if (index !== -1) {
        requests.value[index] = {
          ...requests.value[index],
          diagnosis,
          work,
          parts: usedParts,
          status
        }
      }
    } else {
      const index = requests.value.findIndex(
        request => request.id === item.id
      )

      if (index !== -1) {
        requests.value[index] = {
          ...requests.value[index],
          diagnosis,
          work,
          parts: usedParts,
          status
        }
      }
    }

    announce('Ficha de reparación guardada correctamente.')
    page.value = 'pedidos'
    editingId.value = null

  } catch (error) {
    console.error('Error al guardar reparación:', error)
    announce('No se pudo guardar la ficha de reparación.')
  }
}
  
// ============================================
// OBTENER PEDIDO SELECCIONADO
// ============================================

const selectedRequest = computed(() =>
  requests.value.find(item => item.id === editingId.value) || null
)

// ============================================
// FIN DE LA PARTE 3
// ============================================



// ============================================
// INVENTARIO: ABRIR FORMULARIO
// ============================================

function openPartForm() {
  if (!canRegistro.value && !canEditRepair.value && !isAdmin.value) {
    announce('No tenés permiso para administrar repuestos.')
    return
  }

  partForm.value = {
    name: '',
    quantity: 1
  }

  showPartForm.value = true
}

function closePartForm() {
  showPartForm.value = false

  partForm.value = {
    name: '',
    quantity: 1
  }
}

// ============================================
// GUARDAR REPUESTO NUEVO
// ============================================

async function savePart() {
  if (!canRegistro.value && !isAdmin.value) {
    announce('No tenés permiso para agregar repuestos.')
    return
  }

  const name = partForm.value.name.trim()
  const quantity = Number(partForm.value.quantity)

  if (!name) {
    announce('Ingresá el nombre del repuesto.')
    return
  }

  if (!Number.isInteger(quantity) || quantity < 0) {
    announce('La cantidad debe ser un número entero válido.')
    return
  }

  try {
    if (cloud) {
      const { error } = await supabase
        .from('repuestos')
        .insert({
          nombre: name,
          cantidad: quantity
        })

      if (error) throw error

      await loadCloud()
    } else {
      parts.value.push({
        id: Date.now(),
        name,
        quantity,
        movement: quantity > 0 ? 'Disponible' : 'Sin stock'
      })
    }

    closePartForm()
    announce('Repuesto agregado correctamente.')
  } catch (error) {
    console.error('Error al guardar repuesto:', error)
    announce('No se pudo agregar el repuesto.')
  }
}

// ============================================
// BUSCAR REPUESTO
// ============================================

function findPart(id) {
  return parts.value.find(
    item => String(item.id) === String(id)
  )
}

// ============================================
// ABRIR FORMULARIO DE MOVIMIENTO
// ============================================

function openMoveForm(part = null) {
  if (!canRegistro.value && !canEditRepair.value && !isAdmin.value) {
    announce('No tenés permiso para registrar movimientos.')
    return
  }

  moveForm.value = {
    partId: part ? String(part.id) : '',
    type: 'Ingreso',
    quantity: 1,
    note: ''
  }

  showMoveForm.value = true
}

function closeMoveForm() {
  showMoveForm.value = false

  moveForm.value = {
    partId: '',
    type: 'Ingreso',
    quantity: 1,
    note: ''
  }
}

// ============================================
// GUARDAR MOVIMIENTO DE STOCK
// ============================================

async function saveMovement() {
  if (!canRegistro.value && !isAdmin.value) {
    announce('No tenés permiso para modificar el inventario.')
    return
  }

  const part = findPart(moveForm.value.partId)
  const quantity = Number(moveForm.value.quantity)
  const type = moveForm.value.type
  const note = moveForm.value.note.trim()

  if (!part) {
    announce('Seleccioná un repuesto.')
    return
  }

  if (!Number.isInteger(quantity) || quantity <= 0) {
    announce('Ingresá una cantidad válida.')
    return
  }

  if (!['Ingreso', 'Egreso'].includes(type)) {
    announce('Seleccioná un tipo de movimiento válido.')
    return
  }

  const currentQuantity = Number(part.quantity || 0)

  if (type === 'Egreso' && quantity > currentQuantity) {
    announce('No hay stock suficiente para realizar ese retiro.')
    return
  }

  const newQuantity = type === 'Ingreso'
    ? currentQuantity + quantity
    : currentQuantity - quantity

  try {
    if (cloud) {
      const { error: updateError } = await supabase
        .from('repuestos')
        .update({
          cantidad: newQuantity
        })
        .eq('id', part.id)

      if (updateError) throw updateError

      const { error: movementError } = await supabase
        .from('movimientos_repuestos')
        .insert({
          repuesto_id: part.id,
          tipo: type,
          cantidad: quantity,
          nota: note,
          usuario_id: session.value?.user?.id,
          fecha: new Date().toISOString()
        })

      if (movementError) {
        await loadCloud()
        throw movementError
      }

      await loadCloud()
    } else {
      part.quantity = newQuantity
      part.movement = newQuantity > 0
        ? 'Disponible'
        : 'Sin stock'

      movements.value.unshift({
        id: Date.now(),
        partId: part.id,
        partName: part.name,
        type,
        quantity,
        note,
        date: new Date().toISOString(),
        user: currentTeacher.value
      })
    }

    closeMoveForm()
    announce('Movimiento registrado correctamente.')
  } catch (error) {
    console.error('Error al registrar movimiento:', error)
    announce('No se pudo registrar el movimiento.')
  }
}

// ============================================
// HISTORIAL DE MOVIMIENTOS
// ============================================

const movementHistory = computed(() => {
  return [...movements.value].sort((a, b) => {
    const dateA = new Date(a.fecha || a.date || 0).getTime()
    const dateB = new Date(b.fecha || b.date || 0).getTime()

    return dateB - dateA
  })
})

// ============================================
// RESUMEN DEL INVENTARIO
// ============================================

const inventorySummary = computed(() => {
  const totalTypes = parts.value.length

  const totalUnits = parts.value.reduce(
    (total, part) => total + Number(part.quantity || 0),
    0
  )

  const withoutStock = parts.value.filter(
    part => Number(part.quantity || 0) === 0
  ).length

  const lowStock = parts.value.filter(
    part => Number(part.quantity || 0) > 0 &&
      Number(part.quantity || 0) <= 2
  ).length

  return {
    totalTypes,
    totalUnits,
    withoutStock,
    lowStock
  }
})

// ============================================
// FIN DE LA PARTE 4
// ============================================





// ============================================
// ACTAS: ABRIR Y CERRAR FORMULARIO
// ============================================

function openActaForm() {
  if (!canRegistro.value && !isAdmin.value) {
    announce('No tenés permiso para crear actas.')
    return
  }

  actaForm.value = {
    date: new Date().toISOString().slice(0, 10),
    attendees: '',
    topics: '',
    decisions: ''
  }

  showActaForm.value = true
}

function closeActaForm() {
  showActaForm.value = false

  actaForm.value = {
    date: '',
    attendees: '',
    topics: '',
    decisions: ''
  }
}

// ============================================
// GUARDAR ACTA
// ============================================

async function saveActa() {
  if (!canRegistro.value && !isAdmin.value) {
    announce('No tenés permiso para guardar actas.')
    return
  }

  const date = actaForm.value.date
  const attendees = actaForm.value.attendees.trim()
  const topics = actaForm.value.topics.trim()
  const decisions = actaForm.value.decisions.trim()

  if (!date || !attendees || !topics) {
    announce('Completá la fecha, los participantes y los temas.')
    return
  }

  const newActa = {
    date,
    attendees,
    topics,
    decisions,
    createdBy: currentTeacher.value
  }

  try {
    if (cloud) {
      const { error } = await supabase
        .from('actas')
        .insert({
          fecha: date,
          asistentes: attendees,
          temas: topics,
          decisiones: decisions,
          usuario_id: session.value?.user?.id
        })

      if (error) throw error

      const { data, error: readError } = await supabase
        .from('actas')
        .select('*')
        .order('fecha', { ascending: false })

      if (readError) throw readError

      actas.value = data || []
    } else {
      actas.value.unshift({
        id: Date.now(),
        ...newActa
      })
    }

    closeActaForm()
    announce('Acta guardada correctamente.')
  } catch (error) {
    console.error('Error al guardar acta:', error)
    announce('No se pudo guardar el acta.')
  }
}

// ============================================
// ACTAS: DATOS PARA MOSTRAR
// ============================================

const orderedActas = computed(() =>
  [...actas.value].sort((a, b) => {
    const dateA = new Date(a.fecha || a.date || 0).getTime()
    const dateB = new Date(b.fecha || b.date || 0).getTime()
    return dateB - dateA
  })
)

// ============================================
// TESORERÍA: PERMISOS Y FORMULARIO
// ============================================

function openCashForm() {
  if (!canTreasury.value) {
    announce('Solo Tesorería y Administración pueden registrar movimientos.')
    return
  }

  cashForm.value = {
    date: new Date().toISOString().slice(0, 10),
    type: 'Ingreso',
    concept: '',
    amount: ''
  }

  showCashForm.value = true
}

function closeCashForm() {
  showCashForm.value = false

  cashForm.value = {
    date: new Date().toISOString().slice(0, 10),
    type: 'Ingreso',
    concept: '',
    amount: ''
  }
}

// ============================================
// GUARDAR MOVIMIENTO DE CAJA
// ============================================

async function saveCash() {
  if (!canTreasury.value) {
    announce('No tenés permiso para modificar la tesorería.')
    return
  }

  const date = cashForm.value.date
  const type = cashForm.value.type
  const concept = cashForm.value.concept.trim()
  const amount = Number(cashForm.value.amount)

  if (!date || !concept) {
    announce('Completá la fecha y el concepto.')
    return
  }

  if (!['Ingreso', 'Egreso'].includes(type)) {
    announce('Seleccioná Ingreso o Egreso.')
    return
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    announce('Ingresá un importe mayor que cero.')
    return
  }

  // No permitir que un egreso supere el saldo disponible.
  if (type === 'Egreso' && amount > cashTotals.value.balance) {
    announce('No hay saldo suficiente para registrar ese egreso.')
    return
  }

  try {
    if (cloud) {
      const { error } = await supabase
        .from('movimientos_caja')
        .insert({
          fecha: date,
          tipo: type,
          concepto: concept,
          monto: amount,
          usuario_id: session.value?.user?.id
        })

      if (error) throw error

      const { data, error: readError } = await supabase
        .from('movimientos_caja')
        .select('*')
        .order('fecha', { ascending: false })

      if (readError) throw readError

      cash.value = (data || []).map(normalizeCash)
    } else {
      cash.value.unshift({
        id: Date.now(),
        date,
        type,
        concept,
        amount
      })
    }

    closeCashForm()
    announce('Movimiento de tesorería registrado correctamente.')
  } catch (error) {
    console.error('Error al guardar movimiento de caja:', error)
    announce('No se pudo registrar el movimiento de tesorería.')
  }
}

// ============================================
// TESORERÍA: HISTORIAL
// ============================================

const orderedCash = computed(() =>
  [...cash.value].sort((a, b) => {
    const dateA = new Date(a.fecha || a.date || 0).getTime()
    const dateB = new Date(b.fecha || b.date || 0).getTime()
    return dateB - dateA
  })
)

// ============================================
// RESUMEN DE TESORERÍA
// ============================================

const treasurySummary = computed(() => {
  const totals = cashTotals.value

  return {
    income: totals.income,
    expense: totals.expense,
    balance: totals.balance,
    movements: cash.value.length
  }
})

// ============================================
// FIN DE LA PARTE 5
// ============================================


// ==============================
// PARTE 6: ESTADÍSTICAS E INFORMES
// ==============================

const recentRequests = computed(() => {
  return [...requests.value]
    .sort((a, b) => {
      return new Date(b.fecha || 0) - new Date(a.fecha || 0)
    })
    .slice(0, 5)
})

const reportSummary = computed(() => {
  const total = requests.value.length

  const pendientes = requests.value.filter(item =>
    ['Pendiente', 'En espera', 'Recibido'].includes(item.estado)
  ).length

  const enProceso = requests.value.filter(item =>
    ['En reparación', 'En proceso'].includes(item.estado)
  ).length

  const terminados = requests.value.filter(item =>
    ['Terminado', 'Entregado', 'Finalizado'].includes(item.estado)
  ).length

  const cancelados = requests.value.filter(item =>
    item.estado === 'Cancelado'
  ).length

  return {
    total,
    pendientes,
    enProceso,
    terminados,
    cancelados
  }
})

const requestByPriority = computed(() => {
  return {
    alta: requests.value.filter(item => item.urgencia === 'Alta').length,
    media: requests.value.filter(item => item.urgencia === 'Media').length,
    baja: requests.value.filter(item => item.urgencia === 'Baja').length
  }
})

const requestByStatus = computed(() => {
  const statuses = [
    'Pendiente',
    'En reparación',
    'Terminado',
    'Entregado',
    'Cancelado'
  ]

  return statuses.map(status => ({
    label: status,
    value: requests.value.filter(item => item.estado === status).length
  }))
})

const lowStockParts = computed(() => {
  return parts.value.filter(part => Number(part.cantidad || 0) <= 2)
})

const totalRequests = computed(() => requests.value.length)

const completedRequests = computed(() => {
  return requests.value.filter(item =>
    ['Terminado', 'Entregado', 'Finalizado'].includes(item.estado)
  ).length
})

const completionPercentage = computed(() => {
  if (!totalRequests.value) return 0

  return Math.round(
    (completedRequests.value / totalRequests.value) * 100
  )
})

const dashboardGreeting = computed(() => {
  const hour = new Date().getHours()

  if (hour < 12) return '¡Buenos días!'
  if (hour < 19) return '¡Buenas tardes!'

  return '¡Buenas noches!'
})

function formatDate(value) {
  if (!value) return 'Sin fecha'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return 'Sin fecha'

  return date.toLocaleDateString('es-AR')
}

function formatDateTime(value) {
  if (!value) return 'Sin fecha'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return 'Sin fecha'

  return date.toLocaleString('es-AR')
}

function printReport() {
  window.print()
}

function exportRequestsCSV() {
  const headers = [
    'Fecha',
    'Docente',
    'Equipo',
    'Problema',
    'Urgencia',
    'Estado'
  ]

  const rows = requests.value.map(item => [
    item.fecha || '',
    item.docente || '',
    item.equipo || '',
    item.problema || '',
    item.urgencia || '',
    item.estado || ''
  ])

  const csv = [headers, ...rows]
    .map(row =>
      row.map(value =>
        `"${String(value ?? '').replace(/"/g, '""')}"`
      ).join(';')
    )
    .join('\n')

  const blob = new Blob(
    ['\uFEFF' + csv],
    { type: 'text/csv;charset=utf-8;' }
  )

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = 'servitec-pedidos.csv'
  link.click()

  URL.revokeObjectURL(url)

  announce('Informe descargado correctamente.')
}

function clearNotice() {
  notice.value = ''
}

function canAccessPage(target) {
  const permissions = {
    inicio: true,
    pedidos: true,
    reparaciones: canEditRepair.value,
    inventario: canRegistro.value || isAdmin.value,
    movimientos: canRegistro.value || isAdmin.value,
    actas: canRegistro.value || isAdmin.value,
    estadisticas: canSeeStats.value,
    informes: canSeeStats.value,
    usuarios: isAdmin.value,
    tesoreria: canTreasury.value
  }

  return Boolean(permissions[target])
}

// ==============================
// FIN DEL SCRIPT
// ==============================
</script>


<template>
  <div class="app-shell">

    <!-- AVISOS -->
    <transition name="fade">
      <div
        v-if="notice"
        class="notice"
        role="status"
      >
        <span>{{ notice }}</span>
        <button
          type="button"
          class="notice-close"
          @click="clearNotice"
        >
          ×
        </button>
      </div>
    </transition>

    <!-- ========================= -->
    <!-- PANTALLA DE AUTENTICACIÓN -->
    <!-- ========================= -->

    <main v-if="!session" class="auth-screen">
      <section class="auth-card">

        <div class="auth-brand">
          <div class="brand-icon">S</div>
          <div>
            <p class="brand-name">SERVITEC</p>
            <p class="brand-subtitle">Servicio técnico escolar</p>
          </div>
        </div>

        <div class="auth-heading">
          <p class="eyebrow">PLATAFORMA DE GESTIÓN</p>

          <h1>
            {{ authMode === 'login' ? '¡Bienvenido!' : 'Crear una cuenta' }}
          </h1>

          <p>
            {{
              authMode === 'login'
                ? 'Ingresá para continuar con tu espacio de trabajo.'
                : 'Registrate para acceder a la plataforma SERVITEC.'
            }}
          </p>
        </div>

        <form class="auth-form" @submit.prevent="submitAuth">

          <div v-if="authMode === 'register'" class="field">
            <label for="register-name">Nombre completo</label>
            <input
              id="register-name"
              v-model="loginForm.nombre"
              type="text"
              placeholder="Ingresá tu nombre"
              autocomplete="name"
              required
            />
          </div>

          <div class="field">
            <label for="auth-email">Correo electrónico</label>
            <input
              id="auth-email"
              v-model="loginForm.email"
              type="email"
              placeholder="nombre@correo.com"
              autocomplete="email"
              required
            />
          </div>

          <div class="field">
            <label for="auth-password">Contraseña</label>
            <input
              id="auth-password"
              v-model="loginForm.password"
              type="password"
              placeholder="Mínimo 6 caracteres"
              :autocomplete="authMode === 'login' ? 'current-password' : 'new-password'"
              minlength="6"
              required
            />
          </div>

          <button
            type="submit"
            class="primary-button auth-submit"
            :disabled="authLoading"
          >
            {{
              authLoading
                ? 'Procesando...'
                : authMode === 'login'
                  ? 'Ingresar'
                  : 'Crear cuenta'
            }}
          </button>

        </form>

        <div class="auth-switch">
          <span>
            {{
              authMode === 'login'
                ? '¿Todavía no tenés una cuenta?'
                : '¿Ya tenés una cuenta?'
            }}
          </span>

          <button
            type="button"
            class="text-button"
            @click="setAuthMode(authMode === 'login' ? 'register' : 'login')"
          >
            {{ authMode === 'login' ? 'Registrarme' : 'Iniciar sesión' }}
          </button>
        </div>

        <p class="auth-footer">
          SERVITEC · Gestión y soporte técnico
        </p>

      </section>
    </main>

    <!-- ========================= -->
    <!-- APLICACIÓN PRINCIPAL -->
    <!-- ========================= -->

    <div v-else class="main-layout">

      <!-- BARRA LATERAL -->
      <aside class="sidebar">

        <div class="sidebar-brand">
          <div class="brand-icon">S</div>
          <div>
            <p class="brand-name">SERVITEC</p>
            <p class="brand-subtitle">Gestión técnica</p>
          </div>
        </div>

        <div class="sidebar-user">
          <div class="user-avatar">
            {{ (currentTeacher || 'U').charAt(0).toUpperCase() }}
          </div>

          <div class="user-info">
            <strong>{{ currentTeacher || 'Usuario' }}</strong>
            <span>{{ role }}</span>
          </div>
        </div>

        <nav class="sidebar-nav">

          <p class="nav-heading">GENERAL</p>

          <button
            type="button"
            class="nav-link"
            :class="{ active: page === 'inicio' }"
            @click="goTo('inicio')"
          >
            <span class="nav-icon">⌂</span>
            <span>Inicio</span>
          </button>

          <button
            type="button"
            class="nav-link"
            :class="{ active: page === 'pedidos' }"
            @click="goTo('pedidos')"
          >
            <span class="nav-icon">▤</span>
            <span>Pedidos</span>
            <span class="nav-count">{{ requests.length }}</span>
          </button>

          <button
            v-if="canEditRepair"
            type="button"
            class="nav-link"
            :class="{ active: page === 'reparaciones' }"
            @click="goTo('reparaciones')"
          >
            <span class="nav-icon">⚙</span>
            <span>Reparaciones</span>
          </button>

          <p class="nav-heading">OPERACIONES</p>

          <button
            v-if="canRegistro || isAdmin"
            type="button"
            class="nav-link"
            :class="{ active: page === 'inventario' }"
            @click="goTo('inventario')"
          >
            <span class="nav-icon">▦</span>
            <span>Inventario</span>
          </button>

          <button
            v-if="canRegistro || isAdmin"
            type="button"
            class="nav-link"
            :class="{ active: page === 'movimientos' }"
            @click="goTo('movimientos')"
          >
            <span class="nav-icon">↔</span>
            <span>Movimientos</span>
          </button>

          <button
            v-if="canRegistro || isAdmin"
            type="button"
            class="nav-link"
            :class="{ active: page === 'actas' }"
            @click="goTo('actas')"
          >
            <span class="nav-icon">▧</span>
            <span>Actas</span>
          </button>

          <p class="nav-heading">GESTIÓN</p>

          <button
            v-if="canTreasury"
            type="button"
            class="nav-link"
            :class="{ active: page === 'tesoreria' }"
            @click="goTo('tesoreria')"
          >
            <span class="nav-icon">$</span>
            <span>Tesorería</span>
          </button>

          <button
            v-if="canSeeStats"
            type="button"
            class="nav-link"
            :class="{ active: page === 'estadisticas' }"
            @click="goTo('estadisticas')"
          >
            <span class="nav-icon">▥</span>
            <span>Estadísticas</span>
          </button>

          <button
            v-if="canSeeStats"
            type="button"
            class="nav-link"
            :class="{ active: page === 'informes' }"
            @click="goTo('informes')"
          >
            <span class="nav-icon">▤</span>
            <span>Informes</span>
          </button>

          <button
            v-if="isAdmin"
            type="button"
            class="nav-link"
            :class="{ active: page === 'usuarios' }"
            @click="goTo('usuarios')"
          >
            <span class="nav-icon">♙</span>
            <span>Usuarios y roles</span>
          </button>

        </nav>

        <div class="sidebar-bottom">
          <button
            type="button"
            class="nav-link logout-link"
            @click="signOut"
          >
            <span class="nav-icon">↪</span>
            <span>Cerrar sesión</span>
          </button>

          <p class="sidebar-version">SERVITEC · Sistema de gestión</p>
        </div>

      </aside>

      <!-- CONTENIDO -->
      <main class="content-area">

        <header class="topbar">
          <div>
            <p class="topbar-label">SERVITEC / {{ page }}</p>
            <h2>{{ dashboardGreeting }}</h2>
          </div>

          <div class="topbar-user">
            <span class="topbar-role">{{ role }}</span>
            <div class="user-avatar small-avatar">
              {{ (currentTeacher || 'U').charAt(0).toUpperCase() }}
            </div>
          </div>
        </header>

        <!-- CONTENIDO DE LAS PÁGINAS: CONTINÚA EN PARTE 8 -->

            <!-- ========================= -->
        <!-- PÁGINA DE INICIO -->
        <!-- ========================= -->

        <section v-if="page === 'inicio'" class="page-content">

          <div class="welcome-panel">
            <div>
              <p class="eyebrow">PANEL PRINCIPAL</p>
              <h1>¡Hola, {{ greetingName }}!</h1>
              <p>Este es el resumen general de SERVITEC.</p>
            </div>
            <div class="welcome-decoration">✦</div>
          </div>

          <div class="stats-grid">

            <article class="stat-card">
              <div class="stat-icon blue-icon">▤</div>
              <div>
                <p class="stat-label">Total de pedidos</p>
                <h2>{{ stats.total }}</h2>
                <span class="stat-description">Solicitudes registradas</span>
              </div>
            </article>

            <article class="stat-card">
              <div class="stat-icon orange-icon">◷</div>
              <div>
                <p class="stat-label">Pendientes</p>
                <h2>{{ stats.pending }}</h2>
                <span class="stat-description">Esperando atención</span>
              </div>
            </article>

            <article class="stat-card">
              <div class="stat-icon purple-icon">⚙</div>
              <div>
                <p class="stat-label">En reparación</p>
                <h2>{{ stats.inProgress }}</h2>
                <span class="stat-description">Trabajos en curso</span>
              </div>
            </article>

            <article class="stat-card">
              <div class="stat-icon green-icon">✓</div>
              <div>
                <p class="stat-label">Finalizados</p>
                <h2>{{ stats.completed }}</h2>
                <span class="stat-description">Trabajos completados</span>
              </div>
            </article>

          </div>

          <div class="content-card">
            <div class="section-heading">
              <div>
                <p class="eyebrow">ACTIVIDAD RECIENTE</p>
                <h2>Últimos pedidos</h2>
              </div>

              <button
                type="button"
                class="secondary-button"
                @click="goTo('pedidos')"
              >
                Ver todos
              </button>
            </div>

            <div v-if="recentRequests.length" class="table-wrapper">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Docente</th>
                    <th>Equipo</th>
                    <th>Fecha</th>
                    <th>Estado</th>
                  </tr>
                </thead>

                <tbody>
                  <tr
                    v-for="item in recentRequests"
                    :key="item.id"
                  >
                    <td>{{ item.docente }}</td>
                    <td>{{ item.equipo }}</td>
                    <td>{{ formatDate(item.fecha) }}</td>
                    <td>
                      <span :class="['status-badge', statusClass(item.estado)]">
                        {{ item.estado }}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-else class="empty-state">
              <span>▤</span>
              <h3>Todavía no hay pedidos</h3>
              <p>Cuando se registren solicitudes, aparecerán acá.</p>
            </div>
          </div>

          <div class="content-card">
            <div class="section-heading">
              <div>
                <p class="eyebrow">ESTADO DEL SERVICIO</p>
                <h2>Progreso general</h2>
              </div>
              <strong>{{ completionPercentage }}%</strong>
            </div>

            <div class="progress-track">
              <div
                class="progress-fill"
                :style="{ width: completionPercentage + '%' }"
              ></div>
            </div>

            <p class="muted-text">
              {{ completedRequests }} de {{ totalRequests }} pedidos completados.
            </p>
          </div>

        </section>

        <!-- ========================= -->
        <!-- PÁGINA DE PEDIDOS -->
        <!-- ========================= -->

        <section v-else-if="page === 'pedidos'" class="page-content">

          <div class="page-title">
            <div>
              <p class="eyebrow">SOLICITUDES</p>
              <h1>Pedidos de soporte</h1>
              <p>Registro y seguimiento de los pedidos técnicos.</p>
            </div>

            <button
              type="button"
              class="primary-button"
              @click="openRequestForm"
            >
              + Nuevo pedido
            </button>
          </div>

          <div class="filter-bar">
            <input
              v-model="search"
              type="search"
              placeholder="Buscar por docente, equipo o problema..."
              class="search-input"
            />

            <select v-model="filterStatus" class="filter-select">
              <option value="Todos">Todos los estados</option>
              <option value="Pendiente">Pendiente</option>
              <option value="En reparación">En reparación</option>
              <option value="Terminado">Terminado</option>
              <option value="Entregado">Entregado</option>
              <option value="Cancelado">Cancelado</option>
            </select>
          </div>

          <div class="content-card">

            <div class="table-wrapper">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Docente</th>
                    <th>Equipo</th>
                    <th>Problema</th>
                    <th>Urgencia</th>
                    <th>Fecha</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>

                <tbody>
                  <tr
                    v-for="item in filteredRequests"
                    :key="item.id"
                  >
                    <td>{{ item.docente }}</td>
                    <td>{{ item.equipo }}</td>
                    <td class="problem-cell">{{ item.problema }}</td>
                    <td>
                      <span class="priority-text">
                        {{ item.urgencia }}
                      </span>
                    </td>
                    <td>{{ formatDate(item.fecha) }}</td>
                    <td>
                      <span :class="['status-badge', statusClass(item.estado)]">
                        {{ item.estado }}
                      </span>
                    </td>
                    <td>
                      <div class="table-actions">
                        <button
                          v-if="canManageRequests"
                          type="button"
                          class="small-action"
                          @click="editRequest(item)"
                        >
                          Editar
                        </button>

                        <button
                          v-if="canEditRepair"
                          type="button"
                          class="small-action"
                          @click="openRepair(item)"
                        >
                          Reparar
                        </button>

                        <button
                          v-if="canManageRequests"
                          type="button"
                          class="small-action danger-action"
                          @click="cancelRequest(item)"
                        >
                          Cancelar
                        </button>
                      </div>
                    </td>
                  </tr>

                  <tr v-if="!filteredRequests.length">
                    <td colspan="7">
                      <div class="empty-state">
                        <span>⌕</span>
                        <h3>No se encontraron pedidos</h3>
                        <p>Probá cambiar la búsqueda o el filtro.</p>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

          </div>

          <!-- FORMULARIO DE PEDIDO -->

          <div v-if="showRequestForm" class="modal-backdrop">
            <section class="modal-card">

              <div class="modal-heading">
                <div>
                  <p class="eyebrow">SOLICITUD TÉCNICA</p>
                  <h2>{{ editingId ? 'Editar pedido' : 'Nuevo pedido' }}</h2>
                </div>

                <button
                  type="button"
                  class="modal-close"
                  @click="closeRequestForm"
                >
                  ×
                </button>
              </div>

              <form class="modal-form" @submit.prevent="saveRequest">

                <div class="field">
                  <label>Nombre del docente</label>
                  <input
                    v-model="form.docente"
                    type="text"
                    placeholder="Nombre y apellido"
                    required
                  />
                </div>

                <div class="field">
                  <label>Equipo</label>
                  <input
                    v-model="form.equipo"
                    type="text"
                    placeholder="Ej. Computadora, impresora..."
                    required
                  />
                </div>

                <div class="field">
                  <label>Inventario o identificación</label>
                  <input
                    v-model="form.inventario"
                    type="text"
                    placeholder="Número de inventario"
                  />
                </div>

                <div class="field">
                  <label>Descripción del problema</label>
                  <textarea
                    v-model="form.problema"
                    rows="4"
                    placeholder="Describí qué problema presenta el equipo..."
                    required
                  ></textarea>
                </div>

                <div class="form-grid">
                  <div class="field">
                    <label>Urgencia</label>
                    <select v-model="form.urgencia" required>
                      <option value="Baja">Baja</option>
                      <option value="Media">Media</option>
                      <option value="Alta">Alta</option>
                    </select>
                  </div>

                  <div class="field">
                    <label>Fecha</label>
                    <input
                      v-model="form.fecha"
                      type="date"
                      required
                    />
                  </div>
                </div>

                <div class="modal-actions">
                  <button
                    type="button"
                    class="secondary-button"
                    @click="closeRequestForm"
                  >
                    Volver
                  </button>

                  <button type="submit" class="primary-button">
                    Guardar pedido
                  </button>
                </div>

              </form>
            </section>
          </div>

        </section>

        <!-- ========================= -->
        <!-- PÁGINA DE REPARACIONES -->
        <!-- ========================= -->

        <section v-else-if="page === 'reparaciones'" class="page-content">

          <div class="page-title">
            <div>
              <p class="eyebrow">SERVICIO TÉCNICO</p>
              <h1>Reparaciones</h1>
              <p>Diagnóstico, seguimiento y resolución de problemas.</p>
            </div>
          </div>

          <div class="content-card">

            <div class="section-heading">
              <div>
                <h2>Pedidos para reparar</h2>
                <p class="muted-text">
                  Seleccioná un pedido para registrar el trabajo realizado.
                </p>
              </div>
            </div>

            <div class="repair-list">

              <article
                v-for="item in requests.filter(request =>
                  !['Entregado', 'Cancelado'].includes(request.estado)
                )"
                :key="item.id"
                class="repair-card"
              >
                <div class="repair-card-main">
                  <div>
                    <span class="eyebrow">PEDIDO TÉCNICO</span>
                    <h3>{{ item.equipo }}</h3>
                    <p>{{ item.docente }} · {{ formatDate(item.fecha) }}</p>
                    <p class="repair-problem">{{ item.problema }}</p>
                  </div>

                  <span :class="['status-badge', statusClass(item.estado)]">
                    {{ item.estado }}
                  </span>
                </div>

                <button
                  type="button"
                  class="secondary-button"
                  @click="openRepair(item)"
                >
                  Registrar reparación
                </button>
              </article>

              <div
                v-if="!requests.length"
                class="empty-state"
              >
                <span>⚙</span>
                <h3>No hay reparaciones registradas</h3>
                <p>Los pedidos aparecerán en esta sección.</p>
              </div>

            </div>
          </div>

          <!-- FORMULARIO DE REPARACIÓN -->

          <div v-if="showRepairForm" class="modal-backdrop">
            <section class="modal-card">

              <div class="modal-heading">
                <div>
                  <p class="eyebrow">SEGUIMIENTO TÉCNICO</p>
                  <h2>Registrar reparación</h2>
                </div>

                <button
                  type="button"
                  class="modal-close"
                  @click="showRepairForm = false"
                >
                  ×
                </button>
              </div>

              <div v-if="selectedRequest" class="selected-request">
                <strong>{{ selectedRequest.equipo }}</strong>
                <span>{{ selectedRequest.docente }}</span>
                <p>{{ selectedRequest.problema }}</p>
              </div>

              <form class="modal-form" @submit.prevent="saveRepair">

                <div class="field">
                  <label>Diagnóstico</label>
                  <textarea
                    v-model="repairForm.diagnostico"
                    rows="3"
                    placeholder="Indicá cuál es la falla..."
                    required
                  ></textarea>
                </div>

                <div class="field">
                  <label>Trabajo realizado</label>
                  <textarea
                    v-model="repairForm.trabajo_realizado"
                    rows="3"
                    placeholder="Describí la reparación..."
                    required
                  ></textarea>
                </div>

                <div class="field">
                  <label>Repuestos utilizados</label>
                  <textarea
                    v-model="repairForm.repuestos_utilizados"
                    rows="2"
                    placeholder="Indicá los repuestos utilizados, si corresponde"
                  ></textarea>
                </div>

                <div class="field">
                  <label>Estado del pedido</label>
                  <select v-model="repairForm.estado" required>
                    <option value="En reparación">En reparación</option>
                    <option value="Terminado">Terminado</option>
                    <option value="Entregado">Entregado</option>
                  </select>
                </div>

                <div class="modal-actions">
                  <button
                    type="button"
                    class="secondary-button"
                    @click="showRepairForm = false"
                  >
                    Volver
                  </button>

                  <button type="submit" class="primary-button">
                    Guardar reparación
                  </button>
                </div>

              </form>
            </section>
          </div>

        </section>

        <!-- LA APLICACIÓN CONTINÚA EN LA PARTE 9 -->

                <!-- ========================= -->
        <!-- PÁGINA DE INVENTARIO -->
        <!-- ========================= -->

        <section v-else-if="page === 'inventario'" class="page-content">

          <div class="page-title">
            <div>
              <p class="eyebrow">RECURSOS</p>
              <h1>Inventario de repuestos</h1>
              <p>Control de materiales y disponibilidad.</p>
            </div>

            <button
              type="button"
              class="primary-button"
              @click="openPartForm"
            >
              + Agregar repuesto
            </button>
          </div>

          <div class="stats-grid">
            <article class="stat-card">
              <div class="stat-icon blue-icon">▦</div>
              <div>
                <p class="stat-label">Tipos de repuestos</p>
                <h2>{{ parts.length }}</h2>
                <span class="stat-description">Artículos registrados</span>
              </div>
            </article>

            <article class="stat-card">
              <div class="stat-icon orange-icon">!</div>
              <div>
                <p class="stat-label">Stock bajo</p>
                <h2>{{ lowStockParts.length }}</h2>
                <span class="stat-description">Requieren reposición</span>
              </div>
            </article>
          </div>

          <div class="content-card">
            <div class="section-heading">
              <div>
                <h2>Listado de repuestos</h2>
                <p class="muted-text">Existencias disponibles.</p>
              </div>
            </div>

            <div class="table-wrapper">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Repuesto</th>
                    <th>Cantidad disponible</th>
                    <th>Disponibilidad</th>
                  </tr>
                </thead>

                <tbody>
                  <tr v-for="part in parts" :key="part.id">
                    <td>{{ part.nombre }}</td>
                    <td>{{ part.cantidad }}</td>
                    <td>
                      <span
                        :class="[
                          'status-badge',
                          Number(part.cantidad) <= 2 ? 'status-pending' : 'status-completed'
                        ]"
                      >
                        {{ Number(part.cantidad) <= 2 ? 'Stock bajo' : 'Disponible' }}
                      </span>
                    </td>
                  </tr>

                  <tr v-if="!parts.length">
                    <td colspan="3">
                      <div class="empty-state">
                        <span>▦</span>
                        <h3>No hay repuestos cargados</h3>
                        <p>Agregá el primer artículo al inventario.</p>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- FORMULARIO DE REPUESTO -->

          <div v-if="showPartForm" class="modal-backdrop">
            <section class="modal-card">

              <div class="modal-heading">
                <div>
                  <p class="eyebrow">INVENTARIO</p>
                  <h2>Agregar repuesto</h2>
                </div>

                <button
                  type="button"
                  class="modal-close"
                  @click="closePartForm"
                >
                  ×
                </button>
              </div>

              <form class="modal-form" @submit.prevent="savePart">

                <div class="field">
                  <label>Nombre del repuesto</label>
                  <input
                    v-model="partForm.nombre"
                    type="text"
                    placeholder="Ej. Cable HDMI"
                    required
                  />
                </div>

                <div class="field">
                  <label>Cantidad inicial</label>
                  <input
                    v-model.number="partForm.cantidad"
                    type="number"
                    min="0"
                    required
                  />
                </div>

                <div class="modal-actions">
                  <button
                    type="button"
                    class="secondary-button"
                    @click="closePartForm"
                  >
                    Volver
                  </button>

                  <button type="submit" class="primary-button">
                    Guardar repuesto
                  </button>
                </div>

              </form>
            </section>
          </div>

        </section>

        <!-- ========================= -->
        <!-- PÁGINA DE MOVIMIENTOS -->
        <!-- ========================= -->

        <section v-else-if="page === 'movimientos'" class="page-content">

          <div class="page-title">
            <div>
              <p class="eyebrow">CONTROL DE STOCK</p>
              <h1>Movimientos de inventario</h1>
              <p>Registro de entradas y salidas de materiales.</p>
            </div>

            <button
              type="button"
              class="primary-button"
              @click="openMoveForm"
            >
              + Nuevo movimiento
            </button>
          </div>

          <div class="content-card">
            <div class="section-heading">
              <div>
                <h2>Historial de movimientos</h2>
                <p class="muted-text">
                  Entradas y salidas registradas en el sistema.
                </p>
              </div>
            </div>

            <div class="table-wrapper">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Repuesto</th>
                    <th>Tipo</th>
                    <th>Cantidad</th>
                    <th>Detalle</th>
                  </tr>
                </thead>

                <tbody>
                  <tr
                    v-for="movement in movementHistory"
                    :key="movement.id"
                  >
                    <td>{{ formatDate(movement.fecha) }}</td>
                    <td>{{ findPart(movement.repuesto_id)?.nombre || 'Repuesto' }}</td>
                    <td>
                      <span
                        :class="[
                          'status-badge',
                          movement.tipo === 'Entrada' ? 'status-completed' : 'status-pending'
                        ]"
                      >
                        {{ movement.tipo }}
                      </span>
                    </td>
                    <td>{{ movement.cantidad }}</td>
                    <td>{{ movement.nota || '—' }}</td>
                  </tr>

                  <tr v-if="!movementHistory.length">
                    <td colspan="5">
                      <div class="empty-state">
                        <span>↔</span>
                        <h3>Sin movimientos registrados</h3>
                        <p>Los movimientos de stock aparecerán acá.</p>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- FORMULARIO DE MOVIMIENTO -->

          <div v-if="showMoveForm" class="modal-backdrop">
            <section class="modal-card">

              <div class="modal-heading">
                <div>
                  <p class="eyebrow">CONTROL DE MATERIALES</p>
                  <h2>Nuevo movimiento</h2>
                </div>

                <button
                  type="button"
                  class="modal-close"
                  @click="closeMoveForm"
                >
                  ×
                </button>
              </div>

              <form class="modal-form" @submit.prevent="saveMovement">

                <div class="field">
                  <label>Repuesto</label>
                  <select v-model="moveForm.repuesto_id" required>
                    <option value="" disabled>Seleccioná un repuesto</option>
                    <option
                      v-for="part in parts"
                      :key="part.id"
                      :value="part.id"
                    >
                      {{ part.nombre }} — Stock: {{ part.cantidad }}
                    </option>
                  </select>
                </div>

                <div class="field">
                  <label>Tipo de movimiento</label>
                  <select v-model="moveForm.tipo" required>
                    <option value="Entrada">Entrada</option>
                    <option value="Salida">Salida</option>
                  </select>
                </div>

                <div class="field">
                  <label>Cantidad</label>
                  <input
                    v-model.number="moveForm.cantidad"
                    type="number"
                    min="1"
                    required
                  />
                </div>

                <div class="field">
                  <label>Detalle</label>
                  <textarea
                    v-model="moveForm.nota"
                    rows="3"
                    placeholder="Motivo del movimiento..."
                  ></textarea>
                </div>

                <div class="modal-actions">
                  <button
                    type="button"
                    class="secondary-button"
                    @click="closeMoveForm"
                  >
                    Volver
                  </button>

                  <button type="submit" class="primary-button">
                    Registrar movimiento
                  </button>
                </div>

              </form>
            </section>
          </div>

        </section>

        <!-- ========================= -->
        <!-- PÁGINA DE ACTAS -->
        <!-- ========================= -->

        <section v-else-if="page === 'actas'" class="page-content">

          <div class="page-title">
            <div>
              <p class="eyebrow">DOCUMENTACIÓN</p>
              <h1>Actas y reuniones</h1>
              <p>Registro de reuniones, temas y decisiones.</p>
            </div>

            <button
              type="button"
              class="primary-button"
              @click="openActaForm"
            >
              + Nueva acta
            </button>
          </div>

          <div class="acta-list">

            <article
              v-for="acta in orderedActas"
              :key="acta.id"
              class="content-card acta-card"
            >
              <div class="acta-date">
                <span>FECHA</span>
                <strong>{{ formatDate(acta.fecha) }}</strong>
              </div>

              <div class="acta-content">
                <h3>Acta de reunión</h3>
                <p><strong>Asistentes:</strong> {{ acta.asistentes }}</p>
                <p><strong>Temas:</strong> {{ acta.temas }}</p>
                <p><strong>Decisiones:</strong> {{ acta.decisiones }}</p>
              </div>
            </article>

            <div v-if="!orderedActas.length" class="content-card">
              <div class="empty-state">
                <span>▧</span>
                <h3>No hay actas registradas</h3>
                <p>Las actas creadas aparecerán en esta sección.</p>
              </div>
            </div>

          </div>

          <!-- FORMULARIO DE ACTA -->

          <div v-if="showActaForm" class="modal-backdrop">
            <section class="modal-card">

              <div class="modal-heading">
                <div>
                  <p class="eyebrow">DOCUMENTACIÓN</p>
                  <h2>Nueva acta</h2>
                </div>

                <button
                  type="button"
                  class="modal-close"
                  @click="closeActaForm"
                >
                  ×
                </button>
              </div>

              <form class="modal-form" @submit.prevent="saveActa">

                <div class="field">
                  <label>Fecha de reunión</label>
                  <input
                    v-model="actaForm.fecha"
                    type="date"
                    required
                  />
                </div>

                <div class="field">
                  <label>Asistentes</label>
                  <textarea
                    v-model="actaForm.asistentes"
                    rows="2"
                    placeholder="Personas presentes..."
                    required
                  ></textarea>
                </div>

                <div class="field">
                  <label>Temas tratados</label>
                  <textarea
                    v-model="actaForm.temas"
                    rows="3"
                    placeholder="Temas de la reunión..."
                    required
                  ></textarea>
                </div>

                <div class="field">
                  <label>Decisiones tomadas</label>
                  <textarea
                    v-model="actaForm.decisiones"
                    rows="3"
                    placeholder="Acuerdos y decisiones..."
                    required
                  ></textarea>
                </div>

                <div class="modal-actions">
                  <button
                    type="button"
                    class="secondary-button"
                    @click="closeActaForm"
                  >
                    Volver
                  </button>

                  <button type="submit" class="primary-button">
                    Guardar acta
                  </button>
                </div>

              </form>
            </section>
          </div>

        </section>

        <!-- ========================= -->
        <!-- PÁGINA DE TESORERÍA -->
        <!-- ========================= -->

        <section v-else-if="page === 'tesoreria'" class="page-content">

          <div class="page-title">
            <div>
              <p class="eyebrow">ADMINISTRACIÓN FINANCIERA</p>
              <h1>Tesorería</h1>
              <p>Control de ingresos, egresos y movimientos de caja.</p>
            </div>

            <button
              type="button"
              class="primary-button"
              @click="openCashForm"
            >
              + Registrar movimiento
            </button>
          </div>

          <div class="stats-grid">

            <article class="stat-card">
              <div class="stat-icon green-icon">$</div>
              <div>
                <p class="stat-label">Ingresos</p>
                <h2>
                  {{ money(cashTotals.ingresos ?? cashTotals.income ?? 0) }}
                </h2>
                <span class="stat-description">Entradas de dinero</span>
              </div>
            </article>

            <article class="stat-card">
              <div class="stat-icon orange-icon">−</div>
              <div>
                <p class="stat-label">Egresos</p>
                <h2>
                  {{ money(cashTotals.egresos ?? cashTotals.expenses ?? 0) }}
                </h2>
                <span class="stat-description">Salidas de dinero</span>
              </div>
            </article>

            <article class="stat-card">
              <div class="stat-icon blue-icon">=</div>
              <div>
                <p class="stat-label">Saldo</p>
                <h2>
                  {{ money(cashTotals.saldo ?? cashTotals.balance ?? 0) }}
                </h2>
                <span class="stat-description">Balance disponible</span>
              </div>
            </article>

          </div>

          <div class="content-card">
            <div class="section-heading">
              <div>
                <h2>Historial de caja</h2>
                <p class="muted-text">Movimientos financieros registrados.</p>
              </div>
            </div>

            <div class="table-wrapper">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Tipo</th>
                    <th>Concepto</th>
                    <th>Monto</th>
                  </tr>
                </thead>

                <tbody>
                  <tr
                    v-for="item in orderedCash"
                    :key="item.id"
                  >
                    <td>{{ formatDate(item.fecha) }}</td>
                    <td>
                      <span
                        :class="[
                          'status-badge',
                          item.tipo === 'Ingreso' ? 'status-completed' : 'status-pending'
                        ]"
                      >
                        {{ item.tipo }}
                      </span>
                    </td>
                    <td>{{ item.concepto }}</td>
                    <td>{{ money(item.monto) }}</td>
                  </tr>

                  <tr v-if="!orderedCash.length">
                    <td colspan="4">
                      <div class="empty-state">
                        <span>$</span>
                        <h3>No hay movimientos de caja</h3>
                        <p>Los ingresos y egresos aparecerán acá.</p>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- FORMULARIO DE CAJA -->

          <div v-if="showCashForm" class="modal-backdrop">
            <section class="modal-card">

              <div class="modal-heading">
                <div>
                  <p class="eyebrow">TESORERÍA</p>
                  <h2>Registrar movimiento</h2>
                </div>

                <button
                  type="button"
                  class="modal-close"
                  @click="closeCashForm"
                >
                  ×
                </button>
              </div>

              <form class="modal-form" @submit.prevent="saveCash">

                <div class="field">
                  <label>Tipo de movimiento</label>
                  <select v-model="cashForm.tipo" required>
                    <option value="Ingreso">Ingreso</option>
                    <option value="Egreso">Egreso</option>
                  </select>
                </div>

                <div class="field">
                  <label>Concepto</label>
                  <input
                    v-model="cashForm.concepto"
                    type="text"
                    placeholder="Descripción del movimiento"
                    required
                  />
                </div>

                <div class="field">
                  <label>Monto</label>
                  <input
                    v-model.number="cashForm.monto"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                  />
                </div>

                <div class="modal-actions">
                  <button
                    type="button"
                    class="secondary-button"
                    @click="closeCashForm"
                  >
                    Volver
                  </button>

                  <button type="submit" class="primary-button">
                    Guardar movimiento
                  </button>
                </div>

              </form>
            </section>
          </div>

        </section>
        <!-- ========================= -->
        <!-- PÁGINA DE ESTADÍSTICAS -->
        <!-- ========================= -->

        <section v-else-if="page === 'estadisticas'" class="page-content">
          <div class="page-title">
            <div>
              <p class="eyebrow">ANÁLISIS DEL SERVICIO</p>
              <h1>Estadísticas</h1>
              <p>Indicadores generales de SERVITEC.</p>
            </div>
          </div>

          <div class="stats-grid">
            <article class="stat-card">
              <div>
                <p class="stat-label">Total de pedidos</p>
                <h2>{{ reportSummary.total }}</h2>
              </div>
            </article>

            <article class="stat-card">
              <div>
                <p class="stat-label">Pendientes</p>
                <h2>{{ reportSummary.pendientes }}</h2>
              </div>
            </article>

            <article class="stat-card">
              <div>
                <p class="stat-label">En proceso</p>
                <h2>{{ reportSummary.enProceso }}</h2>
              </div>
            </article>

            <article class="stat-card">
              <div>
                <p class="stat-label">Finalizados</p>
                <h2>{{ reportSummary.terminados }}</h2>
              </div>
            </article>
          </div>

          <div class="content-card">
            <div class="section-heading">
              <div>
                <p class="eyebrow">DISTRIBUCIÓN</p>
                <h2>Pedidos por estado</h2>
              </div>
            </div>

            <div class="analytics-list">
              <div v-for="item in requestByStatus" :key="item.label" class="analytics-row">
                <div class="analytics-label">
                  <span>{{ item.label }}</span>
                  <strong>{{ item.value }}</strong>
                </div>

                <div class="progress-track">
                  <div
                    class="progress-fill"
                    :style="{ width: (reportSummary.total ? item.value / reportSummary.total * 100 : 0) + '%' }"
                  ></div>
                </div>
              </div>
            </div>
          </div>

          <div class="content-card">
            <div class="section-heading">
              <div>
                <p class="eyebrow">NIVEL DE URGENCIA</p>
                <h2>Pedidos por prioridad</h2>
              </div>
            </div>

            <div class="stats-grid">
              <article class="stat-card">
                <div>
                  <p class="stat-label">Urgencia alta</p>
                  <h2>{{ requestByPriority.alta }}</h2>
                </div>
              </article>

              <article class="stat-card">
                <div>
                  <p class="stat-label">Urgencia media</p>
                  <h2>{{ requestByPriority.media }}</h2>
                </div>
              </article>

              <article class="stat-card">
                <div>
                  <p class="stat-label">Urgencia baja</p>
                  <h2>{{ requestByPriority.baja }}</h2>
                </div>
              </article>
            </div>
          </div>
        </section>

        <!-- ========================= -->
        <!-- PÁGINA DE INFORMES -->
        <!-- ========================= -->

        <section v-else-if="page === 'informes'" class="page-content">
          <div class="page-title">
            <div>
              <p class="eyebrow">DOCUMENTACIÓN Y RESULTADOS</p>
              <h1>Informes</h1>
              <p>Resumen de actividad y exportación de pedidos.</p>
            </div>

            <div class="page-actions">
              <button type="button" class="secondary-button" @click="printReport">Imprimir</button>
              <button type="button" class="primary-button" @click="exportRequestsCSV">Descargar CSV</button>
            </div>
          </div>

          <div class="content-card report-print-area">
            <div class="report-header">
              <div class="brand-icon">S</div>
              <div>
                <h2>Informe general SERVITEC</h2>
                <p>Resumen de solicitudes de soporte técnico.</p>
              </div>
            </div>

            <div class="report-date">
              Fecha de emisión: {{ formatDate(new Date()) }}
            </div>

            <div class="stats-grid">
              <article class="stat-card">
                <div>
                  <p class="stat-label">Solicitudes totales</p>
                  <h2>{{ reportSummary.total }}</h2>
                </div>
              </article>

              <article class="stat-card">
                <div>
                  <p class="stat-label">Pendientes</p>
                  <h2>{{ reportSummary.pendientes }}</h2>
                </div>
              </article>

              <article class="stat-card">
                <div>
                  <p class="stat-label">En reparación</p>
                  <h2>{{ reportSummary.enProceso }}</h2>
                </div>
              </article>

              <article class="stat-card">
                <div>
                  <p class="stat-label">Finalizadas</p>
                  <h2>{{ reportSummary.terminados }}</h2>
                </div>
              </article>
            </div>

            <h3>Detalle de solicitudes</h3>

            <div class="table-wrapper">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Docente</th>
                    <th>Equipo</th>
                    <th>Estado</th>
                  </tr>
                </thead>

                <tbody>
                  <tr v-for="item in requests" :key="item.id">
                    <td>{{ formatDate(item.fecha) }}</td>
                    <td>{{ item.docente }}</td>
                    <td>{{ item.equipo }}</td>
                    <td>{{ item.estado }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- ========================= -->
        <!-- ADMINISTRACIÓN DE USUARIOS -->
        <!-- ========================= -->

        <section v-else-if="page === 'usuarios' && isAdmin" class="page-content">
          <div class="page-title">
            <div>
              <p class="eyebrow">ADMINISTRACIÓN</p>
              <h1>Usuarios y roles</h1>
              <p>Administrá los permisos de acceso de los usuarios registrados.</p>
            </div>

            <button type="button" class="secondary-button" @click="loadProfiles">
              ↻ Actualizar
            </button>
          </div>

          <div class="content-card">
            <div class="section-heading">
              <div>
                <h2>Usuarios registrados</h2>
                <p class="muted-text">Los nuevos usuarios comienzan con el rol Docente.</p>
              </div>

              <span class="status-badge status-completed">
                {{ profiles.length }} usuarios
              </span>
            </div>

            <div class="table-wrapper">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Correo electrónico</th>
                    <th>Rol actual</th>
                    <th>Cambiar rol</th>
                  </tr>
                </thead>

                <tbody>
                  <tr v-for="profile in profiles" :key="profile.id">
                    <td>{{ profile.nombre || 'Sin nombre' }}</td>
                    <td>{{ profile.email || '—' }}</td>
                    <td>
                      <span class="status-badge status-info">
                        {{ roleLabels[profile.rol] || profile.rol }}
                      </span>
                    </td>
                    <td>
                      <select
                        :value="profile.rol"
                        @change="changeRole(profile, $event.target.value)"
                        class="role-select"
                        :disabled="profile.id === session?.user?.id"
                      >
                        <option v-for="(label, key) in roleLabels" :key="key" :value="key">
                          {{ label }}
                        </option>
                      </select>
                    </td>
                  </tr>

                  <tr v-if="!profiles.length">
                    <td colspan="4">
                      <div class="empty-state">
                        <span>♙</span>
                        <h3>No hay usuarios para mostrar</h3>
                        <p>Actualizá la lista para volver a consultar.</p>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- PÁGINA SIN PERMISOS -->

        <section v-else class="page-content">
          <div class="content-card empty-state">
            <span>🔒</span>
            <h2>Sección no disponible</h2>
            <p>No tenés permisos para acceder a esta sección.</p>

            <button type="button" class="primary-button" @click="goTo('inicio')">
              Volver al inicio
            </button>
          </div>
        </section>

      </main>
    </div>
  </div>
</template>
