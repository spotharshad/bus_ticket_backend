const express = require('express')
const cors = require('cors')
const jwt = require('jsonwebtoken')
require('dotenv').config()
const pool = require('./db')
const ExcelJS = require('exceljs')

const app = express()
const SECRET = process.env.JWT_SECRET || 'delhi_metro_hht_secret_key_2026'

app.use(cors())
app.use(express.json())

const dashboardRoutes = require('./routes/dashboard')
app.use('/api', dashboardRoutes)
app.use(cors())
app.use(express.json())

// ── VERIFY TOKEN ──────────────────────────────────
const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization
  const queryToken = req.query.token
  const token = authHeader?.startsWith('Bearer ') ? authHeader.split(' ')[1] : queryToken

  if (!token) {
    return res.status(401).json({ error: 'No token provided' })
  }
  try {
    req.user = jwt.verify(token, SECRET)
    next()
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' })
  }
}

// ════════════════════════════════════════
// AUTH APIs
// ════════════════════════════════════════

// POST /api/login
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body
  console.log({ username, password });

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' })
  }

  try {
    const result = await pool.query(
      'SELECT * FROM users WHERE username = $1 AND password = $2',
      [username, password]
    )
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid username or password' })
    }
    const user = result.rows[0]
    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      SECRET,
      { expiresIn: '8h' }
    )
    res.json({
      token,
      username: user.username,
      role: user.role,
      name: user.name,
      expiresIn: '8h'
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})
app.post('/api/register', async (req, res) => {
  const { username, password, name } = req.body;

  try {
    // Validate input
    if (!username || !password || !name) {
      return res.status(400).json({
        error: 'Username, password and name are required'
      });
    }

    // Check if username already exists
    const existingUser = await pool.query(
      'SELECT * FROM users WHERE username = $1',
      [username]
    );

    if (existingUser.rows.length > 0) {
      return res.status(409).json({
        error: 'Username already exists'
      });
    }

    // Insert new user
    const result = await pool.query(
      `INSERT INTO users (username, password, role, name)
       VALUES ($1, $2, $3, $4)
       RETURNING id, username, role, name, created_at`,
      [username, password, 'operator', name]
    );

    res.status(201).json({
      message: 'User registered successfully',
      user: result.rows[0]
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: 'Server error'
    });
  }
});

// GET /api/me
app.get('/api/me', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, username, role, name FROM users WHERE id = $1',
      [req.user.id]
    )
    res.json(result.rows[0])
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// ════════════════════════════════════════
// DASHBOARD APIs
// ════════════════════════════════════════

