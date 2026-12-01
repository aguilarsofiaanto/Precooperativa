
<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { supabase } from './supabase.js'

const roles = {
  admin: 'Administrador',
  docente: 'Docente',
  atencion: 'Atención y Comunicación',
  tecnico: 'Técnico',
  registro: 'Registro y Logística',
  tesorero: 'Tesorero'
}

const session = ref(null)
const profile = ref(null)
const loading = ref(true)
const busy = ref(false)

const error = ref('')
const success = ref('')
const notice = ref('')
const authMode = ref('login')

const auth = ref({
  nombre: '',
  email: '',
  password: ''
})

const page = ref('inicio')
const requests = ref([])
const parts = ref([])
const cash = ref([])
const profiles = ref([])
const acts = ref([])
const repairs = ref([])

const search = ref('')
const statusFilter = ref('Todos')
const selectedRequest = ref(null)

const requestForm = ref({
  equipo: 'Netbook',
  codigo_equipo: '',
  falla: '',
  urgencia: 'Media'
})

const partForm = ref({
  nombre: '',
  cantidad: 1
})

const cashForm = ref({
  fecha: new Date().toISOString().slice(0, 10),
  tipo: 'Ingreso',
  concepto: '',
  monto: ''
})

const repairForm = ref({
  diagnostico: '',
  trabajo_realizado: '',
  estado: 'En reparación'
})

const actForm = ref({
  fecha: new Date().toISOString().slice(0, 10),
  presentes: '',
  temas: '',
  decisiones: ''
})

const role = computed(() => profile.value?.rol || '')
const roleName = computed(() => roles[role.value] || 'Usuario')
const isAdmin = computed(() => role.value === 'admin')

const canSeeRequests = computed(() =>
  ['admin', 'atencion', 'tecnico', 'registro', 'tesorero'].includes(role.value)
)

const canTreasury = computed(() =>
  ['admin', 'tesorero'].includes(role.value)
)

const canParts = computed(() =>
  ['admin', 'registro', 'tecnico'].includes(role.value)
)

const canRepairs = computed(() =>
  ['admin', 'tecnico'].includes(role.value)
)

const filteredRequests = computed(() => {
  const q = search.value.toLowerCase().trim()

  return requests.value.filter(r => {
    const matches = !q ||
      [r.id, r.docente, r.equipo, r.codigo_equipo, r.falla]
        .some(x => String(x || '').toLowerCase().includes(q))

    return matches &&
      (statusFilter.value === 'Todos' || r.estado === statusFilter.value)
  })
})

const totalIncome = computed(() =>
  cash.value
    .filter(x => x.tipo === 'Ingreso')
    .reduce((sum, x) => sum + Number(x.monto || 0), 0)
)

const totalExpenses = computed(() =>
  cash.value
    .filter(x => x.tipo === 'Egreso')
    .reduce((sum, x) => sum + Number(x.monto || 0), 0)
)

const balance = computed(() => totalIncome.value - totalExpenses.value)

const money = value =>
  Number(value || 0).toLocaleString('es-AR', {
    style: 'currency',
    currency: 'ARS'
  })

let noticeTimer
let authSubscription

function say(message) {
  notice.value = message
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice.value = ''
  }, 4500)
}

function fail(e) {
  console.error(e)

  const message = e?.message || ''

  if (message.toLowerCase().includes('invalid login')) {
    return 'Correo o contraseña incorrectos.'
  }

  if (message.toLowerCase().includes('already registered')) {
    return 'Ese correo ya está registrado. Iniciá sesión.'
  }

  if (message.toLowerCase().includes('email not confirmed')) {
    return 'Tenés que confirmar tu correo antes de ingresar.'
  }

  if (message.toLowerCase().includes('password')) {
    return 'La contraseña no cumple los requisitos.'
  }

  return message || 'Ocurrió un error. Revisá la conexión.'
}

