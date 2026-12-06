import { useEffect, useState } from 'react'
import { createCustomer, registerPurchase, searchCustomers } from './api.js'

function CustomerSearch({ token }) {
  const [query, setQuery] = useState('')
  const [customers, setCustomers] = useState([])
  const [selectedCustomer, setSelectedCustomer] = useState(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [cardNumber, setCardNumber] = useState('')
  const [purchaseAmount, setPurchaseAmount] = useState('')
  const [bonusesToSpend, setBonusesToSpend] = useState('0')
  const [purchaseReceiptId, setPurchaseReceiptId] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false)
  const [isSavingPurchase, setIsSavingPurchase] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const timerId = window.setTimeout(async () => {
      setIsLoading(true)
      setError('')
      try {
        const result = await searchCustomers(query.trim(), token, controller.signal)
        setCustomers(result)
        setSelectedCustomer((current) => current
          ? result.find((item) => (item._id || item.id) === (current._id || current.id)) || current
          : null)
      } catch (requestError) {
        if (requestError.name !== 'AbortError') {
          setCustomers([])
          setError(requestError.message)
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false)
      }
    }, 250)

    return () => {
      window.clearTimeout(timerId)
      controller.abort()
    }
  }, [query, token])

  async function addCustomer(event) {
    event.preventDefault()
    setError('')
    setStatus('')
    setIsCreatingCustomer(true)
    try {
      const customer = await createCustomer({ name, phone, cardNumber }, token)
      setCustomers((current) => [customer, ...current])
      setSelectedCustomer(customer)
      setPurchaseReceiptId('')
      setName('')
      setPhone('')
      setCardNumber('')
      setStatus(`Карта клиента ${customer.name} создана.`)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsCreatingCustomer(false)
    }
  }

  async function submitPurchase(event) {
    event.preventDefault()
    if (!selectedCustomer) {
      setError('Сначала выберите клиента из результатов поиска.')
      return
    }
    setError('')
    setStatus('')
    setIsSavingPurchase(true)
    const receiptId = purchaseReceiptId || window.crypto.randomUUID()
    setPurchaseReceiptId(receiptId)
    try {
      const result = await registerPurchase(
        selectedCustomer._id || selectedCustomer.id,
        {
          receiptId,
          amount: Number(purchaseAmount),
          bonusesToSpend: Number(bonusesToSpend),
        },
        token,
      )
      setSelectedCustomer(result.customer)
      setCustomers((current) => current.map((customer) =>
        (customer._id || customer.id) === (result.customer._id || result.customer.id)
          ? result.customer
          : customer))
      setPurchaseAmount('')
      setBonusesToSpend('0')
      setPurchaseReceiptId('')
      setStatus(
        `Покупка сохранена. Начислено ${result.purchase.bonusesEarned} бонусов; ` +
        `списано ${result.purchase.bonusesSpent}. Применён уровень ${result.applicableTier}.`,
      )
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsSavingPurchase(false)
    }
  }

  function chooseCustomer(customer) {
    setSelectedCustomer(customer)
    setPurchaseReceiptId('')
    setError('')
    setStatus('')
  }

  return (
    <section className="panel customer-search-panel">
      <div className="panel-heading">
        <div>
          <h2>Клиенты и покупки</h2>
          <p>Найдите или создайте карту, затем внесите покупку и списание баллов.</p>
        </div>
        {selectedCustomer && (
          <button
            className="secondary-button customer-sign-out"
            type="button"
            onClick={() => {
              setSelectedCustomer(null)
              setPurchaseReceiptId('')
            }}
          >
            Снять выбор
          </button>
        )}
      </div>

      <label className="customer-query">
        <span className="visually-hidden">Поиск клиентов</span>
        <input
          type="search"
          placeholder="Поиск по имени, телефону, карте или уровню"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>

      {isLoading && <p className="customer-search-status" role="status">Загружаем клиентов…</p>}
      {error && <p className="customer-search-error" role="alert">{error}</p>}
      {status && <p className="customer-search-status" role="status">{status}</p>}

      <div className="admin-customer-grid">
        <section className="admin-subpanel">
          <h3>Карточки клиентов</h3>
          {customers.length === 0 && !isLoading ? (
            <p className="customer-search-status">Клиенты не найдены.</p>
          ) : (
            <div className="customer-results" aria-live="polite">
              {customers.map((customer) => {
                const customerId = customer._id || customer.id
                const selected = (selectedCustomer?._id || selectedCustomer?.id) === customerId
                return (
                  <button
                    className={`customer-result customer-result-button${selected ? ' customer-result-selected' : ''}`}
                    key={customerId}
                    type="button"
                    onClick={() => chooseCustomer(customer)}
                  >
                    <span>
                      <strong>{customer.name}</strong>
                      <span>{customer.phone} · карта {customer.cardNumber}</span>
                    </span>
                    <span className="customer-result-tier">
                      {customer.tier} · {customer.bonusBalance} баллов
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </section>

        <div className="admin-forms-column">
          <section className="admin-subpanel">
            <h3>Создать карту</h3>
            <form className="admin-form" onSubmit={addCustomer}>
              <label htmlFor="new-customer-name">Имя</label>
              <input id="new-customer-name" value={name} onChange={(event) => setName(event.target.value)} maxLength="80" required />
              <label htmlFor="new-customer-phone">Телефон (+375…)</label>
              <input id="new-customer-phone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} required />
              <label htmlFor="new-customer-card">Номер карты (4 цифры)</label>
              <input id="new-customer-card" inputMode="numeric" pattern="[0-9]{4}" maxLength="4" value={cardNumber} onChange={(event) => setCardNumber(event.target.value)} required />
              <button className="primary-button" type="submit" disabled={isCreatingCustomer}>
                {isCreatingCustomer ? 'Создаём…' : 'Создать карту'}
              </button>
            </form>
          </section>

          <section className="admin-subpanel">
            <h3>Зарегистрировать покупку</h3>
            {selectedCustomer ? (
              <>
                <p className="selected-customer-caption">
                  {selectedCustomer.name}, карта {selectedCustomer.cardNumber}, баланс {selectedCustomer.bonusBalance} баллов
                </p>
                <form className="admin-form" onSubmit={submitPurchase}>
                  <label htmlFor="purchase-amount">Сумма покупки (BYN)</label>
                  <input id="purchase-amount" type="number" min="0.01" step="0.01" value={purchaseAmount} onChange={(event) => setPurchaseAmount(event.target.value)} required />
                  <label htmlFor="purchase-bonuses">Списать баллов (1 балл = 1 BYN)</label>
                  <input id="purchase-bonuses" type="number" min="0" step="1" value={bonusesToSpend} onChange={(event) => setBonusesToSpend(event.target.value)} required />
                  <button className="primary-button" type="submit" disabled={isSavingPurchase}>
                    {isSavingPurchase ? 'Сохраняем…' : 'Сохранить покупку'}
                  </button>
                </form>
              </>
            ) : (
              <p className="customer-search-status">Выберите клиента, чтобы записать покупку.</p>
            )}
          </section>
        </div>
      </div>
    </section>
  )
}

export default CustomerSearch
