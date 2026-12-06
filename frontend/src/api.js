async function request(path, options = {}) {
  const response = await fetch(`${import.meta.env.VITE_API_URL || ''}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })
  const responseBody = await response.json().catch(() => null)

  if (!response.ok) {
    throw new Error(responseBody?.error || `Ошибка запроса: ${response.status}`)
  }

  return responseBody
}

export function login(email, password) {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
}

export function register(email, password) {
  return request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
}

export function getProfile(token) {
  return request('/profile', {
    headers: { Authorization: `Bearer ${token}` },
  })
}

export function getTiers() {
  return request('/tiers')
}

export function createTier(tier, token) {
  return request('/tiers', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(tier),
  })
}

export function updateTier(id, tier, token) {
  return request(`/tiers/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(tier),
  })
}

export function deleteTier(id, token) {
  return request(`/tiers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
}

export function searchCustomers(query, token, signal) {
  const parameters = new URLSearchParams({ search: query })

  return request(`/customers?${parameters}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  })
}

export function createCustomer(customer, token) {
  return request('/customers', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(customer),
  })
}

export function claimCustomerCard(claim, token) {
  return request('/customers/claim', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(claim),
  })
}

export function registerPurchase(customerId, purchase, token) {
  return request(`/customers/${encodeURIComponent(customerId)}/purchases`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(purchase),
  })
}