async function loadAll() {
  if (!supabase || !session.value || !profile.value) return

  busy.value = true

  try {
    const jobs = []

    if (canSeeRequests.value || role.value === 'docente') {
      jobs.push(
        (async () => {
          const { data, error: e } = await supabase
            .from('pedidos')
            .select('*')
            .order('created_at', { ascending: false })

          if (e) throw e
          requests.value = data || []
        })()
      )

      jobs.push(
        (async () => {
          const { data, error: e } = await supabase
            .from('fichas_reparacion')
            .select('*')

          if (e) throw e
          repairs.value = data || []
        })()
      )
    }

    if (canParts.value) {
      jobs.push(
        (async () => {
          const { data, error: e } = await supabase
            .from('repuestos')
            .select('*')
            .order('nombre')

          if (e) throw e
          parts.value = data || []
        })()
      )
    }

    if (canTreasury.value) {
      jobs.push(
        (async () => {
          const { data, error: e } = await supabase
            .from('movimientos_caja')
            .select('*')
            .order('fecha', { ascending: false })

          if (e) throw e
          cash.value = data || []
        })()
      )
    }

    if (isAdmin.value) {
      jobs.push(
        (async () => {
          const { data, error: e } = await supabase
            .from('perfiles')
            .select('id,nombre,rol')
            .order('nombre')

          if (e) throw e
          profiles.value = data || []
        })()
      )
    }

    if (isAdmin.value) {
      jobs.push(
        (async () => {
          const { data, error: e } = await supabase
            .from('actas')
            .select('*')
            .order('fecha', { ascending: false })

          if (e) throw e
          acts.value = data || []
        })()
      )
    }

    await Promise.all(jobs)
  } catch (e) {
    say(fail(e))
  } finally {
    busy.value = false
  }
}

async function getProfile() {
  if (!session.value || !supabase) {
    profile.value = null
    return
  }

  const { data, error: e } = await supabase
    .from('perfiles')
    .select('id,nombre,rol')
    .eq('id', session.value.user.id)
    .maybeSingle()

  if (e || !data) {
    profile.value = null
    error.value = 'Tu cuenta existe, pero todavía no tiene un perfil asignado. Contactá al administrador.'
    return
  }

  profile.value = data
  requestForm.value.docente = data.nombre

  await loadAll()
}

async function submitAuth() {
  error.value = ''
  success.value = ''

  if (!supabase) {
    error.value = 'No se pudo conectar con Supabase. Revisá la configuración.'
    return
  }

  if (!auth.value.email.trim() || !auth.value.password) {
    error.value = 'Completá el correo y la contraseña.'
    return
  }

  if (authMode.value === 'signup') {
    if (!auth.value.nombre.trim()) {
      error.value = 'Ingresá tu nombre completo.'
      return
    }

    if (auth.value.password.length < 6) {
      error.value = 'La contraseña debe tener al menos 6 caracteres.'
      return
    }

    if (
      !/[A-Za-z]/.test(auth.value.password) ||
      !/[0-9]/.test(auth.value.password)
    ) {
      error.value = 'La contraseña debe incluir letras y números.'
      return
    }
  }

  busy.value = true

  try {
    if (authMode.value === 'signup') {
      const { data, error: e } = await supabase.auth.signUp({
        email: auth.value.email.trim(),
        password: auth.value.password,
        options: {
          data: {
            nombre: auth.value.nombre.trim()
          }
        }
      })

      if (e) throw e

      if (data.session) {
        session.value = data.session
        await getProfile()

        if (profile.value) {
          success.value = '¡Registrado exitosamente! ✅'
        }
      } else {
        success.value = '¡Registrado exitosamente! ✅ Revisá tu Gmail para confirmar la cuenta.'
      }

      auth.value.password = ''
    } else {
      const { data, error: e } = await supabase.auth.signInWithPassword({
        email: auth.value.email.trim(),
        password: auth.value.password
      })

      if (e) throw e

      session.value = data.session
      await getProfile()

      if (profile.value) {
        success.value = '¡Inicio de sesión exitoso! ✅'
      }

      auth.value.password = ''
    }
  } catch (e) {
    error.value = fail(e)
  } finally {
    busy.value = false
  }
}

  
  
async function logout() {
  if (!supabase) return

  const { error: e } = await supabase.auth.signOut()

  if (e) {
    say(fail(e))
    return
  }

  session.value = null
  profile.value = null
  requests.value = []
  parts.value = []
  cash.value = []
  profiles.value = []
  acts.value = []
  repairs.value = []
  page.value = 'inicio'
  success.value = ''
  error.value = ''
}

async function addRequest() {
  if (!supabase || !session.value || !profile.value) return

  if (
    !requestForm.value.codigo_equipo.trim() ||
    !requestForm.value.falla.trim()
  ) {
    say('Completá el código del equipo y la falla.')
    return
  }

  busy.value = true

  try {
    const { error: e } = await supabase
      .from('pedidos')
      .insert({
        docente_id: session.value.user.id,
        docente: profile.value.nombre,
        equipo: requestForm.value.equipo,
        codigo_equipo: requestForm.value.codigo_equipo.trim(),
        falla: requestForm.value.falla.trim(),
        urgencia: requestForm.value.urgencia,
        estado: 'Pendiente'
      })

    if (e) throw e

    requestForm.value.codigo_equipo = ''
    requestForm.value.falla = ''
    requestForm.value.urgencia = 'Media'

    await loadAll()
    say('Pedido registrado correctamente.')
  } catch (e) {
    say(fail(e))
  } finally {
    busy.value = false
  }
}

