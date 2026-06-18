const express = require('express')
const router = express.Router()
const fs = require('fs')
const path = require('path')
const auth = require('../middleware/auth')

// GET SUMMARY
router.get('/dashboard/summary', auth, (req, res) => {
  const tickets = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../data/tickets.json'))
  )

  const paid = tickets.filter(t => t.status === 'paid')

  const summary = {
    revenue:      paid.reduce((s, t) => s + t.amount, 0),
    cash:         paid.filter(t => t.payment_method === 'cash').reduce((s, t) => s + t.amount, 0),
    card:         paid.filter(t => t.payment_method === 'card').reduce((s, t) => s + t.amount, 0),
    upi:          paid.filter(t => t.payment_method === 'upi').reduce((s, t) => s + t.amount, 0),
    online:       paid.filter(t => t.payment_method === 'online').reduce((s, t) => s + t.amount, 0),
    tickets_sold: paid.length
  }

  res.json(summary)
})

// GET MONTHLY DATA
router.get('/dashboard/monthly', auth, (req, res) => {
  const tickets = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../data/tickets.json'))
  )

  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

  const monthly = months.map((month, i) => {
    const monthTickets = tickets.filter(t => {
      const d = new Date(t.created_at)
      return d.getMonth() === i && t.status === 'paid'
    })
    return {
      month: `${month}-26`,
      total_amount:  monthTickets.reduce((s, t) => s + t.amount, 0),
      total_tickets: monthTickets.length
    }
  })

  res.json(monthly)
})

module.exports = router