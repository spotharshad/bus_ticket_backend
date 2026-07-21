const express = require('express')
const router = express.Router()
const pool = require('../db')
const verifyToken = require('../middleware/verifyToken')

router.get('/tickets/recent', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM tickets ORDER BY created_at DESC LIMIT 10'
    )
    res.json(result.rows)
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})


router.post('/tickets', verifyToken, async (req, res) => {
  const { ticket_no, route, from_station, to_station, amount, payment_method, status, passenger_count } = req.body
  try {
    const result = await pool.query(
      `INSERT INTO tickets
        (ticket_no, route, from_station, to_station, amount, payment_method, status, passenger_count)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [ticket_no, route, from_station, to_station, amount, payment_method, status || 'paid', passenger_count || 1]
    )
    res.json({ message: 'Ticket added', ticket: result.rows[0] })
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

module.exports = router