async function changeStatus(request, newStatus) {
  if (!supabase || !request) return

  busy.value = true

  try {
    const { error: e } = await supabase
      .from('pedidos')
      .update({
        estado: newStatus,
        updated_at: new Date().toISOString()
      })
      .eq('id', request.id)

    if (e) throw e

    await loadAll()
    say('Estado del pedido actualizado.')
  } catch (e) {
    say(fail(e))
  } finally {
    busy.value = false
  }
}

async function addPart() {
  if (!supabase || !partForm.value.nombre.trim()) {
    say('Ingresá el nombre del repuesto.')
    return
  }

  const quantity = Number(partForm.value.cantidad)

  if (!Number.isInteger(quantity) || quantity < 0) {
    say('La cantidad debe ser un número entero igual o mayor a cero.')
    return
  }

  busy.value = true

  try {
    const { error: e } = await supabase
      .from('repuestos')
      .insert({
        nombre: partForm.value.nombre.trim(),
        cantidad: quantity
      })

    if (e) throw e

    partForm.value.nombre = ''
    partForm.value.cantidad = 1

    await loadAll()
    say('Repuesto agregado al inventario.')
  } catch (e) {
    say(fail(e))
  } finally {
    busy.value = false
  }
}

async function updatePart(part, change) {
  if (!supabase || !part) return

  const newQuantity = Number(part.cantidad) + change

  if (newQuantity < 0) {
    say('No hay suficiente stock para realizar esa operación.')
    return
  }

  busy.value = true

  try {
    const { error: e } = await supabase
      .from('repuestos')
      .update({
        cantidad: newQuantity,
        updated_at: new Date().toISOString()
      })
      .eq('id', part.id)

    if (e) throw e

    await loadAll()
    say('Stock actualizado.')
  } catch (e) {
    say(fail(e))
  } finally {
    busy.value = false
  }
}

async function addCash() {
  if (!supabase) return

  if (!cashForm.value.concepto.trim() || cashForm.value.monto === '') {
    say('Completá el concepto y el monto.')
    return
  }

  const amount = Number(cashForm.value.monto)

  if (!Number.isFinite(amount) || amount <= 0) {
    say('Ingresá un monto válido mayor a cero.')
    return
  }

  busy.value = true

  try {
    const { error: e } = await supabase
      .from('movimientos_caja')
      .insert({
        fecha: cashForm.value.fecha,
        tipo: cashForm.value.tipo,
        concepto: cashForm.value.concepto.trim(),
        monto: amount,
        responsable_id: session.value.user.id
      })

    if (e) throw e

    cashForm.value.concepto = ''
    cashForm.value.monto = ''

    await loadAll()
    say('Movimiento de caja registrado.')
  } catch (e) {
    say(fail(e))
  } finally {
    busy.value = false
  }
}

function editRepair(request) {
  selectedRequest.value = request.id

  const existing = repairs.value.find(
    item => Number(item.pedido_id) === Number(request.id)
  )

  repairForm.value = {
    diagnostico: existing?.diagnostico || '',
    trabajo_realizado: existing?.trabajo_realizado || '',
    estado: existing ? 'Reparado' : 'En reparación'
  }

  page.value = 'reparaciones'
}

async function saveRepair() {
  if (!supabase || !selectedRequest.value) {
    say('Seleccioná un pedido para cargar la reparación.')
    return
  }

  if (
    !repairForm.value.diagnostico.trim() ||
    !repairForm.value.trabajo_realizado.trim()
  ) {
    say('Completá el diagnóstico y el trabajo realizado.')
    return
  }

  const request = requests.value.find(
    item => Number(item.id) === Number(selectedRequest.value)
  )

  if (!request) {
    say('No se encontró el pedido seleccionado.')
    return
  }

  busy.value = true

  try {
    const existing = repairs.value.find(
      item => Number(item.pedido_id) === Number(selectedRequest.value)
    )

    const repairData = {
      pedido_id: request.id,
      tecnico_id: session.value.user.id,
      diagnostico: repairForm.value.diagnostico.trim(),
      trabajo_realizado: repairForm.value.trabajo_realizado.trim(),
      fecha_reparacion: new Date().toISOString().slice(0, 10)
    }

    let result

    if (existing) {
      result = await supabase
        .from('fichas_reparacion')
        .update(repairData)
        .eq('id', existing.id)
    } else {
      result = await supabase
        .from('fichas_reparacion')
        .insert(repairData)
    }

    if (result.error) throw result.error

    const { error: statusError } = await supabase
      .from('pedidos')
      .update({
        estado: repairForm.value.estado === 'Reparado'
          ? 'Reparado'
          : 'En reparación',
        updated_at: new Date().toISOString()
      })
      .eq('id', request.id)

    if (statusError) throw statusError

    await loadAll()
    say('Ficha de reparación guardada.')
  } catch (e) {
    say(fail(e))
  } finally {
    busy.value = false
  }
}

