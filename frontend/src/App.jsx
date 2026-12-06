import { useEffect, useMemo, useState } from 'react'
import './App.css'
import CustomerSearch from './CustomerSearch.jsx'
import CustomerDashboard from './CustomerDashboard.jsx'
import ChatPanel from './ChatPanel.jsx'
import TierForm from './TierForm.jsx'
import TierList from './TierList.jsx'
import {
  createTier,
  deleteTier,
  getProfile,
  getTiers,
  login,
  register,
  updateTier,
} from './api.js'

const TOKEN_KEY = 'token'

const emptyForm = {
  name: '',
  minSpend: '',
  cashbackRate: '',
  maxRedemptionPercent: '',
  pointsExpireDays: 0,
  active: true,
}

function App() {
  const [token, setToken] = useState(() => window.localStorage.getItem(TOKEN_KEY) || '')
  const [profile, setProfile] = useState(null)
  const [authLoading, setAuthLoading] = useState(Boolean(window.localStorage.getItem(TOKEN_KEY)))
  const [authMode, setAuthMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [isAuthenticating, setIsAuthenticating] = useState(false)

  const [tiers, setTiers] = useState([])
  const [tiersLoading, setTiersLoading] = useState(false)
  const [tiersError, setTiersError] = useState('')
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [formError, setFormError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('threshold')

  useEffect(() => {
    let active = true
    if (!token) {
      setProfile(null)
      setAuthLoading(false)
      return undefined
    }

    setAuthLoading(true)
    getProfile(token)
      .then((result) => {
        if (active) {
          setProfile(result)
        }
      })
      .catch((error) => {
        if (!active) return
        setAuthError(error.message)
        window.localStorage.removeItem(TOKEN_KEY)
        setToken('')
      })
      .finally(() => {
        if (active) setAuthLoading(false)
      })

    return () => {
      active = false
    }
  }, [token])

  useEffect(() => {
    if (profile?.role !== 'admin') {
      setTiers([])
      return undefined
    }

    let active = true
    setTiersLoading(true)
    setTiersError('')
    getTiers()
      .then((result) => {
        if (active) setTiers(result)
      })
      .catch((error) => {
        if (active) setTiersError(error.message)
      })
      .finally(() => {
        if (active) setTiersLoading(false)
      })
    return () => {
      active = false
    }
  }, [profile?.role])

  useEffect(() => {
    document.title = profile?.role === 'admin'
      ? 'Управление программой лояльности'
      : 'Моя карта лояльности'
  }, [profile?.role])

  const stats = useMemo(() => {
    const activeTiers = tiers.filter((tier) => tier.active)
    return {
      total: tiers.length,
      active: activeTiers.length,
      highestCashback: activeTiers.reduce(
        (highest, tier) => Math.max(highest, tier.cashbackRate),
        0,
      ),
      highestThreshold: tiers.reduce(
        (highest, tier) => Math.max(highest, tier.minSpend),
        0,
      ),
    }
  }, [tiers])

  const visibleTiers = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('ru')
    return tiers
      .filter((tier) => {
        const matchesSearch = tier.name.toLocaleLowerCase('ru').includes(normalizedSearch)
        const matchesStatus = statusFilter === 'all' ||
          (statusFilter === 'active' && tier.active) ||
          (statusFilter === 'inactive' && !tier.active)
        return matchesSearch && matchesStatus
      })
      .sort((first, second) => sortBy === 'cashback'
        ? second.cashbackRate - first.cashbackRate
        : first.minSpend - second.minSpend)
  }, [tiers, search, sortBy, statusFilter])

  async function handleAuthenticate(event) {
    event.preventDefault()
    setAuthError('')
    setIsAuthenticating(true)
    try {
      if (authMode === 'register') await register(email.trim(), password)
      const result = await login(email.trim(), password)
      window.localStorage.setItem(TOKEN_KEY, result.token)
      setToken(result.token)
      setPassword('')
    } catch (error) {
      setAuthError(error.message)
    } finally {
      setIsAuthenticating(false)
    }
  }

  function signOut() {
    window.localStorage.removeItem(TOKEN_KEY)
    setToken('')
    setProfile(null)
    setAuthError('')
  }

  async function handleTierSubmit(event) {
    event.preventDefault()
    setFormError('')
    const tierData = {
      name: form.name.trim(),
      minSpend: Number(form.minSpend),
      cashbackRate: Number(form.cashbackRate),
      maxRedemptionPercent: Number(form.maxRedemptionPercent),
      pointsExpireDays: Number(form.pointsExpireDays),
      active: form.active,
    }
    try {
      const savedTier = editingId
        ? await updateTier(editingId, tierData, token)
        : await createTier(tierData, token)
      setTiers((current) => editingId
        ? current.map((tier) => tier.id === editingId ? savedTier : tier)
        : [...current, savedTier])
      setEditingId(null)
      setForm(emptyForm)
    } catch (error) {
      setFormError(error.message)
    }
  }

  function startEditing(tier) {
    setEditingId(tier.id)
    setForm({
      name: tier.name,
      minSpend: String(tier.minSpend),
      cashbackRate: String(tier.cashbackRate),
      maxRedemptionPercent: String(tier.maxRedemptionPercent),
      pointsExpireDays: String(tier.pointsExpireDays),
      active: tier.active,
    })
    setFormError('')
    document.getElementById('tier-name')?.focus()
  }

  function cancelEditing() {
    setEditingId(null)
    setForm(emptyForm)
    setFormError('')
  }

  async function removeTier(id) {
    setTiersError('')
    try {
      await deleteTier(id, token)
      setTiers((current) => current.filter((tier) => tier.id !== id))
      if (editingId === id) cancelEditing()
    } catch (error) {
      setTiersError(error.message)
    }
  }

  function updateFormField(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  if (authLoading) {
    return (
      <main className="loading-screen" aria-live="polite">
        <div className="loading-spinner" aria-hidden="true" />
        <p>Проверяем учётную запись…</p>
      </main>
    )
  }

  if (!profile) {
    return (
      <main className="app-shell auth-shell">
        <header className="topbar">
          <a className="brand" href="#top">
            <span className="brand-mark" aria-hidden="true">Л</span>
            <span>Лояльность</span>
          </a>
          <span className="topbar-caption">Система лояльности</span>
        </header>
        <div className="dashboard auth-dashboard" id="top">
          <section className="welcome">
            <div>
              <p className="eyebrow">ПРОГРАММА ДЛЯ ПОКУПАТЕЛЕЙ</p>
              <h1>Ваша карта лояльности</h1>
              <p className="welcome-description">
                Войдите, чтобы проверить баланс и историю покупок, или создайте аккаунт.
              </p>
            </div>
            <div className="welcome-icon" aria-hidden="true">✦</div>
          </section>
          <section className="panel auth-panel">
            <div className="panel-heading">
              <div>
                <h2>{authMode === 'login' ? 'Вход в аккаунт' : 'Регистрация покупателя'}</h2>
                <p>Для нового аккаунта автоматически назначается роль покупателя.</p>
              </div>
            </div>
            <form className="auth-form" onSubmit={handleAuthenticate}>
              <label htmlFor="account-email">Email</label>
              <input
                id="account-email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
              <label htmlFor="account-password">Пароль</label>
              <input
                id="account-password"
                type="password"
                autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                minLength="8"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              {authError && <p className="form-error" role="alert">{authError}</p>}
              <button className="primary-button" type="submit" disabled={isAuthenticating}>
                {isAuthenticating
                  ? 'Подождите…'
                  : authMode === 'login' ? 'Войти' : 'Создать аккаунт'}
              </button>
              <button
                className="mode-button"
                type="button"
                onClick={() => {
                  setAuthMode((current) => current === 'login' ? 'register' : 'login')
                  setAuthError('')
                }}
              >
                {authMode === 'login'
                  ? 'Нет аккаунта? Зарегистрироваться'
                  : 'Уже есть аккаунт? Войти'}
              </button>
            </form>
          </section>
        </div>
      </main>
    )
  }

  const isAdmin = profile.role === 'admin'

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top">
          <span className="brand-mark" aria-hidden="true">Л</span>
          <span>Лояльность</span>
        </a>
        <div className="topbar-user">
          <span className="topbar-caption">{isAdmin ? 'Панель администратора' : 'Кабинет покупателя'}</span>
          <span className="topbar-email">{profile.email}</span>
          <button className="secondary-button topbar-sign-out" type="button" onClick={signOut}>
            Выйти
          </button>
        </div>
      </header>

      <div className="dashboard" id="top">
        {isAdmin ? (
          <>
            <section className="welcome">
              <div>
                <p className="eyebrow">УПРАВЛЕНИЕ ПРОГРАММОЙ</p>
                <h1>Система лояльности</h1>
                <p className="welcome-description">
                  Управляйте правилами программы, картами клиентов и покупками.
                </p>
              </div>
              <div className="welcome-icon" aria-hidden="true">✦</div>
            </section>

            <section className="stats-grid" aria-label="Статистика уровней">
              <article className="stat-card">
                <span className="stat-icon icon-violet" aria-hidden="true">◇</span>
                <div><p>Всего уровней</p><strong>{stats.total}</strong></div>
              </article>
              <article className="stat-card">
                <span className="stat-icon icon-green" aria-hidden="true">✓</span>
                <div><p>Активные уровни</p><strong>{stats.active}</strong></div>
                <span className="stat-caption">доступны покупателям</span>
              </article>
              <article className="stat-card">
                <span className="stat-icon icon-orange" aria-hidden="true">%</span>
                <div><p>Максимальный кешбэк</p><strong>{stats.highestCashback}%</strong></div>
                <span className="stat-caption">среди активных уровней</span>
              </article>
              <article className="stat-card">
                <span className="stat-icon icon-blue" aria-hidden="true">↑</span>
                <div><p>Верхний порог</p><strong>{stats.highestThreshold.toLocaleString('ru-RU')} BYN</strong></div>
                <span className="stat-caption">расходы для перехода</span>
              </article>
            </section>

            <CustomerSearch token={token} />
            {(tiersError || (tiersLoading && tiers.length === 0)) && (
              <div className={tiersError ? 'storage-alert' : 'customer-search-status'} role={tiersError ? 'alert' : 'status'}>
                {tiersError || 'Загружаем настройки уровней…'}
              </div>
            )}
            <div className="content-grid">
              <TierList
                tiers={visibleTiers}
                totalTiers={stats.total}
                search={search}
                statusFilter={statusFilter}
                sortBy={sortBy}
                onSearchChange={setSearch}
                onStatusFilterChange={setStatusFilter}
                onSortChange={setSortBy}
                onEdit={startEditing}
                onDelete={removeTier}
              />
              <TierForm
                form={form}
                editing={Boolean(editingId)}
                error={formError}
                onSubmit={handleTierSubmit}
                onChange={updateFormField}
                onCancel={cancelEditing}
              />
            </div>
          </>
        ) : (
          <>
            <section className="welcome">
              <div>
                <p className="eyebrow">ЛИЧНЫЙ КАБИНЕТ</p>
                <h1>Здравствуйте, {profile.loyaltyAccount?.name || profile.email}</h1>
                <p className="welcome-description">
                  Здесь отображаются карта, уровень, бонусный баланс и история операций.
                </p>
              </div>
              <div className="welcome-icon" aria-hidden="true">✦</div>
            </section>
            <CustomerDashboard
              profile={profile}
              token={token}
              onAccountClaimed={(loyaltyAccount) => {
                setProfile((current) => ({ ...current, loyaltyAccount }))
              }}
            />
          </>
        )}
        <ChatPanel token={token} />
      </div>
    </main>
  )
}

export default App
