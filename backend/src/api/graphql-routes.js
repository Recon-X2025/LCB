/**
 * GraphQL API Routes
 * Phase 90: GraphQL API Layer
 */

import { getGraphQLEndpoint } from './graphql-endpoint.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerGraphQLRoutes(fastify) {
  const graphql = getGraphQLEndpoint();
  graphql.initialize().catch(err => console.error('Failed to initialize GraphQL:', err));
  
  fastify.post('/api/graphql', { preHandler: [authMiddleware, requirePermission('graphql', 'read')] }, async (request, reply) => {
    try {
      const { query, variables } = request.body;
      const result = await graphql.executeQuery(query, variables);
      return result;
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ GraphQL routes registered');
}