async function addAct() {
  if (!supabase) return

  if (
    !actForm.value.fecha ||
    !actForm.value.presentes.trim() ||
    !actForm.value.temas.trim()
  ) {
    say('Completá la fecha, los presentes y los temas.')
    return
  }

  busy.value = true

  try {
    const { error: e } = await supabase
      .from('actas')
      .insert({
        fecha: actForm.value.fecha,
        presentes: actForm.value.presentes.trim(),
        temas: actForm.value.temas.trim(),
        decisiones: actForm.value.decisiones.trim(),
        creado_por: session.value.user.id
      })

    if (e) throw e

    actForm.value.presentes = ''
    actForm.value.temas = ''
    actForm.value.decisiones = ''

    await loadAll()
    say('Acta guardada correctamente.')
  } catch (e) {
    say(fail(e))
  } finally {
    busy.value = false
  }
}

async function setRole(user, newRole) {
  if (!supabase || !isAdmin.value) return

  if (!Object.prototype.hasOwnProperty.call(roles, newRole)) {
    say('El rol seleccionado no es válido.')
    return
  }

  busy.value = true

  try {
    const { error: e } = await supabase
      .from('perfiles')
      .update({ rol: newRole })
      .eq('id', user.id)

    if (e) throw e

    await loadAll()
    say('Rol del usuario actualizado.')
  } catch (e) {
    say(fail(e))
  } finally {
    busy.value = false
  }
}

onMounted(async () => {
  if (!supabase) {
    error.value = 'No se pudo conectar con Supabase. Revisá las variables de configuración.'
    loading.value = false
    return
  }

  try {
    const { data, error: e } = await supabase.auth.getSession()

    if (e) throw e

    session.value = data.session

    if (session.value) {
      await getProfile()
    }
  } catch (e) {
    error.value = fail(e)
  } finally {
    loading.value = false
  }

  const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
    session.value = newSession

    if (!newSession) {
      profile.value = null
    } else {
      setTimeout(() => getProfile(), 0)
    }
  })

  authSubscription = data.subscription
})

onUnmounted(() => {
  clearTimeout(noticeTimer)
  authSubscription?.unsubscribe()
})
</script>





