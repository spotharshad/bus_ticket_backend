const express = require('express')
const router = express.Router()
const jwt = require('jsonwebtoken')
const fs = require('fs')
const path = require('path')
require('dotenv').config()

router.post('/login', (req, res) => {
  const { username, password } = req.body

  const users = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../data/users.json'))
  )

  const user = users.find(
    u => u.username === username && u.password === password
  )

  if (!user) {
    return res.status(401).json({ error: 'Invalid username or password' })
  }

  const token = jwt.sign(
    { id: user.id, username: user.username },
    process.env.JWT_SECRET || 'secret123',
    { expiresIn: '8h' }
  )

  res.json({ token, username: user.username })
})

module.exports = router