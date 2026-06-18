const express = require('express')
const cors = require('cors')
const jwt = require('jsonwebtoken')
const fs = require('fs')
const path = require('path')
require('dotenv').config()
const pool    = require('./db')
const app = express()
const SECRET = process.env.JWT_SECRET || 'delhi_metro_hht_secret_key_2026'

app.use(cors())
app.use(express.json())

// ── VERIFY TOKEN MIDDLEWARE ───────────────────────
const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' })
  }
  const token = authHeader.split(' ')[1]
  try {
    req.user = jwt.verify(token, SECRET)
    next()
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' })
  }
}

// // ── AUTH ──────────────────────────────────────────
// app.post('/api/login', (req, res) => {
//   const { username, password } = req.body
//   const users = JSON.parse(
//     fs.readFileSync(path.join(__dirname, 'data/users.json'))
//   )
//   const user = users.find(
//     u => u.username === username && u.password === password
//   )
//   if (!user) {
//     return res.status(401).json({ error: 'Invalid username or password' })
//   }
//   const token = jwt.sign(
//     { id: user.id, username: user.username },
//     SECRET,
//     { expiresIn: '8h' }
//   )
//   res.json({ token, username: user.username })
// })

// ── HELPER - TOP STATIONS ─────────────────────────
function getTopStations(tickets) {
  const stationMap = {}
  tickets.forEach(t => {
    const station = t.from_station
    if (!stationMap[station]) {
      stationMap[station] = { name: station, tickets: 0, revenue: 0 }
    }
    stationMap[station].tickets++
    stationMap[station].revenue += t.amount
  })
  return Object.values(stationMap)
    .sort((a, b) => b.tickets - a.tickets)
    .slice(0, 5)
}

// ── DASHBOARD SUMMARY ─────────────────────────────
app.get('/api/dashboard/summary', verifyToken, (req, res) => {
  const tickets = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'data/tickets.json'))
  )

  const paid    = tickets.filter(t => t.status === 'paid')
  const pending = tickets.filter(t => t.status === 'pending')
  const failed  = tickets.filter(t => t.status === 'failed')

  res.json({
    revenue:          paid.reduce((s, t) => s + t.amount, 0),
    cash:             paid.filter(t => t.payment_method === 'cash').reduce((s, t) => s + t.amount, 0),
    card:             paid.filter(t => t.payment_method === 'card').reduce((s, t) => s + t.amount, 0),
    upi:              paid.filter(t => t.payment_method === 'upi').reduce((s, t) => s + t.amount, 0),
    online:           paid.filter(t => t.payment_method === 'online').reduce((s, t) => s + t.amount, 0),
    tickets_sold:     paid.length,
    tickets_pending:  pending.length,
    tickets_failed:   failed.length,
    tickets_total:    tickets.length,
    total_passengers: paid.reduce((s, t) => s + (t.passenger_count || 1), 0),
    top_stations:     getTopStations(paid),
    last_updated:     new Date().toISOString().split('T')[0]
  })
})

// ── MONTHLY CHART DATA ────────────────────────────
app.get('/api/dashboard/monthly', verifyToken, (req, res) => {
  const tickets = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'data/tickets.json'))
  )
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
  const monthly = months.map((month, i) => {
    const monthTickets = tickets.filter(t => {
      const d = new Date(t.created_at)
      return d.getMonth() === i && t.status === 'paid'
    })
    return {
      month:         `${month}-26`,
      total_amount:  monthTickets.reduce((s, t) => s + t.amount, 0),
      total_tickets: monthTickets.length
    }
  })
  res.json(monthly)
})

// ── RECENT TICKETS ────────────────────────────────
app.get('/api/tickets/recent', verifyToken, (req, res) => {
  const tickets = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'data/tickets.json'))
  )
  res.json(tickets.slice(-10).reverse())
})

// ── ADD NEW TICKET ────────────────────────────────
app.post('/api/tickets', verifyToken, (req, res) => {
  const ticketsPath = path.join(__dirname, 'data/tickets.json')
  const tickets = JSON.parse(fs.readFileSync(ticketsPath))
  const newTicket = {
    id: `T${String(tickets.length + 1).padStart(3, '0')}`,
    ...req.body,
    created_at: new Date().toISOString().split('T')[0]
  }
  tickets.push(newTicket)
  fs.writeFileSync(ticketsPath, JSON.stringify(tickets, null, 2))
  res.json({ message: 'Ticket added', ticket: newTicket })
})

// ── STATIONS ──────────────────────────────────────
app.get('/api/stations', verifyToken, (req, res) => {
  const stations = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'data/stations.json'))
  )
  res.json(stations)
})

// ── LOGIN ─────────────────────────────────────────
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body
  try {
    const result = await pool.query(
      'SELECT * FROM users WHERE username = $1 AND password = $2',
      [username, password]
    )
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid username or password' })
    }
    const user  = result.rows[0]
    const token = jwt.sign(
      { id: user.id, username: user.username },
      SECRET,
      { expiresIn: '8h' }
    )
    res.json({ token, username: user.username })
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})


// ── START SERVER ──────────────────────────────────
const PORT = process.env.PORT || 5000
app.listen(PORT, () => {
  console.log(`✅ Server running on http://localhost:${PORT}`)
})