<template>
  <div v-if="loading" class="loading-screen">
    <div class="loading-card">
      <h2>SERVITEC</h2>
      <p>Cargando sistema...</p>
    </div>
  </div>

  <div v-else-if="!session || !profile" class="auth-page">
    <div class="auth-card">
      <div class="auth-logo">S</div>
      <h1>SERVITEC</h1>
      <p class="auth-subtitle">Sistema de gestión de la cooperativa</p>

      <div class="auth-tabs">
        <button
          type="button"
          :class="{ active: authMode === 'login' }"
          @click="authMode = 'login'; error = ''; success = ''"
        >
          Iniciar sesión
        </button>

        <button
          type="button"
          :class="{ active: authMode === 'signup' }"
          @click="authMode = 'signup'; error = ''; success = ''"
        >
          Registrarse
        </button>
      </div>

      <form @submit.prevent="submitAuth">
        <div v-if="authMode === 'signup'" class="form-group">
          <label>Nombre completo</label>
          <input
            v-model="auth.nombre"
            type="text"
            placeholder="Ingresá tu nombre"
            autocomplete="name"
          />
        </div>

        <div class="form-group">
          <label>Correo electrónico</label>
          <input
            v-model="auth.email"
            type="email"
            placeholder="ejemplo@gmail.com"
            autocomplete="email"
          />
        </div>

        <div class="form-group">
          <label>Contraseña</label>
          <input
            v-model="auth.password"
            type="password"
            placeholder="Ingresá tu contraseña"
            :autocomplete="authMode === 'signup' ? 'new-password' : 'current-password'"
          />

          <small v-if="authMode === 'signup'" class="password-hint">
            Mínimo 6 caracteres. Usá letras y números.
          </small>
        </div>

        <p v-if="error" class="login-error">{{ error }}</p>
        <p v-if="success" class="login-success">{{ success }}</p>

        <button
          type="submit"
          class="primary-button auth-submit"
          :disabled="busy"
        >
          {{
            busy
              ? 'Procesando...'
              : authMode === 'signup'
                ? 'Crear cuenta'
                : 'Ingresar'
          }}
        </button>
      </form>

      <p class="auth-footer">
        SERVITEC · Gestión y organización
      </p>
    </div>
  </div>

  <div v-else class="app-layout">
    <aside class="sidebar">
      <div class="sidebar-brand">
        <div class="brand-icon">S</div>
        <div>
          <h2>SERVITEC</h2>
          <small>Cooperativa escolar</small>
        </div>
      </div>

      <div class="user-mini">
        <div class="user-avatar">
          {{ profile.nombre?.charAt(0)?.toUpperCase() || 'U' }}
        </div>
        <div class="user-mini-info">
          <strong>{{ profile.nombre }}</strong>
          <small>{{ roleName }}</small>
        </div>
      </div>

      <nav class="sidebar-nav">
        <button
          type="button"
          :class="{ selected: page === 'inicio' }"
          @click="page = 'inicio'"
        >
          <span>⌂</span> Inicio
        </button>

        <button
          v-if="role === 'docente'"
          type="button"
          :class="{ selected: page === 'nuevo-pedido' }"
          @click="page = 'nuevo-pedido'"
        >
          <span>＋</span> Nuevo pedido
        </button>

        <button
          v-if="canSeeRequests"
          type="button"
          :class="{ selected: page === 'pedidos' }"
          @click="page = 'pedidos'"
        >
          <span>▤</span> Pedidos
        </button>

        <button
          v-if="canRepairs"
          type="button"
          :class="{ selected: page === 'reparaciones' }"
          @click="page = 'reparaciones'"
        >
          <span>⚙</span> Reparaciones
        </button>

        <button
          v-if="canParts"
          type="button"
          :class="{ selected: page === 'repuestos' }"
          @click="page = 'repuestos'"
        >
          <span>▦</span> Inventario
        </button>

        <button
          v-if="canTreasury"
          type="button"
          :class="{ selected: page === 'tesoreria' }"
          @click="page = 'tesoreria'"
        >
          <span>$</span> Tesorería
        </button>

        <button
          v-if="isAdmin"
          type="button"
          :class="{ selected: page === 'actas' }"
          @click="page = 'actas'"
        >
          <span>▧</span> Actas
        </button>

        <button
          v-if="isAdmin"
          type="button"
          :class="{ selected: page === 'usuarios' }"
          @click="page = 'usuarios'"
        >
          <span>♙</span> Usuarios
        </button>
      </nav>

      <button type="button" class="logout-button" @click="logout">
        ↪ Cerrar sesión
      </button>
    </aside>

    <main class="main-content">
      <header class="topbar">
        <div>
          <h1>
            {{
              page === 'inicio' ? 'Panel principal' :
              page === 'nuevo-pedido' ? 'Nuevo pedido' :
              page === 'pedidos' ? 'Gestión de pedidos' :
              page === 'reparaciones' ? 'Reparaciones' :
              page === 'repuestos' ? 'Inventario de repuestos' :
              page === 'tesoreria' ? 'Tesorería' :
              page === 'actas' ? 'Libro de actas' :
              page === 'usuarios' ? 'Gestión de usuarios' :
              'SERVITEC'
            }}
          </h1>
          <p>Bienvenido/a, {{ profile.nombre }}</p>
        </div>

        <div class="topbar-actions">
          <span class="role-chip">{{ roleName }}</span>
          <button type="button" class="refresh-button" @click="loadAll">
            ↻ Actualizar
          </button>
        </div>
      </header>

      <div v-if="notice" class="notice-message">
        {{ notice }}
      </div>

      <!-- INICIO -->
      <section v-if="page === 'inicio'" class="page-section">
        <div class="welcome-banner">
          <div>
            <span class="eyebrow">SISTEMA DE GESTIÓN</span>
            <h2>¡Hola, {{ profile.nombre }}!</h2>
            <p>Organizá y consultá las actividades de SERVITEC.</p>
          </div>
          <div class="welcome-symbol">⚙</div>
        </div>

        <div class="stats-grid">
          <div class="stat-card">
            <span>Pedidos registrados</span>
            <strong>{{ requests.length }}</strong>
            <small>Total de solicitudes</small>
          </div>

          <div class="stat-card">
            <span>Pendientes</span>
            <strong>
              {{ requests.filter(r => r.estado === 'Pendiente').length }}
            </strong>
            <small>Esperando atención</small>
          </div>

          <div class="stat-card">
            <span>En reparación</span>
            <strong>
              {{ requests.filter(r => r.estado === 'En reparación').length }}
            </strong>
            <small>Trabajos en curso</small>
          </div>

          <div class="stat-card">
            <span>Repuestos</span>
            <strong>{{ parts.length }}</strong>
            <small>Productos registrados</small>
          </div>
        </div>

        <div v-if="canTreasury" class="stats-grid">
          <div class="stat-card">
            <span>Ingresos</span>
            <strong>{{ money(totalIncome) }}</strong>
            <small>Total registrado</small>
          </div>

          <div class="stat-card">
            <span>Egresos</span>
            <strong>{{ money(totalExpenses) }}</strong>
            <small>Total registrado</small>
          </div>

          <div class="stat-card">
            <span>Saldo disponible</span>
            <strong>{{ money(balance) }}</strong>
            <small>Ingresos menos egresos</small>
          </div>
        </div>

        <div class="panel">
          <div class="panel-heading">
            <div>
              <h3>Últimos pedidos</h3>
              <p>Solicitudes registradas recientemente</p>
            </div>

            <button
              v-if="canSeeRequests"
              type="button"
              class="secondary-button"
              @click="page = 'pedidos'"
            >
              Ver pedidos
            </button>
          </div>

          <div v-if="requests.length" class="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>N.º</th>
                  <th>Docente</th>
                  <th>Equipo</th>
                  <th>Urgencia</th>
                  <th>Estado</th>
                </tr>
              </thead>

              <tbody>
                <tr v-for="r in requests.slice(0, 5)" :key="r.id">
                  <td>#{{ r.id }}</td>
                  <td>{{ r.docente }}</td>
                  <td>{{ r.equipo }} - {{ r.codigo_equipo }}</td>
                  <td>{{ r.urgencia }}</td>
                  <td>
                    <span class="status-chip">{{ r.estado }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <p v-else class="empty-state">
            Todavía no hay pedidos registrados.
          </p>
        </div>
      </section>

      <!-- NUEVO PEDIDO -->
      <section v-if="page === 'nuevo-pedido' && role === 'docente'" class="page-section">
        <div class="panel form-panel">
          <h3>Registrar solicitud de reparación</h3>
          <p>Completá los datos del equipo y describí el problema.</p>

          <form @submit.prevent="addRequest">
            <div class="form-grid">
              <div class="form-group">
                <label>Tipo de equipo</label>
                <select v-model="requestForm.equipo">
                  <option>Netbook</option>
                  <option>Notebook</option>
                  <option>Computadora de escritorio</option>
                  <option>Impresora</option>
                  <option>Proyector</option>
                  <option>Otro</option>
                </select>
              </div>

              <div class="form-group">
                <label>Código del equipo</label>
                <input
                  v-model="requestForm.codigo_equipo"
                  placeholder="Ej: NET-001"
                />
              </div>

              <div class="form-group">
                <label>Urgencia</label>
                <select v-model="requestForm.urgencia">
                  <option>Baja</option>
                  <option>Media</option>
                  <option>Alta</option>
                  <option>Urgente</option>
                </select>
              </div>
            </div>

            <div class="form-group">
              <label>Descripción de la falla</label>
              <textarea
                v-model="requestForm.falla"
                rows="4"
                placeholder="Describí qué problema presenta el equipo..."
              ></textarea>
            </div>

            <button class="primary-button" type="submit" :disabled="busy">
              {{ busy ? 'Guardando...' : 'Registrar pedido' }}
            </button>
          </form>
        </div>
      </section>

      <!-- PEDIDOS -->
      <section v-if="page === 'pedidos' && canSeeRequests" class="page-section">
        <div class="panel">
          <div class="panel-heading">
            <div>
              <h3>Solicitudes de servicio técnico</h3>
              <p>Consultá y administrá los pedidos.</p>
            </div>
            <strong>{{ filteredRequests.length }} resultados</strong>
          </div>

          <div class="filters-row">
            <input
              v-model="search"
              placeholder="Buscar por docente, equipo o código..."
            />

            <select v-model="statusFilter">
              <option>Todos</option>
              <option>Pendiente</option>
              <option>En reparación</option>
              <option>Reparado</option>
              <option>Entregado</option>
            </select>
          </div>

          <div v-if="filteredRequests.length" class="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>N.º</th>
                  <th>Docente</th>
                  <th>Equipo</th>
                  <th>Falla</th>
                  <th>Urgencia</th>
                  <th>Estado</th>
                  <th v-if="canRepairs">Acciones</th>
                </tr>
              </thead>

              <tbody>
                <tr v-for="r in filteredRequests" :key="r.id">
                  <td>#{{ r.id }}</td>
                  <td>{{ r.docente }}</td>
                  <td>{{ r.equipo }}<br />{{ r.codigo_equipo }}</td>
                  <td>{{ r.falla }}</td>
                  <td>{{ r.urgencia }}</td>
                  <td>
                    <select
                      v-if="role === 'admin' || role === 'atencion'"
                      :value="r.estado"
                      @change="changeStatus(r, $event.target.value)"
                    >
                      <option>Pendiente</option>
                      <option>En reparación</option>
                      <option>Reparado</option>
                      <option>Entregado</option>
                    </select>
                    <span v-else class="status-chip">{{ r.estado }}</span>
                  </td>
                  <td v-if="canRepairs">
                    <button
                      type="button"
                      class="small-button"
                      @click="editRepair(r)"
                    >
                      Cargar reparación
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <p v-else class="empty-state">
            No se encontraron pedidos.
          </p>
        </div>
      </section>

      <!-- REPARACIONES -->
      <section v-if="page === 'reparaciones' && canRepairs" class="page-section">
        <div class="panel form-panel">
          <h3>Ficha técnica de reparación</h3>
          <p>Registrá el diagnóstico y el trabajo realizado.</p>

          <form @submit.prevent="saveRepair">
            <div class="form-group">
              <label>Pedido asociado</label>
              <select v-model="selectedRequest">
                <option :value="null">Seleccionar pedido</option>
                <option
                  v-for="r in requests"
                  :key="r.id"
                  :value="r.id"
                >
                  #{{ r.id }} - {{ r.equipo }} - {{ r.codigo_equipo }}
                </option>
              </select>
            </div>

            <div class="form-group">
              <label>Diagnóstico</label>
              <textarea
                v-model="repairForm.diagnostico"
                rows="3"
                placeholder="Indicá cuál es el problema detectado..."
              ></textarea>
            </div>

            <div class="form-group">
              <label>Trabajo realizado</label>
              <textarea
                v-model="repairForm.trabajo_realizado"
                rows="3"
                placeholder="Describí las tareas realizadas..."
              ></textarea>
            </div>

            <div class="form-group">
              <label>Estado del pedido</label>
              <select v-model="repairForm.estado">
                <option>En reparación</option>
                <option>Reparado</option>
              </select>
            </div>

            <button type="submit" class="primary-button" :disabled="busy">
              {{ busy ? 'Guardando...' : 'Guardar ficha técnica' }}
            </button>
          </form>
        </div>

        <div class="panel">
          <h3>Reparaciones registradas</h3>

          <div v-if="repairs.length" class="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Pedido</th>
                  <th>Diagnóstico</th>
                  <th>Trabajo realizado</th>
                  <th>Fecha</th>
                </tr>
              </thead>

              <tbody>
                <tr v-for="repair in repairs" :key="repair.id">
                  <td>#{{ repair.pedido_id }}</td>
                  <td>{{ repair.diagnostico }}</td>
                  <td>{{ repair.trabajo_realizado }}</td>
                  <td>{{ repair.fecha_reparacion }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <p v-else class="empty-state">
            Todavía no hay reparaciones cargadas.
          </p>
        </div>
      </section>

      <!-- INVENTARIO -->
      <section v-if="page === 'repuestos' && canParts" class="page-section">
        <div class="panel form-panel">
          <h3>Agregar repuesto</h3>

          <form @submit.prevent="addPart" class="inline-form">
            <div class="form-group">
              <label>Nombre del repuesto</label>
              <input
                v-model="partForm.nombre"
                placeholder="Ej: Memoria RAM"
              />
            </div>

            <div class="form-group">
              <label>Cantidad inicial</label>
              <input
                v-model.number="partForm.cantidad"
                type="number"
                min="0"
              />
            </div>

            <button class="primary-button" type="submit" :disabled="busy">
              Agregar
            </button>
          </form>
        </div>

        <div class="panel">
          <h3>Stock disponible</h3>

          <div v-if="parts.length" class="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Repuesto</th>
                  <th>Stock</th>
                  <th>Actualizar cantidad</th>
                </tr>
              </thead>

              <tbody>
                <tr v-for="part in parts" :key="part.id">
                  <td>{{ part.nombre }}</td>
                  <td>
                    <strong>{{ part.cantidad }}</strong>
                  </td>
                  <td>
                    <button
                      type="button"
                      class="stock-button"
                      @click="updatePart(part, -1)"
                    >
                      −
                    </button>

                    <button
                      type="button"
                      class="stock-button"
                      @click="updatePart(part, 1)"
                    >
                      +
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <p v-else class="empty-state">
            No hay repuestos cargados.
          </p>
        </div>
      </section>

      

      <!-- TESORERÍA -->
      <section v-if="page === 'tesoreria' && canTreasury" class="page-section">
        <div class="stats-grid">
          <div class="stat-card">
            <span>Ingresos</span>
            <strong>{{ money(totalIncome) }}</strong>
          </div>

          <div class="stat-card">
            <span>Egresos</span>
            <strong>{{ money(totalExpenses) }}</strong>
          </div>

          <div class="stat-card">
            <span>Saldo</span>
            <strong>{{ money(balance) }}</strong>
          </div>
        </div>

        <div class="panel form-panel">
          <h3>Registrar movimiento de caja</h3>

          <form @submit.prevent="addCash">
            <div class="form-grid">
              <div class="form-group">
                <label>Fecha</label>
                <input v-model="cashForm.fecha" type="date" />
              </div>

              <div class="form-group">
                <label>Tipo de movimiento</label>
                <select v-model="cashForm.tipo">
                  <option>Ingreso</option>
                  <option>Egreso</option>
                </select>
              </div>

              <div class="form-group">
                <label>Monto</label>
                <input
                  v-model="cashForm.monto"
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="Ej: 15000"
                />
              </div>
            </div>

            <div class="form-group">
              <label>Concepto</label>
              <input
                v-model="cashForm.concepto"
                placeholder="Descripción del movimiento"
              />
            </div>

            <button class="primary-button" type="submit" :disabled="busy">
              Registrar movimiento
            </button>
          </form>
        </div>
        <button class="primary-button" type="submit" :disabled="busy">
              Registrar movimiento
            </button>
          </form>
        </div>

        <div class="panel">
          <h3>Movimientos registrados</h3>

          <div v-if="cash.length" class="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Tipo</th>
                  <th>Concepto</th>
                  <th>Monto</th>
                </tr>
              </thead>

              <tbody>
                <tr v-for="item in cash" :key="item.id">
                  <td>{{ item.fecha }}</td>
                  <td>{{ item.tipo }}</td>
                  <td>{{ item.concepto }}</td>
                  <td>{{ money(item.monto) }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <p v-else class="empty-state">
            Todavía no hay movimientos registrados.
          </p>
        </div>
      </section>
</template>


      
                                   
      <!-- ACTAS -->
      <section v-if="page === 'actas' && isAdmin" class="page-section">
        <div class="panel form-panel">
          <h3>Registrar nueva acta</h3>
          <p>Dejá constancia de las reuniones y decisiones de la cooperativa.</p>

          <form @submit.prevent="addAct">
            <div class="form-group">
              <label>Fecha de reunión</label>
              <input v-model="actForm.fecha" type="date" />
            </div>

            <div class="form-group">
              <label>Presentes</label>
              <textarea
                v-model="actForm.presentes"
                rows="2"
                placeholder="Nombres de los integrantes presentes..."
              ></textarea>
            </div>

            <div class="form-group">
              <label>Temas tratados</label>
              <textarea
                v-model="actForm.temas"
                rows="3"
                placeholder="Temas conversados durante la reunión..."
              ></textarea>
            </div>

            <div class="form-group">
              <label>Decisiones tomadas</label>
              <textarea
                v-model="actForm.decisiones"
                rows="3"
                placeholder="Acuerdos y decisiones..."
              ></textarea>
            </div>

            <button class="primary-button" type="submit" :disabled="busy">
              {{ busy ? 'Guardando...' : 'Guardar acta' }}
            </button>
          </form>
        </div>

        <div class="panel">
          <h3>Libro de actas</h3>

          <div v-if="acts.length" class="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Presentes</th>
                  <th>Temas tratados</th>
                  <th>Decisiones</th>
                </tr>
              </thead>

              <tbody>
                <tr v-for="act in acts" :key="act.id">
                  <td>{{ act.fecha }}</td>
                  <td>{{ act.presentes }}</td>
                  <td>{{ act.temas }}</td>
                  <td>{{ act.decisiones || 'Sin decisiones registradas' }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <p v-else class="empty-state">
            Todavía no hay actas registradas.
          </p>
        </div>
      </section>


      

      <!-- USUARIOS -->
      <section v-if="page === 'usuarios' && isAdmin" class="page-section">
        <div class="panel">
          <h3>Administración de usuarios</h3>
          <p>
            Desde acá el administrador puede consultar los perfiles
            y asignar los permisos correspondientes.
          </p>

          <div v-if="profiles.length" class="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Identificador</th>
                  <th>Rol actual</th>
                  <th>Modificar rol</th>
                </tr>
              </thead>

              <tbody>
                <tr v-for="user in profiles" :key="user.id">
                  <td>{{ user.nombre }}</td>
                  <td class="user-id">{{ user.id }}</td>
                  <td>{{ roles[user.rol] || user.rol }}</td>
                  <td>
                    <select
                      :value="user.rol"
                      :disabled="user.id === session.user.id || busy"
                      @change="setRole(user, $event.target.value)"
                    >
                      <option value="admin">Administrador</option>
                      <option value="docente">Docente</option>
                      <option value="atencion">Atención y Comunicación</option>
                      <option value="tecnico">Técnico</option>
                      <option value="registro">Registro y Logística</option>
                      <option value="tesorero">Tesorero</option>
                    </select>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <p v-else class="empty-state">
            No hay perfiles disponibles para mostrar.
          </p>
        </div>
      </section>

      <footer class="app-footer">
        SERVITEC · Sistema de gestión de la cooperativa escolar
      </footer>
    </main>
  </div>
</template>
              
