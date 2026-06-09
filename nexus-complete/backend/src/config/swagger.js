const swaggerJsdoc = require('swagger-jsdoc');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Nexus API',
      version: '1.0.0',
      description: 'Nexus – Investor & Entrepreneur Collaboration Platform API',
      contact: { name: 'Nexus Team' }
    },
    servers: [
      { url: '/api', description: 'API Server' }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT'
        }
      },
      schemas: {
        User: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            name: { type: 'string' },
            email: { type: 'string' },
            role: { type: 'string', enum: ['entrepreneur', 'investor'] },
            bio: { type: 'string' },
            avatarUrl: { type: 'string' }
          }
        },
        Meeting: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            title: { type: 'string' },
            startTime: { type: 'string', format: 'date-time' },
            endTime: { type: 'string', format: 'date-time' },
            status: { type: 'string', enum: ['pending','accepted','rejected','cancelled','completed'] },
            meetingType: { type: 'string', enum: ['video','in-person','phone'] }
          }
        },
        Transaction: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            type: { type: 'string', enum: ['deposit','withdraw','transfer_sent','transfer_received'] },
            amount: { type: 'number' },
            status: { type: 'string', enum: ['pending','completed','failed','cancelled'] },
            createdAt: { type: 'string', format: 'date-time' }
          }
        },
        Error: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            message: { type: 'string' }
          }
        }
      }
    },
    security: [{ bearerAuth: [] }],
    tags: [
      { name: 'Auth', description: 'Authentication & Authorization' },
      { name: 'Users', description: 'User profiles & discovery' },
      { name: 'Meetings', description: 'Meeting scheduling & calendar' },
      { name: 'Documents', description: 'Document management & e-signatures' },
      { name: 'Payments', description: 'Wallet & transactions (Stripe sandbox)' },
      { name: 'Collaborations', description: 'Investor-entrepreneur collaboration requests' },
      { name: 'Messages', description: 'Real-time messaging' }
    ]
  },
  apis: ['./src/routes/*.js']
};

module.exports = swaggerJsdoc(options);
