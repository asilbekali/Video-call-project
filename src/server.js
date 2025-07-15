const server = require('./app')


server.listen(3000, '0.0.0.0', () => {
  console.log('http://localhost:3000')
})