import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

@WebSocketGateway({
  cors: { origin: '*' },
  namespace: '/telemetry',
})
export class TelemetryGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(TelemetryGateway.name);

  @WebSocketServer()
  server: Server;

  constructor(private readonly jwtService: JwtService) {}

  async handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth?.token || client.handshake.headers?.authorization?.split(' ')[1] || client.handshake.query?.token as string;
      if (!token) {
        this.logger.warn(`Client ${client.id} disconnected: Missing auth token`);
        client.disconnect();
        return;
      }

      const payload = this.jwtService.verify(token);
      client.data.user = payload;
      this.logger.log(`Client ${client.id} authorized: User ${payload.email} (Org: ${payload.organizationId})`);

      // Automatically join organization room
      client.join(`org:${payload.organizationId}`);
    } catch (err) {
      this.logger.warn(`Client ${client.id} authentication failed: ${err.message}`);
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('subscribe_device')
  handleSubscribeDevice(@ConnectedSocket() client: Socket, @MessageBody() data: { imei: string }) {
    if (!data?.imei) return;
    client.join(`device:${data.imei}`);
    client.emit('subscribed', { room: `device:${data.imei}` });
  }

  @SubscribeMessage('unsubscribe_device')
  handleUnsubscribeDevice(@ConnectedSocket() client: Socket, @MessageBody() data: { imei: string }) {
    if (!data?.imei) return;
    client.leave(`device:${data.imei}`);
    client.emit('unsubscribed', { room: `device:${data.imei}` });
  }

  // Method to broadcast live position updates (called by worker / ingestion pipeline)
  broadcastPositionUpdate(orgId: string, positions: any[]) {
    if (!this.server) return;
    // Broadcast batch to authorized org room
    this.server.to(`org:${orgId}`).emit('telemetry_batch', positions);

    // Also emit to individual device rooms for follow-mode
    for (const pos of positions) {
      this.server.to(`device:${pos.imei}`).emit('device_position', pos);
    }
  }
}
