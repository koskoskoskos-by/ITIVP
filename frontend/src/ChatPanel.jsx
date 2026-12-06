import { useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'

const SOCKET_URL = import.meta.env.VITE_CHAT_URL || 'http://localhost:3001'

function ChatPanel({ token }) {
  const [socket, setSocket] = useState(null)
  const [userId, setUserId] = useState('')
  const [users, setUsers] = useState([])
  const [onlineUsers, setOnlineUsers] = useState([])
  const [selectedUserId, setSelectedUserId] = useState('')
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [status, setStatus] = useState('disconnected')
  const [error, setError] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [unread, setUnread] = useState({})
  const selectedUserRef = useRef('')
  const userIdRef = useRef('')
  const messageListRef = useRef(null)

  useEffect(() => {
    if (!token) {
      setSocket(null)
      setUserId('')
      userIdRef.current = ''
      setUsers([])
      setOnlineUsers([])
      setSelectedUserId('')
      selectedUserRef.current = ''
      setMessages([])
      setUnread({})
      setStatus('disconnected')
      return undefined
    }

    const chatSocket = io(SOCKET_URL, { auth: { token } })
    setSocket(chatSocket)
    setStatus('connecting')
    setError('')

    chatSocket.on('connect', () => {
      setStatus('connected')
      setError('')
      chatSocket.emit('chat:users', (result) => {
        if (result?.error) {
          setError(result.error)
          return
        }
        userIdRef.current = result.userId
        setUserId(result.userId)
        setUsers(result.users)
        setOnlineUsers(result.onlineUsers)
      })
    })
    chatSocket.on('disconnect', () => {
      setStatus('disconnected')
      setIsSending(false)
    })
    chatSocket.on('connect_error', (connectionError) => {
      setStatus('disconnected')
      setError(connectionError.message || 'Не удалось подключиться к чату')
    })
    chatSocket.on('presence:update', setOnlineUsers)
    chatSocket.on('chat:error', (chatError) => setError(chatError.message))
    chatSocket.on('private:message', (message) => {
      const peerId = message.senderId === userIdRef.current
        ? message.recipientId
        : message.senderId
      if (peerId === selectedUserRef.current) {
        setMessages((currentMessages) => (
          currentMessages.some((item) => item.id === message.id)
            ? currentMessages
            : [...currentMessages, message]
        ))
      } else if (message.senderId !== userIdRef.current) {
        setUnread((currentUnread) => ({
          ...currentUnread,
          [message.senderId]: (currentUnread[message.senderId] || 0) + 1,
        }))
      }
    })

    return () => {
      chatSocket.disconnect()
      setSocket(null)
    }
  }, [token])

  useEffect(() => {
    if (!socket || !selectedUserId || !socket.connected) {
      setMessages([])
      return undefined
    }

    selectedUserRef.current = selectedUserId
    setMessages([])
    setUnread((currentUnread) => ({ ...currentUnread, [selectedUserId]: 0 }))
    socket.emit('chat:history', selectedUserId, (result) => {
      if (selectedUserRef.current !== selectedUserId) return
      if (result?.error) {
        setError(result.error)
        return
      }
      setMessages((currentMessages) => {
        const messagesById = new Map(
          [...result.messages, ...currentMessages].map((message) => [message.id, message]),
        )
        return Array.from(messagesById.values()).sort(
          (first, second) => new Date(first.createdAt) - new Date(second.createdAt),
        )
      })
      setError('')
    })

    return undefined
  }, [socket, selectedUserId, status])

  useEffect(() => {
    if (messageListRef.current) {
      messageListRef.current.scrollTop = messageListRef.current.scrollHeight
    }
  }, [messages])

  function selectUser(id) {
    selectedUserRef.current = id
    setSelectedUserId(id)
  }

  function sendMessage(event) {
    event.preventDefault()
    const content = draft.trim()
    if (!socket?.connected || !selectedUserId || !content || isSending) return

    setIsSending(true)
    setError('')
    socket.emit('private:send', { recipientId: selectedUserId, content }, (result) => {
      setIsSending(false)
      if (result?.error) {
        setError(result.error)
        return
      }
      setDraft('')
    })
  }

  return (
    <section className="panel chat-panel" aria-label="Чат поддержки">
      <div className="panel-heading chat-heading">
        <div>
          <h2>Чат поддержки</h2>
          <p>Свяжитесь с поддержкой или покупателями</p>
        </div>
        <div className="chat-heading-actions">
          <span className={`chat-connection chat-connection-${status}`}>
            <span className="status-dot" />
            {status === 'connected' ? 'В сети' : status === 'connecting' ? 'Подключение…' : 'Не в сети'}
          </span>
        </div>
      </div>

      {!token ? (
        <p className="chat-empty-contacts">Войдите в аккаунт, чтобы открыть чат.</p>
      ) : (
        <div className="chat-layout">
          <aside className="chat-contacts" aria-label="Список пользователей">
            {users.length === 0 ? (
              <p className="chat-empty-contacts">
                {status === 'connected' ? 'Пока нет доступных собеседников.' : 'Загружаем список собеседников…'}
              </p>
            ) : users.map((user) => (
              <button
                className={`chat-contact${selectedUserId === user.id ? ' chat-contact-selected' : ''}`}
                key={user.id}
                type="button"
                onClick={() => selectUser(user.id)}
              >
                <span className={`contact-avatar${onlineUsers.includes(user.id) ? ' contact-avatar-online' : ''}`}>
                  {user.email.charAt(0).toUpperCase()}
                </span>
                <span className="contact-details">
                  <strong>{user.email}</strong>
                  <span>{onlineUsers.includes(user.id) ? 'В сети' : 'Не в сети'}</span>
                </span>
                {unread[user.id] > 0 && (
                  <span className="chat-unread">{unread[user.id]}</span>
                )}
              </button>
            ))}
          </aside>

          <div className="chat-conversation">
            {selectedUserId ? (
              <>
                <div className="chat-messages" ref={messageListRef} aria-live="polite">
                  {messages.length === 0 ? (
                    <p className="chat-no-messages">История пуста. Напишите первое сообщение.</p>
                  ) : messages.map((message) => (
                    <article
                      className={`chat-message${message.senderId === userId ? ' chat-message-own' : ''}`}
                      key={message.id}
                    >
                      <p>{message.content}</p>
                      <time dateTime={message.createdAt}>
                        {new Date(message.createdAt).toLocaleString('ru-RU', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </time>
                    </article>
                  ))}
                </div>
                <form className="chat-compose" onSubmit={sendMessage}>
                  <label className="visually-hidden" htmlFor="chat-message-input">Сообщение</label>
                  <textarea
                    id="chat-message-input"
                    maxLength={2000}
                    placeholder="Введите сообщение…"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    disabled={status !== 'connected'}
                    rows={2}
                  />
                  <button
                    className="primary-button"
                    type="submit"
                    disabled={status !== 'connected' || !draft.trim() || isSending}
                  >
                    {isSending ? 'Отправка…' : 'Отправить'}
                  </button>
                </form>
              </>
            ) : (
              <div className="chat-select-hint">Выберите пользователя, чтобы открыть личный диалог.</div>
            )}
          </div>
        </div>
      )}
      {error && <p className="chat-error" role="alert">{error}</p>}
    </section>
  )
}

export default ChatPanel
