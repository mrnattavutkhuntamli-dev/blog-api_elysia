import { swagger } from '@elysiajs/swagger'

export const swaggerPlugin = swagger({
  path: '/swagger',
  documentation: {
    info: {
      title: 'Blog API',
      version: '1.0.0',
      description:
        'REST API for Blog system — Auth, Articles, Comments, Tags, Categories, Media',
    },
    tags: [
      { name: 'Auth', description: 'Authentication & Users' },
      {
        name: 'Articles',
        description:
          'Article CRUD, publishing, cover image, and featured random carousel',
      },
      { name: 'Comments', description: 'Nested comments + moderation' },
      { name: 'Tags', description: 'Article tags (M:N)' },
      { name: 'Categories', description: 'Categories with hierarchy' },
      { name: 'Media', description: 'ImageKit upload authentication' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
  },
})