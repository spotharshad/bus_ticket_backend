const { Pool } = require('pg')
require('dotenv').config()

const pool = new Pool({
  host:     process.env.DB_HOST     || 'localhost',
  port:     process.env.DB_PORT     || 5432,
  user:     process.env.DB_USER     || 'postgres',
  password: process.env.DB_PASSWORD || 'root123',
  database: process.env.DB_NAME     || 'dmrc-demo',
})

pool.connect((err) => {
  if (err) {
    console.error('❌ PostgreSQL connection failed:', err.message)
  } else {
    console.log('✅ PostgreSQL connected!')
  }
})

module.exports = pool