<script setup>
import { computed, onMounted, ref } from 'vue'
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
const success = ref('')
const notice = ref('')
const authMode = ref('login')
const auth = ref({ nombre: '', email: '', password: '' })

const page = ref('inicio')
const requests = ref([])
const parts = ref([])
const cash = ref([])
const profiles = ref([])

const requestForm = ref({
  docente: '',
  equipo: 'Netbook',
  codigo_equipo: '',
  falla: '',
  urgencia: 'Media'
})

const partForm = ref({ nombre: '', cantidad: 1 })

const cashForm = ref({
  fecha: new Date().toISOString().slice(0, 10),
  tipo: 'Ingreso',
  concepto: '',
  monto: ''
})

const repairForm = ref({
  diagnostico: '',
  trabajo_realizado: '',
  repuestos_usados: '',
  estado: 'En reparación'
})

const selectedRequest = ref(null)
const search = ref('')
const statusFilter = ref('Todos')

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

const filteredRequests = computed(() => {
  return requests.value.filter(r => {
    const q = search.value.toLowerCase().trim()
    const matches = !q ||
      [r.id, r.docente, r.equipo, r.codigo_equipo, r.falla]
        .some(x => String(x || '').toLowerCase().includes(q))

    return matches &&
      (statusFilter.value === 'Todos' || r.estado === statusFilter.value)
  })
})

const totals = computed(() => ({
  ingresos: cash.value
    .filter(x => x.tipo === 'Ingreso')
    .reduce((s, x) => s + Number(x.monto), 0),

  egresos: cash.value
    .filter(x => x.tipo === 'Egreso')
    .reduce((s, x) => s + Number(x.monto), 0)
}))

const balance = computed(() =>
  totals.value.ingresos - totals.value.egresos
)

const money = n =>
  Number(n || 0).toLocaleString('es-AR', {
    style: 'currency',
    currency: 'ARS'
  })

function say(t) {
  notice.value = t
  setTimeout(() => notice.value = '', 4000)
}

function fail(e) {
  console.error(e)
  return e?.message ||
    'Ocurrió un error. Revisá la conexión y los permisos de Supabase.'
}

async function loadAll() {
  if (!session.value || !profile.value) return

  busy.value = true

  try {
    const jobs = []

    if (canSeeRequests.value || role.value === 'docente') {
      jobs.push(
        supabase.from('pedidos')
          .select('*, fichas_reparacion(*)')
          .order('created_at', { ascending: false })
          .then(({ data, error }) => {
            if (error) throw error

            requests.value = (data || []).map(r => {
              const f = (r.fichas_reparacion || [])[0] || {}

              return {
                ...r,
                diagnostico: f.diagnostico || '',
                trabajo_realizado: f.trabajo_realizado || '',
                repuestos_usados: f.repuestos_usados || '',
                ficha_id: f.id || null
              }
            })
          })
      )
    }

    if (canParts.value) {
      jobs.push(
        supabase.from('repuestos')
          .select('*')
          .order('nombre')
          .then(({ data, error }) => {
            if (error) throw error
            parts.value = data || []
          })
      )
    }

    if (canTreasury.value) {
      jobs.push(
        supabase.from('movimientos_caja')
          .select('*')
          .order('fecha', { ascending: false })
          .then(({ data, error }) => {
            if (error) throw error
            cash.value = data || []
          })
      )
    }

    if (isAdmin.value) {
      jobs.push(
        supabase.from('perfiles')
          .select('id,nombre,rol')
          .order('nombre')
          .then(({ data, error }) => {
            if (error) throw error
            profiles.value = data || []
          })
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
  if (!session.value) {
    profile.value = null
    return
  }

  const { data, error } = await supabase
    .from('perfiles')
    .select('id,nombre,rol')
    .eq('id', session.value.user.id)
    .maybeSingle()

  if (error || !data) {
    profile.value = null
    say('Tu usuario no tiene perfil. Revisá la configuración de Supabase.')
    return
  }

  profile.value = data
  requestForm.value.docente = data.nombre

  await loadAll()
}
  
async function submitAuth() {
  error.value = ''
  success.value = ''

  if (!auth.value.email.trim() || !auth.value.password) {
    error.value = 'Completá el correo y la contraseña.'
    return
  }

  if (authMode.value === 'signup' && !auth.value.nombre.trim()) {
    error.value = 'Ingresá tu nombre completo.'
    return
  }

  busy.value = true

  try {
    
  if (authMode.value === 'signup' && !auth.value.nombre.trim()) {
    error.value = 'Ingresá tu nombre completo.'
    return
  }

  if (authMode.value === 'signup') {
    if (auth.value.password.length < 6) {
      error.value = 'La contraseña debe tener al menos 6 caracteres.'
      return
    }

    if (!/[A-Za-z]/.test(auth.value.password) || !/[0-9]/.test(auth.value.password)) {
      error.value = 'La contraseña debe incluir letras y números.'
      return
    }
  }

  busy.value = true
    
          }
        }
      })

      if (e) throw e

      if (data.session) {
        session.value = data.session
        await getProfile()
        success.value = '¡Tu cuenta fue creada correctamente!'
      } else {
        success.value = '¡Registro exitoso! Revisá tu correo para confirmar la cuenta antes de iniciar sesión.'
      }
    } else {
      const { data, error: e } = await supabase.auth.signInWithPassword({
        email: auth.value.email.trim(),
        password: auth.value.password
      })

      if (e) throw e

      session.value = data.session
      await getProfile()
      success.value = '¡Inicio de sesión exitoso!'
    }

    auth.value.password = ''
  } catch (e) {
    error.value = fail(e)
  } finally {
    busy.value = false
  }
}
  

