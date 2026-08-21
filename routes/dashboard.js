const express = require('express')
const router = express.Router()
const pool = require('../db')
const verifyToken = require('../middleware/verifytocken')

// GET /api/dashboard/year
router.get('/dashboard/year', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        EXTRACT(YEAR FROM created_at)::text as month,
        SUM(amount) as total_amount,
        COUNT(*) as total_tickets
      FROM tickets
      WHERE status = 'paid'
      GROUP BY EXTRACT(YEAR FROM created_at)
      ORDER BY EXTRACT(YEAR FROM created_at)
    `)
    res.json(result.rows)
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

module.exports = router