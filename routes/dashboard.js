const express = require('express')
const router = express.Router()
const pool = require('../db')
const verifyToken = require('../middleware/verifyToken')

router.get('/dashboard/summary', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        SUM(amount) as revenue,
        SUM(CASE WHEN payment_method = 'cash'   THEN amount ELSE 0 END) as cash,
        SUM(CASE WHEN payment_method = 'card'   THEN amount ELSE 0 END) as card,
        SUM(CASE WHEN payment_method = 'upi'    THEN amount ELSE 0 END) as upi,
        SUM(CASE WHEN payment_method = 'online' THEN amount ELSE 0 END) as online,
        COUNT(*) as tickets_sold,
        SUM(passenger_count) as total_passengers
      FROM tickets
      WHERE status = 'paid'
    `)
    res.json(result.rows[0])
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

router.get('/dashboard/monthly', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        TO_CHAR(created_at, 'Mon-YY') as month,
        SUM(amount) as total_amount,
        COUNT(*) as total_tickets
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

module.exports = router