async function logout() {
  await supabase.auth.signOut()

  session.value = null
  profile.value = null
  requests.value = []
  parts.value = []
  cash.value = []
  profiles.value = []
  page.value = 'inicio'
}

async function addRequest() {
  const f = requestForm.value

  if (!f.codigo_equipo.trim() || !f.falla.trim()) {
    say('Completá el código del equipo y la falla.')
    return
  }

  const { error } = await supabase.from('pedidos').insert({
    ...f,
    docente: profile.value.nombre,
    docente_id: session.value.user.id
  })

  if (error) {
    say(fail(error))
    return
  }

  requestForm.value = {
    docente: profile.value.nombre,
    equipo: 'Netbook',
    codigo_equipo: '',
    falla: '',
    urgencia: 'Media'
  }

  say('Pedido registrado correctamente.')
  await loadAll()
}

async function updateStatus(r, status) {
  const { error } = await supabase
    .from('pedidos')
    .update({
      estado: status,
      updated_at: new Date().toISOString()
    })
    .eq('id', r.id)

  if (error) {
    say(fail(error))
    return
  }

  say('Estado actualizado.')
  await loadAll()
}

function editRepair(r) {
  selectedRequest.value = r

  repairForm.value = {
    diagnostico: r.diagnostico || '',
    trabajo_realizado: r.trabajo_realizado || '',
    repuestos_usados: r.repuestos_usados || '',
    estado: r.estado === 'Pendiente' ? 'En reparación' : r.estado
  }

  page.value = 'reparaciones'
}

async function saveRepair() {
  const r = selectedRequest.value
  const f = repairForm.value

  if (!f.diagnostico.trim() || !f.trabajo_realizado.trim()) {
    say('Completá diagnóstico y trabajo realizado.')
    return
  }

  const { error: e1 } = await supabase
    .from('pedidos')
    .update({
      estado: f.estado,
      updated_at: new Date().toISOString()
    })
    .eq('id', r.id)

  if (e1) {
    say(fail(e1))
    return
  }

  const row = {
    pedido_id: r.id,
    tecnico_id: session.value.user.id,
    diagnostico: f.diagnostico,
    trabajo_realizado: f.trabajo_realizado,
    repuestos_usados: f.repuestos_usados
  }

  const result = r.ficha_id
    ? await supabase.from('fichas_reparacion').update(row).eq('id', r.ficha_id)
    : await supabase.from('fichas_reparacion').insert(row)

  if (result.error) {
    say(fail(result.error))
    return
  }

  say('Ficha técnica guardada.')
  await loadAll()
}

