function TierForm({
  form,
  editing,
  error,
  onSubmit,
  onChange,
  onCancel,
}) {
  return (
    <section className="panel form-panel">
      <div className="panel-heading">
        <div>
          <h2>{editing ? 'Редактировать уровень' : 'Новый уровень'}</h2>
          <p>
            {editing
              ? 'Измените условия участия'
              : 'Добавьте новый уровень программы'}
          </p>
        </div>
        <span className="form-heading-icon" aria-hidden="true">
          {editing ? '✎' : '+'}
        </span>
      </div>

      <form className="tier-form" onSubmit={onSubmit}>
        <label htmlFor="tier-name">Название уровня</label>
        <input
          id="tier-name"
          type="text"
          placeholder="Например, Platinum"
          value={form.name}
          onChange={(event) => onChange('name', event.target.value)}
          required
          maxLength={40}
        />

        <label htmlFor="tier-threshold">Порог накопленных расходов (BYN)</label>
        <input
          id="tier-threshold"
          type="number"
          min="0"
          step="0.01"
          value={form.minSpend}
          onChange={(event) => onChange('minSpend', event.target.value)}
          required
        />

        <label htmlFor="tier-cashback">Начисление баллов с покупки (%)</label>
        <input
          id="tier-cashback"
          type="number"
          min="0"
          max="100"
          step="0.1"
          value={form.cashbackRate}
          onChange={(event) => onChange('cashbackRate', event.target.value)}
          required
        />
        <small>
          Например, при ставке 3% с покупки на 100 BYN начисляется 3 балла.
        </small>

        <label htmlFor="tier-redemption">
          Максимальная оплата покупки баллами (%)
        </label>
        <input
          id="tier-redemption"
          type="number"
          min="0"
          max="100"
          step="1"
          value={form.maxRedemptionPercent}
          onChange={(event) =>
            onChange('maxRedemptionPercent', event.target.value)
          }
          required
        />

        {error && <p className="form-error" role="alert">{error}</p>}

        <label className="toggle-row">
          <input
            type="checkbox"
            checked={form.active}
            onChange={(event) => onChange('active', event.target.checked)}
          />
          <span className="toggle-control" aria-hidden="true" />
          <span>Уровень активен</span>
        </label>

        <button className="primary-button" type="submit">
          <span aria-hidden="true">{editing ? '✓' : '+'}</span>
          {editing ? 'Сохранить изменения' : 'Добавить уровень'}
        </button>
        {editing && (
          <button
            className="secondary-button"
            type="button"
            onClick={onCancel}
          >
            Отменить редактирование
          </button>
        )}
      </form>
    </section>
  )
}

export default TierForm