// GET /api/dashboard/summary
app.get('/api/dashboard/summary', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        COALESCE(SUM(amount), 0)                                                        as revenue,
        COALESCE(SUM(CASE WHEN payment_method = 'cash'   THEN amount ELSE 0 END), 0)   as cash,
        COALESCE(SUM(CASE WHEN payment_method = 'card'   THEN amount ELSE 0 END), 0)   as card,
        COALESCE(SUM(CASE WHEN payment_method = 'upi'    THEN amount ELSE 0 END), 0)   as upi,
        COALESCE(SUM(CASE WHEN payment_method = 'online' THEN amount ELSE 0 END), 0)   as online,
        COUNT(*)                                                                         as tickets_sold,
        COALESCE(SUM(passenger_count), 0)                                               as total_passengers
      FROM tickets
      WHERE status = 'paid'
    `)

    const pending = await pool.query(`SELECT COUNT(*) as count FROM tickets WHERE status = 'pending'`)
    const failed = await pool.query(`SELECT COUNT(*) as count FROM tickets WHERE status = 'failed'`)
    const total = await pool.query(`SELECT COUNT(*) as count FROM tickets`)

    res.json({
      ...result.rows[0],
      tickets_pending: pending.rows[0].count,
      tickets_failed: failed.rows[0].count,
      tickets_total: total.rows[0].count,
      last_updated: new Date().toISOString()
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// GET /api/dashboard/monthly
app.get('/api/dashboard/monthly', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        TO_CHAR(created_at, 'Mon-YY') as month,
        SUM(amount)                    as total_amount,
        COUNT(*)                       as total_tickets
      FROM tickets
      WHERE status = 'paid'
      GROUP BY TO_CHAR(created_at, 'Mon-YY'), DATE_TRUNC('month', created_at)
      ORDER BY DATE_TRUNC('month', created_at)
    `)
    res.json(result.rows)
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// GET /api/dashboard/today
app.get('/api/dashboard/today', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        COALESCE(SUM(amount), 0) as revenue,
        COUNT(*) as tickets_sold
      FROM tickets
      WHERE status = 'paid'
      AND DATE(created_at) = CURRENT_DATE
    `)
    res.json(result.rows[0])
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// GET /api/dashboard/sales  ← NEW - daily, weekly, monthly
app.get('/api/dashboard/sales', verifyToken, async (req, res) => {
  try {
    // TODAY
    const daily = await pool.query(`
      SELECT
        COALESCE(SUM(amount), 0) as revenue,
        COUNT(*) as tickets
      FROM tickets
      WHERE status = 'paid'
      AND DATE(created_at) = CURRENT_DATE
    `)

    // THIS WEEK (last 7 days)
    const weekly = await pool.query(`
      SELECT
        COALESCE(SUM(amount), 0) as revenue,
        COUNT(*) as tickets
      FROM tickets
      WHERE status = 'paid'
      AND created_at >= NOW() - INTERVAL '7 days'
    `)

    // THIS MONTH
    const monthly = await pool.query(`
      SELECT
        COALESCE(SUM(amount), 0) as revenue,
        COUNT(*) as tickets
      FROM tickets
      WHERE status = 'paid'
      AND DATE_TRUNC('month', created_at) = DATE_TRUNC('month', CURRENT_DATE)
    `)

    // LAST 7 DAYS CHART
    const chart = await pool.query(`
      SELECT
        DATE(created_at) as date,
        COALESCE(SUM(amount), 0) as revenue,
        COUNT(*) as tickets
      FROM tickets
      WHERE status = 'paid'
      AND created_at >= NOW() - INTERVAL '7 days'
      GROUP BY DATE(created_at)
      ORDER BY date
    `)

    res.json({
      daily: daily.rows[0],
      weekly: weekly.rows[0],
      monthly: monthly.rows[0],
      chart: chart.rows
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// ════════════════════════════════════════
// TICKET APIs
// ════════════════════════════════════════

// GET /api/tickets/recent
app.get('/api/tickets/recent', verifyToken, async (req, res) => {
  try {
    const limit = req.query.limit || 10
    const result = await pool.query(
      'SELECT * FROM tickets ORDER BY created_at DESC LIMIT $1',
      [limit]
    )
    res.json(result.rows)
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// GET /api/tickets/all
app.get('/api/tickets/all', verifyToken, async (req, res) => {
  try {
    const { status, payment_method, from_date, to_date } = req.query
    let query = 'SELECT * FROM tickets WHERE 1=1'
    const params = []
    let i = 1

    if (status) {
      query += ` AND status = $${i++}`
      params.push(status)
    }
    if (payment_method) {
      query += ` AND payment_method = $${i++}`
      params.push(payment_method)
    }
    if (from_date) {
      query += ` AND DATE(created_at) >= $${i++}`
      params.push(from_date)
    }
    if (to_date) {
      query += ` AND DATE(created_at) <= $${i++}`
      params.push(to_date)
    }

    query += ' ORDER BY created_at DESC'
    const result = await pool.query(query, params)
    res.json(result.rows)
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// GET /api/tickets/daily?date=2026-06-13
app.get('/api/tickets/daily', verifyToken, async (req, res) => {
  const { date } = req.query
  const targetDate = date || new Date().toISOString().split('T')[0]
  try {
    const result = await pool.query(`
      SELECT * FROM tickets
      WHERE DATE(created_at) = $1
      ORDER BY created_at DESC
    `, [targetDate])

    const summary = await pool.query(`
      SELECT
        COALESCE(SUM(amount), 0)                                                      as revenue,
        COALESCE(SUM(CASE WHEN payment_method = 'cash'   THEN amount ELSE 0 END), 0) as cash,
        COALESCE(SUM(CASE WHEN payment_method = 'card'   THEN amount ELSE 0 END), 0) as card,
        COALESCE(SUM(CASE WHEN payment_method = 'upi'    THEN amount ELSE 0 END), 0) as upi,
        COALESCE(SUM(CASE WHEN payment_method = 'online' THEN amount ELSE 0 END), 0) as online,
        COUNT(*) as total_tickets
      FROM tickets
      WHERE DATE(created_at) = $1 AND status = 'paid'
    `, [targetDate])

    res.json({
      date: targetDate,
      summary: summary.rows[0],
      tickets: result.rows
    })
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// GET /api/tickets/hourly?date=2026-06-13
app.get('/api/tickets/hourly', verifyToken, async (req, res) => {
  const { date } = req.query
  const targetDate = date || new Date().toISOString().split('T')[0]
  try {
    const result = await pool.query(`
      SELECT
        EXTRACT(HOUR FROM created_at) as hour,
        COUNT(*)                       as total_tickets,
        COALESCE(SUM(amount), 0)       as total_revenue
      FROM tickets
      WHERE DATE(created_at) = $1 AND status = 'paid'
      GROUP BY EXTRACT(HOUR FROM created_at)
      ORDER BY hour
    `, [targetDate])
    res.json(result.rows)
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// GET /api/tickets/:id
app.get('/api/tickets/:id', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM tickets WHERE id = $1',
      [req.params.id]
    )
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Ticket not found' })
    }
    res.json(result.rows[0])
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// POST /api/tickets
app.post('/api/tickets', verifyToken, async (req, res) => {
  const {
    ticket_no, route, from_station, to_station,
    amount, payment_method, status, passenger_count
  } = req.body

  if (!ticket_no || !route || !from_station || !to_station || !amount || !payment_method) {
    return res.status(400).json({ error: 'Missing required fields' })
  }

  try {
    const result = await pool.query(`
      INSERT INTO tickets
        (ticket_no, route, from_station, to_station, amount, payment_method, status, passenger_count)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      RETURNING *
    `, [ticket_no, route, from_station, to_station, amount, payment_method, status || 'paid', passenger_count || 1])
    res.status(201).json({ message: 'Ticket created', ticket: result.rows[0] })
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: 'Ticket number already exists' })
    }
    res.status(500).json({ error: 'Server error' })
  }
})

// PUT /api/tickets/:id
app.put('/api/tickets/:id', verifyToken, async (req, res) => {
  const { status, payment_method, amount } = req.body
  try {
    const result = await pool.query(`
      UPDATE tickets
      SET status         = COALESCE($1, status),
          payment_method = COALESCE($2, payment_method),
          amount         = COALESCE($3, amount)
      WHERE id = $4
      RETURNING *
    `, [status, payment_method, amount, req.params.id])
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Ticket not found' })
    }
    res.json({ message: 'Ticket updated', ticket: result.rows[0] })
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// DELETE /api/tickets/:id
app.delete('/api/tickets/:id', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM tickets WHERE id = $1 RETURNING *',
      [req.params.id]
    )
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Ticket not found' })
    }
    res.json({ message: 'Ticket deleted' })
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// ════════════════════════════════════════
// STATION APIs
// ════════════════════════════════════════

// GET /api/stations
app.get('/api/stations', verifyToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM stations ORDER BY name')
    res.json(result.rows)
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// GET /api/stations/:id/summary
app.get('/api/stations/:id/summary', verifyToken, async (req, res) => {
  try {
    const station = await pool.query(
      'SELECT * FROM stations WHERE id = $1',
      [req.params.id]
    )
    if (station.rows.length === 0) {
      return res.status(404).json({ error: 'Station not found' })
    }
    const stationName = station.rows[0].name
    const summary = await pool.query(`
      SELECT
        COUNT(*)                 as total_tickets,
        COALESCE(SUM(amount), 0) as total_revenue
      FROM tickets
      WHERE (from_station = $1 OR to_station = $1)
      AND status = 'paid'
    `, [stationName])
    res.json({ station: station.rows[0], summary: summary.rows[0] })
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// POST /api/stations
app.post('/api/stations', verifyToken, async (req, res) => {
  const { name, route, zone } = req.body
  if (!name) return res.status(400).json({ error: 'Station name required' })
  try {
    const result = await pool.query(
      'INSERT INTO stations (name, route, zone) VALUES ($1,$2,$3) RETURNING *',
      [name, route, zone]
    )
    res.status(201).json({ message: 'Station added', station: result.rows[0] })
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// ════════════════════════════════════════
// PENALTY APIs
// ════════════════════════════════════════

// GET /api/penalties
app.get('/api/penalties', verifyToken, async (req, res) => {
  try {
    const { status } = req.query
    let query = 'SELECT * FROM penalties'
    const params = []

    if (status) {
      query += ' WHERE status = $1'
      params.push(status)
    }

    query += ' ORDER BY created_at DESC'
    const result = await pool.query(query, params)
    res.json(result.rows)
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// GET /api/penalties/summary
app.get('/api/penalties/summary', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        COUNT(*)                                                               as total,
        COALESCE(SUM(amount), 0)                                              as total_amount,
        SUM(CASE WHEN status = 'paid'   THEN 1 ELSE 0 END)                   as paid_count,
        SUM(CASE WHEN status = 'unpaid' THEN 1 ELSE 0 END)                   as unpaid_count,
        COALESCE(SUM(CASE WHEN status = 'paid'   THEN amount ELSE 0 END), 0) as paid_amount,
        COALESCE(SUM(CASE WHEN status = 'unpaid' THEN amount ELSE 0 END), 0) as unpaid_amount
      FROM penalties
    `)
    res.json(result.rows[0])
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// POST /api/penalties
app.post('/api/penalties', verifyToken, async (req, res) => {
  const { ticket_no, passenger_name, from_station, to_station, reason, amount } = req.body
  if (!ticket_no || !from_station || !to_station || !reason || !amount) {
    return res.status(400).json({ error: 'Missing required fields' })
  }
  try {
    const result = await pool.query(`
      INSERT INTO penalties
        (ticket_no, passenger_name, from_station, to_station, reason, amount, status)
      VALUES ($1,$2,$3,$4,$5,$6,'unpaid')
      RETURNING *
    `, [ticket_no, passenger_name, from_station, to_station, reason, amount])
    res.status(201).json({ message: 'Penalty added', penalty: result.rows[0] })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// PUT /api/penalties/:id/pay
app.put('/api/penalties/:id/pay', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(`
      UPDATE penalties SET status = 'paid'
      WHERE id = $1 RETURNING *
    `, [req.params.id])
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Penalty not found' })
    }
    res.json({ message: 'Penalty marked as paid', penalty: result.rows[0] })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// DELETE /api/penalties/:id
app.delete('/api/penalties/:id', verifyToken, async (req, res) => {
  try {
    await pool.query('DELETE FROM penalties WHERE id = $1', [req.params.id])
    res.json({ message: 'Penalty deleted' })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// ════════════════════════════════════════
// USER APIs
// ════════════════════════════════════════

// GET /api/users
app.get('/api/users', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, username, role, name, created_at FROM users ORDER BY id'
    )
    res.json(result.rows)
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// POST /api/users
app.post('/api/users', verifyToken, async (req, res) => {
  const { username, password, role, name } = req.body
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' })
  }
  try {
    const result = await pool.query(
      'INSERT INTO users (username, password, role, name) VALUES ($1,$2,$3,$4) RETURNING id, username, role, name',
      [username, password, role || 'operator', name]
    )
    res.status(201).json({ message: 'User created', user: result.rows[0] })
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: 'Username already exists' })
    }
    res.status(500).json({ error: 'Server error' })
  }
})

// DELETE /api/users/:id
app.delete('/api/users/:id', verifyToken, async (req, res) => {
  try {
    await pool.query('DELETE FROM users WHERE id = $1', [req.params.id])
    res.json({ message: 'User deleted' })
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// ── START ─────────────────────────────────────────
const PORT = process.env.PORT || 5000
app.listen(PORT, () => {
  console.log(`✅ Server running on http://localhost:${PORT}`)
})

// ════════════════════════════════════════
// MONITORING APIs
// ════════════════════════════════════════

// GET /api/devices
app.get('/api/devices', verifyToken, async (req, res) => {
  try {
    // Check each device - if a ticket was generated today mark as online
    const result = await pool.query(`
      SELECT
        d.*,
        CASE
          WHEN EXISTS (
            SELECT 1 FROM tickets t
            WHERE t.from_station = d.station
            AND DATE(t.created_at) = CURRENT_DATE
          ) THEN 'online'
          ELSE d.status
        END as online_status
      FROM devices d
      ORDER BY d.device_id
    `)
    res.json(result.rows)
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// GET /api/devices/summary
app.get('/api/devices/summary', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'online' THEN 1 ELSE 0 END) as online,
        SUM(CASE WHEN status = 'offline' THEN 1 ELSE 0 END) as offline
      FROM devices
    `)
    res.json(result.rows[0])
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// PUT /api/devices/:id/status
app.put('/api/devices/:id/status', verifyToken, async (req, res) => {
  const { status } = req.body
  try {
    const result = await pool.query(`
      UPDATE devices
      SET status = $1,
          last_online_at = CASE WHEN $1 = 'online' THEN NOW() ELSE last_online_at END
      WHERE device_id = $2
      RETURNING *
    `, [status, req.params.id])
    res.json({ message: 'Device status updated', device: result.rows[0] })
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// POST /api/devices
app.post('/api/devices', verifyToken, async (req, res) => {
  const { device_id, device_name, station, equipment_type, ip_address, subnet_address, ssid } = req.body
  if (!device_id || !device_name || !station) {
    return res.status(400).json({ error: 'Missing required fields' })
  }
  try {
    const result = await pool.query(`
      INSERT INTO devices (device_id, device_name, station, equipment_type, ip_address, subnet_address, ssid)
      VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *
    `, [device_id, device_name, station, equipment_type || 'HHT', ip_address, subnet_address, ssid])
    res.status(201).json({ message: 'Device added', device: result.rows[0] })
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'Device ID already exists' })
    res.status(500).json({ error: 'Server error' })
  }
})
// GET /api/tickets/all
app.get('/api/tickets/all', verifyToken, async (req, res) => {
  try {
    const { status, payment_method, from_date, to_date, from_time, to_time, station } = req.query
    let query = 'SELECT * FROM tickets WHERE 1=1'
    const params = []
    let i = 1

    if (status) {
      query += ` AND status = $${i++}`
      params.push(status)
    }
    if (payment_method) {
      query += ` AND payment_method = $${i++}`
      params.push(payment_method)
    }
    if (from_date) {
      query += ` AND DATE(created_at) >= $${i++}`
      params.push(from_date)
    }
    if (to_date) {
      query += ` AND DATE(created_at) <= $${i++}`
      params.push(to_date)
    }
    if (from_time) {
      query += ` AND created_at::time >= $${i++}`
      params.push(from_time) // e.g. '09:00'
    }
    if (to_time) {
      query += ` AND created_at::time <= $${i++}`
      params.push(to_time) // e.g. '18:00'
    }
    if (station) {
      query += ` AND (from_station = $${i} OR to_station = $${i})`
      params.push(station)
      i++
    }

    query += ' ORDER BY created_at DESC'
    const result = await pool.query(query, params)
    res.json(result.rows)
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// GET /api/tickets/export?format=csv|xlsx&...same filters as /api/tickets/all
app.get('/api/tickets/export', verifyToken, async (req, res) => {
  try {
    const { status, payment_method, from_date, to_date, from_time, to_time, station, format } = req.query
    let query = 'SELECT * FROM tickets WHERE 1=1'
    const params = []
    let i = 1

    if (status) { query += ` AND status = $${i++}`; params.push(status) }
    if (payment_method) { query += ` AND payment_method = $${i++}`; params.push(payment_method) }
    if (from_date) { query += ` AND DATE(created_at) >= $${i++}`; params.push(from_date) }
    if (to_date) { query += ` AND DATE(created_at) <= $${i++}`; params.push(to_date) }
    if (from_time) { query += ` AND created_at::time >= $${i++}`; params.push(from_time) }
    if (to_time) { query += ` AND created_at::time <= $${i++}`; params.push(to_time) }
    if (station) {
      query += ` AND (from_station = $${i} OR to_station = $${i})`
      params.push(station)
      i++
    }

    query += ' ORDER BY created_at DESC'
    const result = await pool.query(query, params)
    const rows = result.rows

    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('Tickets')

    sheet.columns = [
      { header: 'Ticket No', key: 'ticket_no', width: 15 },
      { header: 'Route', key: 'route', width: 15 },
      { header: 'From Station', key: 'from_station', width: 20 },
      { header: 'To Station', key: 'to_station', width: 20 },
      { header: 'Amount (₹)', key: 'amount', width: 12 },
      { header: 'Payment Method', key: 'payment_method', width: 15 },
      { header: 'Status', key: 'status', width: 10 },
      { header: 'Passengers', key: 'passenger_count', width: 12 },
      { header: 'Created At', key: 'created_at', width: 22 },
    ]
    rows.forEach(r => sheet.addRow(r))
    sheet.getRow(1).font = { bold: true }

    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv')
      res.setHeader('Content-Disposition', 'attachment; filename=tickets_export.csv')
      await workbook.csv.write(res)
      res.end()
    } else {
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      res.setHeader('Content-Disposition', 'attachment; filename=tickets_export.xlsx')
      await workbook.xlsx.write(res)
      res.end()
    }
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})
// GET /api/user-groups
app.get('/api/user-groups', verifyToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM user_groups ORDER BY id')
    res.json(result.rows)
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// POST /api/user-groups
app.post('/api/user-groups', verifyToken, async (req, res) => {
  const { group_name, description } = req.body
  if (!group_name) return res.status(400).json({ error: 'Group name required' })
  try {
    const result = await pool.query(
      'INSERT INTO user_groups (group_name, description) VALUES ($1,$2) RETURNING *',
      [group_name, description]
    )
    res.status(201).json({ message: 'Group created', group: result.rows[0] })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// DELETE /api/user-groups/:id
app.delete('/api/user-groups/:id', verifyToken, async (req, res) => {
  try {
    await pool.query('DELETE FROM user_groups WHERE id = $1', [req.params.id])
    res.json({ message: 'Group deleted' })
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})