async function addPart() {
  const f = partForm.value

  if (!f.nombre.trim() || Number(f.cantidad) < 0) {
    say('Revisá nombre y cantidad.')
    return
  }

  const { error } = await supabase.from('repuestos').insert({
    nombre: f.nombre.trim(),
    cantidad: Number(f.cantidad)
  })

  if (error) {
    say(fail(error))
    return
  }

  partForm.value = { nombre: '', cantidad: 1 }
  say('Repuesto agregado.')
  await loadAll()
}

async function addCash() {
  const f = cashForm.value
  const amount = Number(String(f.monto).replace(',', '.'))

  if (!f.fecha || !f.concepto.trim() || !(amount > 0)) {
    say('Completá fecha, concepto y un monto válido.')
    return
  }

  if (f.tipo === 'Egreso' && amount > balance.value) {
    say('El egreso supera el saldo disponible.')
    return
  }

  const { error } = await supabase.from('movimientos_caja').insert({
    fecha: f.fecha,
    tipo: f.tipo,
    concepto: f.concepto.trim(),
    monto: amount,
    responsable_id: session.value.user.id
  })

  if (error) {
    say(fail(error))
    return
  }

  cashForm.value = {
    fecha: new Date().toISOString().slice(0, 10),
    tipo: 'Ingreso',
    concepto: '',
    monto: ''
  }

  say('Movimiento de caja registrado.')
  await loadAll()
}

async function setRole(p, newRole) {
  if (!isAdmin.value || p.id === session.value.user.id) return

  const { error } = await supabase
    .from('perfiles')
    .update({ rol: newRole })
    .eq('id', p.id)

  if (error) {
    say(fail(error))
    return
  }

  say('Rol actualizado.')
  await loadAll()
}

function nav(p) {
  page.value = p
}

onMounted(async () => {
  const { data } = await supabase.auth.getSession()
  session.value = data.session

  if (session.value) await getProfile()

  loading.value = false

  supabase.auth.onAuthStateChange((_event, s) => {
    session.value = s

    if (!s) {
      profile.value = null
    } else {
      setTimeout(getProfile, 0)
    }
  })
})
</script>
<template>
  <div class="app-shell">
    <!-- CARGANDO -->
    <section v-if="loading" class="auth-screen">
      <div class="auth-card">
        <h1>SERVITEC</h1>
        <p>Cargando aplicación...</p>
      </div>
    </section>

    <!-- LOGIN -->
    <section v-else-if="!session || !profile" class="auth-screen">
      <div class="auth-card">
        <div class="brand-mark">S</div>
        <h1>SERVITEC</h1>
        <p class="muted">Sistema de gestión de la precooperativa</p>

        
<form @submit.prevent="submitAuth">
  <template v-if="authMode === 'signup'">
    <label>Nombre completo</label>
    <input
      v-model="auth.nombre"
      type="text"
      placeholder="Ingresá tu nombre"
      required
    />
  </template>

  <label>Correo electrónico</label>
  <input
    v-model="auth.email"
    type="email"
    placeholder="Ingresá tu correo"
    required
  />

  
<label>Contraseña</label>
<input
  v-model="auth.password"
  type="password"
  placeholder="Ingresá tu contraseña"
  minlength="6"
  required
/>

<small v-if="authMode === 'signup'" class="password-hint">
  Mínimo 6 caracteres. Usá letras y números.
</small>
  

  <p v-if="success" class="login-success">{{ success }}</p>

  <button class="primary-button" type="submit" :disabled="busy">
    {{ busy ? 'Procesando...' : authMode === 'login' ? 'Iniciar sesión' : 'Crear cuenta' }}
  </button>
