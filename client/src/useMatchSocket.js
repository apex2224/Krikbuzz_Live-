import { useEffect, useRef, useState } from 'react'

function storedSequence(matchId) {
  const value = localStorage.getItem(`krikbuzz_match_seq_${matchId}`)
  return Number(value) || 0
}

function mergeBalls(current, incoming) {
  const bySequence = new Map(current.map((ball) => [ball.seq, ball]))
  incoming.forEach((ball) => {
    if (!bySequence.has(ball.seq)) bySequence.set(ball.seq, ball)
  })
  return [...bySequence.values()].sort((a, b) => a.seq - b.seq)
}

export function useMatchSocket(matchId, enabled = true) {
  const [ballState, setBallState] = useState({ matchId, balls: [] })
  const [chatMessages, setChatMessages] = useState([])
  const [status, setStatus] = useState('connecting')
  const lastSequenceRef = useRef(storedSequence(matchId))
  const reconnectTimerRef = useRef(null)

  useEffect(() => {
    if (!enabled) return undefined

    let disposed = false
    let socket
    lastSequenceRef.current = storedSequence(matchId)

    function connect() {
      if (disposed) return

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const host = window.location.hostname === 'localhost'
        ? `${window.location.hostname}:3000`
        : window.location.host
      socket = new WebSocket(
        `${protocol}//${host}/ws?matchId=${matchId}&since=${lastSequenceRef.current}`,
      )
      setStatus('connecting')

      socket.addEventListener('open', () => {
        if (!disposed) setStatus('live')
      })

      socket.addEventListener('message', (event) => {
        const message = JSON.parse(event.data)
        if (message.type === 'chat') {
          setChatMessages((current) => (
            current.some((m) => m.id === message.id) ? current : [...current, message]
          ))
          return
        }
        if (message.type !== 'ball' || message.seq <= lastSequenceRef.current) return

        lastSequenceRef.current = message.seq
        localStorage.setItem(`krikbuzz_match_seq_${matchId}`, String(message.seq))
        setBallState((current) => ({
          matchId,
          balls: mergeBalls(
            current.matchId === matchId ? current.balls : [],
            [message],
          ),
        }))
      })

      socket.addEventListener('close', () => {
        if (disposed) return
        setStatus('reconnecting')
        reconnectTimerRef.current = window.setTimeout(connect, 700)
      })

      socket.addEventListener('error', () => {
        socket.close()
      })
    }

    connect()

    return () => {
      disposed = true
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current)
      socket?.close()
    }
  }, [matchId, enabled])

  return {
    balls: ballState.matchId === matchId ? ballState.balls : [],
    chatMessages,
    status,
  }
}
