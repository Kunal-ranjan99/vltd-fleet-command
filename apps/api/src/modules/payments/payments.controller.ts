import { Controller, Get, Post, Put, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('receipts')
  getReceipts(@Query() query: any) {
    return this.paymentsService.getReceipts(query);
  }

  @Post('receipts')
  createReceipt(@Body() body: any, @Request() req: any) {
    return this.paymentsService.createPaymentReceipt({
      ...body,
      userId: req.user.id,
    });
  }

  @Post('receipts/:id/reverse')
  reversePayment(@Param('id') id: string, @Body() body: { reason: string }, @Request() req: any) {
    return this.paymentsService.reversePayment(id, body.reason, req.user.id);
  }

  @Get('recharge-orders')
  getRechargeOrders(@Query() query: any) {
    return this.paymentsService.getRechargeOrders(query);
  }

  @Post('recharge-orders')
  createRechargeOrder(@Body() body: { deviceId: string; planId?: string; notes?: string }) {
    return this.paymentsService.createRechargeOrder(body);
  }

  @Post('recharge-orders/:id/activate')
  activateRechargeOrder(@Param('id') id: string, @Body() body: { simulateFailure?: boolean }) {
    return this.paymentsService.activateRechargeOrder(id, body?.simulateFailure);
  }

  @Post('upi-qr')
  generateUpiQr(@Body() body: any) {
    return this.paymentsService.generateUpiQr(body);
  }

  @Post('razorpay/create-order')
  createRazorpayOrder(@Body() body: any) {
    return this.paymentsService.createRazorpayOrder(body);
  }

  @Post('razorpay/verify-payment')
  verifyRazorpayPayment(@Body() body: any, @Request() req: any) {
    return this.paymentsService.verifyRazorpayPayment({
      ...body,
      userId: req.user?.id,
    });
  }
}