</form>
      
          <button class="link-button" @click="authMode = authMode === 'login' ? 'signup' : 'login'">
          {{ authMode === 'login' ? '¿No tenés cuenta? Registrate' : 'Ya tengo cuenta. Iniciar sesión' }}
        </button>

        <p class="notice">
          El acceso a los sectores depende del rol asignado a cada usuario.
        </p>
      </div>
    </section>

    <!-- APLICACIÓN -->
    <div v-else class="layout">
      <aside class="sidebar">
        <div class="sidebar-brand">
          <div class="brand-mark">S</div>
          <div>
            <h2>SERVITEC</h2>
            <small>Pre-cooperativa</small>
          </div>
        </div>

        <div class="profile-mini">
          <strong>{{ profile.nombre }}</strong>
          <small>{{ role }}</small>
        </div>

        <nav>
          <button
            :class="{ active: page === 'inicio' }"
            @click="nav('inicio')"
          >
            <span>⌂</span> Inicio
          </button>

          <button
            v-if="canSeeRequests || role === 'docente'"
            :class="{ active: page === 'pedidos' }"
            @click="nav('pedidos')"
          >
            <span>▤</span> Pedidos
          </button>

          <button
            v-if="role === 'tecnico' || role === 'admin'"
            :class="{ active: page === 'reparaciones' }"
            @click="nav('reparaciones')"
          >
            <span>⚙</span> Reparaciones
          </button>

          <button
            v-if="role === 'registro' || role === 'admin'"
            :class="{ active: page === 'repuestos' }"
            @click="nav('repuestos')"
          >
            <span>▦</span> Repuestos
          </button>

          <button
            v-if="role === 'tesorero' || role === 'admin'"
            :class="{ active: page === 'tesoreria' }"
            @click="nav('tesoreria')"
          >
            <span>$</span> Tesorería
          </button>

          <button
            v-if="role === 'admin'"
            :class="{ active: page === 'usuarios' }"
            @click="nav('usuarios')"
          >
            <span>♙</span> Usuarios y roles
          </button>
        </nav>

        <button class="logout-button" @click="logout">
          ↪ Cerrar sesión
        </button>
      </aside>

      <main class="main-content">
        <header class="topbar">
          <div>
            <p class="eyebrow">GESTIÓN ESCOLAR</p>
            <h1>
              {{
                page === 'inicio' ? 'Panel principal' :
                page === 'pedidos' ? 'Gestión de pedidos' :
                page === 'reparaciones' ? 'Reparaciones técnicas' :
                page === 'repuestos' ? 'Inventario de repuestos' :
                page === 'tesoreria' ? 'Tesorería' :
                'Usuarios y permisos'
              }}
            </h1>
          </div>
          <div class="top-user">
            <span>{{ profile.nombre }}</span>
            <span class="role-chip">{{ role }}</span>
          </div>
        </header>

        <p v-if="notice" class="notice">{{ notice }}</p>

        <!-- INICIO -->
        <section v-if="page === 'inicio'">
          <div class="welcome-card">
            <div>
              <p class="eyebrow">BIENVENIDO/A A SERVITEC</p>
              <h2>Organización y servicio técnico en un solo lugar.</h2>
              <p>Administrá las tareas de tu sector desde el sistema.</p>
            </div>
            <div class="welcome-icon">⚙</div>
          </div>

          <div class="stats-grid">
            <article class="stat-card">
              <span>Pedidos registrados</span>
              <strong>{{ requests.length }}</strong>
            </article>

            <article class="stat-card">
              <span>Pendientes</span>
              <strong>{{ requests.filter(r => r.estado === 'Pendiente').length }}</strong>
            </article>

            <article class="stat-card">
              <span>En reparación</span>
              <strong>{{ requests.filter(r => r.estado === 'En reparación').length }}</strong>
            </article>

            <article class="stat-card">
              <span>Finalizados</span>
              <strong>{{ requests.filter(r => r.estado === 'Finalizado').length }}</strong>
            </article>
          </div>

          <div v-if="role === 'tesorero' || role === 'admin'" class="stats-grid">
            <article class="stat-card">
              <span>Ingresos</span>
              <strong>{{ money(totalIncome) }}</strong>
            </article>
            <article class="stat-card">
              <span>Egresos</span>
              <strong>{{ money(totalExpenses) }}</strong>
            </article>
            <article class="stat-card">
              <span>Saldo disponible</span>
              <strong>{{ money(balance) }}</strong>
            </article>
          </div>

          <div class="panel">
            <h2>Actividad reciente</h2>
            <p v-if="requests.length === 0" class="muted">
              Todavía no hay pedidos registrados.
            </p>
            <div v-for="item in requests.slice(0, 5)" :key="item.id" class="activity-row">
              <div>
                <strong>{{ item.codigo_equipo }}</strong>
                <small>{{ item.docente }}</small>
              </div>
              <span class="status-chip">{{ item.estado }}</span>
            </div>
          </div>
        </section>

        <!-- PEDIDOS -->
        <section v-if="page === 'pedidos'">
          <div v-if="role === 'docente'" class="panel">
            <h2>Registrar un pedido</h2>
            <p class="muted">Completá los datos del equipo que necesita asistencia.</p>

            <form class="form-grid" @submit.prevent="addRequest">
              <div>
                <label>Equipo</label>
                <input
                  v-model="requestForm.codigo_equipo"
                  placeholder="Ej. Notebook 01"
                  required
                />
              </div>

              <div>
                <label>Urgencia</label>
                <select v-model="requestForm.urgencia">
                  <option>Normal</option>
                  <option>Media</option>
                  <option>Alta</option>
                </select>
              </div>

              <div class="full">
                <label>Descripción de la falla</label>
                <textarea
                  v-model="requestForm.falla"
                  rows="4"
                  placeholder="Describí el problema..."
                  required
                ></textarea>
              </div>

              <button class="primary-button" type="submit" :disabled="busy">
                Registrar pedido
              </button>
            </form>
          </div>

          <div class="panel">
            <div class="panel-heading">
              <div>
                <h2>Pedidos registrados</h2>
                <p class="muted">Seguimiento de solicitudes de servicio técnico.</p>
              </div>
              <input
                v-model="search"
                class="search-input"
                placeholder="Buscar pedido..."
              />
            </div>

            <div class="filter-row">
              <label>Estado</label>
              <select v-model="statusFilter">
                <option>Todos</option>
                <option>Pendiente</option>
                <option>En revisión</option>
                <option>En reparación</option>
                <option>Finalizado</option>
                <option>Cancelado</option>
              </select>
            </div>

            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Equipo</th>
                    <th>Docente</th>
                    <th>Falla</th>
                    <th>Urgencia</th>
                    <th>Estado</th>
                    <th v-if="role === 'atencion' || role === 'admin'">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in filteredRequests" :key="item.id">
                    <td>{{ item.codigo_equipo }}</td>
                    <td>{{ item.docente }}</td>
                    <td>{{ item.falla }}</td>
                    <td>{{ item.urgencia }}</td>
                    <td>
                      <span class="status-chip">{{ item.estado }}</span>
                    </td>
                    <td v-if="role === 'atencion' || role === 'admin'">
                      <select
                        :value="item.estado"
                        @change="updateStatus(item, $event.target.value)"
                      >
                        <option>Pendiente</option>
                        <option>En revisión</option>
                        <option>En reparación</option>
                        <option>Finalizado</option>
                        <option>Cancelado</option>
                      </select>
                    </td>
                  </tr>
                  <tr v-if="filteredRequests.length === 0">
                    <td colspan="6" class="empty-cell">
                      No se encontraron pedidos.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- REPARACIONES -->
        <section v-if="page === 'reparaciones'">
          <div class="panel">
            <h2>Ficha de reparación</h2>
            <p class="muted">Seleccioná un pedido para registrar el diagnóstico y el trabajo realizado.</p>

            <label>Pedido</label>
            <select v-model="selectedRequest">
              <option value="">Seleccionar pedido</option>
              <option
                v-for="item in requests.filter(r => r.estado !== 'Cancelado')"
                :key="item.id"
                :value="item.id"
              >
                {{ item.codigo_equipo }} - {{ item.docente }}
              </option>
            </select>

            <form class="form-grid" @submit.prevent="saveRepair">
              <div class="full">
                <label>Diagnóstico técnico</label>
                <textarea
                  v-model="repairForm.diagnostico"
                  rows="3"
                  required
                ></textarea>
              </div>

              <div class="full">
                <label>Trabajo realizado</label>
                <textarea
                  v-model="repairForm.trabajo_realizado"
                  rows="3"
                  required
                ></textarea>
              </div>

              <div class="full">
                <label>Repuestos utilizados</label>
                <textarea
                  v-model="repairForm.repuestos_usados"
                  rows="2"
                ></textarea>
              </div>

              <button class="primary-button" type="submit" :disabled="busy || !selectedRequest">
                Guardar ficha
              </button>
            </form>
          </div>

          <div class="panel">
            <h2>Pedidos para reparar</h2>
            <div v-for="item in requests" :key="item.id" class="activity-row">
              <div>
                <strong>{{ item.codigo_equipo }}</strong>
                <small>{{ item.estado }}</small>
              </div>
              <button class="secondary-button" @click="editRepair(item)">
                Ver ficha
              </button>
            </div>
          </div>
        </section>

        <!-- REPUESTOS -->
        <section v-if="page === 'repuestos'">
          <div class="panel">
            <h2>Agregar repuesto al inventario</h2>

            <form class="form-grid" @submit.prevent="addPart">
              <div>
                <label>Nombre del repuesto</label>
                <input
                  v-model="partForm.nombre"
                  placeholder="Ej. Memoria RAM"
                  required
                />
              </div>

              <div>
                <label>Cantidad</label>
                <input
                  v-model.number="partForm.cantidad"
                  type="number"
                  min="0"
                  required
                />
              </div>

              <button class="primary-button" type="submit" :disabled="busy">
                Agregar al inventario
              </button>
            </form>
          </div>

          <div class="panel">
            <h2>Inventario disponible</h2>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Repuesto</th>
                    <th>Cantidad disponible</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="part in parts" :key="part.id">
                    <td>{{ part.nombre }}</td>
                    <td>{{ part.cantidad }}</td>
                  </tr>
                  <tr v-if="parts.length === 0">
                    <td colspan="2" class="empty-cell">No hay repuestos cargados.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- TESORERÍA -->
        <section v-if="page === 'tesoreria'">
          <div class="stats-grid">
            <article class="stat-card">
              <span>Total de ingresos</span>
              <strong>{{ money(totalIncome) }}</strong>
            </article>
            <article class="stat-card">
              <span>Total de egresos</span>
              <strong>{{ money(totalExpenses) }}</strong>
            </article>
            <article class="stat-card">
              <span>Saldo actual</span>
              <strong>{{ money(balance) }}</strong>
            </article>
          </div>

          <div class="panel">
            <h2>Registrar movimiento de caja</h2>

            <form class="form-grid" @submit.prevent="addCash">
              <div>
                <label>Tipo de movimiento</label>
                <select v-model="cashForm.tipo">
                  <option value="Ingreso">Ingreso</option>
                  <option value="Egreso">Egreso</option>
                </select>
              </div>

              <div>
                <label>Monto</label>
                <input
                  v-model.number="cashForm.monto"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                />
              </div>

              <div class="full">
                <label>Concepto</label>
                <input
                  v-model="cashForm.concepto"
                  placeholder="Ej. Compra de materiales"
                  required
                />
              </div>

              <button class="primary-button" type="submit" :disabled="busy">
                Guardar movimiento
              </button>
            </form>
          </div>

          <div class="panel">
            <h2>Movimientos de caja</h2>
            <div class="table-wrap">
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
                  <tr v-for="movement in cash" :key="movement.id">
                    <td>{{ movement.fecha }}</td>
                    <td>{{ movement.tipo }}</td>
                    <td>{{ movement.concepto }}</td>
                    <td>{{ money(movement.monto) }}</td>
                  </tr>
                  <tr v-if="cash.length === 0">
                    <td colspan="4" class="empty-cell">Todavía no hay movimientos.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- USUARIOS -->
        <section v-if="page === 'usuarios'">
          <div class="panel">
            <h2>Administración de usuarios</h2>
            <p class="muted">
              Asigná el sector correspondiente a cada integrante.
            </p>

            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Rol actual</th>
                    <th>Asignar rol</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="person in profiles" :key="person.id">
                    <td>{{ person.nombre }}</td>
                    <td>{{ person.rol }}</td>
                    <td>
                      <select
                        :value="person.rol"
                        @change="setRole(person, $event.target.value)"
                      >
                        <option value="docente">Docente</option>
                        <option value="atencion">Atención y Comunicación</option>
                        <option value="tecnico">Técnico</option>
                        <option value="registro">Registro y Logística</option>
                        <option value="tesorero">Tesorero</option>
                        <option value="admin">Administrador</option>
                      </select>
                    </td>
                  </tr>
                  <tr v-if="profiles.length === 0">
                    <td colspan="3" class="empty-cell">
                      No hay usuarios para mostrar.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <footer>
          SERVITEC · Precooperativa escolar · Sistema de gestión
        </footer>
      </main>
    </div>
  </div>
</template>
