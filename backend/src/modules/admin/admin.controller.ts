import { FastifyRequest, FastifyReply } from 'fastify';
import { authService } from '../auth/auth.service';

export class AdminController {
  static async login(
    request: FastifyRequest<{ Body: { identifier?: string; phone?: string; email?: string; password?: string } }>,
    reply: FastifyReply
  ) {
    const identifier = request.body.identifier || request.body.phone || request.body.email || '';
    const password = request.body.password || '';

    const result = await authService.adminLogin(identifier, password);
    return reply.status(200).send({
      data: result,
    });
  }

  static async getMe(request: FastifyRequest, reply: FastifyReply) {
    // The adminUser is perfectly populated by the verifyAdmin middleware
    const user = request.adminUser;
    
    return reply.send({
      data: {
        id: user?.id,
        firstName: user?.first_name,
        lastName: user?.last_name,
        email: user?.email,
        phone: user?.phone,
        roleId: user?.role_id
      }
    });
  }
}
