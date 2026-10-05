import express, { Request, Response } from 'express';

export function createMockProviderServer(port = 3001) {
  const app = express();
  app.use(express.json());

  // Health check
  app.get('/health', (req: Request, res: Response) => {
    res.json({ status: 'HEALTHY', provider: 'Telecom Mock Gateway v1.0', mode: 'SIMULATION' });
  });

  // List Plans
  app.get('/v1/plans', (req: Request, res: Response) => {
    res.json({
      plans: [
        { code: 'AIR-AIS140-1YR', name: 'AIS-140 Annual 500MB/mo + 100 SMS', validityDays: 365, priceInr: 1200 },
        { code: 'AIR-AIS140-2YR', name: 'AIS-140 2-Year Commercial Bundle', validityDays: 730, priceInr: 2200 },
        { code: 'VI-M2M-1YR', name: 'Vi M2M National Roaming 1-Year', validityDays: 365, priceInr: 1150 },
      ],
    });
  });

  // Get Subscription Validity
  app.get('/v1/subscriptions/:iccid', (req: Request, res: Response) => {
    const iccid = String(req.params['iccid']);
    const now = new Date();

    // Deterministic simulation based on ICCID hash
    const lastDigits = parseInt(iccid.slice(-2), 10) || 0;
    let validityDate: string;
    let status = 'ACTIVE';

    if (lastDigits < 10) {
      // Expired 5 days ago
      validityDate = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString();
      status = 'EXPIRED';
    } else if (lastDigits < 20) {
      // Expiring Today
      const endOfToday = new Date(now);
      endOfToday.setHours(23, 59, 59, 0);
      validityDate = endOfToday.toISOString();
      status = 'EXPIRING_SOON';
    } else if (lastDigits < 40) {
      // Expiring in 5 days
      validityDate = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000).toISOString();
      status = 'EXPIRING_SOON';
    } else if (lastDigits < 60) {
      // Expiring in 12 days
      validityDate = new Date(now.getTime() + 12 * 24 * 60 * 60 * 1000).toISOString();
      status = 'EXPIRING_SOON';
    } else {
      // Active for 6 months
      validityDate = new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000).toISOString();
      status = 'ACTIVE';
    }

    res.json({
      iccid,
      status,
      validityExpiry: validityDate,
      dataBalanceMb: 450,
      smsBalance: 85,
      lastNetworkActivity: new Date(now.getTime() - 15 * 60 * 1000).toISOString(),
    });
  });

  // Process Recharge Activation
  app.post('/v1/recharge', (req: Request, res: Response) => {
    const { iccid, planCode, simulateFailure } = req.body;

    if (!iccid || !planCode) {
      return res.status(400).json({ error: 'Missing iccid or planCode' });
    }

    // Support simulated provider failure
    if (simulateFailure || iccid.endsWith('999')) {
      return res.status(502).json({
        success: false,
        error: 'PROVIDER_INTERNAL_ERROR',
        message: 'Downstream HLR / OTA Gateway timed out or SIM suspended by telecom operator',
      });
    }

    const txnRef = `TEL-OTA-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
    res.json({
      success: true,
      transactionRef: txnRef,
      iccid,
      planCode,
      status: 'ACTIVATED',
      validityExtendedDays: planCode.includes('2YR') ? 730 : 365,
      activatedAt: new Date().toISOString(),
    });
  });

  // Check Recharge Status
  app.get('/v1/recharge/:transactionRef', (req: Request, res: Response) => {
    res.json({
      transactionRef: String(req.params['transactionRef']),
      status: 'CONFIRMED',
      confirmationTimestamp: new Date().toISOString(),
    });
  });

  const server = app.listen(port, () => {
    console.log(`[Mock Provider] eSIM Telecom Mock Server running on http://localhost:${port}`);
  });

  return server;
}
